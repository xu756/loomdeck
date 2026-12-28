import type { BookmarkNode } from '@/types';
import { isBookmarkFolder } from './bookmarks';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Finds the ancestor path from root folders down to the target folder ID for breadcrumbs.
 */
export function getBookmarkBreadcrumbPath(
  rootNodes: BookmarkNode[],
  targetId: string,
): BookmarkNode[] {
  const path: BookmarkNode[] = [];

  const dfs = (list: BookmarkNode[]): boolean => {
    for (const node of list) {
      if (node.id === targetId) {
        if (node.id !== '0') path.push(node);
        return true;
      }
      if (node.children && dfs(node.children)) {
        if (node.id !== '0') path.unshift(node);
        return true;
      }
    }
    return false;
  };

  dfs(rootNodes);
  return path;
}

/**
 * Serializes a BookmarkNode tree into standard Netscape Bookmark HTML format
 * compatible with Chrome, Edge, Safari, and Firefox import.
 */
export function exportBookmarksToNetscapeHtml(rootNodes: BookmarkNode[]): string {
  const lines: string[] = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>LoomDeck Bookmarks</TITLE>',
    '<H1>LoomDeck Bookmarks</H1>',
    '<DL><p>',
  ];

  const walk = (nodes: BookmarkNode[], indent: string) => {
    for (const node of nodes) {
      if (node.id === '0' && node.children) {
        walk(node.children, indent);
        continue;
      }
      const addDate = Math.floor((node.dateAdded ?? Date.now()) / 1000);
      if (isBookmarkFolder(node)) {
        lines.push(`${indent}<DT><H3 ADD_DATE="${addDate}">${escapeHtml(node.title || 'Folder')}</H3>`);
        lines.push(`${indent}<DL><p>`);
        if (node.children) walk(node.children, `${indent}    `);
        lines.push(`${indent}</DL><p>`);
      } else if (node.url) {
        lines.push(
          `${indent}<DT><A HREF="${escapeHtml(node.url)}" ADD_DATE="${addDate}">${escapeHtml(node.title || node.url)}</A>`,
        );
      }
    }
  };

  walk(rootNodes, '    ');
  lines.push('</DL><p>');
  return lines.join('\n');
}
