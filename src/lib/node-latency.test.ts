import { describe, expect, it } from 'vitest'
import {
  classifyLatency,
  pickFastestNodeHost,
  type NodeLatencyResult,
} from './node-latency'

describe('node-latency helpers', () => {
  it('classifies latency thresholds accurately', () => {
    expect(classifyLatency(null)).toBe('error')
    expect(classifyLatency(45)).toBe('fast')
    expect(classifyLatency(219)).toBe('fast')
    expect(classifyLatency(220)).toBe('medium')
    expect(classifyLatency(599)).toBe('medium')
    expect(classifyLatency(600)).toBe('slow')
    expect(classifyLatency(1450)).toBe('slow')
  })

  it('picks the lowest latency host and ignores timed-out nodes', () => {
    const results: Record<string, NodeLatencyResult> = {
      'v4.gh-proxy.org': {
        host: 'v4.gh-proxy.org',
        latencyMs: 310,
        status: 'medium',
      },
      'gh-proxy.com': {
        host: 'gh-proxy.com',
        latencyMs: null,
        status: 'error',
      },
      'gh-proxy.org': { host: 'gh-proxy.org', latencyMs: 118, status: 'fast' },
      'v6.gh-proxy.org': {
        host: 'v6.gh-proxy.org',
        latencyMs: 640,
        status: 'slow',
      },
    }

    expect(pickFastestNodeHost(results)).toBe('gh-proxy.org')
  })

  it('returns null when all nodes fail or results are empty', () => {
    expect(pickFastestNodeHost({})).toBeNull()
    expect(
      pickFastestNodeHost({
        'v4.gh-proxy.org': {
          host: 'v4.gh-proxy.org',
          latencyMs: null,
          status: 'error',
        },
        'gh-proxy.com': {
          host: 'gh-proxy.com',
          latencyMs: null,
          status: 'error',
        },
      })
    ).toBeNull()
  })
})
