import {
  buildArxivBibtex,
  buildArxivPaperLinks,
  buildArxivPdfFilename,
  parseArxivId,
} from '@/lib/arxiv'
import { STORAGE_KEYS } from '@/lib/chrome-adapter'
import {
  buildHuggingFaceCommand,
  parseHuggingFaceResource,
} from '@/lib/dev-mirrors'
import {
  buildDockerCommand,
  DEFAULT_ACCELERATOR_SETTINGS,
} from '@/lib/gh-proxy'
import type { AcceleratorSettings } from '@/types'

const BAR_ID = 'loomdeck-research-bar'
const STYLE_ID = 'loomdeck-research-styles'

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
    #${BAR_ID} {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin: 10px 0 12px;
      padding: 8px 12px;
      border-radius: 10px;
      border: 1px solid rgba(100, 116, 139, 0.25);
      background: rgba(248, 250, 252, 0.92);
      color: #1e293b;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 12px;
      line-height: 1.4;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
    }
    #${BAR_ID} .ld-tag {
      font-weight: 600;
      font-size: 11px;
      letter-spacing: 0.04em;
      color: #475569;
      margin-right: 4px;
    }
    #${BAR_ID} .ld-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 26px;
      padding: 0 9px;
      border-radius: 6px;
      border: 1px solid rgba(59, 130, 246, 0.3);
      background: rgba(59, 130, 246, 0.08);
      color: #1d4ed8;
      font-size: 12px;
      font-weight: 500;
      text-decoration: none;
      cursor: pointer;
      transition: background 0.15s ease;
    }
    #${BAR_ID} .ld-btn:hover {
      background: rgba(59, 130, 246, 0.16);
    }
    #${BAR_ID} .ld-btn-muted {
      border-color: rgba(100, 116, 139, 0.28);
      background: transparent;
      color: #334155;
    }
    #${BAR_ID} .ld-btn-muted:hover {
      background: rgba(100, 116, 139, 0.1);
    }
    @media (prefers-color-scheme: dark) {
      #${BAR_ID} {
        background: rgba(15, 23, 42, 0.88);
        color: #e2e8f0;
        border-color: rgba(148, 163, 184, 0.25);
      }
      #${BAR_ID} .ld-tag { color: #94a3b8; }
      #${BAR_ID} .ld-btn {
        color: #93c5fd;
        border-color: rgba(147, 197, 253, 0.32);
        background: rgba(147, 197, 253, 0.12);
      }
      #${BAR_ID} .ld-btn-muted { color: #cbd5e1; }
    }
  `
  document.head.appendChild(style)
}

async function copyText(text: string, btn: HTMLButtonElement, doneLabel: string) {
  try {
    await navigator.clipboard.writeText(text)
    const prev = btn.textContent
    btn.textContent = doneLabel
    setTimeout(() => {
      btn.textContent = prev
    }, 1600)
  } catch {
    // ignore clipboard errors
  }
}

async function loadSettings(): Promise<AcceleratorSettings> {
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEYS.accelerator)
    return {
      ...DEFAULT_ACCELERATOR_SETTINGS,
      ...(stored[STORAGE_KEYS.accelerator] as
        | Partial<AcceleratorSettings>
        | undefined),
    }
  } catch {
    return DEFAULT_ACCELERATOR_SETTINGS
  }
}

function mountArxivBar() {
  if (!location.pathname.startsWith('/abs/')) return
  const arxivId = parseArxivId(location.href)
  if (!arxivId || document.getElementById(BAR_ID)) return

  const titleEl = document.querySelector('h1.title')
  const rawTitle =
    titleEl?.textContent?.replace(/^Title:\s*/i, '').trim() || document.title
  const authors = Array.from(document.querySelectorAll('.authors a'))
    .map((a) => a.textContent?.trim() || '')
    .filter(Boolean)
  const dateline =
    document.querySelector('.dateline')?.textContent || ''
  const yearMatch = dateline.match(/\b(19|20)\d{2}\b/)
  const year = yearMatch ? yearMatch[0] : new Date().getFullYear().toString()
  const primaryCat =
    document
      .querySelector('.primary-subject')
      ?.textContent?.match(/\(([^)]+)\)/)?.[1] || undefined

  const meta = {
    arxivId,
    title: rawTitle,
    authors,
    year,
    primaryCategory: primaryCat,
  }
  const links = buildArxivPaperLinks(arxivId)
  const bibtex = buildArxivBibtex(meta)
  const cleanFilename = buildArxivPdfFilename(meta)

  ensureStyles()
  const bar = document.createElement('div')
  bar.id = BAR_ID

  const tag = document.createElement('span')
  tag.className = 'ld-tag'
  tag.textContent = 'LoomDeck 论文助手'
  bar.appendChild(tag)

  const pdfBtn = document.createElement('button')
  pdfBtn.type = 'button'
  pdfBtn.className = 'ld-btn'
  pdfBtn.textContent = '规范命名下载 PDF'
  pdfBtn.title = cleanFilename
  pdfBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({
      action: 'download-named-file',
      url: links.pdf,
      filename: cleanFilename,
    })
    pdfBtn.textContent = '已开始下载'
    setTimeout(() => {
      pdfBtn.textContent = '规范命名下载 PDF'
    }, 1800)
  })
  bar.appendChild(pdfBtn)

  const bibBtn = document.createElement('button')
  bibBtn.type = 'button'
  bibBtn.className = 'ld-btn ld-btn-muted'
  bibBtn.textContent = '复制 BibTeX'
  bibBtn.addEventListener('click', () => void copyText(bibtex, bibBtn, '已复制 BibTeX ✓'))
  bar.appendChild(bibBtn)

  const saveBtn = document.createElement('button')
  saveBtn.type = 'button'
  saveBtn.className = 'ld-btn ld-btn-muted'
  saveBtn.textContent = '+ 稍后读'
  saveBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({
      action: 'save-reading-item',
      item: {
        title: rawTitle,
        url: links.abs,
        kind: 'paper',
        meta: `arXiv:${arxivId} · ${authors.slice(0, 2).join(', ')}`,
      },
    })
    saveBtn.textContent = '已加入稍后读 ✓'
  })
  bar.appendChild(saveBtn)

  const extLinks: Array<[string, string]> = [
    ['ar5iv HTML', links.ar5iv],
    ['AlphaXiv', links.alphaxiv],
    ['HF Papers', links.hfPapers],
  ]
  for (const [label, href] of extLinks) {
    const a = document.createElement('a')
    a.className = 'ld-btn ld-btn-muted'
    a.href = href
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    a.textContent = label
    bar.appendChild(a)
  }

  titleEl?.insertAdjacentElement('afterend', bar)
}

function mountHuggingFaceBar(settings: AcceleratorSettings) {
  const parsed = parseHuggingFaceResource(location.href)
  if (!parsed.valid || document.getElementById(BAR_ID)) return
  const mirrorHost = settings.hfMirrorDomain || 'hf-mirror.com'
  const mirrorUrl = buildHuggingFaceCommand({
    mirrorHost,
    resource: parsed,
    mode: 'mirror_url',
  })
  const cliCmd = buildHuggingFaceCommand({
    mirrorHost,
    resource: parsed,
    mode: 'hf_cli',
  })
  const cloneCmd = buildHuggingFaceCommand({
    mirrorHost,
    resource: parsed,
    mode: 'git_clone',
  })

  const anchor = document.querySelector('main header, header h1')
  if (!anchor) return

  ensureStyles()
  const bar = document.createElement('div')
  bar.id = BAR_ID

  const tag = document.createElement('span')
  tag.className = 'ld-tag'
  tag.textContent = `LoomDeck · ${mirrorHost}`
  bar.appendChild(tag)

  const openLink = document.createElement('a')
  openLink.className = 'ld-btn'
  openLink.href = mirrorUrl
  openLink.target = '_blank'
  openLink.rel = 'noopener noreferrer'
  openLink.textContent = '镜像站打开'
  bar.appendChild(openLink)

  const cliBtn = document.createElement('button')
  cliBtn.type = 'button'
  cliBtn.className = 'ld-btn ld-btn-muted'
  cliBtn.textContent = '复制 huggingface-cli'
  cliBtn.addEventListener('click', () => void copyText(cliCmd, cliBtn, '已复制 CLI ✓'))
  bar.appendChild(cliBtn)

  const cloneBtn = document.createElement('button')
  cloneBtn.type = 'button'
  cloneBtn.className = 'ld-btn ld-btn-muted'
  cloneBtn.textContent = '复制 git clone'
  cloneBtn.addEventListener('click', () => void copyText(cloneCmd, cloneBtn, '已复制 Clone ✓'))
  bar.appendChild(cloneBtn)

  anchor.insertAdjacentElement('afterend', bar)
}

function mountDockerHubBar(settings: AcceleratorSettings) {
  if (document.getElementById(BAR_ID)) return
  const parts = location.pathname.split('/').filter(Boolean)
  let imageName = ''
  if (parts[0] === '_' && parts[1]) {
    imageName = `${parts[1]}:latest`
  } else if (parts[0] === 'r' && parts[1] && parts[2]) {
    imageName = `${parts[1]}/${parts[2]}:latest`
  }
  if (!imageName) return

  const pullCmd = buildDockerCommand(
    settings.activeDomain,
    imageName,
    'docker_pull',
    settings.customDomains
  )
  const anchor = document.querySelector('main h1, h2')
  if (!anchor) return

  ensureStyles()
  const bar = document.createElement('div')
  bar.id = BAR_ID

  const tag = document.createElement('span')
  tag.className = 'ld-tag'
  tag.textContent = `LoomDeck Docker 加速 (${settings.activeDomain})`
  bar.appendChild(tag)

  const copyBtn = document.createElement('button')
  copyBtn.type = 'button'
  copyBtn.className = 'ld-btn'
  copyBtn.textContent = `复制 ${pullCmd}`
  copyBtn.addEventListener('click', () => void copyText(pullCmd, copyBtn, '已复制加速 Pull ✓'))
  bar.appendChild(copyBtn)

  anchor.insertAdjacentElement('afterend', bar)
}

async function init() {
  const settings = await loadSettings()
  if (!settings.enabled) return
  const host = location.hostname.toLowerCase()
  if (host === 'arxiv.org') {
    mountArxivBar()
  } else if (host === 'huggingface.co') {
    mountHuggingFaceBar(settings)
  } else if (host === 'hub.docker.com') {
    mountDockerHubBar(settings)
  }
}

void init()
let lastHref = location.href
const observer = new MutationObserver(() => {
  if (location.href !== lastHref) {
    lastHref = location.href
    document.getElementById(BAR_ID)?.remove()
    setTimeout(() => void init(), 350)
  }
})
observer.observe(document.documentElement, { childList: true, subtree: true })
