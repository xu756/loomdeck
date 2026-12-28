import { cn } from '@/lib/utils'

export function LoomDeckLogo({ className }: { className?: string }) {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 128 128'
      fill='none'
      aria-hidden='true'
      className={cn('h-7 w-7 shrink-0', className)}
    >
      <defs>
        <linearGradient
          id='ld-apple-bg'
          x1='12'
          y1='8'
          x2='116'
          y2='120'
          gradientUnits='userSpaceOnUse'
        >
          <stop offset='0%' stopColor='#1D2230' />
          <stop offset='100%' stopColor='#0E1118' />
        </linearGradient>
        <linearGradient
          id='ld-apple-accent'
          x1='36'
          y1='44'
          x2='102'
          y2='104'
          gradientUnits='userSpaceOnUse'
        >
          <stop offset='0%' stopColor='#60A5FA' />
          <stop offset='100%' stopColor='#1A73E8' />
        </linearGradient>
      </defs>
      <rect
        x='6'
        y='6'
        width='116'
        height='116'
        rx='28'
        fill='url(#ld-apple-bg)'
      />
      <rect
        x='7'
        y='7'
        width='114'
        height='114'
        rx='27'
        stroke='#FFFFFF'
        strokeOpacity='0.14'
        strokeWidth='2'
      />
      <rect
        x='28'
        y='30'
        width='54'
        height='44'
        rx='11'
        fill='#FFFFFF'
        fillOpacity='0.16'
      />
      <rect
        x='38'
        y='42'
        width='56'
        height='44'
        rx='11'
        fill='#F8FAFC'
        fillOpacity='0.94'
      />
      <rect
        x='46'
        y='54'
        width='54'
        height='44'
        rx='11'
        fill='url(#ld-apple-accent)'
      />
      <rect
        x='57'
        y='67'
        width='22'
        height='5'
        rx='2.5'
        fill='#FFFFFF'
        fillOpacity='0.95'
      />
      <rect
        x='57'
        y='77'
        width='32'
        height='5'
        rx='2.5'
        fill='#FFFFFF'
        fillOpacity='0.62'
      />
    </svg>
  )
}
