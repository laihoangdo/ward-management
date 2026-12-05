import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ListPagination } from './ListPagination';

describe('ListPagination', () => {
  afterEach(cleanup);

  it('shows page x/y with the total and moves between pages', () => {
    const onPageChange = vi.fn();
    const { container } = render(<ListPagination page={1} pageSize={30} total={75} itemLabel="đối tượng" onPageChange={onPageChange} />);
    expect(container.querySelector('.roster-pagination-bar')?.textContent).toContain('Trang 2/3 · 75 đối tượng');
    fireEvent.click(screen.getByRole('button', { name: 'Trang trước' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onPageChange.mock.calls).toEqual([[0], [2]]);
  });

  it('disables both buttons on a single page and can hide the page count', () => {
    const { container } = render(
      <ListPagination page={0} pageSize={30} total={0} itemLabel="hộ/nhóm địa chỉ" onPageChange={vi.fn()} showPageCount={false} />,
    );
    expect(container.querySelector('span')?.textContent).toBe('Trang 1 · 0 hộ/nhóm địa chỉ');
    expect((screen.getByRole('button', { name: 'Trang trước' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Trang sau' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('disables "Trang sau" on the last page', () => {
    render(<ListPagination page={2} pageSize={30} total={61} itemLabel="cơ sở" onPageChange={vi.fn()} />);
    expect((screen.getByRole('button', { name: 'Trang sau' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Trang trước' }) as HTMLButtonElement).disabled).toBe(false);
  });
});
