import type {
  AcceleratorSettings,
  DockerOutputMode,
  GitHubOutputMode,
  PrivateTokenMode,
  ProxyNode,
} from '@/types'

export const PRESET_PROXY_NODES: ProxyNode[] = [
  {
    id: 'v4-gh-proxy-org',
    host: 'v4.gh-proxy.org',
    label: 'Cloudflare (v4)',
    badge: '推荐',
    description: '优选加速节点，IPv4 智能解析',
  },
  {
    id: 'v6-gh-proxy-org',
    host: 'v6.gh-proxy.org',
    label: 'Cloudflare (v4/v6)',
    description: '优选加速节点，支持 IPv6 / IPv4 双栈',
  },
  {
    id: 'gh-proxy-org',
    host: 'gh-proxy.org',
    label: '通用加速节点',
    description: '官方标准加速域名，高稳定直连',
  },
  {
    id: 'gh-proxy-com',
    host: 'gh-proxy.com',
    label: '主站网关',
    description: '主站全球加速，支持仓库 Releases 在线解析',
  },
]

export const DEFAULT_ACCELERATOR_SETTINGS: AcceleratorSettings = {
  enabled: true,
  activeDomain: 'v4.gh-proxy.org',
  customDomains: [],
  autoInterceptDownloads: false,
  gitCloneEnabled: true,
  acceleratePageImages: true,
  accelerateRawNavigation: true,
  githubToken: '',
  privateRepoEnabled: false,
  autoDetectPrivateRepo: true,
  tokenMode: 'path_prefix',
  cloneTokenMode: 'path_prefix',
}

export type GitHubResourceCategory =
  | 'repo_releases'
  | 'release_asset'
  | 'source_archive'
  | 'raw_file'
  | 'blob_file'
  | 'actions_artifact'
  | 'git_repo'
  | 'patch_or_feed'
  | 'gist'
  | 'short_link'
  | 'api'
  | 'static_asset'
  | 'unknown'

export interface ParsedGitHubResource {
  valid: boolean
  originalInput: string
  canonicalUrl: string
  category: GitHubResourceCategory
  owner?: string
  repo?: string
  isRepoRootOrReleases?: boolean
  isShellScript?: boolean
}

export function normalizeProxyHost(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  return trimmed
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .toLowerCase()
}

export function getAllProxyNodes(customDomains: string[] = []): ProxyNode[] {
  const seen = new Set(PRESET_PROXY_NODES.map((n) => n.host))
  const customNodes: ProxyNode[] = []
  for (const raw of customDomains) {
    const host = normalizeProxyHost(raw)
    if (!host || seen.has(host)) continue
    seen.add(host)
    customNodes.push({
      id: `custom-${host}`,
      host,
      label: host,
      badge: '自定义',
      description: '用户自定义 GH-Proxy 镜像节点',
      custom: true,
    })
  }
  return [...PRESET_PROXY_NODES, ...customNodes]
}

export function getKnownProxyHosts(customDomains: string[] = []): Set<string> {
  return new Set(getAllProxyNodes(customDomains).map((n) => n.host))
}

const SUPPORTED_GITHUB_HOSTS = new Set([
  'github.com',
  'raw.githubusercontent.com',
  'raw.github.com',
  'codeload.github.com',
  'gist.github.com',
  'gist.githubusercontent.com',
  'api.github.com',
  'gh.io',
  'nightly.link',
  'avatars.githubusercontent.com',
  'opengraph.githubassets.com',
  'github.githubassets.com',
  'desktop.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com',
])

/**
 * Strips command wrappers (git clone / wget / curl) and existing gh-proxy prefixes
 * to recover the clean target GitHub URL.
 */
