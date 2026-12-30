import { getSyncAccount, STORAGE_KEYS } from '@/lib/chrome-adapter'
import {
  AUTO_SYNC_INTERVAL_MINUTES,
  performSmartCloudSync,
} from '@/lib/cloud-sync'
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
const PERIODIC_SYNC_ALARM_NAME = 'loomdeck-periodic-cloud-sync'

// Track GitHub repo visibility reported by content scripts so background download interception knows private repos
const privateReposByNwo = new Map<string, boolean>()

function extractGitHubNwoFromUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null
  try {
    const parsed = new URL(rawUrl)
    const host = parsed.hostname.toLowerCase()
    if (
      host === 'github.com' ||
      host === 'raw.githubusercontent.com' ||
      host === 'codeload.github.com'
    ) {
      const parts = parsed.pathname.split('/').filter(Boolean)
      if (parts.length >= 2) {
        return `${parts[0]}/${parts[1].replace(/\.git$/i, '')}`.toLowerCase()
      }
    }
  } catch {
    return null
  }
  return null
}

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

    const nwo =
      extractGitHubNwoFromUrl(targetUrl) ??
      extractGitHubNwoFromUrl(downloadItem.referrer)
    const knownPrivate = nwo ? privateReposByNwo.get(nwo) === true : false

    const shouldUseToken =
      Boolean(settings.githubToken) &&
      settings.privateRepoEnabled &&
      (!settings.autoDetectPrivateRepo || knownPrivate)

    await triggerProxiedDownload(targetUrl, settings, shouldUseToken)
  })
}

