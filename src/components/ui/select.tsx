import * as React from 'react'
import { Select as BaseSelect } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SelectRootProps {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  disabled?: boolean
  children: React.ReactNode
}

function Select({
  value,
  defaultValue,
  onValueChange,
  disabled,
  children,
}: SelectRootProps) {
  return (
    <BaseSelect.Root
      value={value}
      defaultValue={defaultValue}
      disabled={disabled}
      onValueChange={(next) => {
        if (typeof next === 'string') {
          onValueChange?.(next)
        }
      }}
    >
      {children}
    </BaseSelect.Root>
  )
}

const SelectGroup = BaseSelect.Group
const SelectValue = BaseSelect.Value

const SelectTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof BaseSelect.Trigger>
>(({ className, children, ...props }, ref) => (
  <BaseSelect.Trigger
    ref={ref}
    className={cn(
      'flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-input/90 bg-background/75 px-3 py-2 text-xs text-foreground shadow-[inset_0_1px_2px_rgba(20,16,12,0.03)] transition-all placeholder:text-muted-foreground hover:border-border focus:outline-none focus:ring-2 focus:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer [&>span]:line-clamp-1',
      className
    )}
    {...props}
  >
    {children}
    <BaseSelect.Icon className='flex items-center'>
      <ChevronDown className='h-3.5 w-3.5 opacity-60' />
    </BaseSelect.Icon>
  </BaseSelect.Trigger>
))
SelectTrigger.displayName = 'SelectTrigger'

const SelectContent = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof BaseSelect.Popup>
>(({ className, children, ...props }, ref) => (
  <BaseSelect.Portal>
    <BaseSelect.Positioner
      sideOffset={6}
      alignItemWithTrigger={false}
      className='z-50 outline-none'
    >
      <BaseSelect.Popup
        ref={ref}
        className={cn(
          'max-h-80 min-w-[var(--anchor-width)] overflow-y-auto rounded-xl border border-border/90 bg-popover p-1 text-popover-foreground shadow-[0_14px_36px_-10px_rgba(16,12,8,0.22)] transition-all duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 outline-none',
          className
        )}
        {...props}
      >
        <BaseSelect.List className='space-y-0.5'>{children}</BaseSelect.List>
      </BaseSelect.Popup>
    </BaseSelect.Positioner>
  </BaseSelect.Portal>
))
SelectContent.displayName = 'SelectContent'

const SelectItem = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof BaseSelect.Item>
>(({ className, children, ...props }, ref) => (
  <BaseSelect.Item
    ref={ref}
    className={cn(
      'relative flex w-full cursor-pointer select-none items-center rounded-lg py-1.5 pl-2.5 pr-8 text-xs outline-none transition-colors data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[selected]:font-medium data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
      className
    )}
    {...props}
  >
    <BaseSelect.ItemIndicator className='absolute right-2 flex h-3.5 w-3.5 items-center justify-center'>
      <Check className='h-3.5 w-3.5 text-primary' />
    </BaseSelect.ItemIndicator>
    <BaseSelect.ItemText>{children}</BaseSelect.ItemText>
  </BaseSelect.Item>
))
SelectItem.displayName = 'SelectItem'

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectItem,
}