export function extractTargetGitHubUrl(
  rawInput: string,
  customDomains: string[] = []
): string {
  let text = rawInput.trim()
  if (!text) return ''

  // Strip common CLI command prefixes if user pasted a full command
  text = text
    .replace(/^\$\s*/, '')
    .replace(/^git\s+clone\s+(?:-[^\s]+\s+)*/i, '')
    .replace(/^wget\s+(?:-[^\s]+\s+)*/i, '')
    .replace(
      /^curl\s+(?:(?:-[a-zA-Z]+|--[a-z-]+)(?:\s+(?:"[^"]*"|'[^']*'|[^\s]+))?\s+)*/i,
      ''
    )
    .replace(/\s*\|\s*(?:ba)?sh.*$/i, '')
    .trim()

  // Extract first http(s):// token if surrounded by quotes or trailing flags
  const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i)
  if (urlMatch) {
    text = urlMatch[0]
  } else {
    text = text.replace(/^["']|["']$/g, '')
  }

  // Handle shorthand like github.com/owner/repo or owner/repo
  if (!/^https?:\/\//i.test(text)) {
    if (/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+(?:\.git)?$/.test(text)) {
      text = `https://github.com/${text}`
    } else if (
      /^(?:github\.com|raw\.githubusercontent\.com|gist\.github\.com|api\.github\.com|gh\.io|nightly\.link)\//i.test(
        text
      )
    ) {
      text = `https://${text}`
    }
  }

  // Strip existing gh-proxy prefix (including /token/<PAT>/...)
  try {
    const parsed = new URL(text)
    const knownHosts = getKnownProxyHosts(customDomains)
    const host = parsed.hostname.toLowerCase()
    if (
      knownHosts.has(host) ||
      host.endsWith('.gh-proxy.org') ||
      host.endsWith('.gh-proxy.com')
    ) {
      let innerPath = parsed.pathname.replace(/^\/+/, '')
      if (parsed.search) innerPath += parsed.search
      if (parsed.hash) innerPath += parsed.hash

      // Strip /token/<token>/ prefix if present
      const tokenMatch = innerPath.match(/^token\/[^/]+\/(https?:\/\/.+)$/i)
      if (tokenMatch) {
        text = tokenMatch[1]
      } else if (/^https?:\/\//i.test(innerPath)) {
        text = innerPath
      }
    }
  } catch {
    return text
  }

  // Strip embedded credentials from github.com if present so canonical URL stays clean
  try {
    const parsed = new URL(text)
    if (parsed.username || parsed.password) {
      parsed.username = ''
      parsed.password = ''
      text = parsed.toString()
    }
  } catch {
    // keep as is
  }

  return text
}

export function parseGitHubResource(
  rawInput: string,
  customDomains: string[] = []
): ParsedGitHubResource {
  const canonicalUrl = extractTargetGitHubUrl(rawInput, customDomains)
  if (!canonicalUrl) {
    return {
      valid: false,
      originalInput: rawInput,
      canonicalUrl: '',
      category: 'unknown',
    }
  }

  let parsed: URL
  try {
    parsed = new URL(canonicalUrl)
  } catch {
    return {
      valid: false,
      originalInput: rawInput,
      canonicalUrl,
      category: 'unknown',
    }
  }

  const host = parsed.hostname.toLowerCase()
  if (!SUPPORTED_GITHUB_HOSTS.has(host)) {
    return {
      valid: false,
      originalInput: rawInput,
      canonicalUrl,
      category: 'unknown',
    }
  }

  const pathname = parsed.pathname
  const segments = pathname.split('/').filter(Boolean)
  const isShellScript = /\.(?:sh|bash|zsh|ps1)$/i.test(pathname)

  if (host === 'gh.io') {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'short_link',
      isShellScript: true,
    }
  }
  if (host === 'api.github.com') {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'api',
    }
  }
  if (host === 'raw.githubusercontent.com' || host === 'raw.github.com') {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'raw_file',
      owner: segments[0],
      repo: segments[1],
      isShellScript,
    }
  }
  if (host === 'codeload.github.com') {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'source_archive',
      owner: segments[0],
      repo: segments[1],
    }
  }
  if (host === 'gist.github.com' || host === 'gist.githubusercontent.com') {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'gist',
      owner: segments[0],
    }
  }
  if (host === 'nightly.link') {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'actions_artifact',
      owner: segments[0],
      repo: segments[1],
    }
  }
  if (
    host === 'avatars.githubusercontent.com' ||
    host === 'opengraph.githubassets.com' ||
    host === 'github.githubassets.com' ||
    host === 'desktop.githubusercontent.com' ||
    host === 'release-assets.githubusercontent.com' ||
    host === 'objects.githubusercontent.com'
  ) {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category:
        host === 'release-assets.githubusercontent.com' ||
        host === 'objects.githubusercontent.com'
          ? 'release_asset'
          : 'static_asset',
    }
  }

  // github.com routes
  const owner = segments[0]
  const rawRepo = segments[1]
  const repo = rawRepo ? rawRepo.replace(/\.git$/i, '') : undefined

  if (!owner || !rawRepo) {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'unknown',
    }
  }

  if (
    rawRepo.endsWith('.git') ||
    /^\/[^/]+\/[^/]+\/(?:info\/refs|git-upload-pack|git-receive-pack|HEAD)/.test(
      pathname
    )
  ) {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'git_repo',
      owner,
      repo,
    }
  }
  if (
    /^\/[^/]+\/[^/]+\/releases\/(?:download|latest\/download)\//.test(pathname)
  ) {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'release_asset',
      owner,
      repo,
    }
  }
  if (/^\/[^/]+\/[^/]+\/archive\//.test(pathname)) {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'source_archive',
      owner,
      repo,
    }
  }
  if (/^\/[^/]+\/[^/]+\/raw\//.test(pathname)) {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'raw_file',
      owner,
      repo,
      isShellScript,
    }
  }
  if (/^\/[^/]+\/[^/]+\/blob\//.test(pathname)) {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'blob_file',
      owner,
      repo,
      isShellScript,
    }
  }
  if (
    /^\/[^/]+\/[^/]+\/(?:actions\/runs|suites)\/\d+\/artifacts\/\d+/.test(
      pathname
    )
  ) {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'actions_artifact',
      owner,
      repo,
    }
  }
  if (
    /^\/[^/]+\/[^/]+\/(?:commit|pull)\/[^/]+\.(?:patch|diff)$/.test(pathname) ||
    /^\/[^/]+\/[^/]+\/(?:commits|releases|tags)(?:\/.*)?\.atom$/.test(pathname)
  ) {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'patch_or_feed',
      owner,
      repo,
    }
  }
  if (
    segments.length === 2 ||
    (segments.length === 3 && segments[2] === 'releases')
  ) {
    return {
      valid: true,
      originalInput: rawInput,
      canonicalUrl,
      category: 'repo_releases',
      owner,
      repo,
      isRepoRootOrReleases: true,
    }
  }

  return {
    valid: true,
    originalInput: rawInput,
    canonicalUrl,
    category: 'unknown',
    owner,
    repo,
    isShellScript,
  }
}

