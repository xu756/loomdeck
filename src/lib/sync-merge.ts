import type {
  LoomDeckBackupPayload,
  ManualGroup,
  QuickLink,
  QuickLinkGroup,
  ReadingItem,
  SavedSession,
  TodoItem,
} from '@/types'

function stableSortValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableSortValue)
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    const out: Record<string, unknown> = {}
    for (const [k, v] of entries) {
      out[k] = stableSortValue(v)
    }
    return out
  }
  return value
}

/**
 * Strips sensitive githubToken and produces a deterministic JSON representation
 * of workspace data (ignoring exportedAt and object key ordering) matching the
 * backend canonicalizeSyncDataForChecksum() function.
 */
export function canonicalizeWorkspaceData(
  data: LoomDeckBackupPayload['data']
): string {
  const safeData = { ...data }
  if (safeData.accelerator && typeof safeData.accelerator === 'object') {
    const { githubToken: _omit, ...safeAccel } = safeData.accelerator
    safeData.accelerator = safeAccel
  }
  return JSON.stringify(stableSortValue(safeData))
}

export async function computeWorkspaceChecksum(
  payload: LoomDeckBackupPayload
): Promise<string> {
  const canonical = canonicalizeWorkspaceData(payload.data)
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(canonical)
    const digest = await crypto.subtle.digest('SHA-256', encoded)
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  // Fallback FNV-1a 64-bit hex if SubtleCrypto is unavailable
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < canonical.length; i += 1) {
    const c = canonical.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193)
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b)
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`
}

function normalizeUrlKey(url: string): string {
  return url.trim().replace(/\/+$/, '').toLowerCase()
}

function mergeQuickLinkGroups(
  local: QuickLinkGroup[] = [],
  remote: QuickLinkGroup[] = []
): QuickLinkGroup[] {
  const byId = new Map<string, QuickLinkGroup>()
  for (const g of remote) {
    byId.set(g.id, g)
  }
  for (const g of local) {
    byId.set(g.id, g)
  }
  return Array.from(byId.values()).sort((a, b) => a.order - b.order)
}

function mergeQuickLinks(
  local: QuickLink[] = [],
  remote: QuickLink[] = []
): QuickLink[] {
  const result: QuickLink[] = [...local]
  const seenIds = new Set(local.map((item) => item.id))
  const seenUrls = new Set(local.map((item) => normalizeUrlKey(item.url)))

  for (const item of remote) {
    if (seenIds.has(item.id)) continue
    const urlKey = normalizeUrlKey(item.url)
    if (urlKey && seenUrls.has(urlKey)) continue
    seenIds.add(item.id)
    if (urlKey) seenUrls.add(urlKey)
    result.push(item)
  }

  return result
}

function mergeManualGroups(
  local: ManualGroup[] = [],
  remote: ManualGroup[] = []
): ManualGroup[] {
  const byId = new Map<string, ManualGroup>()
  for (const g of remote) {
    byId.set(g.id, { ...g, tabUrls: [...g.tabUrls] })
  }
  for (const g of local) {
    const existing = byId.get(g.id)
    if (existing) {
      const mergedUrls = Array.from(
        new Set([...g.tabUrls, ...existing.tabUrls])
      )
      byId.set(g.id, { ...g, tabUrls: mergedUrls })
    } else {
      byId.set(g.id, { ...g, tabUrls: [...g.tabUrls] })
    }
  }
  return Array.from(byId.values())
}

function mergeSavedSessions(
  local: SavedSession[] = [],
  remote: SavedSession[] = []
): SavedSession[] {
  const byId = new Map<string, SavedSession>()
  for (const s of remote) {
    byId.set(s.id, s)
  }
  for (const s of local) {
    byId.set(s.id, s)
  }
  return Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt)
}

function mergeTodos(local: TodoItem[] = [], remote: TodoItem[] = []): TodoItem[] {
  const byId = new Map<string, TodoItem>()
  for (const item of remote) {
    byId.set(item.id, item)
  }
  for (const item of local) {
    const existing = byId.get(item.id)
    if (!existing || (item.updatedAt ?? 0) >= (existing.updatedAt ?? 0)) {
      byId.set(item.id, item)
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
  )
}

function mergeReadingQueue(
  local: ReadingItem[] = [],
  remote: ReadingItem[] = []
): ReadingItem[] {
  const byId = new Map<string, ReadingItem>()
  const byUrl = new Map<string, string>()

  for (const item of remote) {
    byId.set(item.id, item)
    const key = normalizeUrlKey(item.url)
    if (key) byUrl.set(key, item.id)
  }

  for (const item of local) {
    const existingById = byId.get(item.id)
    if (existingById) {
      byId.set(item.id, {
        ...existingById,
        ...item,
        done: item.done || existingById.done,
      })
      continue
    }
    const urlKey = normalizeUrlKey(item.url)
    const sameUrlId = urlKey ? byUrl.get(urlKey) : undefined
    if (sameUrlId) {
      const existing = byId.get(sameUrlId)
      if (existing) {
        byId.set(sameUrlId, {
          ...existing,
          ...item,
          id: existing.id,
          done: item.done || existing.done,
        })
        continue
      }
    }
    byId.set(item.id, item)
    if (urlKey) byUrl.set(urlKey, item.id)
  }

  return Array.from(byId.values()).sort(
    (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
  )
}

/**
 * Smart multi-device conflict merge:
 * - Preserves items created on either device across quickLinks, groups, sessions, todos, and readingQueue
 * - Resolves same-id todo edits by latest updatedAt
 * - Unions customDomains and manualGroup tabUrls without duplicating entries
 * - Keeps active device's local theme/search/accelerator preferences as primary
 */
export function mergeWorkspacePayloads(
  local: LoomDeckBackupPayload,
  remote: LoomDeckBackupPayload
): LoomDeckBackupPayload {
  const mergedCustomDomains = Array.from(
    new Set([
      ...(local.data.accelerator?.customDomains ?? []),
      ...(remote.data.accelerator?.customDomains ?? []),
    ])
  )

  const { githubToken: _localToken, ...localSafeAccel } = local.data.accelerator
  const { githubToken: _remoteToken, ...remoteSafeAccel } =
    remote.data.accelerator

  return {
    schemaVersion: 3,
    app: 'LoomDeck',
    exportedAt: new Date().toISOString(),
    data: {
      theme: { ...remote.data.theme, ...local.data.theme },
      search: { ...remote.data.search, ...local.data.search },
      quickLinkGroups: mergeQuickLinkGroups(
        local.data.quickLinkGroups,
        remote.data.quickLinkGroups
      ),
      quickLinks: mergeQuickLinks(local.data.quickLinks, remote.data.quickLinks),
      savedSessions: mergeSavedSessions(
        local.data.savedSessions,
        remote.data.savedSessions
      ),
      manualGroups: mergeManualGroups(
        local.data.manualGroups,
        remote.data.manualGroups
      ),
      todos: mergeTodos(local.data.todos, remote.data.todos),
      readingQueue: mergeReadingQueue(
        local.data.readingQueue,
        remote.data.readingQueue
      ),
      accelerator: {
        ...remoteSafeAccel,
        ...localSafeAccel,
        customDomains: mergedCustomDomains,
      },
    },
  }
}
