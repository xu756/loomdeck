import * as React from 'react'
import { Slider as BaseSlider } from '@base-ui/react/slider'
import { cn } from '@/lib/utils'

export interface SliderProps {
  value?: number[]
  defaultValue?: number[]
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  className?: string
  onValueChange?: (value: number[]) => void
}

const Slider = React.forwardRef<HTMLDivElement, SliderProps>(
  (
    {
      className,
      value,
      defaultValue,
      min = 0,
      max = 100,
      step = 1,
      disabled,
      onValueChange,
    },
    ref
  ) => (
    <BaseSlider.Root
      ref={ref}
      value={value}
      defaultValue={defaultValue}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onValueChange={(next) => {
        if (Array.isArray(next)) {
          onValueChange?.(next)
        } else if (typeof next === 'number') {
          onValueChange?.([next])
        }
      }}
      className={cn(
        'relative flex w-full touch-none select-none items-center py-1',
        className
      )}
    >
      <BaseSlider.Control className='flex w-full items-center cursor-pointer'>
        <BaseSlider.Track className='relative h-1.5 w-full grow overflow-hidden rounded-full bg-secondary'>
          <BaseSlider.Indicator className='absolute h-full rounded-full bg-primary' />
          <BaseSlider.Thumb className='block h-4 w-4 rounded-full border border-primary/50 bg-card shadow-[0_1px_4px_rgba(0,0,0,0.2)] transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50' />
        </BaseSlider.Track>
      </BaseSlider.Control>
    </BaseSlider.Root>
  )
)
Slider.displayName = 'Slider'

export { Slider }
