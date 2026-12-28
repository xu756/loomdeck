import type { LoomDeckBackupPayload } from '@/types'
import {
  getAcceleratorSettings,
  getQuickLinks,
  getSavedSessions,
  getSearchSettings,
  getThemeSettings,
  getTodos,
  saveAcceleratorSettings,
  saveQuickLinks,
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
  const [theme, search, quickLinks, savedSessions, todos, accelerator] =
    await Promise.all([
      getThemeSettings(),
      getSearchSettings(),
      getQuickLinks(),
      getSavedSessions(),
      getTodos(),
      getAcceleratorSettings(),
    ])

  const { githubToken, ...safeAccel } = accelerator

  return {
    schemaVersion: 2,
    app: 'LoomDeck',
    exportedAt: new Date().toISOString(),
    data: {
      theme,
      search,
      quickLinks,
      savedSessions,
      todos,
      accelerator: options?.includeToken
        ? { ...safeAccel, githubToken }
        : safeAccel,
    },
  }
}

export async function restoreWorkspaceBackup(rawJson: string): Promise<{
  quickLinksCount: number
  sessionsCount: number
  todosCount: number
}> {
  const parsed = JSON.parse(rawJson) as Partial<LoomDeckBackupPayload>
  if (!parsed || parsed.schemaVersion !== 2 || !parsed.data) {
    throw new Error(
      'Unsupported backup file format (expected LoomDeck schema v2)'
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
  if (Array.isArray(parsed.data.savedSessions)) {
    await saveSavedSessions(parsed.data.savedSessions)
  }
  if (Array.isArray(parsed.data.todos)) {
    await saveTodos(parsed.data.todos)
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
    sessionsCount: parsed.data.savedSessions?.length ?? 0,
    todosCount: parsed.data.todos?.length ?? 0,
  }
}
