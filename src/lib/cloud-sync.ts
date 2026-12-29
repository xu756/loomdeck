import type {
  CloudUserProfile,
  EmailReminderPrefs,
  LoomDeckBackupPayload,
  ProxyNode,
  SyncAccountState,
} from '@/types'
import { buildWorkspaceBackup, restoreWorkspaceBackup } from './backup'
import {
  DEFAULT_SYNC_ACCOUNT,
  getSyncAccount,
  saveSyncAccount,
} from './chrome-adapter'

export const DEFAULT_CLOUD_SERVER_URL = 'https://loomdeck.xu756.top'

export function normalizeServerUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '')
  if (!trimmed) return DEFAULT_CLOUD_SERVER_URL
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin
    }
  } catch {
    // fallback
  }
  return DEFAULT_CLOUD_SERVER_URL
}

function getDeviceMeta() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const platform =
    ua.includes('Mac')
      ? 'macOS Chrome'
      : ua.includes('Windows')
        ? 'Windows Chrome'
        : ua.includes('Linux')
          ? 'Linux Chrome'
          : 'Chrome 扩展'
  const version =
    typeof chrome !== 'undefined' && chrome.runtime?.getManifest
      ? chrome.runtime.getManifest().version
      : '2.2.0'
  return { deviceName: platform, extensionVersion: version }
}

const CLOUD_CLIENT_ID = `ext_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`

export function getCloudClientId(): string {
  return CLOUD_CLIENT_ID
}

function buildAuthHeaders(token?: string): HeadersInit {
  const { deviceName, extensionVersion } = getDeviceMeta()
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    'X-LoomDeck-Device': deviceName,
    'X-LoomDeck-Version': extensionVersion,
    'X-LoomDeck-Client-Id': CLOUD_CLIENT_ID,
  }
}

export interface CloudProvidersResponse {
  app: string
  version: string
  serverUrl: string
  r2PublicUrl: string
  providers: {
    email: boolean
    allowSelfRegister: boolean
    github: boolean
    google: boolean
    mailReady: boolean
  }
}

export async function fetchCloudProviders(
  serverUrl: string
): Promise<CloudProvidersResponse> {
  const base = normalizeServerUrl(serverUrl)
  const res = await fetch(`${base}/api/ext/providers`, {
    method: 'GET',
    headers: buildAuthHeaders(),
  })
  if (!res.ok) {
    throw new Error(`无法连接同步服务器（HTTP ${res.status}）`)
  }
  return (await res.json()) as CloudProvidersResponse
}

export async function sendRegisterCodeCloud(params: {
  serverUrl: string
  email: string
}): Promise<{
  sent: boolean
  expiresInSeconds: number
  devCode?: string
}> {
  const base = normalizeServerUrl(params.serverUrl)
  const res = await fetch(`${base}/api/ext/auth/send-code`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(),
    },
    body: JSON.stringify({ email: params.email.trim() }),
  })
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean
    error?: string
    code?: string
    sent?: boolean
    devCode?: string
    expiresInSeconds?: number
  }
  if (!res.ok || !json.ok) {
    const err = new Error(json.error || `发送验证码失败（HTTP ${res.status}）`) as Error & {
      code?: string
    }
    err.code = json.code
    throw err
  }
  return {
    sent: Boolean(json.sent),
    expiresInSeconds: json.expiresInSeconds ?? 600,
    devCode: json.devCode,
  }
}

