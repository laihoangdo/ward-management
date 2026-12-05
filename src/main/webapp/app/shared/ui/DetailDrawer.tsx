import React, { useId, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { Dialog, DialogContent, DialogPortal, DialogTitle } from './primitives/dialog';
import { useOpenerFocus } from './useOpenerFocus';

export interface DetailDrawerProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  mode?: 'modal' | 'non-modal';
  collapsible?: boolean;
  collapsed?: boolean;
  collapseDisabled?: boolean;
  onToggleCollapse?: () => void;
  preventClose?: boolean;
  closeDisabled?: boolean;
  closeLabel?: string;
  portalContainer?: Element | null;
  className?: string;
  children: React.ReactNode;
}

/**
 * Right-docked detail drawer on desktop/tablet (≥ 768px) and bottom sheet on mobile (< 768px), on Radix Dialog.
 * `mode="non-modal"` leaves the page usable (no focus trap, clicks outside do nothing); Escape closes in both modes.
 */
export function DetailDrawer({
  open,
  onClose,
  title,
  subtitle,
  badge,
  headerActions,
  footer,
  mode = 'modal',
  collapsible = false,
  collapsed,
  collapseDisabled = false,
  onToggleCollapse,
  preventClose = false,
  closeDisabled = false,
  closeLabel,
  portalContainer,
  className,
  children,
}: DetailDrawerProps): React.JSX.Element {
  const bodyId = useId();
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const pointerDownInsideRef = useRef(false);
  const returnFocus = useOpenerFocus(open);

  const isModal = mode !== 'non-modal';
  const isCollapsed = collapsed !== undefined ? collapsed : internalCollapsed;
  const shown = (node: React.ReactNode) => node !== undefined && node !== null && node !== false;
  const handleToggleCollapse = () => {
    if (onToggleCollapse) onToggleCollapse();
    else setInternalCollapsed(prev => !prev);
  };
  const keepOpen = (event: Event) => event.preventDefault();
  // Modal mode keeps Tab inside the panel. The Radix layer itself stays non-modal so switching modes (HouseholdDetailModal
  // locks the drawer while a note is edited) never remounts the panel and the person keeps typing where they were.
  const trapTab = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isModal || event.key !== 'Tab') return;
    const focusables = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !event.currentTarget.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !event.currentTarget.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  const panel = (
    <DialogContent
      aria-modal={isModal ? 'true' : 'false'}
      data-ui-overlay="true"
      aria-describedby={undefined}
      className={`ui-drawer${isCollapsed ? ' ui-drawer--collapsed' : ''}${className ? ` ${className}` : ''}`}
      onEscapeKeyDown={event => {
        if (preventClose) event.preventDefault();
      }}
      onPointerDownOutside={keepOpen}
      onInteractOutside={keepOpen}
      onCloseAutoFocus={returnFocus}
      onKeyDown={trapTab}
    >
      <div className="ui-drawer-head">
        <div className="ui-drawer-heading">
          <DialogTitle className="ui-drawer-title">{title}</DialogTitle>
          {shown(subtitle) && <p className="ui-drawer-subtitle">{subtitle}</p>}
          {shown(badge) && <div className="ui-drawer-badge">{badge}</div>}
        </div>
        <div className="ui-drawer-head-actions">
          {shown(headerActions) && <div className="ui-drawer-header-extra">{headerActions}</div>}
          {Boolean(collapsible) && (
            <button
              type="button"
              className="ui-drawer-icon-btn"
              disabled={collapseDisabled}
              aria-expanded={!isCollapsed}
              aria-controls={bodyId}
              aria-label={isCollapsed ? 'Mở rộng' : 'Thu gọn'}
              onClick={handleToggleCollapse}
            >
              {isCollapsed ? <ChevronUp aria-hidden="true" size={20} /> : <ChevronDown aria-hidden="true" size={20} />}
            </button>
          )}
          <button type="button" className="ui-drawer-icon-btn" disabled={closeDisabled} aria-label={closeLabel || 'Đóng'} onClick={onClose}>
            <X aria-hidden="true" size={20} />
          </button>
        </div>
      </div>
      {!isCollapsed && (
        <>
          <div id={bodyId} className="ui-drawer-body">
            {children}
          </div>
          {shown(footer) && <div className="ui-drawer-foot">{footer}</div>}
        </>
      )}
    </DialogContent>
  );

  return (
    <Dialog
      open={open}
      modal={false}
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogPortal container={portalContainer ?? undefined}>
        <div
          className={`ui-drawer-scrim${isModal ? '' : ' ui-drawer-scrim--passthrough'}`}
          onMouseDown={event => {
            pointerDownInsideRef.current = event.target !== event.currentTarget;
          }}
          onClick={event => {
            const startedInside = pointerDownInsideRef.current;
            pointerDownInsideRef.current = false;
            if (isModal && !startedInside && event.target === event.currentTarget && !preventClose) onClose();
          }}
        >
          {panel}
        </div>
      </DialogPortal>
    </Dialog>
  );
}
