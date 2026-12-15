import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { isTopOverlay, popOverlay, pushOverlay } from './overlayStack';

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
  /** Accessible name for the trigger and menu when `label` is only a symbol (e.g. "…"). */
  ariaLabel?: string;
  items: ActionMenuItem[];
  triggerIcon?: React.ReactNode;
  align?: 'left' | 'right';
  className?: string;
}

/** Accessible dropdown action menu built solely with `.ui-*` classes. */
export function ActionMenu({ label, ariaLabel, items, triggerIcon, align = 'left', className }: ActionMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const overlayId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<'first' | 'last' | null>(null);

  const getEnabledItems = (): HTMLButtonElement[] => {
    const menuEl = menuRef.current;
    if (!menuEl) return [];
    return Array.from(menuEl.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'));
  };

  const focusEdgeItem = (edge: 'first' | 'last') => {
    const enabled = getEnabledItems();
    if (enabled.length === 0) return;
    const target = edge === 'first' ? enabled[0] : enabled[enabled.length - 1];
    target?.focus();
  };

  useEffect(() => {
    if (!open) {
      pendingFocusRef.current = null;
      return undefined;
    }
    const doc = rootRef.current?.ownerDocument ?? document;
    pushOverlay(overlayId);

    if (pendingFocusRef.current) {
      const target = pendingFocusRef.current;
      pendingFocusRef.current = null;
      focusEdgeItem(target);
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape' && isTopOverlay(overlayId)) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleOutsidePointer = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    doc.addEventListener('keydown', handleKeyDown);
    doc.addEventListener('mousedown', handleOutsidePointer);
    doc.addEventListener('click', handleOutsidePointer);
    return () => {
      popOverlay(overlayId);
      doc.removeEventListener('keydown', handleKeyDown);
      doc.removeEventListener('mousedown', handleOutsidePointer);
      doc.removeEventListener('click', handleOutsidePointer);
    };
  }, [open, overlayId]);

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const edge = event.key === 'ArrowDown' ? 'first' : 'last';
      if (open) {
        focusEdgeItem(edge);
      } else {
        pendingFocusRef.current = edge;
        setOpen(true);
      }
      return;
    }
    if (open && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault();
      focusEdgeItem(event.key === 'Home' ? 'first' : 'last');
      return;
    }
    if (open && event.key === 'Tab') {
      setOpen(false);
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const enabled = getEnabledItems();
    if (enabled.length === 0) return;
    event.preventDefault();
    const menuEl = menuRef.current;
    if (!menuEl) return;
    const currentIndex = enabled.indexOf(menuEl.ownerDocument.activeElement as HTMLButtonElement);
    let nextIndex = 0;
    if (event.key === 'ArrowDown') {
      nextIndex = currentIndex >= 0 ? (currentIndex + 1) % enabled.length : 0;
    } else if (event.key === 'ArrowUp') {
      nextIndex = currentIndex >= 0 ? (currentIndex - 1 + enabled.length) % enabled.length : enabled.length - 1;
    } else if (event.key === 'End') {
      nextIndex = enabled.length - 1;
    }
    enabled[nextIndex]?.focus();
  };

  return (
    <div ref={rootRef} className={`ui-menu${className ? ` ${className}` : ''}`}>
      <button
        ref={triggerRef}
        type="button"
        className="ui-menu-trigger"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen(prev => !prev)}
        onKeyDown={handleTriggerKeyDown}
      >
        {triggerIcon !== undefined && triggerIcon !== null && triggerIcon !== false && (
          <span className="ui-menu-icon" aria-hidden="true">
            {triggerIcon}
          </span>
        )}
        <span className="ui-menu-label">{label}</span>
        <ChevronDown aria-hidden="true" size={16} className="ui-menu-chevron" />
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={ariaLabel ?? label}
          className={`ui-menu-popover ui-menu-popover--${align}`}
          onKeyDown={handleMenuKeyDown}
        >
          {items.map(item => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              disabled={Boolean(item.disabled)}
              data-active={item.active ? 'true' : undefined}
              className={`ui-menu-item${item.active ? ' ui-menu-item--active' : ''}${item.danger ? ' ui-menu-item--danger' : ''}`}
              onClick={() => {
                if (item.disabled) return;
                setOpen(false);
                triggerRef.current?.focus();
                item.onSelect();
              }}
            >
              {item.icon !== undefined && item.icon !== null && item.icon !== false && (
                <span className="ui-menu-item-icon" aria-hidden="true">
                  {item.icon}
                </span>
              )}
              <span className="ui-menu-item-label">{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
