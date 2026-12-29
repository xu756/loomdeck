import { useState } from 'react'
import {
  Archive,
  BookOpen,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import {
  useReadingQueueQuery,
  useSaveReadingQueueMutation,
  useSaveTodosMutation,
  useThemeSettingsQuery,
  useTodosQuery,
} from '@/hooks/use-harbor-data'
import { parseArxivId } from '@/lib/arxiv'
import { DEFAULT_THEME_SETTINGS, openUrlsInTabs } from '@/lib/chrome-adapter'
import { t } from '@/lib/i18n'
import { cn, createId, extractHostname, normalizeExternalUrl } from '@/lib/utils'
import type { ReadingItem, TodoItem } from '@/types'

export function TodosDrawer() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: todos = [] } = useTodosQuery()
  const { data: readingQueue = [] } = useReadingQueueQuery()
  const saveTodos = useSaveTodosMutation()
  const saveReading = useSaveReadingQueueMutation()

  const [newTitle, setNewTitle] = useState('')
  const [newNote, setNewNote] = useState('')
  const [showNoteInput, setShowNoteInput] = useState(false)
  const [search, setSearch] = useState('')
  const [archiveOpen, setArchiveOpen] = useState(false)

  const [readUrl, setReadUrl] = useState('')
  const [readTitle, setReadTitle] = useState('')

  const lang = theme.language
  const query = search.trim().toLowerCase()

  const activeTodos = todos.filter(
    (item) =>
      !item.archived &&
      (!query ||
        item.title.toLowerCase().includes(query) ||
        item.note.toLowerCase().includes(query))
  )
  const archivedTodos = todos.filter(
    (item) =>
      item.archived &&
      (!query ||
        item.title.toLowerCase().includes(query) ||
        item.note.toLowerCase().includes(query))
  )
  const pendingCount = todos.filter(
    (item) => !item.archived && !item.done
  ).length
  const unreadReadingCount = readingQueue.filter((r) => !r.done).length

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    const title = newTitle.trim()
    if (!title) return
    const now = Date.now()
    const next: TodoItem = {
      id: createId('todo'),
      title,
      note: newNote.trim(),
      done: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
    }
    saveTodos.mutate([next, ...todos])
    setNewTitle('')
    setNewNote('')
    setShowNoteInput(false)
  }

  const handleAddReading = (e: React.FormEvent) => {
    e.preventDefault()
    const normalized = normalizeExternalUrl(readUrl)
    if (!normalized) return
    const arxivId = parseArxivId(normalized)
    const kind: ReadingItem['kind'] = arxivId
      ? 'paper'
      : normalized.includes('github.com/')
        ? 'repo'
        : 'article'
    const item: ReadingItem = {
      id: createId('read'),
      title: readTitle.trim() || (arxivId ? `arXiv:${arxivId}` : extractHostname(normalized)),
      url: normalized,
      kind,
      meta: arxivId ? `arXiv:${arxivId}` : extractHostname(normalized),
      note: '',
      done: false,
      createdAt: Date.now(),
    }
    saveReading.mutate([item, ...readingQueue])
    setReadUrl('')
    setReadTitle('')
    toast.success(lang === 'zh-CN' ? '已加入论文/稍后读清单' : 'Added to reading queue')
  }

  const toggleDone = (id: string) => {
    saveTodos.mutate(
      todos.map((item) =>
        item.id === id
          ? { ...item, done: !item.done, updatedAt: Date.now() }
          : item
      )
    )
  }

  const archiveItem = (id: string) => {
    saveTodos.mutate(
      todos.map((item) =>
        item.id === id
          ? { ...item, archived: true, done: true, updatedAt: Date.now() }
          : item
      )
    )
  }

  const restoreItem = (id: string) => {
    saveTodos.mutate(
      todos.map((item) =>
        item.id === id
          ? { ...item, archived: false, done: false, updatedAt: Date.now() }
          : item
      )
    )
  }

  const deleteItem = (id: string) => {
    saveTodos.mutate(todos.filter((item) => item.id !== id))
  }

  const clearArchive = () => {
    saveTodos.mutate(todos.filter((item) => !item.archived))
    toast.success(lang === 'zh-CN' ? '已清空归档待办' : 'Archive cleared')
  }

  const toggleReadingDone = (id: string) => {
    saveReading.mutate(
      readingQueue.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      )
    )
  }

  const removeReading = (id: string) => {
    saveReading.mutate(readingQueue.filter((item) => item.id !== id))
  }

  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button
            variant='ghost'
            size='sm'
            className='h-8 gap-1.5 rounded-lg px-2.5 text-muted-foreground hover:text-foreground'
          />
        }
      >
        <CheckSquare className='h-4 w-4' />
        <span className='hidden sm:inline'>{t(lang, 'todosTitle')}</span>
        {pendingCount + unreadReadingCount > 0 && (
          <Badge
            variant='default'
            className='h-4.5 min-w-4.5 justify-center px-1.5 text-[10px]'
          >
            {pendingCount + unreadReadingCount}
          </Badge>
        )}
      </SheetTrigger>
      <SheetContent className='gap-4'>
        <SheetHeader>
          <SheetTitle>
            {lang === 'zh-CN' ? '待办与论文稍后读' : 'Tasks & Reading Queue'}
          </SheetTitle>
          <SheetDescription>
            {lang === 'zh-CN'
              ? '登录后自动云同步，并支持北京时间早 8:00 / 晚 21:00 每日任务邮件提醒。'
              : 'Synced to LoomDeck Cloud with daily BJT 08:00 / 21:00 email digests.'}
          </SheetDescription>
        </SheetHeader>

        <Tabs defaultValue='todos' className='flex flex-1 flex-col min-h-0 gap-3'>
          <TabsList className='grid w-full grid-cols-2'>
            <TabsTrigger value='todos' className='gap-1.5 text-xs'>
              <CheckSquare className='h-3.5 w-3.5' />
              <span>
                {lang === 'zh-CN' ? '待办' : 'Todos'} ({pendingCount})
              </span>
            </TabsTrigger>
            <TabsTrigger value='reading' className='gap-1.5 text-xs'>
              <BookOpen className='h-3.5 w-3.5' />
              <span>
                {lang === 'zh-CN' ? '论文/稍后读' : 'Reading'} ({unreadReadingCount})
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value='todos' className='flex flex-1 flex-col min-h-0 gap-3 mt-0'>
            <form onSubmit={handleAdd} className='space-y-2'>
              <div className='flex gap-2'>
                <Input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={t(lang, 'todosAddPlaceholder')}
                  aria-label={t(lang, 'todosAddPlaceholder')}
                />
                <Button type='submit' size='icon' aria-label='Add todo'>
                  <Plus className='h-4 w-4' />
                </Button>
              </div>
              {showNoteInput ? (
                <Textarea
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder={t(lang, 'todosNotePlaceholder')}
                  className='min-h-[60px] text-xs'
                />
              ) : (
                <button
                  type='button'
                  onClick={() => setShowNoteInput(true)}
                  className='text-[11px] text-muted-foreground hover:text-foreground cursor-pointer'
                >
                  + {lang === 'zh-CN' ? '添加备注' : 'Add note'}
                </button>
              )}
            </form>

            <div className='relative'>
              <Search className='pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground' />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'zh-CN' ? '搜索待办...' : 'Search todos...'}
                className='h-8 pl-8 text-xs'
              />
            </div>

            <ScrollArea className='flex-1 -mx-2 px-2'>
              <div className='space-y-1.5 pb-4'>
                {activeTodos.length === 0 ? (
                  <p className='py-8 text-center text-xs text-muted-foreground'>
                    {t(lang, 'todosEmpty')}
                  </p>
                ) : (
                  activeTodos.map((item) => (
                    <div
                      key={item.id}
                      className='group flex items-start gap-2.5 rounded-xl border border-transparent px-2.5 py-2 transition-colors hover:border-border/80 hover:bg-muted/45'
                    >
                      <Checkbox
                        checked={item.done}
                        onCheckedChange={() => toggleDone(item.id)}
                        className='mt-0.5'
                        aria-label={item.title}
                      />
                      <div className='min-w-0 flex-1'>
                        <div
                          className={cn(
                            'text-sm leading-snug break-words',
                            item.done && 'line-through text-muted-foreground'
                          )}
                        >
                          {item.title}
                        </div>
                        {item.note && (
                          <p className='mt-0.5 text-xs text-muted-foreground whitespace-pre-wrap break-words'>
                            {item.note}
                          </p>
                        )}
                      </div>
                      <div className='flex shrink-0 items-center gap-0.5 opacity-80 group-hover:opacity-100'>
                        <Button
                          variant='ghost'
                          size='icon'
                          className='h-7 w-7 text-muted-foreground hover:text-foreground'
                          onClick={() => archiveItem(item.id)}
                          title={lang === 'zh-CN' ? '归档' : 'Archive'}
                        >
                          <Archive className='h-3.5 w-3.5' />
                        </Button>
                        <Button
                          variant='ghost'
                          size='icon'
                          className='h-7 w-7 text-muted-foreground hover:text-destructive'
                          onClick={() => deleteItem(item.id)}
                          title={lang === 'zh-CN' ? '删除' : 'Delete'}
                        >
                          <Trash2 className='h-3.5 w-3.5' />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {archivedTodos.length > 0 && (
                <div className='mt-3 pt-2'>
                  <Separator className='mb-3' />
                  <div className='flex items-center justify-between'>
                    <button
                      type='button'
                      onClick={() => setArchiveOpen((v) => !v)}
                      className='flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer'
                    >
                      {archiveOpen ? (
                        <ChevronDown className='h-3.5 w-3.5' />
                      ) : (
                        <ChevronRight className='h-3.5 w-3.5' />
                      )}
                      <span>{t(lang, 'todosArchive')}</span>
                      <span className='font-mono text-[11px]'>
                        ({archivedTodos.length})
                      </span>
                    </button>
                    <Button
                      variant='ghost'
                      size='sm'
                      className='h-7 px-2 text-[11px] text-muted-foreground hover:text-destructive'
                      onClick={clearArchive}
                    >
                      {t(lang, 'todosClearArchive')}
                    </Button>
                  </div>
                  {archiveOpen && (
                    <div className='mt-2 space-y-1'>
                      {archivedTodos.map((item) => (
                        <div
                          key={item.id}
                          className='flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted/40'
                        >
                          <span className='truncate line-through'>
                            {item.title}
                          </span>
                          <div className='flex shrink-0 items-center gap-1'>
                            <Button
                              variant='ghost'
                              size='icon'
                              className='h-6 w-6'
                              onClick={() => restoreItem(item.id)}
                              title={lang === 'zh-CN' ? '恢复' : 'Restore'}
                            >
                              <RotateCcw className='h-3 w-3' />
                            </Button>
                            <Button
                              variant='ghost'
                              size='icon'
                              className='h-6 w-6 hover:text-destructive'
                              onClick={() => deleteItem(item.id)}
                              title={lang === 'zh-CN' ? '删除' : 'Delete'}
                            >
                              <Trash2 className='h-3 w-3' />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </ScrollArea>
          </TabsContent>

          <TabsContent value='reading' className='flex flex-1 flex-col min-h-0 gap-3 mt-0'>
            <form onSubmit={handleAddReading} className='space-y-2'>
              <div className='flex gap-2'>
                <Input
                  value={readUrl}
                  onChange={(e) => setReadUrl(e.target.value)}
                  placeholder={
                    lang === 'zh-CN'
                      ? '粘贴论文 / arXiv / 技术文档链接...'
                      : 'Paste arXiv / paper / article URL...'
                  }
                  className='h-9 text-xs'
                  required
                />
                <Button type='submit' size='icon' className='h-9 w-9' aria-label='Add reading'>
                  <Plus className='h-4 w-4' />
                </Button>
              </div>
              <Input
                value={readTitle}
                onChange={(e) => setReadTitle(e.target.value)}
                placeholder={
                  lang === 'zh-CN' ? '标题备注（可选）' : 'Optional title'
                }
                className='h-8 text-xs'
              />
            </form>

            <ScrollArea className='flex-1 -mx-2 px-2'>
              <div className='space-y-1.5 pb-4'>
                {readingQueue.length === 0 ? (
                  <p className='py-8 text-center text-xs text-muted-foreground'>
                    {lang === 'zh-CN'
                      ? '暂无待读论文或文章；可在 arXiv 页面或扩展弹窗一键收藏。'
                      : 'No reading items yet. Clip papers from arXiv or the toolbar popup.'}
                  </p>
                ) : (
                  readingQueue.map((item) => (
                    <div
                      key={item.id}
                      className='group flex items-start gap-2.5 rounded-xl border border-transparent px-2.5 py-2 transition-colors hover:border-border/80 hover:bg-muted/45'
                    >
                      <Checkbox
                        checked={item.done}
                        onCheckedChange={() => toggleReadingDone(item.id)}
                        className='mt-0.5'
                        aria-label={item.title}
                      />
                      <div className='min-w-0 flex-1'>
                        <button
                          type='button'
                          onClick={() => void openUrlsInTabs([item.url])}
                          className={cn(
                            'text-left text-xs font-medium leading-snug hover:text-primary cursor-pointer break-words',
                            item.done && 'line-through text-muted-foreground'
                          )}
                        >
                          {item.title}
                        </button>
                        <div className='mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground'>
                          <Badge variant='outline' className='h-4 px-1 text-[9px]'>
                            {item.kind === 'paper'
                              ? '论文'
                              : item.kind === 'repo'
                                ? '仓库'
                                : '文章'}
                          </Badge>
                          <span className='truncate'>{item.meta || extractHostname(item.url)}</span>
                        </div>
                      </div>
                      <div className='flex shrink-0 items-center gap-0.5'>
                        <Button
                          variant='ghost'
                          size='icon'
                          className='h-7 w-7 text-muted-foreground hover:text-foreground'
                          onClick={() => void openUrlsInTabs([item.url])}
                        >
                          <ExternalLink className='h-3.5 w-3.5' />
                        </Button>
                        <Button
                          variant='ghost'
                          size='icon'
                          className='h-7 w-7 text-muted-foreground hover:text-destructive'
                          onClick={() => removeReading(item.id)}
                        >
                          <Trash2 className='h-3.5 w-3.5' />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  )
}
