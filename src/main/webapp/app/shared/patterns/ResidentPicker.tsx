import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Button, Input, Label } from '../ui/primitives';
import { birthText } from '../util/format';
import { errorText } from '../util/apiError';

export type PickedResident = { id: string; full_name: string; birth_date?: string; birth_year?: number; birth_date_precision?: string };

export interface ResidentPickerProps {
  /** id of the search input (for labels and error links). */
  id: string;
  label: string;
  value: PickedResident | null;
  onChange: (resident: PickedResident | null) => void;
  /** The chosen resident cannot be changed (editing an existing record). */
  locked?: boolean;
  required?: boolean;
  error?: string;
  autoFocus?: boolean;
}

/** Find a resident of the officer's territory by name or identity number (at least 2 characters). */
export function ResidentPicker({ id, label, value, onChange, locked = false, required = false, error, autoFocus }: ResidentPickerProps) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<PickedResident[]>([]);
  const [searchError, setSearchError] = useState('');

  useEffect(() => {
    if (value || query.trim().length < 2) {
      setMatches([]);
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      axios
        .get<PickedResident[]>('/api/roster/residents/search', { params: { search: query.trim() } })
        .then(r => !cancelled && setMatches(Array.isArray(r.data) ? r.data : []))
        .catch(e => !cancelled && setSearchError(errorText(e)));
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, value]);

  if (value) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{label}</span>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted px-3 py-2 text-sm">
          <span>
            <strong>{value.full_name}</strong> · {birthText(value)}
          </span>
          {!locked && (
            <Button variant="outline" size="sm" onClick={() => onChange(null)}>
              Chọn người khác
            </Button>
          )}
        </div>
      </div>
    );
  }

  const errorId = `${id}-error`;
  const shownError = error || searchError;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>
        {label}
        {required ? ' *' : ''}
      </Label>
      <Input
        id={id}
        autoFocus={autoFocus}
        type="search"
        value={query}
        maxLength={100}
        placeholder="Nhập ít nhất 2 ký tự"
        aria-invalid={shownError ? true : undefined}
        aria-describedby={shownError ? errorId : undefined}
        onChange={e => setQuery(e.target.value)}
      />
      {shownError ? (
        <p id={errorId} className="m-0 text-xs font-medium text-status-danger">
          {shownError}
        </p>
      ) : null}
      {matches.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Kết quả tìm nhân khẩu">
          {matches.map(m => (
            <li key={m.id} className="flex flex-wrap items-baseline gap-2">
              <Button variant="link" onClick={() => onChange(m)}>
                {m.full_name}
              </Button>
              <span className="text-xs text-muted-foreground">{birthText(m)}</span>
            </li>
          ))}
        </ul>
      )}
      {query.trim().length >= 2 && matches.length === 0 && (
        <span className="text-xs text-muted-foreground">Không thấy? Thêm nhân khẩu ở mục Quản lý nhân khẩu trước.</span>
      )}
    </div>
  );
}
