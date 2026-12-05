import React, { useRef } from 'react';
import { X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogTitle } from './primitives/dialog';
import { useOpenerFocus } from './useOpenerFocus';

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

const shown = (node: React.ReactNode) => node !== undefined && node !== null && node !== false;

/**
 * Modal dialog on tablet/desktop (≥ 640px) and bottom sheet on mobile (< 640px), on Radix Dialog: focus trap, Escape and
 * outside pointer close only the top layer, focus returns to the opener. `preventClose` blocks Escape and outside clicks.
 */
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
}: ResponsiveDialogProps): React.JSX.Element {
  const returnFocus = useOpenerFocus(open);
  const pointerDownInsideRef = useRef(false);
  const guard = (event: Event) => {
    if (preventClose) event.preventDefault();
  };
  // The scrim closes on its own click (as before); Radix's outside-pointer dismissal is turned off so a press that starts
  // inside the panel and ends on the scrim (text selection) never closes the dialog.
  const keepOpen = (event: Event) => event.preventDefault();
  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogPortal container={portalContainer ?? undefined}>
        <DialogOverlay
          className="ui-dialog-scrim"
          onMouseDown={event => {
            pointerDownInsideRef.current = event.target !== event.currentTarget;
          }}
          onClick={event => {
            const startedInside = pointerDownInsideRef.current;
            pointerDownInsideRef.current = false;
            if (!startedInside && event.target === event.currentTarget && !preventClose) onClose();
          }}
        >
          <DialogContent
            role={role}
            aria-modal="true"
            data-ui-overlay="true"
            // Without a description Radix expects aria-describedby to be cleared explicitly.
            {...(shown(description) ? {} : { 'aria-describedby': undefined })}
            className={`ui-dialog ui-dialog--${size}${className ? ` ${className}` : ''}`}
            onEscapeKeyDown={guard}
            onPointerDownOutside={keepOpen}
            onInteractOutside={keepOpen}
            onCloseAutoFocus={returnFocus}
          >
            <div className="ui-dialog-head">
              <div className="ui-dialog-heading">
                <DialogTitle className="ui-dialog-title">{title}</DialogTitle>
                {shown(subtitle) && <p className="ui-dialog-subtitle">{subtitle}</p>}
              </div>
              <div className="ui-dialog-head-actions">
                {shown(headerExtra) && <div className="ui-dialog-header-extra">{headerExtra}</div>}
                <button
                  type="button"
                  className="ui-dialog-close"
                  disabled={closeDisabled}
                  aria-label={closeLabel || 'Đóng'}
                  onClick={onClose}
                >
                  <X aria-hidden="true" size={20} />
                </button>
              </div>
            </div>
            <div className="ui-dialog-body">
              {shown(description) && (
                <DialogDescription className="ui-dialog-description m-0 mb-3 text-sm text-muted-foreground">
                  {description}
                </DialogDescription>
              )}
              {children}
            </div>
            {shown(footer) && <div className="ui-dialog-foot">{footer}</div>}
          </DialogContent>
        </DialogOverlay>
      </DialogPortal>
    </Dialog>
  );
}
