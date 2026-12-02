import React from 'react';

export interface StatTileItem {
  key: string;
  label: string;
  /** null while the count is unknown (loading or failed): shown as "…". */
  value: number | null;
  /** A warning tile is coloured only while its value is above zero. */
  tone?: 'neutral' | 'warning';
  /** false for a figure that filters nothing (e.g. tenants currently living). */
  selectable?: boolean;
  hint?: string;
}

export interface StatTilesProps {
  items: StatTileItem[];
  /** Key of the tile whose filter is applied, or the keys of several independent filters. */
  selected?: string | string[] | null;
  /** Called with the tile key, or null when a selected tile is clicked again; `toggled` is always the clicked tile. */
  onSelect?: (key: string | null, toggled: string) => void;
  /** Accessible name of the group. */
  label: string;
}

const numberFormat = new Intl.NumberFormat('vi-VN');

/** Quick figures of a record screen; each selectable tile applies the matching list filter. */
export const StatTiles = ({ items, selected = null, onSelect, label }: StatTilesProps) => (
  // The frame is the size container: tiles sit in one row of all items, or two columns when the frame is narrow
  // (e.g. the list pane beside the map), never a lopsided 3 + 1.
  <div className="ui-stats-frame">
    <div className="ui-stats" role="group" aria-label={label} style={{ '--ui-stat-count': String(items.length) } as React.CSSProperties}>
      {items.map(item => {
        const warning = item.tone === 'warning' && (item.value ?? 0) > 0;
        const body = (
          <>
            <span className="ui-stat-label">{item.label}</span>
            <span className="ui-stat-value">{item.value === null ? '…' : numberFormat.format(item.value)}</span>
          </>
        );
        const common = {
          className: 'ui-stat',
          'data-warning': warning ? 'true' : undefined,
          title: item.hint,
        };
        if (!onSelect || item.selectable === false)
          return (
            <div key={item.key} {...common}>
              {body}
            </div>
          );
        const pressed = Array.isArray(selected) ? selected.includes(item.key) : selected === item.key;
        return (
          <button
            key={item.key}
            type="button"
            {...common}
            aria-pressed={pressed}
            onClick={() => onSelect(pressed ? null : item.key, item.key)}
          >
            {body}
          </button>
        );
      })}
    </div>
  </div>
);
