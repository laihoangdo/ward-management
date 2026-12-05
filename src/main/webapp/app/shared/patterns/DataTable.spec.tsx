import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable } from './DataTable';
import { DataTablePagination } from './DataTablePagination';
import { PHONE_QUERY } from '../hooks/useMediaQuery';

type Person = { id: string; name: string; birth: string; note: string; hamlet: string };

const rows: Person[] = [
  { id: 'a', name: 'Nguyễn Văn A', birth: '1980', note: 'Cảnh báo', hamlet: 'Ấp 1' },
  { id: 'b', name: 'Trần Thị B', birth: '1992', note: '', hamlet: 'Ấp 2' },
];

const columns: ColumnDef<Person, any>[] = [
  { accessorKey: 'name', header: 'Họ và tên', meta: { mobile: 'title' } },
  { accessorKey: 'birth', header: 'Ngày sinh', meta: { priority: 'low' } },
  { accessorKey: 'note', header: 'Cảnh báo', meta: { mobile: 'badge' } },
  { accessorKey: 'hamlet', header: 'Ấp', meta: { mobile: 'hidden' } },
];

/** happy-dom is 1024px wide; this makes the phone query match. */
function stubPhone() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query === PHONE_QUERY,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('DataTable', () => {
  it('renders a captioned table with headers and cells, and marks low-priority columns', () => {
    render(<DataTable label="Danh sách đối tượng" columns={columns} rows={rows} getRowId={r => r.id} />);
    const table = screen.getByRole('table', { name: 'Danh sách đối tượng' });
    expect(within(table).getByRole('columnheader', { name: 'Họ và tên' })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: 'Ngày sinh' }).getAttribute('data-priority')).toBe('low');
    expect(within(table).getByText('Trần Thị B')).toBeTruthy();
  });

  it('repeats hidden low-priority values under the title on tablets (hidden from 1024px)', () => {
    const withTablet: ColumnDef<Person, any>[] = [
      { accessorKey: 'name', header: 'Họ và tên', meta: { mobile: 'title' } },
      { accessorKey: 'birth', header: 'Ngày sinh', meta: { priority: 'low', tablet: row => `Sinh ${row.birth}` } },
      { accessorKey: 'note', header: 'Cảnh báo', meta: { priority: 'low', tablet: row => row.note || null } },
    ];
    render(<DataTable label="DS" columns={withTablet} rows={rows} getRowId={r => r.id} />);
    const metaA = screen.getByText('Sinh 1980').parentElement as HTMLElement;
    expect(metaA.className).toContain('lg:hidden');
    expect(metaA.textContent).toBe('Sinh 1980Cảnh báo');
    expect(screen.getByText('Sinh 1992').parentElement?.textContent).toBe('Sinh 1992');
  });

  it('opens a row by click and by the title button, and marks the selected row', () => {
    const onRowClick = vi.fn();
    render(<DataTable label="DS" columns={columns} rows={rows} getRowId={r => r.id} selectedId="b" onRowClick={onRowClick} />);
    fireEvent.click(screen.getByText('1980'));
    expect(onRowClick).toHaveBeenLastCalledWith(rows[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Trần Thị B' }));
    expect(onRowClick).toHaveBeenLastCalledWith(rows[1]);
    expect(onRowClick).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Trần Thị B').closest('tr')?.getAttribute('aria-selected')).toBe('true');
  });

  it('turns rows into labelled cards on phones and leaves out hidden columns', () => {
    stubPhone();
    render(<DataTable label="DS" columns={columns} rows={rows} getRowId={r => r.id} onRowClick={vi.fn()} />);
    expect(screen.queryByRole('table')).toBeNull();
    const list = screen.getByRole('list', { name: 'DS' });
    const first = within(list).getAllByRole('listitem')[0];
    expect(within(first).getByRole('button', { name: 'Nguyễn Văn A' })).toBeTruthy();
    expect(within(first).getByText('Ngày sinh')).toBeTruthy();
    expect(within(first).getByText('1980')).toBeTruthy();
    expect(within(first).getByText('Cảnh báo')).toBeTruthy();
    expect(within(first).queryByText('Ấp 1')).toBeNull();
  });

  it('keeps the rows and offers Thử lại when loading fails', () => {
    const onRetry = vi.fn();
    render(<DataTable label="DS" columns={columns} rows={rows} getRowId={r => r.id} error="Mất kết nối" onRetry={onRetry} />);
    expect(screen.getByRole('alert').textContent).toContain('Mất kết nối');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Nguyễn Văn A')).toBeTruthy();
  });

  it('shows a loading status before the first rows and the empty message after', () => {
    const { rerender } = render(<DataTable label="DS" columns={columns} rows={[]} getRowId={r => r.id} loading empty="Không có dữ liệu" />);
    expect(screen.getByRole('status').textContent).toContain('Đang tải');
    rerender(<DataTable label="DS" columns={columns} rows={[]} getRowId={r => r.id} empty="Không có dữ liệu" />);
    expect(screen.getByText('Không có dữ liệu')).toBeTruthy();
  });
});

describe('DataTablePagination', () => {
  it('shows page, page count and total in vi-VN and disables the ends', () => {
    const onPageChange = vi.fn();
    render(<DataTablePagination page={0} pageSize={30} total={1095} itemLabel="đối tượng" onPageChange={onPageChange} />);
    expect(screen.getByText('Trang 1/37 · 1.095 đối tượng')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Trang trước' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it('offers a page size choice when asked and reports the new size', () => {
    const onPageSizeChange = vi.fn();
    render(
      <DataTablePagination
        page={0}
        pageSize={24}
        total={100}
        itemLabel="bản ghi"
        onPageChange={vi.fn()}
        pageSizeOptions={[12, 24, 48]}
        onPageSizeChange={onPageSizeChange}
      />,
    );
    const select = screen.getByLabelText('Số dòng mỗi trang') as HTMLSelectElement;
    expect(select.value).toBe('24');
    fireEvent.change(select, { target: { value: '48' } });
    expect(onPageSizeChange).toHaveBeenCalledWith(48);
  });

  it('disables "Trang sau" on the last page', () => {
    render(<DataTablePagination page={3} pageSize={30} total={95} itemLabel="hộ" onPageChange={vi.fn()} />);
    expect((screen.getByRole('button', { name: 'Trang sau' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
