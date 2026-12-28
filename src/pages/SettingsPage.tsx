import { useRef, useState } from 'react'
import {
  Activity,
  Cloud,
  Download,
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  KeyRound,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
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
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import {
  useAcceleratorSettingsQuery,
  useSearchSettingsQuery,
  useThemeSettingsQuery,
  useUpdateAcceleratorMutation,
  useUpdateSearchMutation,
  useUpdateThemeMutation,
} from '@/hooks/use-harbor-data'
import { buildWorkspaceBackup, restoreWorkspaceBackup } from '@/lib/backup'
import { DEFAULT_THEME_SETTINGS } from '@/lib/chrome-adapter'
import {
  DEFAULT_ACCELERATOR_SETTINGS,
  getAllProxyNodes,
  normalizeProxyHost,
} from '@/lib/gh-proxy'
import {
  measureAllProxyNodes,
  pickFastestNodeHost,
  type NodeLatencyResult,
} from '@/lib/node-latency'
import { DEFAULT_SEARCH_SETTINGS, SEARCH_ENGINES } from '@/lib/search-engines'
import { cn } from '@/lib/utils'
import { compressWallpaperFile, WALLPAPER_PRESETS } from '@/lib/wallpapers'
import type { PrivateTokenMode, SearchEngineId, ThemeId } from '@/types'

type SettingsSectionId = 'appearance' | 'search' | 'accelerator' | 'sync'

export function SettingsPage() {
  const queryClient = useQueryClient()
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: accel = DEFAULT_ACCELERATOR_SETTINGS } =
    useAcceleratorSettingsQuery()
  const { data: search = DEFAULT_SEARCH_SETTINGS } = useSearchSettingsQuery()

  const updateTheme = useUpdateThemeMutation()
  const updateAccel = useUpdateAcceleratorMutation()
  const updateSearch = useUpdateSearchMutation()

  const [section, setSection] = useState<SettingsSectionId>('appearance')
  const [showToken, setShowToken] = useState(false)
  const [customDomainInput, setCustomDomainInput] = useState('')
  const [testingNodes, setTestingNodes] = useState(false)
  const [latencyMap, setLatencyMap] = useState<
    Record<string, NodeLatencyResult>
  >({})
  const [bgUrlInput, setBgUrlInput] = useState(
    theme.backgroundImage.startsWith('data:') ? '' : theme.backgroundImage
  )
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null)
  const backupInputRef = useRef<HTMLInputElement | null>(null)

  const lang = theme.language
  const nodes = getAllProxyNodes(accel.customDomains)
  const fastestHost = pickFastestNodeHost(latencyMap)

  const patchAccel = (partial: Partial<typeof accel>) => {
    updateAccel.mutate({ ...accel, ...partial })
  }

  const patchTheme = (partial: Partial<typeof theme>) => {
    updateTheme.mutate({ ...theme, ...partial })
  }

  const patchSearch = (partial: Partial<typeof search>) => {
    updateSearch.mutate({ ...search, ...partial })
  }

  const handleTestNodes = async () => {
    if (testingNodes) return
    setTestingNodes(true)
    try {
      const results = await measureAllProxyNodes(nodes)
      setLatencyMap(results)
      const best = pickFastestNodeHost(results)
      if (best) {
        const ms = results[best]?.latencyMs
        toast.success(
          lang === 'zh-CN'
            ? `测速完成，最快节点：${best} (${ms} ms)`
            : `Speedtest done. Fastest: ${best} (${ms} ms)`
        )
      } else {
        toast.error(
          lang === 'zh-CN'
            ? '节点测速超时，请检查网络连接'
            : 'Node speedtest timed out'
        )
      }
    } finally {
      setTestingNodes(false)
    }
  }

  const handleAddCustomDomain = (e: React.FormEvent) => {
    e.preventDefault()
    const host = normalizeProxyHost(customDomainInput)
    if (!host) return
    if (nodes.some((n) => n.host === host)) {
      toast.info(lang === 'zh-CN' ? '该域名已存在' : 'Domain already exists')
      return
    }
    patchAccel({
      customDomains: [...accel.customDomains, host],
      activeDomain: host,
    })
    setCustomDomainInput('')
    toast.success(
      lang === 'zh-CN' ? `已添加并切换到 ${host}` : `Added & selected ${host}`
    )
  }

  const handleRemoveCustomDomain = (host: string) => {
    const nextCustom = accel.customDomains.filter(
      (d) => normalizeProxyHost(d) !== host
    )
    const nextActive =
      accel.activeDomain === host ? 'v4.gh-proxy.org' : accel.activeDomain
    patchAccel({ customDomains: nextCustom, activeDomain: nextActive })
  }

  const handleUploadWallpaper = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const dataUrl = await compressWallpaperFile(file)
      patchTheme({ backgroundImage: dataUrl, backgroundPreset: 'none' })
      setBgUrlInput('')
      toast.success(
        lang === 'zh-CN' ? '自定义背景壁纸已应用' : 'Custom wallpaper applied'
      )
    } catch {
      toast.error(
        lang === 'zh-CN' ? '图片读取失败，请重试' : 'Failed to load image'
      )
    } finally {
      e.target.value = ''
    }
  }

  const handleExportBackup = async () => {
    const payload = await buildWorkspaceBackup({ includeToken: false })
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `loomdeck-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(
      lang === 'zh-CN'
        ? '已导出本地配置备份（已自动脱敏隐藏 GitHub PAT）'
        : 'Backup exported (GitHub PAT omitted for safety)'
    )
  }

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const summary = await restoreWorkspaceBackup(text)
      await queryClient.invalidateQueries()
      toast.success(
        lang === 'zh-CN'
          ? `恢复成功：${summary.quickLinksCount} 个快捷方式、${summary.sessionsCount} 个会话、${summary.todosCount} 条待办`
          : `Restored ${summary.quickLinksCount} links, ${summary.sessionsCount} sessions, ${summary.todosCount} todos`
      )
    } catch (err) {
      toast.error(
        lang === 'zh-CN'
          ? `导入失败：${err instanceof Error ? err.message : 'JSON 格式无效'}`
          : `Import failed: ${err instanceof Error ? err.message : 'Invalid JSON'}`
      )
    } finally {
      e.target.value = ''
    }
  }

  const navSections: Array<{
    id: SettingsSectionId
    label: string
    desc: string
    icon: typeof ImagePlus
  }> = [
    {
      id: 'appearance',
      label: lang === 'zh-CN' ? '壁纸与外观' : 'Wallpaper & Theme',
      desc:
        lang === 'zh-CN'
          ? '背景图片、模糊遮罩与纸面配色'
          : 'Backdrops, blur & color palette',
      icon: ImagePlus,
    },
    {
      id: 'search',
      label: lang === 'zh-CN' ? '搜索引擎' : 'Search Engines',
      desc:
        lang === 'zh-CN'
          ? '默认引擎与自定义搜索模板'
          : 'Default engine & custom template',
      icon: Search,
    },
    {
      id: 'accelerator',
      label: lang === 'zh-CN' ? 'GH-Proxy 加速' : 'GH-Proxy & PAT',
      desc:
        lang === 'zh-CN'
          ? '加速节点、下载拦截与私有 Token'
          : 'Mirrors, downloads & private PAT',
      icon: Zap,
    },
    {
      id: 'sync',
      label: lang === 'zh-CN' ? '备份与云同步' : 'Backup & Sync',
      desc:
        lang === 'zh-CN'
          ? 'JSON 导入导出与账号同步预留'
          : 'Local JSON backup & future sync',
      icon: Cloud,
    },
  ]

  return (
    <div className='mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6'>
      <div className='space-y-1'>
        <h1 className='text-2xl sm:text-3xl font-semibold tracking-tight'>
          {lang === 'zh-CN' ? '偏好与系统设置' : 'Preferences & Settings'}
        </h1>
        <p className='text-sm text-muted-foreground'>
          {lang === 'zh-CN'
            ? '所有配置仅保留在本地浏览器，随改随生效。'
            : 'All settings stay local to your browser and apply instantaneously.'}
        </p>
      </div>

      {/* macOS/Arc-style Two-Column Preferences Studio */}
      <div className='grid grid-cols-1 gap-5 md:grid-cols-[240px_1fr] md:items-start'>
        <Card className='p-2 md:sticky md:top-20'>
          <nav aria-label='Settings sections' className='space-y-1'>
            {navSections.map((item) => {
              const Icon = item.icon
              const active = section === item.id
              return (
                <button
                  key={item.id}
                  type='button'
                  onClick={() => setSection(item.id)}
                  className={cn(
                    'flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all cursor-pointer',
                    active
                      ? 'bg-primary text-primary-foreground shadow-2xs'
                      : 'text-foreground/85 hover:bg-accent/70'
                  )}
                >
                  <Icon
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0',
                      active ? 'text-primary-foreground' : 'text-primary'
                    )}
                  />
                  <div className='min-w-0'>
                    <div className='text-xs font-semibold leading-tight'>
                      {item.label}
                    </div>
                    <div
                      className={cn(
                        'mt-0.5 text-[11px] leading-snug',
                        active
                          ? 'text-primary-foreground/80'
                          : 'text-muted-foreground'
                      )}
                    >
                      {item.desc}
                    </div>
                  </div>
                </button>
              )
            })}
          </nav>
        </Card>

        {/* Active Section Panel */}
        <div className='space-y-5'>
          {section === 'appearance' && (
            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2 text-base'>
                  <ImagePlus className='h-4 w-4 text-primary' />
                  <span>
                    {lang === 'zh-CN'
                      ? '背景壁纸与纸面主题'
                      : 'Wallpaper & Appearance'}
                  </span>
                </CardTitle>
                <CardDescription>
                  {lang === 'zh-CN'
                    ? '支持上传本地图片、粘贴壁纸链接或选用氛围预设；开启壁纸后自动切换通透磨砂与可读遮罩。'
                    : 'Upload a local image, paste a URL, or select an atmospheric preset with automatic frosted-glass legibility.'}
                </CardDescription>
              </CardHeader>

              <CardContent className='space-y-5'>
                <div className='space-y-2'>
                  <Label>
                    {lang === 'zh-CN' ? '精选氛围背景' : 'Atmospheric presets'}
                  </Label>
                  <div className='grid grid-cols-2 gap-2.5 sm:grid-cols-3'>
                    {WALLPAPER_PRESETS.map((preset) => {
                      const active =
                        !theme.backgroundImage &&
                        theme.backgroundPreset === preset.id
                      return (
                        <button
                          key={preset.id}
                          type='button'
                          onClick={() => {
                            patchTheme({
                              backgroundPreset: preset.id,
                              backgroundImage: '',
                            })
                            setBgUrlInput('')
                          }}
                          className={cn(
                            'flex flex-col gap-1.5 rounded-xl border p-2 text-left transition-all cursor-pointer',
                            active
                              ? 'border-primary ring-1 ring-primary/40 bg-primary/6'
                              : 'border-border/80 bg-background/50 hover:border-border'
                          )}
                        >
                          <div
                            className='h-14 w-full rounded-lg border border-black/10'
                            style={{ background: preset.previewStyle }}
                          />
                          <div className='flex items-center justify-between px-0.5'>
                            <span className='text-xs font-medium'>
                              {lang === 'zh-CN' ? preset.nameZh : preset.nameEn}
                            </span>
                            {active && <Badge variant='default'>当前</Badge>}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className='space-y-2'>
                  <Label>
                    {lang === 'zh-CN'
                      ? '自定义背景图片（本地上传 / 图片链接）'
                      : 'Custom wallpaper (Upload / URL)'}
                  </Label>
                  <div className='flex flex-wrap gap-2'>
                    <input
                      ref={wallpaperInputRef}
                      type='file'
                      accept='image/*'
                      className='hidden'
                      onChange={handleUploadWallpaper}
                    />
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      className='gap-1.5'
                      onClick={() => wallpaperInputRef.current?.click()}
                    >
                      <Upload className='h-3.5 w-3.5' />
                      <span>
                        {lang === 'zh-CN' ? '上传本地图片' : 'Upload image'}
                      </span>
                    </Button>
                    <Input
                      value={bgUrlInput}
                      onChange={(e) => setBgUrlInput(e.target.value)}
                      placeholder='https://images.unsplash.com/...'
                      className='flex-1 min-w-[200px] text-xs'
                    />
                    <Button
                      type='button'
                      size='sm'
                      onClick={() => {
                        if (!bgUrlInput.trim()) return
                        patchTheme({
                          backgroundImage: bgUrlInput.trim(),
                          backgroundPreset: 'none',
                        })
                        toast.success(
                          lang === 'zh-CN'
                            ? '已应用图片背景'
                            : 'Image wallpaper applied'
                        )
                      }}
                    >
                      {lang === 'zh-CN' ? '应用链接' : 'Apply URL'}
                    </Button>
                    {(theme.backgroundImage ||
                      theme.backgroundPreset !== 'none') && (
                      <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        onClick={() => {
                          patchTheme({
                            backgroundImage: '',
                            backgroundPreset: 'none',
                          })
                          setBgUrlInput('')
                        }}
                      >
                        {lang === 'zh-CN' ? '恢复纯净纸面' : 'Reset'}
                      </Button>
                    )}
                  </div>
                </div>

                <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                  <div className='space-y-2'>
                    <div className='flex items-center justify-between text-xs'>
                      <Label>
                        {lang === 'zh-CN' ? '背景模糊度' : 'Backdrop blur'}
                      </Label>
                      <span className='font-mono text-muted-foreground'>
                        {theme.backgroundBlur}px
                      </span>
                    </div>
                    <Slider
                      min={0}
                      max={24}
                      step={1}
                      value={[theme.backgroundBlur]}
                      onValueChange={([v]) => patchTheme({ backgroundBlur: v })}
                    />
                  </div>

                  <div className='space-y-2'>
                    <div className='flex items-center justify-between text-xs'>
                      <Label>
                        {lang === 'zh-CN'
                          ? '背景暗化遮罩'
                          : 'Readability scrim'}
                      </Label>
                      <span className='font-mono text-muted-foreground'>
                        {Math.round(theme.backgroundDim * 100)}%
                      </span>
                    </div>
                    <Slider
                      min={0}
                      max={65}
                      step={1}
                      value={[Math.round(theme.backgroundDim * 100)]}
                      onValueChange={([v]) =>
                        patchTheme({ backgroundDim: v / 100 })
                      }
                    />
                  </div>

                  <div className='space-y-2'>
                    <div className='flex items-center justify-between text-xs'>
                      <Label>
                        {lang === 'zh-CN'
                          ? '卡片纸面通透度'
                          : 'Surface opacity'}
                      </Label>
                      <span className='font-mono text-muted-foreground'>
                        {Math.round(theme.surfaceOpacity * 100)}%
                      </span>
                    </div>
                    <Slider
                      min={65}
                      max={100}
                      step={1}
                      value={[Math.round(theme.surfaceOpacity * 100)]}
                      onValueChange={([v]) =>
                        patchTheme({ surfaceOpacity: v / 100 })
                      }
                    />
                  </div>

                  <div className='space-y-2'>
                    <div className='flex items-center justify-between text-xs'>
                      <Label>
                        {lang === 'zh-CN'
                          ? '快捷方式图标尺寸'
                          : 'Shortcut icon size'}
                      </Label>
                      <span className='font-mono text-muted-foreground'>
                        {theme.iconSize}px
                      </span>
                    </div>
                    <Slider
                      min={40}
                      max={60}
                      step={2}
                      value={[theme.iconSize]}
                      onValueChange={([v]) => patchTheme({ iconSize: v })}
                    />
                  </div>
                </div>

                <Separator />

                <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                  <div className='space-y-1.5'>
                    <Label>
                      {lang === 'zh-CN' ? '纸面配色方案' : 'Color theme'}
                    </Label>
                    <Select
                      value={theme.theme}
                      onValueChange={(v) => patchTheme({ theme: v as ThemeId })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value='clean-light'>
                          Apple 皓白（Clean Light）
                        </SelectItem>
                        <SelectItem value='gemini-mist'>
                          Gemini 晨雾（Mist）
                        </SelectItem>
                        <SelectItem value='warm-paper'>
                          暖石（Warm Stone）
                        </SelectItem>
                        <SelectItem value='ink-dark'>
                          深空（Dark Space）
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className='space-y-1.5'>
                    <Label>{lang === 'zh-CN' ? '界面语言' : 'Language'}</Label>
                    <Select
                      value={theme.language}
                      onValueChange={(v) =>
                        patchTheme({ language: v as 'zh-CN' | 'en' })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value='zh-CN'>简体中文</SelectItem>
                        <SelectItem value='en'>English</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Separator />

                <div className='space-y-3'>
                  <div className='space-y-0.5'>
                    <div className='text-xs font-semibold text-foreground'>
                      {lang === 'zh-CN'
                        ? '起始页时钟与专注栏'
                        : 'Start Page Clock & Focus Strip'}
                    </div>
                    <p className='text-[11px] text-muted-foreground'>
                      {lang === 'zh-CN'
                        ? '微调新标签页顶部时间显示风格与专注状态条。'
                        : 'Fine-tune the new-tab clock formatting and quiet focus pill strip.'}
                    </p>
                  </div>

                  <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
                    <div className='space-y-1.5'>
                      <Label>
                        {lang === 'zh-CN' ? '时钟制式' : 'Clock format'}
                      </Label>
                      <Select
                        value={theme.clockFormat}
                        onValueChange={(v) =>
                          patchTheme({ clockFormat: v as '24h' | '12h' })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value='24h'>
                            {lang === 'zh-CN'
                              ? '24 小时制（14:30）'
                              : '24-hour (14:30)'}
                          </SelectItem>
                          <SelectItem value='12h'>
                            {lang === 'zh-CN'
                              ? '12 小时制（2:30 PM）'
                              : '12-hour (2:30 PM)'}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className='flex items-center justify-between gap-3 rounded-xl border border-border/75 px-3.5 py-2.5'>
                      <div className='space-y-0.5'>
                        <Label
                          htmlFor='show-seconds-switch'
                          className='text-xs'
                        >
                          {lang === 'zh-CN' ? '显示秒数' : 'Show seconds'}
                        </Label>
                        <p className='text-[11px] text-muted-foreground'>
                          {lang === 'zh-CN'
                            ? '精确到秒级跳动'
                            : 'Display live seconds'}
                        </p>
                      </div>
                      <Switch
                        id='show-seconds-switch'
                        checked={theme.showSeconds}
                        onCheckedChange={(showSeconds) =>
                          patchTheme({ showSeconds })
                        }
                      />
                    </div>

                    <div className='flex items-center justify-between gap-3 rounded-xl border border-border/75 px-3.5 py-2.5'>
                      <div className='space-y-0.5'>
                        <Label
                          htmlFor='show-focus-bar-switch'
                          className='text-xs'
                        >
                          {lang === 'zh-CN'
                            ? '专注与状态条'
                            : 'Focus context bar'}
                        </Label>
                        <p className='text-[11px] text-muted-foreground'>
                          {lang === 'zh-CN'
                            ? '计时器、节点与待办胶囊'
                            : 'Timer, mirror & todos pills'}
                        </p>
                      </div>
                      <Switch
                        id='show-focus-bar-switch'
                        checked={theme.showFocusBar}
                        onCheckedChange={(showFocusBar) =>
                          patchTheme({ showFocusBar })
                        }
                      />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {section === 'search' && (
            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2 text-base'>
                  <Search className='h-4 w-4 text-primary' />
                  <span>
                    {lang === 'zh-CN'
                      ? '起始页搜索引擎配置'
                      : 'Search Engine Preferences'}
                  </span>
                </CardTitle>
                <CardDescription>
                  {lang === 'zh-CN'
                    ? '设置默认搜索引擎、打开方式，以及自定义任意支持查询参数的引擎。'
                    : 'Configure your default engine, tab behavior, and custom URL template.'}
                </CardDescription>
              </CardHeader>
              <CardContent className='space-y-4'>
                <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                  <div className='space-y-1.5'>
                    <Label>
                      {lang === 'zh-CN'
                        ? '默认搜索引擎'
                        : 'Default search engine'}
                    </Label>
                    <Select
                      value={search.activeEngineId}
                      onValueChange={(v) =>
                        patchSearch({ activeEngineId: v as SearchEngineId })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SEARCH_ENGINES.map((engine) => (
                          <SelectItem key={engine.id} value={engine.id}>
                            {engine.name}
                          </SelectItem>
                        ))}
                        <SelectItem value='custom'>
                          {lang === 'zh-CN'
                            ? '自定义搜索引擎'
                            : 'Custom engine'}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className='flex items-center justify-between gap-3 rounded-xl border border-border/75 px-3.5 py-2.5'>
                    <div className='space-y-0.5'>
                      <Label htmlFor='search-new-tab'>
                        {lang === 'zh-CN'
                          ? '在新标签页打开结果'
                          : 'Open search in new tab'}
                      </Label>
                      <p className='text-[11px] text-muted-foreground'>
                        {lang === 'zh-CN'
                          ? '保留当前起始页不跳转'
                          : 'Keep the start page open'}
                      </p>
                    </div>
                    <Switch
                      id='search-new-tab'
                      checked={search.openInNewTab}
                      onCheckedChange={(openInNewTab) =>
                        patchSearch({ openInNewTab })
                      }
                    />
                  </div>
                </div>

                <Separator />

                <div className='grid grid-cols-1 gap-3 sm:grid-cols-[180px_1fr]'>
                  <div className='space-y-1.5'>
                    <Label htmlFor='custom-engine-name'>
                      {lang === 'zh-CN'
                        ? '自定义引擎名称'
                        : 'Custom engine name'}
                    </Label>
                    <Input
                      id='custom-engine-name'
                      value={search.customEngineName}
                      onChange={(e) =>
                        patchSearch({ customEngineName: e.target.value })
                      }
                      placeholder='Kagi'
                      className='text-xs'
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <Label htmlFor='custom-engine-url'>
                      {lang === 'zh-CN'
                        ? '自定义搜索 URL 模板（使用 {q} 占位）'
                        : 'Custom URL template ({q} placeholder)'}
                    </Label>
                    <Input
                      id='custom-engine-url'
                      value={search.customEngineUrl}
                      onChange={(e) =>
                        patchSearch({ customEngineUrl: e.target.value })
                      }
                      placeholder='https://kagi.com/search?q={q}'
                      className='font-mono text-xs'
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {section === 'accelerator' && (
            <Card>
              <CardHeader>
                <div className='flex items-center justify-between gap-2'>
                  <div>
                    <CardTitle className='flex items-center gap-2 text-base'>
                      <Zap className='h-4 w-4 text-primary' />
                      <span>
                        {lang === 'zh-CN'
                          ? 'GitHub 网页内容加速与私有 Token'
                          : 'GitHub Page Boost & Private PAT'}
                      </span>
                    </CardTitle>
                    <CardDescription className='mt-1'>
                      {lang === 'zh-CN'
                        ? '在 github.com / gist.github.com 注入加速下载按钮，支持 HTTP 下载自动拦截、Git Clone 面板与私有仓库 PAT。'
                        : 'Inject accelerated download buttons on GitHub pages, with optional HTTP auto-interception, Git Clone panel, and private PAT.'}
                    </CardDescription>
                  </div>
                  <Switch
                    checked={accel.enabled}
                    onCheckedChange={(enabled) => patchAccel({ enabled })}
                    aria-label='Enable GitHub acceleration'
                  />
                </div>
              </CardHeader>

              <CardContent className='space-y-5'>
                <div className='space-y-2.5'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <Label className='flex items-center gap-1.5'>
                      <Globe className='h-3.5 w-3.5 text-muted-foreground' />
                      <span>
                        {lang === 'zh-CN'
                          ? '加速代理域名'
                          : 'Proxy Mirror Domain'}
                      </span>
                    </Label>
                    <div className='flex items-center gap-1.5'>
                      {fastestHost && fastestHost !== accel.activeDomain && (
                        <Button
                          type='button'
                          variant='secondary'
                          size='sm'
                          className='h-7 gap-1 rounded-full px-2.5 text-[11px]'
                          onClick={() => {
                            patchAccel({ activeDomain: fastestHost })
                            toast.success(
                              lang === 'zh-CN'
                                ? `已切换到最快节点：${fastestHost}`
                                : `Switched to fastest: ${fastestHost}`
                            )
                          }}
                        >
                          <Zap className='h-3 w-3 text-primary' />
                          <span>
                            {lang === 'zh-CN' ? '切至最快' : 'Use fastest'}
                          </span>
                        </Button>
                      )}
                      <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        className='h-7 gap-1.5 rounded-full px-2.5 text-[11px]'
                        disabled={testingNodes}
                        onClick={handleTestNodes}
                      >
                        {testingNodes ? (
                          <Loader2 className='h-3 w-3 animate-spin' />
                        ) : (
                          <Activity className='h-3 w-3 text-primary' />
                        )}
                        <span>
                          {testingNodes
                            ? lang === 'zh-CN'
                              ? '测速中…'
                              : 'Testing…'
                            : lang === 'zh-CN'
                              ? '节点测速'
                              : 'Speedtest'}
                        </span>
                      </Button>
                    </div>
                  </div>

                  <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                    {nodes.map((node) => {
                      const selected = accel.activeDomain === node.host
                      const probe = latencyMap[node.host]
                      return (
                        <div
                          key={node.host}
                          onClick={() =>
                            patchAccel({ activeDomain: node.host })
                          }
                          className={`flex items-start justify-between gap-2 rounded-xl border p-3 transition-colors cursor-pointer ${
                            selected
                              ? 'border-primary/70 bg-primary/8'
                              : 'border-border/80 bg-background/50 hover:border-border'
                          }`}
                        >
                          <div className='min-w-0 space-y-0.5'>
                            <div className='flex flex-wrap items-center gap-1.5'>
                              <span className='font-mono text-xs font-semibold text-foreground'>
                                {node.host}
                              </span>
                              {node.badge && (
                                <Badge variant='default'>{node.badge}</Badge>
                              )}
                              {probe && (
                                <span
                                  className={cn(
                                    'inline-flex items-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-medium',
                                    probe.status === 'fast' &&
                                      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                                    probe.status === 'medium' &&
                                      'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                                    probe.status === 'slow' &&
                                      'bg-orange-500/15 text-orange-700 dark:text-orange-300',
                                    probe.status === 'error' &&
                                      'bg-destructive/15 text-destructive'
                                  )}
                                >
                                  {probe.latencyMs !== null
                                    ? `${probe.latencyMs} ms`
                                    : lang === 'zh-CN'
                                      ? '超时'
                                      : 'Timeout'}
                                </span>
                              )}
                            </div>
                            <p className='text-[11px] text-muted-foreground'>
                              {node.description}
                            </p>
                          </div>
                          {node.custom && (
                            <Button
                              variant='ghost'
                              size='icon'
                              className='h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive'
                              onClick={(e) => {
                                e.stopPropagation()
                                handleRemoveCustomDomain(node.host)
                              }}
                            >
                              <Trash2 className='h-3.5 w-3.5' />
                            </Button>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  <form
                    onSubmit={handleAddCustomDomain}
                    className='flex gap-2 pt-1'
                  >
                    <Input
                      value={customDomainInput}
                      onChange={(e) => setCustomDomainInput(e.target.value)}
                      placeholder={
                        lang === 'zh-CN'
                          ? '添加自定义加速域名（如 my-proxy.example.com）'
                          : 'Add custom proxy host'
                      }
                      className='font-mono text-xs'
                    />
                    <Button
                      type='submit'
                      variant='outline'
                      size='sm'
                      className='shrink-0 gap-1'
                    >
                      <Plus className='h-3.5 w-3.5' />
                      <span>{lang === 'zh-CN' ? '添加' : 'Add'}</span>
                    </Button>
                  </form>
                </div>

                <Separator />

                <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                  <div className='flex items-start justify-between gap-3 rounded-xl border border-border/75 p-3.5'>
                    <div className='space-y-0.5'>
                      <Label htmlFor='page-images-switch'>
                        {lang === 'zh-CN'
                          ? '浏览加速：头像与 README 图片'
                          : 'Accelerate GitHub images & avatars'}
                      </Label>
                      <p className='text-[11px] text-muted-foreground'>
                        {lang === 'zh-CN'
                          ? '后台缓存并代理加载头像、README 图片与封面图（防裂图、兼容私有库）'
                          : 'Proxy-cache avatars, README images & repo previews safely'}
                      </p>
                    </div>
                    <Switch
                      id='page-images-switch'
                      checked={accel.acceleratePageImages}
                      disabled={!accel.enabled}
                      onCheckedChange={(acceleratePageImages) =>
                        patchAccel({ acceleratePageImages })
                      }
                    />
                  </div>

                  <div className='flex items-start justify-between gap-3 rounded-xl border border-border/75 p-3.5'>
                    <div className='space-y-0.5'>
                      <Label htmlFor='raw-nav-switch'>
                        {lang === 'zh-CN'
                          ? '浏览加速：Raw / Gist / Patch 直达'
                          : 'Auto-boost Raw / Gist / Patch pages'}
                      </Label>
                      <p className='text-[11px] text-muted-foreground'>
                        {lang === 'zh-CN'
                          ? '浏览器访问 raw.githubusercontent.com 或 .patch/.diff 时自动走代理'
                          : 'Redirect direct Raw, Gist Raw & patch/diff visits via mirror'}
                      </p>
                    </div>
                    <Switch
                      id='raw-nav-switch'
                      checked={accel.accelerateRawNavigation}
                      disabled={!accel.enabled}
                      onCheckedChange={(accelerateRawNavigation) =>
                        patchAccel({ accelerateRawNavigation })
                      }
                    />
                  </div>

                  <div className='flex items-start justify-between gap-3 rounded-xl border border-border/75 p-3.5'>
                    <div className='space-y-0.5'>
                      <Label htmlFor='auto-intercept-switch'>
                        {lang === 'zh-CN'
                          ? 'HTTP 下载自动拦截'
                          : 'Auto-intercept HTTP downloads'}
                      </Label>
                      <p className='text-[11px] text-muted-foreground'>
                        {lang === 'zh-CN'
                          ? '点击 Release/Archive/Raw/Actions 链接时后台自动走加速'
                          : 'Redirect direct GitHub downloads via active proxy'}
                      </p>
                    </div>
                    <Switch
                      id='auto-intercept-switch'
                      checked={accel.autoInterceptDownloads}
                      disabled={!accel.enabled}
                      onCheckedChange={(autoInterceptDownloads) =>
                        patchAccel({ autoInterceptDownloads })
                      }
                    />
                  </div>

                  <div className='flex items-start justify-between gap-3 rounded-xl border border-border/75 p-3.5'>
                    <div className='space-y-0.5'>
                      <Label htmlFor='git-clone-switch'>
                        {lang === 'zh-CN'
                          ? 'Code 面板 Git Clone 加速'
                          : 'Inject Git Clone accelerator'}
                      </Label>
                      <p className='text-[11px] text-muted-foreground'>
                        {lang === 'zh-CN'
                          ? '在仓库 <> Code 面板注入加速克隆命令与 Token 开关'
                          : 'Add accelerated clone command inside <> Code panel'}
                      </p>
                    </div>
                    <Switch
                      id='git-clone-switch'
                      checked={accel.gitCloneEnabled}
                      disabled={!accel.enabled}
                      onCheckedChange={(gitCloneEnabled) =>
                        patchAccel({ gitCloneEnabled })
                      }
                    />
                  </div>
                </div>

                <Separator />

                <div className='space-y-3'>
                  <Label
                    htmlFor='github-pat-input'
                    className='flex items-center gap-1.5'
                  >
                    <KeyRound className='h-3.5 w-3.5 text-primary' />
                    <span>
                      GitHub Personal Access Token（私有仓库加速，仅存本地）
                    </span>
                  </Label>
                  <div className='flex gap-2'>
                    <div className='relative flex-1'>
                      <Input
                        id='github-pat-input'
                        type={showToken ? 'text' : 'password'}
                        value={accel.githubToken}
                        onChange={(e) =>
                          patchAccel({ githubToken: e.target.value.trim() })
                        }
                        placeholder='github_pat_... 或 ghp_...'
                        className='pr-9 font-mono text-xs'
                        autoComplete='off'
                      />
                      <button
                        type='button'
                        onClick={() => setShowToken((v) => !v)}
                        aria-label='Toggle token visibility'
                        className='absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground cursor-pointer'
                      >
                        {showToken ? (
                          <EyeOff className='h-4 w-4' />
                        ) : (
                          <Eye className='h-4 w-4' />
                        )}
                      </button>
                    </div>
                    {accel.githubToken && (
                      <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        onClick={() => {
                          patchAccel({
                            githubToken: '',
                            privateRepoEnabled: false,
                          })
                          toast.success(
                            lang === 'zh-CN'
                              ? '已清除本地 Token'
                              : 'Token cleared'
                          )
                        }}
                      >
                        {lang === 'zh-CN' ? '清空' : 'Clear'}
                      </Button>
                    )}
                  </div>

                  <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                    <div className='flex items-center justify-between gap-3 rounded-xl border border-border/75 p-3'>
                      <Label
                        htmlFor='private-repo-switch'
                        className='font-normal'
                      >
                        {lang === 'zh-CN'
                          ? '启用私有仓库 Token 转换'
                          : 'Enable private repo PAT'}
                      </Label>
                      <Switch
                        id='private-repo-switch'
                        checked={accel.privateRepoEnabled}
                        disabled={!accel.githubToken}
                        onCheckedChange={(privateRepoEnabled) =>
                          patchAccel({ privateRepoEnabled })
                        }
                      />
                    </div>
                    <div className='flex items-center justify-between gap-3 rounded-xl border border-border/75 p-3'>
                      <Label
                        htmlFor='auto-detect-private-switch'
                        className='font-normal'
                      >
                        {lang === 'zh-CN'
                          ? '仅在 Private 仓库自动附加'
                          : 'Auto-detect Private badge'}
                      </Label>
                      <Switch
                        id='auto-detect-private-switch'
                        checked={accel.autoDetectPrivateRepo}
                        disabled={!accel.githubToken}
                        onCheckedChange={(autoDetectPrivateRepo) =>
                          patchAccel({ autoDetectPrivateRepo })
                        }
                      />
                    </div>
                  </div>

                  <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                    <div className='space-y-1.5'>
                      <Label>
                        {lang === 'zh-CN'
                          ? 'HTTP 下载 Token 格式'
                          : 'Download token format'}
                      </Label>
                      <Select
                        value={accel.tokenMode}
                        onValueChange={(v) =>
                          patchAccel({ tokenMode: v as PrivateTokenMode })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value='path_prefix'>
                            /token/&lt;PAT&gt;/https://...
                          </SelectItem>
                          <SelectItem value='target_auth'>
                            /https://oauth2:&lt;PAT&gt;@github.com/...
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className='space-y-1.5'>
                      <Label>
                        {lang === 'zh-CN'
                          ? 'Git Clone Token 格式'
                          : 'Git Clone token format'}
                      </Label>
                      <Select
                        value={accel.cloneTokenMode}
                        onValueChange={(v) =>
                          patchAccel({ cloneTokenMode: v as PrivateTokenMode })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value='path_prefix'>
                            路径前缀 /token/&lt;PAT&gt;/...
                          </SelectItem>
                          <SelectItem value='proxy_auth'>
                            域名凭证 oauth2:&lt;PAT&gt;@proxy
                          </SelectItem>
                          <SelectItem value='target_auth'>
                            目标内嵌 oauth2:&lt;PAT&gt;@github
                          </SelectItem>
                          <SelectItem value='header'>
                            Header: git -c http.extraheader=...
                          </SelectItem>
                          <SelectItem value='native'>
                            Git 原生交互凭证
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className='flex items-start gap-2 rounded-xl border border-border/70 bg-secondary/40 p-3 text-xs text-muted-foreground'>
                    <ShieldCheck className='mt-0.5 h-4 w-4 shrink-0 text-primary' />
                    <p>
                      {lang === 'zh-CN'
                        ? '建议使用短期 Fine-grained PAT（仅授予所需仓库的 Contents: Read-only 权限），勿将含明文 Token 的地址提交至公开仓库。'
                        : 'Use a short-lived Fine-grained PAT with minimal Contents: Read-only scope.'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {section === 'sync' && (
            <Card>
              <CardHeader>
                <div className='flex items-center justify-between gap-2'>
                  <div>
                    <CardTitle className='flex items-center gap-2 text-base'>
                      <Cloud className='h-4 w-4 text-primary' />
                      <span>
                        {lang === 'zh-CN'
                          ? '数据备份与云同步'
                          : 'Backup & Cloud Sync'}
                      </span>
                    </CardTitle>
                    <CardDescription className='mt-1'>
                      {lang === 'zh-CN'
                        ? '当前为纯静态本地运行；已预留标准化 Schema v2 备份结构，后续配置后端即可无缝接入 GitHub / Google 登录同步。'
                        : 'Currently running 100% locally. Standard v2 sync schema is ready for future GitHub / Google OAuth backend sync.'}
                    </CardDescription>
                  </div>
                  <Badge variant='outline'>
                    {lang === 'zh-CN' ? '纯本地模式' : 'Local-only'}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className='space-y-4'>
                <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/75 bg-background/60 p-4'>
                  <div className='space-y-0.5'>
                    <div className='text-xs font-semibold'>
                      {lang === 'zh-CN'
                        ? '本地配置导入 / 导出（JSON）'
                        : 'Local JSON Export / Import'}
                    </div>
                    <p className='text-[11px] text-muted-foreground'>
                      {lang === 'zh-CN'
                        ? '包含快捷方式、搜索引擎、主题壁纸、已保存会话、待办与代理域名（默认不导出明文 PAT）。'
                        : 'Includes quick links, search engine, theme, sessions, todos & mirror hosts (PAT omitted).'}
                    </p>
                  </div>
                  <div className='flex items-center gap-2'>
                    <input
                      ref={backupInputRef}
                      type='file'
                      accept='application/json'
                      className='hidden'
                      onChange={handleImportBackup}
                    />
                    <Button
                      variant='outline'
                      size='sm'
                      className='gap-1.5'
                      onClick={handleExportBackup}
                    >
                      <Download className='h-3.5 w-3.5' />
                      <span>{lang === 'zh-CN' ? '导出备份' : 'Export'}</span>
                    </Button>
                    <Button
                      variant='outline'
                      size='sm'
                      className='gap-1.5'
                      onClick={() => backupInputRef.current?.click()}
                    >
                      <Upload className='h-3.5 w-3.5' />
                      <span>{lang === 'zh-CN' ? '导入恢复' : 'Import'}</span>
                    </Button>
                  </div>
                </div>

                <div className='rounded-xl border border-dashed border-border/90 bg-muted/35 p-4 space-y-3'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='space-y-0.5'>
                      <div className='text-xs font-semibold text-foreground'>
                        {lang === 'zh-CN'
                          ? '账号云同步（即将支持）'
                          : 'Cloud Account Sync (Coming Soon)'}
                      </div>
                      <p className='text-[11px] text-muted-foreground'>
                        {lang === 'zh-CN'
                          ? '接入后端后，可通过 GitHub 或 Google 登录实现快捷方式、待办、主题与偏好跨设备自动同步。'
                          : 'Sign in with GitHub or Google once backend sync is enabled to sync across devices.'}
                      </p>
                    </div>
                    <Badge variant='secondary'>
                      {lang === 'zh-CN' ? '等待后端接入' : 'Backend pending'}
                    </Badge>
                  </div>

                  <div className='flex flex-wrap gap-2'>
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      disabled
                      className='gap-2 opacity-75'
                    >
                      <span>
                        GitHub {lang === 'zh-CN' ? '登录同步' : 'Sync'}
                      </span>
                    </Button>
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      disabled
                      className='gap-2 opacity-75'
                    >
                      <span>
                        Google {lang === 'zh-CN' ? '登录同步' : 'Sync'}
                      </span>
                    </Button>
                  </div>
                </div>

                <Separator />

                <div className='flex items-center justify-between gap-4'>
                  <div className='space-y-0.5'>
                    <Label htmlFor='close-dup-newtab'>
                      {lang === 'zh-CN'
                        ? '自动关闭多余的空白新标签页'
                        : 'Auto-close extra duplicate new tabs'}
                    </Label>
                    <p className='text-xs text-muted-foreground'>
                      {lang === 'zh-CN'
                        ? '打开新标签页时，若已有多个空白 LoomDeck 页面，自动保留当前页并清理多余页。'
                        : 'Keeps only one blank LoomDeck tab open when creating new tabs.'}
                    </p>
                  </div>
                  <Switch
                    id='close-dup-newtab'
                    checked={theme.closeDuplicateNewTabs}
                    onCheckedChange={(closeDuplicateNewTabs) =>
                      patchTheme({ closeDuplicateNewTabs })
                    }
                  />
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
