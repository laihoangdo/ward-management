import React from 'react';
import { DropdownMenu as MenuPrimitive } from 'radix-ui';
import { cn } from '../../lib/cn';

export const DropdownMenu = MenuPrimitive.Root;
export const DropdownMenuTrigger = MenuPrimitive.Trigger;

export interface DropdownMenuContentProps extends React.ComponentProps<typeof MenuPrimitive.Content> {
  /** false keeps the menu inside its parent (fullscreen containers, dialogs portaled elsewhere). */
  portal?: boolean;
}

export const DropdownMenuContent = ({ className, sideOffset = 4, portal = true, ...props }: DropdownMenuContentProps) => {
  const content = (
    <MenuPrimitive.Content
      sideOffset={sideOffset}
      className={cn(
        'z-50 min-w-44 overflow-hidden rounded-md border border-border bg-popover p-1 text-sm text-popover-foreground shadow-md',
        className,
      )}
      {...props}
    />
  );
  return portal ? <MenuPrimitive.Portal>{content}</MenuPrimitive.Portal> : content;
};

export interface DropdownMenuItemProps extends React.ComponentProps<typeof MenuPrimitive.Item> {
  tone?: 'default' | 'danger';
}

export const DropdownMenuItem = ({ className, tone = 'default', ...props }: DropdownMenuItemProps) => (
  <MenuPrimitive.Item
    className={cn(
      'flex w-full cursor-default items-center gap-2 rounded-sm border-0 bg-transparent px-2 py-2 text-left text-sm outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-55 data-[highlighted]:bg-muted pointer-coarse:min-h-11 [&_svg]:shrink-0',
      tone === 'danger' ? 'text-status-danger' : 'text-popover-foreground',
      className,
    )}
    {...props}
  />
);

export const DropdownMenuSeparator = ({ className, ...props }: React.ComponentProps<typeof MenuPrimitive.Separator>) => (
  <MenuPrimitive.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />
);
