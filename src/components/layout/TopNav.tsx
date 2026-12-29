import { useState } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import {
  Bookmark,
  Cloud,
  Compass,
  Layers,
  Moon,
  Settings2,
  Sun,
  Zap,
} from 'lucide-react'
import { LoomDeckLogo } from '@/components/brand/LoomDeckLogo'
import { CommandPalette } from '@/components/layout/CommandPalette'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { CloudAccountPanel } from '@/components/workspace/CloudAccountPanel'
import { ThemePopover } from '@/components/workspace/ThemePopover'
import { TodosDrawer } from '@/components/workspace/TodosDrawer'
import { useCloudRealtimeSync } from '@/hooks/use-cloud-realtime'
import {
  useAcceleratorSettingsQuery,
  useOpenTabsQuery,
  useSyncAccountQuery,
  useThemeSettingsQuery,
  useUpdateThemeMutation,
} from '@/hooks/use-harbor-data'
import {
  DEFAULT_SYNC_ACCOUNT,
  DEFAULT_THEME_SETTINGS,
} from '@/lib/chrome-adapter'
import { DEFAULT_ACCELERATOR_SETTINGS } from '@/lib/gh-proxy'
import { t } from '@/lib/i18n'
import { isInternalExtensionUrl } from '@/lib/tab-grouping'
import { cn } from '@/lib/utils'

