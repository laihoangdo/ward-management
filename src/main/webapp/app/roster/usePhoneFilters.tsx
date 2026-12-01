import React, { useState } from 'react';

/**
 * Phone layout of a `.roster-filter-bar`: the select filters and export actions fold behind a "Bộ lọc" button (shown below
 * 640px only, see roster.css) so the first rows of the list stay on the first screen. Wider screens always show them.
 */
export function usePhoneFilters() {
  const [open, setOpen] = useState(false);
  return {
    barProps: { 'data-open': open ? 'true' : 'false' },
    toggle: (
      <button type="button" className="roster-filter-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        Bộ lọc
      </button>
    ),
  };
}
