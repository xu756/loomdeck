import { STORAGE_KEYS } from '@/lib/chrome-adapter'
import {
  buildGitHubCommand,
  buildProxyUrl,
  buildRepoWebBoostUrl,
  DEFAULT_ACCELERATOR_SETTINGS,
  detectGitHubRepoVisibility,
  getAllProxyNodes,
  parseGitHubResource,
  shouldAcceleratePageImageUrl,
  shouldInterceptDownloadUrl,
} from '@/lib/gh-proxy'
import type { AcceleratorSettings } from '@/types'

const STYLE_ID = 'loomdeck-gh-proxy-styles'
const INJECTED_CLASS = 'th-gh-injected'

let currentSettings: AcceleratorSettings = { ...DEFAULT_ACCELERATOR_SETTINGS }
let observerTimer: number | null = null
const processedImages = new WeakSet<HTMLImageElement>()
const repoVisibilityCache = new Map<string, boolean>()
let lastInjectedSignature = ''
let lastReportedVisibilityKey = ''

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
    .th-gh-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-left: 6px;
      padding: 2px 8px;
      border-radius: 6px;
      border: 1px solid rgba(26, 115, 232, 0.32);
      background: rgba(26, 115, 232, 0.08);
      color: #1a73e8 !important;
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
      background: rgba(26, 115, 232, 0.15);
      border-color: rgba(26, 115, 232, 0.52);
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
    .th-gh-header-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 28px;
      padding: 0 10px;
      border-radius: 6px;
      border: 1px solid rgba(26, 115, 232, 0.32);
      background: rgba(26, 115, 232, 0.08);
      color: #1a73e8 !important;
      font-size: 12px;
      font-weight: 500;
      text-decoration: none !important;
      white-space: nowrap;
      transition: background-color 0.15s ease, border-color 0.15s ease;
    }
    .th-gh-header-pill:hover {
      background: rgba(26, 115, 232, 0.16);
      border-color: rgba(26, 115, 232, 0.5);
    }
    .th-gh-clone-box {
      margin-top: 10px;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid rgba(26, 115, 232, 0.28);
      background: rgba(26, 115, 232, 0.05);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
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
      background: rgba(255, 255, 255, 0.8);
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
    [data-dark-theme="dark"] .th-gh-btn,
    [data-color-mode="dark"] .th-gh-header-pill,
    [data-dark-theme="dark"] .th-gh-header-pill {
      border-color: rgba(138, 180, 248, 0.38);
      background: rgba(138, 180, 248, 0.14);
      color: #8ab4f8 !important;
    }
    [data-color-mode="dark"] .th-gh-clone-box,
    [data-dark-theme="dark"] .th-gh-clone-box {
      border-color: rgba(138, 180, 248, 0.32);
      background: rgba(138, 180, 248, 0.08);
    }
    [data-color-mode="dark"] .th-gh-clone-input,
    [data-dark-theme="dark"] .th-gh-clone-input {
      background: rgba(13, 17, 23, 0.85);
      color: #e6edf3;
      border-color: rgba(240, 246, 252, 0.2);
    }
  `
  document.head.appendChild(style)
}

function extractCurrentRepoInfo(): { owner: string; repo: string } | null {
  if (location.hostname !== 'github.com') return null
  const parts = location.pathname.split('/').filter(Boolean)
  if (parts.length < 2) return null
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
  ])
  if (reserved.has(parts[0].toLowerCase())) return null
  return { owner: parts[0], repo: parts[1] }
}

function reportRepoVisibilityToBackground(nwo: string, isPrivate: boolean) {
  const key = `${nwo}:${isPrivate ? '1' : '0'}`
  if (key === lastReportedVisibilityKey) return
  lastReportedVisibilityKey = key
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    chrome.runtime
      .sendMessage({
        action: 'report-repo-visibility',
        nwo,
        isPrivate,
      })
      .catch?.(() => {})
  }
}

function detectIsPrivateRepo(): boolean {
  const repoInfo = extractCurrentRepoInfo()
  const nwo = repoInfo
    ? `${repoInfo.owner}/${repoInfo.repo}`.toLowerCase()
    : null
  const detected = detectGitHubRepoVisibility(document, repoInfo)

  if (detected === 'private') {
    if (nwo) {
      repoVisibilityCache.set(nwo, true)
      reportRepoVisibilityToBackground(nwo, true)
    }
    return true
  }
  if (detected === 'public') {
    if (nwo) {
      repoVisibilityCache.set(nwo, false)
      reportRepoVisibilityToBackground(nwo, false)
    }
    return false
  }
  if (nwo && repoVisibilityCache.has(nwo)) {
    return repoVisibilityCache.get(nwo) === true
  }
  return false
}

function shouldUseTokenOnCurrentPage(settings: AcceleratorSettings): boolean {
  if (!settings.githubToken || !settings.privateRepoEnabled) return false
  if (!settings.autoDetectPrivateRepo) return true
  return detectIsPrivateRepo()
}

function clearInjectedNodes() {
  document.querySelectorAll(`.${INJECTED_CLASS}`).forEach((el) => el.remove())
  document.querySelectorAll('[data-th-enhanced]').forEach((el) => {
    el.removeAttribute('data-th-enhanced')
  })
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

function buildDownloadHref(rawUrl: string): string {
  const useToken = shouldUseTokenOnCurrentPage(currentSettings)
  return buildProxyUrl({
    domain: currentSettings.activeDomain,
    targetUrl: rawUrl,
    token: currentSettings.githubToken,
    useToken,
    tokenMode:
      currentSettings.tokenMode === 'target_auth'
        ? 'target_auth'
        : 'path_prefix',
  })
}

// ─── 1. CSP-Safe Page Image & Avatar Acceleration ────────────────────────────

function acceleratePageImages() {
  if (!currentSettings.acceleratePageImages) return
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return

  const isPrivate = detectIsPrivateRepo()
  const images = document.querySelectorAll<HTMLImageElement>('img[src]')

  for (const img of images) {
    if (processedImages.has(img)) continue
    const rawSrc = img.dataset.thOrigSrc || img.currentSrc || img.src
    if (!rawSrc || rawSrc.startsWith('data:') || rawSrc.startsWith('blob:'))
      continue
    if (!shouldAcceleratePageImageUrl(rawSrc, currentSettings.customDomains))
      continue

    // Skip already loaded images so we never cause visual flash on fast connections
    if (img.complete && img.naturalWidth > 0) {
      processedImages.add(img)
      continue
    }

    processedImages.add(img)
    img.dataset.thOrigSrc = rawSrc

    chrome.runtime.sendMessage(
      {
        action: 'proxy-fetch-image',
        url: rawSrc,
        isPrivate,
      },
      (resp?: { ok?: boolean; dataUrl?: string }) => {
        if (chrome.runtime.lastError) return
        if (resp?.ok && resp.dataUrl && img.isConnected) {
          // If the original direct image already finished loading faster, keep it
          if (img.complete && img.naturalWidth > 0) return
          img.removeAttribute('srcset')
          img.src = resp.dataUrl
        }
      }
    )
  }
}

// ─── 2. Repo Header GH-Proxy Quick Parser Button ─────────────────────────────

function injectRepoHeaderQuickAction() {
  const repoInfo = extractCurrentRepoInfo()
  if (!repoInfo) return

  const actionsList = document.querySelector<HTMLUListElement>(
    '#repository-container-header ul.pagehead-actions'
  )
  if (!actionsList || actionsList.querySelector('.th-gh-repo-boost-li')) return

  const li = document.createElement('li')
  li.className = `${INJECTED_CLASS} th-gh-repo-boost-li`

  const link = document.createElement('a')
  link.className = 'th-gh-header-pill'
  link.href = buildRepoWebBoostUrl(repoInfo.owner, repoInfo.repo)
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.textContent = '⚡ GH-Proxy 解析'
  link.title = '在 GH-Proxy 主站极速解析该仓库 Releases、更新日志与多分支源码'

  li.appendChild(link)
  actionsList.prepend(li)
}

// ─── 3. Commit & PR .patch / .diff Quick Boost Links ─────────────────────────

function injectCommitAndPrPatchLinks() {
  if (location.hostname !== 'github.com') return
  const match = location.pathname.match(
    /^\/([^/]+)\/([^/]+)\/(commit|pull)\/([^/]+)/
  )
  if (!match) return

  const [, owner, repo, kind, id] = match
  const headerArea = document.querySelector<HTMLElement>(
    '.gh-header-actions, [data-testid="commit-header-actions"], .commit-header-actions'
  )
  if (!headerArea || headerArea.querySelector('.th-gh-patch-group')) return

  const baseUrl = `https://github.com/${owner}/${repo}/${kind}/${id}`
  const group = document.createElement('span')
  group.className = `${INJECTED_CLASS} th-gh-patch-group`
  group.style.display = 'inline-flex'
  group.style.alignItems = 'center'

  const patchLink = document.createElement('a')
  patchLink.className = 'th-gh-btn'
  patchLink.href = buildDownloadHref(`${baseUrl}.patch`)
  patchLink.target = '_blank'
  patchLink.rel = 'noopener noreferrer'
  patchLink.textContent = '⚡ .patch'
  patchLink.title = `通过 ${currentSettings.activeDomain} 查看/下载补丁`

  const diffLink = document.createElement('a')
  diffLink.className = 'th-gh-btn th-gh-btn-subtle'
  diffLink.href = buildDownloadHref(`${baseUrl}.diff`)
  diffLink.target = '_blank'
  diffLink.rel = 'noopener noreferrer'
  diffLink.textContent = '.diff'
  diffLink.title = `通过 ${currentSettings.activeDomain} 查看/下载差异`

  group.appendChild(patchLink)
  group.appendChild(diffLink)
  headerArea.appendChild(group)
}

