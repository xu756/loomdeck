export type ThemeId = 'warm-paper' | 'soft-sage' | 'soft-clay' | 'ink-dark';
export type LanguageId = 'zh-CN' | 'en';

export type PrivateTokenMode =
  | 'path_prefix'
  | 'proxy_auth'
  | 'target_auth'
  | 'header'
  | 'native';

export type GitHubOutputMode = 'raw' | 'git_clone' | 'wget' | 'curl';
export type DockerOutputMode =
  | 'docker_pull'
  | 'podman_pull'
  | 'image'
  | 'dockerfile'
  | 'compose'
  | 'k8s';

export interface ProxyNode {
  id: string;
  host: string;
  label: string;
  badge?: string;
  description: string;
  custom?: boolean;
}

export interface AcceleratorSettings {
  enabled: boolean;
  activeDomain: string;
  customDomains: string[];
  autoInterceptDownloads: boolean;
  gitCloneEnabled: boolean;
  githubToken: string;
  privateRepoEnabled: boolean;
  autoDetectPrivateRepo: boolean;
  tokenMode: PrivateTokenMode;
  cloneTokenMode: PrivateTokenMode;
}

export interface ThemeSettings {
  theme: ThemeId;
  surfaceOpacity: number; // 0.65 - 1
  fontScale: number; // 0.9 - 1.15
  iconSize: number; // 40 - 60
  language: LanguageId;
  backgroundImage: string;
  closeDuplicateNewTabs: boolean;
}

export interface QuickLink {
  id: string;
  title: string;
  url: string;
  iconType: 'site' | 'emoji' | 'image';
  iconValue?: string;
}

export interface SavedTabItem {
  title: string;
  url: string;
  favIconUrl?: string;
}

export interface SavedSession {
  id: string;
  name: string;
  createdAt: number;
  collapsed: boolean;
  tabs: SavedTabItem[];
}

export interface ManualGroup {
  id: string;
  name: string;
  tabUrls: string[];
}

export interface TodoItem {
  id: string;
  title: string;
  note: string;
  done: boolean;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface OpenTabItem {
  id: number;
  windowId: number;
  title: string;
  url: string;
  favIconUrl?: string;
  active: boolean;
  pinned: boolean;
  discarded: boolean;
  groupId: number;
}

export interface BrowserTabGroup {
  id: number;
  title: string;
  color: string;
  collapsed: boolean;
}

export interface TabGroupBucket {
  id: string;
  title: string;
  kind: 'chrome-group' | 'manual' | 'homepages' | 'domain';
  accent?: string;
  tabs: OpenTabItem[];
}
