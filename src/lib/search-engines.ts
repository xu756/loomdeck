import type { SearchEngineId, SearchSettings } from '@/types';

export interface SearchEngineDefinition {
  id: SearchEngineId;
  name: string;
  shortLabel: string;
  urlTemplate: string;
  domain: string;
  placeholderZh: string;
  placeholderEn: string;
}

export const SEARCH_ENGINES: SearchEngineDefinition[] = [
  {
    id: 'google',
    name: 'Google',
    shortLabel: 'Google',
    urlTemplate: 'https://www.google.com/search?q={q}',
    domain: 'google.com',
    placeholderZh: '在 Google 上搜索，或输入网址...',
    placeholderEn: 'Search Google or type a URL...',
  },
  {
    id: 'bing',
    name: 'Bing',
    shortLabel: 'Bing',
    urlTemplate: 'https://www.bing.com/search?q={q}',
    domain: 'bing.com',
    placeholderZh: '在 Bing 上搜索，或输入网址...',
    placeholderEn: 'Search Bing or type a URL...',
  },
  {
    id: 'baidu',
    name: '百度',
    shortLabel: '百度',
    urlTemplate: 'https://www.baidu.com/s?wd={q}',
    domain: 'baidu.com',
    placeholderZh: '百度一下，或输入网址...',
    placeholderEn: 'Search Baidu or type a URL...',
  },
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    shortLabel: 'DDG',
    urlTemplate: 'https://duckduckgo.com/?q={q}',
    domain: 'duckduckgo.com',
    placeholderZh: '在 DuckDuckGo 隐私搜索...',
    placeholderEn: 'Search privately with DuckDuckGo...',
  },
  {
    id: 'github',
    name: 'GitHub',
    shortLabel: 'GitHub',
    urlTemplate: 'https://github.com/search?q={q}',
    domain: 'github.com',
    placeholderZh: '搜索 GitHub 仓库、代码或 Issue...',
    placeholderEn: 'Search GitHub repositories & code...',
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    shortLabel: 'Perplexity',
    urlTemplate: 'https://www.perplexity.ai/search?q={q}',
    domain: 'perplexity.ai',
    placeholderZh: '向 Perplexity AI 提问...',
    placeholderEn: 'Ask Perplexity anything...',
  },
  {
    id: 'bilibili',
    name: 'Bilibili',
    shortLabel: 'B站',
    urlTemplate: 'https://search.bilibili.com/all?keyword={q}',
    domain: 'bilibili.com',
    placeholderZh: '在 Bilibili 搜索视频与教程...',
    placeholderEn: 'Search Bilibili videos...',
  },
];

export const DEFAULT_SEARCH_SETTINGS: SearchSettings = {
  activeEngineId: 'google',
  customEngineName: 'Custom',
  customEngineUrl: 'https://kagi.com/search?q={q}',
  openInNewTab: false,
};

export function getSearchEngine(settings: SearchSettings): SearchEngineDefinition {
  if (settings.activeEngineId === 'custom' && settings.customEngineUrl.trim()) {
    return {
      id: 'custom',
      name: settings.customEngineName.trim() || 'Custom',
      shortLabel: settings.customEngineName.trim() || '自定义',
      urlTemplate: settings.customEngineUrl.trim(),
      domain: '',
      placeholderZh: `在 ${settings.customEngineName.trim() || '自定义引擎'} 上搜索...`,
      placeholderEn: `Search ${settings.customEngineName.trim() || 'custom engine'}...`,
    };
  }
  return (
    SEARCH_ENGINES.find((e) => e.id === settings.activeEngineId) ?? SEARCH_ENGINES[0]
  );
}

/**
 * Checks if input looks like a direct domain/URL (e.g. "https://...", "github.com/xu756", "localhost:3000")
 */
export function looksLikeDirectUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^localhost(?::\d+)?(?:\/.*)?$/i.test(trimmed)) return true;
  return /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/.*)?$/i.test(trimmed);
}

export function buildSearchTargetUrl(rawQuery: string, settings: SearchSettings): string {
  const trimmed = rawQuery.trim();
  if (!trimmed) return '';
  if (looksLikeDirectUrl(trimmed)) {
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  }
  const engine = getSearchEngine(settings);
  const encoded = encodeURIComponent(trimmed);
  if (engine.urlTemplate.includes('{q}')) {
    return engine.urlTemplate.replace('{q}', encoded);
  }
  return `${engine.urlTemplate}${encoded}`;
}
