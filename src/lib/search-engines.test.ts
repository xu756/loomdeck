import { describe, expect, it } from 'vitest'
import {
  buildSearchTargetUrl,
  DEFAULT_SEARCH_SETTINGS,
  looksLikeDirectUrl,
} from './search-engines'

describe('multi-engine search resolver', () => {
  it('detects direct domains and URLs cleanly', () => {
    expect(looksLikeDirectUrl('https://github.com/xu756')).toBe(true)
    expect(looksLikeDirectUrl('github.com/xu756/loomdeck')).toBe(true)
    expect(looksLikeDirectUrl('localhost:5173')).toBe(true)
    expect(looksLikeDirectUrl('vite react tanstack')).toBe(false)
  })

  it('builds encoded search URLs across different search engines and custom template', () => {
    expect(
      buildSearchTargetUrl('tanstack router', DEFAULT_SEARCH_SETTINGS)
    ).toBe('https://www.google.com/search?q=tanstack%20router')
    expect(
      buildSearchTargetUrl('shadcn', {
        ...DEFAULT_SEARCH_SETTINGS,
        activeEngineId: 'baidu',
      })
    ).toBe('https://www.baidu.com/s?wd=shadcn')
    expect(
      buildSearchTargetUrl('gh-proxy', {
        ...DEFAULT_SEARCH_SETTINGS,
        activeEngineId: 'github',
      })
    ).toBe('https://github.com/search?q=gh-proxy')
    expect(
      buildSearchTargetUrl('rust async', {
        ...DEFAULT_SEARCH_SETTINGS,
        activeEngineId: 'custom',
        customEngineName: 'Kagi',
        customEngineUrl: 'https://kagi.com/search?q={q}',
      })
    ).toBe('https://kagi.com/search?q=rust%20async')
    expect(
      buildSearchTargetUrl('gh-proxy.com/docs', DEFAULT_SEARCH_SETTINGS)
    ).toBe('https://gh-proxy.com/docs')
  })
})
