import { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, Search } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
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
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function WorkspacePage() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery();
  const { data: searchSettings = DEFAULT_SEARCH_SETTINGS } = useSearchSettingsQuery();
  const updateSearch = useUpdateSearchMutation();

  const [query, setQuery] = useState('');
  const [enginePopoverOpen, setEnginePopoverOpen] = useState(false);

  const timeStr = useLiveClock();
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
    <div className="mx-auto flex min-h-[calc(100vh-8.5rem)] max-w-3xl flex-col items-center justify-center px-4 py-10 sm:px-6">
      <div className="w-full space-y-9">
        {/* Centered Calm Hero Clock & Greeting */}
        <header className="space-y-1.5 text-center">
          <div className="start-hero-text font-editorial text-6xl font-normal tracking-tight sm:text-7xl">
            {timeStr}
          </div>
          <p className="start-hero-subtext text-sm text-muted-foreground">
            {getGreeting(lang)} · {getDateDisplay(lang)}
          </p>
        </header>

        {/* Google-Style Multi-Engine Search Box */}
        <section aria-label="Search" className="space-y-3">
          <form
            onSubmit={handleSubmit}
            className="paper-surface group flex h-13 w-full items-center gap-1.5 rounded-2xl border border-border/85 px-2.5 shadow-[0_6px_24px_rgba(20,16,12,0.06)] transition-all focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-ring/25"
          >
            {/* Engine Picker Trigger */}
            <Popover open={enginePopoverOpen} onOpenChange={setEnginePopoverOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={lang === 'zh-CN' ? '切换搜索引擎' : 'Switch search engine'}
                  className="flex h-9 shrink-0 items-center gap-2 rounded-xl bg-secondary/75 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                  <span className="max-w-[78px] truncate">{activeEngine.shortLabel}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-56 p-1.5">
                <div className="space-y-0.5">
                  {SEARCH_ENGINES.map((engine) => {
                    const selected = searchSettings.activeEngineId === engine.id;
                    return (
                      <button
                        key={engine.id}
                        type="button"
                        onClick={() => selectEngine(engine.id)}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                          selected
                            ? 'bg-primary/12 font-medium text-primary'
                            : 'text-foreground hover:bg-accent',
                        )}
                      >
                        <img
                          src={getFaviconUrl(`https://${engine.domain}`, 24)}
                          alt=""
                          className="h-4 w-4 shrink-0 rounded-xs object-contain"
                        />
                        <span className="flex-1 truncate">{engine.name}</span>
                        {selected && (
                          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                        )}
                      </button>
                    );
                  })}
                  {searchSettings.customEngineUrl.trim() && (
                    <button
                      type="button"
                      onClick={() => selectEngine('custom')}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                        searchSettings.activeEngineId === 'custom'
                          ? 'bg-primary/12 font-medium text-primary'
                          : 'text-foreground hover:bg-accent',
                      )}
                    >
                      <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="flex-1 truncate">
                        {searchSettings.customEngineName || (lang === 'zh-CN' ? '自定义引擎' : 'Custom')}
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
              placeholder={lang === 'zh-CN' ? activeEngine.placeholderZh : activeEngine.placeholderEn}
              aria-label={lang === 'zh-CN' ? '搜索框' : 'Search input'}
              autoFocus
              className="h-full min-w-0 flex-1 bg-transparent px-2 text-sm text-foreground placeholder:text-muted-foreground/75 focus:outline-none"
            />

            <button
              type="submit"
              aria-label={lang === 'zh-CN' ? '搜索' : 'Search'}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-2xs transition-opacity hover:opacity-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Subtle one-click engine switcher chips */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {SEARCH_ENGINES.map((engine) => {
              const active = searchSettings.activeEngineId === engine.id;
              return (
                <button
                  key={engine.id}
                  type="button"
                  onClick={() => selectEngine(engine.id)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs transition-all cursor-pointer',
                    active
                      ? 'bg-primary text-primary-foreground shadow-2xs font-medium'
                      : 'paper-surface border border-border/60 text-muted-foreground hover:text-foreground hover:border-primary/40',
                  )}
                >
                  {engine.shortLabel}
                </button>
              );
            })}
          </div>
        </section>

        {/* Centered Curated Quick Links Grid */}
        <QuickLinksPanel />
      </div>
    </div>
  );
}
