import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  Bookmark,
  Command,
  Compass,
  Container,
  Copy,
  Layers,
  Link2,
  Search,
  Settings2,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  useAcceleratorSettingsQuery,
  useBookmarksTreeQuery,
  useOpenTabsQuery,
  useQuickLinksQuery,
  useThemeSettingsQuery,
} from '@/hooks/use-harbor-data'
import { flattenAllBookmarks } from '@/lib/bookmarks'
import {
  DEFAULT_THEME_SETTINGS,
  focusTab,
  getFaviconUrl,
  openUrlsInTabs,
} from '@/lib/chrome-adapter'
import {
  buildHuggingFaceCommand,
  parseHuggingFaceResource,
} from '@/lib/dev-mirrors'
import { evaluateQuickDevTools } from '@/lib/dev-tools'
import {
  buildDockerCommand,
  buildGitHubCommand,
  DEFAULT_ACCELERATOR_SETTINGS,
  parseGitHubResource,
} from '@/lib/gh-proxy'
import { isInternalExtensionUrl } from '@/lib/tab-grouping'
import { cn, copyToClipboard, extractHostname } from '@/lib/utils'

interface CommandActionItem {
  id: string
  section: string
  label: string
  sublabel?: string
  iconUrl?: string
  kind: 'nav' | 'boost' | 'link' | 'tab' | 'bookmark'
  onSelect: () => void
}

