import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createBookmarkItem,
  getBookmarkTree,
  moveBookmarkItem,
  removeBookmarkItem,
  subscribeBookmarkEvents,
  updateBookmarkItem,
} from '@/lib/bookmarks'
import {
  closeTabs,
  getAcceleratorHistory,
  getAcceleratorSettings,
  getManualGroups,
  getQuickLinkGroups,
  getQuickLinks,
  getReadingQueue,
  getSavedSessions,
  getSearchSettings,
  getSyncAccount,
  getThemeSettings,
  getTodos,
  queryOpenTabs,
  saveAcceleratorHistory,
  saveAcceleratorSettings,
  saveManualGroups,
  saveQuickLinkGroups,
  saveQuickLinks,
  saveReadingQueue,
  saveSavedSessions,
  saveSearchSettings,
  saveSyncAccount,
  saveThemeSettings,
  saveTodos,
  sleepTabs,
  STORAGE_KEYS,
  subscribeStorageChanges,
  subscribeTabRuntimeEvents,
} from '@/lib/chrome-adapter'
import type {
  AcceleratorHistoryItem,
  AcceleratorSettings,
  ManualGroup,
  QuickLink,
  QuickLinkGroup,
  ReadingItem,
  SavedSession,
  SearchSettings,
  SyncAccountState,
  ThemeSettings,
  TodoItem,
} from '@/types'

export const QUERY_KEYS = {
  openTabs: ['open-tabs'] as const,
  bookmarks: ['bookmarks-tree'] as const,
  accelerator: ['accelerator-settings'] as const,
  acceleratorHistory: ['accelerator-history'] as const,
  theme: ['theme-settings'] as const,
  search: ['search-settings'] as const,
  quickLinks: ['quick-links'] as const,
  quickLinkGroups: ['quick-link-groups'] as const,
  savedSessions: ['saved-sessions'] as const,
  manualGroups: ['manual-groups'] as const,
  todos: ['todos'] as const,
  readingQueue: ['reading-queue'] as const,
  syncAccount: ['sync-account'] as const,
}

let dirtyMarkTimer: ReturnType<typeof setTimeout> | null = null

/**
 * 本地编辑不再每次修改都立即向云端创建版本；
 * 仅轻量标记存在未同步改动，交由打开时 / 每 3 小时定时同步 / 手动推送在校验不一致时生成版本。
 */
export function markWorkspaceDirty(
  onComplete?: (next: SyncAccountState) => void
) {
  if (dirtyMarkTimer) clearTimeout(dirtyMarkTimer)
  dirtyMarkTimer = setTimeout(() => {
    void (async () => {
      const account = await getSyncAccount()
      if (account.status !== 'connected' || !account.token) {
        return
      }
      const now = Date.now()
      if (
        account.localDirty &&
        account.localModifiedAt &&
        now - account.localModifiedAt < 10_000
      ) {
        return
      }
      const next: SyncAccountState = {
        ...account,
        localDirty: true,
        localModifiedAt: now,
      }
      await saveSyncAccount(next)
      onComplete?.(next)
    })()
  }, 400)
}

export const scheduleCloudAutoSync = markWorkspaceDirty

export function useChromeLiveSync() {
  const queryClient = useQueryClient()

  useEffect(() => {
    const unsubStorage = subscribeStorageChanges((changedKeys) => {
      if (changedKeys.includes(STORAGE_KEYS.accelerator)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.accelerator })
      }
      if (changedKeys.includes(STORAGE_KEYS.theme)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.theme })
      }
      if (changedKeys.includes(STORAGE_KEYS.search)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.search })
      }
      if (changedKeys.includes(STORAGE_KEYS.quickLinks)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.quickLinks })
      }
      if (changedKeys.includes(STORAGE_KEYS.quickLinkGroups)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.quickLinkGroups })
      }
      if (changedKeys.includes(STORAGE_KEYS.savedSessions)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.savedSessions })
      }
      if (changedKeys.includes(STORAGE_KEYS.manualGroups)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.manualGroups })
      }
      if (changedKeys.includes(STORAGE_KEYS.todos)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.todos })
      }
      if (changedKeys.includes(STORAGE_KEYS.readingQueue)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.readingQueue })
      }
      if (changedKeys.includes(STORAGE_KEYS.syncAccount)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.syncAccount })
      }
    })

    const unsubTabs = subscribeTabRuntimeEvents(() => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.openTabs })
    })

    const unsubBookmarks = subscribeBookmarkEvents(() => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bookmarks })
    })

    return () => {
      unsubStorage()
      unsubTabs()
      unsubBookmarks()
    }
  }, [queryClient])
}

export function useOpenTabsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.openTabs,
    queryFn: queryOpenTabs,
    staleTime: 2_000,
  })
}

export function useCloseTabsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (tabIds: number[]) => closeTabs(tabIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.openTabs })
    },
  })
}

export function useSleepTabsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (tabIds: number[]) => sleepTabs(tabIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.openTabs })
    },
  })
}

export function useBookmarksTreeQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.bookmarks,
    queryFn: getBookmarkTree,
    staleTime: 5_000,
  })
}

export function useCreateBookmarkMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createBookmarkItem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bookmarks })
    },
  })
}

export function useUpdateBookmarkMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      changes,
    }: {
      id: string
      changes: { title?: string; url?: string }
    }) => updateBookmarkItem(id, changes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bookmarks })
    },
  })
}

