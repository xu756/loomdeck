import type { BookmarkNode } from '@/types';
import { createId } from './utils';

const DEMO_BOOKMARKS_KEY = 'loomdeck_v2:demo_bookmarks';

function createInitialDemoTree(): BookmarkNode[] {
  const now = Date.now();
  return [
    {
      id: '0',
      title: '',
      children: [
        {
          id: '1',
          parentId: '0',
          index: 0,
          title: '书签栏',
          children: [
            {
              id: 'b_1',
              parentId: '1',
              index: 0,
              title: 'GitHub',
              url: 'https://github.com',
              dateAdded: now - 86_400_000 * 14,
            },
            {
              id: 'b_2',
              parentId: '1',
              index: 1,
              title: 'GH-Proxy 文档与教程',
              url: 'https://gh-proxy.com/docs',
              dateAdded: now - 86_400_000 * 9,
            },
            {
              id: 'f_dev',
              parentId: '1',
              index: 2,
              title: '前端与工程文档',
              dateAdded: now - 86_400_000 * 7,
              children: [
                {
                  id: 'b_3',
                  parentId: 'f_dev',
                  index: 0,
                  title: 'TanStack Query Docs',
                  url: 'https://tanstack.com/query/latest',
                  dateAdded: now - 86_400_000 * 5,
                },
                {
                  id: 'b_4',
                  parentId: 'f_dev',
                  index: 1,
                  title: 'shadcn/ui Components',
                  url: 'https://ui.shadcn.com/docs/components',
                  dateAdded: now - 86_400_000 * 4,
                },
                {
                  id: 'b_5',
                  parentId: 'f_dev',
                  index: 2,
                  title: 'Vite Documentation',
                  url: 'https://vite.dev/guide/',
                  dateAdded: now - 86_400_000 * 2,
                },
              ],
            },
            {
              id: 'f_tools',
              parentId: '1',
              index: 3,
              title: '开源加速与容器',
              dateAdded: now - 86_400_000 * 3,
              children: [
                {
                  id: 'b_6',
                  parentId: 'f_tools',
                  index: 0,
                  title: 'Docker Hub',
                  url: 'https://hub.docker.com',
                  dateAdded: now - 86_400_000 * 2,
                },
                {
                  id: 'b_7',
                  parentId: 'f_tools',
                  index: 1,
                  title: 'GH-Proxy 私有仓库指南',
                  url: 'https://gh-proxy.com/docs/private-repo-guide',
                  dateAdded: now - 86_400_000,
                },
              ],
            },
          ],
        },
        {
          id: '2',
          parentId: '0',
          index: 1,
          title: '其他书签',
          children: [
            {
              id: 'b_8',
              parentId: '2',
              index: 0,
              title: 'MDN Web Docs',
              url: 'https://developer.mozilla.org',
              dateAdded: now - 86_400_000 * 12,
            },
            {
              id: 'b_9',
              parentId: '2',
              index: 1,
              title: 'Linux.do 社区',
              url: 'https://linux.do',
              dateAdded: now - 86_400_000 * 6,
            },
          ],
        },
      ],
    },
  ];
}

function loadDemoTree(): BookmarkNode[] {
  try {
    const raw = localStorage.getItem(DEMO_BOOKMARKS_KEY);
    if (raw) return JSON.parse(raw) as BookmarkNode[];
  } catch {
    // ignore
  }
  return createInitialDemoTree();
}

function saveDemoTree(tree: BookmarkNode[]) {
  try {
    localStorage.setItem(DEMO_BOOKMARKS_KEY, JSON.stringify(tree));
  } catch {
    // ignore
  }
}

export function hasChromeBookmarksApi(): boolean {
  return typeof chrome !== 'undefined' && typeof chrome.bookmarks?.getTree === 'function';
}

export function isBookmarkFolder(node: BookmarkNode): boolean {
  return !node.url;
}

export function findBookmarkNode(nodes: BookmarkNode[], id: string): BookmarkNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const found = findBookmarkNode(node.children, id);
      if (found) return found;
    }
  }
  return null;
}

export function isDescendantOf(
  nodes: BookmarkNode[],
  ancestorId: string,
  targetId: string,
): boolean {
  if (ancestorId === targetId) return true;
  const ancestor = findBookmarkNode(nodes, ancestorId);
  if (!ancestor?.children) return false;
  return Boolean(findBookmarkNode(ancestor.children, targetId));
}

export function flattenAllBookmarks(nodes: BookmarkNode[]): BookmarkNode[] {
  const result: BookmarkNode[] = [];
  const walk = (list: BookmarkNode[]) => {
    for (const node of list) {
      if (node.url) result.push(node);
      if (node.children) walk(node.children);
    }
  };
  walk(nodes);
  return result;
}

export function collectAllFolders(nodes: BookmarkNode[]): BookmarkNode[] {
  const folders: BookmarkNode[] = [];
  const walk = (list: BookmarkNode[]) => {
    for (const node of list) {
      if (isBookmarkFolder(node) && node.id !== '0') {
        folders.push(node);
      }
      if (node.children) walk(node.children);
    }
  };
  walk(nodes);
  return folders;
}

export function reindexChildren(children: BookmarkNode[], parentId: string): BookmarkNode[] {
  return children.map((child, idx) => ({
    ...child,
    parentId,
    index: idx,
  }));
}

