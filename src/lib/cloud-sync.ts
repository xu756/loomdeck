import type {
  CloudUserProfile,
  EmailReminderPrefs,
  LoomDeckBackupPayload,
  ProxyNode,
  SyncAccountState,
  SyncConflictInfo,
} from '@/types'
import { buildWorkspaceBackup, restoreWorkspaceBackup } from './backup'
import {
  DEFAULT_SYNC_ACCOUNT,
  getSyncAccount,
  saveSyncAccount,
} from './chrome-adapter'
import {
  computeWorkspaceChecksum,
  mergeWorkspacePayloads,
} from './sync-merge'

export const DEFAULT_CLOUD_SERVER_URL = 'https://loomdeck.xu756.top'
export const AUTO_SYNC_INTERVAL_MINUTES = 180 // 每 3 小时后台自动同步检查一次
export const AUTO_SYNC_INTERVAL_MS = AUTO_SYNC_INTERVAL_MINUTES * 60 * 1000
export const STARTUP_SYNC_COOLDOWN_MS = 30 * 1000 // 打开多个新标签页时 30 秒内去重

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
  options?: {
    force?: boolean
    source?: 'auto' | 'manual'
    payloadOverride?: LoomDeckBackupPayload
  }
): Promise<{
  account: SyncAccountState
  revision: number
  unchanged: boolean
  checksum: string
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
  const payload =
    options?.payloadOverride ??
    (await buildWorkspaceBackup({ includeToken: false }))
  const localChecksum = await computeWorkspaceChecksum(payload)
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
    unchanged?: boolean
    revision?: number
    checksum?: string
    serverRevision?: number
    serverUpdatedAt?: string
    serverDeviceName?: string
    summary?: {
      quickLinksCount: number
      groupsCount: number
      sessionsCount: number
      todosCount: number
    }
  }

  if (!res.ok || typeof json.revision !== 'number') {
    const errMsg = json.error || `推送同步失败（HTTP ${res.status}）`
    if (json.code === 'REVISION_CONFLICT') {
      const conflict: SyncConflictInfo = {
        remoteRevision: json.serverRevision ?? account.revision + 1,
        remoteDeviceName: json.serverDeviceName,
        remoteUpdatedAt: json.serverUpdatedAt,
        detectedAt: Date.now(),
      }
      await saveSyncAccount({
        ...account,
        status: 'connected',
        conflict,
        lastError: undefined,
      })
    } else {
      await saveSyncAccount({
        ...account,
        status: 'connected',
        lastError: errMsg,
      })
    }
    const err = new Error(errMsg) as Error & {
      code?: string
      serverRevision?: number
    }
    err.code = json.code
    err.serverRevision = json.serverRevision
    throw err
  }

  const resolvedChecksum = json.checksum || localChecksum
  const now = Date.now()
  const next: SyncAccountState = {
    ...account,
    status: 'connected',
    revision: json.revision,
    lastSyncedAt: now,
    lastAutoCheckAt: now,
    lastSyncedChecksum: resolvedChecksum,
    localDirty: false,
    conflict: undefined,
    lastError: undefined,
  }
  await saveSyncAccount(next)

  return {
    account: next,
    revision: json.revision,
    unchanged: Boolean(json.unchanged),
    checksum: resolvedChecksum,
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

interface RemoteSyncWorkspaceResponse {
  error?: string
  maxSyncSnapshots?: number
  workspace?: {
    revision: number
    checksum?: string
    deviceName?: string
    payload: LoomDeckBackupPayload
    updatedAt: string
  } | null
  snapshots?: CloudSyncSnapshot[]
}

async function fetchRemoteSyncState(
  account: SyncAccountState,
  recordLog = false
): Promise<RemoteSyncWorkspaceResponse> {
  if (!account.token) {
    throw new Error('请先登录云同步账号')
  }
  const base = normalizeServerUrl(account.serverUrl)
  const suffix = recordLog ? '?recordLog=1' : ''
  const res = await fetch(`${base}/api/ext/sync${suffix}`, {
    method: 'GET',
    headers: buildAuthHeaders(account.token),
  })
  const json = (await res.json().catch(() => ({}))) as RemoteSyncWorkspaceResponse
  if (!res.ok) {
    throw new Error(json.error || `拉取云端数据失败（HTTP ${res.status}）`)
  }
  return json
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
  const json = await fetchRemoteSyncState(account, true)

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
  const canonicalChecksum = await computeWorkspaceChecksum(
    json.workspace.payload
  )
  const now = Date.now()
  const next: SyncAccountState = {
    ...account,
    status: 'connected',
    revision: json.workspace.revision,
    lastSyncedAt: now,
    lastAutoCheckAt: now,
    lastSyncedChecksum: canonicalChecksum,
    localDirty: false,
    conflict: undefined,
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

export type SmartSyncOutcome =
  | {
      outcome: 'unchanged'
      account: SyncAccountState
      revision: number
    }
  | {
      outcome: 'pushed'
      account: SyncAccountState
      revision: number
    }
  | {
      outcome: 'pulled'
      account: SyncAccountState
      revision: number
      deviceName?: string
    }
  | {
      outcome: 'conflict'
      account: SyncAccountState
      conflict: SyncConflictInfo
    }

/**
 * 智能云同步决策（用于打开新标签页、每 3 小时定时同步与多设备校验）：
 * 1. 先比对本地与云端规范化内容校验和：完全一致时不生成任何新版本；
 * 2. 云端为空 -> 初始化推送 v1；
 * 3. 云端有更新且本地无未同步修改 -> 自动拉取云端；
 * 4. 云端无新版本且本地有改动（单设备场景） -> 本地即为最新，推送并生成新版本；
 * 5. 云端有更新且本地也有不同改动（多设备冲突） -> 不覆盖任何一方，标记冲突供用户一键智能合并/选择。
 */
export async function performSmartCloudSync(
  account: SyncAccountState,
  options?: { trigger?: 'startup' | 'periodic' | 'manual' }
): Promise<SmartSyncOutcome> {
  if (!account.token) {
    throw new Error('请先登录云同步账号')
  }

  const remote = await fetchRemoteSyncState(account, false)
  const localPayload = await buildWorkspaceBackup({ includeToken: false })
  const localChecksum = await computeWorkspaceChecksum(localPayload)
  const now = Date.now()

  // Case 1: 云端尚未初始化
  if (!remote.workspace?.payload) {
    const pushed = await pushWorkspaceToCloud(account, {
      force: true,
      source: options?.trigger === 'manual' ? 'manual' : 'auto',
      payloadOverride: localPayload,
    })
    return {
      outcome: 'pushed',
      account: pushed.account,
      revision: pushed.revision,
    }
  }

  const remoteWorkspace = remote.workspace
  const remoteChecksum = await computeWorkspaceChecksum(remoteWorkspace.payload)

  // Case 2: 本地内容与云端完全一致 -> 不创建版本，仅对齐版本信息与检查时间
  if (localChecksum === remoteChecksum) {
    const next: SyncAccountState = {
      ...account,
      status: 'connected',
      revision: remoteWorkspace.revision,
      lastSyncedChecksum: remoteChecksum,
      lastAutoCheckAt: now,
      localDirty: false,
      conflict: undefined,
      lastError: undefined,
    }
    await saveSyncAccount(next)
    return {
      outcome: 'unchanged',
      account: next,
      revision: remoteWorkspace.revision,
    }
  }

  const remoteIsAhead = remoteWorkspace.revision > account.revision
  const localChangedSinceLastSync = Boolean(
    account.localDirty &&
      (!account.lastSyncedChecksum ||
        localChecksum !== account.lastSyncedChecksum)
  )

  // Case 3: 云端版本更新，且本地无未同步修改 -> 自动拉取最新云端配置
  if (remoteIsAhead && !localChangedSinceLastSync) {
    await restoreWorkspaceBackup(JSON.stringify(remoteWorkspace.payload))
    const next: SyncAccountState = {
      ...account,
      status: 'connected',
      revision: remoteWorkspace.revision,
      lastSyncedAt: now,
      lastAutoCheckAt: now,
      lastSyncedChecksum: remoteChecksum,
      localDirty: false,
      conflict: undefined,
      lastError: undefined,
    }
    await saveSyncAccount(next)
    return {
      outcome: 'pulled',
      account: next,
      revision: remoteWorkspace.revision,
      deviceName: remoteWorkspace.deviceName,
    }
  }

  // Case 4: 云端版本未前进（单设备或仅当前设备有改动）-> 本地即为最新，推送生成新版本
  if (!remoteIsAhead) {
    const pushed = await pushWorkspaceToCloud(account, {
      force: false,
      source: options?.trigger === 'manual' ? 'manual' : 'auto',
      payloadOverride: localPayload,
    })
    return {
      outcome: pushed.unchanged ? 'unchanged' : 'pushed',
      account: pushed.account,
      revision: pushed.revision,
    }
  }

  // Case 5: 多设备真实冲突（云端已更新，且本地也有与上次同步不同的修改）
  const conflict: SyncConflictInfo = {
    remoteRevision: remoteWorkspace.revision,
    remoteDeviceName: remoteWorkspace.deviceName,
    remoteUpdatedAt: remoteWorkspace.updatedAt,
    detectedAt: now,
  }
  const next: SyncAccountState = {
    ...account,
    status: 'connected',
    lastAutoCheckAt: now,
    localDirty: true,
    conflict,
    lastError: undefined,
  }
  await saveSyncAccount(next)
  return {
    outcome: 'conflict',
    account: next,
    conflict,
  }
}

export async function resolveCloudSyncConflict(
  account: SyncAccountState,
  strategy: 'merge' | 'local' | 'remote'
): Promise<{
  account: SyncAccountState
  revision: number
  strategy: 'merge' | 'local' | 'remote'
}> {
  if (strategy === 'local') {
    const pushed = await pushWorkspaceToCloud(account, {
      force: true,
      source: 'manual',
    })
    return {
      account: pushed.account,
      revision: pushed.revision,
      strategy,
    }
  }

  if (strategy === 'remote') {
    const pulled = await pullWorkspaceFromCloud(account)
    return {
      account: pulled.account,
      revision: pulled.revision,
      strategy,
    }
  }

  // Smart Merge: combine local + remote, apply locally, then push merged snapshot
  const remote = await fetchRemoteSyncState(account, false)
  if (!remote.workspace?.payload) {
    const pushed = await pushWorkspaceToCloud(account, {
      force: true,
      source: 'manual',
    })
    return {
      account: pushed.account,
      revision: pushed.revision,
      strategy,
    }
  }

  const localPayload = await buildWorkspaceBackup({ includeToken: false })
  const merged = mergeWorkspacePayloads(localPayload, remote.workspace.payload)
  await restoreWorkspaceBackup(JSON.stringify(merged))

  const pushed = await pushWorkspaceToCloud(account, {
    force: true,
    source: 'manual',
    payloadOverride: merged,
  })
  return {
    account: pushed.account,
    revision: pushed.revision,
    strategy,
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
  maxSyncSnapshots: number
  snapshots: CloudSyncSnapshot[]
}> {
  const json = await fetchRemoteSyncState(account, false)
  return {
    currentRevision: json.workspace?.revision ?? 0,
    maxSyncSnapshots:
      json.maxSyncSnapshots ?? account.user?.group?.maxSyncSnapshots ?? 10,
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
  const checksum = await computeWorkspaceChecksum(json.payload)
  const now = Date.now()
  const next: SyncAccountState = {
    ...account,
    status: 'connected',
    revision: json.revision,
    lastSyncedAt: now,
    lastAutoCheckAt: now,
    lastSyncedChecksum: checksum,
    localDirty: false,
    conflict: undefined,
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
