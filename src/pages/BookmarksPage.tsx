import { useMemo, useState } from 'react'
import {
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Folder,
  FolderOpen,
  FolderPlus,
  GripVertical,
  LayoutGrid,
  List,
  Pencil,
  Pin,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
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
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  useBookmarksTreeQuery,
  useCreateBookmarkMutation,
  useMoveBookmarkMutation,
  useQuickLinksQuery,
  useRemoveBookmarkMutation,
  useSaveQuickLinksMutation,
  useThemeSettingsQuery,
  useUpdateBookmarkMutation,
} from '@/hooks/use-harbor-data'
import {
  exportBookmarksToNetscapeHtml,
  getBookmarkBreadcrumbPath,
} from '@/lib/bookmark-export'
import {
  findBookmarkNode,
  flattenAllBookmarks,
  isBookmarkFolder,
  isDescendantOf,
} from '@/lib/bookmarks'
import {
  DEFAULT_THEME_SETTINGS,
  getFaviconUrl,
  openUrlsInTabs,
} from '@/lib/chrome-adapter'
import { t } from '@/lib/i18n'
import {
  cn,
  createId,
  extractHostname,
  normalizeExternalUrl,
} from '@/lib/utils'
import type { BookmarkNode } from '@/types'

interface FolderTreeProps {
  nodes: BookmarkNode[]
  selectedId: string
  expandedIds: Set<string>
  draggedId: string | null
  dropTargetFolderId: string | null
  depth?: number
  onSelect: (id: string) => void
  onToggleExpand: (id: string) => void
  onDragOverFolder: (e: React.DragEvent, folderId: string) => void
  onDropOnFolder: (e: React.DragEvent, folderId: string) => void
  onDragLeaveFolder: () => void
}

function FolderTree({
  nodes,
  selectedId,
  expandedIds,
  draggedId,
  dropTargetFolderId,
  depth = 0,
  onSelect,
  onToggleExpand,
  onDragOverFolder,
  onDropOnFolder,
  onDragLeaveFolder,
}: FolderTreeProps) {
  return (
    <div className='space-y-0.5'>
      {nodes
        .filter((n) => isBookmarkFolder(n))
        .map((folder) => {
          const childFolders = (folder.children ?? []).filter(isBookmarkFolder)
          const hasSubFolders = childFolders.length > 0
          const isExpanded = expandedIds.has(folder.id)
          const isSelected = selectedId === folder.id
          const isDropTarget =
            dropTargetFolderId === folder.id && draggedId !== folder.id

          return (
            <div key={folder.id}>
              <div
                onDragOver={(e) => onDragOverFolder(e, folder.id)}
                onDragLeave={onDragLeaveFolder}
                onDrop={(e) => onDropOnFolder(e, folder.id)}
                style={{ paddingLeft: `${depth * 14 + 8}px` }}
                className={cn(
                  'group flex items-center gap-1.5 rounded-xl pr-2.5 py-2 text-xs transition-all cursor-pointer',
                  isSelected
                    ? 'bg-primary text-primary-foreground font-medium shadow-2xs'
                    : 'text-foreground/85 hover:bg-accent/70',
                  isDropTarget &&
                    'ring-2 ring-primary bg-primary/15 text-foreground'
                )}
                onClick={() => onSelect(folder.id)}
              >
                <button
                  type='button'
                  onClick={(e) => {
                    e.stopPropagation()
                    if (hasSubFolders) onToggleExpand(folder.id)
                  }}
                  aria-label='Toggle folder'
                  className={cn(
                    'flex h-4 w-4 shrink-0 items-center justify-center rounded',
                    hasSubFolders
                      ? 'hover:bg-black/10 cursor-pointer'
                      : 'opacity-0 pointer-events-none'
                  )}
                >
                  {isExpanded ? (
                    <ChevronDown className='h-3 w-3' />
                  ) : (
                    <ChevronRight className='h-3 w-3' />
                  )}
                </button>
                {isSelected ? (
                  <FolderOpen className='h-3.5 w-3.5 shrink-0' />
                ) : (
                  <Folder className='h-3.5 w-3.5 shrink-0 text-primary/75' />
                )}
                <span className='min-w-0 flex-1 truncate'>
                  {folder.title || 'Untitled'}
                </span>
                <span
                  className={cn(
                    'font-mono text-[10px]',
                    isSelected
                      ? 'text-primary-foreground/80'
                      : 'text-muted-foreground'
                  )}
                >
                  {folder.children?.length ?? 0}
                </span>
              </div>

              {hasSubFolders && isExpanded && (
                <FolderTree
                  nodes={childFolders}
                  selectedId={selectedId}
                  expandedIds={expandedIds}
                  draggedId={draggedId}
                  dropTargetFolderId={dropTargetFolderId}
                  depth={depth + 1}
                  onSelect={onSelect}
                  onToggleExpand={onToggleExpand}
                  onDragOverFolder={onDragOverFolder}
                  onDropOnFolder={onDropOnFolder}
                  onDragLeaveFolder={onDragLeaveFolder}
                />
              )}
            </div>
          )
        })}
    </div>
  )
}