export function useRemoveBookmarkMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, isFolder }: { id: string; isFolder: boolean }) =>
      removeBookmarkItem(id, isFolder),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bookmarks })
    },
  })
}

export function useMoveBookmarkMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      destination,
    }: {
      id: string
      destination: { parentId: string; index?: number }
    }) => moveBookmarkItem(id, destination),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bookmarks })
    },
  })
}

export function useAcceleratorSettingsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.accelerator,
    queryFn: getAcceleratorSettings,
    staleTime: Infinity,
  })
}

export function useUpdateAcceleratorMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: AcceleratorSettings) => saveAcceleratorSettings(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.accelerator })
      queryClient.setQueryData(QUERY_KEYS.accelerator, next)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.accelerator })
      scheduleCloudAutoSync((acc) =>
        queryClient.setQueryData(QUERY_KEYS.syncAccount, acc)
      )
    },
  })
}

export function useThemeSettingsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.theme,
    queryFn: getThemeSettings,
    staleTime: Infinity,
  })
}

export function useUpdateThemeMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: ThemeSettings) => saveThemeSettings(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.theme })
      queryClient.setQueryData(QUERY_KEYS.theme, next)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.theme })
      scheduleCloudAutoSync((acc) =>
        queryClient.setQueryData(QUERY_KEYS.syncAccount, acc)
      )
    },
  })
}

export function useSearchSettingsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.search,
    queryFn: getSearchSettings,
    staleTime: Infinity,
  })
}

export function useUpdateSearchMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: SearchSettings) => saveSearchSettings(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.search })
      queryClient.setQueryData(QUERY_KEYS.search, next)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.search })
      scheduleCloudAutoSync((acc) =>
        queryClient.setQueryData(QUERY_KEYS.syncAccount, acc)
      )
    },
  })
}

export function useQuickLinksQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.quickLinks,
    queryFn: getQuickLinks,
    staleTime: Infinity,
  })
}

export function useSaveQuickLinksMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: QuickLink[]) => saveQuickLinks(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.quickLinks })
      queryClient.setQueryData(QUERY_KEYS.quickLinks, next)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.quickLinks })
      scheduleCloudAutoSync((acc) =>
        queryClient.setQueryData(QUERY_KEYS.syncAccount, acc)
      )
    },
  })
}

export function useQuickLinkGroupsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.quickLinkGroups,
    queryFn: getQuickLinkGroups,
    staleTime: Infinity,
  })
}

export function useSaveQuickLinkGroupsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: QuickLinkGroup[]) => saveQuickLinkGroups(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.quickLinkGroups })
      queryClient.setQueryData(QUERY_KEYS.quickLinkGroups, next)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.quickLinkGroups })
      scheduleCloudAutoSync((acc) =>
        queryClient.setQueryData(QUERY_KEYS.syncAccount, acc)
      )
    },
  })
}

export function useSavedSessionsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.savedSessions,
    queryFn: getSavedSessions,
    staleTime: Infinity,
  })
}

export function useSaveSessionsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: SavedSession[]) => saveSavedSessions(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.savedSessions })
      queryClient.setQueryData(QUERY_KEYS.savedSessions, next)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.savedSessions })
      scheduleCloudAutoSync((acc) =>
        queryClient.setQueryData(QUERY_KEYS.syncAccount, acc)
      )
    },
  })
}

export function useManualGroupsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.manualGroups,
    queryFn: getManualGroups,
    staleTime: Infinity,
  })
}

export function useSaveManualGroupsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: ManualGroup[]) => saveManualGroups(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.manualGroups })
      queryClient.setQueryData(QUERY_KEYS.manualGroups, next)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.manualGroups })
      scheduleCloudAutoSync((acc) =>
        queryClient.setQueryData(QUERY_KEYS.syncAccount, acc)
      )
    },
  })
}

export function useTodosQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.todos,
    queryFn: getTodos,
    staleTime: Infinity,
  })
}

export function useSaveTodosMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: TodoItem[]) => saveTodos(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.todos })
      queryClient.setQueryData(QUERY_KEYS.todos, next)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.todos })
      scheduleCloudAutoSync((acc) =>
        queryClient.setQueryData(QUERY_KEYS.syncAccount, acc)
      )
    },
  })
}

export function useReadingQueueQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.readingQueue,
    queryFn: getReadingQueue,
    staleTime: Infinity,
  })
}

export function useSaveReadingQueueMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: ReadingItem[]) => saveReadingQueue(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.readingQueue })
      queryClient.setQueryData(QUERY_KEYS.readingQueue, next)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.readingQueue })
      scheduleCloudAutoSync((acc) =>
        queryClient.setQueryData(QUERY_KEYS.syncAccount, acc)
      )
    },
  })
}

export function useAcceleratorHistoryQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.acceleratorHistory,
    queryFn: getAcceleratorHistory,
    staleTime: Infinity,
  })
}

export function useSaveAcceleratorHistoryMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: AcceleratorHistoryItem[]) =>
      saveAcceleratorHistory(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({
        queryKey: QUERY_KEYS.acceleratorHistory,
      })
      queryClient.setQueryData(QUERY_KEYS.acceleratorHistory, next)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.acceleratorHistory })
    },
  })
}

export function useSyncAccountQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.syncAccount,
    queryFn: getSyncAccount,
    staleTime: Infinity,
  })
}

export function useSaveSyncAccountMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: SyncAccountState) => saveSyncAccount(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.syncAccount })
      queryClient.setQueryData(QUERY_KEYS.syncAccount, next)
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.syncAccount })
    },
  })
}
