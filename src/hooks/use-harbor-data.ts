import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createBookmarkItem,
  getBookmarkTree,
  moveBookmarkItem,
  removeBookmarkItem,
  subscribeBookmarkEvents,
  updateBookmarkItem,
} from '@/lib/bookmarks';
import {
  closeTabs,
  getAcceleratorHistory,
  getAcceleratorSettings,
  getManualGroups,
  getQuickLinks,
  getSavedSessions,
  getSearchSettings,
  getThemeSettings,
  getTodos,
  queryOpenTabs,
  saveAcceleratorHistory,
  saveAcceleratorSettings,
  saveManualGroups,
  saveQuickLinks,
  saveSavedSessions,
  saveSearchSettings,
  saveThemeSettings,
  saveTodos,
  sleepTabs,
  STORAGE_KEYS,
  subscribeStorageChanges,
  subscribeTabRuntimeEvents,
} from '@/lib/chrome-adapter';
import type {
  AcceleratorHistoryItem,
  AcceleratorSettings,
  ManualGroup,
  QuickLink,
  SavedSession,
  SearchSettings,
  ThemeSettings,
  TodoItem,
} from '@/types';

export const QUERY_KEYS = {
  openTabs: ['open-tabs'] as const,
  bookmarks: ['bookmarks-tree'] as const,
  accelerator: ['accelerator-settings'] as const,
  acceleratorHistory: ['accelerator-history'] as const,
  theme: ['theme-settings'] as const,
  search: ['search-settings'] as const,
  quickLinks: ['quick-links'] as const,
  savedSessions: ['saved-sessions'] as const,
  manualGroups: ['manual-groups'] as const,
  todos: ['todos'] as const,
};

export function useChromeLiveSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const unsubStorage = subscribeStorageChanges((changedKeys) => {
      if (changedKeys.includes(STORAGE_KEYS.accelerator)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.accelerator });
      }
      if (changedKeys.includes(STORAGE_KEYS.theme)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.theme });
      }
      if (changedKeys.includes(STORAGE_KEYS.search)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.search });
      }
      if (changedKeys.includes(STORAGE_KEYS.quickLinks)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.quickLinks });
      }
      if (changedKeys.includes(STORAGE_KEYS.savedSessions)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.savedSessions });
      }
      if (changedKeys.includes(STORAGE_KEYS.manualGroups)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.manualGroups });
      }
      if (changedKeys.includes(STORAGE_KEYS.todos)) {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.todos });
      }
    });

    const unsubTabs = subscribeTabRuntimeEvents(() => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.openTabs });
    });

    const unsubBookmarks = subscribeBookmarkEvents(() => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bookmarks });
    });

    return () => {
      unsubStorage();
      unsubTabs();
      unsubBookmarks();
    };
  }, [queryClient]);
}

export function useOpenTabsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.openTabs,
    queryFn: queryOpenTabs,
    staleTime: 2_000,
  });
}

export function useCloseTabsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tabIds: number[]) => closeTabs(tabIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.openTabs });
    },
  });
}

export function useSleepTabsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tabIds: number[]) => sleepTabs(tabIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.openTabs });
    },
  });
}

export function useBookmarksTreeQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.bookmarks,
    queryFn: getBookmarkTree,
    staleTime: 5_000,
  });
}

export function useCreateBookmarkMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createBookmarkItem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bookmarks });
    },
  });
}

export function useUpdateBookmarkMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: { title?: string; url?: string } }) =>
      updateBookmarkItem(id, changes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bookmarks });
    },
  });
}

export function useRemoveBookmarkMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isFolder }: { id: string; isFolder: boolean }) =>
      removeBookmarkItem(id, isFolder),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bookmarks });
    },
  });
}

export function useMoveBookmarkMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      destination,
    }: {
      id: string;
      destination: { parentId: string; index?: number };
    }) => moveBookmarkItem(id, destination),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.bookmarks });
    },
  });
}

export function useAcceleratorSettingsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.accelerator,
    queryFn: getAcceleratorSettings,
    staleTime: Infinity,
  });
}

export function useUpdateAcceleratorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (next: AcceleratorSettings) => saveAcceleratorSettings(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.accelerator });
      queryClient.setQueryData(QUERY_KEYS.accelerator, next);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.accelerator });
    },
  });
}

export function useThemeSettingsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.theme,
    queryFn: getThemeSettings,
    staleTime: Infinity,
  });
}

export function useUpdateThemeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (next: ThemeSettings) => saveThemeSettings(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.theme });
      queryClient.setQueryData(QUERY_KEYS.theme, next);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.theme });
    },
  });
}

export function useSearchSettingsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.search,
    queryFn: getSearchSettings,
    staleTime: Infinity,
  });
}

export function useUpdateSearchMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (next: SearchSettings) => saveSearchSettings(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.search });
      queryClient.setQueryData(QUERY_KEYS.search, next);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.search });
    },
  });
}

export function useQuickLinksQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.quickLinks,
    queryFn: getQuickLinks,
    staleTime: Infinity,
  });
}

export function useSaveQuickLinksMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (next: QuickLink[]) => saveQuickLinks(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.quickLinks });
      queryClient.setQueryData(QUERY_KEYS.quickLinks, next);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.quickLinks });
    },
  });
}

export function useSavedSessionsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.savedSessions,
    queryFn: getSavedSessions,
    staleTime: Infinity,
  });
}

export function useSaveSessionsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (next: SavedSession[]) => saveSavedSessions(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.savedSessions });
      queryClient.setQueryData(QUERY_KEYS.savedSessions, next);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.savedSessions });
    },
  });
}

export function useManualGroupsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.manualGroups,
    queryFn: getManualGroups,
    staleTime: Infinity,
  });
}

export function useSaveManualGroupsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (next: ManualGroup[]) => saveManualGroups(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.manualGroups });
      queryClient.setQueryData(QUERY_KEYS.manualGroups, next);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.manualGroups });
    },
  });
}

export function useTodosQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.todos,
    queryFn: getTodos,
    staleTime: Infinity,
  });
}

export function useSaveTodosMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (next: TodoItem[]) => saveTodos(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.todos });
      queryClient.setQueryData(QUERY_KEYS.todos, next);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.todos });
    },
  });
}

export function useAcceleratorHistoryQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.acceleratorHistory,
    queryFn: getAcceleratorHistory,
    staleTime: Infinity,
  });
}

export function useSaveAcceleratorHistoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (next: AcceleratorHistoryItem[]) => saveAcceleratorHistory(next),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.acceleratorHistory });
      queryClient.setQueryData(QUERY_KEYS.acceleratorHistory, next);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.acceleratorHistory });
    },
  });
}
