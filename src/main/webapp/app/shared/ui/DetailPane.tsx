import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';

const WIDE_QUERY = '(min-width: 1024px)';

/**
 * True from 1024px up, where a list and its detail sit side by side (same breakpoint as Danh sách hộ dân).
 * `fallback` is used where matchMedia is unavailable (tests, very old browsers).
 */
export function useWideScreen(fallback = false): boolean {
  const [wide, setWide] = useState(() => (typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_QUERY).matches : fallback));
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(WIDE_QUERY);
    const update = () => setWide(media.matches);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
}

export interface DetailPaneProps {
  /** Changes when another record is shown, so focus moves to the pane again. */
  recordKey?: React.Key | null;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  onClose: () => void;
  closeLabel?: string;
  children: React.ReactNode;
}

/** Right column of the desktop split view (list | detail), styled like the Danh sách hộ dân detail pane. */
export function DetailPane({ recordKey, title, subtitle, badge, onClose, closeLabel = 'Đóng chi tiết', children }: DetailPaneProps) {
  const titleId = useId();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollTo?.({ top: 0 });
  }, [recordKey]);
  return (
    <aside
      ref={ref}
      className="roster-detail-pane ui-detail-pane"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={event => {
        if (event.key === 'Escape' && !event.defaultPrevented && event.target === event.currentTarget) onClose();
      }}
    >
      <div className="roster-detail-toolbar ui-detail-pane-toolbar">
        <div className="ui-detail-pane-heading">
          <h2 id={titleId} className="ui-detail-pane-title">
            {title}
          </h2>
          {subtitle !== undefined && subtitle !== null && subtitle !== false && <p>{subtitle}</p>}
          {badge !== undefined && badge !== null && badge !== false && <div className="roster-actions ui-detail-pane-badge">{badge}</div>}
        </div>
        <button type="button" className="ui-detail-pane-close" aria-label={closeLabel} title={closeLabel} onClick={onClose}>
          <X aria-hidden="true" size={18} />
        </button>
      </div>
      {children}
    </aside>
  );
}
