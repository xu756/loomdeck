import { STORAGE_KEYS } from '@/lib/chrome-adapter'
import {
  buildBrowsingRedirectRules,
  buildProxyUrl,
  DEFAULT_ACCELERATOR_SETTINGS,
  shouldAcceleratePageImageUrl,
  shouldInterceptDownloadUrl,
} from '@/lib/gh-proxy'
import type { AcceleratorSettings, ThemeSettings } from '@/types'

const recentlyProxiedUrls = new Map<string, number>()
const DEDUPE_TTL_MS = 15_000

const MANAGED_DNR_RULE_IDS = [1001, 1002, 1003, 1004]

// Lightweight LRU cache for accelerated GitHub avatars & README images
const IMAGE_CACHE_MAX = 120
const IMAGE_MAX_BYTES = 4 * 1024 * 1024
const imageDataUrlCache = new Map<string, string>()
const inFlightImageFetches = new Map<string, Promise<string | null>>()

function cleanupProxiedCache() {
  const now = Date.now()
  for (const [url, ts] of recentlyProxiedUrls.entries()) {
    if (now - ts > DEDUPE_TTL_MS) {
      recentlyProxiedUrls.delete(url)
    }
  }
}

async function loadAcceleratorSettings(): Promise<AcceleratorSettings> {
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEYS.accelerator)
    return {
      ...DEFAULT_ACCELERATOR_SETTINGS,
      ...(stored[STORAGE_KEYS.accelerator] as
        Partial<AcceleratorSettings> | undefined),
    }
  } catch {
    return DEFAULT_ACCELERATOR_SETTINGS
  }
}

// ─── Dynamic declarativeNetRequest Rules for Raw / Gist / Patch Browsing ─────

async function syncBrowsingRedirectRules(
  explicitSettings?: AcceleratorSettings
) {
  if (
    typeof chrome === 'undefined' ||
    !chrome.declarativeNetRequest?.updateDynamicRules
  ) {
    return
  }

  try {
    const settings = explicitSettings ?? (await loadAcceleratorSettings())
    const specs = buildBrowsingRedirectRules(settings)

    const addRules: chrome.declarativeNetRequest.Rule[] = specs.map((spec) => ({
      id: spec.id,
      priority: spec.priority,
      action: {
        type: 'redirect' as chrome.declarativeNetRequest.RuleActionType,
        redirect: {
          regexSubstitution: spec.regexSubstitution,
        },
      },
      condition: {
        regexFilter: spec.regexFilter,
        resourceTypes:
          spec.resourceTypes as chrome.declarativeNetRequest.ResourceType[],
      },
    }))

    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: MANAGED_DNR_RULE_IDS,
      addRules,
    })
  } catch (err) {
    console.warn(
      '[loomdeck bg] Failed to sync declarativeNetRequest rules:',
      err
    )
  }
}

// ─── CSP-Safe Proxied Image Fetcher (Avatars & README Images) ────────────────

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

function cacheImageDataUrl(key: string, dataUrl: string) {
  if (imageDataUrlCache.has(key)) {
    imageDataUrlCache.delete(key)
  }
  imageDataUrlCache.set(key, dataUrl)
  if (imageDataUrlCache.size > IMAGE_CACHE_MAX) {
    const oldestKey = imageDataUrlCache.keys().next().value
    if (oldestKey) imageDataUrlCache.delete(oldestKey)
  }
}

