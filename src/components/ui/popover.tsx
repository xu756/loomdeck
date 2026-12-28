import * as React from 'react'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { cn } from '@/lib/utils'

const Popover = BasePopover.Root
const PopoverTrigger = BasePopover.Trigger

interface PopoverContentProps extends React.ComponentPropsWithoutRef<
  typeof BasePopover.Popup
> {
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'bottom' | 'left' | 'right'
  sideOffset?: number
}

const PopoverContent = React.forwardRef<HTMLDivElement, PopoverContentProps>(
  (
    { className, align = 'end', side = 'bottom', sideOffset = 8, ...props },
    ref
  ) => (
    <BasePopover.Portal>
      <BasePopover.Positioner
        align={align}
        side={side}
        sideOffset={sideOffset}
        className='z-50 outline-none'
      >
        <BasePopover.Popup
          ref={ref}
          className={cn(
            'w-72 rounded-2xl border border-border/90 bg-popover p-4 text-popover-foreground shadow-[0_18px_48px_-12px_rgba(16,12,8,0.22)] transition-all duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 outline-none',
            className
          )}
          {...props}
        />
      </BasePopover.Positioner>
    </BasePopover.Portal>
  )
)
PopoverContent.displayName = 'PopoverContent'

export { Popover, PopoverTrigger, PopoverContent }
