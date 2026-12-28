import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Bookmark, Command, Compass, Layers, Link2, Search, Settings2, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  useBookmarksTreeQuery,
  useOpenTabsQuery,
  useQuickLinksQuery,
  useThemeSettingsQuery,
} from '@/hooks/use-harbor-data';
import { flattenAllBookmarks } from '@/lib/bookmarks';
import {
  DEFAULT_THEME_SETTINGS,
  focusTab,
  getFaviconUrl,
  openUrlsInTabs,
} from '@/lib/chrome-adapter';
import { isInternalExtensionUrl } from '@/lib/tab-grouping';
import { extractHostname } from '@/lib/utils';

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery();
  const { data: quickLinks = [] } = useQuickLinksQuery();
  const { data: tabsData } = useOpenTabsQuery();
  const { data: bookmarkTree = [] } = useBookmarksTreeQuery();

  const lang = theme.language;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const q = query.trim().toLowerCase();

  const matchedTabs = useMemo(() => {
    return (tabsData?.tabs ?? [])
      .filter((tab) => !isInternalExtensionUrl(tab.url))
      .filter((tab) => !q || tab.title.toLowerCase().includes(q) || tab.url.toLowerCase().includes(q))
      .slice(0, 6);
  }, [tabsData, q]);

  const matchedBookmarks = useMemo(() => {
    return flattenAllBookmarks(bookmarkTree)
      .filter(
        (b) =>
          !q ||
          b.title.toLowerCase().includes(q) ||
          (b.url ?? '').toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [bookmarkTree, q]);

  const matchedLinks = useMemo(() => {
    return quickLinks
      .filter((l) => !q || l.title.toLowerCase().includes(q) || l.url.toLowerCase().includes(q))
      .slice(0, 6);
  }, [quickLinks, q]);

  const jumpTo = (to: '/' | '/tabs' | '/bookmarks' | '/accelerator' | '/settings') => {
    navigate({ to });
    setOpen(false);
    setQuery('');
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="hidden lg:inline-flex h-8 gap-2 rounded-lg border-border/70 bg-card/65 px-2.5 text-xs font-normal text-muted-foreground hover:text-foreground"
        title="Command Palette (Ctrl/Cmd + K)"
      >
        <Command className="h-3.5 w-3.5" />
        <span>{lang === 'zh-CN' ? '搜索' : 'Search'}</span>
        <kbd className="rounded border border-border/70 bg-muted/70 px-1.5 py-0.2 font-sans text-[10px] text-muted-foreground">
          ⌘K
        </kbd>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg p-0 overflow-hidden gap-0">
          <DialogHeader className="sr-only">
            <DialogTitle>{lang === 'zh-CN' ? '全局快速跳转' : 'Quick Command'}</DialogTitle>
          </DialogHeader>
          <div className="flex items-center border-b border-border px-3.5">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === 'zh-CN'
                  ? '搜索书签、打开的标签页、快捷方式或页面...'
                  : 'Search bookmarks, open tabs, quick links, or pages...'
              }
              className="h-11 border-0 bg-transparent shadow-none focus-visible:ring-0"
            />
          </div>

          <ScrollArea className="max-h-96 p-2">
            <div className="space-y-3">
              {/* Quick route navigation */}
              {!q && (
                <div className="space-y-1">
                  <div className="px-2 text-[11px] font-medium text-muted-foreground">
                    {lang === 'zh-CN' ? '页面导航' : 'Navigate'}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {[
                      { to: '/' as const, label: lang === 'zh-CN' ? '起始页' : 'Start Page', icon: Compass },
                      { to: '/tabs' as const, label: lang === 'zh-CN' ? '标签页与会话' : 'Tabs & Sessions', icon: Layers },
                      { to: '/bookmarks' as const, label: lang === 'zh-CN' ? '浏览器书签' : 'Bookmarks', icon: Bookmark },
                      { to: '/accelerator' as const, label: lang === 'zh-CN' ? 'GH-Proxy 加速' : 'GH-Proxy', icon: Zap },
                      { to: '/settings' as const, label: lang === 'zh-CN' ? '偏好与背景设置' : 'Settings', icon: Settings2 },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.to}
                          type="button"
                          onClick={() => jumpTo(item.to)}
                          className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs hover:bg-accent cursor-pointer text-left"
                        >
                          <Icon className="h-3.5 w-3.5 text-primary" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {matchedLinks.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                    <Link2 className="h-3 w-3" />
                    <span>{lang === 'zh-CN' ? '快捷方式' : 'Quick Links'}</span>
                  </div>
                  {matchedLinks.map((link) => (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => {
                        openUrlsInTabs([link.url]);
                        setOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-accent cursor-pointer"
                    >
                      <img src={getFaviconUrl(link.url, 20)} alt="" className="h-4 w-4 rounded-xs" />
                      <span className="truncate font-medium flex-1">{link.title}</span>
                      <span className="truncate font-mono text-[10px] text-muted-foreground">
                        {extractHostname(link.url)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {matchedTabs.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                    <Layers className="h-3 w-3" />
                    <span>{lang === 'zh-CN' ? '打开中的标签页' : 'Open Tabs'}</span>
                  </div>
                  {matchedTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        focusTab(tab.id, tab.windowId);
                        setOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-accent cursor-pointer"
                    >
                      <img
                        src={tab.favIconUrl || getFaviconUrl(tab.url, 20)}
                        alt=""
                        className="h-4 w-4 rounded-xs"
                      />
                      <span className="truncate font-medium flex-1">{tab.title}</span>
                      <span className="truncate font-mono text-[10px] text-muted-foreground">
                        {extractHostname(tab.url)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {matchedBookmarks.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                    <Bookmark className="h-3 w-3" />
                    <span>{lang === 'zh-CN' ? '书签收藏' : 'Bookmarks'}</span>
                  </div>
                  {matchedBookmarks.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        if (b.url) openUrlsInTabs([b.url]);
                        setOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-accent cursor-pointer"
                    >
                      <img src={getFaviconUrl(b.url ?? '', 20)} alt="" className="h-4 w-4 rounded-xs" />
                      <span className="truncate font-medium flex-1">{b.title}</span>
                      <span className="truncate font-mono text-[10px] text-muted-foreground">
                        {extractHostname(b.url ?? '')}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  );
}
