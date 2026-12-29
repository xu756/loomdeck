import { describe, expect, it } from 'vitest'
import {
  buildOAuthStartUrl,
  DEFAULT_CLOUD_SERVER_URL,
  normalizeServerUrl,
} from './cloud-sync'

describe('cloud-sync helpers', () => {
  it('normalizes valid server URLs and falls back to loomdeck.xu756.top', () => {
    expect(normalizeServerUrl('')).toBe(DEFAULT_CLOUD_SERVER_URL)
    expect(normalizeServerUrl('https://loomdeck.xu756.top/')).toBe(
      'https://loomdeck.xu756.top'
    )
    expect(normalizeServerUrl('http://localhost:3000/foo/bar')).toBe(
      'http://localhost:3000'
    )
    expect(normalizeServerUrl('not-a-url')).toBe(DEFAULT_CLOUD_SERVER_URL)
  })

  it('builds GitHub and Google OAuth start URLs cleanly', () => {
    const gh = new URL(
      buildOAuthStartUrl('https://loomdeck.xu756.top/', 'github')
    )
    expect(gh.origin).toBe('https://loomdeck.xu756.top')
    expect(gh.pathname).toBe('/api/ext/auth/oauth/github')
    expect(gh.searchParams.get('device')).toBeTruthy()

    const google = new URL(
      buildOAuthStartUrl('http://localhost:3000', 'google')
    )
    expect(google.origin).toBe('http://localhost:3000')
    expect(google.pathname).toBe('/api/ext/auth/oauth/google')
  })
})
