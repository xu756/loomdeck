import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  Crown,
  ExternalLink,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  ScrollText,
  Send,
  Server,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import {
  QUERY_KEYS,
  useSaveSyncAccountMutation,
  useSyncAccountQuery,
  useThemeSettingsQuery,
} from '@/hooks/use-harbor-data'
import {
  DEFAULT_SYNC_ACCOUNT,
  DEFAULT_THEME_SETTINGS,
  openUrlsInTabs,
} from '@/lib/chrome-adapter'
import {
  buildOAuthStartUrl,
  createEmbedPortalUrl,
  DEFAULT_CLOUD_SERVER_URL,
  exchangeOAuthCodeCloud,
  fetchEmailPrefsCloud,
  loginWithEmailCloud,
  logoutCloudAccount,
  normalizeServerUrl,
  pullWorkspaceFromCloud,
  pushWorkspaceToCloud,
  refreshCloudProfile,
  sendTestDigestEmailCloud,
  updateEmailPrefsCloud,
} from '@/lib/cloud-sync'
import type { EmailReminderPrefs } from '@/types'

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 24 24' fill='currentColor' className={className} aria-hidden='true'>
      <path d='M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55v-2.16c-3.2.7-3.87-1.35-3.87-1.35-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11.1 11.1 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.59.23 2.76.11 3.05.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.13v3.16c0 .31.21.66.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z' />
    </svg>
  )
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 24 24' className={className} aria-hidden='true'>
      <path fill='#4285F4' d='M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.86c2.26-2.08 3.58-5.15 3.58-8.85Z' />
      <path fill='#34A853' d='M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.86-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.1A12 12 0 0 0 12 24Z' />
      <path fill='#FBBC05' d='M5.27 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l3.99-3.1Z' />
      <path fill='#EA4335' d='M12 4.75c1.76 0 3.34.61 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l3.99 3.1c.95-2.85 3.6-4.96 6.73-4.96Z' />
    </svg>
  )
}

