import type { SearchEngineId, SearchSettings } from '@/types'

export interface SearchEngineDefinition {
  id: SearchEngineId
  name: string
  shortLabel: string
  urlTemplate: string
  domain: string
  bangs?: string[]
  placeholderZh: string
  placeholderEn: string
}

export const SEARCH_ENGINES: SearchEngineDefinition[] = [
  {
    id: 'google',
    name: 'Google',
    shortLabel: 'Google',
    urlTemplate: 'https://www.google.com/search?q={q}',
    domain: 'google.com',
    bangs: ['!g'],
    placeholderZh: '搜索或输入 !ar / !gs / !hf / !gh / !doi 快速直达...',
    placeholderEn: 'Search or use !ar / !gs / !hf / !gh / !doi...',
  },
  {
    id: 'scholar',
    name: 'Google Scholar',
    shortLabel: 'Scholar',
    urlTemplate: 'https://scholar.google.com/scholar?q={q}',
    domain: 'scholar.google.com',
    bangs: ['!gs', '!scholar'],
    placeholderZh: '在 Google Scholar 检索学术论文与引用...',
    placeholderEn: 'Search papers on Google Scholar...',
  },
  {
    id: 'arxiv',
    name: 'arXiv',
    shortLabel: 'arXiv',
    urlTemplate:
      'https://arxiv.org/search/?query={q}&searchtype=all&source=header',
    domain: 'arxiv.org',
    bangs: ['!ar', '!arxiv'],
    placeholderZh: '搜索 arXiv 预印本论文或直接输入 arXiv ID...',
    placeholderEn: 'Search arXiv preprints or paste an arXiv ID...',
  },
  {
    id: 'huggingface',
    name: 'Hugging Face',
    shortLabel: 'HF',
    urlTemplate: 'https://huggingface.co/search/full-text?q={q}',
    domain: 'huggingface.co',
    bangs: ['!hf'],
    placeholderZh: '搜索 Hugging Face 模型、数据集与论文...',
    placeholderEn: 'Search Hugging Face models, datasets & papers...',
  },
  {
    id: 'semantic',
    name: 'Semantic Scholar',
    shortLabel: 'S2',
    urlTemplate: 'https://www.semanticscholar.org/search?q={q}',
    domain: 'semanticscholar.org',
    bangs: ['!ss', '!s2'],
    placeholderZh: '在 Semantic Scholar 检索文献与引文图谱...',
    placeholderEn: 'Search Semantic Scholar...',
  },
  {
    id: 'github',
    name: 'GitHub',
    shortLabel: 'GitHub',
    urlTemplate: 'https://github.com/search?q={q}',
    domain: 'github.com',
    bangs: ['!gh'],
    placeholderZh: '搜索 GitHub 仓库、代码或 Issue...',
    placeholderEn: 'Search GitHub repositories & code...',
  },
  {
    id: 'mdn',
    name: 'MDN Docs',
    shortLabel: 'MDN',
    urlTemplate: 'https://developer.mozilla.org/en-US/search?q={q}',
    domain: 'developer.mozilla.org',
    bangs: ['!mdn'],
    placeholderZh: '搜索 MDN Web API 文档...',
    placeholderEn: 'Search MDN Web Docs...',
  },
  {
    id: 'pypi',
    name: 'PyPI',
    shortLabel: 'PyPI',
    urlTemplate: 'https://pypi.org/search/?q={q}',
    domain: 'pypi.org',
    bangs: ['!pypi', '!pip'],
    placeholderZh: '搜索 Python PyPI 依赖包...',
    placeholderEn: 'Search Python packages on PyPI...',
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    shortLabel: 'Perplexity',
    urlTemplate: 'https://www.perplexity.ai/search?q={q}',
    domain: 'perplexity.ai',
    bangs: ['!ai', '!pplx'],
    placeholderZh: '向 Perplexity AI 提问...',
    placeholderEn: 'Ask Perplexity anything...',
  },
  {
    id: 'bing',
    name: 'Bing',
    shortLabel: 'Bing',
    urlTemplate: 'https://www.bing.com/search?q={q}',
    domain: 'bing.com',
    bangs: ['!b'],
    placeholderZh: '在 Bing 上搜索，或输入网址...',
    placeholderEn: 'Search Bing or type a URL...',
  },
  {
    id: 'baidu',
    name: '百度',
    shortLabel: '百度',
    urlTemplate: 'https://www.baidu.com/s?wd={q}',
    domain: 'baidu.com',
    bangs: ['!bd'],
    placeholderZh: '百度一下，或输入网址...',
    placeholderEn: 'Search Baidu or type a URL...',
  },
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    shortLabel: 'DDG',
    urlTemplate: 'https://duckduckgo.com/?q={q}',
    domain: 'duckduckgo.com',
    bangs: ['!ddg'],
    placeholderZh: '在 DuckDuckGo 隐私搜索...',
    placeholderEn: 'Search privately with DuckDuckGo...',
  },
  {
    id: 'bilibili',
    name: 'Bilibili',
    shortLabel: 'B站',
    urlTemplate: 'https://search.bilibili.com/all?keyword={q}',
    domain: 'bilibili.com',
    bangs: ['!bili'],
    placeholderZh: '在 Bilibili 搜索视频与教程...',
    placeholderEn: 'Search Bilibili videos...',
  },
]

