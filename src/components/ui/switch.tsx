import * as React from 'react';
import { Switch as BaseSwitch } from '@base-ui/react/switch';
import { cn } from '@/lib/utils';

export interface SwitchProps
  extends Omit<React.ComponentPropsWithoutRef<typeof BaseSwitch.Root>, 'onCheckedChange'> {
  onCheckedChange?: (checked: boolean) => void;
}

const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  ({ className, onCheckedChange, ...props }, ref) => (
    <BaseSwitch.Root
      ref={ref}
      onCheckedChange={(checked) => onCheckedChange?.(checked)}
      className={cn(
        'peer inline-flex h-[22px] w-10 shrink-0 cursor-pointer items-center rounded-full border border-transparent p-0.5 shadow-inner transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-45 bg-input data-[checked]:bg-primary',
        className,
      )}
      {...props}
    >
      <BaseSwitch.Thumb
        className={cn(
          'pointer-events-none block h-4 w-4 rounded-full bg-card shadow-[0_1px_3px_rgba(0,0,0,0.22)] transition-transform duration-200 translate-x-0 data-[checked]:translate-x-[18px]',
        )}
      />
    </BaseSwitch.Root>
  ),
);
Switch.displayName = 'Switch';

export { Switch };
