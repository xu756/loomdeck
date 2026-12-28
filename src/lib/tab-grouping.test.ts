import { describe, expect, it } from 'vitest'
import type { OpenTabItem } from '@/types'
import { findDuplicateTabs, groupOpenTabs } from './tab-grouping'

const makeTab = (
  overrides: Partial<OpenTabItem> & { id: number; url: string }
): OpenTabItem => ({
  windowId: 1,
  title: 'Tab',
  active: false,
  pinned: false,
  discarded: false,
  groupId: -1,
  ...overrides,
})

describe('tab grouping and deduplication', () => {
  it('groups Chrome tab groups, domain buckets, and single-tab homepages cleanly', () => {
    const tabs: OpenTabItem[] = [
      makeTab({
        id: 1,
        title: 'Repo',
        url: 'https://github.com/xu756/loomdeck',
        groupId: 7,
      }),
      makeTab({
        id: 2,
        title: 'Docs A',
        url: 'https://tanstack.com/query/latest',
      }),
      makeTab({
        id: 3,
        title: 'Docs B',
        url: 'https://tanstack.com/router/latest',
      }),
      makeTab({ id: 4, title: 'Example Home', url: 'https://example.com/' }),
      makeTab({ id: 5, title: 'New Tab', url: 'chrome://newtab/' }),
    ]

    const buckets = groupOpenTabs(tabs, [
      { id: 7, title: 'Work', color: 'green', collapsed: false },
    ])
    expect(buckets.map((b) => b.kind)).toEqual([
      'chrome-group',
      'domain',
      'homepages',
    ])
    expect(buckets[0].title).toBe('Work')
    expect(buckets[1].title).toBe('tanstack.com')
    expect(buckets[1].tabs).toHaveLength(2)
    expect(buckets[2].title).toBe('Homepages')
    expect(buckets[2].tabs).toHaveLength(1)
  })

  it('finds duplicate tabs while keeping active or pinned instances', () => {
    const tabs: OpenTabItem[] = [
      makeTab({ id: 1, url: 'https://github.com/a/b', active: false }),
      makeTab({ id: 2, url: 'https://github.com/a/b#readme', active: true }),
      makeTab({ id: 3, url: 'https://github.com/c/d' }),
    ]
    const dupes = findDuplicateTabs(tabs)
    expect(dupes).toHaveLength(1)
    expect(dupes[0].id).toBe(1)
  })
})
