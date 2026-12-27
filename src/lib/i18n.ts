import type { LanguageId } from '@/types';

const dict = {
  'zh-CN': {
    navWorkspace: '工作台',
    navAccelerator: 'GH 加速',
    navSessions: '已保存会话',
    navSettings: '偏好与代理',
    greetingMorning: '早安',
    greetingAfternoon: '午安',
    greetingEvening: '晚上好',
    searchPlaceholder: '搜索网页、或直接输入 URL 回车访问...',
    quickLinksTitle: '快捷方式',
    addQuickLink: '添加快捷方式',
    openTabsTitle: '打开中的标签页',
    filterTabsPlaceholder: '按标题或域名筛选标签...',
    dedupeTabs: '清理重复',
    saveWindowSession: '保存为会话',
    sleepGroup: '休眠整组',
    closeGroup: '关闭整组',
    saveGroup: '存为会话',
    emptyTabs: '当前没有可整理的网页标签页。',
    todosTitle: '待办纸条',
    todosEmpty: '还没有待办。随手记下下一步要做的事。',
    todosAddPlaceholder: '输入待办标题，回车添加...',
    todosNotePlaceholder: '可选备注...',
    todosArchive: '已归档',
    todosClearArchive: '清空归档',
    sessionsTitle: '已保存会话',
    sessionsEmpty: '还没有已保存的会话。在工作台可以将当前窗口或任意分组一键存成会话。',
    restoreAll: '全部恢复',
    acceleratorTitle: 'GH-Proxy 加速工坊',
    acceleratorSubtitle: 'GitHub 资源与 Docker 镜像加速，直接复用扩展内的线路与私有仓库 Token 配置。',
    githubTab: 'GitHub 资源加速',
    dockerTab: 'Docker 镜像加速',
    githubInputPlaceholder: '粘贴 GitHub 链接、Release、Raw、Actions 产物、Gist 或 git clone 命令...',
    dockerInputPlaceholder: '输入镜像名或拉取命令，如 nginx:latest、ghcr.io/owner/app...',
    usePrivateToken: '携带私有仓库 Token',
    tokenNotConfigured: '尚未配置 GitHub PAT，前往「偏好与代理」配置',
    copy: '复制',
    copied: '已复制',
    open: '打开',
    proxyActive: '网页加速已开启',
    proxyPaused: '网页加速已暂停',
    autoDownloadOn: '下载自动拦截',
    gitCloneOn: 'Git Clone 注入',
  },
  en: {
    navWorkspace: 'Workspace',
    navAccelerator: 'Accelerator',
    navSessions: 'Sessions',
    navSettings: 'Settings',
    greetingMorning: 'Good morning',
    greetingAfternoon: 'Good afternoon',
    greetingEvening: 'Good evening',
    searchPlaceholder: 'Search the web or enter a URL...',
    quickLinksTitle: 'Quick links',
    addQuickLink: 'Add link',
    openTabsTitle: 'Open tabs',
    filterTabsPlaceholder: 'Filter open tabs by title or domain...',
    dedupeTabs: 'Clean dupes',
    saveWindowSession: 'Save session',
    sleepGroup: 'Sleep group',
    closeGroup: 'Close group',
    saveGroup: 'Save group',
    emptyTabs: 'No web tabs open right now.',
    todosTitle: 'Todos',
    todosEmpty: 'No tasks yet. Capture the next step when something needs follow-up.',
    todosAddPlaceholder: 'Add a task and press Enter...',
    todosNotePlaceholder: 'Optional note...',
    todosArchive: 'Archive',
    todosClearArchive: 'Clear archive',
    sessionsTitle: 'Saved sessions',
    sessionsEmpty: 'No saved sessions yet. Save any tab group or window from your workspace.',
    restoreAll: 'Restore all',
    acceleratorTitle: 'GH-Proxy Accelerator',
    acceleratorSubtitle: 'Accelerate GitHub resources & Docker images using your configured mirror and private repo token.',
    githubTab: 'GitHub Resources',
    dockerTab: 'Docker Images',
    githubInputPlaceholder: 'Paste a GitHub URL, Release, Raw, Actions artifact, Gist, or git clone command...',
    dockerInputPlaceholder: 'Enter an image or pull command, e.g. nginx:latest, ghcr.io/owner/app...',
    usePrivateToken: 'Attach private repo token',
    tokenNotConfigured: 'No GitHub PAT configured yet — set one in Settings',
    copy: 'Copy',
    copied: 'Copied',
    open: 'Open',
    proxyActive: 'Page boost on',
    proxyPaused: 'Page boost paused',
    autoDownloadOn: 'Auto-intercept HTTP',
    gitCloneOn: 'Git Clone injection',
  },
} as const;

export type I18nKey = keyof (typeof dict)['zh-CN'];

export function t(lang: LanguageId, key: I18nKey): string {
  return dict[lang]?.[key] ?? dict['zh-CN'][key];
}

export function getGreeting(lang: LanguageId): string {
  const hour = new Date().getHours();
  if (hour < 12) return t(lang, 'greetingMorning');
  if (hour < 18) return t(lang, 'greetingAfternoon');
  return t(lang, 'greetingEvening');
}

export function getDateDisplay(lang: LanguageId): string {
  return new Date().toLocaleDateString(lang === 'zh-CN' ? 'zh-CN' : 'en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}
