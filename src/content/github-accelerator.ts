import { STORAGE_KEYS } from '@/lib/chrome-adapter';
import {
  buildGitHubCommand,
  buildProxyUrl,
  DEFAULT_ACCELERATOR_SETTINGS,
  getAllProxyNodes,
  parseGitHubResource,
  shouldInterceptDownloadUrl,
} from '@/lib/gh-proxy';
import type { AcceleratorSettings } from '@/types';

const STYLE_ID = 'tab-harbor-gh-proxy-styles';
const INJECTED_CLASS = 'th-gh-injected';

let currentSettings: AcceleratorSettings = { ...DEFAULT_ACCELERATOR_SETTINGS };
let observerTimer: number | null = null;

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .th-gh-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-left: 6px;
      padding: 2px 8px;
      border-radius: 6px;
      border: 1px solid rgba(142, 82, 45, 0.35);
      background: rgba(142, 82, 45, 0.08);
      color: #8e522d !important;
      font-size: 12px;
      font-weight: 500;
      line-height: 18px;
      text-decoration: none !important;
      cursor: pointer;
      vertical-align: middle;
      white-space: nowrap;
      transition: background-color 0.15s ease, border-color 0.15s ease;
    }
    .th-gh-btn:hover {
      background: rgba(142, 82, 45, 0.16);
      border-color: rgba(142, 82, 45, 0.55);
    }
    .th-gh-btn-subtle {
      border-color: rgba(127, 127, 127, 0.28);
      background: transparent;
      color: inherit !important;
      opacity: 0.85;
    }
    .th-gh-btn-subtle:hover {
      opacity: 1;
      background: rgba(127, 127, 127, 0.12);
    }
    .th-gh-clone-box {
      margin-top: 10px;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid rgba(142, 82, 45, 0.32);
      background: rgba(142, 82, 45, 0.06);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    .th-gh-clone-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
      font-size: 12px;
      font-weight: 600;
    }
    .th-gh-clone-row {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .th-gh-clone-input {
      flex: 1;
      min-width: 0;
      height: 30px;
      padding: 0 8px;
      border-radius: 6px;
      border: 1px solid rgba(127, 127, 127, 0.35);
      background: rgba(255, 255, 255, 0.75);
      color: #1f2328;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px;
    }
    .th-gh-clone-select {
      height: 24px;
      padding: 0 6px;
      border-radius: 5px;
      border: 1px solid rgba(127, 127, 127, 0.3);
      background: transparent;
      color: inherit;
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .th-gh-clone-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-top: 8px;
      font-size: 11px;
    }
    .th-gh-clone-toggle {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      cursor: pointer;
      user-select: none;
    }
    [data-color-mode="dark"] .th-gh-btn,
    [data-dark-theme="dark"] .th-gh-btn {
      border-color: rgba(207, 150, 95, 0.4);
      background: rgba(207, 150, 95, 0.14);
      color: #e6b888 !important;
    }
    [data-color-mode="dark"] .th-gh-clone-box,
    [data-dark-theme="dark"] .th-gh-clone-box {
      border-color: rgba(207, 150, 95, 0.35);
      background: rgba(207, 150, 95, 0.08);
    }
    [data-color-mode="dark"] .th-gh-clone-input,
    [data-dark-theme="dark"] .th-gh-clone-input {
      background: rgba(13, 17, 23, 0.85);
      color: #e6edf3;
      border-color: rgba(240, 246, 252, 0.2);
    }
  `;
  document.head.appendChild(style);
}

function detectIsPrivateRepo(): boolean {
  const header = document.querySelector('#repository-container-header, main header');
  if (!header) return false;
  const labels = header.querySelectorAll('.Label, [data-testid="repository-visibility-label"], span');
  for (const el of labels) {
    const text = el.textContent?.trim();
    if (text === 'Private' || text === 'Internal' || text === 'Private template') {
      return true;
    }
  }
  return false;
}

function shouldUseTokenOnCurrentPage(settings: AcceleratorSettings): boolean {
  if (!settings.githubToken || !settings.privateRepoEnabled) return false;
  if (!settings.autoDetectPrivateRepo) return true;
  return detectIsPrivateRepo();
}

function extractCurrentRepoInfo(): { owner: string; repo: string } | null {
  if (location.hostname !== 'github.com') return null;
  const parts = location.pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const reserved = new Set([
    'settings',
    'notifications',
    'explore',
    'marketplace',
    'pulls',
    'issues',
    'orgs',
    'topics',
    'trending',
    'login',
    'signup',
    'search',
    'new',
  ]);
  if (reserved.has(parts[0].toLowerCase())) return null;
  return { owner: parts[0], repo: parts[1] };
}

function clearInjectedNodes() {
  document.querySelectorAll(`.${INJECTED_CLASS}`).forEach((el) => el.remove());
  document.querySelectorAll('[data-th-enhanced]').forEach((el) => {
    el.removeAttribute('data-th-enhanced');
  });
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function buildDownloadHref(rawUrl: string): string {
  const useToken = shouldUseTokenOnCurrentPage(currentSettings);
  return buildProxyUrl({
    domain: currentSettings.activeDomain,
    targetUrl: rawUrl,
    token: currentSettings.githubToken,
    useToken,
    tokenMode: currentSettings.tokenMode === 'target_auth' ? 'target_auth' : 'path_prefix',
  });
}

function createBoostActionGroup(originalUrl: string, label = '⚡ 加速'): HTMLElement {
  const wrap = document.createElement('span');
  wrap.className = INJECTED_CLASS;
  wrap.style.display = 'inline-flex';
  wrap.style.alignItems = 'center';

  const proxied = buildDownloadHref(originalUrl);
  const isPrivate = detectIsPrivateRepo();

  const link = document.createElement('a');
  link.href = proxied;
  link.className = 'th-gh-btn';
  link.textContent = label;
  link.title = `通过 ${currentSettings.activeDomain} 加速下载`;
  link.rel = 'noopener noreferrer';
  link.addEventListener('click', (e) => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      e.preventDefault();
      e.stopPropagation();
      chrome.runtime.sendMessage({
        action: 'download-via-proxy',
        url: originalUrl,
        isPrivate,
      });
    }
  });

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'th-gh-btn th-gh-btn-subtle';
  copyBtn.textContent = '复制';
  copyBtn.title = '复制加速链接';
  copyBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const ok = await copyText(proxied);
    if (ok) {
      copyBtn.textContent = '已复制';
      setTimeout(() => {
        copyBtn.textContent = '复制';
      }, 1400);
    }
  });

  wrap.appendChild(link);
  wrap.appendChild(copyBtn);
  return wrap;
}

function injectDownloadLinks() {
  const selectors = [
    'a[href*="/releases/download/"]',
    'a[href*="/releases/latest/download/"]',
    'a[href*="/archive/refs/"]',
    'a[href*="/archive/"][href$=".zip"]',
    'a[href*="/archive/"][href$=".tar.gz"]',
    'a[href*="/actions/runs/"][href*="/artifacts/"]',
    'a[href*="/suites/"][href*="/artifacts/"]',
  ].join(', ');

  const anchors = document.querySelectorAll<HTMLAnchorElement>(selectors);
  for (const anchor of anchors) {
    if (anchor.dataset.thEnhanced === '1') continue;
    if (anchor.closest(`.${INJECTED_CLASS}`)) continue;

    const href = anchor.href;
    if (!shouldInterceptDownloadUrl(href, currentSettings.customDomains)) continue;

    anchor.dataset.thEnhanced = '1';
    const group = createBoostActionGroup(href, '⚡ 加速下载');
    anchor.insertAdjacentElement('afterend', group);
  }
}

function injectRawButtons() {
  const rawSelectors = [
    'a[data-testid="raw-button"]',
    'a#raw-url',
    'a[href*="gist.githubusercontent.com"][href*="/raw/"]',
  ].join(', ');

  const rawLinks = document.querySelectorAll<HTMLAnchorElement>(rawSelectors);
  for (const link of rawLinks) {
    if (link.dataset.thEnhanced === '1') continue;
    if (link.closest(`.${INJECTED_CLASS}`)) continue;
    const href = link.href;
    if (!href) continue;

    link.dataset.thEnhanced = '1';
    const group = createBoostActionGroup(href, '⚡ 加速 Raw');
    link.insertAdjacentElement('afterend', group);
  }
}

function injectGitClonePanels() {
  if (!currentSettings.gitCloneEnabled) return;
  const repoInfo = extractCurrentRepoInfo();
  if (!repoInfo) return;

  const cloneUrl = `https://github.com/${repoInfo.owner}/${repoInfo.repo}.git`;

  // Find HTTPS clone URL inputs inside GitHub's <> Code popover/dialog
  const candidates = document.querySelectorAll<HTMLInputElement>(
    `input[readonly][value*="${repoInfo.owner}/${repoInfo.repo}.git"], input[aria-label*="Clone"], input[aria-label*="HTTPS"]`,
  );

  for (const input of candidates) {
    if (!input.value.includes('https://github.com/')) continue;
    const container =
      input.closest('.input-group')?.parentElement ||
      input.parentElement?.parentElement;
    if (!container || container.querySelector('.th-gh-clone-box')) continue;

    const box = document.createElement('div');
    box.className = `th-gh-clone-box ${INJECTED_CLASS}`;

    const isPrivate = detectIsPrivateRepo();
    let activeHost = currentSettings.activeDomain;
    let attachToken = shouldUseTokenOnCurrentPage(currentSettings);
    const hasToken = Boolean(currentSettings.githubToken);
    const nodes = getAllProxyNodes(currentSettings.customDomains);

    const parsed = parseGitHubResource(cloneUrl, currentSettings.customDomains);
    const computeCmd = () =>
      buildGitHubCommand({
        domain: activeHost,
        resource: parsed,
        mode: 'git_clone',
        token: currentSettings.githubToken,
        useToken: attachToken && hasToken,
        tokenMode: currentSettings.cloneTokenMode,
      });

    const head = document.createElement('div');
    head.className = 'th-gh-clone-head';

    const title = document.createElement('span');
    title.textContent = isPrivate ? '⚡ GH-Proxy 加速克隆（私有仓库）' : '⚡ GH-Proxy 加速克隆';

    const select = document.createElement('select');
    select.className = 'th-gh-clone-select';
    for (const node of nodes) {
      const opt = document.createElement('option');
      opt.value = node.host;
      opt.textContent = node.host;
      if (node.host === activeHost) opt.selected = true;
      select.appendChild(opt);
    }

    head.appendChild(title);
    head.appendChild(select);

    const row = document.createElement('div');
    row.className = 'th-gh-clone-row';

    const cmdInput = document.createElement('input');
    cmdInput.type = 'text';
    cmdInput.readOnly = true;
    cmdInput.className = 'th-gh-clone-input';
    cmdInput.value = computeCmd();
    cmdInput.addEventListener('focus', () => cmdInput.select());

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'th-gh-btn';
    copyBtn.style.marginLeft = '0';
    copyBtn.textContent = '复制命令';
    copyBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ok = await copyText(cmdInput.value);
      if (ok) {
        copyBtn.textContent = '已复制';
        setTimeout(() => {
          copyBtn.textContent = '复制命令';
        }, 1400);
      }
    });

    row.appendChild(cmdInput);
    row.appendChild(copyBtn);

    const footer = document.createElement('div');
    footer.className = 'th-gh-clone-footer';

    const tokenLabel = document.createElement('label');
    tokenLabel.className = 'th-gh-clone-toggle';
    const tokenCheckbox = document.createElement('input');
    tokenCheckbox.type = 'checkbox';
    tokenCheckbox.checked = attachToken;
    tokenCheckbox.disabled = !hasToken;
    tokenCheckbox.addEventListener('change', () => {
      attachToken = tokenCheckbox.checked;
      cmdInput.value = computeCmd();
    });
    const tokenText = document.createElement('span');
    tokenText.textContent = hasToken ? '携带本地 Token' : '未配置私有 Token';
    tokenLabel.appendChild(tokenCheckbox);
    tokenLabel.appendChild(tokenText);

    const zipUrl = `https://github.com/${repoInfo.owner}/${repoInfo.repo}/archive/refs/heads/HEAD.zip`;
    const zipBtn = document.createElement('a');
    zipBtn.className = 'th-gh-btn th-gh-btn-subtle';
    zipBtn.textContent = '⚡ 加速 ZIP';
    zipBtn.href = buildProxyUrl({
      domain: activeHost,
      targetUrl: zipUrl,
      token: currentSettings.githubToken,
      useToken: attachToken && hasToken,
      tokenMode: currentSettings.tokenMode === 'target_auth' ? 'target_auth' : 'path_prefix',
    });

    select.addEventListener('change', () => {
      activeHost = select.value;
      cmdInput.value = computeCmd();
      zipBtn.href = buildProxyUrl({
        domain: activeHost,
        targetUrl: zipUrl,
        token: currentSettings.githubToken,
        useToken: attachToken && hasToken,
        tokenMode: currentSettings.tokenMode === 'target_auth' ? 'target_auth' : 'path_prefix',
      });
    });

    footer.appendChild(tokenLabel);
    footer.appendChild(zipBtn);

    box.appendChild(head);
    box.appendChild(row);
    box.appendChild(footer);
    container.appendChild(box);
  }
}

