import React from 'react';
import { Dialog, DialogContent, DialogOverlay, DialogPortal, DialogTitle } from './primitives/dialog';
import { useOpenerFocus } from './useOpenerFocus';

export interface FullscreenDialogProps {
  open: boolean;
  onClose: () => void;
  /** Accessible name (no visible title is required). */
  label: string;
  /** Classes of the backdrop that fills the screen; a click on it closes. */
  overlayClassName?: string;
  /** Classes of the panel. */
  className?: string;
  portalContainer?: Element | null;
  children: React.ReactNode;
}

/**
 * Full-screen modal layer (photo viewer, print preview, map capture) on Radix Dialog, so it stacks correctly over other
 * dialogs and drawers: Escape closes only this layer and focus returns to the opener.
 */
export function FullscreenDialog({ open, onClose, label, overlayClassName, className, portalContainer, children }: FullscreenDialogProps) {
  const returnFocus = useOpenerFocus(open);
  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogPortal container={portalContainer ?? undefined}>
        <DialogOverlay
          className={overlayClassName}
          onClick={event => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <DialogContent
            aria-label={label}
            aria-modal="true"
            aria-describedby={undefined}
            data-ui-overlay="true"
            className={className}
            onPointerDownOutside={event => event.preventDefault()}
            onInteractOutside={event => event.preventDefault()}
            onCloseAutoFocus={returnFocus}
          >
            <DialogTitle className="sr-only">{label}</DialogTitle>
            {children}
          </DialogContent>
        </DialogOverlay>
      </DialogPortal>
    </Dialog>
  );
}