export function moveNodeInTree(
  tree: BookmarkNode[],
  nodeId: string,
  targetParentId: string,
  targetIndex?: number,
): BookmarkNode[] {
  if (nodeId === targetParentId) return tree;
  if (isDescendantOf(tree, nodeId, targetParentId)) return tree;

  const cloned = structuredClone(tree);
  let detached: BookmarkNode | null = null;
  let originalParentId: string | undefined;
  let originalIndex = -1;

  const detach = (list: BookmarkNode[]): boolean => {
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (item.id === nodeId) {
        detached = item;
        originalParentId = item.parentId;
        originalIndex = i;
        list.splice(i, 1);
        return true;
      }
      if (item.children && detach(item.children)) {
        item.children = reindexChildren(item.children, item.id);
        return true;
      }
    }
    return false;
  };

  if (!detach(cloned) || !detached) return tree;

  const targetFolder = findBookmarkNode(cloned, targetParentId);
  if (!targetFolder || !isBookmarkFolder(targetFolder)) return tree;
  if (!targetFolder.children) targetFolder.children = [];

  let insertAt =
    typeof targetIndex === 'number'
      ? Math.max(0, Math.min(targetIndex, targetFolder.children.length))
      : targetFolder.children.length;

  // Adjust index when moving downward within the same parent (matches chrome.bookmarks.move semantics)
  if (
    originalParentId === targetParentId &&
    typeof targetIndex === 'number' &&
    originalIndex > -1 &&
    originalIndex < targetIndex
  ) {
    insertAt = Math.max(0, Math.min(targetIndex - 1, targetFolder.children.length));
  }

  targetFolder.children.splice(insertAt, 0, detached);
  targetFolder.children = reindexChildren(targetFolder.children, targetFolder.id);
  return cloned;
}

function normalizeChromeNodes(nodes: chrome.bookmarks.BookmarkTreeNode[]): BookmarkNode[] {
  return nodes.map((node) => ({
    id: node.id,
    parentId: node.parentId,
    index: node.index,
    title: node.title || '',
    url: node.url,
    dateAdded: node.dateAdded,
    children: node.children ? normalizeChromeNodes(node.children) : undefined,
  }));
}

export async function getBookmarkTree(): Promise<BookmarkNode[]> {
  if (hasChromeBookmarksApi()) {
    const raw = await chrome.bookmarks.getTree();
    return normalizeChromeNodes(raw);
  }
  return loadDemoTree();
}

export async function createBookmarkItem(input: {
  parentId: string;
  title: string;
  url?: string;
}): Promise<BookmarkNode> {
  if (hasChromeBookmarksApi()) {
    const created = await chrome.bookmarks.create({
      parentId: input.parentId,
      title: input.title,
      url: input.url,
    });
    return {
      id: created.id,
      parentId: created.parentId,
      index: created.index,
      title: created.title,
      url: created.url,
      dateAdded: created.dateAdded,
      children: created.url ? undefined : [],
    };
  }

  const tree = loadDemoTree();
  const parent = findBookmarkNode(tree, input.parentId);
  const newNode: BookmarkNode = {
    id: createId(input.url ? 'bm' : 'fld'),
    parentId: input.parentId,
    title: input.title,
    url: input.url,
    dateAdded: Date.now(),
    children: input.url ? undefined : [],
  };
  if (parent) {
    if (!parent.children) parent.children = [];
    parent.children.push(newNode);
    parent.children = reindexChildren(parent.children, parent.id);
    saveDemoTree(tree);
  }
  return newNode;
}

export async function updateBookmarkItem(
  id: string,
  changes: { title?: string; url?: string },
): Promise<void> {
  if (hasChromeBookmarksApi()) {
    await chrome.bookmarks.update(id, changes);
    return;
  }
  const tree = loadDemoTree();
  const node = findBookmarkNode(tree, id);
  if (node) {
    if (changes.title !== undefined) node.title = changes.title;
    if (changes.url !== undefined && node.url !== undefined) node.url = changes.url;
    saveDemoTree(tree);
  }
}

export async function removeBookmarkItem(id: string, isFolder: boolean): Promise<void> {
  if (hasChromeBookmarksApi()) {
    if (isFolder) {
      await chrome.bookmarks.removeTree(id);
    } else {
      await chrome.bookmarks.remove(id);
    }
    return;
  }
  const tree = loadDemoTree();
  const removeFrom = (list: BookmarkNode[]): boolean => {
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        list.splice(i, 1);
        return true;
      }
      if (list[i].children && removeFrom(list[i].children!)) {
        list[i].children = reindexChildren(list[i].children!, list[i].id);
        return true;
      }
    }
    return false;
  };
  removeFrom(tree);
  saveDemoTree(tree);
}

export async function moveBookmarkItem(
  id: string,
  destination: { parentId: string; index?: number },
): Promise<void> {
  if (hasChromeBookmarksApi()) {
    await chrome.bookmarks.move(id, destination);
    return;
  }
  const tree = loadDemoTree();
  const next = moveNodeInTree(tree, id, destination.parentId, destination.index);
  saveDemoTree(next);
}

export function subscribeBookmarkEvents(onChange: () => void): () => void {
  if (!hasChromeBookmarksApi()) return () => {};
  const events = [
    chrome.bookmarks.onCreated,
    chrome.bookmarks.onRemoved,
    chrome.bookmarks.onChanged,
    chrome.bookmarks.onMoved,
    chrome.bookmarks.onChildrenReordered,
  ];
  for (const ev of events) {
    ev?.addListener(onChange);
  }
  return () => {
    for (const ev of events) {
      ev?.removeListener(onChange);
    }
  };
}