async function fetchProxiedImageAsDataUrl(
  originalUrl: string,
  isPrivate: boolean
): Promise<string | null> {
  const settings = await loadAcceleratorSettings()
  if (!settings.enabled || !settings.acceleratePageImages) return null
  if (!shouldAcceleratePageImageUrl(originalUrl, settings.customDomains))
    return null

  const useToken =
    Boolean(settings.githubToken) &&
    settings.privateRepoEnabled &&
    (isPrivate || !settings.autoDetectPrivateRepo)

  const proxiedUrl = buildProxyUrl({
    domain: settings.activeDomain,
    targetUrl: originalUrl,
    token: settings.githubToken,
    useToken,
    tokenMode: 'path_prefix',
  })
  if (!proxiedUrl) return null

  const cacheKey = `${settings.activeDomain}|${useToken ? 'p' : 'pub'}|${originalUrl}`
  const cached = imageDataUrlCache.get(cacheKey)
  if (cached) {
    // Refresh LRU order
    cacheImageDataUrl(cacheKey, cached)
    return cached
  }

  const existingFlight = inFlightImageFetches.get(cacheKey)
  if (existingFlight) return existingFlight

  const task = (async (): Promise<string | null> => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8_000)
    try {
      const response = await fetch(proxiedUrl, {
        signal: controller.signal,
        credentials: 'omit',
      })
      if (!response.ok) return null

      const contentType = (response.headers.get('content-type') || '')
        .split(';')[0]
        .trim()
      if (!contentType.startsWith('image/')) return null

      const contentLength = Number(
        response.headers.get('content-length') || '0'
      )
      if (contentLength > IMAGE_MAX_BYTES) return null

      const buffer = await response.arrayBuffer()
      if (buffer.byteLength === 0 || buffer.byteLength > IMAGE_MAX_BYTES)
        return null

      const dataUrl = `data:${contentType};base64,${arrayBufferToBase64(buffer)}`
      cacheImageDataUrl(cacheKey, dataUrl)
      return dataUrl
    } catch {
      return null
    } finally {
      clearTimeout(timer)
      inFlightImageFetches.delete(cacheKey)
    }
  })()

  inFlightImageFetches.set(cacheKey, task)
  return task
}

// ─── Proxied Download Helper ─────────────────────────────────────────────────

async function triggerProxiedDownload(
  originalUrl: string,
  settings: AcceleratorSettings,
  useToken: boolean
): Promise<boolean> {
  const proxiedUrl = buildProxyUrl({
    domain: settings.activeDomain,
    targetUrl: originalUrl,
    token: settings.githubToken,
    useToken: useToken && Boolean(settings.githubToken),
    tokenMode:
      settings.tokenMode === 'target_auth' ? 'target_auth' : 'path_prefix',
  })

  if (!proxiedUrl) return false
  cleanupProxiedCache()
  recentlyProxiedUrls.set(proxiedUrl, Date.now())
  recentlyProxiedUrls.set(originalUrl, Date.now())

  try {
    await chrome.downloads.download({
      url: proxiedUrl,
      conflictAction: 'uniquify',
    })
    return true
  } catch (err) {
    console.warn('[loomdeck bg] Proxied download failed:', err)
    return false
  }
}

// ─── Download Auto-Interception ──────────────────────────────────────────────

if (typeof chrome !== 'undefined' && chrome.downloads?.onCreated) {
  chrome.downloads.onCreated.addListener(async (downloadItem) => {
    const targetUrl = downloadItem.finalUrl || downloadItem.url
    if (!targetUrl) return

    cleanupProxiedCache()
    if (recentlyProxiedUrls.has(targetUrl)) return

    const settings = await loadAcceleratorSettings()
    if (!settings.enabled || !settings.autoInterceptDownloads) return

    if (!shouldInterceptDownloadUrl(targetUrl, settings.customDomains)) return

    if (downloadItem.byExtensionId === chrome.runtime.id) return

    try {
      await chrome.downloads.cancel(downloadItem.id)
      await chrome.downloads.erase({ id: downloadItem.id })
    } catch {
      // ignore if already cancelled
    }

    const shouldUseToken =
      Boolean(settings.githubToken) &&
      settings.privateRepoEnabled &&
      !settings.autoDetectPrivateRepo

    await triggerProxiedDownload(targetUrl, settings, shouldUseToken)
  })
}

// ─── Runtime Messages from Content Script / UI ───────────────────────────────

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (
      message?.action === 'download-via-proxy' &&
      typeof message.url === 'string'
    ) {
      ;(async () => {
        const settings = await loadAcceleratorSettings()
        const useToken =
          Boolean(settings.githubToken) &&
          settings.privateRepoEnabled &&
          (Boolean(message.isPrivate) || !settings.autoDetectPrivateRepo)
        const ok = await triggerProxiedDownload(message.url, settings, useToken)
        sendResponse({ ok })
      })()
      return true
    }

    if (
      message?.action === 'proxy-fetch-image' &&
      typeof message.url === 'string'
    ) {
      ;(async () => {
        const dataUrl = await fetchProxiedImageAsDataUrl(
          message.url,
          Boolean(message.isPrivate)
        )
        sendResponse({ ok: Boolean(dataUrl), dataUrl })
      })()
      return true
    }

    return false
  })
}

