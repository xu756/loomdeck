export type ThemeId = 'clean-light' | 'gemini-mist' | 'warm-paper' | 'ink-dark'
export type LanguageId = 'zh-CN' | 'en'

export type WallpaperPresetId =
  | 'none'
  | 'warm-dusk'
  | 'sage-mist'
  | 'clay-dune'
  | 'ink-aurora'
  | 'coastal-paper'

export type SearchEngineId =
  | 'google'
  | 'scholar'
  | 'arxiv'
  | 'huggingface'
  | 'semantic'
  | 'github'
  | 'mdn'
  | 'pypi'
  | 'bing'
  | 'baidu'
  | 'duckduckgo'
  | 'perplexity'
  | 'bilibili'
  | 'custom'

export interface SearchSettings {
  activeEngineId: SearchEngineId
  customEngineName: string
  customEngineUrl: string
  openInNewTab: boolean
}

export type PrivateTokenMode =
  | 'path_prefix'
  | 'proxy_auth'
  | 'target_auth'
  | 'header'
  | 'native'

export type GitHubOutputMode = 'raw' | 'git_clone' | 'wget' | 'curl'
export type DockerOutputMode =
  | 'docker_pull'
  | 'podman_pull'
  | 'image'
  | 'dockerfile'
  | 'compose'
  | 'k8s'

export interface ProxyNode {
  id: string
  host: string
  label: string
  badge?: string
  description: string
  custom?: boolean
  kind?: 'github' | 'docker' | 'huggingface'
  minGroupCode?: string
}

export interface AcceleratorSettings {
  enabled: boolean
  activeDomain: string
  hfMirrorDomain?: string
  customDomains: string[]
  autoInterceptDownloads: boolean
  gitCloneEnabled: boolean
  acceleratePageImages: boolean
  accelerateRawNavigation: boolean
  githubToken: string
  privateRepoEnabled: boolean
  autoDetectPrivateRepo: boolean
  tokenMode: PrivateTokenMode
  cloneTokenMode: PrivateTokenMode
}

export interface ThemeSettings {
  theme: ThemeId
  surfaceOpacity: number // 0.65 - 1
  fontScale: number // 0.9 - 1.15
  iconSize: number // 40 - 60
  language: LanguageId
  backgroundPreset: WallpaperPresetId
  backgroundImage: string
  backgroundBlur: number // 0 - 24 px
  backgroundDim: number // 0 - 0.65
  closeDuplicateNewTabs: boolean
  clockFormat: '24h' | '12h'
  showSeconds: boolean
  showFocusBar: boolean
}

export interface AcceleratorHistoryItem {
  id: string
  kind: 'github' | 'docker' | 'huggingface'
  input: string
  output: string
  domain: string
  createdAt: number
}

export interface QuickLinkGroup {
  id: string
  name: string
  color?: 'slate' | 'blue' | 'emerald' | 'amber' | 'violet' | 'rose'
  order: number
}

export interface QuickLink {
  id: string
  title: string
  url: string
  iconType: 'site' | 'emoji' | 'image'
  iconValue?: string
  groupId?: string
}

export interface SavedTabItem {
  title: string
  url: string
  favIconUrl?: string
}

export interface SavedSession {
  id: string
  name: string
  createdAt: number
  collapsed: boolean
  tabs: SavedTabItem[]
}

export interface ManualGroup {
  id: string
  name: string
  tabUrls: string[]
}

export interface TodoItem {
  id: string
  title: string
  note: string
  done: boolean
  archived: boolean
  remindAt?: string
  createdAt: number
  updatedAt: number
}

export interface ReadingItem {
  id: string
  title: string
  url: string
  kind: 'paper' | 'repo' | 'article'
  meta?: string
  note: string
  done: boolean
  createdAt: number
}

export interface EmailReminderPrefs {
  morningDigestEnabled: boolean
  eveningSummaryEnabled: boolean
  reminderEmailsEnabled: boolean
  lastMorningSentDate?: string
  lastEveningSentDate?: string
}

export interface OpenTabItem {
  id: number
  windowId: number
  title: string
  url: string
  favIconUrl?: string
  active: boolean
  pinned: boolean
  discarded: boolean
  groupId: number
}

export interface BrowserTabGroup {
  id: number
  title: string
  color: string
  collapsed: boolean
}

export interface TabGroupBucket {
  id: string
  title: string
  kind: 'chrome-group' | 'manual' | 'homepages' | 'domain'
  accent?: string
  tabs: OpenTabItem[]
}

export interface BookmarkNode {
  id: string
  parentId?: string
  index?: number
  title: string
  url?: string
  dateAdded?: number
  children?: BookmarkNode[]
}

export interface CloudUserGroup {
  id: string
  code: string
  name: string
  badgeColor: string
  maxSyncSnapshots: number
  maxQuickLinks: number
  maxStorageMb: number
  features: string[]
}

export interface CloudUserSubscription {
  id: string
  status: string
  billingCycle: string
  currentPeriodEnd: string | null
}

export interface CloudUserProfile {
  id: string
  name: string
  email: string
  role: 'user' | 'admin'
  isAdmin: boolean
  image: string | null
  group: CloudUserGroup
  subscription: CloudUserSubscription | null
}

export interface SyncConflictInfo {
  remoteRevision: number
  remoteDeviceName?: string
  remoteUpdatedAt?: string
  detectedAt: number
}

export interface SyncAccountState {
  serverUrl: string
  provider: 'none' | 'email' | 'github' | 'google'
  status: 'local-only' | 'connected' | 'syncing' | 'error'
  token?: string
  user?: CloudUserProfile
  autoSync: boolean
  revision: number
  lastSyncedAt?: number
  lastSyncedChecksum?: string
  lastAutoCheckAt?: number
  localDirty?: boolean
  localModifiedAt?: number
  conflict?: SyncConflictInfo
  lastError?: string
}

export interface LoomDeckBackupPayload {
  schemaVersion: 2 | 3
  app: 'LoomDeck'
  exportedAt: string
  data: {
    theme: ThemeSettings
    search: SearchSettings
    quickLinks: QuickLink[]
    quickLinkGroups?: QuickLinkGroup[]
    savedSessions: SavedSession[]
    manualGroups?: ManualGroup[]
    todos: TodoItem[]
    readingQueue?: ReadingItem[]
    accelerator: Omit<AcceleratorSettings, 'githubToken'> & {
      githubToken?: string
    }
  }
}