/**
 * Normalizes GitHub file URLs into the canonical format supported by GH-Proxy
 * (especially for Private repositories with PAT tokens).
 *
 * Per GH-Proxy docs & behavior:
 * - https://github.com/{owner}/{repo}/raw/refs/heads/{branch}/{path} -> https://github.com/{owner}/{repo}/blob/{branch}/{path}
 * - https://github.com/{owner}/{repo}/raw/refs/tags/{tag}/{path}     -> https://github.com/{owner}/{repo}/blob/{tag}/{path}
 * - https://github.com/{owner}/{repo}/raw/{branch}/{path}            -> https://github.com/{owner}/{repo}/blob/{branch}/{path}
 * - https://raw.githubusercontent.com/{owner}/{repo}/refs/heads/{b}/{p} -> https://raw.githubusercontent.com/{owner}/{repo}/{b}/{p}
 *
 * Leaves /archive/refs/heads/... and gist URLs untouched.
 */
export function normalizeGitHubTargetForProxy(targetUrl: string): string {
  const trimmed = targetUrl.trim()
  if (!trimmed) return ''

  try {
    const parsed = new URL(trimmed)
    const host = parsed.hostname.toLowerCase()

    if (host === 'github.com') {
      const rawRefsMatch = parsed.pathname.match(
        /^\/([^/]+)\/([^/]+)\/raw\/refs\/(?:heads|tags)\/(.+)$/
      )
      if (rawRefsMatch) {
        const [, owner, repo, rest] = rawRefsMatch
        return `${parsed.protocol}//${parsed.host}/${owner}/${repo}/blob/${rest}${parsed.search}${parsed.hash}`
      }

      const rawPlainMatch = parsed.pathname.match(
        /^\/([^/]+)\/([^/]+)\/raw\/(.+)$/
      )
      if (rawPlainMatch) {
        const [, owner, repo, rest] = rawPlainMatch
        return `${parsed.protocol}//${parsed.host}/${owner}/${repo}/blob/${rest}${parsed.search}${parsed.hash}`
      }
    }

    if (host === 'raw.githubusercontent.com' || host === 'raw.github.com') {
      const rawHostRefsMatch = parsed.pathname.match(
        /^\/([^/]+)\/([^/]+)\/refs\/(?:heads|tags)\/(.+)$/
      )
      if (rawHostRefsMatch) {
        const [, owner, repo, rest] = rawHostRefsMatch
        return `${parsed.protocol}//${parsed.host}/${owner}/${repo}/${rest}${parsed.search}${parsed.hash}`
      }
    }
  } catch {
    return trimmed
  }

  return trimmed
}

