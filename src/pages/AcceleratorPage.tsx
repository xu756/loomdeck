import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Activity,
  Box,
  Check,
  Clock,
  Cloud,
  Container,
  Copy,
  ExternalLink,
  GitBranch,
  KeyRound,
  Package,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import {
  useAcceleratorHistoryQuery,
  useAcceleratorSettingsQuery,
  useSaveAcceleratorHistoryMutation,
  useSyncAccountQuery,
  useThemeSettingsQuery,
  useUpdateAcceleratorMutation,
} from '@/hooks/use-harbor-data'
import {
  DEFAULT_SYNC_ACCOUNT,
  DEFAULT_THEME_SETTINGS,
  openUrlsInTabs,
} from '@/lib/chrome-adapter'
import { fetchCloudProxyNodes } from '@/lib/cloud-sync'
import {
  buildDockerDaemonJson,
  buildHuggingFaceCommand,
  getPackageMirrorSnippets,
  HF_PRESET_MIRRORS,
  HF_QUICK_EXAMPLES,
  parseHuggingFaceResource,
  RESEARCH_DOCKER_EXAMPLES,
  rewriteDockerManifest,
  type HuggingFaceOutputMode,
  type MirrorProviderId,
} from '@/lib/dev-mirrors'
import {
  buildDockerCommand,
  buildGitGlobalConfigCommands,
  buildGitHubCommand,
  DEFAULT_ACCELERATOR_SETTINGS,
  DOCKER_QUICK_EXAMPLES,
  getAllProxyNodes,
  GITHUB_QUICK_EXAMPLES,
  parseGitHubResource,
} from '@/lib/gh-proxy'
import { t } from '@/lib/i18n'
import {
  measureAllProxyNodes,
  pickFastestNodeHost,
  type NodeLatencyResult,
} from '@/lib/node-latency'
import { cn, copyToClipboard, createId, formatRelativeTime } from '@/lib/utils'
import type {
  DockerOutputMode,
  GitHubOutputMode,
  PrivateTokenMode,
} from '@/types'

const CATEGORY_LABELS: Record<string, { zh: string; en: string }> = {
  repo_releases: { zh: '仓库主页 / Releases 解析', en: 'Repo / Releases' },
  release_asset: { zh: 'Release 资产包', en: 'Release Asset' },
  source_archive: { zh: '分支 / Tag 源码归档', en: 'Source Archive' },
  raw_file: { zh: 'Raw 原始文件', en: 'Raw File' },
  blob_file: { zh: '网页 Blob（自动转 Raw）', en: 'Blob (Auto Raw)' },
  actions_artifact: { zh: 'Actions 构建产物', en: 'Actions Artifact' },
  git_repo: { zh: 'Git 仓库协议', en: 'Git Repository' },
  patch_or_feed: { zh: '补丁 / Atom 订阅源', en: 'Patch / Atom Feed' },
  gist: { zh: 'Gist 代码片段', en: 'Gist' },
  short_link: { zh: 'gh.io 官方短链', en: 'gh.io Short Link' },
  api: { zh: 'GitHub REST API', en: 'GitHub REST API' },
  static_asset: { zh: '静态资产', en: 'Static Asset' },
  unknown: { zh: 'GitHub 链接', en: 'GitHub URL' },
}

