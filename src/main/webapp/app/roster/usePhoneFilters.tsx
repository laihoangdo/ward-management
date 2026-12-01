import React, { useState } from 'react';

/**
 * Phone layout of a `.roster-filter-bar`: the select filters and export actions fold behind a "Bộ lọc" button (shown below
 * 640px only, see roster.css) so the first rows of the list stay on the first screen. Wider screens always show them.
 */
/** `active` = how many of the folded filters are set, shown on the button so a filtered list never looks unfiltered. */
export function usePhoneFilters(active = 0) {
  const [open, setOpen] = useState(false);
  return {
    barProps: { 'data-open': open ? 'true' : 'false' },
    toggle: (
      <button type="button" className="roster-filter-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        {active > 0 ? `Bộ lọc (${active})` : 'Bộ lọc'}
      </button>
    ),
  };
}
