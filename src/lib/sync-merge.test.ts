import { describe, expect, it } from 'vitest'
import type { LoomDeckBackupPayload } from '@/types'
import { DEFAULT_THEME_SETTINGS } from './chrome-adapter'
import { DEFAULT_ACCELERATOR_SETTINGS } from './gh-proxy'
import { DEFAULT_SEARCH_SETTINGS } from './search-engines'
import {
  computeWorkspaceChecksum,
  mergeWorkspacePayloads,
} from './sync-merge'

function makePayload(
  overrides?: Partial<LoomDeckBackupPayload['data']>,
  exportedAt = '2026-12-29T10:00:00.000Z'
): LoomDeckBackupPayload {
  const { githubToken: _omit, ...safeAccel } = DEFAULT_ACCELERATOR_SETTINGS
  return {
    schemaVersion: 3,
    app: 'LoomDeck',
    exportedAt,
    data: {
      theme: { ...DEFAULT_THEME_SETTINGS },
      search: { ...DEFAULT_SEARCH_SETTINGS },
      quickLinks: [
        {
          id: 'ql_1',
          title: 'GitHub',
          url: 'https://github.com',
          iconType: 'site',
          groupId: 'g1',
        },
      ],
      quickLinkGroups: [{ id: 'g1', name: '开发', order: 0 }],
      savedSessions: [],
      manualGroups: [],
      todos: [],
      readingQueue: [],
      accelerator: { ...safeAccel },
      ...overrides,
    },
  }
}

describe('Workspace canonical checksum & multi-device smart merge', () => {
  it('computes identical checksums regardless of exportedAt or githubToken', async () => {
    const a = makePayload(
      {
        accelerator: {
          ...DEFAULT_ACCELERATOR_SETTINGS,
          githubToken: 'ghp_local_only_secret',
        },
      },
      '2026-12-29T08:00:00.000Z'
    )
    const b = makePayload({}, '2026-12-29T12:00:00.000Z')
    const c = makePayload({
      todos: [
        {
          id: 't1',
          title: 'New task',
          note: '',
          done: false,
          archived: false,
          createdAt: 100,
          updatedAt: 100,
        },
      ],
    })

    const hashA = await computeWorkspaceChecksum(a)
    const hashB = await computeWorkspaceChecksum(b)
    const hashC = await computeWorkspaceChecksum(c)

    expect(hashA).toBe(hashB)
    expect(hashA).not.toBe(hashC)
  })

  it('merges todos by latest updatedAt and unions quickLinks, sessions, readingQueue, and customDomains', () => {
    const local = makePayload({
      quickLinks: [
        {
          id: 'ql_1',
          title: 'GitHub',
          url: 'https://github.com',
          iconType: 'site',
        },
        {
          id: 'ql_local',
          title: 'Local Docs',
          url: 'https://docs.local.dev',
          iconType: 'site',
        },
      ],
      todos: [
        {
          id: 't_shared',
          title: 'Older local edit',
          note: '',
          done: false,
          archived: false,
          createdAt: 1000,
          updatedAt: 1500,
        },
        {
          id: 't_local_only',
          title: 'Local todo',
          note: '',
          done: false,
          archived: false,
          createdAt: 2000,
          updatedAt: 2000,
        },
      ],
      readingQueue: [
        {
          id: 'r_1',
          title: 'Paper A',
          url: 'https://arxiv.org/abs/1706.03762',
          kind: 'paper',
          note: '',
          done: false,
          createdAt: 100,
        },
      ],
      accelerator: {
        ...DEFAULT_ACCELERATOR_SETTINGS,
        githubToken: 'ghp_secret',
        customDomains: ['mirror-a.dev'],
      },
    })

    const remote = makePayload({
      quickLinks: [
        {
          id: 'ql_remote_dup',
          title: 'GitHub Dup',
          url: 'https://github.com/',
          iconType: 'site',
        },
        {
          id: 'ql_remote',
          title: 'Remote Site',
          url: 'https://remote.example.com',
          iconType: 'site',
        },
      ],
      todos: [
        {
          id: 't_shared',
          title: 'Newer remote edit',
          note: 'done on phone',
          done: true,
          archived: false,
          createdAt: 1000,
          updatedAt: 3000,
        },
        {
          id: 't_remote_only',
          title: 'Remote todo',
          note: '',
          done: false,
          archived: false,
          createdAt: 1800,
          updatedAt: 1800,
        },
      ],
      readingQueue: [
        {
          id: 'r_2',
          title: 'Paper A',
          url: 'https://arxiv.org/abs/1706.03762',
          kind: 'paper',
          note: '',
          done: true,
          createdAt: 100,
        },
        {
          id: 'r_3',
          title: 'Paper B',
          url: 'https://arxiv.org/abs/2303.08774',
          kind: 'paper',
          note: '',
          done: false,
          createdAt: 200,
        },
      ],
      accelerator: {
        ...DEFAULT_ACCELERATOR_SETTINGS,
        customDomains: ['mirror-b.dev'],
      },
    })

    const merged = mergeWorkspacePayloads(local, remote)

    // quickLinks: dedupes https://github.com/ while keeping both local & remote additions
    expect(merged.data.quickLinks.map((l) => l.id)).toEqual([
      'ql_1',
      'ql_local',
      'ql_remote',
    ])

    // todos: keeps all 3 and resolves t_shared to newer updatedAt=3000
    expect(merged.data.todos).toHaveLength(3)
    const sharedTodo = merged.data.todos.find((t) => t.id === 't_shared')
    expect(sharedTodo?.title).toBe('Newer remote edit')
    expect(sharedTodo?.done).toBe(true)

    // readingQueue: dedupes same URL and preserves done=true
    expect(merged.data.readingQueue).toHaveLength(2)
    const paperA = merged.data.readingQueue?.find((r) =>
      r.url.includes('1706.03762')
    )
    expect(paperA?.done).toBe(true)

    // customDomains unioned, githubToken stripped
    expect(merged.data.accelerator.customDomains).toEqual([
      'mirror-a.dev',
      'mirror-b.dev',
    ])
    expect(merged.data.accelerator.githubToken).toBeUndefined()
  })
})
