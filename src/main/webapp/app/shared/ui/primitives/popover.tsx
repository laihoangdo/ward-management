import React from 'react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { cn } from '../../lib/cn';

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;

export interface PopoverContentProps extends React.ComponentProps<typeof PopoverPrimitive.Content> {
  /** false keeps the popover inside its parent (fullscreen containers, dialogs portaled elsewhere). */
  portal?: boolean;
}

export const PopoverContent = ({ className, align = 'start', sideOffset = 4, portal = true, ...props }: PopoverContentProps) => {
  const content = (
    <PopoverPrimitive.Content
      align={align}
      sideOffset={sideOffset}
      className={cn('z-50 w-72 rounded-md border border-border bg-popover p-3 text-sm text-popover-foreground shadow-md', className)}
      {...props}
    />
  );
  return portal ? <PopoverPrimitive.Portal>{content}</PopoverPrimitive.Portal> : content;
};
