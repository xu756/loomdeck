import { STORAGE_KEYS } from '@/lib/chrome-adapter';
import {
  buildProxyUrl,
  DEFAULT_ACCELERATOR_SETTINGS,
  shouldInterceptDownloadUrl,
} from '@/lib/gh-proxy';
import type { AcceleratorSettings, ThemeSettings } from '@/types';

const recentlyProxiedUrls = new Map<string, number>();
const DEDUPE_TTL_MS = 15_000;

function cleanupProxiedCache() {
  const now = Date.now();
  for (const [url, ts] of recentlyProxiedUrls.entries()) {
    if (now - ts > DEDUPE_TTL_MS) {
      recentlyProxiedUrls.delete(url);
    }
  }
}

async function loadAcceleratorSettings(): Promise<AcceleratorSettings> {
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEYS.accelerator);
    return {
      ...DEFAULT_ACCELERATOR_SETTINGS,
      ...(stored[STORAGE_KEYS.accelerator] as Partial<AcceleratorSettings> | undefined),
    };
  } catch {
    return DEFAULT_ACCELERATOR_SETTINGS;
  }
}

async function triggerProxiedDownload(
  originalUrl: string,
  settings: AcceleratorSettings,
  useToken: boolean,
): Promise<boolean> {
  const proxiedUrl = buildProxyUrl({
    domain: settings.activeDomain,
    targetUrl: originalUrl,
    token: settings.githubToken,
    useToken: useToken && Boolean(settings.githubToken),
    tokenMode: settings.tokenMode === 'target_auth' ? 'target_auth' : 'path_prefix',
  });

  if (!proxiedUrl) return false;
  cleanupProxiedCache();
  recentlyProxiedUrls.set(proxiedUrl, Date.now());
  recentlyProxiedUrls.set(originalUrl, Date.now());

  try {
    await chrome.downloads.download({
      url: proxiedUrl,
      conflictAction: 'uniquify',
    });
    return true;
  } catch (err) {
    console.warn('[tab-harbor bg] Proxied download failed:', err);
    return false;
  }
}

// ─── Download Auto-Interception ──────────────────────────────────────────────

if (typeof chrome !== 'undefined' && chrome.downloads?.onCreated) {
  chrome.downloads.onCreated.addListener(async (downloadItem) => {
    const targetUrl = downloadItem.finalUrl || downloadItem.url;
    if (!targetUrl) return;

    cleanupProxiedCache();
    if (recentlyProxiedUrls.has(targetUrl)) return;

    const settings = await loadAcceleratorSettings();
    if (!settings.enabled || !settings.autoInterceptDownloads) return;

    if (!shouldInterceptDownloadUrl(targetUrl, settings.customDomains)) return;

    // Avoid hijacking downloads already triggered by this extension
    if (downloadItem.byExtensionId === chrome.runtime.id) return;

    try {
      await chrome.downloads.cancel(downloadItem.id);
      await chrome.downloads.erase({ id: downloadItem.id });
    } catch {
      // ignore if already cancelled
    }

    const shouldUseToken =
      Boolean(settings.githubToken) &&
      settings.privateRepoEnabled &&
      !settings.autoDetectPrivateRepo;

    await triggerProxiedDownload(targetUrl, settings, shouldUseToken);
  });
}

// ─── Runtime Messages from Content Script / UI ───────────────────────────────

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.action === 'download-via-proxy' && typeof message.url === 'string') {
      (async () => {
        const settings = await loadAcceleratorSettings();
        const useToken =
          Boolean(settings.githubToken) &&
          settings.privateRepoEnabled &&
          (Boolean(message.isPrivate) || !settings.autoDetectPrivateRepo);
        const ok = await triggerProxiedDownload(message.url, settings, useToken);
        sendResponse({ ok });
      })();
      return true;
    }
    return false;
  });
}

// ─── Duplicate Blank New Tab Cleanup & Tab Sync ──────────────────────────────

function getNewTabUrls(): Set<string> {
  return new Set([
    chrome.runtime.getURL('index.html'),
    'chrome://newtab/',
  ]);
}

function isBlankNewTab(tab: chrome.tabs.Tab, newTabUrls: Set<string>): boolean {
  const url = tab.url || '';
  const pendingUrl = tab.pendingUrl || '';
  if (pendingUrl && !newTabUrls.has(pendingUrl)) return false;
  return newTabUrls.has(url) || newTabUrls.has(pendingUrl) || (tab.status === 'loading' && !url);
}

async function closeDuplicateNewTabs() {
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEYS.theme);
    const theme = stored[STORAGE_KEYS.theme] as Partial<ThemeSettings> | undefined;
    if (theme?.closeDuplicateNewTabs !== true) return;

    const newTabUrls = getNewTabUrls();
    const allTabs = await chrome.tabs.query({});
    const blankTabs = allTabs.filter((tab) => isBlankNewTab(tab, newTabUrls));
    if (blankTabs.length <= 1) return;

    const keepTab =
      blankTabs.find((tab) => tab.active) ??
      blankTabs.reduce((a, b) => ((a.id ?? 0) > (b.id ?? 0) ? a : b));

    const toClose = blankTabs
      .filter((tab) => tab.id !== keepTab.id && typeof tab.id === 'number')
      .map((tab) => tab.id as number);

    if (toClose.length > 0) {
      await chrome.tabs.remove(toClose);
    }
  } catch (err) {
    console.warn('[tab-harbor bg] closeDuplicateNewTabs error:', err);
  }
}

async function notifyDashboardTabs(source: string) {
  try {
    const dashboardUrl = chrome.runtime.getURL('index.html');
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (typeof tab.id !== 'number') continue;
      if (
        tab.url?.startsWith(dashboardUrl) ||
        (tab.url === 'chrome://newtab/' && (tab.title === 'LoomDeck' || tab.title === 'Tab Harbor'))
      ) {
        chrome.tabs.sendMessage(tab.id, { action: 'tabs-changed', source }).catch(() => {});
      }
    }
  } catch {
    // ignore
  }
}

if (typeof chrome !== 'undefined' && chrome.tabs) {
  chrome.tabs.onCreated?.addListener(() => {
    notifyDashboardTabs('tabs.onCreated');
    closeDuplicateNewTabs();
  });
  chrome.tabs.onRemoved?.addListener(() => {
    notifyDashboardTabs('tabs.onRemoved');
  });
  chrome.tabs.onUpdated?.addListener((_tabId, changeInfo) => {
    if (changeInfo.status === 'complete' || changeInfo.title || changeInfo.url) {
      notifyDashboardTabs('tabs.onUpdated');
    }
  });
}