export async function loginWithEmailCloud(params: {
  serverUrl: string
  email: string
  password: string
  verifyCode?: string
  name?: string
}): Promise<{ account: SyncAccountState; isNewUser: boolean }> {
  const base = normalizeServerUrl(params.serverUrl)
  const { deviceName, extensionVersion } = getDeviceMeta()
  const res = await fetch(`${base}/api/ext/auth/email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(),
    },
    body: JSON.stringify({
      email: params.email.trim(),
      password: params.password,
      verifyCode: params.verifyCode?.trim() || undefined,
      name: params.name?.trim() || undefined,
      deviceName,
      extensionVersion,
    }),
  })
  const json = (await res.json().catch(() => ({}))) as {
    error?: string
    code?: string
    isNewUser?: boolean
    token?: string
    user?: CloudUserProfile
  }
  if (!res.ok || !json.token || !json.user) {
    const err = new Error(json.error || `登录失败（HTTP ${res.status}）`) as Error & {
      code?: string
    }
    err.code = json.code
    throw err
  }

  const prev = await getSyncAccount()
  const next: SyncAccountState = {
    ...prev,
    serverUrl: base,
    provider: 'email',
    status: 'connected',
    token: json.token,
    user: json.user,
    lastError: undefined,
  }
  await saveSyncAccount(next)
  return { account: next, isNewUser: Boolean(json.isNewUser) }
}

export function buildOAuthStartUrl(
  serverUrl: string,
  provider: 'github' | 'google'
): string {
  const base = normalizeServerUrl(serverUrl)
  const { deviceName, extensionVersion } = getDeviceMeta()
  const url = new URL(`${base}/api/ext/auth/oauth/${provider}`)
  url.searchParams.set('device', deviceName)
  url.searchParams.set('version', extensionVersion)
  return url.toString()
}

export async function exchangeOAuthCodeCloud(params: {
  serverUrl: string
  code: string
  provider?: 'github' | 'google'
}): Promise<SyncAccountState> {
  const base = normalizeServerUrl(params.serverUrl)
  const { deviceName, extensionVersion } = getDeviceMeta()
  const res = await fetch(`${base}/api/ext/auth/exchange`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(),
    },
    body: JSON.stringify({
      code: params.code.trim(),
      deviceName,
      extensionVersion,
    }),
  })
  const json = (await res.json().catch(() => ({}))) as {
    error?: string
    token?: string
    user?: CloudUserProfile
    provider?: string
  }
  if (!res.ok || !json.token || !json.user) {
    throw new Error(json.error || `授权码校验失败（HTTP ${res.status}）`)
  }

  const resolvedProvider =
    json.provider === 'github' || json.provider === 'google'
      ? json.provider
      : (params.provider ?? 'github')

  const prev = await getSyncAccount()
  const next: SyncAccountState = {
    ...prev,
    serverUrl: base,
    provider: resolvedProvider,
    status: 'connected',
    token: json.token,
    user: json.user,
    lastError: undefined,
  }
  await saveSyncAccount(next)
  return next
}

export async function refreshCloudProfile(
  account: SyncAccountState
): Promise<{
  account: SyncAccountState
  cloudRevision: number
  storage: { usedBytes: number; quotaMb: number }
}> {
  if (!account.token) {
    throw new Error('未登录云同步账号')
  }
  const base = normalizeServerUrl(account.serverUrl)
  const res = await fetch(`${base}/api/ext/me`, {
    headers: buildAuthHeaders(account.token),
  })
  if (res.status === 401) {
    const reset: SyncAccountState = {
      ...DEFAULT_SYNC_ACCOUNT,
      serverUrl: base,
      lastError: '登录态已失效，请重新登录',
    }
    await saveSyncAccount(reset)
    throw new Error('登录态已失效，请重新登录')
  }
  const json = (await res.json().catch(() => ({}))) as {
    error?: string
    user?: CloudUserProfile
    sync?: { revision: number; updatedAt: string } | null
    storage?: { usedBytes: number; quotaMb: number }
  }
  if (!res.ok || !json.user) {
    throw new Error(json.error || `拉取账号信息失败（HTTP ${res.status}）`)
  }

  const next: SyncAccountState = {
    ...account,
    status: 'connected',
    user: json.user,
    lastError: undefined,
  }
  await saveSyncAccount(next)
  return {
    account: next,
    cloudRevision: json.sync?.revision ?? 0,
    storage: json.storage ?? {
      usedBytes: 0,
      quotaMb: json.user.group.maxStorageMb,
    },
  }
}

export async function pushWorkspaceToCloud(
  account: SyncAccountState,
  options?: { force?: boolean; source?: 'auto' | 'manual' }
): Promise<{
  account: SyncAccountState
  revision: number
  summary: {
    quickLinksCount: number
    groupsCount: number
    sessionsCount: number
    todosCount: number
  }
}> {
  if (!account.token) {
    throw new Error('请先登录云同步账号')
  }
  const base = normalizeServerUrl(account.serverUrl)
  const payload = await buildWorkspaceBackup({ includeToken: false })
  const { deviceName, extensionVersion } = getDeviceMeta()

  const res = await fetch(`${base}/api/ext/sync`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(account.token),
    },
    body: JSON.stringify({
      payload,
      baseRevision: account.revision,
      force: options?.force ?? false,
      source: options?.source ?? 'manual',
      deviceName,
      extensionVersion,
    }),
  })

  const json = (await res.json().catch(() => ({}))) as {
    error?: string
    code?: string
    revision?: number
    serverRevision?: number
    summary?: {
      quickLinksCount: number
      groupsCount: number
      sessionsCount: number
      todosCount: number
    }
  }

  if (!res.ok || typeof json.revision !== 'number') {
    const errMsg = json.error || `推送同步失败（HTTP ${res.status}）`
    await saveSyncAccount({
      ...account,
      status: 'error',
      lastError: errMsg,
    })
    const err = new Error(errMsg) as Error & {
      code?: string
      serverRevision?: number
    }
    err.code = json.code
    err.serverRevision = json.serverRevision
    throw err
  }

  const next: SyncAccountState = {
    ...account,
    status: 'connected',
    revision: json.revision,
    lastSyncedAt: Date.now(),
    lastError: undefined,
  }
  await saveSyncAccount(next)

  return {
    account: next,
    revision: json.revision,
    summary: json.summary ?? {
      quickLinksCount: payload.data.quickLinks.length,
      groupsCount:
        (payload.data.quickLinkGroups?.length ?? 0) +
        (payload.data.manualGroups?.length ?? 0),
      sessionsCount: payload.data.savedSessions.length,
      todosCount: payload.data.todos.length,
    },
  }
}

export async function pullWorkspaceFromCloud(
  account: SyncAccountState
): Promise<{
  account: SyncAccountState
  hasRemote: boolean
  revision: number
  restored?: {
    quickLinksCount: number
    groupsCount: number
    sessionsCount: number
    todosCount: number
  }
}> {
  if (!account.token) {
    throw new Error('请先登录云同步账号')
  }
  const base = normalizeServerUrl(account.serverUrl)
  const res = await fetch(`${base}/api/ext/sync?recordLog=1`, {
    method: 'GET',
    headers: buildAuthHeaders(account.token),
  })
  const json = (await res.json().catch(() => ({}))) as {
    error?: string
    workspace?: {
      revision: number
      payload: LoomDeckBackupPayload
      updatedAt: string
    } | null
  }
  if (!res.ok) {
    throw new Error(json.error || `拉取云端数据失败（HTTP ${res.status}）`)
  }

  if (!json.workspace?.payload) {
    return {
      account,
      hasRemote: false,
      revision: 0,
    }
  }

  const restored = await restoreWorkspaceBackup(
    JSON.stringify(json.workspace.payload)
  )
  const next: SyncAccountState = {
    ...account,
    status: 'connected',
    revision: json.workspace.revision,
    lastSyncedAt: Date.now(),
    lastError: undefined,
  }
  await saveSyncAccount(next)

  return {
    account: next,
    hasRemote: true,
    revision: json.workspace.revision,
    restored,
  }
}

export interface CloudSyncSnapshot {
  id: string
  revision: number
  source: 'auto' | 'manual' | 'restore' | 'web' | string
  summary: {
    quickLinksCount?: number
    groupsCount?: number
    sessionsCount?: number
    todosCount?: number
  }
  sizeBytes: number
  deviceName: string
  createdAt: string
}

export async function fetchCloudSnapshots(
  account: SyncAccountState
): Promise<{
  currentRevision: number
  snapshots: CloudSyncSnapshot[]
}> {
  if (!account.token) {
    throw new Error('请先登录云同步账号')
  }
  const base = normalizeServerUrl(account.serverUrl)
  const res = await fetch(`${base}/api/ext/sync`, {
    method: 'GET',
    headers: buildAuthHeaders(account.token),
  })
  const json = (await res.json().catch(() => ({}))) as {
    error?: string
    workspace?: { revision: number } | null
    snapshots?: CloudSyncSnapshot[]
  }
  if (!res.ok) {
    throw new Error(json.error || `获取版本列表失败（HTTP ${res.status}）`)
  }
  return {
    currentRevision: json.workspace?.revision ?? 0,
    snapshots: Array.isArray(json.snapshots) ? json.snapshots : [],
  }
}

export async function restoreCloudSnapshot(
  account: SyncAccountState,
  snapshotId: string
): Promise<{
  account: SyncAccountState
  revision: number
}> {
  if (!account.token) {
    throw new Error('请先登录云同步账号')
  }
  const base = normalizeServerUrl(account.serverUrl)
  const res = await fetch(`${base}/api/ext/sync/restore`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(account.token),
    },
    body: JSON.stringify({ snapshotId }),
  })
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean
    error?: string
    revision?: number
    payload?: LoomDeckBackupPayload
  }
  if (!res.ok || !json.ok || !json.payload || typeof json.revision !== 'number') {
    throw new Error(json.error || `恢复历史版本失败（HTTP ${res.status}）`)
  }

  await restoreWorkspaceBackup(JSON.stringify(json.payload))
  const next: SyncAccountState = {
    ...account,
    status: 'connected',
    revision: json.revision,
    lastSyncedAt: Date.now(),
    lastError: undefined,
  }
  await saveSyncAccount(next)

  return {
    account: next,
    revision: json.revision,
  }
}

export async function uploadWallpaperToCloud(
  account: SyncAccountState,
  file: File
): Promise<{ url: string; size: number }> {
  if (!account.token) {
    throw new Error('未登录云同步账号')
  }
  const base = normalizeServerUrl(account.serverUrl)
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${base}/api/ext/wallpaper`, {
    method: 'POST',
    headers: buildAuthHeaders(account.token),
    body: form,
  })
  const json = (await res.json().catch(() => ({}))) as {
    error?: string
    url?: string
    size?: number
  }
  if (!res.ok || !json.url) {
    throw new Error(json.error || `壁纸上传 R2 失败（HTTP ${res.status}）`)
  }
  return { url: json.url, size: json.size ?? file.size }
}

