import { useEffect, useState } from 'react'
import { Pause, Play, RotateCcw, Timer } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useThemeSettingsQuery } from '@/hooks/use-harbor-data'
import { DEFAULT_THEME_SETTINGS } from '@/lib/chrome-adapter'
import { cn } from '@/lib/utils'

const PRESETS = [
  { minutes: 25, labelZh: '25m 专注', labelEn: '25m Focus' },
  { minutes: 15, labelZh: '15m 冲刺', labelEn: '15m Sprint' },
  { minutes: 5, labelZh: '5m 小憩', labelEn: '5m Break' },
] as const

function playSoftChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(528, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35)
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.85)
  } catch {
    // ignore audio restrictions
  }
}

export function FocusTimerPopover({ compact = false }: { compact?: boolean }) {
  const { data: theme = DEFAULT_THEME_SETTINGS } = useThemeSettingsQuery()
  const lang = theme.language

  const [durationSec, setDurationSec] = useState(25 * 60)
  const [remainingSec, setRemainingSec] = useState(25 * 60)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setRunning(false)
          playSoftChime()
          toast.success(
            lang === 'zh-CN'
              ? '本轮专注时间已完成，休息一下吧'
              : 'Focus session complete!'
          )
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [running, lang])

  const mins = String(Math.floor(remainingSec / 60)).padStart(2, '0')
  const secs = String(remainingSec % 60).padStart(2, '0')
  const progress = durationSec > 0 ? 1 - remainingSec / durationSec : 0
  const radius = 44
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * (1 - progress)

  const selectPreset = (minutes: number) => {
    setRunning(false)
    setDurationSec(minutes * 60)
    setRemainingSec(minutes * 60)
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type='button'
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur-md transition-all hover:border-primary/40 hover:text-foreground cursor-pointer',
              running && 'border-primary/45 text-foreground',
              compact && 'h-7 px-2.5'
            )}
          />
        }
      >
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full transition-colors',
            running ? 'bg-primary animate-pulse' : 'bg-muted-foreground/45'
          )}
        />
        <Timer className='h-3.5 w-3.5' />
        <span className='font-mono tabular-nums'>
          {running || remainingSec !== durationSec
            ? `${mins}:${secs}`
            : lang === 'zh-CN'
              ? '专注计时'
              : 'Focus'}
        </span>
      </PopoverTrigger>

      <PopoverContent align='center' className='w-64 space-y-4 p-4'>
        <div className='flex flex-col items-center gap-3'>
          {/* Minimal Apple-style Progress Ring */}
          <div className='relative flex h-28 w-28 items-center justify-center'>
            <svg className='h-full w-full -rotate-90' viewBox='0 0 100 100'>
              <circle
                cx='50'
                cy='50'
                r={radius}
                fill='none'
                stroke='currentColor'
                strokeWidth='4.5'
                className='text-muted'
              />
              <circle
                cx='50'
                cy='50'
                r={radius}
                fill='none'
                stroke='currentColor'
                strokeWidth='4.5'
                strokeLinecap='round'
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className='text-primary transition-[stroke-dashoffset] duration-500 ease-out'
              />
            </svg>
            <div className='absolute inset-0 flex flex-col items-center justify-center'>
              <span className='font-sans text-2xl font-semibold tracking-tight tabular-nums'>
                {mins}:{secs}
              </span>
              <span className='text-[10px] text-muted-foreground'>
                {running
                  ? lang === 'zh-CN'
                    ? '专注中'
                    : 'Focusing'
                  : lang === 'zh-CN'
                    ? '准备就绪'
                    : 'Ready'}
              </span>
            </div>
          </div>

          {/* Preset pills */}
          <div className='grid w-full grid-cols-3 gap-1'>
            {PRESETS.map((p) => {
              const active = durationSec === p.minutes * 60
              return (
                <button
                  key={p.minutes}
                  type='button'
                  onClick={() => selectPreset(p.minutes)}
                  className={cn(
                    'rounded-lg py-1 text-[11px] font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-primary/12 text-primary'
                      : 'bg-muted/60 text-muted-foreground hover:text-foreground'
                  )}
                >
                  {lang === 'zh-CN' ? p.labelZh : p.labelEn}
                </button>
              )
            })}
          </div>

          {/* Controls */}
          <div className='flex w-full items-center gap-2'>
            <Button
              type='button'
              size='sm'
              className='flex-1 gap-1.5'
              onClick={() => {
                if (remainingSec === 0) setRemainingSec(durationSec)
                setRunning((v) => !v)
              }}
            >
              {running ? (
                <Pause className='h-3.5 w-3.5' />
              ) : (
                <Play className='h-3.5 w-3.5' />
              )}
              <span>
                {running
                  ? lang === 'zh-CN'
                    ? '暂停'
                    : 'Pause'
                  : lang === 'zh-CN'
                    ? '开始专注'
                    : 'Start'}
              </span>
            </Button>
            <Button
              type='button'
              variant='outline'
              size='icon'
              aria-label='Reset timer'
              onClick={() => {
                setRunning(false)
                setRemainingSec(durationSec)
              }}
            >
              <RotateCcw className='h-3.5 w-3.5' />
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
