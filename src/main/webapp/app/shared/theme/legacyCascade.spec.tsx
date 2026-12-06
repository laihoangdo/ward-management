import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Button, Checkbox, Input, Label, NativeSelect, Textarea } from '../ui/primitives';
import { DataTable } from '../patterns/DataTable';
import { SelectFilter } from '../patterns/SelectFilter';
import { FilterChips } from '../patterns/FilterChips';

const app = path.resolve(__dirname, '../..');
const read = (file: string) =>
  fs
    .readFileSync(path.join(app, file), 'utf8')
    .replace(/\r\n/g, '\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');
const LEGACY = ['shared/list/listPage.css', 'roster/roster.css', 'gis/index.css', 'shared/ui/ui.css'];
const TAG = /(?<![\w\-.#'"=[:])(button|input|select|textarea|label|td|th)(?![\w-])/;

/** Splits a selector list on top-level commas only (not inside :is(), :not()…). */
const splitTop = (selector: string) => {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    if (selector[i] === '(') depth++;
    else if (selector[i] === ')') depth--;
    else if (selector[i] === ',' && depth === 0) {
      parts.push(selector.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(selector.slice(start));
  return parts;
};

afterEach(cleanup);

/** Selectors of every rule (nested at-rules included) in a stylesheet. */
const selectorsOf = (css: string) =>
  [...css.matchAll(/([^{}@;]+)\{/g)].map(m => m[1].trim()).filter(s => s && !s.startsWith('@') && !/^(from|to|\d+%)$/.test(s));

describe('legacy CSS leaves the shadcn primitives alone', () => {
  it('scopes every element selector of the legacy stylesheets with :not([data-ui])', () => {
    // Unlayered legacy CSS always beats Tailwind utilities (@layer utilities), so it must not reach the primitives.
    const offenders = LEGACY.flatMap(file =>
      selectorsOf(read(file))
        .flatMap(splitTop)
        .map(part => part.trim())
        // Focus rings stay on every control (next test).
        .filter(part => !part.includes(':focus-visible'))
        .filter(
          part =>
            TAG.test(part.replace(/:not\(\[data-ui\]\)/g, '')) &&
            !/(button|input|select|textarea|label|td|th)(:not\(\[data-ui\]\))/.test(part),
        )
        .map(part => `${file}: ${part}`),
    );
    expect(offenders).toEqual([]);
  });

  it('keeps focus rings on every control, primitives included', () => {
    // Focus rings are wanted everywhere (MASTER: focus ring always visible), so :focus-visible rules stay unscoped.
    const scopedFocus = LEGACY.flatMap(file =>
      selectorsOf(read(file))
        .flatMap(splitTop)
        .filter(part => part.includes(':focus-visible') && part.includes(':not([data-ui])'))
        .map(part => `${file}: ${part.trim()}`),
    );
    expect(scopedFocus).toEqual([]);
  });

  it('marks primitives, table cells, filters and chips with data-ui', () => {
    render(
      <>
        <Button>Lưu</Button>
        <Label htmlFor="x">Họ tên</Label>
        <Input id="x" />
        <Textarea aria-label="Ghi chú" />
        <NativeSelect aria-label="Chọn">
          <option>A</option>
        </NativeSelect>
        <Checkbox aria-label="Chọn hộ" />
        <SelectFilter label="Nguồn" value="" allLabel="Tất cả" options={[]} onChange={() => undefined} />
        <FilterChips label="Hệ" selected="" onSelect={() => undefined} items={[{ key: '', label: 'Tất cả' }]} />
        <DataTable
          label="DS"
          columns={[{ accessorKey: 'name', header: 'Tên', meta: { mobile: 'title' } }]}
          rows={[{ id: '1', name: 'A' }]}
          getRowId={r => r.id}
          onRowClick={() => undefined}
        />
      </>,
    );
    for (const el of [
      screen.getByRole('button', { name: 'Lưu' }),
      screen.getByText('Họ tên'),
      screen.getByLabelText('Họ tên'),
      screen.getByLabelText('Ghi chú'),
      screen.getByLabelText('Chọn'),
      screen.getByRole('checkbox', { name: 'Chọn hộ' }),
      screen.getByLabelText('Nguồn'),
      screen.getByRole('button', { name: 'Tất cả' }),
      screen.getByRole('button', { name: 'A' }),
      screen.getByRole('columnheader', { name: 'Tên' }),
      screen.getByRole('button', { name: 'A' }).closest('td') as HTMLElement,
    ]) {
      expect(el.hasAttribute('data-ui')).toBe(true);
    }
  });

  it('folds SelectFilter behind "Bộ lọc" on phones on every record screen', () => {
    render(<SelectFilter label="Nguồn" value="" allLabel="Tất cả" options={[]} onChange={() => undefined} />);
    expect(screen.getByLabelText('Nguồn').closest('.roster-filter-select')).not.toBeNull();
    // The rule lives in listPage.css, which every record screen loads (roster.css is loaded by the roster only).
    expect(read('shared/list/listPage.css')).toMatch(
      /@media \(max-width: 639\.98px\)\s*\{[^}]*\.roster-list-pane\s+\.roster-filter-bar\.roster-filter-bar--sheet\s+:is\(\.roster-filter-select, \.roster-list-export, \.roster-filter-cta\)\s*\{\s*display: none;/,
    );
  });

  it('spaces stacked record pages once: no legacy header margin on top of the 10px gap', () => {
    expect(read('shared/list/listPage.css')).toMatch(/\.roster-page:not\(\.ui-stack\) > \.ui-page-header\s*\{\s*margin-bottom: 8px;/);
    for (const file of ['subjects/SubjectsTab.tsx', 'facilities/FacilitiesTab.tsx', 'boarding/BoardingHousesTab.tsx']) {
      expect(fs.readFileSync(path.join(app, file), 'utf8')).toMatch(/roster-page roster-embedded [a-z-]+ ui-stack flex flex-col gap-2\.5/);
    }
  });

  it('keeps the open state of the "Công cụ" trigger and a sticky pagination bar', () => {
    const ui = read('shared/ui/ui.css');
    expect(ui).toMatch(/\.ui-menu \.ui-menu-trigger\[aria-expanded='true'\]\s*\{[^}]*background:/);
    const list = read('shared/list/listPage.css');
    expect(list).toMatch(/\.roster-pagination-bar\s*\{[^}]*position: sticky;/);
  });
});
