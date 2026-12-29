import type { LoomDeckBackupPayload } from '@/types'
import {
  getAcceleratorSettings,
  getManualGroups,
  getQuickLinkGroups,
  getQuickLinks,
  getReadingQueue,
  getSavedSessions,
  getSearchSettings,
  getThemeSettings,
  getTodos,
  saveAcceleratorSettings,
  saveManualGroups,
  saveQuickLinkGroups,
  saveQuickLinks,
  saveReadingQueue,
  saveSavedSessions,
  saveSearchSettings,
  saveThemeSettings,
  saveTodos,
} from './chrome-adapter'
import { DEFAULT_ACCELERATOR_SETTINGS } from './gh-proxy'
import { DEFAULT_SEARCH_SETTINGS } from './search-engines'

export async function buildWorkspaceBackup(options?: {
  includeToken?: boolean
}): Promise<LoomDeckBackupPayload> {
  const [
    theme,
    search,
    quickLinks,
    quickLinkGroups,
    savedSessions,
    manualGroups,
    todos,
    readingQueue,
    accelerator,
  ] = await Promise.all([
    getThemeSettings(),
    getSearchSettings(),
    getQuickLinks(),
    getQuickLinkGroups(),
    getSavedSessions(),
    getManualGroups(),
    getTodos(),
    getReadingQueue(),
    getAcceleratorSettings(),
  ])

  const { githubToken, ...safeAccel } = accelerator

  return {
    schemaVersion: 3,
    app: 'LoomDeck',
    exportedAt: new Date().toISOString(),
    data: {
      theme,
      search,
      quickLinks,
      quickLinkGroups,
      savedSessions,
      manualGroups,
      todos,
      readingQueue,
      accelerator: options?.includeToken
        ? { ...safeAccel, githubToken }
        : safeAccel,
    },
  }
}

export async function restoreWorkspaceBackup(rawJson: string): Promise<{
  quickLinksCount: number
  groupsCount: number
  sessionsCount: number
  todosCount: number
}> {
  const parsed = JSON.parse(rawJson) as Partial<LoomDeckBackupPayload>
  if (
    !parsed ||
    (parsed.schemaVersion !== 2 && parsed.schemaVersion !== 3) ||
    !parsed.data
  ) {
    throw new Error(
      'Unsupported backup file format (expected LoomDeck schema v2 or v3)'
    )
  }

  const currentTheme = await getThemeSettings()
  const currentAccel = await getAcceleratorSettings()

  if (parsed.data.theme) {
    await saveThemeSettings({ ...currentTheme, ...parsed.data.theme })
  }
  if (parsed.data.search) {
    await saveSearchSettings({
      ...DEFAULT_SEARCH_SETTINGS,
      ...parsed.data.search,
    })
  }
  if (Array.isArray(parsed.data.quickLinks)) {
    await saveQuickLinks(parsed.data.quickLinks)
  }
  if (Array.isArray(parsed.data.quickLinkGroups)) {
    await saveQuickLinkGroups(parsed.data.quickLinkGroups)
  }
  if (Array.isArray(parsed.data.savedSessions)) {
    await saveSavedSessions(parsed.data.savedSessions)
  }
  if (Array.isArray(parsed.data.manualGroups)) {
    await saveManualGroups(parsed.data.manualGroups)
  }
  if (Array.isArray(parsed.data.todos)) {
    await saveTodos(parsed.data.todos)
  }
  if (Array.isArray(parsed.data.readingQueue)) {
    await saveReadingQueue(parsed.data.readingQueue)
  }
  if (parsed.data.accelerator) {
    await saveAcceleratorSettings({
      ...DEFAULT_ACCELERATOR_SETTINGS,
      ...currentAccel,
      ...parsed.data.accelerator,
      githubToken:
        parsed.data.accelerator.githubToken ?? currentAccel.githubToken,
    })
  }

  return {
    quickLinksCount: parsed.data.quickLinks?.length ?? 0,
    groupsCount:
      (parsed.data.quickLinkGroups?.length ?? 0) +
      (parsed.data.manualGroups?.length ?? 0),
    sessionsCount: parsed.data.savedSessions?.length ?? 0,
    todosCount: parsed.data.todos?.length ?? 0,
  }
}
