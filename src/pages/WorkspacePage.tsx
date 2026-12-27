import { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, CornerDownLeft, Search } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { QuickLinksPanel } from '@/components/workspace/QuickLinksPanel';
import {
  useSearchSettingsQuery,
  useThemeSettingsQuery,
  useUpdateSearchMutation,
} from '@/hooks/use-harbor-data';
import {
  DEFAULT_THEME_SETTINGS,
  executeEngineSearch,
  getFaviconUrl,
} from '@/lib/chrome-adapter';
import { getDateDisplay, getGreeting } from '@/lib/i18n';
import {
  DEFAULT_SEARCH_SETTINGS,
  getSearchEngine,
  SEARCH_ENGINES,
} from '@/lib/search-engines';
import { cn } from '@/lib/utils';
import type { SearchEngineId } from '@/types';

function useLiveClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(id);
  }, []);
  return {
    hh: String(now.getHours()).padStart(2, '0'),
    mm: String(now.getMinutes()).padStart(2, '0'),
  };
}

export function WorkspacePage() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery();
  const { data: searchSettings = DEFAULT_SEARCH_SETTINGS } = useSearchSettingsQuery();
  const updateSearch = useUpdateSearchMutation();

  const [query, setQuery] = useState('');
  const [enginePopoverOpen, setEnginePopoverOpen] = useState(false);

  const { hh, mm } = useLiveClock();
  const lang = theme.language;
  const activeEngine = getSearchEngine(searchSettings);

  const selectEngine = (id: SearchEngineId) => {
    updateSearch.mutate({ ...searchSettings, activeEngineId: id });
    setEnginePopoverOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    executeEngineSearch(query, searchSettings);
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-[780px] flex-col items-center justify-center px-4 py-8 sm:px-6">
      <div className="w-full space-y-10">
        {/* Editorial Clock & Greeting Centerpiece */}
        <header className="flex flex-col items-center space-y-2 text-center">
          <div className="start-hero-subtext inline-flex items-center gap-2 rounded-full border border-border/60 bg-card/55 px-3.5 py-1 text-[11px] font-medium tracking-wide text-muted-foreground backdrop-blur-md">
            <span>{getGreeting(lang)}</span>
            <span className="opacity-40">·</span>
            <span>{getDateDisplay(lang)}</span>
          </div>

          <div
            aria-label={`${hh}:${mm}`}
            className="start-hero-text font-editorial flex items-baseline justify-center text-[4.75rem] leading-none font-normal tracking-tight tabular-nums sm:text-[6.25rem]"
          >
            <span>{hh}</span>
            <span className="mx-1 opacity-55">:</span>
            <span>{mm}</span>
          </div>
        </header>

        {/* Signature Google-Style Multi-Engine Omni-Search */}
        <section aria-label="Search" className="space-y-3.5">
          <form
            onSubmit={handleSubmit}
            className="omni-search group flex h-14 w-full items-center gap-2 rounded-[22px] border border-border/80 px-2.5 transition-all focus-within:border-primary/55"
          >
            {/* Base UI Engine Switcher Popover */}
            <Popover open={enginePopoverOpen} onOpenChange={setEnginePopoverOpen}>
              <PopoverTrigger
                render={
                  <button
                    type="button"
                    aria-label={lang === 'zh-CN' ? '切换搜索引擎' : 'Switch search engine'}
                    className="flex h-10 shrink-0 items-center gap-2 rounded-2xl border border-border/60 bg-secondary/75 px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                }
              >
                {activeEngine.domain ? (
                  <img
                    src={getFaviconUrl(`https://${activeEngine.domain}`, 24)}
                    alt=""
                    className="h-4 w-4 rounded-xs object-contain"
                  />
                ) : (
                  <Search className="h-3.5 w-3.5 text-primary" />
                )}
                <span className="max-w-[82px] truncate">{activeEngine.shortLabel}</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </PopoverTrigger>
              <PopoverContent align="start" className="w-60 p-1.5">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {lang === 'zh-CN' ? '选择搜索引擎' : 'Search engine'}
                </div>
                <div className="mt-0.5 space-y-0.5">
                  {SEARCH_ENGINES.map((engine) => {
                    const selected = searchSettings.activeEngineId === engine.id;
                    return (
                      <button
                        key={engine.id}
                        type="button"
                        onClick={() => selectEngine(engine.id)}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                          selected
                            ? 'bg-primary/12 font-semibold text-primary'
                            : 'text-foreground hover:bg-accent/70',
                        )}
                      >
                        <img
                          src={getFaviconUrl(`https://${engine.domain}`, 24)}
                          alt=""
                          className="h-4 w-4 shrink-0 rounded-xs object-contain"
                        />
                        <span className="flex-1 truncate">{engine.name}</span>
                        {selected && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                      </button>
                    );
                  })}
                  {searchSettings.customEngineUrl.trim() && (
                    <button
                      type="button"
                      onClick={() => selectEngine('custom')}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                        searchSettings.activeEngineId === 'custom'
                          ? 'bg-primary/12 font-semibold text-primary'
                          : 'text-foreground hover:bg-accent/70',
                      )}
                    >
                      <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="flex-1 truncate">
                        {searchSettings.customEngineName ||
                          (lang === 'zh-CN' ? '自定义引擎' : 'Custom')}
                      </span>
                    </button>
                  )}
                </div>
              </PopoverContent>
            </Popover>

            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === 'zh-CN' ? activeEngine.placeholderZh : activeEngine.placeholderEn
              }
              aria-label={lang === 'zh-CN' ? '搜索框' : 'Search input'}
              autoFocus
              className="h-full min-w-0 flex-1 bg-transparent px-2 text-[15px] text-foreground placeholder:text-muted-foreground/65 focus:outline-none"
            />

            {!query && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-border/65 bg-muted/50 px-2 py-1 font-mono text-[10px] text-muted-foreground">
                <CornerDownLeft className="h-2.5 w-2.5" />
                <span>Enter</span>
              </span>
            )}

            <button
              type="submit"
              aria-label={lang === 'zh-CN' ? '搜索' : 'Search'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-[0_2px_10px_rgba(20,14,10,0.2)] transition-all hover:opacity-92 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Compact tactile quick-switch engine rail */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {SEARCH_ENGINES.map((engine) => {
              const active = searchSettings.activeEngineId === engine.id;
              return (
                <button
                  key={engine.id}
                  type="button"
                  onClick={() => selectEngine(engine.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs transition-all duration-150 cursor-pointer',
                    active
                      ? 'bg-primary text-primary-foreground font-medium shadow-[0_2px_10px_rgba(20,14,10,0.18)]'
                      : 'glass-dock border border-border/55 text-muted-foreground hover:text-foreground hover:border-primary/40',
                  )}
                >
                  <img
                    src={getFaviconUrl(`https://${engine.domain}`, 16)}
                    alt=""
                    className={cn('h-3.5 w-3.5 rounded-xs object-contain', active && 'brightness-110')}
                  />
                  <span>{engine.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Tactile Quick Links Deck */}
        <QuickLinksPanel />
      </div>
    </div>
  );
}
