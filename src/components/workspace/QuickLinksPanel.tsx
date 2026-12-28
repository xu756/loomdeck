import { useMemo, useState } from 'react'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  useBookmarksTreeQuery,
  useOpenTabsQuery,
  useQuickLinksQuery,
  useSaveQuickLinksMutation,
  useThemeSettingsQuery,
} from '@/hooks/use-harbor-data'
import { flattenAllBookmarks } from '@/lib/bookmarks'
import { DEFAULT_THEME_SETTINGS, getFaviconUrl } from '@/lib/chrome-adapter'
import { t } from '@/lib/i18n'
import { isInternalExtensionUrl } from '@/lib/tab-grouping'
import {
  cn,
  createId,
  extractHostname,
  normalizeExternalUrl,
} from '@/lib/utils'
import type { QuickLink } from '@/types'

export function QuickLinksPanel() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: links = [] } = useQuickLinksQuery()
  const { data: tabsData } = useOpenTabsQuery()
  const { data: bookmarkTree = [] } = useBookmarksTreeQuery()
  const saveLinks = useSaveQuickLinksMutation()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingLink, setEditingLink] = useState<QuickLink | null>(null)
  const [urlInput, setUrlInput] = useState('')
  const [titleInput, setTitleInput] = useState('')
  const [iconType, setIconType] = useState<'site' | 'emoji'>('site')
  const [emojiInput, setEmojiInput] = useState('')
  const [bookmarkFilter, setBookmarkFilter] = useState('')
  const [dragId, setDragId] = useState<string | null>(null)

  const lang = theme.language
  const openWebTabs = (tabsData?.tabs ?? []).filter(
    (tab) => !isInternalExtensionUrl(tab.url)
  )
  const tilePx = Math.max(48, Math.min(64, theme.iconSize + 8))

  const filteredBookmarks = useMemo(() => {
    const q = bookmarkFilter.trim().toLowerCase()
    return flattenAllBookmarks(bookmarkTree)
      .filter(
        (b) =>
          !q ||
          b.title.toLowerCase().includes(q) ||
          (b.url ?? '').toLowerCase().includes(q)
      )
      .slice(0, 30)
  }, [bookmarkTree, bookmarkFilter])

  const openCreateDialog = () => {
    setEditingLink(null)
    setUrlInput('')
    setTitleInput('')
    setIconType('site')
    setEmojiInput('')
    setBookmarkFilter('')
    setDialogOpen(true)
  }

  const openEditDialog = (link: QuickLink) => {
    setEditingLink(link)
    setUrlInput(link.url)
    setTitleInput(link.title)
    setIconType(link.iconType === 'emoji' ? 'emoji' : 'site')
    setEmojiInput(link.iconType === 'emoji' ? link.iconValue || '' : '')
    setDialogOpen(true)
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    const normalized = normalizeExternalUrl(urlInput)
    if (!normalized) return
    const title = titleInput.trim() || extractHostname(normalized)
    const payload: QuickLink = {
      id: editingLink?.id ?? createId('ql'),
      title,
      url: normalized,
      iconType,
      iconValue: iconType === 'emoji' ? emojiInput.trim() || '🔖' : undefined,
    }

    const next = editingLink
      ? links.map((l) => (l.id === editingLink.id ? payload : l))
      : [...links, payload]
    saveLinks.mutate(next)
    setDialogOpen(false)
    toast.success(lang === 'zh-CN' ? '已保存快捷方式' : 'Quick link saved')
  }

  const handleQuickAddItem = (itemTitle: string, itemUrl: string) => {
    if (links.some((l) => l.url === itemUrl)) {
      toast.info(
        lang === 'zh-CN' ? '该链接已在快捷方式中' : 'Already in quick links'
      )
      return
    }
    const next: QuickLink = {
      id: createId('ql'),
      title: itemTitle.slice(0, 22) || extractHostname(itemUrl),
      url: itemUrl,
      iconType: 'site',
    }
    saveLinks.mutate([...links, next])
    setDialogOpen(false)
    toast.success(
      lang === 'zh-CN' ? '已添加到快捷方式' : 'Added to quick links'
    )
  }

  const handleDelete = (id: string) => {
    saveLinks.mutate(links.filter((l) => l.id !== id))
  }

  const handleDropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return
    const fromIdx = links.findIndex((l) => l.id === dragId)
    const toIdx = links.findIndex((l) => l.id === targetId)
    if (fromIdx < 0 || toIdx < 0) return
    const reordered = [...links]
    const [moved] = reordered.splice(fromIdx, 1)
    reordered.splice(toIdx, 0, moved)
    saveLinks.mutate(reordered)
    setDragId(null)
  }

  return (
    <section
      aria-label={t(lang, 'quickLinksTitle')}
      className='mx-auto w-full max-w-2xl'
    >
      <div className='grid grid-cols-4 gap-x-3 gap-y-5 sm:grid-cols-5 md:grid-cols-6'>
        {links.map((link) => {
          const initial = (link.title || extractHostname(link.url))
            .charAt(0)
            .toUpperCase()
          return (
            <div
              key={link.id}
              draggable
              onDragStart={() => setDragId(link.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDropOn(link.id)}
              onDragEnd={() => setDragId(null)}
              className={cn(
                'group relative flex flex-col items-center gap-2 text-center transition-opacity',
                dragId === link.id && 'opacity-40 scale-95'
              )}
            >
              <a
                href={link.url}
                title={`${link.title} · ${extractHostname(link.url)}`}
                className='flex w-full flex-col items-center gap-2 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
              >
                <div
                  className='apple-icon-tile flex items-center justify-center rounded-[18px] border border-border/70 text-foreground'
                  style={{ width: tilePx, height: tilePx }}
                >
                  {link.iconType === 'emoji' ? (
                    <span className='text-2xl leading-none'>
                      {link.iconValue || '🔖'}
                    </span>
                  ) : (
                    <img
                      src={getFaviconUrl(link.url, 64)}
                      alt=''
                      className='h-6 w-6 rounded-sm object-contain'
                      onError={(e) => {
                        const el = e.currentTarget
                        el.style.display = 'none'
                        if (el.nextElementSibling) {
                          ;(
                            el.nextElementSibling as HTMLElement
                          ).style.display = 'inline'
                        }
                      }}
                    />
                  )}
                  {link.iconType !== 'emoji' && (
                    <span className='hidden text-sm font-semibold text-muted-foreground'>
                      {initial}
                    </span>
                  )}
                </div>
                <span className='shortcut-caption w-full truncate px-1 text-xs font-medium text-foreground/85 transition-colors group-hover:text-foreground'>
                  {link.title}
                </span>
              </a>

              <div className='absolute -right-1 -top-1 flex gap-0.5 rounded-full border border-border/70 bg-popover/95 p-0.5 opacity-0 shadow-sm backdrop-blur-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100'>
                <button
                  type='button'
                  onClick={(e) => {
                    e.stopPropagation()
                    openEditDialog(link)
                  }}
                  aria-label='Edit link'
                  className='rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer'
                >
                  <Pencil className='h-2.5 w-2.5' />
                </button>
                <button
                  type='button'
                  onClick={(e) => {
                    e.stopPropagation()
                    handleDelete(link.id)
                  }}
                  aria-label='Remove link'
                  className='rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer'
                >
                  <Trash2 className='h-2.5 w-2.5' />
                </button>
              </div>
            </div>
          )
        })}

        {/* Minimal Add Shortcut Squircle */}
        <button
          type='button'
          onClick={openCreateDialog}
          className='group flex flex-col items-center gap-2 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-2xl cursor-pointer'
        >
          <div
            className='apple-icon-tile flex items-center justify-center rounded-[18px] border border-dashed border-border/90 text-muted-foreground group-hover:border-primary/50 group-hover:text-primary'
            style={{ width: tilePx, height: tilePx }}
          >
            <Plus className='h-5 w-5' />
          </div>
          <span className='shortcut-caption w-full truncate px-1 text-xs font-medium text-muted-foreground group-hover:text-foreground'>
            {lang === 'zh-CN' ? '添加' : 'Add'}
          </span>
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
                ? '手动输入网址，或直接从打开的标签页、电脑书签中挑选。'
                : 'Enter a URL or pick directly from open tabs or bookmarks.'}
            </DialogDescription>
          </DialogHeader>

          <Tabs defaultValue='url'>
            {!editingLink && (
              <TabsList className='grid w-full grid-cols-3'>
                <TabsTrigger value='url'>
                  {lang === 'zh-CN' ? '手动输入' : 'URL'}
                </TabsTrigger>
                <TabsTrigger value='tabs'>
                  {lang === 'zh-CN' ? '标签页' : 'Open tabs'}
                </TabsTrigger>
                <TabsTrigger value='bookmarks'>
                  {lang === 'zh-CN' ? '书签收藏' : 'Bookmarks'}
                </TabsTrigger>
              </TabsList>
            )}

            <TabsContent value='url'>
              <form onSubmit={handleSave} className='space-y-3'>
                <div className='space-y-1.5'>
                  <Label htmlFor='ql-url'>URL</Label>
                  <Input
                    id='ql-url'
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder='https://github.com'
                    required
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='ql-title'>
                    {lang === 'zh-CN' ? '名称' : 'Label'}
                  </Label>
                  <Input
                    id='ql-title'
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder={
                      lang === 'zh-CN' ? '留空自动使用域名' : 'Optional label'
                    }
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label>{lang === 'zh-CN' ? '图标' : 'Icon'}</Label>
                  <div className='flex items-center gap-2'>
                    <Button
                      type='button'
                      size='sm'
                      variant={iconType === 'site' ? 'default' : 'outline'}
                      onClick={() => setIconType('site')}
                    >
                      {lang === 'zh-CN' ? '站点图标' : 'Website'}
                    </Button>
                    <Button
                      type='button'
                      size='sm'
                      variant={iconType === 'emoji' ? 'default' : 'outline'}
                      onClick={() => setIconType('emoji')}
                    >
                      Emoji
                    </Button>
                    {iconType === 'emoji' && (
                      <Input
                        value={emojiInput}
                        onChange={(e) => setEmojiInput(e.target.value)}
                        placeholder='✨'
                        maxLength={4}
                        className='w-20 text-center'
                      />
                    )}
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    type='button'
                    variant='outline'
                    onClick={() => setDialogOpen(false)}
                  >
                    {lang === 'zh-CN' ? '取消' : 'Cancel'}
                  </Button>
                  <Button type='submit'>
                    {lang === 'zh-CN' ? '保存' : 'Save'}
                  </Button>
                </DialogFooter>
              </form>
            </TabsContent>

            {!editingLink && (
              <TabsContent value='tabs'>
                <div className='max-h-60 space-y-1 overflow-y-auto pr-1'>
                  {openWebTabs.length === 0 ? (
                    <p className='py-6 text-center text-xs text-muted-foreground'>
                      {t(lang, 'emptyTabs')}
                    </p>
                  ) : (
                    openWebTabs.map((tab) => (
                      <button
                        key={tab.id}
                        type='button'
                        onClick={() => handleQuickAddItem(tab.title, tab.url)}
                        className='flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-accent cursor-pointer'
                      >
                        <img
                          src={tab.favIconUrl || getFaviconUrl(tab.url, 24)}
                          alt=''
                          className='h-4 w-4 shrink-0 rounded-xs'
                        />
                        <div className='min-w-0 flex-1'>
                          <div className='truncate font-medium'>
                            {tab.title}
                          </div>
                          <div className='truncate text-[11px] text-muted-foreground'>
                            {extractHostname(tab.url)}
                          </div>
                        </div>
                        <Plus className='h-3.5 w-3.5 shrink-0 text-muted-foreground' />
                      </button>
                    ))
                  )}
                </div>
              </TabsContent>
            )}

            {!editingLink && (
              <TabsContent value='bookmarks' className='space-y-2.5'>
                <div className='relative'>
                  <Search className='pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground' />
                  <Input
                    value={bookmarkFilter}
                    onChange={(e) => setBookmarkFilter(e.target.value)}
                    placeholder={
                      lang === 'zh-CN' ? '搜索书签...' : 'Filter bookmarks...'
                    }
                    className='h-8 pl-8 text-xs'
                  />
                </div>
                <div className='max-h-52 space-y-1 overflow-y-auto pr-1'>
                  {filteredBookmarks.length === 0 ? (
                    <p className='py-6 text-center text-xs text-muted-foreground'>
                      {lang === 'zh-CN'
                        ? '没有匹配的书签'
                        : 'No matching bookmarks'}
                    </p>
                  ) : (
                    filteredBookmarks.map((b) => (
                      <button
                        key={b.id}
                        type='button'
                        onClick={() =>
                          b.url && handleQuickAddItem(b.title, b.url)
                        }
                        className='flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-accent cursor-pointer'
                      >
                        <img
                          src={getFaviconUrl(b.url ?? '', 24)}
                          alt=''
                          className='h-4 w-4 shrink-0 rounded-xs'
                        />
                        <div className='min-w-0 flex-1'>
                          <div className='truncate font-medium'>{b.title}</div>
                          <div className='truncate text-[11px] text-muted-foreground'>
                            {extractHostname(b.url ?? '')}
                          </div>
                        </div>
                        <Plus className='h-3.5 w-3.5 shrink-0 text-muted-foreground' />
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
  )
}
