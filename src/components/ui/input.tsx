import * as React from 'react';
import { Input as BaseInput } from '@base-ui/react/input';
import { cn } from '@/lib/utils';

const Input = React.forwardRef<
  HTMLInputElement,
  React.ComponentPropsWithoutRef<typeof BaseInput>
>(({ className, type, ...props }, ref) => {
  return (
    <BaseInput
      type={type}
      className={cn(
        'flex h-9 w-full rounded-xl border border-input/90 bg-background/75 px-3 py-1 text-sm text-foreground shadow-[inset_0_1px_2px_rgba(20,16,12,0.03)] transition-all file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = 'Input';

export { Input };
