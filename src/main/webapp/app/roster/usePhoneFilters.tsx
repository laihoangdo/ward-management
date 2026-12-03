import React, { useCallback, useState } from 'react';
import { ResponsiveDialog } from '../shared/ui';

/**
 * Phone layout of a `.roster-filter-bar`: the select filters and export actions fold behind a "Bộ lọc" button (shown below
 * 640px only, see roster.css) so the first rows of the list stay on the first screen. Wider screens always show them.
 *
 * `active` = how many of the folded filters are set, shown on the button so a filtered list never looks unfiltered.
 */
export function usePhoneFilters(active = 0) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  const sheet = (
    content: React.ReactNode,
    options?: {
      title?: string;
      onReset?: () => void;
    },
  ) => (
    <ResponsiveDialog
      open={open}
      onClose={close}
      size="sm"
      title={options?.title ?? 'Bộ lọc'}
      className="roster-filter-sheet"
      footer={
        <div className="roster-actions roster-entry-actions">
          {options?.onReset && active > 0 && (
            <button type="button" onClick={options.onReset}>
              Xóa lọc
            </button>
          )}
          <button type="button" className="roster-primary" onClick={close}>
            Áp dụng
          </button>
        </div>
      }
    >
      <div className="roster-filter-sheet-fields">{content}</div>
    </ResponsiveDialog>
  );

  return {
    open,
    setOpen,
    close,
    barProps: { 'data-open': (open ? 'true' : 'false') as 'true' | 'false' },
    toggle: (
      <button type="button" className="roster-filter-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        {active > 0 ? `Bộ lọc (${active})` : 'Bộ lọc'}
      </button>
    ),
    sheet,
  };
}
