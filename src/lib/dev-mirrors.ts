import { buildDockerCommand, normalizeProxyHost } from './gh-proxy'

export type HuggingFaceOutputMode = 'mirror_url' | 'hf_cli' | 'git_clone' | 'wget'

export interface ParsedHuggingFaceResource {
  valid: boolean
  kind: 'model' | 'dataset' | 'space' | 'file'
  repoId: string
  filePath?: string
  canonicalUrl: string
}

export const HF_PRESET_MIRRORS = [
  { host: 'hf-mirror.com', label: 'HF-Mirror（公益镜像）' },
  { host: 'huggingface.co', label: 'Hugging Face 官方源' },
] as const

export const HF_QUICK_EXAMPLES = [
  { label: 'Qwen2.5-7B-Instruct', value: 'Qwen/Qwen2.5-7B-Instruct' },
  { label: 'DeepSeek-R1', value: 'deepseek-ai/DeepSeek-R1' },
  { label: 'Llama-3.1-8B', value: 'meta-llama/Llama-3.1-8B-Instruct' },
  { label: 'bge-m3 向量模型', value: 'BAAI/bge-m3' },
  { label: 'GSM8K 数据集', value: 'datasets/openai/gsm8k' },
] as const

export const RESEARCH_DOCKER_EXAMPLES = [
  'pytorch/pytorch:2.5.1-cuda12.4-cudnn9-runtime',
  'nvidia/cuda:12.4.1-devel-ubuntu22.04',
  'vllm/vllm-openai:latest',
  'ollama/ollama:latest',
  'jupyter/scipy-notebook:latest',
  'ghcr.io/open-webui/open-webui:main',
] as const

export function parseHuggingFaceResource(
  rawInput: string
): ParsedHuggingFaceResource {
  const trimmed = rawInput.trim()
  if (!trimmed) {
    return { valid: false, kind: 'model', repoId: '', canonicalUrl: '' }
  }

  let pathStr = trimmed
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      const host = parsed.hostname.toLowerCase()
      if (host !== 'huggingface.co' && host !== 'hf-mirror.com') {
        return { valid: false, kind: 'model', repoId: '', canonicalUrl: '' }
      }
      pathStr = parsed.pathname.replace(/^\/+/, '')
    } catch {
      return { valid: false, kind: 'model', repoId: '', canonicalUrl: '' }
    }
  } else {
    pathStr = trimmed
      .replace(/^(?:huggingface\.co|hf-mirror\.com)\//i, '')
      .replace(/^\/+/, '')
  }

  const parts = pathStr.split('/').filter(Boolean)
  if (parts.length < 2) {
    return { valid: false, kind: 'model', repoId: '', canonicalUrl: '' }
  }

  let kind: ParsedHuggingFaceResource['kind'] = 'model'
  let offset = 0
  if (parts[0] === 'datasets' && parts.length >= 3) {
    kind = 'dataset'
    offset = 1
  } else if (parts[0] === 'spaces' && parts.length >= 3) {
    kind = 'space'
    offset = 1
  }

  const owner = parts[offset]
  const repo = parts[offset + 1]
  if (!owner || !repo) {
    return { valid: false, kind: 'model', repoId: '', canonicalUrl: '' }
  }
  const repoId = `${owner}/${repo}`
  const rest = parts.slice(offset + 2)

  let filePath: string | undefined
  if (
    rest.length >= 3 &&
    (rest[0] === 'blob' || rest[0] === 'resolve' || rest[0] === 'raw')
  ) {
    kind = 'file'
    filePath = rest.slice(2).join('/')
  }

  const prefix =
    kind === 'dataset' ? 'datasets/' : kind === 'space' ? 'spaces/' : ''
  const canonicalUrl =
    kind === 'file' && filePath
      ? `https://huggingface.co/${repoId}/resolve/main/${filePath}`
      : `https://huggingface.co/${prefix}${repoId}`

  return {
    valid: true,
    kind,
    repoId,
    filePath,
    canonicalUrl,
  }
}

export function buildHuggingFaceCommand(params: {
  mirrorHost: string
  resource: ParsedHuggingFaceResource
  mode: HuggingFaceOutputMode
}): string {
  if (!params.resource.valid) return ''
  const host = normalizeProxyHost(params.mirrorHost) || 'hf-mirror.com'
  const endpoint = `https://${host}`
  const { kind, repoId, filePath } = params.resource

  const mirrorUrl =
    kind === 'file' && filePath
      ? `${endpoint}/${repoId}/resolve/main/${filePath}`
      : kind === 'dataset'
        ? `${endpoint}/datasets/${repoId}`
        : kind === 'space'
          ? `${endpoint}/spaces/${repoId}`
          : `${endpoint}/${repoId}`

  switch (params.mode) {
    case 'mirror_url':
      return mirrorUrl
    case 'hf_cli': {
      const typeFlag = kind === 'dataset' ? ' --repo-type dataset' : ''
      const filePart = filePath ? ` ${filePath}` : ''
      const localDir = repoId.split('/').at(-1) || 'model'
      return `HF_ENDPOINT=${endpoint} huggingface-cli download${typeFlag} --resume-download ${repoId}${filePart} --local-dir ./${localDir}`
    }
    case 'git_clone': {
      const gitPrefix =
        kind === 'dataset' ? 'datasets/' : kind === 'space' ? 'spaces/' : ''
      return `GIT_LFS_SKIP_SMUDGE=0 git clone ${endpoint}/${gitPrefix}${repoId}.git`
    }
    case 'wget':
      return `wget -c "${mirrorUrl}"`
    default:
      return mirrorUrl
  }
}