export function CloudAccountPanel({
  showEmbedByDefault = false,
}: {
  showEmbedByDefault?: boolean
}) {
  const queryClient = useQueryClient()
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: account = DEFAULT_SYNC_ACCOUNT } = useSyncAccountQuery()
  const saveAccount = useSaveSyncAccountMutation()

  const lang = theme.language
  const isDark = theme.theme === 'ink-dark'
  const isConnected = account.status === 'connected' && Boolean(account.token)

  const [serverInput, setServerInput] = useState(
    account.serverUrl || DEFAULT_CLOUD_SERVER_URL
  )
  const [showServerConfig, setShowServerConfig] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [nickname, setNickname] = useState('')
  const [manualCode, setManualCode] = useState('')
  const [showCodeInput, setShowCodeInput] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const [embedOpen, setEmbedOpen] = useState(showEmbedByDefault)
  const [embedUrl, setEmbedUrl] = useState<string | null>(null)
  const [loadingEmbed, setLoadingEmbed] = useState(false)

  const [emailPanelOpen, setEmailPanelOpen] = useState(false)
  const [emailPrefs, setEmailPrefs] = useState<EmailReminderPrefs>({
    morningDigestEnabled: false,
    eveningSummaryEnabled: false,
    reminderEmailsEnabled: true,
  })
  const [mailReady, setMailReady] = useState<boolean | null>(null)

  useEffect(() => {
    setServerInput(account.serverUrl || DEFAULT_CLOUD_SERVER_URL)
  }, [account.serverUrl])

  useEffect(() => {
    if (!emailPanelOpen || !isConnected) return
    let active = true
    fetchEmailPrefsCloud(account)
      .then((res) => {
        if (!active) return
        setEmailPrefs(res.prefs)
        setMailReady(res.mailReady)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [emailPanelOpen, isConnected, account.token, account.serverUrl])

  useEffect(() => {
    function onPrefsUpdated(ev: Event) {
      const detail = (ev as CustomEvent<EmailReminderPrefs>).detail
      if (detail && typeof detail === 'object') {
        setEmailPrefs((prev) => ({ ...prev, ...detail }))
      }
    }
    window.addEventListener('loomdeck:email-prefs-updated', onPrefsUpdated)
    return () =>
      window.removeEventListener('loomdeck:email-prefs-updated', onPrefsUpdated)
  }, [])

  // 监听来自弹窗 OAuth 或内嵌 iframe 的消息
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (!event.data || typeof event.data !== 'object') return
      if (
        event.data.type === 'loomdeck:oauth-code' &&
        typeof event.data.code === 'string'
      ) {
        void handleExchangeCode(event.data.code)
      }
      if (event.data.type === 'loomdeck:sync-restored') {
        void handlePull(true)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [account, serverInput])

  // 当展开内嵌 iframe 面板时自动签发一次性免密票据
  useEffect(() => {
    if (!embedOpen || !isConnected) {
      setEmbedUrl(null)
      return
    }
    let active = true
    setLoadingEmbed(true)
    createEmbedPortalUrl(account, {
      theme: isDark ? 'dark' : 'light',
      tab: 'logs',
    })
      .then((url) => {
        if (active) setEmbedUrl(url)
      })
      .catch((err) => {
        if (active) {
          toast.error(
            err instanceof Error ? err.message : '加载内嵌日志面板失败'
          )
        }
      })
      .finally(() => {
        if (active) setLoadingEmbed(false)
      })
    return () => {
      active = false
    }
  }, [embedOpen, isConnected, account.token, account.serverUrl, isDark])

  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy('email')
    try {
      const { account: next, isNewUser } = await loginWithEmailCloud({
        serverUrl: serverInput,
        email,
        password,
        name: nickname,
      })
      queryClient.setQueryData(QUERY_KEYS.syncAccount, next)
      setPassword('')
      toast.success(
        isNewUser
          ? lang === 'zh-CN'
            ? '自动注册成功并已连接云同步！'
            : 'Registered & connected!'
          : lang === 'zh-CN'
            ? '登录成功，已连接 LoomDeck Cloud'
            : 'Signed in to LoomDeck Cloud'
      )
      // 首次登录后尝试拉取云端配置（若云端尚无数据则自动推送当前配置）
      const pullRes = await pullWorkspaceFromCloud(next).catch(() => null)
      if (pullRes?.hasRemote) {
        await queryClient.invalidateQueries()
        toast.success(
          lang === 'zh-CN'
            ? `已同步云端最新配置（v${pullRes.revision}）`
            : `Pulled cloud workspace v${pullRes.revision}`
        )
      } else {
        const pushRes = await pushWorkspaceToCloud(next, {
          force: true,
          source: 'manual',
        }).catch(() => null)
        if (pushRes) {
          queryClient.setQueryData(QUERY_KEYS.syncAccount, pushRes.account)
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '登录失败')
    } finally {
      setBusy(null)
    }
  }

  async function handleOAuth(provider: 'github' | 'google') {
    const normalized = normalizeServerUrl(serverInput)
    if (normalized !== account.serverUrl) {
      saveAccount.mutate({ ...account, serverUrl: normalized })
    }
    const url = buildOAuthStartUrl(normalized, provider)
    setShowCodeInput(true)
    await openUrlsInTabs([url])
    toast.info(
      lang === 'zh-CN'
        ? '已打开授权页，登录完成后扩展会自动接管同步'
        : 'OAuth tab opened. Extension will complete sign-in automatically.'
    )
  }

  async function handleExchangeCode(codeValue = manualCode) {
    if (!codeValue.trim() || busy) return
    setBusy('code')
    try {
      const next = await exchangeOAuthCodeCloud({
        serverUrl: serverInput,
        code: codeValue,
      })
      queryClient.setQueryData(QUERY_KEYS.syncAccount, next)
      setManualCode('')
      setShowCodeInput(false)
      toast.success(
        lang === 'zh-CN'
          ? `欢迎回来，${next.user?.name}`
          : `Signed in as ${next.user?.name}`
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '授权码无效')
    } finally {
      setBusy(null)
    }
  }

  async function handlePush(force = false) {
    if (busy) return
    setBusy('push')
    try {
      const res = await pushWorkspaceToCloud(account, {
        force,
        source: 'manual',
      })
      queryClient.setQueryData(QUERY_KEYS.syncAccount, res.account)
      toast.success(
        lang === 'zh-CN'
          ? `已推送到云端（v${res.revision} · ${res.summary.quickLinksCount} 快捷方式 / ${res.summary.groupsCount} 分组）`
          : `Pushed v${res.revision} to cloud`
      )
    } catch (err) {
      await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.syncAccount })
      const syncErr = err as Error & { code?: string; serverRevision?: number }
      if (syncErr.code === 'REVISION_CONFLICT') {
        toast.error(
          lang === 'zh-CN'
            ? `云端已有更新版本 v${syncErr.serverRevision}，请先点击「拉取云端」或「强制覆盖」`
            : `Cloud has newer revision v${syncErr.serverRevision}`
        )
      } else {
        toast.error(syncErr.message || '推送失败')
      }
    } finally {
      setBusy(null)
    }
  }

  async function handlePull(silent = false) {
    if (busy) return
    setBusy('pull')
    try {
      const res = await pullWorkspaceFromCloud(account)
      queryClient.setQueryData(QUERY_KEYS.syncAccount, res.account)
      if (!res.hasRemote) {
        if (!silent) {
          toast.info(
            lang === 'zh-CN'
              ? '云端尚无配置快照，请先推送当前本地配置'
              : 'No cloud workspace yet. Push local data first.'
          )
        }
        return
      }
      await queryClient.invalidateQueries()
      if (!silent) {
        toast.success(
          lang === 'zh-CN'
            ? `已从云端拉取 v${res.revision}（${res.restored?.quickLinksCount ?? 0} 快捷方式 / ${res.restored?.groupsCount ?? 0} 分组）`
            : `Pulled v${res.revision} from cloud`
        )
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '拉取失败')
    } finally {
      setBusy(null)
    }
  }

  async function handleRefreshProfile() {
    if (busy) return
    setBusy('refresh')
    try {
      const res = await refreshCloudProfile(account)
      queryClient.setQueryData(QUERY_KEYS.syncAccount, res.account)
      toast.success(lang === 'zh-CN' ? '已刷新云端账号状态' : 'Profile refreshed')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '刷新失败')
    } finally {
      setBusy(null)
    }
  }

  async function handleLogout() {
    if (busy) return
    setBusy('logout')
    try {
      const reset = await logoutCloudAccount(account)
      queryClient.setQueryData(QUERY_KEYS.syncAccount, reset)
      setEmbedOpen(false)
      setEmbedUrl(null)
      toast.success(lang === 'zh-CN' ? '已退出云端账号' : 'Signed out')
    } finally {
      setBusy(null)
    }
  }

  if (!isConnected) {
    return (
      <div className='space-y-4 rounded-xl border border-border/80 bg-background/70 p-4'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div className='space-y-0.5'>
            <div className='flex items-center gap-2 text-xs font-semibold text-foreground'>
              <Cloud className='h-4 w-4 text-primary' />
              <span>
                {lang === 'zh-CN'
                  ? '登录 LoomDeck Cloud 开启跨设备云同步'
                  : 'Sign in to LoomDeck Cloud'}
              </span>
            </div>
            <p className='text-[11px] text-muted-foreground'>
              {lang === 'zh-CN'
                ? '支持 GitHub、Google 或邮箱密码登录；未注册邮箱将自动注册并分配默认分组。'
                : 'Sign in with GitHub, Google, or email (auto-registers new emails).'}
            </p>
          </div>
          <Button
            type='button'
            size='sm'
            variant='ghost'
            className='h-7 gap-1 px-2 text-[11px] text-muted-foreground'
            onClick={() => setShowServerConfig((v) => !v)}
          >
            <Server className='h-3 w-3' />
            <span>{new URL(normalizeServerUrl(serverInput)).host}</span>
          </Button>
        </div>

        {showServerConfig && (
          <div className='space-y-1.5 rounded-lg border border-border/70 bg-muted/30 p-3'>
            <Label htmlFor='cloud-server-url' className='text-xs'>
              {lang === 'zh-CN' ? '云端服务地址' : 'Cloud Server URL'}
            </Label>
            <div className='flex gap-2'>
              <Input
                id='cloud-server-url'
                value={serverInput}
                onChange={(e) => setServerInput(e.target.value)}
                placeholder={DEFAULT_CLOUD_SERVER_URL}
                className='h-8 font-mono text-xs'
              />
              <Button
                type='button'
                size='sm'
                variant='outline'
                className='h-8 text-xs'
                onClick={() => setServerInput(DEFAULT_CLOUD_SERVER_URL)}
              >
                默认
              </Button>
            </div>
          </div>
        )}

        <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='gap-2'
            disabled={busy !== null}
            onClick={() => void handleOAuth('github')}
          >
            <GitHubIcon className='h-3.5 w-3.5' />
            <span>{lang === 'zh-CN' ? 'GitHub 一键登录' : 'Sign in with GitHub'}</span>
          </Button>
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='gap-2'
            disabled={busy !== null}
            onClick={() => void handleOAuth('google')}
          >
            <GoogleIcon className='h-3.5 w-3.5' />
            <span>{lang === 'zh-CN' ? 'Google 一键登录' : 'Sign in with Google'}</span>
          </Button>
        </div>

        {showCodeInput && (
          <div className='flex items-center gap-2 rounded-lg border border-dashed border-border p-2.5'>
            <Input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={
                lang === 'zh-CN'
                  ? '若浏览器未自动关闭授权页，可粘贴授权码到此处…'
                  : 'Paste one-time OAuth code if needed…'
              }
              className='h-8 font-mono text-xs'
            />
            <Button
              type='button'
              size='sm'
              className='h-8 shrink-0 text-xs'
              disabled={!manualCode.trim() || busy !== null}
              onClick={() => void handleExchangeCode()}
            >
              确认授权
            </Button>
          </div>
        )}

        <div className='relative flex items-center'>
          <Separator className='flex-1' />
          <span className='px-2.5 text-[11px] text-muted-foreground'>
            {lang === 'zh-CN' ? '或使用邮箱自动注册 / 登录' : 'Or email sign-in / auto-register'}
          </span>
          <Separator className='flex-1' />
        </div>

        <form onSubmit={handleEmailAuth} className='grid gap-2.5 sm:grid-cols-2'>
          <div className='space-y-1'>
            <Label htmlFor='sync-email' className='text-xs'>
              {lang === 'zh-CN' ? '邮箱' : 'Email'}
            </Label>
            <Input
              id='sync-email'
              type='email'
              required
              placeholder='you@example.com'
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className='h-8 text-xs'
            />
          </div>
          <div className='space-y-1'>
            <Label htmlFor='sync-password' className='text-xs'>
              {lang === 'zh-CN' ? '密码（至少 6 位）' : 'Password (6+ chars)'}
            </Label>
            <Input
              id='sync-password'
              type='password'
              required
              minLength={6}
              placeholder='未注册邮箱将自动创建账号'
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className='h-8 text-xs'
            />
          </div>
          <div className='space-y-1 sm:col-span-2'>
            <div className='flex flex-wrap items-center gap-2'>
              <Input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder={
                  lang === 'zh-CN'
                    ? '昵称（可选，新注册时使用）'
                    : 'Nickname (optional)'
                }
                className='h-8 flex-1 text-xs'
              />
              <Button
                type='submit'
                size='sm'
                className='h-8 gap-1.5'
                disabled={busy !== null}
              >
                {busy === 'email' && <Loader2 className='h-3.5 w-3.5 animate-spin' />}
                <span>{lang === 'zh-CN' ? '邮箱登录 / 注册' : 'Sign in / Register'}</span>
              </Button>
            </div>
          </div>
        </form>
      </div>
    )
  }

  return (
    <div className='space-y-4'>
      <div className='space-y-3 rounded-xl border border-border/80 bg-background/70 p-4'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div className='flex min-w-0 items-center gap-3'>
            <div className='flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-secondary text-sm font-semibold text-primary'>
              {account.user?.image ? (
                <img
                  src={account.user.image}
                  alt={account.user.name}
                  className='h-full w-full object-cover'
                />
              ) : (
                (account.user?.name?.[0] || 'L').toUpperCase()
              )}
            </div>
            <div className='min-w-0'>
              <div className='flex flex-wrap items-center gap-1.5'>
                <span className='truncate text-sm font-semibold'>
                  {account.user?.name || 'LoomDeck User'}
                </span>
                <Badge variant='secondary' className='h-5 gap-1 px-1.5 text-[10px]'>
                  <Crown className='h-3 w-3 text-primary' />
                  {account.user?.group?.name || 'Free 免费版'}
                </Badge>
                <Badge variant='outline' className='h-5 font-mono text-[10px]'>
                  v{account.revision}
                </Badge>
              </div>
              <p className='truncate text-[11px] text-muted-foreground'>
                {account.user?.email}
                {account.lastSyncedAt
                  ? ` · 上次同步 ${new Date(account.lastSyncedAt).toLocaleTimeString('zh-CN')}`
                  : ' · 尚未推送'}
              </p>
            </div>
          </div>

          <div className='flex items-center gap-1.5'>
            <Button
              type='button'
              size='sm'
              variant='ghost'
              className='h-8 px-2 text-xs'
              disabled={busy !== null}
              onClick={() => void handleRefreshProfile()}
              title='刷新账号与分组配额'
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${busy === 'refresh' ? 'animate-spin' : ''}`}
              />
            </Button>
            <Button
              type='button'
              size='sm'
              variant='outline'
              className='h-8 gap-1 text-xs'
              onClick={() =>
                void openUrlsInTabs([
                  `${normalizeServerUrl(account.serverUrl)}/${account.user?.isAdmin ? 'dashboard' : 'my'}`,
                ])
              }
            >
              <ExternalLink className='h-3.5 w-3.5' />
              <span>{lang === 'zh-CN' ? '管理控制台' : 'Console'}</span>
            </Button>
            <Button
              type='button'
              size='sm'
              variant='ghost'
              className='h-8 gap-1 text-xs text-destructive hover:text-destructive'
              disabled={busy !== null}
              onClick={() => void handleLogout()}
            >
              <LogOut className='h-3.5 w-3.5' />
              <span>{lang === 'zh-CN' ? '退出' : 'Sign out'}</span>
            </Button>
          </div>
        </div>

        <div className='flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3'>
          <div className='flex flex-wrap items-center gap-2'>
            <Button
              type='button'
              size='sm'
              className='h-8 gap-1.5 text-xs'
              disabled={busy !== null}
              onClick={() => void handlePush(false)}
            >
              {busy === 'push' ? (
                <Loader2 className='h-3.5 w-3.5 animate-spin' />
              ) : (
                <CloudUpload className='h-3.5 w-3.5' />
              )}
              <span>{lang === 'zh-CN' ? '推送到云端' : 'Push to cloud'}</span>
            </Button>
            <Button
              type='button'
              size='sm'
              variant='outline'
              className='h-8 gap-1.5 text-xs'
              disabled={busy !== null}
              onClick={() => void handlePull(false)}
            >
              {busy === 'pull' ? (
                <Loader2 className='h-3.5 w-3.5 animate-spin' />
              ) : (
                <CloudDownload className='h-3.5 w-3.5' />
              )}
              <span>{lang === 'zh-CN' ? '从云端拉取' : 'Pull from cloud'}</span>
            </Button>
            <Button
              type='button'
              size='sm'
              variant={embedOpen ? 'secondary' : 'outline'}
              className='h-8 gap-1.5 text-xs'
              onClick={() => setEmbedOpen((v) => !v)}
            >
              <ScrollText className='h-3.5 w-3.5' />
              <span>
                {embedOpen
                  ? lang === 'zh-CN'
                    ? '收起内嵌日志'
                    : 'Hide logs'
                  : lang === 'zh-CN'
                    ? '内嵌日志与快照'
                    : 'Embedded logs'}
              </span>
            </Button>
            <Button
              type='button'
              size='sm'
              variant={emailPanelOpen ? 'secondary' : 'outline'}
              className='h-8 gap-1.5 text-xs'
              onClick={() => setEmailPanelOpen((v) => !v)}
            >
              <Mail className='h-3.5 w-3.5' />
              <span>{lang === 'zh-CN' ? '每日邮件提醒' : 'Email digest'}</span>
            </Button>
          </div>

          <label className='flex cursor-pointer items-center gap-2 text-xs text-muted-foreground'>
            <span>{lang === 'zh-CN' ? '变更自动同步' : 'Auto sync'}</span>
            <Switch
              checked={account.autoSync}
              onCheckedChange={(autoSync) =>
                saveAccount.mutate({ ...account, autoSync })
              }
            />
          </label>
        </div>

        {emailPanelOpen && (
          <div className='space-y-2.5 rounded-xl border border-border/70 bg-muted/30 p-3 text-xs'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <div className='font-medium text-foreground'>
                {lang === 'zh-CN'
                  ? '邮件提醒设置（默认关闭 · 仅开启且有任务时推送）'
                  : 'Email Reminders (Opt-in · Sent only when tasks exist)'}
              </div>
              <Badge variant='outline' className='text-[10px]'>
                {mailReady === false ? '服务端待配置 Resend' : account.user?.email}
              </Badge>
            </div>
            <p className='text-[11px] text-muted-foreground'>
              {lang === 'zh-CN'
                ? '单条待办可在右上角「待办」抽屉中单独指定具体邮件提醒时间（如今天 14:30）。'
                : 'You can also schedule exact-time email reminders on individual todos in the Todos drawer.'}
            </p>
            <div className='grid gap-2 sm:grid-cols-3'>
              <label className='flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/70 px-2.5 py-2'>
                <span>早 08:00 有待办时提醒</span>
                <Switch
                  checked={emailPrefs.morningDigestEnabled}
                  onCheckedChange={async (checked) => {
                    const next = { ...emailPrefs, morningDigestEnabled: checked }
                    setEmailPrefs(next)
                    try {
                      await updateEmailPrefsCloud(account, next)
                      toast.success('已更新早 8 点提醒设置')
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : '更新失败')
                    }
                  }}
                />
              </label>
              <label className='flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/70 px-2.5 py-2'>
                <span>晚 21:00 有任务时总结</span>
                <Switch
                  checked={emailPrefs.eveningSummaryEnabled}
                  onCheckedChange={async (checked) => {
                    const next = { ...emailPrefs, eveningSummaryEnabled: checked }
                    setEmailPrefs(next)
                    try {
                      await updateEmailPrefsCloud(account, next)
                      toast.success('已更新晚 9 点总结设置')
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : '更新失败')
                    }
                  }}
                />
              </label>
              <label className='flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/70 px-2.5 py-2'>
                <span>系统与订阅提醒</span>
                <Switch
                  checked={emailPrefs.reminderEmailsEnabled}
                  onCheckedChange={async (checked) => {
                    const next = { ...emailPrefs, reminderEmailsEnabled: checked }
                    setEmailPrefs(next)
                    try {
                      await updateEmailPrefsCloud(account, next)
                      toast.success('已更新系统提醒设置')
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : '更新失败')
                    }
                  }}
                />
              </label>
            </div>
            <div className='flex flex-wrap gap-2'>
              <Button
                type='button'
                size='sm'
                variant='outline'
                className='h-7 gap-1 text-[11px]'
                disabled={busy !== null}
                onClick={async () => {
                  setBusy('test-morning')
                  try {
                    await sendTestDigestEmailCloud(account, 'morning')
                    toast.success('已发送早 8 点测试待办提醒邮件')
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : '发送失败')
                  } finally {
                    setBusy(null)
                  }
                }}
              >
                <Send className='h-3 w-3' />
                测试早 8 点提醒
              </Button>
              <Button
                type='button'
                size='sm'
                variant='outline'
                className='h-7 gap-1 text-[11px]'
                disabled={busy !== null}
                onClick={async () => {
                  setBusy('test-evening')
                  try {
                    await sendTestDigestEmailCloud(account, 'evening')
                    toast.success('已发送晚 9 点测试完成总结邮件')
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : '发送失败')
                  } finally {
                    setBusy(null)
                  }
                }}
              >
                <Send className='h-3 w-3' />
                测试晚 9 点总结
              </Button>
            </div>
          </div>
        )}

        {account.lastError && (
          <div className='flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive'>
            <span>{account.lastError}</span>
            <Button
              type='button'
              size='sm'
              variant='outline'
              className='h-6 px-2 text-[11px]'
              onClick={() => void handlePush(true)}
            >
              强制覆盖云端
            </Button>
          </div>
        )}
      </div>

      {embedOpen && (
        <div className='overflow-hidden rounded-xl border border-border/80 bg-card/70'>
          <div className='flex items-center justify-between border-b border-border/60 px-3.5 py-2 text-xs'>
            <span className='font-medium text-foreground'>
              {lang === 'zh-CN'
                ? 'LoomDeck Cloud · 个人日志与云端快照（内嵌视图）'
                : 'LoomDeck Cloud · Embedded Logs & Snapshots'}
            </span>
            <span className='font-mono text-[10px] text-muted-foreground'>
              {new URL(normalizeServerUrl(account.serverUrl)).host}/embed
            </span>
          </div>
          {loadingEmbed || !embedUrl ? (
            <div className='flex h-[460px] items-center justify-center gap-2 text-xs text-muted-foreground'>
              <Loader2 className='h-4 w-4 animate-spin' />
              <span>正在建立安全内嵌会话…</span>
            </div>
          ) : (
            <iframe
              src={embedUrl}
              title='LoomDeck Cloud Embedded Portal'
              className='h-[500px] w-full border-0 bg-background'
              sandbox='allow-scripts allow-same-origin allow-forms allow-popups'
            />
          )}
        </div>
      )}
    </div>
  )
}
