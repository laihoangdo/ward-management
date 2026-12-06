import React, { useId } from 'react';
import { Label, NativeSelect } from '../ui/primitives';
import { cn } from '../lib/cn';

export interface SelectFilterProps {
  label: string;
  value: string;
  /** [value, label] pairs. */
  options: readonly (readonly string[])[];
  /** Label of the empty value ("Tất cả", "Không lọc"); omit when every option is a real value. */
  allLabel?: string;
  onChange: (value: string) => void;
  className?: string;
}

/** Labelled native select used in list filter bars and the phone "Bộ lọc" sheet. */
export function SelectFilter({ label, value, options, allLabel, onChange, className }: SelectFilterProps) {
  const id = useId();
  return (
    <div className={cn('roster-filter-select flex min-w-44 flex-col gap-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} value={value} onChange={e => onChange(e.target.value)}>
        {allLabel !== undefined && <option value="">{allLabel}</option>}
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
