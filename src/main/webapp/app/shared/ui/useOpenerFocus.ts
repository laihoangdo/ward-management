import { useRef } from 'react';

/**
 * Remembers the element that had focus when an overlay opened — read during render, before a child's autoFocus moves
 * focus inside — and returns an onCloseAutoFocus handler that gives focus back to it.
 */
export function useOpenerFocus(open: boolean) {
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  if (open && !wasOpenRef.current) {
    const active = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    openerRef.current = active && active !== document.body ? active : null;
  }
  wasOpenRef.current = open;
  return (event: Event) => {
    const opener = openerRef.current;
    if (opener?.isConnected) {
      event.preventDefault();
      opener.focus();
    }
  };
}
