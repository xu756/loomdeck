import { useCallback, useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Cloud,
  CloudDownload,
  CloudUpload,
  Crown,
  ExternalLink,
  GitMerge,
  History,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  RotateCcw,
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
  DEFAULT_CLOUD_SERVER_URL,
  exchangeOAuthCodeCloud,
  fetchCloudSnapshots,
  fetchEmailPrefsCloud,
  loginWithEmailCloud,
  logoutCloudAccount,
  normalizeServerUrl,
  pullWorkspaceFromCloud,
  pushWorkspaceToCloud,
  refreshCloudProfile,
  resolveCloudSyncConflict,
  restoreCloudSnapshot,
  sendRegisterCodeCloud,
  sendTestDigestEmailCloud,
  updateEmailPrefsCloud,
  type CloudSyncSnapshot,
} from '@/lib/cloud-sync'
import type { EmailReminderPrefs } from '@/types'

function formatSnapshotBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const SOURCE_LABELS: Record<string, string> = {
  manual: '手动',
  auto: '自动',
  restore: '恢复',
  web: 'Web',
}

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
  showVersionsByDefault = false,
}: {
  showVersionsByDefault?: boolean
}) {
  const queryClient = useQueryClient()
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const { data: account = DEFAULT_SYNC_ACCOUNT } = useSyncAccountQuery()
  const saveAccount = useSaveSyncAccountMutation()

  const lang = theme.language
  const isConnected = account.status === 'connected' && Boolean(account.token)

  const [serverInput, setServerInput] = useState(
    account.serverUrl || DEFAULT_CLOUD_SERVER_URL
  )
  const [showServerConfig, setShowServerConfig] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [needVerifyCode, setNeedVerifyCode] = useState(false)
  const [verifyCode, setVerifyCode] = useState('')
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [sendingCode, setSendingCode] = useState(false)
  const [manualCode, setManualCode] = useState('')
  const [showCodeInput, setShowCodeInput] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const [versionsOpen, setVersionsOpen] = useState(showVersionsByDefault)
  const [snapshots, setSnapshots] = useState<CloudSyncSnapshot[]>([])
  const [maxSnapshots, setMaxSnapshots] = useState<number>(
    account.user?.group?.maxSyncSnapshots ?? 10
  )
  const [loadingSnapshots, setLoadingSnapshots] = useState(false)
  const [snapshotsError, setSnapshotsError] = useState<string | null>(null)
  const [restoringId, setRestoringId] = useState<string | null>(null)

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
    if (account.user?.group?.maxSyncSnapshots) {
      setMaxSnapshots(account.user.group.maxSyncSnapshots)
    }
  }, [account.user?.group?.maxSyncSnapshots])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const loadSnapshots = useCallback(async () => {
    if (!isConnected) return
    setLoadingSnapshots(true)
    setSnapshotsError(null)
    try {
      const res = await fetchCloudSnapshots(account)
      setSnapshots(res.snapshots)
      setMaxSnapshots(res.maxSyncSnapshots)
    } catch (err) {
      setSnapshotsError(
        err instanceof Error ? err.message : '加载版本列表失败'
      )
    } finally {
      setLoadingSnapshots(false)
    }
  }, [isConnected, account.token, account.serverUrl])

  useEffect(() => {
    if (!versionsOpen || !isConnected) return
    void loadSnapshots()
  }, [versionsOpen, isConnected, account.revision, loadSnapshots])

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

  // 监听来自弹窗 OAuth 的回调消息
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (!event.data || typeof event.data !== 'object') return
      if (
        event.data.type === 'loomdeck:oauth-code' &&
        typeof event.data.code === 'string'
      ) {
        void handleExchangeCode(event.data.code)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [account, serverInput])

  const invalidateWorkspaceQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.syncAccount }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.theme }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.search }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.quickLinks }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.quickLinkGroups }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.savedSessions }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.manualGroups }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.todos }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.readingQueue }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.accelerator }),
    ])
  }

  const requestVerifyCode = async (targetEmail: string) => {
    if (sendingCode || cooldown > 0) return
    setSendingCode(true)
    try {
      const res = await sendRegisterCodeCloud({
        serverUrl: serverInput,
        email: targetEmail,
      })
      setCooldown(60)
      if (res.devCode) {
        setDevCodeHint(res.devCode)
        toast.info(`本地开发测试验证码：${res.devCode}`)
      } else {
        setDevCodeHint(null)
        toast.success(`验证码已发送至 ${targetEmail}`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '发送验证码失败')
    } finally {
      setSendingCode(false)
    }
  }

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || password.length < 6) return
    setBusy('email')
    try {
      const { account: next, isNewUser } = await loginWithEmailCloud({
        serverUrl: serverInput,
        email,
        password,
        verifyCode: needVerifyCode ? verifyCode.trim() : undefined,
      })
      queryClient.setQueryData(QUERY_KEYS.syncAccount, next)
      setPassword('')
      setVerifyCode('')
      setNeedVerifyCode(false)
      setDevCodeHint(null)
      toast.success(
        isNewUser
          ? lang === 'zh-CN'
            ? '验证成功，已注册并连接云同步'
            : 'Registered & connected'
          : lang === 'zh-CN'
            ? '登录成功'
            : 'Signed in'
      )

      // 首次连接自动拉取或初始化推送
      const pullRes = await pullWorkspaceFromCloud(next).catch(() => null)
      if (pullRes?.hasRemote) {
        await invalidateWorkspaceQueries()
        toast.info(`已同步云端配置（v${pullRes.revision}）`)
      } else {
        const pushRes = await pushWorkspaceToCloud(next, {
          force: true,
          source: 'auto',
        }).catch(() => null)
        if (pushRes) {
          await queryClient.invalidateQueries({
            queryKey: QUERY_KEYS.syncAccount,
          })
        }
      }
      setVersionsOpen(true)
    } catch (err) {
      const typed = err as Error & { code?: string }
      if (typed.code === 'VERIFY_CODE_REQUIRED') {
        setNeedVerifyCode(true)
        void requestVerifyCode(email.trim())
        return
      }
      toast.error(typed instanceof Error ? typed.message : '邮箱登录失败')
    } finally {
      setBusy(null)
    }
  }

  const handleOAuth = async (provider: 'github' | 'google') => {
    const startUrl = buildOAuthStartUrl(serverInput, provider)
    setShowCodeInput(true)
    if (typeof window !== 'undefined' && window.open) {
      const popup = window.open(
        startUrl,
        'loomdeck-oauth',
        'width=540,height=720,noopener=no'
      )
      if (popup) return
    }
    await openUrlsInTabs([startUrl])
  }

  const handleExchangeCode = async (codeOverride?: string) => {
    const code = (codeOverride ?? manualCode).trim()
    if (!code) return
    setBusy('oauth')
    try {
      const next = await exchangeOAuthCodeCloud({
        serverUrl: serverInput,
        code,
      })
      queryClient.setQueryData(QUERY_KEYS.syncAccount, next)
      setManualCode('')
      setShowCodeInput(false)
      toast.success(
        lang === 'zh-CN'
          ? `欢迎，${next.user?.name || ''}`
          : `Welcome, ${next.user?.name || ''}`
      )
      const pullRes = await pullWorkspaceFromCloud(next).catch(() => null)
      if (pullRes?.hasRemote) {
        await invalidateWorkspaceQueries()
      }
      setVersionsOpen(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '授权码兑换失败')
    } finally {
      setBusy(null)
    }
  }

  const handlePush = async (force = false) => {
    setBusy('push')
    try {
      const res = await pushWorkspaceToCloud(account, {
        force,
        source: 'manual',
      })
      queryClient.setQueryData(QUERY_KEYS.syncAccount, res.account)
      if (res.unchanged) {
        toast.info(
          lang === 'zh-CN'
            ? `内容与云端 v${res.revision} 一致，未生成重复版本`
            : `Already up to date with cloud v${res.revision}`
        )
      } else {
        toast.success(
          `已推送 v${res.revision}（${res.summary.quickLinksCount} 链接 · ${res.summary.groupsCount} 分组）`
        )
      }
      if (versionsOpen) {
        void loadSnapshots()
      }
    } catch (err) {
      await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.syncAccount })
      const typed = err as Error & { code?: string }
      if (typed.code === 'REVISION_CONFLICT') {
        toast.warning('检测到多设备版本冲突，请在下方选择合并或覆盖方式')
      } else {
        toast.error(typed.message || '推送失败')
      }
    } finally {
      setBusy(null)
    }
  }

  const handleResolveConflict = async (
    strategy: 'merge' | 'local' | 'remote'
  ) => {
    setBusy(`conflict-${strategy}`)
    try {
      const res = await resolveCloudSyncConflict(account, strategy)
      queryClient.setQueryData(QUERY_KEYS.syncAccount, res.account)
      await invalidateWorkspaceQueries()
      if (strategy === 'merge') {
        toast.success(`已智能合并本地与云端配置（v${res.revision}）`)
      } else if (strategy === 'local') {
        toast.success(`已以本地配置为准覆盖云端（v${res.revision}）`)
      } else {
        toast.success(`已以云端配置为准同步到本地（v${res.revision}）`)
      }
      if (versionsOpen) {
        void loadSnapshots()
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '冲突处理失败')
    } finally {
      setBusy(null)
    }
  }

  const handlePull = async (silent = false) => {
    setBusy('pull')
    try {
      const res = await pullWorkspaceFromCloud(account)
      if (!res.hasRemote) {
        if (!silent) toast.info('云端尚无配置，请先推送')
        return
      }
      await invalidateWorkspaceQueries()
      if (!silent) {
        toast.success(`已拉取云端 v${res.revision}`)
      }
    } catch (err) {
      if (!silent) toast.error(err instanceof Error ? err.message : '拉取失败')
    } finally {
      setBusy(null)
    }
  }

  const handleRestoreSnapshot = async (snap: CloudSyncSnapshot) => {
    setRestoringId(snap.id)
    try {
      const res = await restoreCloudSnapshot(account, snap.id)
      queryClient.setQueryData(QUERY_KEYS.syncAccount, res.account)
      await invalidateWorkspaceQueries()
      toast.success(`已恢复 v${snap.revision}（新版本 v${res.revision}）`)
      void loadSnapshots()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '恢复失败')
    } finally {
      setRestoringId(null)
    }
  }

  const handleRefreshProfile = async () => {
    setBusy('refresh')
    try {
      const res = await refreshCloudProfile(account)
      queryClient.setQueryData(QUERY_KEYS.syncAccount, res.account)
      if (versionsOpen) {
        await loadSnapshots()
      }
      toast.success('已刷新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '刷新失败')
    } finally {
      setBusy(null)
    }
  }

  const handleLogout = async () => {
    setBusy('logout')
    try {
      const reset = await logoutCloudAccount(account)
      queryClient.setQueryData(QUERY_KEYS.syncAccount, reset)
      setVersionsOpen(false)
      setSnapshots([])
      toast.success(lang === 'zh-CN' ? '已退出登录' : 'Signed out')
    } finally {
      setBusy(null)
    }
  }

  if (!isConnected) {
    return (
      <div className='space-y-3.5 rounded-xl border border-border/80 bg-background/70 p-4'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div className='flex items-center gap-2 text-xs font-medium text-foreground'>
            <Cloud className='h-4 w-4 text-primary' />
            <span>
              {lang === 'zh-CN'
                ? '已注册邮箱直接密码登录，新邮箱需验证码验证'
                : 'Sign in with password, or verify code for new emails'}
            </span>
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
          <div className='flex gap-2 rounded-lg border border-border/70 bg-muted/30 p-2.5'>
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
              className='h-8 shrink-0 text-xs'
              onClick={() => setServerInput(DEFAULT_CLOUD_SERVER_URL)}
            >
              默认
            </Button>
          </div>
        )}

        <div className='grid grid-cols-2 gap-2'>
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='gap-2'
            disabled={busy !== null}
            onClick={() => void handleOAuth('github')}
          >
            <GitHubIcon className='h-3.5 w-3.5' />
            <span>GitHub</span>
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
            <span>Google</span>
          </Button>
        </div>

        {showCodeInput && (
          <div className='flex items-center gap-2 rounded-lg border border-dashed border-border p-2'>
            <Input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={lang === 'zh-CN' ? '粘贴一次性授权码…' : 'Paste OAuth code…'}
              className='h-8 font-mono text-xs'
            />
            <Button
              type='button'
              size='sm'
              className='h-8 shrink-0 text-xs'
              disabled={!manualCode.trim() || busy !== null}
              onClick={() => void handleExchangeCode()}
            >
              确认
            </Button>
          </div>
        )}

        <div className='relative flex items-center'>
          <Separator className='flex-1' />
          <span className='px-2.5 text-[11px] text-muted-foreground'>
            {lang === 'zh-CN' ? '或邮箱登录' : 'or email'}
          </span>
          <Separator className='flex-1' />
        </div>

        <form onSubmit={handleEmailAuth} className='space-y-2.5'>
          <div className='flex flex-col gap-2 sm:flex-row sm:items-end'>
            <div className='flex-1 space-y-1'>
              <Label htmlFor='sync-email' className='text-xs'>
                {lang === 'zh-CN' ? '邮箱' : 'Email'}
              </Label>
              <Input
                id='sync-email'
                type='email'
                required
                placeholder='you@example.com'
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  if (needVerifyCode) {
                    setNeedVerifyCode(false)
                    setVerifyCode('')
                    setDevCodeHint(null)
                  }
                }}
                className='h-8 text-xs'
              />
            </div>
            <div className='flex-1 space-y-1'>
              <Label htmlFor='sync-password' className='text-xs'>
                {lang === 'zh-CN' ? '密码' : 'Password'}
              </Label>
              <Input
                id='sync-password'
                type='password'
                required
                minLength={6}
                placeholder={lang === 'zh-CN' ? '至少 6 位' : '6+ chars'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className='h-8 text-xs'
              />
            </div>
            {!needVerifyCode && (
              <Button
                type='submit'
                size='sm'
                className='h-8 shrink-0 gap-1.5'
                disabled={busy !== null}
              >
                {busy === 'email' && <Loader2 className='h-3.5 w-3.5 animate-spin' />}
                <span>{lang === 'zh-CN' ? '继续' : 'Continue'}</span>
              </Button>
            )}
          </div>

          {needVerifyCode && (
            <div className='space-y-1.5 rounded-lg border border-border/70 bg-muted/30 p-2.5'>
              <div className='flex flex-wrap items-center gap-2'>
                <Input
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  required
                  maxLength={6}
                  inputMode='numeric'
                  placeholder={lang === 'zh-CN' ? '输入 6 位邮箱验证码' : '6-digit code'}
                  className='h-8 flex-1 font-mono text-xs tracking-widest'
                />
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  className='h-8 shrink-0 text-xs'
                  disabled={sendingCode || cooldown > 0}
                  onClick={() => void requestVerifyCode(email.trim())}
                >
                  {sendingCode
                    ? '发送中…'
                    : cooldown > 0
                      ? `${cooldown}s`
                      : '重新发送'}
                </Button>
                <Button
                  type='submit'
                  size='sm'
                  className='h-8 shrink-0 gap-1.5 text-xs'
                  disabled={busy !== null || verifyCode.trim().length < 6}
                >
                  {busy === 'email' && <Loader2 className='h-3.5 w-3.5 animate-spin' />}
                  <span>{lang === 'zh-CN' ? '验证并注册' : 'Verify'}</span>
                </Button>
              </div>
              {devCodeHint && (
                <p className='font-mono text-[11px] text-muted-foreground'>
                  本地测试验证码：{devCodeHint}
                </p>
              )}
            </div>
          )}
        </form>
      </div>
    )
  }

  return (
    <div className='space-y-3.5'>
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
                {account.conflict ? (
                  <Badge variant='warning' className='h-5 px-1.5 text-[10px]'>
                    {lang === 'zh-CN' ? '版本冲突' : 'Conflict'}
                  </Badge>
                ) : account.localDirty ? (
                  <Badge
                    variant='outline'
                    className='h-5 border-amber-500/40 bg-amber-500/10 px-1.5 text-[10px] text-amber-700 dark:text-amber-300'
                  >
                    {lang === 'zh-CN' ? '有未同步修改' : 'Pending sync'}
                  </Badge>
                ) : null}
              </div>
              <p className='truncate text-[11px] text-muted-foreground'>
                {account.user?.email}
                {account.lastSyncedAt
                  ? ` · ${new Date(account.lastSyncedAt).toLocaleTimeString('zh-CN')}`
                  : ''}
              </p>
            </div>
          </div>

          <div className='flex items-center gap-1'>
            <Button
              type='button'
              size='sm'
              variant='ghost'
              className='h-8 px-2 text-xs'
              disabled={busy !== null}
              onClick={() => void handleRefreshProfile()}
              title='刷新'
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
              <span>{lang === 'zh-CN' ? '控制台' : 'Console'}</span>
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
          <div className='flex flex-wrap items-center gap-1.5'>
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
              <span>{lang === 'zh-CN' ? '推送' : 'Push'}</span>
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
              <span>{lang === 'zh-CN' ? '拉取' : 'Pull'}</span>
            </Button>
            <Button
              type='button'
              size='sm'
              variant={versionsOpen ? 'secondary' : 'outline'}
              className='h-8 gap-1.5 text-xs'
              onClick={() => setVersionsOpen((v) => !v)}
            >
              <History className='h-3.5 w-3.5' />
              <span>{lang === 'zh-CN' ? '版本列表' : 'Versions'}</span>
            </Button>
            <Button
              type='button'
              size='sm'
              variant={emailPanelOpen ? 'secondary' : 'outline'}
              className='h-8 gap-1.5 text-xs'
              onClick={() => setEmailPanelOpen((v) => !v)}
            >
              <Mail className='h-3.5 w-3.5' />
              <span>{lang === 'zh-CN' ? '邮件提醒' : 'Email'}</span>
            </Button>
          </div>

          <label
            className='flex cursor-pointer items-center gap-2 text-xs text-muted-foreground'
            title={
              lang === 'zh-CN'
                ? '打开时与每 3 小时自动检查同步，仅在内容变化时生成新版本'
                : 'Auto-checks on open and every 3 hours; creates a version only when content differs'
            }
          >
            <span>{lang === 'zh-CN' ? '定时同步 (3h)' : 'Auto sync (3h)'}</span>
            <Switch
              checked={account.autoSync}
              onCheckedChange={(autoSync) =>
                saveAccount.mutate({ ...account, autoSync })
              }
            />
          </label>
        </div>

        {account.conflict && (
          <div className='space-y-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs'>
            <div className='flex items-start gap-2'>
              <AlertTriangle className='mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400' />
              <div className='min-w-0 space-y-0.5'>
                <p className='font-medium text-foreground'>
                  {lang === 'zh-CN'
                    ? `多设备版本冲突：云端已有 v${account.conflict.remoteRevision}，本地基于 v${account.revision} 也有修改`
                    : `Sync conflict: cloud is v${account.conflict.remoteRevision} while local changed from v${account.revision}`}
                </p>
                <p className='text-[11px] text-muted-foreground'>
                  {account.conflict.remoteDeviceName
                    ? `云端来源：${account.conflict.remoteDeviceName}`
                    : '其他设备更新了云端配置'}
                  {account.conflict.remoteUpdatedAt
                    ? ` · ${new Date(account.conflict.remoteUpdatedAt).toLocaleString('zh-CN')}`
                    : ''}
                  {' · 智能合并会保留双方新增的快捷方式、会话、待办与阅读队列。'}
                </p>
              </div>
            </div>
            <div className='flex flex-wrap gap-2'>
              <Button
                type='button'
                size='sm'
                className='h-7 gap-1.5 text-[11px]'
                disabled={busy !== null}
                onClick={() => void handleResolveConflict('merge')}
              >
                {busy === 'conflict-merge' ? (
                  <Loader2 className='h-3 w-3 animate-spin' />
                ) : (
                  <GitMerge className='h-3 w-3' />
                )}
                <span>{lang === 'zh-CN' ? '智能合并（推荐）' : 'Smart merge'}</span>
              </Button>
              <Button
                type='button'
                size='sm'
                variant='outline'
                className='h-7 gap-1 text-[11px]'
                disabled={busy !== null}
                onClick={() => void handleResolveConflict('local')}
              >
                {busy === 'conflict-local' && (
                  <Loader2 className='h-3 w-3 animate-spin' />
                )}
                <span>{lang === 'zh-CN' ? '以本地为准' : 'Keep local'}</span>
              </Button>
              <Button
                type='button'
                size='sm'
                variant='outline'
                className='h-7 gap-1 text-[11px]'
                disabled={busy !== null}
                onClick={() => void handleResolveConflict('remote')}
              >
                {busy === 'conflict-remote' && (
                  <Loader2 className='h-3 w-3 animate-spin' />
                )}
                <span>{lang === 'zh-CN' ? '以云端为准' : 'Use cloud'}</span>
              </Button>
            </div>
          </div>
        )}

        {emailPanelOpen && (
          <div className='space-y-2.5 rounded-xl border border-border/70 bg-muted/30 p-3 text-xs'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <span className='font-medium text-foreground'>
                {lang === 'zh-CN' ? '邮件提醒（默认关闭）' : 'Email reminders'}
              </span>
              <Badge variant='outline' className='text-[10px]'>
                {mailReady === false ? '待配置 Resend' : account.user?.email}
              </Badge>
            </div>
            <div className='grid gap-2 sm:grid-cols-3'>
              <label className='flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/70 px-2.5 py-2'>
                <span>08:00 晨间待办</span>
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
                <span>21:00 晚间复盘</span>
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
                <span>系统通知</span>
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
                    toast.success(`已发送早报至 ${account.user?.email}`)
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : '发送失败')
                  } finally {
                    setBusy(null)
                  }
                }}
              >
                <Send className='h-3 w-3' />
                测试早报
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
                    toast.success(`已发送晚报至 ${account.user?.email}`)
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : '发送失败')
                  } finally {
                    setBusy(null)
                  }
                }}
              >
                <Send className='h-3 w-3' />
                测试晚报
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
              onClick={() => void handlePush(false)}
            >
              重试
            </Button>
          </div>
        )}
      </div>

      {versionsOpen && (
        <div className='overflow-hidden rounded-xl border border-border/80 bg-card/70'>
          <div className='flex items-center justify-between border-b border-border/60 px-3.5 py-2 text-xs'>
            <div className='flex flex-wrap items-center gap-2 font-medium text-foreground'>
              <History className='h-3.5 w-3.5 text-primary' />
              <span>{lang === 'zh-CN' ? '云端版本列表' : 'Version History'}</span>
              <span className='font-mono text-[11px] font-normal text-muted-foreground'>
                ({snapshots.length}/{maxSnapshots})
              </span>
              <span className='hidden sm:inline text-[10px] font-normal text-muted-foreground'>
                {lang === 'zh-CN'
                  ? '仅内容变化时生成，超出自动覆盖旧版本'
                  : 'Rolling limit, oldest auto-pruned'}
              </span>
            </div>
            <Button
              type='button'
              size='sm'
              variant='ghost'
              className='h-6 gap-1 px-2 text-[11px] text-muted-foreground'
              disabled={loadingSnapshots}
              onClick={() => void loadSnapshots()}
            >
              <RefreshCw
                className={`h-3 w-3 ${loadingSnapshots ? 'animate-spin' : ''}`}
              />
              <span>{lang === 'zh-CN' ? '刷新' : 'Refresh'}</span>
            </Button>
          </div>

          {loadingSnapshots && snapshots.length === 0 ? (
            <div className='flex h-36 items-center justify-center gap-2 text-xs text-muted-foreground'>
              <Loader2 className='h-4 w-4 animate-spin' />
              <span>{lang === 'zh-CN' ? '加载版本列表…' : 'Loading…'}</span>
            </div>
          ) : snapshotsError ? (
            <div className='flex h-36 flex-col items-center justify-center gap-2 text-xs text-muted-foreground'>
              <span>{snapshotsError}</span>
              <Button
                type='button'
                size='sm'
                variant='outline'
                className='h-7 text-xs'
                onClick={() => void loadSnapshots()}
              >
                重试
              </Button>
            </div>
          ) : snapshots.length === 0 ? (
            <div className='py-10 text-center text-xs text-muted-foreground'>
              {lang === 'zh-CN'
                ? '暂无历史版本，点击「推送」即可保存云端快照'
                : 'No versions yet. Click Push to save your first snapshot.'}
            </div>
          ) : (
            <div className='max-h-[320px] divide-y divide-border/60 overflow-y-auto'>
              {snapshots.map((snap) => {
                const isCurrent = snap.revision === account.revision
                const isRestoring = restoringId === snap.id
                return (
                  <div
                    key={snap.id}
                    className='flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-muted/35'
                  >
                    <div className='min-w-0 space-y-0.5'>
                      <div className='flex flex-wrap items-center gap-1.5'>
                        <Badge
                          variant={isCurrent ? 'default' : 'secondary'}
                          className='h-5 font-mono text-[10px]'
                        >
                          v{snap.revision}
                        </Badge>
                        <Badge variant='outline' className='h-5 text-[10px]'>
                          {SOURCE_LABELS[snap.source] || snap.source}
                        </Badge>
                        {isCurrent && (
                          <span className='text-[10px] font-medium text-primary'>
                            当前版本
                          </span>
                        )}
                        <span className='text-[11px] text-muted-foreground'>
                          {snap.summary?.quickLinksCount ?? 0} 链接 ·{' '}
                          {snap.summary?.groupsCount ?? 0} 分组 ·{' '}
                          {snap.summary?.todosCount ?? 0} 待办
                        </span>
                      </div>
                      <div className='truncate text-[11px] text-muted-foreground'>
                        {new Date(snap.createdAt).toLocaleString('zh-CN')} ·{' '}
                        {snap.deviceName} · {formatSnapshotBytes(snap.sizeBytes)}
                      </div>
                    </div>

                    <Button
                      type='button'
                      size='sm'
                      variant='outline'
                      className='h-7 shrink-0 gap-1 px-2 text-[11px]'
                      disabled={restoringId !== null}
                      onClick={() => void handleRestoreSnapshot(snap)}
                    >
                      {isRestoring ? (
                        <Loader2 className='h-3 w-3 animate-spin' />
                      ) : (
                        <RotateCcw className='h-3 w-3' />
                      )}
                      <span>{lang === 'zh-CN' ? '恢复' : 'Restore'}</span>
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
