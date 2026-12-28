import { describe, expect, it } from 'vitest'
import type { BookmarkNode } from '@/types'
import {
  findBookmarkNode,
  flattenAllBookmarks,
  isDescendantOf,
  moveNodeInTree,
} from './bookmarks'

const sampleTree: BookmarkNode[] = [
  {
    id: '0',
    title: '',
    children: [
      {
        id: '1',
        parentId: '0',
        index: 0,
        title: 'Bookmarks Bar',
        children: [
          {
            id: 'a',
            parentId: '1',
            index: 0,
            title: 'A',
            url: 'https://a.com',
          },
          {
            id: 'b',
            parentId: '1',
            index: 1,
            title: 'B',
            url: 'https://b.com',
          },
          {
            id: 'f1',
            parentId: '1',
            index: 2,
            title: 'Folder 1',
            children: [
              {
                id: 'c',
                parentId: 'f1',
                index: 0,
                title: 'C',
                url: 'https://c.com',
              },
            ],
          },
        ],
      },
      {
        id: '2',
        parentId: '0',
        index: 1,
        title: 'Other',
        children: [],
      },
    ],
  },
]

describe('bookmark tree operations and drag-and-drop move', () => {
  it('flattens bookmarks and prevents moving a folder into its own descendant', () => {
    expect(flattenAllBookmarks(sampleTree).map((n) => n.id)).toEqual([
      'a',
      'b',
      'c',
    ])
    expect(isDescendantOf(sampleTree, '1', 'c')).toBe(true)
    expect(isDescendantOf(sampleTree, 'f1', '2')).toBe(false)

    // Moving folder '1' into its child 'f1' must be a no-op
    const unchanged = moveNodeInTree(sampleTree, '1', 'f1')
    expect(findBookmarkNode(unchanged, '1')?.parentId).toBe('0')
  })

  it('reorders items inside a folder and moves items across folders cleanly', () => {
    const reordered = moveNodeInTree(sampleTree, 'b', '1', 0)
    expect(
      findBookmarkNode(reordered, '1')?.children?.map((n) => n.id)
    ).toEqual(['b', 'a', 'f1'])

    const moved = moveNodeInTree(reordered, 'a', '2')
    expect(findBookmarkNode(moved, '1')?.children?.map((n) => n.id)).toEqual([
      'b',
      'f1',
    ])
    expect(findBookmarkNode(moved, '2')?.children?.map((n) => n.id)).toEqual([
      'a',
    ])
  })
})
