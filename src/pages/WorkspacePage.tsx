import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, ChevronDown, Search, Zap } from 'lucide-react'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { FocusTimerPopover } from '@/components/workspace/FocusTimerPopover'
import { QuickLinksPanel } from '@/components/workspace/QuickLinksPanel'
import {
  useAcceleratorSettingsQuery,
  useSearchSettingsQuery,
  useThemeSettingsQuery,
  useTodosQuery,
  useUpdateSearchMutation,
} from '@/hooks/use-harbor-data'
import {
  DEFAULT_THEME_SETTINGS,
  executeEngineSearch,
  getFaviconUrl,
} from '@/lib/chrome-adapter'
import { DEFAULT_ACCELERATOR_SETTINGS } from '@/lib/gh-proxy'
import { getDateDisplay, getGreeting } from '@/lib/i18n'
import {
  DEFAULT_SEARCH_SETTINGS,
  getSearchEngine,
  parseBangSearchQuery,
  SEARCH_ENGINES,
} from '@/lib/search-engines'
import { cn } from '@/lib/utils'
import type { SearchEngineId } from '@/types'

function useLiveClock(clockFormat: '24h' | '12h') {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1_000)
    return () => window.clearInterval(id)
  }, [])
  const rawHours = now.getHours()
  const displayHours = clockFormat === '12h' ? rawHours % 12 || 12 : rawHours
  return {
    hh: String(displayHours).padStart(2, '0'),
    mm: String(now.getMinutes()).padStart(2, '0'),
    ss: String(now.getSeconds()).padStart(2, '0'),
    period: clockFormat === '12h' ? (rawHours >= 12 ? 'PM' : 'AM') : null,
  }
}

