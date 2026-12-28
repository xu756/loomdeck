import { useState } from 'react'
import {
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  useOpenTabsQuery,
  useSavedSessionsQuery,
  useSaveSessionsMutation,
  useThemeSettingsQuery,
} from '@/hooks/use-harbor-data'
import {
  DEFAULT_THEME_SETTINGS,
  getFaviconUrl,
  openUrlsInTabs,
} from '@/lib/chrome-adapter'
import { t } from '@/lib/i18n'
import { isInternalExtensionUrl } from '@/lib/tab-grouping'
import { createId, extractHostname, formatRelativeTime } from '@/lib/utils'
import type { SavedSession } from '@/types'

export function SessionsPage({ embedded = false }: { embedded?: boolean }) {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: sessions = [] } = useSavedSessionsQuery()
  const { data: tabsData } = useOpenTabsQuery()
  const saveSessions = useSaveSessionsMutation()

  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')

  const lang = theme.language
  const openWebTabs = (tabsData?.tabs ?? []).filter(
    (tab) => !isInternalExtensionUrl(tab.url)
  )

  const handleSaveCurrentWindow = () => {
    if (openWebTabs.length === 0) {
      toast.info(t(lang, 'emptyTabs'))
      return
    }
    const next: SavedSession = {
      id: createId('sess'),
      name: `${lang === 'zh-CN' ? '已存会话' : 'Saved window'} · ${new Date().toLocaleDateString()}`,
      createdAt: Date.now(),
      collapsed: false,
      tabs: openWebTabs.map((tab) => ({
        title: tab.title,
        url: tab.url,
        favIconUrl: tab.favIconUrl,
      })),
    }
    saveSessions.mutate([next, ...sessions])
    toast.success(
      lang === 'zh-CN'
        ? `已保存当前窗口的 ${openWebTabs.length} 个标签页`
        : `Saved ${openWebTabs.length} open tabs`
    )
  }

  const toggleCollapse = (id: string) => {
    saveSessions.mutate(
      sessions.map((s) => (s.id === id ? { ...s, collapsed: !s.collapsed } : s))
    )
  }

  const removeSession = (id: string) => {
    saveSessions.mutate(sessions.filter((s) => s.id !== id))
    toast.success(lang === 'zh-CN' ? '已删除会话' : 'Session deleted')
  }

  const removeTabFromSession = (sessionId: string, tabUrl: string) => {
    saveSessions.mutate(
      sessions
        .map((s) =>
          s.id === sessionId
            ? { ...s, tabs: s.tabs.filter((tab) => tab.url !== tabUrl) }
            : s
        )
        .filter((s) => s.tabs.length > 0)
    )
  }

  const commitRename = (sessionId: string) => {
    const trimmed = renameValue.trim()
    if (trimmed) {
      saveSessions.mutate(
        sessions.map((s) => (s.id === sessionId ? { ...s, name: trimmed } : s))
      )
    }
    setRenamingId(null)
  }

  return (
    <div
      className={
        embedded ? 'space-y-6' : 'mx-auto max-w-4xl space-y-6 px-4 py-7 sm:px-6'
      }
    >
      <div className='flex flex-wrap items-end justify-between gap-4'>
        <div className='space-y-1'>
          <h1 className='text-2xl font-semibold tracking-tight'>
            {t(lang, 'sessionsTitle')}
          </h1>
          <p className='text-sm text-muted-foreground'>
            {lang === 'zh-CN'
              ? '把暂时不看但以后还要回来的标签页整组收藏，随时一键恢复。'
              : 'Keep browsing trails safely folded until you are ready to return.'}
          </p>
        </div>

        <Button onClick={handleSaveCurrentWindow} size='sm' className='gap-1.5'>
          <BookmarkPlus className='h-4 w-4' />
          <span>
            {t(lang, 'saveWindowSession')} ({openWebTabs.length})
          </span>
        </Button>
      </div>

      {sessions.length === 0 ? (
        <Card className='p-10 text-center'>
          <p className='text-sm text-muted-foreground'>
            {t(lang, 'sessionsEmpty')}
          </p>
        </Card>
      ) : (
        <div className='space-y-3'>
          {sessions.map((session) => (
            <Card key={session.id} className='overflow-hidden'>
              <div className='flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-3'>
                <div className='flex items-center gap-2 min-w-0'>
                  <button
                    type='button'
                    onClick={() => toggleCollapse(session.id)}
                    className='rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer'
                    aria-label='Toggle session'
                  >
                    {session.collapsed ? (
                      <ChevronRight className='h-4 w-4' />
                    ) : (
                      <ChevronDown className='h-4 w-4' />
                    )}
                  </button>

                  {renamingId === session.id ? (
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={() => commitRename(session.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(session.id)
                        if (e.key === 'Escape') setRenamingId(null)
                      }}
                      className='rounded border border-ring bg-background px-2 py-0.5 text-sm font-medium outline-none'
                    />
                  ) : (
                    <button
                      type='button'
                      onDoubleClick={() => {
                        setRenamingId(session.id)
                        setRenameValue(session.name)
                      }}
                      className='truncate text-sm font-semibold text-foreground hover:text-primary cursor-pointer'
                      title={
                        lang === 'zh-CN'
                          ? '双击重命名'
                          : 'Double-click to rename'
                      }
                    >
                      {session.name}
                    </button>
                  )}

                  <Badge variant='secondary' className='font-mono text-[11px]'>
                    {session.tabs.length}
                  </Badge>
                  <span className='text-xs text-muted-foreground'>
                    {formatRelativeTime(session.createdAt, lang)}
                  </span>
                </div>

                <div className='flex items-center gap-1.5'>
                  <Button
                    variant='outline'
                    size='sm'
                    className='h-7 gap-1 text-xs'
                    onClick={() =>
                      openUrlsInTabs(session.tabs.map((tab) => tab.url))
                    }
                  >
                    <RotateCcw className='h-3.5 w-3.5' />
                    <span>{t(lang, 'restoreAll')}</span>
                  </Button>
                  <Button
                    variant='ghost'
                    size='icon'
                    className='h-7 w-7 text-muted-foreground hover:text-destructive'
                    onClick={() => removeSession(session.id)}
                    title={lang === 'zh-CN' ? '删除会话' : 'Delete session'}
                  >
                    <Trash2 className='h-3.5 w-3.5' />
                  </Button>
                </div>
              </div>

              {!session.collapsed && (
                <div className='divide-y divide-border/45'>
                  {session.tabs.map((tab) => (
                    <div
                      key={tab.url}
                      className='group flex items-center justify-between gap-3 px-4 py-2 hover:bg-accent/40'
                    >
                      <button
                        type='button'
                        onClick={() => openUrlsInTabs([tab.url])}
                        className='flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer'
                      >
                        <img
                          src={tab.favIconUrl || getFaviconUrl(tab.url, 24)}
                          alt=''
                          className='h-4 w-4 shrink-0 rounded-xs'
                        />
                        <div className='min-w-0 flex-1'>
                          <div className='truncate text-sm text-foreground/95'>
                            {tab.title}
                          </div>
                          <div className='truncate font-mono text-[11px] text-muted-foreground'>
                            {extractHostname(tab.url)}
                          </div>
                        </div>
                      </button>

                      <div className='flex items-center gap-1 opacity-75 group-hover:opacity-100'>
                        <Button
                          variant='ghost'
                          size='icon'
                          className='h-7 w-7 text-muted-foreground hover:text-foreground'
                          onClick={() => openUrlsInTabs([tab.url])}
                        >
                          <ExternalLink className='h-3.5 w-3.5' />
                        </Button>
                        <Button
                          variant='ghost'
                          size='icon'
                          className='h-7 w-7 text-muted-foreground hover:text-destructive'
                          onClick={() =>
                            removeTabFromSession(session.id, tab.url)
                          }
                        >
                          <X className='h-3.5 w-3.5' />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
