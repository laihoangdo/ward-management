import React, { useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../lib/cn';
import { buttonVariants } from './primitives/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './primitives/dropdown-menu';

export interface ActionMenuItem {
  key: string;
  label: string;
  icon?: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

export interface ActionMenuProps {
  label: string;
  items: ActionMenuItem[];
  triggerIcon?: React.ReactNode;
  align?: 'left' | 'right';
  className?: string;
}

const enabledItems = (menu: HTMLElement | null) =>
  Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([data-disabled])') ?? []);

/**
 * Dropdown action menu on Radix. The menu renders inside the component (no portal) so it keeps working in fullscreen
 * map containers and in dialogs portaled elsewhere. Radix handles Escape (only the top layer closes), roving focus that
 * skips disabled items, and returning focus to the trigger.
 */
export function ActionMenu({ label, items, triggerIcon, align = 'left', className }: ActionMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Radix restores focus after a timeout; do it at once so keyboard users never land on <body>.
  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) triggerRef.current?.focus();
  };
  const pendingFocusRef = useRef<'first' | 'last' | null>(null);

  const focusEdge = (edge: 'first' | 'last') => {
    const enabled = enabledItems(menuRef.current);
    (edge === 'first' ? enabled[0] : enabled[enabled.length - 1])?.focus();
  };

  // Opened with ArrowDown/ArrowUp: focus the first/last enabled item instead of the menu's default entry focus.
  // Radix's menu content accepts onOpenAutoFocus at runtime; the DropdownMenu typings leave it out.
  const openAutoFocus = {
    onOpenAutoFocus(event: Event) {
      const edge = pendingFocusRef.current;
      pendingFocusRef.current = null;
      if (!edge) return;
      event.preventDefault();
      focusEdge(edge);
    },
  } as Record<string, unknown>;

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Tab' && open) {
      setOpen(false);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const edge = event.key === 'ArrowDown' ? 'first' : 'last';
    if (open) focusEdge(edge);
    else {
      pendingFocusRef.current = edge;
      setOpen(true);
    }
  };

  return (
    <div className={cn('ui-menu relative inline-flex', className)}>
      <DropdownMenu open={open} onOpenChange={handleOpenChange} modal={false}>
        <DropdownMenuTrigger
          ref={triggerRef}
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'ui-menu-trigger')}
          onKeyDown={handleTriggerKeyDown}
        >
          {triggerIcon !== undefined && triggerIcon !== null && triggerIcon !== false && (
            <span className="ui-menu-icon inline-flex" aria-hidden="true">
              {triggerIcon}
            </span>
          )}
          <span className="ui-menu-label">{label}</span>
          <ChevronDown aria-hidden="true" size={16} className="ui-menu-chevron" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          ref={menuRef}
          portal={false}
          aria-label={label}
          align={align === 'right' ? 'end' : 'start'}
          className="ui-menu-popover"
          {...openAutoFocus}
          onKeyDown={event => {
            if (event.key === 'Tab') setOpen(false);
          }}
          onKeyDownCapture={event => {
            // Own roving focus: enabled items only, wrapping, same as the menu this replaced.
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            const enabled = enabledItems(menuRef.current);
            if (enabled.length === 0) return;
            event.preventDefault();
            event.stopPropagation();
            const current = enabled.indexOf(event.target as HTMLElement);
            const last = enabled.length - 1;
            const next =
              event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? last
                  : event.key === 'ArrowDown'
                    ? (current + 1) % enabled.length
                    : current <= 0
                      ? last
                      : current - 1;
            enabled[next]?.focus();
          }}
        >
          {items.map(item => (
            <DropdownMenuItem
              key={item.key}
              asChild
              disabled={Boolean(item.disabled)}
              tone={item.danger ? 'danger' : 'default'}
              data-active={item.active ? 'true' : undefined}
              className={cn('ui-menu-item', item.active && 'bg-accent font-semibold text-accent-foreground')}
              onSelect={() => item.onSelect()}
            >
              <button type="button" data-ui="" disabled={Boolean(item.disabled)}>
                {item.icon !== undefined && item.icon !== null && item.icon !== false && (
                  <span className="ui-menu-item-icon inline-flex" aria-hidden="true">
                    {item.icon}
                  </span>
                )}
                <span className="ui-menu-item-label">{item.label}</span>
              </button>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