/**
 * 批量改写 Dockerfile / docker-compose.yml 中的 FROM / image 行，替换为加速镜像
 */
export function rewriteDockerManifest(
  rawText: string,
  domain: string,
  customDomains: string[] = []
): { output: string; replacedCount: number } {
  let replacedCount = 0
  const lines = rawText.split('\n').map((line) => {
    const fromMatch = line.match(/^(\s*FROM\s+(?:--platform=\S+\s+)?)([^\s#]+)(.*)$/i)
    if (fromMatch) {
      const [, prefix, image, suffix] = fromMatch
      if (image.toLowerCase() === 'scratch' || image.startsWith('$')) return line
      const mirrored = buildDockerCommand(domain, image, 'image', customDomains)
      if (mirrored && mirrored !== image) {
        replacedCount += 1
        return `${prefix}${mirrored}${suffix}`
      }
      return line
    }

    const imgMatch = line.match(/^(\s*image\s*:\s*['"]?)([^'"\s#]+)(['"]?.*)$/i)
    if (imgMatch) {
      const [, prefix, image, suffix] = imgMatch
      if (image.startsWith('$')) return line
      const mirrored = buildDockerCommand(domain, image, 'image', customDomains)
      if (mirrored && mirrored !== image) {
        replacedCount += 1
        return `${prefix}${mirrored}${suffix}`
      }
    }
    return line
  })

  return { output: lines.join('\n'), replacedCount }
}

export function buildDockerDaemonJson(domain: string): string {
  const host = normalizeProxyHost(domain) || 'v4.gh-proxy.org'
  return JSON.stringify(
    {
      'registry-mirrors': [`https://${host}/docker`],
    },
    null,
    2
  )
}

export type MirrorProviderId = 'tuna' | 'ustc' | 'aliyun'

export interface PackageMirrorSnippet {
  id: string
  tool: string
  category: 'python' | 'node' | 'systems'
  label: string
  command: string
}

export function getPackageMirrorSnippets(
  provider: MirrorProviderId
): PackageMirrorSnippet[] {
  const pypi =
    provider === 'tuna'
      ? 'https://pypi.tuna.tsinghua.edu.cn/simple'
      : provider === 'ustc'
        ? 'https://pypi.mirrors.ustc.edu.cn/simple'
        : 'https://mirrors.aliyun.com/pypi/simple/'

  const condaBase =
    provider === 'tuna'
      ? 'https://mirrors.tuna.tsinghua.edu.cn/anaconda'
      : provider === 'ustc'
        ? 'https://mirrors.ustc.edu.cn/anaconda'
        : 'https://mirrors.aliyun.com/anaconda'

  const npm =
    provider === 'aliyun'
      ? 'https://registry.npmmirror.com'
      : provider === 'tuna'
        ? 'https://registry.npmmirror.com'
        : 'https://npmreg.proxy.ustclug.org/'

  const goProxy =
    provider === 'aliyun'
      ? 'https://mirrors.aliyun.com/goproxy/,direct'
      : 'https://goproxy.cn,direct'

  const cargoSparse =
    provider === 'ustc'
      ? 'sparse+https://mirrors.ustc.edu.cn/crates.io-index/'
      : 'sparse+https://mirrors.tuna.tsinghua.edu.cn/crates.io-index/'

  return [
    {
      id: 'pip-global',
      tool: 'pip',
      category: 'python',
      label: 'pip 全局换源',
      command: `pip config set global.index-url ${pypi}`,
    },
    {
      id: 'uv-env',
      tool: 'uv',
      category: 'python',
      label: 'uv 加速环境变量',
      command: `export UV_DEFAULT_INDEX="${pypi}"`,
    },
    {
      id: 'conda-channels',
      tool: 'conda',
      category: 'python',
      label: 'Conda 清华/中科大源（.condarc）',
      command: `conda config --add channels ${condaBase}/pkgs/main && conda config --add channels ${condaBase}/cloud/conda-forge && conda config --set show_channel_urls yes`,
    },
    {
      id: 'npm-reg',
      tool: 'npm / pnpm',
      category: 'node',
      label: 'npm / pnpm 镜像源',
      command: `npm config set registry ${npm}`,
    },
    {
      id: 'bun-reg',
      tool: 'bun',
      category: 'node',
      label: 'Bun 临时指定镜像源',
      command: `bun install --registry=${npm}`,
    },
    {
      id: 'go-proxy',
      tool: 'Go',
      category: 'systems',
      label: 'GOPROXY 模块加速',
      command: `go env -w GOPROXY=${goProxy}`,
    },
    {
      id: 'cargo-sparse',
      tool: 'Rust Cargo',
      category: 'systems',
      label: 'Cargo Sparse 镜像（~/.cargo/config.toml）',
      command: `printf '[source.crates-io]\\nreplace-with = "mirror"\\n[source.mirror]\\nregistry = "${cargoSparse}"\\n' >> ~/.cargo/config.toml`,
    },
  ]
}