export type RepoVisibilityResult = 'private' | 'public' | 'unknown'

const PRIVATE_VISIBILITY_RE = /^(private|internal)(?:\s+(?:template|archive))?$/i
const PUBLIC_VISIBILITY_RE = /^public(?:\s+(?:template|archive))?$/i

/**
 * Robustly detects whether the current GitHub repository page is Private/Internal or Public
 * across both classic GitHub headers and modern React/Turbo views (/blob, /tree, /releases, etc.).
 */
export function detectGitHubRepoVisibility(
  doc: Pick<Document, 'querySelector' | 'querySelectorAll'>,
  currentRepo?: { owner: string; repo: string } | null
): RepoVisibilityResult {
  const expectedNwo = currentRepo
    ? `${currentRepo.owner}/${currentRepo.repo}`.toLowerCase()
    : null

  // 1. Explicit visibility badges in repo header / title / breadcrumbs
  const badgeScopes = [
    '#repo-title-component',
    '#repository-container-header',
    '[data-testid="repository-container-header"]',
    '.AppHeader-context',
    'main header',
  ]

  for (const scopeSelector of badgeScopes) {
    const scope = doc.querySelector(scopeSelector)
    if (!scope) continue
    const badges = scope.querySelectorAll(
      '[data-testid="repository-visibility-label"], .Label, span'
    )
    for (const el of badges) {
      const text = el.textContent?.trim() ?? ''
      if (!text || text.length > 32) continue
      if (PRIVATE_VISIBILITY_RE.test(text)) return 'private'
      if (
        PUBLIC_VISIBILITY_RE.test(text) &&
        (el.matches('[data-testid="repository-visibility-label"], .Label') ||
          scopeSelector === '#repo-title-component')
      ) {
        return 'public'
      }
    }
  }

  // Global testid badge fallback (modern React views without #repository-container-header)
  const directBadge = doc.querySelector(
    '[data-testid="repository-visibility-label"]'
  )
  if (directBadge) {
    const text = directBadge.textContent?.trim() ?? ''
    if (PRIVATE_VISIBILITY_RE.test(text)) return 'private'
    if (PUBLIC_VISIBILITY_RE.test(text)) return 'public'
  }

  // 2. Lock icon next to repo title / breadcrumb (strictly scoped away from locked issue banners)
  const lockScopes = [
    '#repo-title-component svg.octicon-lock',
    '#repository-container-header svg.octicon-lock',
    '[data-testid="repository-container-header"] svg.octicon-lock',
    '.AppHeader-context svg.octicon-lock',
  ]
  for (const sel of lockScopes) {
    if (doc.querySelector(sel)) return 'private'
  }

  // 3. Embedded GitHub React payload (<script type="application/json" data-target="react-app.embeddedData">)
  const embeddedScripts = doc.querySelectorAll(
    'script[data-target="react-app.embeddedData"], react-app script[type="application/json"]'
  )
  for (const script of embeddedScripts) {
    const raw = script.textContent
    if (!raw || raw.length > 2_000_000) continue
    try {
      const data = JSON.parse(raw) as {
        payload?: {
          repo?: {
            ownerLogin?: string
            name?: string
            isPrivate?: boolean
            public?: boolean
            visibility?: string
          }
          repository?: {
            ownerLogin?: string
            name?: string
            isPrivate?: boolean
            private?: boolean
            public?: boolean
            visibility?: string
          }
        }
      }
      const repoObj = data?.payload?.repo ?? data?.payload?.repository
      if (!repoObj || typeof repoObj !== 'object') continue

      if (expectedNwo && repoObj.ownerLogin && repoObj.name) {
        const payloadNwo = `${repoObj.ownerLogin}/${repoObj.name}`.toLowerCase()
        if (payloadNwo !== expectedNwo) continue
      }

      if (
        repoObj.isPrivate === true ||
        ('private' in repoObj && repoObj.private === true) ||
        repoObj.public === false ||
        repoObj.visibility === 'private' ||
        repoObj.visibility === 'internal'
      ) {
        return 'private'
      }
      if (
        repoObj.isPrivate === false ||
        ('private' in repoObj && repoObj.private === false) ||
        repoObj.public === true ||
        repoObj.visibility === 'public'
      ) {
        return 'public'
      }
    } catch {
      // ignore malformed script payloads
    }
  }

  // 4. GitHub octolytics <meta> tags (cross-checked against repository_nwo to avoid stale Turbo state)
  const publicMeta = doc.querySelector(
    'meta[name="octolytics-dimension-repository_public"]'
  )
  if (publicMeta) {
    const nwoMeta = doc.querySelector(
      'meta[name="octolytics-dimension-repository_nwo"]'
    )
    const metaNwo = nwoMeta?.getAttribute('content')?.trim().toLowerCase()
    const nwoMatches = !expectedNwo || !metaNwo || metaNwo === expectedNwo
    if (nwoMatches) {
      const val = publicMeta.getAttribute('content')?.trim().toLowerCase()
      if (val === 'false') return 'private'
      if (val === 'true') return 'public'
    }
  }

  return 'unknown'
}

