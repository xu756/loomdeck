import type {
  AcceleratorHistoryItem,
  AcceleratorSettings,
  BrowserTabGroup,
  ManualGroup,
  OpenTabItem,
  QuickLink,
  QuickLinkGroup,
  ReadingItem,
  SavedSession,
  SearchSettings,
  SyncAccountState,
  ThemeSettings,
  TodoItem,
} from '@/types'
import { DEFAULT_ACCELERATOR_SETTINGS } from './gh-proxy'
import { buildSearchTargetUrl, DEFAULT_SEARCH_SETTINGS } from './search-engines'

export const STORAGE_KEYS = {
  accelerator: 'th_accelerator_settings',
  acceleratorHistory: 'ld_accelerator_history',
  theme: 'th_theme_settings',
  search: 'ld_search_settings',
  quickLinks: 'th_quick_links',
  quickLinkGroups: 'ld_quick_link_groups',
  savedSessions: 'th_saved_sessions',
  manualGroups: 'th_manual_groups',
  todos: 'th_todos',
  readingQueue: 'ld_reading_queue',
  syncAccount: 'ld_sync_account',
} as const

export const DEFAULT_SYNC_ACCOUNT: SyncAccountState = {
  serverUrl: 'https://loomdeck.xu756.top',
  provider: 'none',
  status: 'local-only',
  autoSync: true,
  revision: 0,
}

export const DEFAULT_QUICK_LINK_GROUPS: QuickLinkGroup[] = [
  { id: 'qlg_dev', name: '开发文档', color: 'blue', order: 0 },
  { id: 'qlg_tools', name: '工具社区', color: 'emerald', order: 1 },
]

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  theme: 'clean-light',
  surfaceOpacity: 0.94,
  fontScale: 1,
  iconSize: 52,
  language: 'zh-CN',
  backgroundPreset: 'none',
  backgroundImage: '',
  backgroundBlur: 0,
  backgroundDim: 0.16,
  closeDuplicateNewTabs: false,
  clockFormat: '24h',
  showSeconds: true,
  showFocusBar: true,
}

export const DEFAULT_QUICK_LINKS: QuickLink[] = [
  {
    id: 'ql_github',
    title: 'GitHub',
    url: 'https://github.com',
    iconType: 'site',
    groupId: 'qlg_dev',
  },
  {
    id: 'ql_ghproxy',
    title: 'GH-Proxy',
    url: 'https://gh-proxy.com/docs',
    iconType: 'site',
    groupId: 'qlg_tools',
  },
  {
    id: 'ql_mdn',
    title: 'MDN Docs',
    url: 'https://developer.mozilla.org',
    iconType: 'site',
    groupId: 'qlg_dev',
  },
  {
    id: 'ql_shadcn',
    title: 'shadcn/ui',
    url: 'https://ui.shadcn.com',
    iconType: 'site',
    groupId: 'qlg_dev',
  },
  {
    id: 'ql_tanstack',
    title: 'TanStack',
    url: 'https://tanstack.com',
    iconType: 'site',
    groupId: 'qlg_dev',
  },
  {
    id: 'ql_docker',
    title: 'Docker Hub',
    url: 'https://hub.docker.com',
    iconType: 'site',
    groupId: 'qlg_tools',
  },
  {
    id: 'ql_vite',
    title: 'Vite',
    url: 'https://vite.dev',
    iconType: 'site',
    groupId: 'qlg_dev',
  },
  {
    id: 'ql_linuxdo',
    title: 'Linux.do',
    url: 'https://linux.do',
    iconType: 'site',
    groupId: 'qlg_tools',
  },
]

