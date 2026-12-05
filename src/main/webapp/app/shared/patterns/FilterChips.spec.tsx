import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { FilterChips } from './FilterChips';

afterEach(cleanup);

describe('FilterChips', () => {
  it('presses the selected chip, shows counts in vi-VN and reports the clicked key', () => {
    const onSelect = vi.fn();
    render(
      <FilterChips
        label="Lọc theo hệ"
        selected="MT"
        onSelect={onSelect}
        items={[
          { key: '', label: 'Tất cả', count: 1234 },
          { key: 'MT', label: 'Ma túy', count: 2, title: 'Đối tượng hệ ma túy' },
          { key: 'HS', label: 'Hình sự', count: null },
        ]}
      />,
    );
    const group = screen.getByRole('group', { name: 'Lọc theo hệ' });
    expect(
      within(group)
        .getByRole('button', { name: /Ma túy/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(within(group).getByRole('button', { name: /Tất cả/ }).textContent).toContain('1.234');
    expect(within(group).getByRole('button', { name: /Hình sự/ }).textContent).toContain('…');
    fireEvent.click(within(group).getByText('Hình sự'));
    expect(onSelect).toHaveBeenCalledWith('HS');
  });
});