function injectCredentialIntoTargetUrl(
  targetUrl: string,
  token: string
): string {
  try {
    const parsed = new URL(targetUrl)
    return `${parsed.protocol}//oauth2:${encodeURIComponent(token)}@${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return targetUrl
  }
}

export interface BuildProxyUrlOptions {
  domain: string
  targetUrl: string
  token?: string
  useToken?: boolean
  tokenMode?: PrivateTokenMode
}

export function buildProxyUrl(options: BuildProxyUrlOptions): string {
  const host = normalizeProxyHost(options.domain) || 'v4.gh-proxy.org'
  const target = normalizeGitHubTargetForProxy(options.targetUrl)
  const token = options.useToken ? options.token?.trim() : ''
  const mode: PrivateTokenMode = options.tokenMode ?? 'path_prefix'

  if (!target) return ''

  if (token) {
    switch (mode) {
      case 'path_prefix':
        return `https://${host}/token/${encodeURIComponent(token)}/${target}`
      case 'proxy_auth':
        return `https://oauth2:${encodeURIComponent(token)}@${host}/${target}`
      case 'target_auth':
        return `https://${host}/${injectCredentialIntoTargetUrl(target, token)}`
      case 'header':
      case 'native':
      default:
        return `https://${host}/${target}`
    }
  }

  return `https://${host}/${target}`
}