const DEMO_TABS: OpenTabItem[] = [
  {
    id: 101,
    windowId: 1,
    title: 'xu756/loomdeck — GitHub',
    url: 'https://github.com/xu756/loomdeck',
    active: false,
    pinned: true,
    discarded: false,
    groupId: 1,
  },
  {
    id: 102,
    windowId: 1,
    title: 'Releases · AdguardTeam/AdGuardHome',
    url: 'https://github.com/AdguardTeam/AdGuardHome/releases',
    active: false,
    pinned: false,
    discarded: false,
    groupId: 1,
  },
  {
    id: 103,
    windowId: 1,
    title: 'GitHub 加速下载代理使用指南 — GH-Proxy',
    url: 'https://gh-proxy.com/docs/github-accelerator',
    active: false,
    pinned: false,
    discarded: false,
    groupId: -1,
  },
  {
    id: 104,
    windowId: 1,
    title: 'GitHub 私人仓库拉取与推送使用指南 — GH-Proxy',
    url: 'https://gh-proxy.com/docs/private-repo-guide',
    active: false,
    pinned: false,
    discarded: true,
    groupId: -1,
  },
  {
    id: 105,
    windowId: 1,
    title: 'TanStack Query v5 Documentation',
    url: 'https://tanstack.com/query/latest/docs/framework/react/overview',
    active: false,
    pinned: false,
    discarded: false,
    groupId: -1,
  },
  {
    id: 106,
    windowId: 1,
    title: 'TanStack Router Documentation',
    url: 'https://tanstack.com/router/latest',
    active: false,
    pinned: false,
    discarded: false,
    groupId: -1,
  },
  {
    id: 107,
    windowId: 1,
    title: 'shadcn/ui — Components',
    url: 'https://ui.shadcn.com/',
    active: false,
    pinned: false,
    discarded: false,
    groupId: -1,
  },
]

const DEMO_CHROME_GROUPS: BrowserTabGroup[] = [
  { id: 1, title: 'GitHub 工作流', color: 'green', collapsed: false },
]

const DEMO_STORAGE_PREFIX = 'loomdeck_v2:'

export function hasChromeExtensionApi(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    typeof chrome.storage?.local?.get === 'function'
  )
}

