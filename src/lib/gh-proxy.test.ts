import { describe, expect, it } from 'vitest'
import {
  buildBrowsingRedirectRules,
  buildDockerCommand,
  buildGitGlobalConfigCommands,
  buildGitHubCommand,
  buildProxyUrl,
  buildRepoWebBoostUrl,
  DEFAULT_ACCELERATOR_SETTINGS,
  detectGitHubRepoVisibility,
  extractTargetGitHubUrl,
  getAllProxyNodes,
  normalizeDockerImage,
  normalizeGitHubTargetForProxy,
  normalizeProxyHost,
  parseGitHubResource,
  PRESET_PROXY_NODES,
  shouldAcceleratePageImageUrl,
  shouldInterceptDownloadUrl,
} from './gh-proxy'

describe('GH-Proxy nodes and host normalization', () => {
  it('includes all four official preset domains', () => {
    const hosts = PRESET_PROXY_NODES.map((n) => n.host)
    expect(hosts).toContain('gh-proxy.com')
    expect(hosts).toContain('v4.gh-proxy.org')
    expect(hosts).toContain('v6.gh-proxy.org')
    expect(hosts).toContain('gh-proxy.org')
  })

  it('normalizes and deduplicates custom domains', () => {
    expect(normalizeProxyHost('https://My-Mirror.Example.com/path/')).toBe(
      'my-mirror.example.com'
    )
    const all = getAllProxyNodes([
      'https://v4.gh-proxy.org/',
      'https://custom.mirror.dev/',
    ])
    expect(all.filter((n) => n.host === 'v4.gh-proxy.org')).toHaveLength(1)
    expect(all.some((n) => n.host === 'custom.mirror.dev' && n.custom)).toBe(
      true
    )
  })
})

describe('GitHub resource parsing and stripping', () => {
  it('extracts target URL from full CLI commands and existing proxy prefixes', () => {
    expect(
      extractTargetGitHubUrl(
        'git clone https://v4.gh-proxy.org/https://github.com/torvalds/linux.git'
      )
    ).toBe('https://github.com/torvalds/linux.git')

    expect(
      extractTargetGitHubUrl(
        'curl -LO https://gh-proxy.org/token/ghp_secret123/https://github.com/me/priv/releases/download/v1.0/app.zip'
      )
    ).toBe('https://github.com/me/priv/releases/download/v1.0/app.zip')

    expect(extractTargetGitHubUrl('xu756/loomdeck')).toBe(
      'https://github.com/xu756/loomdeck'
    )
  })

  it('classifies all major GitHub resource categories', () => {
    expect(
      parseGitHubResource(
        'https://github.com/AdguardTeam/AdGuardHome/releases/download/v1/a.tar.gz'
      ).category
    ).toBe('release_asset')
    expect(
      parseGitHubResource(
        'https://github.com/facebook/react/archive/refs/heads/main.zip'
      ).category
    ).toBe('source_archive')
    expect(
      parseGitHubResource(
        'https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh'
      ).category
    ).toBe('raw_file')
    expect(
      parseGitHubResource(
        'https://github.com/v2fly/fhs-install-v2ray/blob/master/install-release.sh'
      ).category
    ).toBe('blob_file')
    expect(
      parseGitHubResource(
        'https://github.com/a/b/actions/runs/123/artifacts/456'
      ).category
    ).toBe('actions_artifact')
    expect(
      parseGitHubResource('https://github.com/torvalds/linux.git').category
    ).toBe('git_repo')
    expect(
      parseGitHubResource('https://github.com/a/b/pull/12.patch').category
    ).toBe('patch_or_feed')
    expect(
      parseGitHubResource(
        'https://gist.githubusercontent.com/octocat/1/raw/a.txt'
      ).category
    ).toBe('gist')
    expect(parseGitHubResource('https://gh.io/copilot-install').category).toBe(
      'short_link'
    )
    expect(
      parseGitHubResource(
        'https://api.github.com/repos/cli/cli/releases/latest'
      ).category
    ).toBe('api')
  })
})