export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const navigate = useNavigate()

  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: accel = DEFAULT_ACCELERATOR_SETTINGS } =
    useAcceleratorSettingsQuery()
  const { data: quickLinks = [] } = useQuickLinksQuery()
  const { data: tabsData } = useOpenTabsQuery()
  const { data: bookmarkTree = [] } = useBookmarksTreeQuery()

  const lang = theme.language

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((v) => !v)
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault()
        setOpen(false)
        navigate({ to: '/settings' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate])

  const trimmed = query.trim()
  const q = trimmed.toLowerCase()

  const items = useMemo<CommandActionItem[]>(() => {
    const list: CommandActionItem[] = []

    // 0. Instant developer micro-tools (UUID / timestamp / Base64 / URL / DOI / JSON)
    if (trimmed) {
      const devToolHits = evaluateQuickDevTools(trimmed)
      for (const hit of devToolHits) {
        list.push({
          id: hit.id,
          section: lang === 'zh-CN' ? '开发微工具' : 'Dev Micro-Tools',
          label: hit.label,
          sublabel: hit.value,
          kind: 'boost',
          onSelect: async () => {
            if (hit.action === 'open') {
              await openUrlsInTabs([hit.value])
            } else {
              await copyToClipboard(hit.value)
              toast.success(lang === 'zh-CN' ? '已复制结果' : 'Copied result')
            }
          },
        })
      }
    }

    // 1. Smart instant GH-Proxy / Hugging Face / Docker boost
    if (trimmed) {
      const parsedGh = parseGitHubResource(trimmed, accel.customDomains)
      const parsedHf = !parsedGh.valid ? parseHuggingFaceResource(trimmed) : null
      if (parsedGh.valid) {
        const directUrl = buildGitHubCommand({
          domain: accel.activeDomain,
          resource: parsedGh,
          mode: 'raw',
        })
        const cloneCmd = buildGitHubCommand({
          domain: accel.activeDomain,
          resource: parsedGh,
          mode: 'git_clone',
        })
        list.push({
          id: 'boost-gh-direct',
          section: lang === 'zh-CN' ? '即时加速' : 'Instant Boost',
          label:
            lang === 'zh-CN'
              ? '复制 GH-Proxy 加速链接'
              : 'Copy GH-Proxy accelerated URL',
          sublabel: directUrl,
          kind: 'boost',
          onSelect: async () => {
            await copyToClipboard(directUrl)
            toast.success(
              lang === 'zh-CN' ? '已复制加速链接' : 'Accelerated URL copied'
            )
          },
        })
        if (parsedGh.owner && parsedGh.repo) {
          list.push({
            id: 'boost-gh-clone',
            section: lang === 'zh-CN' ? '即时加速' : 'Instant Boost',
            label:
              lang === 'zh-CN'
                ? '复制 git clone 加速命令'
                : 'Copy accelerated git clone',
            sublabel: cloneCmd,
            kind: 'boost',
            onSelect: async () => {
              await copyToClipboard(cloneCmd)
              toast.success(
                lang === 'zh-CN'
                  ? '已复制 git clone 命令'
                  : 'Clone command copied'
              )
            },
          })
        }
      } else if (parsedHf?.valid) {
        const hfMirror = accel.hfMirrorDomain || 'hf-mirror.com'
        const cliCmd = buildHuggingFaceCommand({
          mirrorHost: hfMirror,
          resource: parsedHf,
          mode: 'hf_cli',
        })
        list.push({
          id: 'boost-hf-cli',
          section: lang === 'zh-CN' ? '即时加速' : 'Instant Boost',
          label:
            lang === 'zh-CN'
              ? `复制 Hugging Face 镜像下载命令 (${hfMirror})`
              : `Copy Hugging Face CLI download (${hfMirror})`,
          sublabel: cliCmd,
          kind: 'boost',
          onSelect: async () => {
            await copyToClipboard(cliCmd)
            toast.success(
              lang === 'zh-CN' ? '已复制 HF 镜像命令' : 'HF CLI command copied'
            )
          },
        })
      } else if (
        /^(?:docker\s+pull\s+|podman\s+pull\s+)?[a-z0-9._/-]+:[a-z0-9._-]+$/i.test(
          trimmed
        ) ||
        /^(?:ghcr\.io|gcr\.io|registry\.k8s\.io|quay\.io|mcr\.microsoft\.com)\/\S+$/i.test(
          trimmed
        )
      ) {
        const dockerCmd = buildDockerCommand(
          accel.activeDomain,
          trimmed,
          'docker_pull',
          accel.customDomains
        )
        if (dockerCmd) {
          list.push({
            id: 'boost-docker',
            section: lang === 'zh-CN' ? '即时加速' : 'Instant Boost',
            label:
              lang === 'zh-CN'
                ? '复制 Docker 加速拉取命令'
                : 'Copy accelerated docker pull',
            sublabel: dockerCmd,
            kind: 'boost',
            onSelect: async () => {
              await copyToClipboard(dockerCmd)
              toast.success(
                lang === 'zh-CN'
                  ? '已复制 Docker 命令'
                  : 'Docker command copied'
              )
            },
          })
        }
      }
    }

    // 2. Navigation routes (shown when empty or matching)
    const routes: Array<{
      to: '/' | '/tabs' | '/bookmarks' | '/accelerator' | '/settings'
      label: string
      keywords: string
    }> = [
      {
        to: '/',
        label: lang === 'zh-CN' ? '前往起始页' : 'Go to Start Page',
        keywords: 'home start 起始页 首页',
      },
      {
        to: '/tabs',
        label: lang === 'zh-CN' ? '前往标签页与会话' : 'Go to Tabs & Sessions',
        keywords: 'tabs sessions 标签页 会话',
      },
      {
        to: '/bookmarks',
        label: lang === 'zh-CN' ? '前往浏览器书签' : 'Go to Bookmarks',
        keywords: 'bookmarks 书签 收藏',
      },
      {
        to: '/accelerator',
        label:
          lang === 'zh-CN'
            ? '前往 GH-Proxy 加速工坊'
            : 'Go to GH-Proxy Accelerator',
        keywords: 'github docker proxy 加速',
      },
      {
        to: '/settings',
        label: lang === 'zh-CN' ? '前往偏好与设置 (⌘,)' : 'Go to Settings (⌘,)',
        keywords: 'settings preferences wallpaper token 设置 壁纸',
      },
    ]
    for (const r of routes) {
      if (!q || r.label.toLowerCase().includes(q) || r.keywords.includes(q)) {
        list.push({
          id: `nav-${r.to}`,
          section: lang === 'zh-CN' ? '页面导航' : 'Navigate',
          label: r.label,
          kind: 'nav',
          onSelect: () => navigate({ to: r.to }),
        })
      }
    }

    // 3. Quick links
    for (const link of quickLinks
      .filter(
        (l) =>
          !q ||
          l.title.toLowerCase().includes(q) ||
          l.url.toLowerCase().includes(q)
      )
      .slice(0, 5)) {
      list.push({
        id: `ql-${link.id}`,
        section: lang === 'zh-CN' ? '快捷方式' : 'Quick Links',
        label: link.title,
        sublabel: extractHostname(link.url),
        iconUrl: getFaviconUrl(link.url, 20),
        kind: 'link',
        onSelect: () => openUrlsInTabs([link.url]),
      })
    }

    // 4. Open tabs
    for (const tab of (tabsData?.tabs ?? [])
      .filter((t) => !isInternalExtensionUrl(t.url))
      .filter(
        (t) =>
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.url.toLowerCase().includes(q)
      )
      .slice(0, 6)) {
      list.push({
        id: `tab-${tab.id}`,
        section: lang === 'zh-CN' ? '打开中的标签页' : 'Open Tabs',
        label: tab.title,
        sublabel: extractHostname(tab.url),
        iconUrl: tab.favIconUrl || getFaviconUrl(tab.url, 20),
        kind: 'tab',
        onSelect: () => focusTab(tab.id, tab.windowId),
      })
    }

    // 5. Bookmarks
    for (const b of flattenAllBookmarks(bookmarkTree)
      .filter(
        (bm) =>
          !q ||
          bm.title.toLowerCase().includes(q) ||
          (bm.url ?? '').toLowerCase().includes(q)
      )
      .slice(0, 8)) {
      list.push({
        id: `bm-${b.id}`,
        section: lang === 'zh-CN' ? '书签收藏' : 'Bookmarks',
        label: b.title || b.url || 'Bookmark',
        sublabel: extractHostname(b.url ?? ''),
        iconUrl: getFaviconUrl(b.url ?? '', 20),
        kind: 'bookmark',
        onSelect: () => {
          if (b.url) openUrlsInTabs([b.url])
        },
      })
    }

    return list
  }, [trimmed, q, accel, lang, quickLinks, tabsData, bookmarkTree, navigate])

  useEffect(() => {
    setActiveIndex(0)
  }, [query, open])

  const executeItem = (item: CommandActionItem) => {
    item.onSelect()
    setOpen(false)
    setQuery('')
  }

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((idx) => (items.length ? (idx + 1) % items.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((idx) =>
        items.length ? (idx - 1 + items.length) % items.length : 0
      )
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault()
      executeItem(items[activeIndex])
    }
  }

  // Group items preserving order for clean section headers
  const grouped = useMemo(() => {
    const sections: Array<{
      title: string
      entries: Array<{ item: CommandActionItem; index: number }>
    }> = []
    const map = new Map<
      string,
      Array<{ item: CommandActionItem; index: number }>
    >()
    items.forEach((item, index) => {
      if (!map.has(item.section)) {
        const arr: Array<{ item: CommandActionItem; index: number }> = []
        map.set(item.section, arr)
        sections.push({ title: item.section, entries: arr })
      }
      map.get(item.section)!.push({ item, index })
    })
    return sections
  }, [items])

  const renderLeadingIcon = (item: CommandActionItem) => {
    if (item.iconUrl) {
      return (
        <img
          src={item.iconUrl}
          alt=''
          className='h-4 w-4 shrink-0 rounded-xs object-contain'
        />
      )
    }
    if (item.kind === 'boost') {
      return item.id === 'boost-docker' ? (
        <Container className='h-4 w-4 shrink-0 text-primary' />
      ) : (
        <Zap className='h-4 w-4 shrink-0 text-primary' />
      )
    }
    if (item.id === 'nav-/')
      return <Compass className='h-4 w-4 shrink-0 text-primary' />
    if (item.id === 'nav-/tabs')
      return <Layers className='h-4 w-4 shrink-0 text-primary' />
    if (item.id === 'nav-/bookmarks')
      return <Bookmark className='h-4 w-4 shrink-0 text-primary' />
    if (item.id === 'nav-/accelerator')
      return <Zap className='h-4 w-4 shrink-0 text-primary' />
    if (item.id === 'nav-/settings')
      return <Settings2 className='h-4 w-4 shrink-0 text-primary' />
    return <Link2 className='h-4 w-4 shrink-0 text-muted-foreground' />
  }

  return (
    <>
      <Button
        variant='outline'
        size='sm'
        onClick={() => setOpen(true)}
        className='hidden lg:inline-flex h-8 gap-2 rounded-lg border-border/70 bg-card/65 px-2.5 text-xs font-normal text-muted-foreground hover:text-foreground'
        title='Command Palette (Ctrl/Cmd + K)'
      >
        <Command className='h-3.5 w-3.5' />
        <span>{lang === 'zh-CN' ? '搜索' : 'Search'}</span>
        <kbd className='rounded border border-border/70 bg-muted/70 px-1.5 py-0.2 font-sans text-[10px] text-muted-foreground'>
          ⌘K
        </kbd>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className='max-w-lg p-0 overflow-hidden gap-0'>
          <DialogHeader className='sr-only'>
            <DialogTitle>
              {lang === 'zh-CN' ? '全局快速指令' : 'Quick Command'}
            </DialogTitle>
          </DialogHeader>
          <div className='flex items-center border-b border-border/80 px-3.5'>
            <Search className='h-4 w-4 text-muted-foreground shrink-0' />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder={
                lang === 'zh-CN'
                  ? '搜索书签/标签页，或粘贴 GitHub 链接 / Docker 镜像一键加速...'
                  : 'Search bookmarks/tabs, or paste a GitHub URL / Docker image...'
              }
              className='h-12 border-0 bg-transparent shadow-none focus-visible:ring-0'
            />
          </div>

          <ScrollArea className='max-h-96 p-2'>
            {grouped.length === 0 ? (
              <p className='py-10 text-center text-xs text-muted-foreground'>
                {lang === 'zh-CN' ? '没有匹配项' : 'No results found'}
              </p>
            ) : (
              <div className='space-y-3'>
                {grouped.map((group) => (
                  <div key={group.title} className='space-y-0.5'>
                    <div className='px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground'>
                      {group.title}
                    </div>
                    {group.entries.map(({ item, index }) => {
                      const active = index === activeIndex
                      return (
                        <button
                          key={item.id}
                          type='button'
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => executeItem(item)}
                          className={cn(
                            'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                            active
                              ? 'bg-primary/12 text-foreground'
                              : 'text-foreground/90 hover:bg-muted/60'
                          )}
                        >
                          {renderLeadingIcon(item)}
                          <div className='min-w-0 flex-1'>
                            <div className='truncate font-medium'>
                              {item.label}
                            </div>
                            {item.sublabel && (
                              <div className='truncate font-mono text-[10px] text-muted-foreground'>
                                {item.sublabel}
                              </div>
                            )}
                          </div>
                          {item.kind === 'boost' && (
                            <Copy className='h-3.5 w-3.5 shrink-0 text-primary' />
                          )}
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>

          <div className='flex items-center justify-between border-t border-border/70 bg-muted/35 px-3.5 py-2 text-[10px] text-muted-foreground'>
            <span>
              ↑↓ {lang === 'zh-CN' ? '选择' : 'Navigate'} · ↵{' '}
              {lang === 'zh-CN' ? '执行' : 'Run'}
            </span>
            <span>⌘, {lang === 'zh-CN' ? '打开设置' : 'Settings'}</span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