// ─── Runtime Messages from Content Script / UI ───────────────────────────────

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (
      message?.action === 'report-repo-visibility' &&
      typeof message.nwo === 'string'
    ) {
      privateReposByNwo.set(
        message.nwo.toLowerCase(),
        Boolean(message.isPrivate)
      )
      if (privateReposByNwo.size > 200) {
        const oldest = privateReposByNwo.keys().next().value
        if (oldest) privateReposByNwo.delete(oldest)
      }
      sendResponse({ ok: true })
      return false
    }

    if (
      message?.action === 'download-via-proxy' &&
      typeof message.url === 'string'
    ) {
      ;(async () => {
        const settings = await loadAcceleratorSettings()
        const nwo = extractGitHubNwoFromUrl(message.url)
        const isPrivate =
          Boolean(message.isPrivate) ||
          (nwo ? privateReposByNwo.get(nwo) === true : false)
        const useToken =
          Boolean(settings.githubToken) &&
          settings.privateRepoEnabled &&
          (isPrivate || !settings.autoDetectPrivateRepo)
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

    if (
      message?.action === 'download-named-file' &&
      typeof message.url === 'string'
    ) {
      ;(async () => {
        try {
          await chrome.downloads.download({
            url: message.url,
            filename:
              typeof message.filename === 'string' && message.filename
                ? message.filename
                : undefined,
            conflictAction: 'uniquify',
          })
          sendResponse({ ok: true })
        } catch {
          sendResponse({ ok: false })
        }
      })()
      return true
    }

    if (message?.action === 'save-reading-item' && message.item?.url) {
      ;(async () => {
        try {
          const stored = await chrome.storage.local.get(
            STORAGE_KEYS.readingQueue
          )
          const list = Array.isArray(stored[STORAGE_KEYS.readingQueue])
            ? (stored[STORAGE_KEYS.readingQueue] as Array<{ url: string }>)
            : []
          if (!list.some((entry) => entry.url === message.item.url)) {
            const next = [
              {
                id: `read_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                title: String(message.item.title || message.item.url).slice(
                  0,
                  180
                ),
                url: String(message.item.url),
                kind:
                  message.item.kind === 'paper' || message.item.kind === 'repo'
                    ? message.item.kind
                    : 'article',
                meta:
                  typeof message.item.meta === 'string'
                    ? message.item.meta
                    : undefined,
                note: '',
                done: false,
                createdAt: Date.now(),
              },
              ...list,
            ]
            await chrome.storage.local.set({
              [STORAGE_KEYS.readingQueue]: next,
            })
          }
          sendResponse({ ok: true })
        } catch {
          sendResponse({ ok: false })
        }
      })()
      return true
    }

    return false
  })
}

// ─── Periodic Cloud Sync Alarm (Every 3 Hours) ───────────────────────────────

function ensurePeriodicSyncAlarm() {
  if (typeof chrome === 'undefined' || !chrome.alarms?.create) return
  try {
    chrome.alarms.create(PERIODIC_SYNC_ALARM_NAME, {
      periodInMinutes: AUTO_SYNC_INTERVAL_MINUTES,
    })
  } catch {
    // ignore
  }
}

async function runBackgroundPeriodicSync() {
  try {
    const account = await getSyncAccount()
    if (account.status !== 'connected' || !account.token || !account.autoSync) {
      return
    }
    await performSmartCloudSync(account, { trigger: 'periodic' })
  } catch {
    // silent background sync error
  }
}

// ─── Storage & Lifecycle Hooks ───────────────────────────────────────────────

if (typeof chrome !== 'undefined') {
  chrome.alarms?.onAlarm?.addListener((alarm) => {
    if (alarm.name === PERIODIC_SYNC_ALARM_NAME) {
      void runBackgroundPeriodicSync()
    }
  })
  chrome.runtime?.onInstalled?.addListener(() => {
    void syncBrowsingRedirectRules()
    ensurePeriodicSyncAlarm()
  })
  chrome.runtime?.onStartup?.addListener(() => {
    void syncBrowsingRedirectRules()
    ensurePeriodicSyncAlarm()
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
  // Sync rules & periodic sync alarm immediately on service worker wake
  void syncBrowsingRedirectRules()
  ensurePeriodicSyncAlarm()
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
  chrome.tabs.onUpdated?.addListener((tabId, changeInfo, tab) => {
    const urlStr = changeInfo.url || tab?.url || ''
    if (urlStr.includes('/auth/extension-done') && urlStr.includes('code=')) {
      void handleExtensionOAuthCallbackTab(tabId, urlStr)
    }
    if (
      changeInfo.status === 'complete' ||
      changeInfo.title ||
      changeInfo.url
    ) {
      void notifyDashboardTabs('tabs.onUpdated')
    }
  })
}

const processedOAuthCodes = new Set<string>()

async function handleExtensionOAuthCallbackTab(tabId: number, rawUrl: string) {
  try {
    const parsed = new URL(rawUrl)
    const code = parsed.searchParams.get('code')?.trim()
    if (!code || processedOAuthCodes.has(code)) return
    processedOAuthCodes.add(code)

    const stored = await chrome.storage.local.get(STORAGE_KEYS.syncAccount)
    const current = (stored[STORAGE_KEYS.syncAccount] ?? {}) as Record<
      string,
      unknown
    >
    const expectedOrigin = new URL(
      typeof current.serverUrl === 'string' && current.serverUrl
        ? current.serverUrl
        : 'https://loomdeck.xu756.top'
    ).origin

    if (parsed.origin !== expectedOrigin) return

    const provider = parsed.searchParams.get('provider') || 'github'
    const version = chrome.runtime?.getManifest?.()?.version || '2.2.0'
    const res = await fetch(`${expectedOrigin}/api/ext/auth/exchange`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-LoomDeck-Device': 'Chrome 扩展',
        'X-LoomDeck-Version': version,
      },
      body: JSON.stringify({
        code,
        deviceName: 'Chrome 扩展',
        extensionVersion: version,
      }),
    })

    if (!res.ok) return
    const json = (await res.json().catch(() => null)) as {
      token?: string
      user?: unknown
      provider?: string
    } | null
    if (!json?.token || !json?.user) return

    await chrome.storage.local.set({
      [STORAGE_KEYS.syncAccount]: {
        serverUrl: expectedOrigin,
        autoSync: true,
        revision: 0,
        ...current,
        provider:
          json.provider === 'google' || provider === 'google'
            ? 'google'
            : 'github',
        status: 'connected',
        token: json.token,
        user: json.user,
        lastError: undefined,
      },
    })

    // 自动关闭 OAuth 回调页，让用户无感回到 LoomDeck
    await chrome.tabs.remove(tabId).catch(() => {})
  } catch (err) {
    console.warn('[loomdeck bg] OAuth callback exchange failed:', err)
  }
}
