import { describe, expect, it } from 'vitest'
import type { BookmarkNode } from '@/types'
import {
  exportBookmarksToNetscapeHtml,
  getBookmarkBreadcrumbPath,
} from './bookmark-export'

const SAMPLE_TREE: BookmarkNode[] = [
  {
    id: '0',
    title: '',
    children: [
      {
        id: '1',
        parentId: '0',
        title: '书签栏',
        dateAdded: 1700000000000,
        children: [
          {
            id: '10',
            parentId: '1',
            title: 'Dev & Docs',
            dateAdded: 1700000100000,
            children: [
              {
                id: '100',
                parentId: '10',
                title: 'React <19> "Docs"',
                url: 'https://react.dev/?a=1&b=2',
                dateAdded: 1700000200000,
              },
              {
                id: '101',
                parentId: '10',
                title: 'AI Tools',
                dateAdded: 1700000300000,
                children: [],
              },
            ],
          },
        ],
      },
    ],
  },
]

describe('bookmark-export helpers', () => {
  it('computes ancestor breadcrumb path excluding root id 0', () => {
    const path = getBookmarkBreadcrumbPath(SAMPLE_TREE, '101')
    expect(path.map((n) => n.id)).toEqual(['1', '10', '101'])
    expect(path.map((n) => n.title)).toEqual([
      '书签栏',
      'Dev & Docs',
      'AI Tools',
    ])
  })

  it('returns empty breadcrumb path for unknown folder id', () => {
    expect(getBookmarkBreadcrumbPath(SAMPLE_TREE, 'missing')).toEqual([])
  })

  it('exports valid Netscape Bookmark HTML with escaped special characters', () => {
    const html = exportBookmarksToNetscapeHtml(SAMPLE_TREE)
    expect(html).toContain('<!DOCTYPE NETSCAPE-Bookmark-file-1>')
    expect(html).toContain('<TITLE>LoomDeck Bookmarks</TITLE>')
    expect(html).toContain('<DT><H3 ADD_DATE="1700000000">书签栏</H3>')
    expect(html).toContain('<DT><H3 ADD_DATE="1700000100">Dev &amp; Docs</H3>')
    expect(html).toContain(
      '<DT><A HREF="https://react.dev/?a=1&amp;b=2" ADD_DATE="1700000200">React &lt;19&gt; &quot;Docs&quot;</A>'
    )
    expect(html).toContain('</DL><p>')
  })
})