export function getFaviconUrl(pageUrl: string, size = 32): string {
  if (!pageUrl) return ''
  if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
    const url = new URL(chrome.runtime.getURL('/_favicon/'))
    url.searchParams.set('pageUrl', pageUrl)
    url.searchParams.set('size', String(size))
    return url.toString()
  }
  try {
    const parsed = new URL(pageUrl)
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=${size}`
  } catch {
    return ''
  }
}

export async function storageGet<T>(key: string, fallback: T): Promise<T> {
  if (hasChromeExtensionApi()) {
    const result = await chrome.storage.local.get(key)
    if (result[key] !== undefined) {
      return result[key] as T
    }
    return fallback
  }
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_PREFIX + key)
    if (raw !== null) return JSON.parse(raw) as T
  } catch {
    // ignore storage errors
  }
  return fallback
}

export async function storageSet<T>(key: string, value: T): Promise<void> {
  if (hasChromeExtensionApi()) {
    await chrome.storage.local.set({ [key]: value })
    return
  }
  try {
    localStorage.setItem(DEMO_STORAGE_PREFIX + key, JSON.stringify(value))
  } catch {
    // ignore storage errors
  }
}

export function subscribeStorageChanges(
  callback: (keys: string[]) => void
): () => void {
  if (hasChromeExtensionApi() && chrome.storage?.onChanged) {
    const handler = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area === 'local') callback(Object.keys(changes))
    }
    chrome.storage.onChanged.addListener(handler)
    return () => chrome.storage.onChanged.removeListener(handler)
  }
  const handler = (event: StorageEvent) => {
    if (event.key?.startsWith(DEMO_STORAGE_PREFIX)) {
      callback([event.key.slice(DEMO_STORAGE_PREFIX.length)])
    }
  }
  window.addEventListener('storage', handler)
  return () => window.removeEventListener('storage', handler)
}

// ─── Domain Storage Accessors ────────────────────────────────────────────────

export async function getAcceleratorSettings(): Promise<AcceleratorSettings> {
  const stored = await storageGet<Partial<AcceleratorSettings>>(
    STORAGE_KEYS.accelerator,
    {}
  )
  return { ...DEFAULT_ACCELERATOR_SETTINGS, ...stored }
}

export async function saveAcceleratorSettings(
  settings: AcceleratorSettings
): Promise<AcceleratorSettings> {
  await storageSet(STORAGE_KEYS.accelerator, settings)
  return settings
}

export async function getThemeSettings(): Promise<ThemeSettings> {
  const stored = await storageGet<Partial<ThemeSettings>>(
    STORAGE_KEYS.theme,
    {}
  )
  return { ...DEFAULT_THEME_SETTINGS, ...stored }
}

export async function saveThemeSettings(
  settings: ThemeSettings
): Promise<ThemeSettings> {
  await storageSet(STORAGE_KEYS.theme, settings)
  return settings
}

export async function getSearchSettings(): Promise<SearchSettings> {
  const stored = await storageGet<Partial<SearchSettings>>(
    STORAGE_KEYS.search,
    {}
  )
  return { ...DEFAULT_SEARCH_SETTINGS, ...stored }
}

export async function saveSearchSettings(
  settings: SearchSettings
): Promise<SearchSettings> {
  await storageSet(STORAGE_KEYS.search, settings)
  return settings
}

export async function getQuickLinks(): Promise<QuickLink[]> {
  return storageGet<QuickLink[]>(STORAGE_KEYS.quickLinks, DEFAULT_QUICK_LINKS)
}

export async function saveQuickLinks(links: QuickLink[]): Promise<QuickLink[]> {
  await storageSet(STORAGE_KEYS.quickLinks, links)
  return links
}

export async function getQuickLinkGroups(): Promise<QuickLinkGroup[]> {
  return storageGet<QuickLinkGroup[]>(
    STORAGE_KEYS.quickLinkGroups,
    DEFAULT_QUICK_LINK_GROUPS
  )
}

export async function saveQuickLinkGroups(
  groups: QuickLinkGroup[]
): Promise<QuickLinkGroup[]> {
  await storageSet(STORAGE_KEYS.quickLinkGroups, groups)
  return groups
}

export async function getSyncAccount(): Promise<SyncAccountState> {
  const stored = await storageGet<Partial<SyncAccountState>>(
    STORAGE_KEYS.syncAccount,
    {}
  )
  return { ...DEFAULT_SYNC_ACCOUNT, ...stored }
}

export async function saveSyncAccount(
  state: SyncAccountState
): Promise<SyncAccountState> {
  await storageSet(STORAGE_KEYS.syncAccount, state)
  return state
}

export async function getSavedSessions(): Promise<SavedSession[]> {
  return storageGet<SavedSession[]>(STORAGE_KEYS.savedSessions, [])
}

export async function saveSavedSessions(
  sessions: SavedSession[]
): Promise<SavedSession[]> {
  await storageSet(STORAGE_KEYS.savedSessions, sessions)
  return sessions
}

export async function getManualGroups(): Promise<ManualGroup[]> {
  return storageGet<ManualGroup[]>(STORAGE_KEYS.manualGroups, [])
}

export async function saveManualGroups(
  groups: ManualGroup[]
): Promise<ManualGroup[]> {
  await storageSet(STORAGE_KEYS.manualGroups, groups)
  return groups
}

export async function getTodos(): Promise<TodoItem[]> {
  return storageGet<TodoItem[]>(STORAGE_KEYS.todos, [])
}

export async function saveTodos(todos: TodoItem[]): Promise<TodoItem[]> {
  await storageSet(STORAGE_KEYS.todos, todos)
  return todos
}

export async function getReadingQueue(): Promise<ReadingItem[]> {
  return storageGet<ReadingItem[]>(STORAGE_KEYS.readingQueue, [])
}

export async function saveReadingQueue(
  items: ReadingItem[]
): Promise<ReadingItem[]> {
  await storageSet(STORAGE_KEYS.readingQueue, items)
  return items
}

export async function getAcceleratorHistory(): Promise<
  AcceleratorHistoryItem[]
> {
  return storageGet<AcceleratorHistoryItem[]>(
    STORAGE_KEYS.acceleratorHistory,
    []
  )
}

export async function saveAcceleratorHistory(
  items: AcceleratorHistoryItem[]
): Promise<AcceleratorHistoryItem[]> {
  const trimmed = items.slice(0, 10)
  await storageSet(STORAGE_KEYS.acceleratorHistory, trimmed)
  return trimmed
}

// ─── Tabs & Browser Actions ──────────────────────────────────────────────────

let demoTabsState: OpenTabItem[] = [...DEMO_TABS]

export async function queryOpenTabs(): Promise<{
  tabs: OpenTabItem[]
  chromeGroups: BrowserTabGroup[]
}> {
  if (
    typeof chrome !== 'undefined' &&
    typeof chrome.tabs?.query === 'function'
  ) {
    const rawTabs = await chrome.tabs.query({})
    let chromeGroups: BrowserTabGroup[] = []
    if (typeof chrome.tabGroups?.query === 'function') {
      try {
        const rawGroups = await chrome.tabGroups.query({})
        chromeGroups = rawGroups.map((g) => ({
          id: g.id,
          title: g.title || '',
          color: g.color || 'grey',
          collapsed: Boolean(g.collapsed),
        }))
      } catch {
        chromeGroups = []
      }
    }

    const tabs: OpenTabItem[] = rawTabs
      .filter(
        (t): t is chrome.tabs.Tab & { id: number } => typeof t.id === 'number'
      )
      .map((t) => ({
        id: t.id,
        windowId: t.windowId ?? 0,
        title: t.title || t.url || 'Untitled',
        url: t.url || t.pendingUrl || '',
        favIconUrl: t.favIconUrl,
        active: Boolean(t.active),
        pinned: Boolean(t.pinned),
        discarded: Boolean(t.discarded),
        groupId: typeof t.groupId === 'number' ? t.groupId : -1,
      }))

    return { tabs, chromeGroups }
  }

  return { tabs: [...demoTabsState], chromeGroups: [...DEMO_CHROME_GROUPS] }
}

export async function focusTab(
  tabId: number,
  windowId?: number
): Promise<void> {
  if (
    typeof chrome !== 'undefined' &&
    typeof chrome.tabs?.update === 'function'
  ) {
    await chrome.tabs.update(tabId, { active: true })
    if (
      typeof windowId === 'number' &&
      typeof chrome.windows?.update === 'function'
    ) {
      await chrome.windows.update(windowId, { focused: true }).catch(() => {})
    }
    return
  }
  const target = demoTabsState.find((t) => t.id === tabId)
  if (target) {
    window.open(target.url, '_blank', 'noopener,noreferrer')
  }
}

export async function closeTabs(tabIds: number[]): Promise<void> {
  if (tabIds.length === 0) return
  if (
    typeof chrome !== 'undefined' &&
    typeof chrome.tabs?.remove === 'function'
  ) {
    await chrome.tabs.remove(tabIds)
    return
  }
  const removeSet = new Set(tabIds)
  demoTabsState = demoTabsState.filter((t) => !removeSet.has(t.id))
}

export async function sleepTabs(tabIds: number[]): Promise<void> {
  if (tabIds.length === 0) return
  if (
    typeof chrome !== 'undefined' &&
    typeof chrome.tabs?.discard === 'function'
  ) {
    await Promise.allSettled(tabIds.map((id) => chrome.tabs.discard(id)))
    return
  }
  const sleepSet = new Set(tabIds)
  demoTabsState = demoTabsState.map((t) =>
    sleepSet.has(t.id) ? { ...t, discarded: true } : t
  )
}

export async function openUrlsInTabs(urls: string[]): Promise<void> {
  if (
    typeof chrome !== 'undefined' &&
    typeof chrome.tabs?.create === 'function'
  ) {
    for (const url of urls) {
      await chrome.tabs.create({ url, active: urls.length === 1 })
    }
    return
  }
  for (const url of urls) {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

export async function executeEngineSearch(
  query: string,
  settings: SearchSettings
): Promise<void> {
  const targetUrl = buildSearchTargetUrl(query, settings)
  if (!targetUrl) return
  if (settings.openInNewTab) {
    await openUrlsInTabs([targetUrl])
    return
  }
  window.location.href = targetUrl
}

export function subscribeTabRuntimeEvents(onChange: () => void): () => void {
  if (typeof chrome === 'undefined') return () => {}
  const cleanups: Array<() => void> = []

  if (chrome.runtime?.onMessage) {
    const onMsg = (msg: { action?: string }) => {
      if (msg?.action === 'tabs-changed') onChange()
    }
    chrome.runtime.onMessage.addListener(onMsg)
    cleanups.push(() => chrome.runtime.onMessage.removeListener(onMsg))
  }

  for (const ev of [
    chrome.tabs?.onCreated,
    chrome.tabs?.onRemoved,
    chrome.tabs?.onUpdated,
    chrome.tabs?.onActivated,
  ]) {
    if (ev?.addListener) {
      ev.addListener(onChange)
      cleanups.push(() => ev.removeListener(onChange))
    }
  }

  return () => cleanups.forEach((fn) => fn())
}
