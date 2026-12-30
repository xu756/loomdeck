import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { QUERY_KEYS, useSyncAccountQuery } from '@/hooks/use-harbor-data'
import { DEFAULT_SYNC_ACCOUNT } from '@/lib/chrome-adapter'
import {
  AUTO_SYNC_INTERVAL_MS,
  getCloudClientId,
  performSmartCloudSync,
  requestWsTicketCloud,
  STARTUP_SYNC_COOLDOWN_MS,
} from '@/lib/cloud-sync'

interface CloudRealtimeMessage {
  type:
    | 'connected'
    | 'pong'
    | 'sync_updated'
    | 'email_prefs_updated'
    | 'reminder_sent'
    | 'device_revoked'
  revision?: number
  deviceName?: string
  todoId?: string
  todoTitle?: string
  prefs?: {
    morningDigestEnabled: boolean
    eveningSummaryEnabled: boolean
    reminderEmailsEnabled: boolean
  }
}

/**
 * 扩展端云同步调度 + 原生 WebSocket 实时通知 Hook：
 * 1. 打开工作区时同步校验一次（多标签页 30 秒内去重），仅在内容与云端不一致时生成版本；
 * 2. 开启自动同步时每 3 小时后台定期检查同步一次；
 * 3. 连接 Cloudflare Durable Object UserSyncHub 接收其他设备更新：
 *    - 本地无未同步修改 -> 自动拉取最新配置；
 *    - 本地也有未同步修改 -> 标记多设备冲突并提示用户一键智能合并/选择，不覆盖本地修改。
 */
export function useCloudRealtimeSync() {
  const queryClient = useQueryClient()
  const { data: account = DEFAULT_SYNC_ACCOUNT } = useSyncAccountQuery()
  const [wsConnected, setWsConnected] = useState(false)
  const accountRef = useRef(account)
  accountRef.current = account
  const syncingRef = useRef(false)
  const startupCheckedTokenRef = useRef<string | null>(null)

  const enabled = account.status === 'connected' && Boolean(account.token)

  const invalidateAllWorkspaceQueries = useCallback(async () => {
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
  }, [queryClient])

  const runSmartSyncCheck = useCallback(
    async (
      trigger: 'startup' | 'periodic',
      options?: { notifyPulledDevice?: string; forceCheck?: boolean }
    ) => {
      const current = accountRef.current
      if (
        current.status !== 'connected' ||
        !current.token ||
        !current.autoSync
      ) {
        return
      }
      if (
        !options?.forceCheck &&
        trigger === 'startup' &&
        current.lastAutoCheckAt &&
        Date.now() - current.lastAutoCheckAt < STARTUP_SYNC_COOLDOWN_MS
      ) {
        return
      }
      if (syncingRef.current) return
      syncingRef.current = true
      try {
        const res = await performSmartCloudSync(current, { trigger })
        queryClient.setQueryData(QUERY_KEYS.syncAccount, res.account)
        if (res.outcome === 'pulled') {
          await invalidateAllWorkspaceQueries()
          toast.success(
            `已同步来自 ${options?.notifyPulledDevice || res.deviceName || '云端'} 的更新（v${res.revision}）`
          )
        } else if (res.outcome === 'conflict') {
          toast.warning(
            `检测到多设备版本冲突（云端 v${res.conflict.remoteRevision}），请在云同步面板选择合并方式`
          )
        }
      } catch {
        // 静默容错，不影响离线本地工作区使用
      } finally {
        syncingRef.current = false
      }
    },
    [invalidateAllWorkspaceQueries, queryClient]
  )

  // 1. 打开时同步校验一次 + 每 3 小时定时同步
  useEffect(() => {
    if (!enabled || !account.autoSync || !account.token) {
      startupCheckedTokenRef.current = null
      return
    }

    if (startupCheckedTokenRef.current !== account.token) {
      startupCheckedTokenRef.current = account.token
      void runSmartSyncCheck('startup')
    }

    const periodicTimer = setInterval(() => {
      void runSmartSyncCheck('periodic', { forceCheck: true })
    }, AUTO_SYNC_INTERVAL_MS)

    return () => {
      clearInterval(periodicTimer)
    }
  }, [enabled, account.autoSync, account.token, runSmartSyncCheck])

  // 2. WebSocket 实时事件通道
  useEffect(() => {
    if (!enabled || typeof WebSocket === 'undefined') {
      setWsConnected(false)
      return
    }

    let closed = false
    let ws: WebSocket | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let pingTimer: ReturnType<typeof setInterval> | null = null
    let attempt = 0

    const scheduleReconnect = () => {
      if (closed) return
      attempt += 1
      const delay = Math.min(30_000, 1500 * Math.pow(1.6, Math.min(attempt, 6)))
      reconnectTimer = setTimeout(() => {
        void connect()
      }, delay)
    }

    const connect = async () => {
      if (closed) return
      const current = accountRef.current
      if (current.status !== 'connected' || !current.token) return

      try {
        const ticketRes = await requestWsTicketCloud(current, getCloudClientId())
        if (closed) return

        ws = new WebSocket(ticketRes.wsUrl)

        ws.onopen = () => {
          if (closed) return
          attempt = 0
          setWsConnected(true)
          if (pingTimer) clearInterval(pingTimer)
          pingTimer = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send('ping')
            }
          }, 30_000)
        }

        ws.onmessage = async (event) => {
          if (closed || typeof event.data !== 'string') return
          let msg: CloudRealtimeMessage
          try {
            msg = JSON.parse(event.data) as CloudRealtimeMessage
          } catch {
            return
          }
          if (msg.type === 'pong' || msg.type === 'connected') return

          if (msg.type === 'sync_updated') {
            const latestAccount = accountRef.current
            if (
              typeof msg.revision === 'number' &&
              msg.revision <= latestAccount.revision
            ) {
              return
            }
            await runSmartSyncCheck('startup', {
              notifyPulledDevice: msg.deviceName,
              forceCheck: true,
            })
          } else if (msg.type === 'reminder_sent' && msg.todoTitle) {
            toast.info(`定时邮件提醒已发送：${msg.todoTitle}`)
          } else if (msg.type === 'email_prefs_updated' && msg.prefs) {
            window.dispatchEvent(
              new CustomEvent('loomdeck:email-prefs-updated', {
                detail: msg.prefs,
              })
            )
          }
        }

        ws.onerror = () => {
          // onclose handles reconnect
        }

        ws.onclose = () => {
          if (pingTimer) {
            clearInterval(pingTimer)
            pingTimer = null
          }
          setWsConnected(false)
          if (!closed) {
            scheduleReconnect()
          }
        }
      } catch {
        setWsConnected(false)
        scheduleReconnect()
      }
    }

    void connect()

    return () => {
      closed = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      if (pingTimer) clearInterval(pingTimer)
      if (ws) {
        try {
          ws.close(1000, 'Unmount')
        } catch {
          // ignore
        }
      }
    }
  }, [enabled, account.serverUrl, account.token, runSmartSyncCheck])

  return { wsConnected }
}