// ─── Storage & Lifecycle Hooks ───────────────────────────────────────────────

if (typeof chrome !== 'undefined') {
  chrome.runtime?.onInstalled?.addListener(() => {
    void syncBrowsingRedirectRules()
  })
  chrome.runtime?.onStartup?.addListener(() => {
    void syncBrowsingRedirectRules()
  })
  chrome.storage?.onChanged?.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEYS.accelerator]) {
      imageDataUrlCache.clear()
      const next = {
        ...DEFAULT_ACCELERATOR_SETTINGS,
        ...(changes[STORAGE_KEYS.accelerator]
          .newValue as Partial<AcceleratorSettings>),
      }
      void syncBrowsingRedirectRules(next)
    }
  })
  // Sync rules immediately on service worker wake
  void syncBrowsingRedirectRules()
}

// ─── Duplicate Blank New Tab Cleanup & Tab Sync ──────────────────────────────

function getNewTabUrls(): Set<string> {
  return new Set([chrome.runtime.getURL('index.html'), 'chrome://newtab/'])
}

function isBlankNewTab(tab: chrome.tabs.Tab, newTabUrls: Set<string>): boolean {
  const url = tab.url || ''
  const pendingUrl = tab.pendingUrl || ''
  if (pendingUrl && !newTabUrls.has(pendingUrl)) return false
  return (
    newTabUrls.has(url) ||
    newTabUrls.has(pendingUrl) ||
    (tab.status === 'loading' && !url)
  )
}

async function closeDuplicateNewTabs() {
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEYS.theme)
    const theme = stored[STORAGE_KEYS.theme] as
      Partial<ThemeSettings> | undefined
    if (theme?.closeDuplicateNewTabs !== true) return

    const newTabUrls = getNewTabUrls()
    const allTabs = await chrome.tabs.query({})
    const blankTabs = allTabs.filter((tab) => isBlankNewTab(tab, newTabUrls))
    if (blankTabs.length <= 1) return

    const keepTab =
      blankTabs.find((tab) => tab.active) ??
      blankTabs.reduce((a, b) => ((a.id ?? 0) > (b.id ?? 0) ? a : b))

    const toClose = blankTabs
      .filter((tab) => tab.id !== keepTab.id && typeof tab.id === 'number')
      .map((tab) => tab.id as number)

    if (toClose.length > 0) {
      await chrome.tabs.remove(toClose)
    }
  } catch (err) {
    console.warn('[loomdeck bg] closeDuplicateNewTabs error:', err)
  }
}

async function notifyDashboardTabs(source: string) {
  try {
    const dashboardUrl = chrome.runtime.getURL('index.html')
    const tabs = await chrome.tabs.query({})
    for (const tab of tabs) {
      if (typeof tab.id !== 'number') continue
      if (
        tab.url?.startsWith(dashboardUrl) ||
        (tab.url === 'chrome://newtab/' &&
          (tab.title === 'LoomDeck' || tab.title === 'Tab Harbor'))
      ) {
        chrome.tabs
          .sendMessage(tab.id, { action: 'tabs-changed', source })
          .catch(() => {})
      }
    }
  } catch {
    // ignore
  }
}

if (typeof chrome !== 'undefined' && chrome.tabs) {
  chrome.tabs.onCreated?.addListener(() => {
    void notifyDashboardTabs('tabs.onCreated')
    void closeDuplicateNewTabs()
  })
  chrome.tabs.onRemoved?.addListener(() => {
    void notifyDashboardTabs('tabs.onRemoved')
  })
  chrome.tabs.onUpdated?.addListener((_tabId, changeInfo) => {
    if (
      changeInfo.status === 'complete' ||
      changeInfo.title ||
      changeInfo.url
    ) {
      void notifyDashboardTabs('tabs.onUpdated')
    }
  })
}
