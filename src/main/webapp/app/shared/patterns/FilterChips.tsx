import React from 'react';
import { Button } from '../ui/primitives';

export interface FilterChip {
  key: string;
  label: string;
  /** null while unknown: shown as "…". Omit for a chip without a count. */
  count?: number | null;
  title?: string;
}

export interface FilterChipsProps {
  /** Accessible name of the group. */
  label: string;
  items: FilterChip[];
  selected: string;
  onSelect: (key: string) => void;
  /** Extra line after the chips (e.g. why a category is hidden). */
  note?: React.ReactNode;
}

/** One-choice filter chips; scroll sideways inside themselves on phones instead of wrapping into rows. */
export function FilterChips({ label, items, selected, onSelect, note }: FilterChipsProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
    >
      {items.map(item => (
        <Button
          key={item.key}
          variant="outline"
          size="sm"
          title={item.title}
          aria-pressed={selected === item.key}
          className="shrink-0 rounded-full aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground"
          onClick={() => onSelect(item.key)}
        >
          {item.count !== undefined && (
            <span className="font-bold tabular-nums">{item.count === null ? '…' : item.count.toLocaleString('vi-VN')}</span>
          )}
          {item.label}
        </Button>
      ))}
      {note ? <span className="shrink-0 text-xs text-muted-foreground">{note}</span> : null}
    </div>
  );
}