// ─── 4. Release / Archive / Actions / Raw Boost Buttons ──────────────────────

function createBoostActionGroup(
  originalUrl: string,
  label = '⚡ 加速',
  openDirectInTab = false
): HTMLElement {
  const wrap = document.createElement('span')
  wrap.className = INJECTED_CLASS
  wrap.style.display = 'inline-flex'
  wrap.style.alignItems = 'center'

  const proxied = buildDownloadHref(originalUrl)

  const link = document.createElement('a')
  link.href = proxied
  link.className = 'th-gh-btn'
  link.textContent = label
  link.title = `通过 ${currentSettings.activeDomain} 加速`
  link.rel = 'noopener noreferrer'
  if (openDirectInTab) {
    link.target = '_blank'
    const refreshHref = () => {
      link.href = buildDownloadHref(originalUrl)
    }
    link.addEventListener('mousedown', refreshHref)
    link.addEventListener('click', refreshHref)
  } else {
    link.addEventListener('click', (e) => {
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        e.preventDefault()
        e.stopPropagation()
        chrome.runtime.sendMessage({
          action: 'download-via-proxy',
          url: originalUrl,
          isPrivate: detectIsPrivateRepo(),
        })
      }
    })
  }

  const copyBtn = document.createElement('button')
  copyBtn.type = 'button'
  copyBtn.className = 'th-gh-btn th-gh-btn-subtle'
  copyBtn.textContent = '复制'
  copyBtn.title = '复制加速链接'
  copyBtn.addEventListener('click', async (e) => {
    e.preventDefault()
    e.stopPropagation()
    const freshProxied = buildDownloadHref(originalUrl)
    link.href = freshProxied
    const ok = await copyText(freshProxied)
    if (ok) {
      copyBtn.textContent = '已复制'
      setTimeout(() => {
        copyBtn.textContent = '复制'
      }, 1400)
    }
  })

  wrap.appendChild(link)
  wrap.appendChild(copyBtn)
  return wrap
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
  ].join(', ')

  const anchors = document.querySelectorAll<HTMLAnchorElement>(selectors)
  for (const anchor of anchors) {
    if (anchor.dataset.thEnhanced === '1') continue
    if (anchor.closest(`.${INJECTED_CLASS}`)) continue

    const href = anchor.href
    if (!shouldInterceptDownloadUrl(href, currentSettings.customDomains))
      continue

    anchor.dataset.thEnhanced = '1'
    const group = createBoostActionGroup(href, '⚡ 加速下载')
    anchor.insertAdjacentElement('afterend', group)
  }
}

