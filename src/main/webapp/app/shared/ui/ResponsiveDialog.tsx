import React, { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useOverlaySurface } from './overlayStack';

export interface ResponsiveDialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** 'alertdialog' for confirmations that interrupt (e.g. unsaved changes). */
  role?: 'dialog' | 'alertdialog';
  /** Short text read with the title (aria-describedby). */
  description?: React.ReactNode;
  headerExtra?: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  preventClose?: boolean;
  closeDisabled?: boolean;
  closeLabel?: string;
  portalContainer?: Element | null;
  className?: string;
  children: React.ReactNode;
}

/** Modal dialog on tablet/desktop (≥ 640px) and bottom sheet on mobile (< 640px). */
export function ResponsiveDialog({
  open,
  onClose,
  title,
  subtitle,
  role = 'dialog',
  description,
  headerExtra,
  footer,
  size = 'md',
  preventClose = false,
  closeDisabled = false,
  closeLabel,
  portalContainer,
  className,
  children,
}: ResponsiveDialogProps): React.ReactPortal | null {
  const titleId = useId();
  const descriptionId = useId();
  const pointerDownInsideRef = useRef(false);
  const container = open ? (portalContainer ?? document.body) : null;
  const panelRef = useOverlaySurface({
    open,
    modal: true,
    preventClose,
    onClose,
    ownerDocument: container?.ownerDocument,
  });

  if (!open || !container) return null;

  return createPortal(
    <div
      className="ui-dialog-scrim"
      onMouseDown={event => {
        pointerDownInsideRef.current = event.target !== event.currentTarget;
      }}
      onClick={event => {
        const startedInside = pointerDownInsideRef.current;
        pointerDownInsideRef.current = false;
        if (!startedInside && event.target === event.currentTarget && !preventClose) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        data-ui-overlay="true"
        tabIndex={-1}
        className={`ui-dialog ui-dialog--${size}${className ? ` ${className}` : ''}`}
      >
        <div className="ui-dialog-head">
          <div className="ui-dialog-heading">
            <h2 id={titleId} className="ui-dialog-title">
              {title}
            </h2>
            {subtitle !== undefined && subtitle !== null && subtitle !== false && <p className="ui-dialog-subtitle">{subtitle}</p>}
          </div>
          <div className="ui-dialog-head-actions">
            {headerExtra !== undefined && headerExtra !== null && headerExtra !== false && (
              <div className="ui-dialog-header-extra">{headerExtra}</div>
            )}
            <button type="button" className="ui-dialog-close" disabled={closeDisabled} aria-label={closeLabel || 'Đóng'} onClick={onClose}>
              <X aria-hidden="true" size={20} />
            </button>
          </div>
        </div>
        <div className="ui-dialog-body">
          {description ? (
            <p id={descriptionId} className="ui-dialog-description m-0 mb-3 text-sm text-muted-foreground">
              {description}
            </p>
          ) : null}
          {children}
        </div>
        {footer !== undefined && footer !== null && footer !== false && <div className="ui-dialog-foot">{footer}</div>}
      </div>
    </div>,
    container,
  );
}