export function buildGitCloneRepoUrl(parsed: ParsedGitHubResource): string {
  if (parsed.owner && parsed.repo) {
    return `https://github.com/${parsed.owner}/${parsed.repo}.git`
  }
  return parsed.canonicalUrl
}

export interface BuildCommandOptions {
  domain: string
  resource: ParsedGitHubResource
  mode: GitHubOutputMode
  token?: string
  useToken?: boolean
  tokenMode?: PrivateTokenMode
}

export function buildGitHubCommand(options: BuildCommandOptions): string {
  const {
    domain,
    resource,
    mode,
    token,
    useToken,
    tokenMode = 'path_prefix',
  } = options
  if (!resource.valid || !resource.canonicalUrl) return ''

  const cleanToken = useToken ? token?.trim() : ''
  const effectiveTarget =
    mode === 'git_clone'
      ? buildGitCloneRepoUrl(resource)
      : resource.canonicalUrl

  const proxiedUrl = buildProxyUrl({
    domain,
    targetUrl: effectiveTarget,
    token: cleanToken,
    useToken: Boolean(cleanToken),
    tokenMode,
  })

  if (mode === 'raw') {
    return proxiedUrl
  }

  if (mode === 'git_clone') {
    if (cleanToken && tokenMode === 'header') {
      return `git -c http.extraheader="Authorization: Bearer ${cleanToken}" clone ${proxiedUrl}`
    }
    return `git clone ${proxiedUrl}`
  }

  if (mode === 'wget') {
    if (cleanToken && tokenMode === 'header') {
      return `wget -c --header="Authorization: Bearer ${cleanToken}" "${proxiedUrl}"`
    }
    return `wget -c "${proxiedUrl}"`
  }

  // curl
  if (cleanToken && tokenMode === 'header') {
    return `curl -fSL -H "Authorization: Bearer ${cleanToken}" -O "${proxiedUrl}"`
  }
  if (resource.isShellScript && !cleanToken) {
    return `curl -fsSL "${proxiedUrl}" | bash`
  }
  return `curl -fSL -C - -O "${proxiedUrl}"`
}

export function buildGitGlobalConfigCommands(domain: string): {
  enable: string
  disable: string
} {
  const host = normalizeProxyHost(domain) || 'v4.gh-proxy.org'
  return {
    enable: `git config --global url."https://${host}/https://github.com/".insteadOf "https://github.com/"`,
    disable: `git config --global --unset url."https://${host}/https://github.com/".insteadOf`,
  }
}

/**
 * Determines whether a browser download URL should be auto-intercepted and rewritten
 * through GH-Proxy. Strictly avoids intercepting regular HTML pages or already-proxied URLs.
 */
export function shouldInterceptDownloadUrl(
  rawUrl: string,
  customDomains: string[] = []
): boolean {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return false

  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return false
  }

  const host = parsed.hostname.toLowerCase()
  const knownProxyHosts = getKnownProxyHosts(customDomains)
  if (
    knownProxyHosts.has(host) ||
    host.endsWith('.gh-proxy.org') ||
    host.endsWith('.gh-proxy.com')
  ) {
    return false
  }

  const path = parsed.pathname

  if (host === 'github.com') {
    return (
      /^\/[^/]+\/[^/]+\/releases\/(?:download|latest\/download)\//.test(path) ||
      /^\/[^/]+\/[^/]+\/archive\//.test(path) ||
      /^\/[^/]+\/[^/]+\/raw\//.test(path) ||
      /^\/[^/]+\/[^/]+\/(?:actions\/runs|suites)\/\d+\/artifacts\/\d+/.test(
        path
      ) ||
      /^\/[^/]+\/[^/]+\/(?:commit|pull)\/[^/]+\.(?:patch|diff)$/.test(path)
    )
  }

  if (
    host === 'raw.githubusercontent.com' ||
    host === 'raw.github.com' ||
    host === 'codeload.github.com' ||
    host === 'release-assets.githubusercontent.com' ||
    host === 'objects.githubusercontent.com' ||
    host === 'desktop.githubusercontent.com' ||
    host === 'nightly.link'
  ) {
    return true
  }

  if (host === 'gist.githubusercontent.com' || host === 'gist.github.com') {
    return /\/raw(?:\/|$)/.test(path)
  }

  return false
}