export function WorkspacePage() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: searchSettings = DEFAULT_SEARCH_SETTINGS } =
    useSearchSettingsQuery()
  const { data: accel = DEFAULT_ACCELERATOR_SETTINGS } =
    useAcceleratorSettingsQuery()
  const { data: todos = [] } = useTodosQuery()
  const updateSearch = useUpdateSearchMutation()

  const [query, setQuery] = useState('')
  const [enginePopoverOpen, setEnginePopoverOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const { hh, mm, ss, period } = useLiveClock(theme.clockFormat ?? '24h')
  const lang = theme.language
  const activeEngine = getSearchEngine(searchSettings)
  const pendingTodos = todos.filter(
    (item) => !item.archived && !item.done
  ).length

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const selectEngine = (id: SearchEngineId) => {
    updateSearch.mutate({ ...searchSettings, activeEngineId: id })
    setEnginePopoverOpen(false)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!query.trim()) return
    executeEngineSearch(query, searchSettings)
  }

  return (
    <div className='mx-auto flex min-h-[calc(100vh-9.5rem)] max-w-3xl flex-col items-center justify-center px-5 py-10 sm:px-8'>
      <div className='w-full space-y-9'>
        {/* Apple / Gemini Clean Sans Timepiece */}
        <header className='flex flex-col items-center text-center select-none'>
          <div
            aria-label={`${hh}:${mm}`}
            className='start-hero-text flex items-baseline justify-center font-sans text-6xl font-semibold tracking-[-0.045em] tabular-nums sm:text-7xl lg:text-[5.25rem]'
          >
            <span>{hh}</span>
            <span className='mx-0.5 opacity-45'>:</span>
            <span>{mm}</span>
            {theme.showSeconds !== false && (
              <span className='ml-2 hidden text-2xl font-normal tracking-tight opacity-40 sm:inline sm:text-3xl'>
                :{ss}
              </span>
            )}
            {period && (
              <span className='ml-2 text-lg font-medium uppercase opacity-50 sm:text-xl'>
                {period}
              </span>
            )}
          </div>

          <div className='start-hero-subtext mt-2.5 flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground'>
            <span>{getDateDisplay(lang)}</span>
            <span className='opacity-35'>·</span>
            <span className='text-foreground/85 start-hero-text'>
              {getGreeting(lang)}
            </span>
          </div>

          {/* Optional Quiet Focus & Context Pill Strip */}
          {theme.showFocusBar !== false && (
            <div className='mt-4 flex flex-wrap items-center justify-center gap-2'>
              <FocusTimerPopover />
              <Link
                to='/accelerator'
                className='inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/70 px-3 py-1 font-mono text-xs text-muted-foreground backdrop-blur-md transition-all hover:border-primary/40 hover:text-foreground'
              >
                <Zap
                  className={cn(
                    'h-3 w-3',
                    accel.enabled ? 'text-primary' : 'text-muted-foreground'
                  )}
                />
                <span>{accel.activeDomain}</span>
              </Link>
              {pendingTodos > 0 && (
                <span className='inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-xs text-muted-foreground backdrop-blur-md'>
                  <span className='h-1.5 w-1.5 rounded-full bg-amber-500' />
                  <span>
                    {lang === 'zh-CN'
                      ? `${pendingTodos} 项待办`
                      : `${pendingTodos} tasks`}
                  </span>
                </span>
              )}
            </div>
          )}
        </header>

        {/* Gemini / Apple Pill Omni-Search */}
        <section
          aria-label='Search'
          className='mx-auto w-full max-w-2xl space-y-3.5'
        >
          <form
            onSubmit={handleSubmit}
            className='omni-search group flex h-14 w-full items-center gap-1.5 rounded-full border border-border/80 px-2.5 focus-within:border-primary/45'
          >
            <Popover
              open={enginePopoverOpen}
              onOpenChange={setEnginePopoverOpen}
            >
              <PopoverTrigger
                render={
                  <button
                    type='button'
                    aria-label={
                      lang === 'zh-CN' ? '切换搜索引擎' : 'Switch search engine'
                    }
                    className='flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-xs font-medium text-foreground/85 transition-colors hover:bg-muted/80 hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                  />
                }
              >
                {activeEngine.domain ? (
                  <img
                    src={getFaviconUrl(`https://${activeEngine.domain}`, 24)}
                    alt=''
                    className='h-4 w-4 rounded-xs object-contain'
                  />
                ) : (
                  <Search className='h-3.5 w-3.5 text-primary' />
                )}
                <span className='max-w-[78px] truncate'>
                  {activeEngine.shortLabel}
                </span>
                <ChevronDown className='h-3.5 w-3.5 text-muted-foreground' />
              </PopoverTrigger>
              <PopoverContent align='start' className='w-56 p-1.5'>
                <div className='space-y-0.5'>
                  {SEARCH_ENGINES.map((engine) => {
                    const selected = searchSettings.activeEngineId === engine.id
                    return (
                      <button
                        key={engine.id}
                        type='button'
                        onClick={() => selectEngine(engine.id)}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                          selected
                            ? 'bg-primary/10 font-medium text-primary'
                            : 'text-foreground hover:bg-muted/70'
                        )}
                      >
                        <img
                          src={getFaviconUrl(`https://${engine.domain}`, 24)}
                          alt=''
                          className='h-4 w-4 shrink-0 rounded-xs object-contain'
                        />
                        <span className='flex-1 truncate'>{engine.name}</span>
                        {selected && (
                          <span className='h-1.5 w-1.5 rounded-full bg-primary' />
                        )}
                      </button>
                    )
                  })}
                  {searchSettings.customEngineUrl.trim() && (
                    <button
                      type='button'
                      onClick={() => selectEngine('custom')}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                        searchSettings.activeEngineId === 'custom'
                          ? 'bg-primary/10 font-medium text-primary'
                          : 'text-foreground hover:bg-muted/70'
                      )}
                    >
                      <Search className='h-4 w-4 shrink-0 text-muted-foreground' />
                      <span className='flex-1 truncate'>
                        {searchSettings.customEngineName ||
                          (lang === 'zh-CN' ? '自定义引擎' : 'Custom')}
                      </span>
                    </button>
                  )}
                </div>
              </PopoverContent>
            </Popover>

            <div className='h-4 w-px bg-border/80 shrink-0' />

            <Search className='ml-1.5 h-4 w-4 shrink-0 text-muted-foreground/70' />

            <input
              ref={inputRef}
              type='search'
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === 'zh-CN'
                  ? activeEngine.placeholderZh
                  : activeEngine.placeholderEn
              }
              aria-label={lang === 'zh-CN' ? '搜索框' : 'Search input'}
              autoFocus
              className='h-full min-w-0 flex-1 bg-transparent px-2.5 text-[15px] text-foreground placeholder:text-muted-foreground/65 focus:outline-none'
            />

            {query.trim() ? (
              <button
                type='submit'
                aria-label={lang === 'zh-CN' ? '搜索' : 'Search'}
                className='flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs transition-transform hover:scale-105 active:scale-95 cursor-pointer'
              >
                <ArrowUpRight className='h-4 w-4' />
              </button>
            ) : (
              <kbd className='mr-2 hidden sm:inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-border/70 bg-muted/55 px-1.5 font-sans text-[11px] text-muted-foreground/75'>
                /
              </kbd>
            )}
          </form>

          {(() => {
            const bang = parseBangSearchQuery(query)
            if (!bang) return null
            return (
              <div className='flex justify-center'>
                <span className='inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/8 px-3 py-0.5 text-[11px] font-medium text-primary'>
                  <span>
                    {lang === 'zh-CN'
                      ? `回车将直达 ${bang.label}：`
                      : `Enter → ${bang.label}:`}
                  </span>
                  <span className='max-w-[260px] truncate font-mono'>
                    {bang.cleanQuery}
                  </span>
                </span>
              </div>
            )
          })()}

          {/* Quiet Gemini-style Engine Switcher Rail (top 8 dev & research engines; full list in dropdown) */}
          <div className='flex flex-wrap items-center justify-center gap-1'>
            {SEARCH_ENGINES.slice(0, 8).map((engine) => {
              const active = searchSettings.activeEngineId === engine.id
              return (
                <button
                  key={engine.id}
                  type='button'
                  onClick={() => selectEngine(engine.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all duration-200 cursor-pointer',
                    active
                      ? 'bg-card text-foreground shadow-[0_1px_4px_rgba(0,0,0,0.08)] ring-1 ring-border/70'
                      : 'text-muted-foreground hover:bg-card/60 hover:text-foreground'
                  )}
                >
                  <img
                    src={getFaviconUrl(`https://${engine.domain}`, 16)}
                    alt=''
                    className='h-3.5 w-3.5 rounded-xs object-contain'
                  />
                  <span>{engine.shortLabel}</span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Airy Apple Safari Favorites Grid */}
        <QuickLinksPanel />
      </div>
    </div>
  )
}