export function TopNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: accel = DEFAULT_ACCELERATOR_SETTINGS } =
    useAcceleratorSettingsQuery()
  const { data: tabsData } = useOpenTabsQuery()
  const { data: account = DEFAULT_SYNC_ACCOUNT } = useSyncAccountQuery()
  const updateTheme = useUpdateThemeMutation()
  const [cloudDialogOpen, setCloudDialogOpen] = useState(false)
  const { wsConnected } = useCloudRealtimeSync()

  const lang = theme.language
  const isDark = theme.theme === 'ink-dark'
  const isConnected = account.status === 'connected' && Boolean(account.token)
  const openTabCount = (tabsData?.tabs ?? []).filter(
    (tab) => !isInternalExtensionUrl(tab.url)
  ).length

  const navItems = [
    { to: '/' as const, label: t(lang, 'navHome'), icon: Compass },
    {
      to: '/tabs' as const,
      label: t(lang, 'navTabs'),
      icon: Layers,
      count: openTabCount,
    },
    {
      to: '/bookmarks' as const,
      label: t(lang, 'navBookmarks'),
      icon: Bookmark,
    },
    {
      to: '/accelerator' as const,
      label: t(lang, 'navAccelerator'),
      icon: Zap,
    },
    {
      to: '/settings' as const,
      label: t(lang, 'navSettings'),
      icon: Settings2,
    },
  ]

  const toggleDarkMode = () => {
    updateTheme.mutate({
      ...theme,
      theme: isDark ? 'clean-light' : 'ink-dark',
    })
  }

  return (
    <header className='sticky top-0 z-30 border-b border-border/60 bg-background/75 backdrop-blur-2xl supports-[backdrop-filter]:bg-background/68'>
      <div className='mx-auto grid h-16 max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 sm:px-7'>
        {/* Left brand */}
        <div className='flex items-center gap-3 min-w-0'>
          <Link
            to='/'
            className='flex w-fit items-center gap-2.5 rounded-xl outline-none transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-ring'
          >
            <LoomDeckLogo className='h-8 w-8 rounded-xl shadow-xs' />
            <span className='hidden sm:grid leading-none gap-0.5'>
              <strong className='text-[15px] font-semibold tracking-tight text-foreground'>
                LoomDeck
              </strong>
              <span className='text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase'>
                Start Workspace
              </span>
            </span>
          </Link>

          <Link
            to='/accelerator'
            title={`GH-Proxy · ${accel.activeDomain}`}
            className='hidden xl:inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-card/65 px-2.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground'
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                accel.enabled ? 'bg-emerald-500' : 'bg-muted-foreground/50'
              )}
            />
            <span>{accel.activeDomain}</span>
          </Link>
        </div>

        {/* Center Apple macOS segmented navigation */}
        <nav
          aria-label='Main navigation'
          className='flex items-center gap-0.5 rounded-xl border border-border/60 bg-muted/55 p-1'
        >
          {navItems.map((item) => {
            const active =
              item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)
            const Icon = item.icon
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-all duration-200',
                  active
                    ? 'bg-card text-foreground shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                    : 'text-muted-foreground hover:bg-card/50 hover:text-foreground'
                )}
              >
                <Icon className='h-3.5 w-3.5' />
                <span className='hidden md:inline'>{item.label}</span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className='rounded-md bg-muted px-1.5 py-0.2 font-mono text-[10px] text-muted-foreground'>
                    {item.count}
                  </span>
                )}
              </Link>
            )
          })}
        </nav>

        {/* Right clean utility cluster */}
        <div className='flex items-center justify-end gap-1.5'>
          <Button
            variant='ghost'
            size='sm'
            onClick={() => setCloudDialogOpen(true)}
            title={
              isConnected
                ? wsConnected
                  ? lang === 'zh-CN'
                    ? 'LoomDeck Cloud · WebSocket 实时同步在线'
                    : 'LoomDeck Cloud · Live WebSocket sync active'
                  : lang === 'zh-CN'
                    ? 'LoomDeck Cloud · 已连接（实时通道重连中）'
                    : 'LoomDeck Cloud · Connected (reconnecting live sync)'
                : lang === 'zh-CN'
                  ? '登录云同步'
                  : 'Sign in for cloud sync'
            }
            aria-label={
              isConnected
                ? lang === 'zh-CN'
                  ? '云端同步与个人日志'
                  : 'Cloud sync & logs'
                : lang === 'zh-CN'
                  ? '登录云同步'
                  : 'Sign in for cloud sync'
            }
            className='h-8 gap-1.5 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground'
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                isConnected
                  ? wsConnected
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
                  : account.status === 'error'
                    ? 'bg-destructive'
                    : 'bg-muted-foreground/45'
              )}
            />
            <Cloud className='h-3.5 w-3.5' />
            <span className='hidden lg:inline max-w-[96px] truncate'>
              {isConnected
                ? account.user?.name || 'Cloud'
                : lang === 'zh-CN'
                  ? '云同步'
                  : 'Sync'}
            </span>
          </Button>
          <CommandPalette />
          <TodosDrawer />
          <Button
            variant='ghost'
            size='icon'
            onClick={toggleDarkMode}
            aria-label={
              isDark ? 'Switch to light theme' : 'Switch to dark theme'
            }
            className='h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground'
          >
            {isDark ? (
              <Sun className='h-4 w-4' />
            ) : (
              <Moon className='h-4 w-4' />
            )}
          </Button>
          <ThemePopover />
        </div>
      </div>

      <Dialog open={cloudDialogOpen} onOpenChange={setCloudDialogOpen}>
        <DialogContent className='max-w-3xl max-h-[88vh] overflow-y-auto'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2 text-base'>
              <Cloud className='h-4 w-4 text-primary' />
              <span>
                {lang === 'zh-CN'
                  ? 'LoomDeck Cloud · 账号、云同步与个人日志'
                  : 'LoomDeck Cloud · Account, Sync & Logs'}
              </span>
            </DialogTitle>
            <DialogDescription>
              {lang === 'zh-CN'
                ? '通过 GitHub、Google 或邮箱登录同步配置；已登录用户可直接在此内嵌查看自己的操作日志与云端快照。'
                : 'Sign in with GitHub, Google, or email to sync settings and inspect your personal logs inline.'}
            </DialogDescription>
          </DialogHeader>
          <CloudAccountPanel showEmbedByDefault={isConnected} />
        </DialogContent>
      </Dialog>
    </header>
  )
}