describe('Private repository token modes & command builders', () => {
  const repoResource = parseGitHubResource(
    'https://github.com/alice/private-app'
  )
  const rawResource = parseGitHubResource(
    'https://raw.githubusercontent.com/alice/private-app/main/config.yaml'
  )

  it('supports path_prefix, proxy_auth, target_auth, header, and native token modes', () => {
    expect(
      buildProxyUrl({
        domain: 'v4.gh-proxy.org',
        targetUrl: rawResource.canonicalUrl,
        token: 'ghp_abc',
        useToken: true,
        tokenMode: 'path_prefix',
      })
    ).toBe(
      'https://v4.gh-proxy.org/token/ghp_abc/https://raw.githubusercontent.com/alice/private-app/main/config.yaml'
    )

    expect(
      buildGitHubCommand({
        domain: 'gh-proxy.org',
        resource: repoResource,
        mode: 'git_clone',
        token: 'ghp_abc',
        useToken: true,
        tokenMode: 'proxy_auth',
      })
    ).toBe(
      'git clone https://oauth2:ghp_abc@gh-proxy.org/https://github.com/alice/private-app.git'
    )

    expect(
      buildGitHubCommand({
        domain: 'gh-proxy.org',
        resource: repoResource,
        mode: 'git_clone',
        token: 'ghp_abc',
        useToken: true,
        tokenMode: 'target_auth',
      })
    ).toBe(
      'git clone https://gh-proxy.org/https://oauth2:ghp_abc@github.com/alice/private-app.git'
    )

    expect(
      buildGitHubCommand({
        domain: 'gh-proxy.org',
        resource: repoResource,
        mode: 'git_clone',
        token: 'ghp_abc',
        useToken: true,
        tokenMode: 'header',
      })
    ).toBe(
      'git -c http.extraheader="Authorization: Bearer ghp_abc" clone https://gh-proxy.org/https://github.com/alice/private-app.git'
    )

    expect(
      buildGitHubCommand({
        domain: 'gh-proxy.org',
        resource: rawResource,
        mode: 'curl',
        token: 'ghp_abc',
        useToken: true,
        tokenMode: 'header',
      })
    ).toBe(
      'curl -fSL -H "Authorization: Bearer ghp_abc" -O "https://gh-proxy.org/https://raw.githubusercontent.com/alice/private-app/main/config.yaml"'
    )
  })

  it('builds Git global insteadOf config commands', () => {
    const cmds = buildGitGlobalConfigCommands('v4.gh-proxy.org')
    expect(cmds.enable).toBe(
      'git config --global url."https://v4.gh-proxy.org/https://github.com/".insteadOf "https://github.com/"'
    )
    expect(cmds.disable).toBe(
      'git config --global --unset url."https://v4.gh-proxy.org/https://github.com/".insteadOf'
    )
  })
})

describe('Download interception loop prevention', () => {
  it('intercepts direct GitHub downloadable resources only', () => {
    expect(
      shouldInterceptDownloadUrl(
        'https://github.com/a/b/releases/download/v1.0/app.zip'
      )
    ).toBe(true)
    expect(
      shouldInterceptDownloadUrl(
        'https://github.com/a/b/archive/refs/heads/main.zip'
      )
    ).toBe(true)
    expect(
      shouldInterceptDownloadUrl(
        'https://codeload.github.com/a/b/zip/refs/heads/main'
      )
    ).toBe(true)
    expect(
      shouldInterceptDownloadUrl(
        'https://raw.githubusercontent.com/a/b/main/install.sh'
      )
    ).toBe(true)
    expect(
      shouldInterceptDownloadUrl(
        'https://github.com/a/b/actions/runs/10/artifacts/20'
      )
    ).toBe(true)
  })

  it('does not intercept normal GitHub HTML pages or already-proxied URLs', () => {
    expect(
      shouldInterceptDownloadUrl('https://github.com/xu756/loomdeck')
    ).toBe(false)
    expect(
      shouldInterceptDownloadUrl('https://github.com/xu756/loomdeck/issues/1')
    ).toBe(false)
    expect(
      shouldInterceptDownloadUrl(
        'https://v4.gh-proxy.org/https://github.com/a/b/releases/download/v1/x.zip'
      )
    ).toBe(false)
    expect(
      shouldInterceptDownloadUrl(
        'https://my-custom.proxy.dev/https://github.com/a/b/releases/download/v1/x.zip',
        ['my-custom.proxy.dev']
      )
    ).toBe(false)
  })
})