export function AcceleratorPage() {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: config = DEFAULT_ACCELERATOR_SETTINGS } =
    useAcceleratorSettingsQuery()
  const { data: syncAccount = DEFAULT_SYNC_ACCOUNT } = useSyncAccountQuery()
  const { data: history = [] } = useAcceleratorHistoryQuery()
  const updateConfig = useUpdateAcceleratorMutation()
  const saveHistory = useSaveAcceleratorHistoryMutation()

  const [ghInput, setGhInput] = useState(GITHUB_QUICK_EXAMPLES[0].url)
  const [ghMode, setGhMode] = useState<GitHubOutputMode>('raw')
  const [useToken, setUseToken] = useState(false)
  const [tokenModeOverride, setTokenModeOverride] = useState<PrivateTokenMode>(
    config.tokenMode
  )

  const [dockerInput, setDockerInput] = useState('pytorch/pytorch:2.5.1-cuda12.4-cudnn9-runtime')
  const [dockerMode, setDockerMode] = useState<DockerOutputMode>('docker_pull')
  const [manifestInput, setManifestInput] = useState(
    'services:\n  trainer:\n    image: pytorch/pytorch:2.5.1-cuda12.4-cudnn9-runtime\n  cache:\n    image: redis:alpine'
  )

  const [hfInput, setHfInput] = useState<string>(HF_QUICK_EXAMPLES[0].value)
  const [hfMode, setHfMode] = useState<HuggingFaceOutputMode>('hf_cli')
  const [pkgProvider, setPkgProvider] = useState<MirrorProviderId>('tuna')
  const [syncingNodes, setSyncingNodes] = useState(false)

  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [testingNodes, setTestingNodes] = useState(false)
  const [latencies, setLatencies] = useState<Record<string, NodeLatencyResult>>(
    {}
  )

  const lang = theme.language
  const nodes = useMemo(
    () => getAllProxyNodes(config.customDomains),
    [config.customDomains]
  )
  const parsedHf = useMemo(() => parseHuggingFaceResource(hfInput), [hfInput])
  const rewrittenManifest = useMemo(
    () => rewriteDockerManifest(manifestInput, config.activeDomain, config.customDomains),
    [manifestInput, config.activeDomain, config.customDomains]
  )
  const daemonJson = useMemo(
    () => buildDockerDaemonJson(config.activeDomain),
    [config.activeDomain]
  )
  const pkgSnippets = useMemo(
    () => getPackageMirrorSnippets(pkgProvider),
    [pkgProvider]
  )

  const parsedGh = useMemo(
    () => parseGitHubResource(ghInput, config.customDomains),
    [ghInput, config.customDomains]
  )

  const gitGlobalCmds = useMemo(
    () => buildGitGlobalConfigCommands(config.activeDomain),
    [config.activeDomain]
  )

  const fastestHost = useMemo(() => pickFastestNodeHost(latencies), [latencies])

  const recordHistory = (
    kind: 'github' | 'docker' | 'huggingface',
    input: string,
    output: string,
    domain: string
  ) => {
    // Avoid recording plaintext private tokens into history
    if (config.githubToken && output.includes(config.githubToken)) return
    const deduped = history.filter((item) => item.output !== output)
    saveHistory.mutate([
      {
        id: createId('hist'),
        kind,
        input: input.trim(),
        output,
        domain,
        createdAt: Date.now(),
      },
      ...deduped,
    ])
  }

  const handleCopy = async (
    text: string,
    id: string,
    meta?: {
      kind: 'github' | 'docker' | 'huggingface'
      input: string
      domain: string
    }
  ) => {
    if (!text) return
    const ok = await copyToClipboard(text)
    if (ok) {
      setCopiedId(id)
      toast.success(t(lang, 'copied'))
      if (meta) recordHistory(meta.kind, meta.input, text, meta.domain)
      setTimeout(() => setCopiedId(null), 1500)
    }
  }

  const handleSyncCloudNodes = async () => {
    if (syncingNodes) return
    setSyncingNodes(true)
    try {
      const remote = await fetchCloudProxyNodes(syncAccount)
      if (remote.length === 0) {
        toast.info(lang === 'zh-CN' ? '未拉取到云端新节点' : 'No cloud nodes found')
        return
      }
      const ghHosts = remote
        .filter((n) => n.kind !== 'huggingface')
        .map((n) => n.host)
      const hfNode = remote.find((n) => n.kind === 'huggingface')
      const mergedCustom = Array.from(
        new Set([...config.customDomains, ...ghHosts])
      )
      updateConfig.mutate({
        ...config,
        customDomains: mergedCustom,
        ...(hfNode ? { hfMirrorDomain: hfNode.host } : {}),
      })
      toast.success(
        lang === 'zh-CN'
          ? `已同步 ${remote.length} 个云端加速节点`
          : `Synced ${remote.length} cloud proxy nodes`
      )
    } catch {
      toast.error(lang === 'zh-CN' ? '拉取云端节点失败' : 'Failed to fetch cloud nodes')
    } finally {
      setSyncingNodes(false)
    }
  }

  const handleTestAllNodes = async () => {
    setTestingNodes(true)
    try {
      const results = await measureAllProxyNodes(nodes)
      setLatencies(results)
      const fastest = pickFastestNodeHost(results)
      if (fastest && results[fastest]?.latencyMs !== null) {
        toast.success(
          lang === 'zh-CN'
            ? `测速完成，最快节点：${fastest} (${results[fastest].latencyMs}ms)`
            : `Latency test done — fastest: ${fastest} (${results[fastest].latencyMs}ms)`
        )
      } else {
        toast.info(
          lang === 'zh-CN' ? '测速完成，部分节点超时' : 'Latency test finished'
        )
      }
    } finally {
      setTestingNodes(false)
    }
  }

  const renderLatencyBadge = (host: string) => {
    const res = latencies[host]
    if (!res) return null
    if (res.latencyMs === null) {
      return (
        <Badge variant='outline' className='font-mono text-[10px]'>
          {lang === 'zh-CN' ? '超时' : 'Timeout'}
        </Badge>
      )
    }
    return (
      <Badge
        variant={
          res.status === 'fast'
            ? 'success'
            : res.status === 'medium'
              ? 'warning'
              : 'outline'
        }
        className='font-mono text-[10px]'
      >
        {res.latencyMs}ms
      </Badge>
    )
  }

  return (
    <div className='mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6'>
      <div className='flex flex-wrap items-end justify-between gap-4'>
        <div className='space-y-1'>
          <h1 className='text-2xl sm:text-3xl font-semibold tracking-tight text-foreground'>
            {t(lang, 'acceleratorTitle')}
          </h1>
          <p className='text-sm text-muted-foreground'>
            {lang === 'zh-CN'
              ? '面向开发者与科研人员的一站式 GitHub、Docker、Hugging Face 与包管理器加速工坊。'
              : 'Developer & researcher mirror hub for GitHub, Docker, Hugging Face & package managers.'}
          </p>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <Button
            variant='outline'
            size='sm'
            className='gap-1.5'
            disabled={syncingNodes}
            onClick={() => void handleSyncCloudNodes()}
          >
            <Cloud className='h-3.5 w-3.5' />
            <span>{lang === 'zh-CN' ? '拉取云端节点' : 'Sync nodes'}</span>
          </Button>
          <Button
            variant='outline'
            size='sm'
            className='gap-1.5'
            disabled={testingNodes}
            onClick={handleTestAllNodes}
          >
            <Activity
              className={cn(
                'h-3.5 w-3.5',
                testingNodes && 'animate-pulse text-primary'
              )}
            />
            <span>
              {testingNodes
                ? lang === 'zh-CN'
                  ? '测速中...'
                  : 'Testing...'
                : lang === 'zh-CN'
                  ? '节点测速'
                  : 'Test latency'}
            </span>
          </Button>
          {fastestHost && fastestHost !== config.activeDomain && (
            <Button
              size='sm'
              className='gap-1.5'
              onClick={() => {
                updateConfig.mutate({ ...config, activeDomain: fastestHost })
                toast.success(
                  lang === 'zh-CN'
                    ? `已切换至最快节点 ${fastestHost}`
                    : `Switched to fastest node ${fastestHost}`
                )
              }}
            >
              <Sparkles className='h-3.5 w-3.5' />
              <span>
                {lang === 'zh-CN' ? `切换最快 (${fastestHost})` : `Use fastest`}
              </span>
            </Button>
          )}
          <Button variant='outline' size='sm' render={<Link to='/settings' />}>
            {lang === 'zh-CN' ? '配置节点与 Token' : 'Nodes & PAT'}
          </Button>
        </div>
      </div>

      <Tabs defaultValue='github' className='space-y-5'>
        <TabsList className='grid w-full max-w-2xl grid-cols-4'>
          <TabsTrigger value='github'>
            <GitBranch className='h-3.5 w-3.5' />
            <span>{t(lang, 'githubTab')}</span>
          </TabsTrigger>
          <TabsTrigger value='docker'>
            <Container className='h-3.5 w-3.5' />
            <span>{t(lang, 'dockerTab')}</span>
          </TabsTrigger>
          <TabsTrigger value='huggingface'>
            <Box className='h-3.5 w-3.5' />
            <span>Hugging Face</span>
          </TabsTrigger>
          <TabsTrigger value='packages'>
            <Package className='h-3.5 w-3.5' />
            <span>{lang === 'zh-CN' ? '包管理镜像' : 'Pkg Mirrors'}</span>
          </TabsTrigger>
        </TabsList>

        {/* GitHub Resource Accelerator */}
        <TabsContent value='github' className='space-y-5'>
          <Card>
            <CardHeader className='pb-3'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div>
                  <CardTitle className='flex items-center gap-2'>
                    <Zap className='h-4 w-4 text-primary' />
                    <span>
                      {lang === 'zh-CN'
                        ? 'GitHub 全类型链接转换'
                        : 'GitHub URL Converter'}
                    </span>
                  </CardTitle>
                  <CardDescription className='mt-1'>
                    {lang === 'zh-CN'
                      ? '支持 Release 资产、源码归档、Raw/Blob、Actions 产物、Git Clone、Patch/Diff、Atom、Gist、gh.io 与 REST API。'
                      : 'Supports Releases, Source Archives, Raw/Blob, Actions Artifacts, Git Clone, Patch/Diff, Gist, gh.io & REST API.'}
                  </CardDescription>
                </div>
                {parsedGh.valid && (
                  <Badge variant='default'>
                    {lang === 'zh-CN'
                      ? CATEGORY_LABELS[parsedGh.category]?.zh
                      : CATEGORY_LABELS[parsedGh.category]?.en}
                  </Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className='space-y-4'>
              <div className='space-y-2.5'>
                <Input
                  value={ghInput}
                  onChange={(e) => setGhInput(e.target.value)}
                  placeholder={t(lang, 'githubInputPlaceholder')}
                  className='h-11 font-mono text-xs'
                />
                <div className='flex flex-wrap gap-1.5'>
                  <span className='self-center mr-1 text-[11px] text-muted-foreground'>
                    {lang === 'zh-CN' ? '快捷示例：' : 'Examples:'}
                  </span>
                  {GITHUB_QUICK_EXAMPLES.map((ex) => (
                    <button
                      key={ex.url}
                      type='button'
                      onClick={() => {
                        setGhInput(ex.url)
                        setGhMode(ex.suggestedMode)
                      }}
                      className='rounded-full border border-border/80 bg-background/70 px-2.5 py-0.5 text-[11px] text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer'
                    >
                      {lang === 'zh-CN' ? ex.label : ex.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/75 bg-muted/40 p-3'>
                <div className='flex flex-wrap items-center gap-1.5'>
                  {(
                    [
                      ['raw', lang === 'zh-CN' ? '原始链接' : 'Direct URL'],
                      ['git_clone', 'Git Clone'],
                      ['wget', 'Wget'],
                      ['curl', 'cURL'],
                    ] as const
                  ).map(([mode, label]) => (
                    <Button
                      key={mode}
                      type='button'
                      size='sm'
                      variant={ghMode === mode ? 'default' : 'outline'}
                      className='h-7 text-xs'
                      onClick={() => setGhMode(mode)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>

                <div className='flex flex-wrap items-center gap-3'>
                  <div className='flex items-center gap-2'>
                    <KeyRound className='h-3.5 w-3.5 text-muted-foreground' />
                    <Label htmlFor='accel-use-token' className='cursor-pointer'>
                      {t(lang, 'usePrivateToken')}
                    </Label>
                    <Switch
                      id='accel-use-token'
                      checked={useToken && Boolean(config.githubToken)}
                      disabled={!config.githubToken}
                      onCheckedChange={setUseToken}
                    />
                  </div>

                  {useToken && config.githubToken && (
                    <Select
                      value={tokenModeOverride}
                      onValueChange={(v) =>
                        setTokenModeOverride(v as PrivateTokenMode)
                      }
                    >
                      <SelectTrigger className='h-7 w-44 text-[11px]'>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value='path_prefix'>
                          {lang === 'zh-CN'
                            ? '路径前缀 /token/PAT/...'
                            : 'Path /token/PAT/...'}
                        </SelectItem>
                        <SelectItem value='proxy_auth'>
                          {lang === 'zh-CN'
                            ? '域名凭证 oauth2:PAT@proxy'
                            : 'Proxy auth oauth2:PAT@'}
                        </SelectItem>
                        <SelectItem value='target_auth'>
                          {lang === 'zh-CN'
                            ? '目标内嵌 oauth2:PAT@github'
                            : 'Target auth @github'}
                        </SelectItem>
                        <SelectItem value='header'>
                          {lang === 'zh-CN'
                            ? 'HTTP Header / extraheader'
                            : 'HTTP Header'}
                        </SelectItem>
                        <SelectItem value='native'>
                          {lang === 'zh-CN'
                            ? 'Git 原生交互凭证'
                            : 'Git native prompt'}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </div>

              {!config.githubToken && (
                <div className='flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-secondary/40 px-3.5 py-2.5 text-xs text-muted-foreground'>
                  <span className='flex items-center gap-1.5'>
                    <ShieldAlert className='h-3.5 w-3.5 shrink-0 text-primary' />
                    <span>{t(lang, 'tokenNotConfigured')}</span>
                  </span>
                  <Link
                    to='/settings'
                    className='font-medium text-primary hover:underline'
                  >
                    {lang === 'zh-CN' ? '去配置 →' : 'Configure →'}
                  </Link>
                </div>
              )}

              {parsedGh.valid ? (
                <div className='grid grid-cols-1 gap-3 md:grid-cols-2'>
                  {nodes.map((node) => {
                    const cmd = buildGitHubCommand({
                      domain: node.host,
                      resource: parsedGh,
                      mode: ghMode,
                      token: config.githubToken,
                      useToken: useToken && Boolean(config.githubToken),
                      tokenMode: tokenModeOverride,
                    })
                    const isDefault = config.activeDomain === node.host
                    const key = `gh-${node.host}`
                    return (
                      <div
                        key={node.host}
                        className={cn(
                          'flex flex-col justify-between gap-2.5 rounded-xl border bg-background/75 p-3.5 transition-all hover:border-primary/45',
                          isDefault
                            ? 'border-primary/60 ring-1 ring-primary/20'
                            : 'border-border/80'
                        )}
                      >
                        <div className='space-y-2'>
                          <div className='flex flex-wrap items-center justify-between gap-1.5'>
                            <div className='flex flex-wrap items-center gap-1.5 min-w-0'>
                              <span className='font-mono text-xs font-semibold text-foreground truncate'>
                                {node.host}
                              </span>
                              {node.badge && (
                                <Badge variant='default'>{node.badge}</Badge>
                              )}
                              {isDefault && (
                                <Badge variant='success'>
                                  {lang === 'zh-CN' ? '默认' : 'Active'}
                                </Badge>
                              )}
                              {renderLatencyBadge(node.host)}
                            </div>
                            {!isDefault && (
                              <button
                                type='button'
                                onClick={() => {
                                  updateConfig.mutate({
                                    ...config,
                                    activeDomain: node.host,
                                  })
                                  toast.success(
                                    lang === 'zh-CN'
                                      ? `已将默认加速域名切换为 ${node.host}`
                                      : `Active mirror switched to ${node.host}`
                                  )
                                }}
                                className='text-[11px] text-muted-foreground hover:text-primary cursor-pointer'
                              >
                                {lang === 'zh-CN' ? '设为默认' : 'Set default'}
                              </button>
                            )}
                          </div>

                          <code className='block break-all rounded-lg bg-muted/65 px-2.5 py-2 font-mono text-[11.5px] leading-relaxed text-foreground/90'>
                            {cmd}
                          </code>
                        </div>

                        <div className='flex items-center justify-between gap-2 pt-0.5'>
                          <span className='truncate text-[11px] text-muted-foreground'>
                            {node.label}
                          </span>
                          <div className='flex items-center gap-1.5 shrink-0'>
                            <Button
                              variant='outline'
                              size='sm'
                              className='h-7 px-2.5 text-xs'
                              onClick={() =>
                                handleCopy(cmd, key, {
                                  kind: 'github',
                                  input: ghInput,
                                  domain: node.host,
                                })
                              }
                            >
                              {copiedId === key ? (
                                <Check className='h-3.5 w-3.5 text-emerald-600' />
                              ) : (
                                <Copy className='h-3.5 w-3.5' />
                              )}
                              <span>
                                {copiedId === key
                                  ? t(lang, 'copied')
                                  : t(lang, 'copy')}
                              </span>
                            </Button>
                            {ghMode === 'raw' && (
                              <Button
                                variant='secondary'
                                size='sm'
                                className='h-7 px-2.5 text-xs'
                                onClick={() => openUrlsInTabs([cmd])}
                              >
                                <ExternalLink className='h-3.5 w-3.5' />
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className='rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground'>
                  {lang === 'zh-CN'
                    ? '请输入合法的 GitHub 资源链接（如 github.com、raw.githubusercontent.com、gist.github.com、api.github.com 等）。'
                    : 'Enter a valid GitHub resource URL.'}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Git Global insteadOf Card */}
          <Card>
            <CardHeader className='pb-3'>
              <CardTitle className='flex items-center gap-2'>
                <Terminal className='h-4 w-4 text-primary' />
                <span>
                  {lang === 'zh-CN'
                    ? 'Git 全局自动加速（insteadOf）'
                    : 'Git Global insteadOf'}
                </span>
              </CardTitle>
              <CardDescription>
                {lang === 'zh-CN'
                  ? `使用当前默认节点 ${config.activeDomain}，配置后原生 git clone 自动走加速。`
                  : `Uses your active mirror (${config.activeDomain}) so standard git clone commands accelerate automatically.`}
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-3'>
              <div className='space-y-1.5'>
                <div className='flex items-center justify-between'>
                  <Label>
                    {lang === 'zh-CN' ? '开启全局加速' : 'Enable global mirror'}
                  </Label>
                  <Button
                    variant='ghost'
                    size='sm'
                    className='h-7 px-2 text-xs'
                    onClick={() =>
                      handleCopy(gitGlobalCmds.enable, 'git-enable')
                    }
                  >
                    {copiedId === 'git-enable' ? (
                      <Check className='h-3.5 w-3.5 text-emerald-600' />
                    ) : (
                      <Copy className='h-3.5 w-3.5' />
                    )}
                    <span>{t(lang, 'copy')}</span>
                  </Button>
                </div>
                <code className='block overflow-x-auto rounded-lg bg-muted/65 px-3 py-2 font-mono text-xs'>
                  {gitGlobalCmds.enable}
                </code>
              </div>
              <Separator />
              <div className='space-y-1.5'>
                <div className='flex items-center justify-between'>
                  <Label>
                    {lang === 'zh-CN'
                      ? '取消全局加速'
                      : 'Disable global mirror'}
                  </Label>
                  <Button
                    variant='ghost'
                    size='sm'
                    className='h-7 px-2 text-xs'
                    onClick={() =>
                      handleCopy(gitGlobalCmds.disable, 'git-disable')
                    }
                  >
                    {copiedId === 'git-disable' ? (
                      <Check className='h-3.5 w-3.5 text-emerald-600' />
                    ) : (
                      <Copy className='h-3.5 w-3.5' />
                    )}
                    <span>{t(lang, 'copy')}</span>
                  </Button>
                </div>
                <code className='block overflow-x-auto rounded-lg bg-muted/65 px-3 py-2 font-mono text-xs'>
                  {gitGlobalCmds.disable}
                </code>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Docker Registry Accelerator */}
        <TabsContent value='docker' className='space-y-5'>
          <Card>
            <CardHeader className='pb-3'>
              <CardTitle className='flex items-center gap-2'>
                <Container className='h-4 w-4 text-primary' />
                <span>
                  {lang === 'zh-CN'
                    ? 'Docker / 容器镜像前缀加速'
                    : 'Docker & Container Mirror'}
                </span>
              </CardTitle>
              <CardDescription>
                {lang === 'zh-CN'
                  ? '支持 Docker Hub、GHCR、GCR、registry.k8s.io、Quay、MCR、NVCR、ECR Public 等主流注册表。'
                  : 'Prefix proxy for Docker Hub, GHCR, GCR, registry.k8s.io, Quay, MCR, NVCR & ECR Public.'}
              </CardDescription>
            </CardHeader>

            <CardContent className='space-y-4'>
              <div className='space-y-2.5'>
                <Input
                  value={dockerInput}
                  onChange={(e) => setDockerInput(e.target.value)}
                  placeholder={t(lang, 'dockerInputPlaceholder')}
                  className='h-11 font-mono text-xs'
                />
                <div className='flex flex-wrap gap-1.5'>
                  <span className='self-center mr-1 text-[11px] text-muted-foreground'>
                    {lang === 'zh-CN' ? '科研 & AI 镜像：' : 'AI / Research:'}
                  </span>
                  {RESEARCH_DOCKER_EXAMPLES.map((img) => (
                    <button
                      key={img}
                      type='button'
                      onClick={() => setDockerInput(img)}
                      className='rounded-full border border-primary/30 bg-primary/5 px-2.5 py-0.5 font-mono text-[11px] text-foreground/85 hover:border-primary/60 transition-colors cursor-pointer'
                    >
                      {img}
                    </button>
                  ))}
                </div>
                <div className='flex flex-wrap gap-1.5'>
                  <span className='self-center mr-1 text-[11px] text-muted-foreground'>
                    {lang === 'zh-CN' ? '常用基础镜像：' : 'Common:'}
                  </span>
                  {DOCKER_QUICK_EXAMPLES.map((img) => (
                    <button
                      key={img}
                      type='button'
                      onClick={() => setDockerInput(img)}
                      className='rounded-full border border-border/80 bg-background/70 px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer'
                    >
                      {img}
                    </button>
                  ))}
                </div>
              </div>

              <div className='flex flex-wrap gap-1.5 rounded-xl border border-border/75 bg-muted/40 p-3'>
                {(
                  [
                    ['docker_pull', 'docker pull'],
                    ['podman_pull', 'podman pull'],
                    ['image', lang === 'zh-CN' ? '原始镜像地址' : 'Image Ref'],
                    ['dockerfile', 'Dockerfile (FROM)'],
                    ['compose', 'Docker Compose'],
                    ['k8s', 'Kubernetes YAML'],
                  ] as const
                ).map(([mode, label]) => (
                  <Button
                    key={mode}
                    type='button'
                    size='sm'
                    variant={dockerMode === mode ? 'default' : 'outline'}
                    className='h-7 text-xs'
                    onClick={() => setDockerMode(mode)}
                  >
                    {label}
                  </Button>
                ))}
              </div>

              <div className='grid grid-cols-1 gap-3 md:grid-cols-2'>
                {nodes.map((node) => {
                  const cmd = buildDockerCommand(
                    node.host,
                    dockerInput,
                    dockerMode,
                    config.customDomains
                  )
                  if (!cmd) return null
                  const key = `docker-${node.host}`
                  return (
                    <div
                      key={node.host}
                      className='flex flex-col justify-between gap-2.5 rounded-xl border border-border/80 bg-background/75 p-3.5'
                    >
                      <div className='space-y-2'>
                        <div className='flex items-center justify-between gap-2'>
                          <div className='flex flex-wrap items-center gap-1.5'>
                            <span className='font-mono text-xs font-semibold'>
                              {node.host}
                            </span>
                            {node.badge && (
                              <Badge variant='default'>{node.badge}</Badge>
                            )}
                            {renderLatencyBadge(node.host)}
                          </div>
                          <Button
                            variant='outline'
                            size='sm'
                            className='h-7 px-2.5 text-xs'
                            onClick={() =>
                              handleCopy(cmd, key, {
                                kind: 'docker',
                                input: dockerInput,
                                domain: node.host,
                              })
                            }
                          >
                            {copiedId === key ? (
                              <Check className='h-3.5 w-3.5 text-emerald-600' />
                            ) : (
                              <Copy className='h-3.5 w-3.5' />
                            )}
                            <span>
                              {copiedId === key
                                ? t(lang, 'copied')
                                : t(lang, 'copy')}
                            </span>
                          </Button>
                        </div>
                        <code className='block break-all rounded-lg bg-muted/65 px-2.5 py-2 font-mono text-[11.5px] text-foreground/90'>
                          {cmd}
                        </code>
                      </div>
                      <span className='text-[11px] text-muted-foreground'>
                        {node.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          {/* Docker Compose / Dockerfile Batch Rewriter & daemon.json */}
          <div className='grid grid-cols-1 gap-5 lg:grid-cols-2'>
            <Card>
              <CardHeader className='pb-3'>
                <div className='flex items-center justify-between gap-2'>
                  <div>
                    <CardTitle className='text-sm'>
                      {lang === 'zh-CN'
                        ? 'Dockerfile / Compose 批量镜像改写'
                        : 'Batch Dockerfile / Compose Rewriter'}
                    </CardTitle>
                    <CardDescription className='text-xs'>
                      {lang === 'zh-CN'
                        ? `粘贴配置自动改写所有 FROM / image 行（已改写 ${rewrittenManifest.replacedCount} 处）`
                        : `Rewrites all FROM / image lines (${rewrittenManifest.replacedCount} replaced)`}
                    </CardDescription>
                  </div>
                  <Button
                    size='sm'
                    variant='outline'
                    className='h-7 text-xs'
                    onClick={() =>
                      handleCopy(rewrittenManifest.output, 'docker-batch')
                    }
                  >
                    {copiedId === 'docker-batch' ? (
                      <Check className='h-3.5 w-3.5 text-emerald-600' />
                    ) : (
                      <Copy className='h-3.5 w-3.5' />
                    )}
                    <span>{lang === 'zh-CN' ? '复制结果' : 'Copy'}</span>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className='space-y-2.5'>
                <Textarea
                  value={manifestInput}
                  onChange={(e) => setManifestInput(e.target.value)}
                  rows={5}
                  className='font-mono text-[11px]'
                />
                <pre className='max-h-40 overflow-auto rounded-lg bg-muted/65 p-2.5 font-mono text-[11px] text-foreground/90'>
                  {rewrittenManifest.output}
                </pre>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className='pb-3'>
                <div className='flex items-center justify-between gap-2'>
                  <div>
                    <CardTitle className='text-sm'>
                      /etc/docker/daemon.json
                    </CardTitle>
                    <CardDescription className='text-xs'>
                      {lang === 'zh-CN'
                        ? '实验室 GPU 服务器全局 Docker 镜像加速配置'
                        : 'Server-wide Docker registry mirror config'}
                    </CardDescription>
                  </div>
                  <Button
                    size='sm'
                    variant='outline'
                    className='h-7 text-xs'
                    onClick={() => handleCopy(daemonJson, 'docker-daemon')}
                  >
                    {copiedId === 'docker-daemon' ? (
                      <Check className='h-3.5 w-3.5 text-emerald-600' />
                    ) : (
                      <Copy className='h-3.5 w-3.5' />
                    )}
                    <span>{t(lang, 'copy')}</span>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className='space-y-2.5'>
                <pre className='overflow-auto rounded-lg bg-muted/65 p-3 font-mono text-xs text-foreground/90'>
                  {daemonJson}
                </pre>
                <p className='text-[11px] text-muted-foreground'>
                  {lang === 'zh-CN'
                    ? '写入 /etc/docker/daemon.json 后执行 sudo systemctl daemon-reload && sudo systemctl restart docker 生效。'
                    : 'Save to /etc/docker/daemon.json then restart docker daemon.'}
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Hugging Face Research Model & Dataset Mirror */}
        <TabsContent value='huggingface' className='space-y-5'>
          <Card>
            <CardHeader className='pb-3'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div>
                  <CardTitle className='flex items-center gap-2'>
                    <Box className='h-4 w-4 text-primary' />
                    <span>
                      {lang === 'zh-CN'
                        ? 'Hugging Face 模型与数据集加速'
                        : 'Hugging Face Model & Dataset Mirror'}
                    </span>
                  </CardTitle>
                  <CardDescription className='mt-1'>
                    {lang === 'zh-CN'
                      ? '输入模型/数据集名称（如 Qwen/Qwen2.5-7B-Instruct）或完整 URL，一键生成 HF-Mirror 断点续传命令。'
                      : 'Generate HF-Mirror URLs, huggingface-cli resume commands, and git-lfs clone commands.'}
                  </CardDescription>
                </div>
                {parsedHf.valid && (
                  <Badge variant='secondary' className='uppercase'>
                    {parsedHf.kind}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className='space-y-4'>
              <div className='space-y-2.5'>
                <Input
                  value={hfInput}
                  onChange={(e) => setHfInput(e.target.value)}
                  placeholder='Qwen/Qwen2.5-7B-Instruct 或 https://huggingface.co/...'
                  className='h-11 font-mono text-xs'
                />
                <div className='flex flex-wrap gap-1.5'>
                  <span className='self-center mr-1 text-[11px] text-muted-foreground'>
                    {lang === 'zh-CN' ? '热门科研模型/数据集：' : 'Examples:'}
                  </span>
                  {HF_QUICK_EXAMPLES.map((ex) => (
                    <button
                      key={ex.value}
                      type='button'
                      onClick={() => setHfInput(ex.value)}
                      className='rounded-full border border-border/80 bg-background/70 px-2.5 py-0.5 text-[11px] text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer'
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/75 bg-muted/40 p-3'>
                <div className='flex flex-wrap gap-1.5'>
                  {(
                    [
                      ['hf_cli', 'huggingface-cli（推荐断点续传）'],
                      ['mirror_url', '镜像主页 / 直链'],
                      ['git_clone', 'Git LFS Clone'],
                      ['wget', 'Wget'],
                    ] as const
                  ).map(([mode, label]) => (
                    <Button
                      key={mode}
                      type='button'
                      size='sm'
                      variant={hfMode === mode ? 'default' : 'outline'}
                      className='h-7 text-xs'
                      onClick={() => setHfMode(mode)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>

                <Select
                  value={config.hfMirrorDomain || 'hf-mirror.com'}
                  onValueChange={(v) =>
                    v && updateConfig.mutate({ ...config, hfMirrorDomain: v })
                  }
                >
                  <SelectTrigger className='h-7 w-48 text-xs'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {HF_PRESET_MIRRORS.map((m) => (
                      <SelectItem key={m.host} value={m.host}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {parsedHf.valid && (
                <div className='space-y-2.5 rounded-xl border border-border/80 bg-background/75 p-4'>
                  {(() => {
                    const mirrorHost = config.hfMirrorDomain || 'hf-mirror.com'
                    const cmd = buildHuggingFaceCommand({
                      mirrorHost,
                      resource: parsedHf,
                      mode: hfMode,
                    })
                    const mirrorUrl = buildHuggingFaceCommand({
                      mirrorHost,
                      resource: parsedHf,
                      mode: 'mirror_url',
                    })
                    return (
                      <>
                        <div className='flex items-center justify-between gap-2'>
                          <span className='font-mono text-xs font-semibold'>
                            {parsedHf.repoId}
                          </span>
                          <div className='flex gap-1.5'>
                            <Button
                              size='sm'
                              variant='outline'
                              className='h-7 gap-1 text-xs'
                              onClick={() => void openUrlsInTabs([mirrorUrl])}
                            >
                              <ExternalLink className='h-3.5 w-3.5' />
                              <span>镜像站打开</span>
                            </Button>
                            <Button
                              size='sm'
                              className='h-7 gap-1 text-xs'
                              onClick={() =>
                                handleCopy(cmd, 'hf-cmd', {
                                  kind: 'huggingface',
                                  input: hfInput,
                                  domain: mirrorHost,
                                })
                              }
                            >
                              {copiedId === 'hf-cmd' ? (
                                <Check className='h-3.5 w-3.5' />
                              ) : (
                                <Copy className='h-3.5 w-3.5' />
                              )}
                              <span>{t(lang, 'copy')}</span>
                            </Button>
                          </div>
                        </div>
                        <code className='block break-all rounded-lg bg-muted/65 px-3 py-2.5 font-mono text-xs text-foreground'>
                          {cmd}
                        </code>
                      </>
                    )
                  })()}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Developer & Research Package Manager Mirrors */}
        <TabsContent value='packages' className='space-y-5'>
          <Card>
            <CardHeader className='pb-3'>
              <div className='flex flex-wrap items-center justify-between gap-3'>
                <div>
                  <CardTitle className='flex items-center gap-2'>
                    <Package className='h-4 w-4 text-primary' />
                    <span>
                      {lang === 'zh-CN'
                        ? '科研与开发包管理器镜像速查'
                        : 'Package Manager Mirror Snippets'}
                    </span>
                  </CardTitle>
                  <CardDescription className='mt-1'>
                    {lang === 'zh-CN'
                      ? '涵盖 PyPI (pip / uv)、Conda、npm / Bun、Go 与 Rust Cargo，一键复制配置服务器环境。'
                      : 'One-click mirror setup commands for pip, uv, Conda, npm, Bun, Go & Rust Cargo.'}
                  </CardDescription>
                </div>
                <div className='flex gap-1.5'>
                  {(
                    [
                      ['tuna', '清华 TUNA'],
                      ['ustc', '中科大 USTC'],
                      ['aliyun', '阿里云'],
                    ] as const
                  ).map(([id, label]) => (
                    <Button
                      key={id}
                      size='sm'
                      variant={pkgProvider === id ? 'default' : 'outline'}
                      className='h-7 text-xs'
                      onClick={() => setPkgProvider(id)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className='grid grid-cols-1 gap-3 md:grid-cols-2'>
              {pkgSnippets.map((item) => (
                <div
                  key={item.id}
                  className='space-y-2 rounded-xl border border-border/80 bg-background/75 p-3.5'
                >
                  <div className='flex items-center justify-between gap-2'>
                    <div className='flex items-center gap-2'>
                      <Badge variant='secondary' className='font-mono text-[10px]'>
                        {item.tool}
                      </Badge>
                      <span className='text-xs font-medium'>{item.label}</span>
                    </div>
                    <Button
                      size='sm'
                      variant='ghost'
                      className='h-7 px-2 text-xs'
                      onClick={() => handleCopy(item.command, item.id)}
                    >
                      {copiedId === item.id ? (
                        <Check className='h-3.5 w-3.5 text-emerald-600' />
                      ) : (
                        <Copy className='h-3.5 w-3.5' />
                      )}
                    </Button>
                  </div>
                  <code className='block break-all rounded-lg bg-muted/65 px-2.5 py-2 font-mono text-[11px] text-foreground/90'>
                    {item.command}
                  </code>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Recent Conversion History */}
      {history.length > 0 && (
        <Card>
          <CardHeader className='pb-3'>
            <div className='flex items-center justify-between gap-2'>
              <CardTitle className='flex items-center gap-2 text-sm'>
                <Clock className='h-4 w-4 text-muted-foreground' />
                <span>
                  {lang === 'zh-CN' ? '最近加速记录' : 'Recent Conversions'}
                </span>
                <Badge variant='secondary' className='font-mono text-[10px]'>
                  {history.length}
                </Badge>
              </CardTitle>
              <Button
                variant='ghost'
                size='sm'
                className='h-7 px-2 text-xs text-muted-foreground hover:text-destructive'
                onClick={() => {
                  saveHistory.mutate([])
                  toast.success(
                    lang === 'zh-CN' ? '已清空记录' : 'History cleared'
                  )
                }}
              >
                <Trash2 className='h-3.5 w-3.5' />
                <span>{lang === 'zh-CN' ? '清空' : 'Clear'}</span>
              </Button>
            </div>
          </CardHeader>
          <CardContent className='space-y-1.5'>
            {history.map((item) => (
              <div
                key={item.id}
                className='flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/60 px-3 py-2 text-xs'
              >
                <div className='min-w-0 flex-1 space-y-0.5'>
                  <div className='flex items-center gap-1.5'>
                    <Badge variant='outline' className='h-4 px-1.5 text-[10px]'>
                      {item.kind === 'docker'
                        ? 'Docker'
                        : item.kind === 'huggingface'
                          ? 'HF'
                          : 'GitHub'}
                    </Badge>
                    <span className='font-mono text-[10px] text-muted-foreground'>
                      {item.domain}
                    </span>
                    <span className='text-[10px] text-muted-foreground'>
                      · {formatRelativeTime(item.createdAt, lang)}
                    </span>
                  </div>
                  <div className='truncate font-mono text-[11px] text-foreground/90'>
                    {item.output}
                  </div>
                </div>
                <Button
                  variant='ghost'
                  size='sm'
                  className='h-7 shrink-0 px-2 text-xs'
                  onClick={() => handleCopy(item.output, item.id)}
                >
                  {copiedId === item.id ? (
                    <Check className='h-3.5 w-3.5 text-emerald-600' />
                  ) : (
                    <Copy className='h-3.5 w-3.5' />
                  )}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
