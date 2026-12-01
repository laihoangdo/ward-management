import React, { useId, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';

export interface FilterBarProps {
  search?: { value: string; onChange: (value: string) => void; placeholder: string; label: string };
  /** Quick filter chips, one horizontally scrolling row on phones. */
  chips?: React.ReactNode;
  /** Less used filters (selects), hidden behind a toggle. */
  more?: React.ReactNode;
  moreLabel?: string;
  /** Opens "more" from the start, e.g. while one of its filters is active. */
  moreInitiallyOpen?: boolean;
}

/** Search box, filter chips and an optional "more filters" panel. */
export const FilterBar = ({ search, chips, more, moreLabel = 'Bộ lọc khác', moreInitiallyOpen = false }: FilterBarProps) => {
  const [open, setOpen] = useState(moreInitiallyOpen);
  const panelId = useId();
  return (
    <div className="ui-filter-bar">
      <div className="ui-filter-row">
        {search !== undefined && (
          <label className="ui-search">
            <Search aria-hidden="true" size={16} className="ui-search-icon" />
            <input
              type="search"
              aria-label={search.label}
              placeholder={search.placeholder}
              value={search.value}
              onChange={e => search.onChange(e.target.value)}
            />
          </label>
        )}
        {Boolean(chips) && <div className="ui-chips">{chips}</div>}
        {Boolean(more) && (
          <button
            type="button"
            className="ui-chip ui-more-toggle"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen(v => !v)}
          >
            <SlidersHorizontal aria-hidden="true" size={14} />
            {moreLabel}
          </button>
        )}
      </div>
      {Boolean(more) && open && (
        <div className="ui-filter-more" id={panelId}>
          {more}
        </div>
      )}
    </div>
  );
};