export const DEFAULT_SEARCH_SETTINGS: SearchSettings = {
  activeEngineId: 'google',
  customEngineName: 'Custom',
  customEngineUrl: 'https://kagi.com/search?q={q}',
  openInNewTab: false,
}

export function getSearchEngine(
  settings: SearchSettings
): SearchEngineDefinition {
  if (settings.activeEngineId === 'custom' && settings.customEngineUrl.trim()) {
    return {
      id: 'custom',
      name: settings.customEngineName.trim() || 'Custom',
      shortLabel: settings.customEngineName.trim() || '自定义',
      urlTemplate: settings.customEngineUrl.trim(),
      domain: '',
      placeholderZh: `在 ${settings.customEngineName.trim() || '自定义引擎'} 上搜索...`,
      placeholderEn: `Search ${settings.customEngineName.trim() || 'custom engine'}...`,
    }
  }
  return (
    SEARCH_ENGINES.find((e) => e.id === settings.activeEngineId) ??
    SEARCH_ENGINES[0]
  )
}

export interface ParsedBangQuery {
  bang: string
  label: string
  targetUrl: string
  cleanQuery: string
}

/**
 * 解析开发者/科研快捷 Bang 前缀（!ar / !gs / !hf / !gh / !ss / !mdn / !pypi / !npm / !doi）
 */
export function parseBangSearchQuery(rawQuery: string): ParsedBangQuery | null {
  const trimmed = rawQuery.trim()
  const match = trimmed.match(/^!([a-z0-9]+)\s+(.+)$/i)
  if (!match) return null
  const token = `!${match[1].toLowerCase()}`
  const q = match[2].trim()
  if (!q) return null

  if (token === '!doi') {
    const cleanDoi = q.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    return {
      bang: token,
      label: 'DOI 论文直达',
      targetUrl: `https://doi.org/${encodeURIComponent(cleanDoi).replace(/%2F/gi, '/')}`,
      cleanQuery: cleanDoi,
    }
  }
  if (token === '!npm') {
    return {
      bang: token,
      label: 'npm',
      targetUrl: `https://www.npmjs.com/search?q=${encodeURIComponent(q)}`,
      cleanQuery: q,
    }
  }

  const engine = SEARCH_ENGINES.find((e) => e.bangs?.includes(token))
  if (!engine) return null

  return {
    bang: token,
    label: engine.name,
    targetUrl: engine.urlTemplate.replace('{q}', encodeURIComponent(q)),
    cleanQuery: q,
  }
}

export function looksLikeDirectUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed || /\s/.test(trimmed)) return false
  if (/^https?:\/\//i.test(trimmed)) return true
  if (/^localhost(?::\d+)?(?:\/.*)?$/i.test(trimmed)) return true
  return /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/.*)?$/i.test(trimmed)
}

export function buildSearchTargetUrl(
  rawQuery: string,
  settings: SearchSettings
): string {
  const trimmed = rawQuery.trim()
  if (!trimmed) return ''

  // 1. 优先解析 !bang 快捷指令（如 !ar attention / !doi 10.1038/...）
  const bang = parseBangSearchQuery(trimmed)
  if (bang) return bang.targetUrl

  // 2. 自动识别纯 DOI（如 10.1038/s41586-021-03819-2）
  if (/^10\.\d{4,9}\/[^\s]+$/i.test(trimmed)) {
    return `https://doi.org/${trimmed}`
  }

  // 3. 自动识别纯 arXiv ID（如 2401.12345 或 arXiv:2401.12345）
  const arxivOnly = trimmed.match(/^(?:arXiv:)?(\d{4}\.\d{4,5}(?:v\d+)?)$/i)
  if (arxivOnly) {
    return `https://arxiv.org/abs/${arxivOnly[1]}`
  }

  if (looksLikeDirectUrl(trimmed)) {
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  }

  const engine = getSearchEngine(settings)
  const encoded = encodeURIComponent(trimmed)
  if (engine.urlTemplate.includes('{q}')) {
    return engine.urlTemplate.replace('{q}', encoded)
  }
  return `${engine.urlTemplate}${encoded}`
}
