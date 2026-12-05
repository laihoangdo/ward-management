import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SearchableSelect } from './SearchableSelect';

describe('Searchable selection keyboard access', () => {
  it('opens from the keyboard and selects the highlighted option', () => {
    const change = vi.fn();
    render(<SearchableSelect label="Ấp" value="" onChange={change} options={['Bắc Lân', 'Đông Lân']} allowCustom={false} />);
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Ấp' }), { key: 'ArrowDown' });
    const search = screen.getByRole('combobox', { name: 'Nhập tìm kiếm...' });
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(change).toHaveBeenCalledWith('Đông Lân');
  });
  it('consumes Escape while closing its popup', () => {
    const parent = vi.fn();
    render(
      <div onKeyDown={parent}>
        <SearchableSelect label="Ấp" value="" onChange={vi.fn()} options={['Bắc Lân']} />
      </div>,
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Ấp' }));
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Nhập tìm kiếm...' }), { key: 'Escape' });
    expect(parent).not.toHaveBeenCalled();
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('uses theme token classes on label, trigger and dropdown options for dark-mode contrast', () => {
    render(<SearchableSelect label="Ấp" value="Bắc Lân" onChange={vi.fn()} options={['Bắc Lân', 'Đông Lân']} />);
    const label = screen.getByText('Ấp').closest('label');
    const trigger = screen.getByRole('combobox', { name: 'Ấp' });
    expect(label?.className).not.toMatch(/\btext-slate-700\b/);
    expect(label?.className).toMatch(/\btext-foreground\b/);
    expect(trigger.className).not.toMatch(/\bbg-slate-50\b/);
    expect(trigger.className).toMatch(/\bbg-muted\b/);

    fireEvent.click(trigger);
    const search = screen.getByRole('combobox', { name: 'Nhập tìm kiếm...' });
    const listbox = screen.getByRole('listbox');
    const option = screen.getByRole('option', { name: 'Đông Lân' });
    expect(search.className).not.toMatch(/\bbg-white\b/);
    expect(search.className).toMatch(/\bbg-(card|muted)\b/);
    expect(option.className).not.toMatch(/\btext-slate-700\b/);
    expect(listbox.parentElement?.className).not.toMatch(/\bbg-white\b/);
  });
});
