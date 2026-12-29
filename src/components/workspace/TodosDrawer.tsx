import { useState } from 'react'
import {
  Archive,
  Bell,
  BookOpen,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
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

function toLocalDatetimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatReminderLabel(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function buildQuickReminderPresets(): Array<{ label: string; value: string }> {
  const now = new Date()
  const in30m = new Date(now.getTime() + 30 * 60 * 1000)
  const today1430 = new Date(now)
  today1430.setHours(14, 30, 0, 0)
  if (today1430.getTime() <= now.getTime() + 5 * 60 * 1000) {
    today1430.setDate(today1430.getDate() + 1)
  }
  const today1800 = new Date(now)
  today1800.setHours(18, 0, 0, 0)
  if (today1800.getTime() <= now.getTime() + 5 * 60 * 1000) {
    today1800.setDate(today1800.getDate() + 1)
  }
  const tomorrow0900 = new Date(now)
  tomorrow0900.setDate(tomorrow0900.getDate() + 1)
  tomorrow0900.setHours(9, 0, 0, 0)

  return [
    { label: '30分钟后', value: toLocalDatetimeInputValue(in30m) },
    {
      label: today1430.getDate() === now.getDate() ? '今天 14:30' : '明天 14:30',
      value: toLocalDatetimeInputValue(today1430),
    },
    {
      label: today1800.getDate() === now.getDate() ? '今天 18:00' : '明天 18:00',
      value: toLocalDatetimeInputValue(today1800),
    },
    { label: '明天 09:00', value: toLocalDatetimeInputValue(tomorrow0900) },
  ]
}

export function TodosDrawer() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: todos = [] } = useTodosQuery()
  const { data: readingQueue = [] } = useReadingQueueQuery()
  const saveTodos = useSaveTodosMutation()
  const saveReading = useSaveReadingQueueMutation()

  const [newTitle, setNewTitle] = useState('')
  const [newNote, setNewNote] = useState('')
  const [newRemindAtLocal, setNewRemindAtLocal] = useState('')
  const [showNoteInput, setShowNoteInput] = useState(false)
  const [showRemindInput, setShowRemindInput] = useState(false)
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null)
  const [editingReminderLocal, setEditingReminderLocal] = useState('')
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
    let remindAtIso: string | undefined
    if (newRemindAtLocal.trim()) {
      const parsed = new Date(newRemindAtLocal)
      if (!Number.isNaN(parsed.getTime())) {
        remindAtIso = parsed.toISOString()
      }
    }
    const next: TodoItem = {
      id: createId('todo'),
      title,
      note: newNote.trim(),
      done: false,
      archived: false,
      ...(remindAtIso ? { remindAt: remindAtIso } : {}),
      createdAt: now,
      updatedAt: now,
    }
    saveTodos.mutate([next, ...todos])
    setNewTitle('')
    setNewNote('')
    setNewRemindAtLocal('')
    setShowNoteInput(false)
    setShowRemindInput(false)
    if (remindAtIso) {
      toast.success(
        lang === 'zh-CN'
          ? `已设定定时邮件提醒（${formatReminderLabel(remindAtIso)}）`
          : `Email reminder scheduled (${formatReminderLabel(remindAtIso)})`
      )
    }
  }

  const updateTodoRemindAt = (id: string, localVal: string) => {
    const trimmed = localVal.trim()
    let remindAtIso: string | undefined
    if (trimmed) {
      const parsed = new Date(trimmed)
      if (Number.isNaN(parsed.getTime())) return
      remindAtIso = parsed.toISOString()
    }
    saveTodos.mutate(
      todos.map((item) =>
        item.id === id
          ? {
              ...item,
              remindAt: remindAtIso,
              updatedAt: Date.now(),
            }
          : item
      )
    )
    setEditingReminderId(null)
    setEditingReminderLocal('')
    toast.success(
      remindAtIso
        ? lang === 'zh-CN'
          ? `已更新邮件提醒时间：${formatReminderLabel(remindAtIso)}`
          : `Reminder set for ${formatReminderLabel(remindAtIso)}`
        : lang === 'zh-CN'
          ? '已取消该待办的邮件提醒'
          : 'Reminder cleared'
    )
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
              ? '登录后实时云同步；可为任意单条待办设定具体邮件提醒时间，也可在云账号面板开启早 8 点 / 晚 9 点简报。'
              : 'Synced live via WebSocket; schedule exact email reminders per task or opt into daily digests.'}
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
              <div className='flex flex-wrap items-center gap-3'>
                {!showNoteInput && (
                  <button
                    type='button'
                    onClick={() => setShowNoteInput(true)}
                    className='text-[11px] text-muted-foreground hover:text-foreground cursor-pointer'
                  >
                    + {lang === 'zh-CN' ? '添加备注' : 'Add note'}
                  </button>
                )}
                <button
                  type='button'
                  onClick={() => setShowRemindInput((v) => !v)}
                  className={cn(
                    'inline-flex items-center gap-1 text-[11px] cursor-pointer transition-colors',
                    newRemindAtLocal
                      ? 'text-primary font-medium'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Bell className='h-3 w-3' />
                  <span>
                    {newRemindAtLocal
                      ? `${lang === 'zh-CN' ? '邮件提醒' : 'Remind'}: ${newRemindAtLocal.replace('T', ' ')}`
                      : lang === 'zh-CN'
                        ? '+ 定时邮件提醒'
                        : '+ Schedule email reminder'}
                  </span>
                </button>
              </div>
              {showNoteInput && (
                <Textarea
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder={t(lang, 'todosNotePlaceholder')}
                  className='min-h-[60px] text-xs'
                />
              )}
              {showRemindInput && (
                <div className='space-y-1.5 rounded-xl border border-border/70 bg-muted/35 p-2.5'>
                  <div className='flex items-center gap-1.5'>
                    <Input
                      type='datetime-local'
                      value={newRemindAtLocal}
                      onChange={(e) => setNewRemindAtLocal(e.target.value)}
                      aria-label={lang === 'zh-CN' ? '选择邮件提醒时间' : 'Reminder time'}
                      className='h-8 text-xs'
                    />
                    {newRemindAtLocal && (
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        className='h-8 w-8 shrink-0 text-muted-foreground'
                        onClick={() => setNewRemindAtLocal('')}
                        title={lang === 'zh-CN' ? '清除提醒时间' : 'Clear'}
                      >
                        <X className='h-3.5 w-3.5' />
                      </Button>
                    )}
                  </div>
                  <div className='flex flex-wrap gap-1'>
                    {buildQuickReminderPresets().map((preset) => (
                      <button
                        key={preset.label}
                        type='button'
                        onClick={() => setNewRemindAtLocal(preset.value)}
                        className={cn(
                          'rounded-md border px-2 py-0.5 text-[10px] transition-colors cursor-pointer',
                          newRemindAtLocal === preset.value
                            ? 'border-primary/50 bg-primary/10 text-primary'
                            : 'border-border/70 bg-background/70 text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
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
                  activeTodos.map((item) => {
                    const reminderLabel = item.remindAt
                      ? formatReminderLabel(item.remindAt)
                      : ''
                    const reminderPast =
                      Boolean(item.remindAt) &&
                      Date.parse(item.remindAt || '') <= Date.now()
                    const isEditingReminder = editingReminderId === item.id

                    return (
                      <div
                        key={item.id}
                        className='group rounded-xl border border-transparent px-2.5 py-2 transition-colors hover:border-border/80 hover:bg-muted/45'
                      >
                        <div className='flex items-start gap-2.5'>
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
                            {reminderLabel && !item.done && (
                              <div className='mt-1 flex items-center gap-1'>
                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px]',
                                    reminderPast
                                      ? 'border-border/60 bg-muted/50 text-muted-foreground'
                                      : 'border-primary/25 bg-primary/8 text-primary'
                                  )}
                                >
                                  <Bell className='h-2.5 w-2.5' />
                                  {reminderPast
                                    ? `${lang === 'zh-CN' ? '已到点' : 'Due'} · ${reminderLabel}`
                                    : reminderLabel}
                                </span>
                              </div>
                            )}
                          </div>
                          <div className='flex shrink-0 items-center gap-0.5 opacity-80 group-hover:opacity-100'>
                            {!item.done && (
                              <Button
                                variant='ghost'
                                size='icon'
                                className={cn(
                                  'h-7 w-7',
                                  item.remindAt
                                    ? 'text-primary hover:text-primary'
                                    : 'text-muted-foreground hover:text-foreground'
                                )}
                                onClick={() => {
                                  if (isEditingReminder) {
                                    setEditingReminderId(null)
                                    setEditingReminderLocal('')
                                  } else {
                                    setEditingReminderId(item.id)
                                    setEditingReminderLocal(
                                      item.remindAt
                                        ? toLocalDatetimeInputValue(new Date(item.remindAt))
                                        : buildQuickReminderPresets()[1]?.value || ''
                                    )
                                  }
                                }}
                                title={
                                  lang === 'zh-CN'
                                    ? '设置单条邮件提醒时间'
                                    : 'Set email reminder'
                                }
                              >
                                <Bell className='h-3.5 w-3.5' />
                              </Button>
                            )}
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

                        {isEditingReminder && (
                          <div className='mt-2 ml-6 space-y-1.5 rounded-lg border border-border/70 bg-background/80 p-2'>
                            <div className='flex items-center gap-1.5'>
                              <Input
                                type='datetime-local'
                                value={editingReminderLocal}
                                onChange={(e) => setEditingReminderLocal(e.target.value)}
                                className='h-7 text-[11px]'
                              />
                              <Button
                                type='button'
                                size='sm'
                                className='h-7 px-2 text-[11px]'
                                onClick={() =>
                                  updateTodoRemindAt(item.id, editingReminderLocal)
                                }
                              >
                                {lang === 'zh-CN' ? '保存' : 'Save'}
                              </Button>
                              {item.remindAt && (
                                <Button
                                  type='button'
                                  variant='ghost'
                                  size='sm'
                                  className='h-7 px-2 text-[11px] text-muted-foreground'
                                  onClick={() => updateTodoRemindAt(item.id, '')}
                                >
                                  {lang === 'zh-CN' ? '清除' : 'Clear'}
                                </Button>
                              )}
                            </div>
                            <div className='flex flex-wrap gap-1'>
                              {buildQuickReminderPresets().map((preset) => (
                                <button
                                  key={preset.label}
                                  type='button'
                                  onClick={() => setEditingReminderLocal(preset.value)}
                                  className='rounded border border-border/70 px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground cursor-pointer'
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })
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