describe('Docker registry mirror accelerator', () => {
  it('strips command wrappers and existing proxy prefixes cleanly', () => {
    expect(normalizeDockerImage('docker pull nginx:latest')).toBe(
      'nginx:latest'
    )
    expect(
      normalizeDockerImage(
        'podman pull gh-proxy.org/docker/ghcr.io/owner/app:v2'
      )
    ).toBe('ghcr.io/owner/app:v2')
    expect(normalizeDockerImage('FROM node:20-alpine AS builder')).toBe(
      'node:20-alpine'
    )
    expect(
      normalizeDockerImage('image: registry.k8s.io/kube-apiserver:v1.30.0')
    ).toBe('registry.k8s.io/kube-apiserver:v1.30.0')
  })

  it('generates commands for pull, Dockerfile, Compose, and K8s', () => {
    expect(
      buildDockerCommand('v4.gh-proxy.org', 'nginx:latest', 'docker_pull')
    ).toBe('docker pull v4.gh-proxy.org/docker/nginx:latest')
    expect(
      buildDockerCommand('v6.gh-proxy.org', 'ghcr.io/org/svc:1', 'podman_pull')
    ).toBe('podman pull v6.gh-proxy.org/docker/ghcr.io/org/svc:1')
    expect(
      buildDockerCommand('gh-proxy.org', 'node:20-alpine', 'dockerfile')
    ).toBe('FROM gh-proxy.org/docker/node:20-alpine')
    expect(buildDockerCommand('gh-proxy.com', 'redis:alpine', 'compose')).toBe(
      'image: gh-proxy.com/docker/redis:alpine'
    )
  })
})

describe('GitHub browsing acceleration helpers', () => {
  it('identifies GitHub avatar, README raw, and opengraph images without looping', () => {
    expect(
      shouldAcceleratePageImageUrl(
        'https://avatars.githubusercontent.com/u/9919?v=4'
      )
    ).toBe(true)
    expect(
      shouldAcceleratePageImageUrl(
        'https://raw.githubusercontent.com/xu756/loomdeck/main/logo.png'
      )
    ).toBe(true)
    expect(
      shouldAcceleratePageImageUrl(
        'https://opengraph.githubassets.com/1/xu756/loomdeck'
      )
    ).toBe(true)
    expect(
      shouldAcceleratePageImageUrl(
        'https://github.com/xu756/loomdeck/blob/main/a.png?raw=true'
      )
    ).toBe(true)
    expect(
      shouldAcceleratePageImageUrl('https://github.com/xu756/loomdeck')
    ).toBe(false)
    expect(
      shouldAcceleratePageImageUrl(
        'https://v4.gh-proxy.org/https://avatars.githubusercontent.com/u/1'
      )
    ).toBe(false)
  })

  it('builds repo web-parser URL on gh-proxy.com and DNR main_frame redirect rules', () => {
    expect(buildRepoWebBoostUrl('xu756', 'loomdeck')).toBe(
      'https://gh-proxy.com/https://github.com/xu756/loomdeck'
    )
    expect(buildRepoWebBoostUrl('cli', 'cli', 'releases')).toBe(
      'https://gh-proxy.com/https://github.com/cli/cli/releases'
    )

    const rules = buildBrowsingRedirectRules({
      ...DEFAULT_ACCELERATOR_SETTINGS,
      activeDomain: 'v6.gh-proxy.org',
    })
    expect(rules).toHaveLength(4)
    expect(rules[0].regexSubstitution).toBe(
      'https://v6.gh-proxy.org/https://raw.githubusercontent.com/\\1'
    )

    expect(
      buildBrowsingRedirectRules({
        ...DEFAULT_ACCELERATOR_SETTINGS,
        accelerateRawNavigation: false,
      })
    ).toEqual([])
  })
})