export function BookmarksPage() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: tree = [] } = useBookmarksTreeQuery()
  const { data: quickLinks = [] } = useQuickLinksQuery()

  const createBookmark = useCreateBookmarkMutation()
  const updateBookmark = useUpdateBookmarkMutation()
  const removeBookmark = useRemoveBookmarkMutation()
  const moveBookmark = useMoveBookmarkMutation()
  const saveQuickLinks = useSaveQuickLinksMutation()

  const lang = theme.language
  const rootFolders = useMemo(() => tree[0]?.children ?? [], [tree])
  const defaultFolderId = rootFolders[0]?.id ?? '1'

  const [selectedFolderId, setSelectedFolderId] = useState<string>('')
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(['1', '2'])
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')

  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dropTargetItemId, setDropTargetItemId] = useState<string | null>(null)
  const [dropTargetFolderId, setDropTargetFolderId] = useState<string | null>(
    null
  )

  const [dialogMode, setDialogMode] = useState<
    null | 'create-bookmark' | 'create-folder' | 'edit'
  >(null)
  const [editingNode, setEditingNode] = useState<BookmarkNode | null>(null)
  const [titleInput, setTitleInput] = useState('')
  const [urlInput, setUrlInput] = useState('')

  const effectiveFolderId = selectedFolderId || defaultFolderId
  const currentFolder = useMemo(
    () => findBookmarkNode(tree, effectiveFolderId) ?? rootFolders[0] ?? null,
    [tree, effectiveFolderId, rootFolders]
  )

  const totalBookmarkCount = useMemo(
    () => flattenAllBookmarks(tree).length,
    [tree]
  )

  const displayedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (q) {
      return flattenAllBookmarks(tree).filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          (item.url ?? '').toLowerCase().includes(q)
      )
    }
    return currentFolder?.children ?? []
  }, [searchQuery, tree, currentFolder])

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const openCreateBookmark = () => {
    setEditingNode(null)
    setTitleInput('')
    setUrlInput('')
    setDialogMode('create-bookmark')
  }

  const openCreateFolder = () => {
    setEditingNode(null)
    setTitleInput('')
    setUrlInput('')
    setDialogMode('create-folder')
  }

  const openEditNode = (node: BookmarkNode) => {
    setEditingNode(node)
    setTitleInput(node.title)
    setUrlInput(node.url ?? '')
    setDialogMode('edit')
  }

  const handleDialogSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const cleanTitle = titleInput.trim()
    if (!cleanTitle) return

    if (dialogMode === 'create-folder') {
      createBookmark.mutate(
        { parentId: effectiveFolderId, title: cleanTitle },
        {
          onSuccess: () => {
            setExpandedIds((prev) => new Set(prev).add(effectiveFolderId))
            toast.success(lang === 'zh-CN' ? '已创建文件夹' : 'Folder created')
          },
        }
      )
    } else if (dialogMode === 'create-bookmark') {
      const cleanUrl = normalizeExternalUrl(urlInput)
      if (!cleanUrl) return
      createBookmark.mutate(
        { parentId: effectiveFolderId, title: cleanTitle, url: cleanUrl },
        {
          onSuccess: () =>
            toast.success(lang === 'zh-CN' ? '已添加书签' : 'Bookmark added'),
        }
      )
    } else if (dialogMode === 'edit' && editingNode) {
      const changes: { title: string; url?: string } = { title: cleanTitle }
      if (!isBookmarkFolder(editingNode)) {
        const cleanUrl = normalizeExternalUrl(urlInput)
        if (!cleanUrl) return
        changes.url = cleanUrl
      }
      updateBookmark.mutate(
        { id: editingNode.id, changes },
        {
          onSuccess: () =>
            toast.success(lang === 'zh-CN' ? '已保存修改' : 'Changes saved'),
        }
      )
    }
    setDialogMode(null)
  }

  const handleDelete = (node: BookmarkNode) => {
    const folder = isBookmarkFolder(node)
    if (folder && (node.children?.length ?? 0) > 0) {
      const ok = window.confirm(
        lang === 'zh-CN'
          ? `确定删除文件夹「${node.title}」及其内部的 ${node.children?.length} 项内容吗？`
          : `Delete folder "${node.title}" and all ${node.children?.length} items inside?`
      )
      if (!ok) return
    }
    removeBookmark.mutate(
      { id: node.id, isFolder: folder },
      {
        onSuccess: () => {
          if (selectedFolderId === node.id) {
            setSelectedFolderId(defaultFolderId)
          }
          toast.success(lang === 'zh-CN' ? '已删除' : 'Deleted')
        },
      }
    )
  }

  const handlePinToQuickLinks = (node: BookmarkNode) => {
    if (!node.url) return
    if (quickLinks.some((q) => q.url === node.url)) {
      toast.info(
        lang === 'zh-CN'
          ? '已在起始页快捷方式中'
          : 'Already pinned to Start Page'
      )
      return
    }
    saveQuickLinks.mutate([
      ...quickLinks,
      {
        id: createId('ql'),
        title: node.title.slice(0, 22) || extractHostname(node.url),
        url: node.url,
        iconType: 'site',
      },
    ])
    toast.success(
      lang === 'zh-CN' ? '已固定到起始页快捷方式' : 'Pinned to Start Page'
    )
  }

  const handleDropOnFolder = (e: React.DragEvent, targetFolderId: string) => {
    e.preventDefault()
    e.stopPropagation()
    const sourceId = draggedId || e.dataTransfer.getData('text/plain')
    setDropTargetFolderId(null)
    setDropTargetItemId(null)
    setDraggedId(null)

    if (!sourceId || sourceId === targetFolderId) return
    if (isDescendantOf(tree, sourceId, targetFolderId)) {
      toast.error(
        lang === 'zh-CN'
          ? '不能将文件夹移入自身子目录'
          : 'Cannot move a folder into itself'
      )
      return
    }

    moveBookmark.mutate(
      { id: sourceId, destination: { parentId: targetFolderId } },
      {
        onSuccess: () =>
          toast.success(
            lang === 'zh-CN' ? '已移动到目标文件夹' : 'Moved to folder'
          ),
      }
    )
  }

  const handleDropOnRow = (
    e: React.DragEvent,
    targetItem: BookmarkNode,
    targetIdx: number
  ) => {
    e.preventDefault()
    e.stopPropagation()
    const sourceId = draggedId || e.dataTransfer.getData('text/plain')
    setDropTargetItemId(null)
    setDropTargetFolderId(null)
    setDraggedId(null)

    if (!sourceId || sourceId === targetItem.id || searchQuery.trim()) return
    const parentId = targetItem.parentId || effectiveFolderId
    if (isDescendantOf(tree, sourceId, parentId)) return

    moveBookmark.mutate({
      id: sourceId,
      destination: { parentId, index: targetIdx },
    })
  }

  const breadcrumbs = useMemo(
    () => getBookmarkBreadcrumbPath(tree, effectiveFolderId),
    [tree, effectiveFolderId]
  )

  const directFolderBookmarks = useMemo(
    () => (currentFolder?.children ?? []).filter((item) => Boolean(item.url)),
    [currentFolder]
  )

  const handleExportHtml = () => {
    const html = exportBookmarksToNetscapeHtml(tree)
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `loomdeck-bookmarks-${new Date().toISOString().slice(0, 10)}.html`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(
      lang === 'zh-CN' ? '已导出标准 HTML 书签文件' : 'Bookmarks HTML exported'
    )
  }

  const handleOpenAllInFolder = () => {
    if (directFolderBookmarks.length === 0) return
    if (directFolderBookmarks.length > 8) {
      const ok = window.confirm(
        lang === 'zh-CN'
          ? `确定一次性打开此文件夹内的 ${directFolderBookmarks.length} 个网页吗？`
          : `Open all ${directFolderBookmarks.length} bookmarks in this folder?`
      )
      if (!ok) return
    }
    openUrlsInTabs(directFolderBookmarks.map((b) => b.url!).filter(Boolean))
  }

  return (
    <div className='mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6'>
      {/* Editorial Header */}
      <div className='flex flex-wrap items-end justify-between gap-4'>
        <div className='space-y-1'>
          <div className='flex items-center gap-2.5'>
            <h1 className='text-2xl sm:text-3xl font-semibold tracking-tight'>
              {t(lang, 'bookmarksTitle')}
            </h1>
            <Badge variant='secondary' className='font-mono text-[11px]'>
              {totalBookmarkCount}
            </Badge>
          </div>
          <p className='text-sm text-muted-foreground'>
            {t(lang, 'bookmarksSubtitle')}
          </p>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <Button
            variant='outline'
            size='sm'
            className='gap-1.5'
            onClick={handleExportHtml}
          >
            <Download className='h-3.5 w-3.5' />
            <span className='hidden sm:inline'>
              {lang === 'zh-CN' ? '导出 HTML' : 'Export HTML'}
            </span>
          </Button>
          <Button
            variant='outline'
            size='sm'
            className='gap-1.5'
            onClick={openCreateFolder}
          >
            <FolderPlus className='h-4 w-4' />
            <span>{lang === 'zh-CN' ? '新建文件夹' : 'New folder'}</span>
          </Button>
          <Button size='sm' className='gap-1.5' onClick={openCreateBookmark}>
            <BookmarkPlus className='h-4 w-4' />
            <span>{lang === 'zh-CN' ? '新建书签' : 'Add bookmark'}</span>
          </Button>
        </div>
      </div>

      {/* Dual-Pane Finder-Style Workspace */}
      <div className='grid grid-cols-1 gap-5 md:grid-cols-[260px_1fr] md:items-start'>
        <Card className='p-3 md:sticky md:top-20'>
          <div className='mb-2.5 flex items-center justify-between px-2'>
            <span className='text-[11px] font-semibold uppercase tracking-wider text-muted-foreground'>
              {lang === 'zh-CN' ? '收藏目录' : 'Folders'}
            </span>
            <span className='text-[10px] text-muted-foreground/80'>
              {lang === 'zh-CN' ? '拖入归类' : 'Drop to move'}
            </span>
          </div>
          <ScrollArea className='max-h-[540px]'>
            <FolderTree
              nodes={rootFolders}
              selectedId={effectiveFolderId}
              expandedIds={expandedIds}
              draggedId={draggedId}
              dropTargetFolderId={dropTargetFolderId}
              onSelect={(id) => {
                setSelectedFolderId(id)
                setSearchQuery('')
              }}
              onToggleExpand={toggleExpand}
              onDragOverFolder={(e, folderId) => {
                e.preventDefault()
                if (dropTargetFolderId !== folderId)
                  setDropTargetFolderId(folderId)
              }}
              onDragLeaveFolder={() => setDropTargetFolderId(null)}
              onDropOnFolder={handleDropOnFolder}
            />
          </ScrollArea>
        </Card>

        <div className='space-y-3.5'>
          {/* Search + View Toggle Toolbar */}
          <div className='flex flex-wrap items-center gap-2.5'>
            <div className='relative flex-1 min-w-[220px]'>
              <Search className='pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground' />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'zh-CN'
                    ? '搜索电脑上的全部书签...'
                    : 'Search all bookmarks...'
                }
                className='pl-9 paper-surface'
              />
            </div>

            <div className='flex items-center rounded-xl border border-border/70 bg-muted/60 p-0.5'>
              <button
                type='button'
                onClick={() => setViewMode('list')}
                aria-label='List view'
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-lg transition-all cursor-pointer',
                  viewMode === 'list'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <List className='h-3.5 w-3.5' />
              </button>
              <button
                type='button'
                onClick={() => setViewMode('grid')}
                aria-label='Grid view'
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-lg transition-all cursor-pointer',
                  viewMode === 'grid'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <LayoutGrid className='h-3.5 w-3.5' />
              </button>
            </div>
          </div>

          <Card className='overflow-hidden'>
            <div className='flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-3'>
              <div className='flex flex-wrap items-center gap-1.5 text-xs font-semibold min-w-0'>
                <FolderOpen className='h-3.5 w-3.5 shrink-0 text-primary' />
                {searchQuery.trim() ? (
                  <span>
                    {lang === 'zh-CN'
                      ? `搜索结果：「${searchQuery.trim()}」`
                      : `Results for "${searchQuery.trim()}"`}
                  </span>
                ) : (
                  <nav
                    aria-label='Breadcrumb'
                    className='flex flex-wrap items-center gap-1'
                  >
                    {breadcrumbs.map((crumb, idx) => (
                      <span
                        key={crumb.id}
                        className='inline-flex items-center gap-1'
                      >
                        {idx > 0 && (
                          <ChevronRight className='h-3 w-3 text-muted-foreground/60' />
                        )}
                        <button
                          type='button'
                          onClick={() => setSelectedFolderId(crumb.id)}
                          className={cn(
                            'rounded px-1 py-0.5 transition-colors cursor-pointer',
                            idx === breadcrumbs.length - 1
                              ? 'text-foreground'
                              : 'text-muted-foreground hover:bg-accent hover:text-foreground font-normal'
                          )}
                        >
                          {crumb.title}
                        </button>
                      </span>
                    ))}
                  </nav>
                )}
                <Badge variant='secondary' className='font-mono text-[10px]'>
                  {displayedItems.length}
                </Badge>
              </div>
              <div className='flex items-center gap-2'>
                {!searchQuery.trim() && directFolderBookmarks.length > 0 && (
                  <Button
                    variant='ghost'
                    size='sm'
                    className='h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground'
                    onClick={handleOpenAllInFolder}
                  >
                    <ExternalLink className='h-3 w-3' />
                    <span>
                      {lang === 'zh-CN'
                        ? `全部打开 (${directFolderBookmarks.length})`
                        : `Open all (${directFolderBookmarks.length})`}
                    </span>
                  </Button>
                )}
              </div>
            </div>

            {displayedItems.length === 0 ? (
              <div className='p-12 text-center text-xs text-muted-foreground'>
                {searchQuery.trim()
                  ? lang === 'zh-CN'
                    ? '未找到匹配的书签。'
                    : 'No matching bookmarks found.'
                  : lang === 'zh-CN'
                    ? '此文件夹为空，点击右上角添加书签或新建子文件夹。'
                    : 'This folder is empty. Add a bookmark or subfolder above.'}
              </div>
            ) : viewMode === 'list' ? (
              <div className='divide-y divide-border/45'>
                {displayedItems.map((item, idx) => {
                  const isFolder = isBookmarkFolder(item)
                  const isDragging = draggedId === item.id
                  const isDropTarget =
                    dropTargetItemId === item.id && draggedId !== item.id

                  return (
                    <div
                      key={item.id}
                      draggable={!searchQuery.trim()}
                      onDragStart={(e) => {
                        setDraggedId(item.id)
                        e.dataTransfer.setData('text/plain', item.id)
                        e.dataTransfer.effectAllowed = 'move'
                      }}
                      onDragOver={(e) => {
                        if (searchQuery.trim()) return
                        e.preventDefault()
                        if (dropTargetItemId !== item.id)
                          setDropTargetItemId(item.id)
                      }}
                      onDragLeave={() => {
                        if (dropTargetItemId === item.id)
                          setDropTargetItemId(null)
                      }}
                      onDrop={(e) => handleDropOnRow(e, item, idx)}
                      onDragEnd={() => {
                        setDraggedId(null)
                        setDropTargetItemId(null)
                        setDropTargetFolderId(null)
                      }}
                      className={cn(
                        'group flex items-center gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-accent/45',
                        isDragging && 'opacity-45',
                        isDropTarget &&
                          'border-t-2 border-t-primary bg-primary/8'
                      )}
                    >
                      {!searchQuery.trim() && (
                        <GripVertical className='h-4 w-4 shrink-0 cursor-grab text-muted-foreground/45 group-hover:text-muted-foreground' />
                      )}

                      <button
                        type='button'
                        onClick={() => {
                          if (isFolder) {
                            setSelectedFolderId(item.id)
                            setExpandedIds((prev) => new Set(prev).add(item.id))
                          } else if (item.url) {
                            openUrlsInTabs([item.url])
                          }
                        }}
                        className='flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md'
                      >
                        <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border/55 bg-secondary/65'>
                          {isFolder ? (
                            <Folder className='h-4 w-4 text-primary' />
                          ) : (
                            <img
                              src={getFaviconUrl(item.url ?? '', 24)}
                              alt=''
                              className='h-4 w-4 rounded-xs object-contain'
                            />
                          )}
                        </span>
                        <div className='min-w-0 flex-1'>
                          <div className='flex items-center gap-2'>
                            <span className='truncate text-sm font-medium text-foreground/95'>
                              {item.title ||
                                (isFolder ? 'Untitled Folder' : item.url)}
                            </span>
                            {isFolder && (
                              <Badge
                                variant='outline'
                                className='h-4 px-1.5 font-mono text-[10px]'
                              >
                                {item.children?.length ?? 0}
                              </Badge>
                            )}
                          </div>
                          {item.url && (
                            <div className='truncate font-mono text-[11px] text-muted-foreground'>
                              {extractHostname(item.url)}
                            </div>
                          )}
                        </div>
                      </button>

                      <div className='flex shrink-0 items-center gap-0.5 opacity-75 transition-opacity group-hover:opacity-100'>
                        {!isFolder && item.url && (
                          <>
                            <Button
                              variant='ghost'
                              size='icon'
                              className='h-7 w-7 text-muted-foreground hover:text-primary'
                              onClick={() => handlePinToQuickLinks(item)}
                              title={
                                lang === 'zh-CN'
                                  ? '固定到起始页快捷方式'
                                  : 'Pin to Start Page'
                              }
                            >
                              <Pin className='h-3.5 w-3.5' />
                            </Button>
                            <Button
                              variant='ghost'
                              size='icon'
                              className='h-7 w-7 text-muted-foreground hover:text-foreground'
                              onClick={() => openUrlsInTabs([item.url!])}
                              title={
                                lang === 'zh-CN'
                                  ? '新标签打开'
                                  : 'Open in new tab'
                              }
                            >
                              <ExternalLink className='h-3.5 w-3.5' />
                            </Button>
                          </>
                        )}
                        <Button
                          variant='ghost'
                          size='icon'
                          className='h-7 w-7 text-muted-foreground hover:text-foreground'
                          onClick={() => openEditNode(item)}
                          title={lang === 'zh-CN' ? '修改' : 'Edit'}
                        >
                          <Pencil className='h-3.5 w-3.5' />
                        </Button>
                        <Button
                          variant='ghost'
                          size='icon'
                          className='h-7 w-7 text-muted-foreground hover:text-destructive'
                          onClick={() => handleDelete(item)}
                          title={lang === 'zh-CN' ? '删除' : 'Delete'}
                        >
                          <Trash2 className='h-3.5 w-3.5' />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className='grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-2 lg:grid-cols-3'>
                {displayedItems.map((item, idx) => {
                  const isFolder = isBookmarkFolder(item)
                  const isDragging = draggedId === item.id
                  const isDropTarget =
                    dropTargetItemId === item.id && draggedId !== item.id

                  return (
                    <div
                      key={item.id}
                      draggable={!searchQuery.trim()}
                      onDragStart={(e) => {
                        setDraggedId(item.id)
                        e.dataTransfer.setData('text/plain', item.id)
                        e.dataTransfer.effectAllowed = 'move'
                      }}
                      onDragOver={(e) => {
                        if (searchQuery.trim()) return
                        e.preventDefault()
                        if (dropTargetItemId !== item.id)
                          setDropTargetItemId(item.id)
                      }}
                      onDragLeave={() => {
                        if (dropTargetItemId === item.id)
                          setDropTargetItemId(null)
                      }}
                      onDrop={(e) => handleDropOnRow(e, item, idx)}
                      onDragEnd={() => {
                        setDraggedId(null)
                        setDropTargetItemId(null)
                        setDropTargetFolderId(null)
                      }}
                      className={cn(
                        'group relative flex items-center gap-3 rounded-xl border border-border/75 bg-background/60 p-3 transition-all hover:border-primary/45 hover:bg-background/90',
                        isDragging && 'opacity-45',
                        isDropTarget && 'ring-2 ring-primary'
                      )}
                    >
                      <button
                        type='button'
                        onClick={() => {
                          if (isFolder) {
                            setSelectedFolderId(item.id)
                            setExpandedIds((prev) => new Set(prev).add(item.id))
                          } else if (item.url) {
                            openUrlsInTabs([item.url])
                          }
                        }}
                        className='flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer'
                      >
                        <span className='flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-secondary/75'>
                          {isFolder ? (
                            <Folder className='h-4 w-4 text-primary' />
                          ) : (
                            <img
                              src={getFaviconUrl(item.url ?? '', 24)}
                              alt=''
                              className='h-4.5 w-4.5 rounded-xs object-contain'
                            />
                          )}
                        </span>
                        <div className='min-w-0 flex-1'>
                          <div className='truncate text-xs font-semibold text-foreground/95'>
                            {item.title || (isFolder ? 'Untitled' : item.url)}
                          </div>
                          <div className='truncate font-mono text-[10px] text-muted-foreground'>
                            {isFolder
                              ? `${item.children?.length ?? 0} ${lang === 'zh-CN' ? '项' : 'items'}`
                              : extractHostname(item.url ?? '')}
                          </div>
                        </div>
                      </button>

                      <div className='absolute right-1.5 top-1.5 flex gap-0.5 rounded-lg bg-popover/90 p-0.5 opacity-0 shadow-xs transition-opacity group-hover:opacity-100'>
                        {!isFolder && item.url && (
                          <button
                            type='button'
                            onClick={() => handlePinToQuickLinks(item)}
                            className='rounded p-1 text-muted-foreground hover:bg-accent hover:text-primary cursor-pointer'
                            title={lang === 'zh-CN' ? '固定到起始页' : 'Pin'}
                          >
                            <Pin className='h-3 w-3' />
                          </button>
                        )}
                        <button
                          type='button'
                          onClick={() => openEditNode(item)}
                          className='rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer'
                          title={lang === 'zh-CN' ? '修改' : 'Edit'}
                        >
                          <Pencil className='h-3 w-3' />
                        </button>
                        <button
                          type='button'
                          onClick={() => handleDelete(item)}
                          className='rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer'
                          title={lang === 'zh-CN' ? '删除' : 'Delete'}
                        >
                          <Trash2 className='h-3 w-3' />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Create / Edit Dialog */}
      <Dialog
        open={dialogMode !== null}
        onOpenChange={(o) => !o && setDialogMode(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialogMode === 'create-folder'
                ? lang === 'zh-CN'
                  ? '新建文件夹'
                  : 'Create folder'
                : dialogMode === 'create-bookmark'
                  ? lang === 'zh-CN'
                    ? '新建书签'
                    : 'Add bookmark'
                  : editingNode && isBookmarkFolder(editingNode)
                    ? lang === 'zh-CN'
                      ? '重命名文件夹'
                      : 'Rename folder'
                    : lang === 'zh-CN'
                      ? '编辑书签'
                      : 'Edit bookmark'}
            </DialogTitle>
            <DialogDescription>
              {currentFolder
                ? `${lang === 'zh-CN' ? '当前目录：' : 'Folder: '}${currentFolder.title}`
                : ''}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleDialogSubmit} className='space-y-3'>
            <div className='space-y-1.5'>
              <Label htmlFor='bm-title'>
                {lang === 'zh-CN' ? '名称' : 'Title'}
              </Label>
              <Input
                id='bm-title'
                autoFocus
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder={
                  dialogMode === 'create-folder'
                    ? lang === 'zh-CN'
                      ? '例如：设计灵感、开发文档'
                      : 'e.g. Engineering Docs'
                    : lang === 'zh-CN'
                      ? '书签标题'
                      : 'Bookmark title'
                }
                required
              />
            </div>

            {(dialogMode === 'create-bookmark' ||
              (dialogMode === 'edit' &&
                editingNode &&
                !isBookmarkFolder(editingNode))) && (
              <div className='space-y-1.5'>
                <Label htmlFor='bm-url'>URL</Label>
                <Input
                  id='bm-url'
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder='https://example.com'
                  required
                />
              </div>
            )}

            <DialogFooter>
              <Button
                type='button'
                variant='outline'
                onClick={() => setDialogMode(null)}
              >
                {lang === 'zh-CN' ? '取消' : 'Cancel'}
              </Button>
              <Button type='submit'>
                {lang === 'zh-CN' ? '保存' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
