import { useMemo, useState } from 'react'
import { BookmarkPlus, CopyMinus, Moon, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  useCloseTabsMutation,
  useManualGroupsQuery,
  useOpenTabsQuery,
  useSavedSessionsQuery,
  useSaveSessionsMutation,
  useSleepTabsMutation,
  useThemeSettingsQuery,
} from '@/hooks/use-harbor-data'
import {
  DEFAULT_THEME_SETTINGS,
  focusTab,
  getFaviconUrl,
} from '@/lib/chrome-adapter'
import { t } from '@/lib/i18n'
import {
  findDuplicateTabs,
  groupOpenTabs,
  isInternalExtensionUrl,
} from '@/lib/tab-grouping'
import { cn, createId, extractHostname } from '@/lib/utils'
import type { OpenTabItem, SavedSession } from '@/types'

export function OpenTabsPanel() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: tabsData } = useOpenTabsQuery()
  const { data: manualGroups = [] } = useManualGroupsQuery()
  const { data: savedSessions = [] } = useSavedSessionsQuery()

  const closeTabsMutation = useCloseTabsMutation()
  const sleepTabsMutation = useSleepTabsMutation()
  const saveSessionsMutation = useSaveSessionsMutation()

  const [filter, setFilter] = useState('')
  const lang = theme.language

  const allTabs = tabsData?.tabs ?? []
  const chromeGroups = tabsData?.chromeGroups ?? []

  const webTabs = useMemo(
    () => allTabs.filter((tab) => !isInternalExtensionUrl(tab.url)),
    [allTabs]
  )
  const duplicates = useMemo(() => findDuplicateTabs(webTabs), [webTabs])
  const asleepCount = useMemo(
    () => webTabs.filter((tab) => tab.discarded).length,
    [webTabs]
  )
  const activeCount = webTabs.length - asleepCount
  const pinnedCount = useMemo(
    () => webTabs.filter((tab) => tab.pinned).length,
    [webTabs]
  )
  const sleepableTabs = useMemo(
    () => webTabs.filter((tab) => !tab.discarded && !tab.active && !tab.pinned),
    [webTabs]
  )
  const buckets = useMemo(
    () => groupOpenTabs(allTabs, chromeGroups, manualGroups, filter),
    [allTabs, chromeGroups, manualGroups, filter]
  )

  const handleSaveTabsAsSession = (name: string, tabs: OpenTabItem[]) => {
    if (tabs.length === 0) return
    const session: SavedSession = {
      id: createId('sess'),
      name,
      createdAt: Date.now(),
      collapsed: false,
      tabs: tabs.map((tab) => ({
        title: tab.title,
        url: tab.url,
        favIconUrl: tab.favIconUrl,
      })),
    }
    saveSessionsMutation.mutate([session, ...savedSessions])
    toast.success(
      lang === 'zh-CN'
        ? `已保存「${name}」（${tabs.length} 个标签页）`
        : `Saved "${name}" (${tabs.length} tabs)`
    )
  }

  const handleDedupe = () => {
    if (duplicates.length === 0) return
    closeTabsMutation.mutate(duplicates.map((d) => d.id))
    toast.success(
      lang === 'zh-CN'
        ? `已清理 ${duplicates.length} 个重复标签页`
        : `Closed ${duplicates.length} duplicate tabs`
    )
  }

  const handleSleepInactive = () => {
    if (sleepableTabs.length === 0) return
    sleepTabsMutation.mutate(sleepableTabs.map((tab) => tab.id))
    toast.success(
      lang === 'zh-CN'
        ? `已休眠 ${sleepableTabs.length} 个后台标签页，释放内存`
        : `Put ${sleepableTabs.length} background tabs to sleep`
    )
  }

  return (
    <section className='space-y-4'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex items-center gap-2.5'>
          <h2 className='text-2xl font-semibold tracking-tight text-foreground'>
            {t(lang, 'openTabsTitle')}
          </h2>
          <Badge variant='secondary' className='font-mono text-[11px]'>
            {webTabs.length}
          </Badge>
        </div>

        <div className='flex flex-wrap items-center gap-1.5'>
          {duplicates.length > 0 && (
            <Button
              variant='outline'
              size='sm'
              className='h-8 gap-1.5 text-xs'
              onClick={handleDedupe}
            >
              <CopyMinus className='h-3.5 w-3.5' />
              <span>
                {t(lang, 'dedupeTabs')} ({duplicates.length})
              </span>
            </Button>
          )}
          {webTabs.length > 0 && (
            <Button
              variant='outline'
              size='sm'
              className='h-8 gap-1.5 text-xs'
              onClick={() =>
                handleSaveTabsAsSession(
                  `${lang === 'zh-CN' ? '工作会话' : 'Session'} · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
                  webTabs
                )
              }
            >
              <BookmarkPlus className='h-3.5 w-3.5' />
              <span>{t(lang, 'saveWindowSession')}</span>
            </Button>
          )}
        </div>
      </div>

      {webTabs.length > 0 && (
        <div className='flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/65 bg-card/70 px-3.5 py-2 text-xs backdrop-blur-md'>
          <div className='flex flex-wrap items-center gap-3 text-muted-foreground'>
            <span className='inline-flex items-center gap-1.5'>
              <span className='h-1.5 w-1.5 rounded-full bg-emerald-500' />
              <span>
                {lang === 'zh-CN' ? '运行中' : 'Active'}{' '}
                <strong className='font-mono font-medium text-foreground'>
                  {activeCount}
                </strong>
              </span>
            </span>
            <span className='inline-flex items-center gap-1.5'>
              <Moon className='h-3 w-3 text-muted-foreground/80' />
              <span>
                {lang === 'zh-CN' ? '已休眠' : 'Asleep'}{' '}
                <strong className='font-mono font-medium text-foreground'>
                  {asleepCount}
                </strong>
              </span>
            </span>
            {pinnedCount > 0 && (
              <span>
                {lang === 'zh-CN' ? '固定' : 'Pinned'}{' '}
                <strong className='font-mono font-medium text-foreground'>
                  {pinnedCount}
                </strong>
              </span>
            )}
          </div>

          {sleepableTabs.length > 0 && (
            <Button
              type='button'
              variant='ghost'
              size='sm'
              className='h-7 gap-1.5 rounded-full px-2.5 text-[11px] text-muted-foreground hover:bg-accent/70 hover:text-foreground'
              onClick={handleSleepInactive}
            >
              <Moon className='h-3 w-3' />
              <span>
                {lang === 'zh-CN'
                  ? `一键休眠非当前标签 (${sleepableTabs.length})`
                  : `Sleep inactive (${sleepableTabs.length})`}
              </span>
            </Button>
          )}
        </div>
      )}

      <div className='relative'>
        <Search className='pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground' />
        <Input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t(lang, 'filterTabsPlaceholder')}
          className='pl-9 bg-card/75'
        />
      </div>

      {buckets.length === 0 ? (
        <Card className='p-8 text-center'>
          <p className='text-sm text-muted-foreground'>
            {t(lang, 'emptyTabs')}
          </p>
        </Card>
      ) : (
        <div className='space-y-3'>
          {buckets.map((bucket) => (
            <Card key={bucket.id} className='overflow-hidden'>
              <div className='flex items-center justify-between gap-2 border-b border-border/60 px-4 py-2.5'>
                <div className='flex items-center gap-2 min-w-0'>
                  <span
                    className={cn(
                      'h-2 w-2 rounded-full shrink-0',
                      bucket.kind === 'chrome-group'
                        ? 'bg-primary'
                        : bucket.kind === 'homepages'
                          ? 'bg-muted-foreground/50'
                          : 'bg-foreground/30'
                    )}
                  />
                  <h3 className='truncate text-xs font-semibold tracking-tight text-foreground'>
                    {bucket.title}
                  </h3>
                  <span className='font-mono text-[11px] text-muted-foreground'>
                    {bucket.tabs.length}
                  </span>
                </div>

                <div className='flex items-center gap-1'>
                  <Button
                    variant='ghost'
                    size='sm'
                    className='h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground'
                    onClick={() =>
                      handleSaveTabsAsSession(bucket.title, bucket.tabs)
                    }
                  >
                    <BookmarkPlus className='h-3.5 w-3.5' />
                    <span className='hidden sm:inline'>
                      {t(lang, 'saveGroup')}
                    </span>
                  </Button>
                  <Button
                    variant='ghost'
                    size='sm'
                    className='h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground'
                    onClick={() => {
                      const ids = bucket.tabs
                        .filter((tab) => !tab.discarded)
                        .map((tab) => tab.id)
                      sleepTabsMutation.mutate(ids)
                      toast.success(
                        lang === 'zh-CN'
                          ? `已休眠 ${ids.length} 个标签页`
                          : `Put ${ids.length} tabs to sleep`
                      )
                    }}
                    title={t(lang, 'sleepGroup')}
                  >
                    <Moon className='h-3.5 w-3.5' />
                  </Button>
                  <Button
                    variant='ghost'
                    size='sm'
                    className='h-7 px-2 text-[11px] text-muted-foreground hover:text-destructive'
                    onClick={() =>
                      closeTabsMutation.mutate(bucket.tabs.map((tab) => tab.id))
                    }
                    title={t(lang, 'closeGroup')}
                  >
                    <X className='h-3.5 w-3.5' />
                  </Button>
                </div>
              </div>

              <div className='divide-y divide-border/45'>
                {bucket.tabs.map((tab) => (
                  <div
                    key={tab.id}
                    className={cn(
                      'group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/45',
                      tab.discarded && 'opacity-65'
                    )}
                  >
                    <button
                      type='button'
                      onClick={() => focusTab(tab.id, tab.windowId)}
                      className='flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm cursor-pointer'
                    >
                      <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border/55 bg-secondary/65'>
                        <img
                          src={tab.favIconUrl || getFaviconUrl(tab.url, 24)}
                          alt=''
                          className='h-4 w-4 rounded-xs object-contain'
                        />
                      </span>
                      <div className='min-w-0 flex-1'>
                        <div className='flex items-center gap-1.5'>
                          <span className='truncate text-sm font-medium text-foreground/95'>
                            {tab.title}
                          </span>
                          {tab.active && (
                            <Badge
                              variant='secondary'
                              className='h-4 px-1.5 text-[10px]'
                            >
                              {lang === 'zh-CN' ? '当前' : 'Active'}
                            </Badge>
                          )}
                          {tab.pinned && (
                            <Badge
                              variant='outline'
                              className='h-4 px-1.5 text-[10px]'
                            >
                              {lang === 'zh-CN' ? '固定' : 'Pinned'}
                            </Badge>
                          )}
                          {tab.discarded && (
                            <Badge
                              variant='outline'
                              className='h-4 px-1.5 text-[10px]'
                            >
                              {lang === 'zh-CN' ? '休眠' : 'Asleep'}
                            </Badge>
                          )}
                        </div>
                        <div className='truncate font-mono text-[11px] text-muted-foreground'>
                          {extractHostname(tab.url)}
                        </div>
                      </div>
                    </button>

                    <div className='flex shrink-0 items-center gap-0.5 opacity-75 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100'>
                      {!tab.discarded && (
                        <Button
                          variant='ghost'
                          size='icon'
                          className='h-7 w-7 text-muted-foreground hover:text-foreground'
                          onClick={() => sleepTabsMutation.mutate([tab.id])}
                          title={lang === 'zh-CN' ? '休眠标签页' : 'Sleep tab'}
                        >
                          <Moon className='h-3.5 w-3.5' />
                        </Button>
                      )}
                      <Button
                        variant='ghost'
                        size='icon'
                        className='h-7 w-7 text-muted-foreground hover:text-destructive'
                        onClick={() => closeTabsMutation.mutate([tab.id])}
                        title={lang === 'zh-CN' ? '关闭标签页' : 'Close tab'}
                      >
                        <X className='h-3.5 w-3.5' />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </section>
  )
}
