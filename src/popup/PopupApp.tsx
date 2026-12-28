import {
  Bookmark,
  ExternalLink,
  KeyRound,
  Layers,
  Link2,
  Settings2,
  X,
  Zap,
} from 'lucide-react'
import { LoomDeckLogo } from '@/components/brand/LoomDeckLogo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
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
import { useApplyTheme } from '@/hooks/use-apply-theme'
import {
  useAcceleratorSettingsQuery,
  useChromeLiveSync,
  useCloseTabsMutation,
  useOpenTabsQuery,
  useQuickLinksQuery,
  useThemeSettingsQuery,
  useUpdateAcceleratorMutation,
} from '@/hooks/use-harbor-data'
import {
  DEFAULT_THEME_SETTINGS,
  focusTab,
  getFaviconUrl,
  openUrlsInTabs,
} from '@/lib/chrome-adapter'
import { DEFAULT_ACCELERATOR_SETTINGS, getAllProxyNodes } from '@/lib/gh-proxy'
import { isInternalExtensionUrl } from '@/lib/tab-grouping'
import { extractHostname } from '@/lib/utils'

export function PopupApp() {
  useChromeLiveSync()
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: accel = DEFAULT_ACCELERATOR_SETTINGS } =
    useAcceleratorSettingsQuery()
  const { data: quickLinks = [] } = useQuickLinksQuery()
  const { data: tabsData } = useOpenTabsQuery()

  const updateAccel = useUpdateAcceleratorMutation()
  const closeTabs = useCloseTabsMutation()

  useApplyTheme(theme)

  const lang = theme.language
  const nodes = getAllProxyNodes(accel.customDomains)
  const webTabs = (tabsData?.tabs ?? []).filter(
    (t) => !isInternalExtensionUrl(t.url)
  )

  const openDashboard = (hashRoute = '') => {
    const baseUrl =
      typeof chrome !== 'undefined' && chrome.runtime?.getURL
        ? chrome.runtime.getURL('index.html')
        : 'index.html'
    openUrlsInTabs([`${baseUrl}${hashRoute}`])
  }

  return (
    <div className='w-[400px] bg-background text-foreground p-3.5 space-y-3'>
      <header className='flex items-center justify-between gap-2'>
        <div className='flex items-center gap-2'>
          <LoomDeckLogo className='h-6 w-6 rounded-lg' />
          <span className='text-sm font-semibold tracking-tight'>LoomDeck</span>
          <Badge
            variant={accel.enabled ? 'success' : 'outline'}
            className='text-[10px]'
          >
            {accel.enabled
              ? lang === 'zh-CN'
                ? '加速开'
                : 'On'
              : lang === 'zh-CN'
                ? '已暂停'
                : 'Off'}
          </Badge>
        </div>

        <Button
          variant='ghost'
          size='sm'
          className='h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground'
          onClick={() => openDashboard('#/')}
        >
          <ExternalLink className='h-3.5 w-3.5' />
          <span>{lang === 'zh-CN' ? '打开起始页' : 'Open'}</span>
        </Button>
      </header>

      <Tabs defaultValue='boost'>
        <TabsList className='grid w-full grid-cols-3'>
          <TabsTrigger value='boost'>
            <Zap className='h-3.5 w-3.5' />
            <span>{lang === 'zh-CN' ? 'GitHub 加速' : 'Boost'}</span>
          </TabsTrigger>
          <TabsTrigger value='links'>
            <Link2 className='h-3.5 w-3.5' />
            <span>{lang === 'zh-CN' ? '快捷方式' : 'Links'}</span>
          </TabsTrigger>
          <TabsTrigger value='tabs'>
            <Layers className='h-3.5 w-3.5' />
            <span>
              {lang === 'zh-CN' ? '标签页' : 'Tabs'} ({webTabs.length})
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value='boost' className='space-y-3'>
          <div className='rounded-xl border border-border bg-card p-3 space-y-3'>
            <div className='flex items-center justify-between'>
              <div>
                <Label>
                  {lang === 'zh-CN'
                    ? 'GitHub 网页内容加速'
                    : 'GitHub Page Boost'}
                </Label>
                <p className='text-[11px] text-muted-foreground'>
                  {lang === 'zh-CN'
                    ? '在 GitHub 网页注入加速下载按钮'
                    : 'Inject accelerated download buttons'}
                </p>
              </div>
              <Switch
                checked={accel.enabled}
                onCheckedChange={(enabled) =>
                  updateAccel.mutate({ ...accel, enabled })
                }
              />
            </div>

            <div className='space-y-1.5'>
              <Label>
                {lang === 'zh-CN' ? '当前加速域名' : 'Active Mirror'}
              </Label>
              <Select
                value={accel.activeDomain}
                onValueChange={(activeDomain) =>
                  updateAccel.mutate({ ...accel, activeDomain })
                }
              >
                <SelectTrigger className='h-8 font-mono text-xs'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {nodes.map((node) => (
                    <SelectItem key={node.host} value={node.host}>
                      <span className='font-mono'>{node.host}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Separator />

            <div className='flex items-center justify-between'>
              <Label className='font-normal'>
                {lang === 'zh-CN'
                  ? '浏览加速：头像与 README 图片'
                  : 'Accelerate images & avatars'}
              </Label>
              <Switch
                checked={accel.acceleratePageImages}
                disabled={!accel.enabled}
                onCheckedChange={(acceleratePageImages) =>
                  updateAccel.mutate({ ...accel, acceleratePageImages })
                }
              />
            </div>

            <div className='flex items-center justify-between'>
              <Label className='font-normal'>
                {lang === 'zh-CN'
                  ? '浏览加速：Raw / Patch 页面直达'
                  : 'Boost Raw / Patch visits'}
              </Label>
              <Switch
                checked={accel.accelerateRawNavigation}
                disabled={!accel.enabled}
                onCheckedChange={(accelerateRawNavigation) =>
                  updateAccel.mutate({ ...accel, accelerateRawNavigation })
                }
              />
            </div>

            <div className='flex items-center justify-between'>
              <Label className='font-normal'>
                {lang === 'zh-CN'
                  ? 'HTTP 下载自动拦截'
                  : 'Auto-intercept HTTP downloads'}
              </Label>
              <Switch
                checked={accel.autoInterceptDownloads}
                disabled={!accel.enabled}
                onCheckedChange={(autoInterceptDownloads) =>
                  updateAccel.mutate({ ...accel, autoInterceptDownloads })
                }
              />
            </div>

            <div className='flex items-center justify-between'>
              <Label className='font-normal'>
                {lang === 'zh-CN'
                  ? 'Code 面板 Git Clone 加速'
                  : 'Code panel Git Clone boost'}
              </Label>
              <Switch
                checked={accel.gitCloneEnabled}
                disabled={!accel.enabled}
                onCheckedChange={(gitCloneEnabled) =>
                  updateAccel.mutate({ ...accel, gitCloneEnabled })
                }
              />
            </div>

            <div className='flex items-center justify-between'>
              <Label className='flex items-center gap-1.5 font-normal'>
                <KeyRound className='h-3.5 w-3.5 text-muted-foreground' />
                <span>
                  {lang === 'zh-CN'
                    ? '私有仓库 Token 转换'
                    : 'Private repo PAT'}
                </span>
              </Label>
              <Switch
                checked={accel.privateRepoEnabled}
                disabled={!accel.githubToken}
                onCheckedChange={(privateRepoEnabled) =>
                  updateAccel.mutate({ ...accel, privateRepoEnabled })
                }
              />
            </div>
          </div>

          <div className='grid grid-cols-3 gap-1.5'>
            <Button
              variant='outline'
              size='sm'
              className='w-full px-2 text-[11px]'
              onClick={() => openDashboard('#/bookmarks')}
            >
              <Bookmark className='h-3.5 w-3.5' />
              <span>{lang === 'zh-CN' ? '书签' : 'Bookmarks'}</span>
            </Button>
            <Button
              variant='outline'
              size='sm'
              className='w-full px-2 text-[11px]'
              onClick={() => openDashboard('#/accelerator')}
            >
              <Zap className='h-3.5 w-3.5' />
              <span>{lang === 'zh-CN' ? '加速工坊' : 'Boost'}</span>
            </Button>
            <Button
              variant='outline'
              size='sm'
              className='w-full px-2 text-[11px]'
              onClick={() => openDashboard('#/settings')}
            >
              <Settings2 className='h-3.5 w-3.5' />
              <span>{lang === 'zh-CN' ? '设置' : 'Settings'}</span>
            </Button>
          </div>
        </TabsContent>

        <TabsContent value='links'>
          <div className='grid grid-cols-3 gap-2'>
            {quickLinks.map((link) => (
              <button
                key={link.id}
                type='button'
                onClick={() => openUrlsInTabs([link.url])}
                className='flex flex-col items-center gap-1.5 rounded-lg border border-border/75 bg-card p-2.5 text-center hover:border-primary/40 cursor-pointer'
              >
                {link.iconType === 'emoji' ? (
                  <span className='text-base'>{link.iconValue || '🔖'}</span>
                ) : (
                  <img
                    src={getFaviconUrl(link.url, 24)}
                    alt=''
                    className='h-5 w-5 rounded-xs'
                  />
                )}
                <span className='w-full truncate text-[11px] font-medium'>
                  {link.title}
                </span>
              </button>
            ))}
          </div>
        </TabsContent>

        <TabsContent value='tabs'>
          <ScrollArea className='h-72 rounded-xl border border-border bg-card'>
            <div className='divide-y divide-border/50'>
              {webTabs.length === 0 ? (
                <p className='p-6 text-center text-xs text-muted-foreground'>
                  {lang === 'zh-CN'
                    ? '没有打开中的网页标签页'
                    : 'No web tabs open'}
                </p>
              ) : (
                webTabs.map((tab) => (
                  <div
                    key={tab.id}
                    className='flex items-center justify-between gap-2 px-3 py-2 hover:bg-accent/50'
                  >
                    <button
                      type='button'
                      onClick={() => focusTab(tab.id, tab.windowId)}
                      className='flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer'
                    >
                      <img
                        src={tab.favIconUrl || getFaviconUrl(tab.url, 20)}
                        alt=''
                        className='h-4 w-4 shrink-0 rounded-xs'
                      />
                      <div className='min-w-0 flex-1'>
                        <div className='truncate text-xs font-medium'>
                          {tab.title}
                        </div>
                        <div className='truncate font-mono text-[10px] text-muted-foreground'>
                          {extractHostname(tab.url)}
                        </div>
                      </div>
                    </button>
                    <button
                      type='button'
                      onClick={() => closeTabs.mutate([tab.id])}
                      className='rounded p-1 text-muted-foreground hover:text-destructive cursor-pointer'
                      aria-label='Close tab'
                    >
                      <X className='h-3.5 w-3.5' />
                    </button>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </div>
  )
}