function injectRawButtons() {
  const rawSelectors = [
    'a[data-testid="raw-button"]',
    'a#raw-url',
    'a[href*="gist.githubusercontent.com"][href*="/raw/"]',
  ].join(', ')

  const rawLinks = document.querySelectorAll<HTMLAnchorElement>(rawSelectors)
  for (const link of rawLinks) {
    if (link.dataset.thEnhanced === '1') continue
    if (link.closest(`.${INJECTED_CLASS}`)) continue
    const href = link.href
    if (!href) continue

    link.dataset.thEnhanced = '1'
    const group = createBoostActionGroup(href, '⚡ 加速预览 Raw', true)
    link.insertAdjacentElement('afterend', group)
  }
}

// ─── 5. <> Code Panel Git Clone Accelerator ──────────────────────────────────

function injectGitClonePanels() {
  if (!currentSettings.gitCloneEnabled) return
  const repoInfo = extractCurrentRepoInfo()
  if (!repoInfo) return

  const cloneUrl = `https://github.com/${repoInfo.owner}/${repoInfo.repo}.git`

  const candidates = document.querySelectorAll<HTMLInputElement>(
    `input[readonly][value*="${repoInfo.owner}/${repoInfo.repo}.git"], input[aria-label*="Clone"], input[aria-label*="HTTPS"]`
  )

  for (const input of candidates) {
    if (!input.value.includes('https://github.com/')) continue
    const container =
      input.closest('.input-group')?.parentElement ||
      input.parentElement?.parentElement
    if (!container || container.querySelector('.th-gh-clone-box')) continue

    const box = document.createElement('div')
    box.className = `th-gh-clone-box ${INJECTED_CLASS}`

    const isPrivate = detectIsPrivateRepo()
    let activeHost = currentSettings.activeDomain
    let attachToken = shouldUseTokenOnCurrentPage(currentSettings)
    const hasToken = Boolean(currentSettings.githubToken)
    const nodes = getAllProxyNodes(currentSettings.customDomains)

    const parsed = parseGitHubResource(cloneUrl, currentSettings.customDomains)
    const computeCmd = () =>
      buildGitHubCommand({
        domain: activeHost,
        resource: parsed,
        mode: 'git_clone',
        token: currentSettings.githubToken,
        useToken: attachToken && hasToken,
        tokenMode: currentSettings.cloneTokenMode,
      })

    const head = document.createElement('div')
    head.className = 'th-gh-clone-head'

    const title = document.createElement('span')
    title.textContent = isPrivate
      ? '⚡ GH-Proxy 加速克隆（私有仓库）'
      : '⚡ GH-Proxy 加速克隆'

    const select = document.createElement('select')
    select.className = 'th-gh-clone-select'
    for (const node of nodes) {
      const opt = document.createElement('option')
      opt.value = node.host
      opt.textContent = node.host
      if (node.host === activeHost) opt.selected = true
      select.appendChild(opt)
    }

    head.appendChild(title)
    head.appendChild(select)

    const row = document.createElement('div')
    row.className = 'th-gh-clone-row'

    const cmdInput = document.createElement('input')
    cmdInput.type = 'text'
    cmdInput.readOnly = true
    cmdInput.className = 'th-gh-clone-input'
    cmdInput.value = computeCmd()
    cmdInput.addEventListener('focus', () => cmdInput.select())

    const copyBtn = document.createElement('button')
    copyBtn.type = 'button'
    copyBtn.className = 'th-gh-btn'
    copyBtn.style.marginLeft = '0'
    copyBtn.textContent = '复制命令'
    copyBtn.addEventListener('click', async (e) => {
      e.preventDefault()
      e.stopPropagation()
      const ok = await copyText(cmdInput.value)
      if (ok) {
        copyBtn.textContent = '已复制'
        setTimeout(() => {
          copyBtn.textContent = '复制命令'
        }, 1400)
      }
    })

    row.appendChild(cmdInput)
    row.appendChild(copyBtn)

    const footer = document.createElement('div')
    footer.className = 'th-gh-clone-footer'

    const tokenLabel = document.createElement('label')
    tokenLabel.className = 'th-gh-clone-toggle'
    const tokenCheckbox = document.createElement('input')
    tokenCheckbox.type = 'checkbox'
    tokenCheckbox.checked = attachToken
    tokenCheckbox.disabled = !hasToken
    tokenCheckbox.addEventListener('change', () => {
      attachToken = tokenCheckbox.checked
      cmdInput.value = computeCmd()
    })
    const tokenText = document.createElement('span')
    tokenText.textContent = hasToken ? '携带本地 Token' : '未配置私有 Token'
    tokenLabel.appendChild(tokenCheckbox)
    tokenLabel.appendChild(tokenText)

    const zipUrl = `https://github.com/${repoInfo.owner}/${repoInfo.repo}/archive/refs/heads/HEAD.zip`
    const zipBtn = document.createElement('a')
    zipBtn.className = 'th-gh-btn th-gh-btn-subtle'
    zipBtn.textContent = '⚡ 加速 ZIP'
    zipBtn.href = buildProxyUrl({
      domain: activeHost,
      targetUrl: zipUrl,
      token: currentSettings.githubToken,
      useToken: attachToken && hasToken,
      tokenMode:
        currentSettings.tokenMode === 'target_auth'
          ? 'target_auth'
          : 'path_prefix',
    })

    select.addEventListener('change', () => {
      activeHost = select.value
      cmdInput.value = computeCmd()
      zipBtn.href = buildProxyUrl({
        domain: activeHost,
        targetUrl: zipUrl,
        token: currentSettings.githubToken,
        useToken: attachToken && hasToken,
        tokenMode:
          currentSettings.tokenMode === 'target_auth'
            ? 'target_auth'
            : 'path_prefix',
      })
    })

    footer.appendChild(tokenLabel)
    footer.appendChild(zipBtn)

    box.appendChild(head)
    box.appendChild(row)
    box.appendChild(footer)
    container.appendChild(box)
  }
}

