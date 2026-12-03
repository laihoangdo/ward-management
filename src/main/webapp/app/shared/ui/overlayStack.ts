import { useEffect, useId, useRef } from 'react';

const overlayStack: string[] = [];

/** Registers an overlay id at the top of the active stack. */
export function pushOverlay(id: string): void {
  const existingIndex = overlayStack.indexOf(id);
  if (existingIndex !== -1) {
    overlayStack.splice(existingIndex, 1);
  }
  overlayStack.push(id);
}

/** Removes an overlay id from the stack regardless of its current position. */
export function popOverlay(id: string): void {
  const existingIndex = overlayStack.lastIndexOf(id);
  if (existingIndex !== -1) {
    overlayStack.splice(existingIndex, 1);
  }
}

/** Returns true only when `id` is currently the topmost active overlay. */
export function isTopOverlay(id: string): boolean {
  return overlayStack.length > 0 && overlayStack[overlayStack.length - 1] === id;
}

export interface OverlaySurfaceOptions {
  open: boolean;
  modal: boolean;
  preventClose?: boolean;
  onClose: () => void;
  ownerDocument?: Document;
}

const FOCUSABLE_SELECTOR =
  'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(element => {
    if (element.getAttribute('aria-hidden') === 'true') return false;
    const style = getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });
}

function hasBlockingLegacyModal(doc: Document, panel: HTMLElement, modal: boolean): boolean {
  const modals = Array.from(doc.querySelectorAll<HTMLElement>('[aria-modal="true"]'));
  if (modals.length === 0) return false;
  if (!modal) return true;
  const lastModal = modals[modals.length - 1];
  return lastModal !== panel && !lastModal.hasAttribute('data-ui-overlay');
}

/**
 * Shared overlay lifecycle hook: stack registration, Escape handling scoped to the topmost
 * overlay, optional modal Tab trapping, and focus save/restore.
 */
export function useOverlaySurface({ open, modal, preventClose = false, onClose, ownerDocument }: OverlaySurfaceOptions) {
  const overlayId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ modal, preventClose, onClose });
  const wasOpenRef = useRef(false);
  const previousActiveRef = useRef<HTMLElement | null>(null);

  // Capture the opener before React commits portal DOM and applies child `autoFocus`.
  if (open) {
    if (!wasOpenRef.current && previousActiveRef.current === null) {
      const doc = ownerDocument ?? (typeof document !== 'undefined' ? document : undefined);
      const active = doc?.activeElement as HTMLElement | null;
      if (active && typeof active.focus === 'function') {
        previousActiveRef.current = active;
      }
    }
  } else if (!wasOpenRef.current) {
    previousActiveRef.current = null;
  }

  useEffect(() => {
    stateRef.current = { modal, preventClose, onClose };
  }, [modal, preventClose, onClose]);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      const toRestore = previousActiveRef.current;
      previousActiveRef.current = null;
      if (toRestore && toRestore.isConnected && typeof toRestore.focus === 'function') {
        toRestore.focus();
      }
      return undefined;
    }
    const panel = panelRef.current;
    if (!panel) return undefined;

    wasOpenRef.current = true;
    const doc = ownerDocument ?? panel.ownerDocument;
    if (previousActiveRef.current === null) {
      const active = doc.activeElement as HTMLElement | null;
      if (active && !panel.contains(active) && typeof active.focus === 'function') {
        previousActiveRef.current = active;
      }
    }

    pushOverlay(overlayId);
    if (!panel.contains(doc.activeElement)) {
      panel.focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (!isTopOverlay(overlayId)) return;
      if (hasBlockingLegacyModal(doc, panel, stateRef.current.modal)) return;

      if (event.key === 'Escape') {
        if (stateRef.current.preventClose) return;
        event.preventDefault();
        event.stopPropagation();
        stateRef.current.onClose();
        return;
      }

      if (event.key !== 'Tab' || !stateRef.current.modal) return;
      const focusables = getFocusableElements(panel);
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = doc.activeElement;
      if (event.shiftKey) {
        if (active === first || active === panel || !panel.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || active === panel || !panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    doc.addEventListener('keydown', handleKeyDown);
    return () => {
      popOverlay(overlayId);
      doc.removeEventListener('keydown', handleKeyDown);
      if (!panel.isConnected) {
        wasOpenRef.current = false;
        const toRestore = previousActiveRef.current;
        previousActiveRef.current = null;
        if (toRestore && toRestore.isConnected && typeof toRestore.focus === 'function') {
          toRestore.focus();
        }
      }
    };
  }, [open, overlayId, ownerDocument]);

  return panelRef;
}
