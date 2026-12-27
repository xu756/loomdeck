import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useOpenTabsQuery,
  useQuickLinksQuery,
  useSaveQuickLinksMutation,
  useThemeSettingsQuery,
} from '@/hooks/use-harbor-data';
import { DEFAULT_THEME_SETTINGS, getFaviconUrl } from '@/lib/chrome-adapter';
import { t } from '@/lib/i18n';
import { isInternalExtensionUrl } from '@/lib/tab-grouping';
import { cn, createId, extractHostname, normalizeExternalUrl } from '@/lib/utils';
import type { QuickLink } from '@/types';

export function QuickLinksPanel() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery();
  const { data: links = [] } = useQuickLinksQuery();
  const { data: tabsData } = useOpenTabsQuery();
  const saveLinks = useSaveQuickLinksMutation();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<QuickLink | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [iconType, setIconType] = useState<'site' | 'emoji'>('site');
  const [emojiInput, setEmojiInput] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);

  const lang = theme.language;
  const openWebTabs = (tabsData?.tabs ?? []).filter((tab) => !isInternalExtensionUrl(tab.url));

  const openCreateDialog = () => {
    setEditingLink(null);
    setUrlInput('');
    setTitleInput('');
    setIconType('site');
    setEmojiInput('');
    setDialogOpen(true);
  };

  const openEditDialog = (link: QuickLink) => {
    setEditingLink(link);
    setUrlInput(link.url);
    setTitleInput(link.title);
    setIconType(link.iconType === 'emoji' ? 'emoji' : 'site');
    setEmojiInput(link.iconType === 'emoji' ? link.iconValue || '' : '');
    setDialogOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeExternalUrl(urlInput);
    if (!normalized) return;
    const title = titleInput.trim() || extractHostname(normalized);
    const payload: QuickLink = {
      id: editingLink?.id ?? createId('ql'),
      title,
      url: normalized,
      iconType,
      iconValue: iconType === 'emoji' ? emojiInput.trim() || '🔖' : undefined,
    };

    const next = editingLink
      ? links.map((l) => (l.id === editingLink.id ? payload : l))
      : [...links, payload];
    saveLinks.mutate(next);
    setDialogOpen(false);
    toast.success(lang === 'zh-CN' ? '已保存快捷方式' : 'Quick link saved');
  };

  const handleQuickAddTab = (tabTitle: string, tabUrl: string) => {
    if (links.some((l) => l.url === tabUrl)) {
      toast.info(lang === 'zh-CN' ? '该链接已在快捷方式中' : 'Already in quick links');
      return;
    }
    const next: QuickLink = {
      id: createId('ql'),
      title: tabTitle.slice(0, 22) || extractHostname(tabUrl),
      url: tabUrl,
      iconType: 'site',
    };
    saveLinks.mutate([...links, next]);
    setDialogOpen(false);
    toast.success(lang === 'zh-CN' ? '已添加到快捷方式' : 'Added to quick links');
  };

  const handleDelete = (id: string) => {
    saveLinks.mutate(links.filter((l) => l.id !== id));
  };

  const handleDropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const fromIdx = links.findIndex((l) => l.id === dragId);
    const toIdx = links.findIndex((l) => l.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const reordered = [...links];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    saveLinks.mutate(reordered);
    setDragId(null);
  };

  return (
    <section aria-label={t(lang, 'quickLinksTitle')} className="space-y-3">
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
        {links.map((link) => {
          const initial = (link.title || extractHostname(link.url)).charAt(0).toUpperCase();
          return (
            <div
              key={link.id}
              draggable
              onDragStart={() => setDragId(link.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDropOn(link.id)}
              onDragEnd={() => setDragId(null)}
              className={cn(
                'deck-tile group relative flex flex-col items-center justify-center gap-2 rounded-2xl border border-border/75 px-3 py-4 text-center hover:border-primary/45',
                dragId === link.id && 'opacity-45 scale-95',
              )}
            >
              <a
                href={link.url}
                className="flex w-full flex-col items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div
                  className="flex items-center justify-center rounded-[14px] border border-border/60 bg-gradient-to-b from-background/95 to-secondary/70 text-foreground/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_2px_6px_rgba(20,16,12,0.06)] transition-transform duration-150 group-hover:scale-105"
                  style={{ width: theme.iconSize * 0.88, height: theme.iconSize * 0.88 }}
                >
                  {link.iconType === 'emoji' ? (
                    <span className="text-lg leading-none">{link.iconValue || '🔖'}</span>
                  ) : (
                    <img
                      src={getFaviconUrl(link.url, 32)}
                      alt=""
                      className="h-5 w-5 rounded-xs object-contain"
                      onError={(e) => {
                        const el = e.currentTarget;
                        el.style.display = 'none';
                        if (el.nextElementSibling) {
                          (el.nextElementSibling as HTMLElement).style.display = 'inline';
                        }
                      }}
                    />
                  )}
                  {link.iconType !== 'emoji' && (
                    <span className="hidden text-xs font-semibold text-muted-foreground">
                      {initial}
                    </span>
                  )}
                </div>
                <div className="w-full space-y-0.5">
                  <div className="truncate text-xs font-medium text-foreground/95">
                    {link.title}
                  </div>
                  <div className="truncate font-mono text-[10px] text-muted-foreground/75">
                    {extractHostname(link.url)}
                  </div>
                </div>
              </a>

              <div className="absolute right-1.5 top-1.5 flex gap-0.5 rounded-lg bg-popover/90 p-0.5 opacity-0 shadow-xs backdrop-blur-sm transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEditDialog(link);
                  }}
                  aria-label="Edit link"
                  className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(link.id);
                  }}
                  aria-label="Remove link"
                  className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}

        {/* Quiet inline Add Quick Link tile */}
        <button
          type="button"
          onClick={openCreateDialog}
          className="deck-tile flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border/85 px-3 py-4 text-center text-muted-foreground hover:border-primary/50 hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div
            className="flex items-center justify-center rounded-[14px] border border-dashed border-border/80 bg-secondary/45"
            style={{ width: theme.iconSize * 0.88, height: theme.iconSize * 0.88 }}
          >
            <Plus className="h-4 w-4" />
          </div>
          <div className="space-y-0.5">
            <div className="text-xs font-medium">{t(lang, 'addQuickLink')}</div>
            <div className="text-[10px] opacity-65">
              {lang === 'zh-CN' ? '网址或标签页' : 'URL or tab'}
            </div>
          </div>
        </button>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingLink
                ? lang === 'zh-CN'
                  ? '编辑快捷方式'
                  : 'Edit quick link'
                : t(lang, 'addQuickLink')}
            </DialogTitle>
            <DialogDescription>
              {lang === 'zh-CN'
                ? '输入网址保存，或直接从当前打开的标签页挑选。'
                : 'Enter a URL or pick directly from your open tabs.'}
            </DialogDescription>
          </DialogHeader>

          <Tabs defaultValue="url">
            {!editingLink && (
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="url">{lang === 'zh-CN' ? '手动输入' : 'By URL'}</TabsTrigger>
                <TabsTrigger value="tabs">
                  {lang === 'zh-CN' ? '从打开的标签页' : 'From open tabs'}
                </TabsTrigger>
              </TabsList>
            )}

            <TabsContent value="url">
              <form onSubmit={handleSave} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ql-url">URL</Label>
                  <Input
                    id="ql-url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://github.com"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ql-title">{lang === 'zh-CN' ? '名称' : 'Label'}</Label>
                  <Input
                    id="ql-title"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder={lang === 'zh-CN' ? '留空自动使用域名' : 'Optional label'}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{lang === 'zh-CN' ? '图标' : 'Icon'}</Label>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={iconType === 'site' ? 'default' : 'outline'}
                      onClick={() => setIconType('site')}
                    >
                      {lang === 'zh-CN' ? '站点图标' : 'Website'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={iconType === 'emoji' ? 'default' : 'outline'}
                      onClick={() => setIconType('emoji')}
                    >
                      Emoji
                    </Button>
                    {iconType === 'emoji' && (
                      <Input
                        value={emojiInput}
                        onChange={(e) => setEmojiInput(e.target.value)}
                        placeholder="✨"
                        maxLength={4}
                        className="w-20 text-center"
                      />
                    )}
                  </div>
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                    {lang === 'zh-CN' ? '取消' : 'Cancel'}
                  </Button>
                  <Button type="submit">{lang === 'zh-CN' ? '保存' : 'Save'}</Button>
                </DialogFooter>
              </form>
            </TabsContent>

            {!editingLink && (
              <TabsContent value="tabs">
                <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
                  {openWebTabs.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      {t(lang, 'emptyTabs')}
                    </p>
                  ) : (
                    openWebTabs.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => handleQuickAddTab(tab.title, tab.url)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-accent cursor-pointer"
                      >
                        <img
                          src={tab.favIconUrl || getFaviconUrl(tab.url, 24)}
                          alt=""
                          className="h-4 w-4 shrink-0 rounded-xs"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">{tab.title}</div>
                          <div className="truncate text-[11px] text-muted-foreground">
                            {extractHostname(tab.url)}
                          </div>
                        </div>
                        <Plus className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      </button>
                    ))
                  )}
                </div>
              </TabsContent>
            )}
          </Tabs>
        </DialogContent>
      </Dialog>
    </section>
  );
}