/**
 * Cleans and normalizes Docker image input (strips CLI commands, YAML/Dockerfile syntax,
 * or existing gh-proxy docker prefix).
 */
export function normalizeDockerImage(
  rawInput: string,
  customDomains: string[] = []
): string {
  let text = rawInput.trim()
  if (!text) return ''

  text = text
    .replace(/^\$\s*/, '')
    .replace(
      /^(?:docker|podman|nerdctl|ctr\s+images)\s+pull\s+(?:--[^\s]+\s+(?:[^\s]+\s+)?)*/i,
      ''
    )
    .replace(/^FROM\s+/i, '')
    .replace(/\s+AS\s+\S+$/i, '')
    .replace(/^image\s*:\s*/i, '')
    .replace(/^["']|["']$/g, '')
    .trim()

  // Strip protocol if accidentally provided
  text = text.replace(/^https?:\/\//i, '')

  // Strip existing proxy prefix like gh-proxy.org/docker/ or v4.gh-proxy.org/docker/
  const knownHosts = [...getKnownProxyHosts(customDomains)]
  for (const host of knownHosts) {
    const prefix = `${host}/docker/`
    if (text.toLowerCase().startsWith(prefix)) {
      text = text.slice(prefix.length)
      break
    }
  }
  text = text.replace(/^[a-z0-9.-]+\.gh-proxy\.(?:org|com)\/docker\//i, '')

  // Strip leading/trailing slashes and whitespace
  text = text.replace(/^\/+|\/+$/g, '').split(/\s+/)[0] ?? ''
  return text
}

export function buildDockerCommand(
  domain: string,
  rawImage: string,
  mode: DockerOutputMode,
  customDomains: string[] = []
): string {
  const cleanImage = normalizeDockerImage(rawImage, customDomains)
  if (!cleanImage) return ''

  const host = normalizeProxyHost(domain) || 'v4.gh-proxy.org'
  const mirrorPath = `${host}/docker/${cleanImage}`

  switch (mode) {
    case 'docker_pull':
      return `docker pull ${mirrorPath}`
    case 'podman_pull':
      return `podman pull ${mirrorPath}`
    case 'dockerfile':
      return `FROM ${mirrorPath}`
    case 'compose':
    case 'k8s':
      return `image: ${mirrorPath}`
    case 'image':
    default:
      return mirrorPath
  }
}

export function shouldAcceleratePageImageUrl(
  rawUrl: string,
  customDomains: string[] = []
): boolean {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return false
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return false
  }

  const host = parsed.hostname.toLowerCase()
  const knownProxyHosts = getKnownProxyHosts(customDomains)
  if (
    knownProxyHosts.has(host) ||
    host.endsWith('.gh-proxy.org') ||
    host.endsWith('.gh-proxy.com')
  ) {
    return false
  }

  if (
    host === 'avatars.githubusercontent.com' ||
    host === 'raw.githubusercontent.com' ||
    host === 'raw.github.com' ||
    host === 'opengraph.githubassets.com'
  ) {
    return true
  }

  if (host === 'github.com') {
    if (/^\/[^/]+\/[^/]+\/raw\//.test(parsed.pathname)) return true
    if (
      /^\/[^/]+\/[^/]+\/blob\//.test(parsed.pathname) &&
      parsed.searchParams.get('raw') === 'true'
    ) {
      return true
    }
  }

  return false
}

/**
 * Builds the GH-Proxy web parser URL for a GitHub repository or Releases page.
 * Per GH-Proxy docs, the repo/releases web parser runs on gh-proxy.com.
 */
export function buildRepoWebBoostUrl(
  owner: string,
  repo: string,
  section?: 'releases'
): string {
  const cleanOwner = owner.trim()
  const cleanRepo = repo.trim().replace(/\.git$/i, '')
  if (!cleanOwner || !cleanRepo) return ''
  const suffix = section === 'releases' ? '/releases' : ''
  return `https://gh-proxy.com/https://github.com/${cleanOwner}/${cleanRepo}${suffix}`
}

export interface DnrRedirectRuleSpec {
  id: number
  priority: number
  regexFilter: string
  regexSubstitution: string
  resourceTypes: Array<'main_frame'>
}

/**
 * Generates MV3 declarativeNetRequest dynamic rules for accelerating direct browser
 * navigation to raw.githubusercontent.com, raw.github.com, gist raw, and commit/PR patch/diff pages.
 */
export function buildBrowsingRedirectRules(
  settings: AcceleratorSettings
): DnrRedirectRuleSpec[] {
  if (!settings.enabled || !settings.accelerateRawNavigation) {
    return []
  }

  const host = normalizeProxyHost(settings.activeDomain) || 'v4.gh-proxy.org'
  const basePrefix = `https://${host}/`

  return [
    {
      id: 1001,
      priority: 1,
      regexFilter: '^https://raw\\.githubusercontent\\.com/(.+)$',
      regexSubstitution: `${basePrefix}https://raw.githubusercontent.com/\\1`,
      resourceTypes: ['main_frame'],
    },
    {
      id: 1002,
      priority: 1,
      regexFilter: '^https://raw\\.github\\.com/(.+)$',
      regexSubstitution: `${basePrefix}https://raw.github.com/\\1`,
      resourceTypes: ['main_frame'],
    },
    {
      id: 1003,
      priority: 1,
      regexFilter: '^https://gist\\.githubusercontent\\.com/(.+/raw(?:/.*)?)$',
      regexSubstitution: `${basePrefix}https://gist.githubusercontent.com/\\1`,
      resourceTypes: ['main_frame'],
    },
    {
      id: 1004,
      priority: 1,
      regexFilter:
        '^https://github\\.com/([^/]+/[^/]+/(?:commit|pull)/[^/?#]+\\.(?:patch|diff))$',
      regexSubstitution: `${basePrefix}https://github.com/\\1`,
      resourceTypes: ['main_frame'],
    },
  ]
}

export const GITHUB_QUICK_EXAMPLES = [
  {
    label: 'Release 资产包',
    labelEn: 'Release Asset',
    url: 'https://github.com/AdguardTeam/AdGuardHome/releases/download/v0.107.43/AdGuardHome_linux_amd64.tar.gz',
    suggestedMode: 'raw' as GitHubOutputMode,
  },
  {
    label: '分支源码 (Zip)',
    labelEn: 'Source Zip',
    url: 'https://github.com/facebook/react/archive/refs/heads/main.zip',
    suggestedMode: 'raw' as GitHubOutputMode,
  },
  {
    label: 'Raw 安装脚本',
    labelEn: 'Raw Script',
    url: 'https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh',
    suggestedMode: 'curl' as GitHubOutputMode,
  },
  {
    label: 'Git 仓库克隆',
    labelEn: 'Git Clone',
    url: 'https://github.com/torvalds/linux.git',
    suggestedMode: 'git_clone' as GitHubOutputMode,
  },
  {
    label: '仓库 Releases 解析',
    labelEn: 'Repo Releases',
    url: 'https://github.com/cli/cli/releases',
    suggestedMode: 'raw' as GitHubOutputMode,
  },
]

export const DOCKER_QUICK_EXAMPLES = [
  'nginx:latest',
  'redis:alpine',
  'node:20-alpine',
  'ubuntu:22.04',
  'ghcr.io/openfaas/queue-worker',
  'registry.k8s.io/kube-apiserver:v1.30.0',
]