export async function logoutCloudAccount(
  account: SyncAccountState
): Promise<SyncAccountState> {
  const base = normalizeServerUrl(account.serverUrl)
  if (account.token) {
    await fetch(`${base}/api/ext/logout`, {
      method: 'POST',
      headers: buildAuthHeaders(account.token),
    }).catch(() => {})
  }
  const reset: SyncAccountState = {
    ...DEFAULT_SYNC_ACCOUNT,
    serverUrl: base,
  }
  await saveSyncAccount(reset)
  return reset
}

export async function fetchEmailPrefsCloud(
  account: SyncAccountState
): Promise<{ email: string; mailReady: boolean; prefs: EmailReminderPrefs }> {
  if (!account.token) throw new Error('请先登录云同步账号')
  const base = normalizeServerUrl(account.serverUrl)
  const res = await fetch(`${base}/api/ext/email-prefs`, {
    headers: buildAuthHeaders(account.token),
  })
  const json = (await res.json().catch(() => ({}))) as {
    error?: string
    email?: string
    mailReady?: boolean
    prefs?: EmailReminderPrefs
  }
  if (!res.ok || !json.prefs) {
    throw new Error(json.error || `获取邮件偏好失败（HTTP ${res.status}）`)
  }
  return {
    email: json.email || account.user?.email || '',
    mailReady: Boolean(json.mailReady),
    prefs: json.prefs,
  }
}

