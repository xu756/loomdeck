import { useState } from 'react'
import {
  Archive,
  CheckSquare,
  ChevronDown,
  ChevronRight,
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
import { Textarea } from '@/components/ui/textarea'
import {
  useSaveTodosMutation,
  useThemeSettingsQuery,
  useTodosQuery,
} from '@/hooks/use-harbor-data'
import { DEFAULT_THEME_SETTINGS } from '@/lib/chrome-adapter'
import { t } from '@/lib/i18n'
import { cn, createId } from '@/lib/utils'
import type { TodoItem } from '@/types'

export function TodosDrawer() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: todos = [] } = useTodosQuery()
  const saveTodos = useSaveTodosMutation()

  const [newTitle, setNewTitle] = useState('')
  const [newNote, setNewNote] = useState('')
  const [showNoteInput, setShowNoteInput] = useState(false)
  const [search, setSearch] = useState('')
  const [archiveOpen, setArchiveOpen] = useState(false)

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
        {pendingCount > 0 && (
          <Badge
            variant='default'
            className='h-4.5 min-w-4.5 justify-center px-1.5 text-[10px]'
          >
            {pendingCount}
          </Badge>
        )}
      </SheetTrigger>
      <SheetContent className='gap-4'>
        <SheetHeader>
          <SheetTitle>{t(lang, 'todosTitle')}</SheetTitle>
          <SheetDescription>
            {lang === 'zh-CN'
              ? '随手记下当前浏览上下文的后续事项，全部保存在本地。'
              : 'Lightweight local tasks anchored right beside your tabs.'}
          </SheetDescription>
        </SheetHeader>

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
      </SheetContent>
    </Sheet>
  )
}