describe('Private repo raw file URL normalization & visibility detection', () => {
  it('rewrites github.com /raw/refs/heads/... and /raw/... to /blob/... for GH-Proxy token modes', () => {
    const rawRefsUrl =
      'https://github.com/xu756/blog/raw/refs/heads/main/package.json'
    expect(normalizeGitHubTargetForProxy(rawRefsUrl)).toBe(
      'https://github.com/xu756/blog/blob/main/package.json'
    )

    expect(
      buildProxyUrl({
        domain: 'v4.gh-proxy.org',
        targetUrl: rawRefsUrl,
        token: 'ghp_test123',
        useToken: true,
        tokenMode: 'path_prefix',
      })
    ).toBe(
      'https://v4.gh-proxy.org/token/ghp_test123/https://github.com/xu756/blog/blob/main/package.json'
    )

    expect(
      buildProxyUrl({
        domain: 'v4.gh-proxy.org',
        targetUrl: rawRefsUrl,
        token: 'ghp_test123',
        useToken: true,
        tokenMode: 'target_auth',
      })
    ).toBe(
      'https://v4.gh-proxy.org/https://oauth2:ghp_test123@github.com/xu756/blog/blob/main/package.json'
    )

    // Tags and plain /raw/ also rewrite cleanly to /blob/
    expect(
      normalizeGitHubTargetForProxy(
        'https://github.com/xu756/blog/raw/refs/tags/v1.0/config.yaml'
      )
    ).toBe('https://github.com/xu756/blog/blob/v1.0/config.yaml')
    expect(
      normalizeGitHubTargetForProxy(
        'https://github.com/xu756/blog/raw/main/config.yaml'
      )
    ).toBe('https://github.com/xu756/blog/blob/main/config.yaml')

    // raw.githubusercontent.com /refs/heads/ stripped to clean branch path
    expect(
      normalizeGitHubTargetForProxy(
        'https://raw.githubusercontent.com/xu756/blog/refs/heads/main/config.yaml'
      )
    ).toBe('https://raw.githubusercontent.com/xu756/blog/main/config.yaml')

    // Source archives (/archive/refs/heads/) must stay untouched
    expect(
      normalizeGitHubTargetForProxy(
        'https://github.com/xu756/blog/archive/refs/heads/main.zip'
      )
    ).toBe('https://github.com/xu756/blog/archive/refs/heads/main.zip')
  })

  it('detects private/public repo visibility across React embeddedData, badges, lock icons, and meta tags', () => {
    const makeMockDoc = (config: {
      selectors?: Record<string, { textContent?: string; attrs?: Record<string, string>; matches?: string[] } | null>
      selectorAll?: Record<string, Array<{ textContent?: string; attrs?: Record<string, string>; matches?: string[] }>>
    }) => {
      const wrap = (node: { textContent?: string; attrs?: Record<string, string>; matches?: string[] }) => ({
        textContent: node.textContent ?? '',
        getAttribute: (name: string) => node.attrs?.[name] ?? null,
        matches: (sel: string) => (node.matches ?? []).some((m) => sel.includes(m)),
        querySelectorAll: (sel: string) =>
          (config.selectorAll?.[sel] ?? []).map(wrap),
      })

      return {
        querySelector: (sel: string) => {
          const hit = config.selectors?.[sel]
          return hit ? (wrap(hit) as unknown as Element) : null
        },
        querySelectorAll: (sel: string) =>
          (config.selectorAll?.[sel] ?? []).map(wrap) as unknown as NodeListOf<Element>,
      }
    }

    // 1. Modern React /blob page with embeddedData isPrivate: true
    const reactPrivateDoc = makeMockDoc({
      selectorAll: {
        'script[data-target="react-app.embeddedData"], react-app script[type="application/json"]':
          [
            {
              textContent: JSON.stringify({
                payload: {
                  repo: {
                    ownerLogin: 'xu756',
                    name: 'blog',
                    isPrivate: true,
                    public: false,
                  },
                },
              }),
            },
          ],
      },
    })
    expect(
      detectGitHubRepoVisibility(reactPrivateDoc, {
        owner: 'xu756',
        repo: 'blog',
      })
    ).toBe('private')

    // 2. Classic repo header lock icon
    const lockIconDoc = makeMockDoc({
      selectors: {
        '#repo-title-component svg.octicon-lock': {},
      },
    })
    expect(
      detectGitHubRepoVisibility(lockIconDoc, { owner: 'xu756', repo: 'blog' })
    ).toBe('private')

    // 3. Octolytics meta tag matching current NWO
    const metaPrivateDoc = makeMockDoc({
      selectors: {
        'meta[name="octolytics-dimension-repository_public"]': {
          attrs: { content: 'false' },
        },
        'meta[name="octolytics-dimension-repository_nwo"]': {
          attrs: { content: 'xu756/blog' },
        },
      },
    })
    expect(
      detectGitHubRepoVisibility(metaPrivateDoc, {
        owner: 'xu756',
        repo: 'blog',
      })
    ).toBe('private')

    // 4. Stale octolytics meta tag from another repo must NOT mark current repo private
    expect(
      detectGitHubRepoVisibility(metaPrivateDoc, {
        owner: 'xu756',
        repo: 'loomdeck',
      })
    ).toBe('unknown')

    // 5. Explicit Public visibility badge
    const publicBadgeDoc = makeMockDoc({
      selectors: {
        '[data-testid="repository-visibility-label"]': {
          textContent: 'Public',
        },
      },
    })
    expect(
      detectGitHubRepoVisibility(publicBadgeDoc, {
        owner: 'xu756',
        repo: 'loomdeck',
      })
    ).toBe('public')
  })
})