export async function updateEmailPrefsCloud(
  account: SyncAccountState,
  prefs: Pick<
    EmailReminderPrefs,
    'morningDigestEnabled' | 'eveningSummaryEnabled' | 'reminderEmailsEnabled'
  >
): Promise<EmailReminderPrefs> {
  if (!account.token) throw new Error('请先登录云同步账号')
  const base = normalizeServerUrl(account.serverUrl)
  const res = await fetch(`${base}/api/ext/email-prefs`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(account.token),
    },
    body: JSON.stringify(prefs),
  })
  const json = (await res.json().catch(() => ({}))) as {
    error?: string
    prefs?: EmailReminderPrefs
  }
  if (!res.ok || !json.prefs) {
    throw new Error(json.error || `更新邮件提醒偏好失败（HTTP ${res.status}）`)
  }
  return json.prefs
}

export async function sendTestDigestEmailCloud(
  account: SyncAccountState,
  kind: 'morning' | 'evening'
): Promise<{ sent: number; mailReady: boolean }> {
  if (!account.token) throw new Error('请先登录云同步账号')
  const base = normalizeServerUrl(account.serverUrl)
  const res = await fetch(`${base}/api/ext/email-prefs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(account.token),
    },
    body: JSON.stringify({ action: 'send_test', kind }),
  })
  const json = (await res.json().catch(() => ({}))) as {
    error?: string
    sent?: number
    mailReady?: boolean
  }
  if (!res.ok) {
    throw new Error(json.error || `发送测试邮件失败（HTTP ${res.status}）`)
  }
  return { sent: json.sent ?? 0, mailReady: Boolean(json.mailReady) }
}

export async function fetchCloudProxyNodes(
  account: SyncAccountState
): Promise<ProxyNode[]> {
  const base = normalizeServerUrl(account.serverUrl)
  const res = await fetch(`${base}/api/ext/nodes`, {
    headers: buildAuthHeaders(account.token),
  })
  if (!res.ok) return []
  const json = (await res.json().catch(() => ({}))) as {
    nodes?: ProxyNode[]
  }
  return Array.isArray(json.nodes) ? json.nodes : []
}

export async function requestWsTicketCloud(
  account: SyncAccountState,
  clientId = CLOUD_CLIENT_ID
): Promise<{ ticket: string; wsUrl: string; clientId: string }> {
  if (!account.token) throw new Error('请先登录云同步账号')
  const base = normalizeServerUrl(account.serverUrl)
  const { deviceName } = getDeviceMeta()
  const res = await fetch(`${base}/api/ext/ws-ticket`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(account.token),
    },
    body: JSON.stringify({ clientId, deviceName }),
  })
  const json = (await res.json().catch(() => ({}))) as {
    error?: string
    ticket?: string
    wsUrl?: string
    clientId?: string
  }
  if (!res.ok || !json.ticket || !json.wsUrl) {
    throw new Error(json.error || `获取实时连接票据失败（HTTP ${res.status}）`)
  }
  return {
    ticket: json.ticket,
    wsUrl: json.wsUrl,
    clientId: json.clientId || clientId,
  }
}