function runInjectionPass() {
  if (!currentSettings.enabled) {
    clearInjectedNodes();
    return;
  }
  ensureStyles();
  injectDownloadLinks();
  injectRawButtons();
  injectGitClonePanels();
}

function scheduleInjection() {
  if (observerTimer !== null) {
    window.clearTimeout(observerTimer);
  }
  observerTimer = window.setTimeout(() => {
    observerTimer = null;
    runInjectionPass();
  }, 180);
}

// Optional page-level click intercept for direct GitHub downloads when enabled
document.addEventListener(
  'click',
  (event) => {
    if (!currentSettings.enabled || !currentSettings.autoInterceptDownloads) return;
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;

    const target = event.target as HTMLElement | null;
    if (!target || target.closest(`.${INJECTED_CLASS}`)) return;

    const anchor = target.closest('a[href]') as HTMLAnchorElement | null;
    if (!anchor) return;
    if (!shouldInterceptDownloadUrl(anchor.href, currentSettings.customDomains)) return;

    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      event.preventDefault();
      chrome.runtime.sendMessage({
        action: 'download-via-proxy',
        url: anchor.href,
        isPrivate: detectIsPrivateRepo(),
      });
    }
  },
  true,
);

async function bootstrap() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const stored = await chrome.storage.local.get(STORAGE_KEYS.accelerator);
      currentSettings = {
        ...DEFAULT_ACCELERATOR_SETTINGS,
        ...(stored[STORAGE_KEYS.accelerator] as Partial<AcceleratorSettings> | undefined),
      };

      chrome.storage.onChanged?.addListener((changes, area) => {
        if (area === 'local' && changes[STORAGE_KEYS.accelerator]) {
          currentSettings = {
            ...DEFAULT_ACCELERATOR_SETTINGS,
            ...(changes[STORAGE_KEYS.accelerator].newValue as Partial<AcceleratorSettings>),
          };
          clearInjectedNodes();
          runInjectionPass();
        }
      });
    }
  } catch {
    // fallback to defaults
  }

  runInjectionPass();

  // GitHub Turbo / PJAX SPA navigation hooks
  document.addEventListener('turbo:load', scheduleInjection);
  document.addEventListener('turbo:render', scheduleInjection);
  document.addEventListener('pjax:end', scheduleInjection);

  const observer = new MutationObserver(() => {
    scheduleInjection();
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

bootstrap();
