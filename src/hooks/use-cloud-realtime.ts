import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { QUERY_KEYS, useSyncAccountQuery } from '@/hooks/use-harbor-data'
import { DEFAULT_SYNC_ACCOUNT } from '@/lib/chrome-adapter'
import {
  getCloudClientId,
  pullWorkspaceFromCloud,
  requestWsTicketCloud,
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
 * 扩展端原生 WebSocket 实时同步 Hook（连接 Cloudflare Durable Object UserSyncHub）：
 * - 当其他设备推送同步或恢复快照时，立即自动拉取最新云端工作区并刷新界面（无需轮询）；
 * - 当单条待办定时提醒触发时弹出温和通知；
 * - 断网或休眠恢复后自动指数退避重连。
 */
export function useCloudRealtimeSync() {
  const queryClient = useQueryClient()
  const { data: account = DEFAULT_SYNC_ACCOUNT } = useSyncAccountQuery()
  const [wsConnected, setWsConnected] = useState(false)
  const accountRef = useRef(account)
  accountRef.current = account
  const pullingRef = useRef(false)

  const enabled = account.status === 'connected' && Boolean(account.token)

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
            if (pullingRef.current) return
            pullingRef.current = true
            try {
              const pulled = await pullWorkspaceFromCloud(latestAccount)
              if (pulled.hasRemote) {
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
                toast.success(
                  `已实时同步来自 ${msg.deviceName || '其他设备'} 的更新（v${pulled.revision}）`
                )
              }
            } catch {
              // 静默容错，下次推送或手动拉取会补偿
            } finally {
              pullingRef.current = false
            }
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
  }, [enabled, account.serverUrl, account.token, queryClient])

  return { wsConnected }
}