function runInjectionPass() {
  if (!currentSettings.enabled) {
    lastInjectedSignature = ''
    clearInjectedNodes()
    return
  }

  const useTokenNow = shouldUseTokenOnCurrentPage(currentSettings)
  const nextSignature = `${location.pathname}|${useTokenNow ? '1' : '0'}|${currentSettings.activeDomain}|${currentSettings.tokenMode}`
  if (lastInjectedSignature && lastInjectedSignature !== nextSignature) {
    clearInjectedNodes()
  }
  lastInjectedSignature = nextSignature

  ensureStyles()
  acceleratePageImages()
  injectRepoHeaderQuickAction()
  injectCommitAndPrPatchLinks()
  injectDownloadLinks()
  injectRawButtons()
  injectGitClonePanels()
}

function scheduleInjection() {
  if (observerTimer !== null) {
    window.clearTimeout(observerTimer)
  }
  observerTimer = window.setTimeout(() => {
    observerTimer = null
    runInjectionPass()
  }, 180)
}

// Optional page-level click intercept for direct GitHub downloads when enabled
document.addEventListener(
  'click',
  (event) => {
    if (!currentSettings.enabled || !currentSettings.autoInterceptDownloads)
      return
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return

    const target = event.target as HTMLElement | null
    if (!target || target.closest(`.${INJECTED_CLASS}`)) return

    const anchor = target.closest('a[href]') as HTMLAnchorElement | null
    if (!anchor) return
    if (!shouldInterceptDownloadUrl(anchor.href, currentSettings.customDomains))
      return

    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      event.preventDefault()
      chrome.runtime.sendMessage({
        action: 'download-via-proxy',
        url: anchor.href,
        isPrivate: detectIsPrivateRepo(),
      })
    }
  },
  true
)

async function bootstrap() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const stored = await chrome.storage.local.get(STORAGE_KEYS.accelerator)
      currentSettings = {
        ...DEFAULT_ACCELERATOR_SETTINGS,
        ...(stored[STORAGE_KEYS.accelerator] as
          Partial<AcceleratorSettings> | undefined),
      }

      chrome.storage.onChanged?.addListener((changes, area) => {
        if (area === 'local' && changes[STORAGE_KEYS.accelerator]) {
          currentSettings = {
            ...DEFAULT_ACCELERATOR_SETTINGS,
            ...(changes[STORAGE_KEYS.accelerator]
              .newValue as Partial<AcceleratorSettings>),
          }
          clearInjectedNodes()
          runInjectionPass()
        }
      })
    }
  } catch {
    // fallback to defaults
  }

  runInjectionPass()

  document.addEventListener('turbo:load', scheduleInjection)
  document.addEventListener('turbo:render', scheduleInjection)
  document.addEventListener('pjax:end', scheduleInjection)

  const observer = new MutationObserver(() => {
    scheduleInjection()
  })
  observer.observe(document.body, { childList: true, subtree: true })
}

bootstrap()
