import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import axios from 'axios';
import { stubViewport } from '../shared/ui/stubViewport';
import BoardingHousesTab from './BoardingHousesTab';
import BoardingHouseDetail from './BoardingHouseDetail';

vi.mock('axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    isAxiosError: () => false,
    interceptors: { request: { use: vi.fn() } },
  },
}));

const summary = {
  total: 3,
  tenants: 7,
  undeclared: 1,
  expiring: 1,
  over_capacity: 1,
  no_rooms: 1,
  license_due: 0,
  warningDays: 30,
  canManage: true,
};
const tenant = {
  id: 't1',
  room_id: 'r1',
  full_name: 'Trần Thị Thuê',
  birth_year: 2000,
  gender: 'FEMALE',
  identity_masked: '079••••••456',
  moved_in_on: '2026-11-01',
  expected_until: '2026-12-01',
  declared_on: null,
  undeclared: true,
  expiring: true,
  expired: false,
  ends_on: '2026-12-01',
};
const house = {
  id: 'h1',
  business_name: 'Nhà trọ Bình An',
  raw_address: '12 Đường số 3',
  representative_name: 'Trần Văn Chủ',
  room_count: 2,
  capacity_total: 3,
  tenant_count: 2,
  undeclared_count: 1,
  expiring_count: 1,
  over_capacity_rooms: 1,
  license_due: false,
  license_expired: false,
  canManage: true,
  rooms: [
    {
      id: 'r1',
      code: 'P01',
      floor: 1,
      area_m2: 12.5,
      capacity: 1,
      status: 'ACTIVE',
      occupied: 2,
      over_capacity: true,
      tenants: [tenant, { ...tenant, id: 't2', full_name: 'Lê Văn Ở', undeclared: false, expiring: false, declared_on: '2026-11-02' }],
    },
    { id: 'r2', code: 'P02', capacity: 2, status: 'ACTIVE', occupied: 0, over_capacity: false, tenants: [] },
  ],
  history: [{ id: 't0', full_name: 'Người Cũ', room_code: 'P02', moved_in_on: '2026-01-01', moved_out_on: '2026-06-01' }],
};

const facility = {
  id: 'h1',
  type: 'BOARDING_HOUSE',
  business_name: 'Nhà trọ Bình An',
  representative_name: 'Trần Văn Chủ',
  employees: [{ id: 'e1', full_name: 'Ngô Văn Quản Lý', position: 'Quản lý', started_on: '2026-01-01' }],
  violations: [{ id: 'v1', content: 'Không khai báo lưu trú', occurred_on: '2026-09-01', penalty: 'Phạt tiền' }],
  documents: [],
};

const renderTab = () =>
  render(
    <MemoryRouter>
      <BoardingHousesTab />
    </MemoryRouter>,
  );

describe('Boarding houses tab', () => {
  beforeEach(() => {
    vi.mocked(axios.get).mockReset();
    vi.mocked(axios.post).mockReset();
    vi.mocked(axios.get).mockImplementation(url => {
      const u = String(url);
      if (u.endsWith('/summary')) return Promise.resolve({ data: summary });
      if (u === '/api/boarding-houses/h1') return Promise.resolve({ data: house });
      if (u === '/api/facilities/h1') return Promise.resolve({ data: facility });
      return Promise.resolve({ data: { items: [house], total: 1, page: 0, pageSize: 30 } });
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lists boarding houses with occupancy and warnings', async () => {
    renderTab();
    expect(await screen.findByText('Nhà trọ Bình An')).toBeTruthy();
    const row = screen.getByText('Nhà trọ Bình An').closest('tr') as HTMLElement;
    expect(within(row).getByText('2/3')).toBeTruthy();
    expect(within(row).getByText('1 chưa khai báo')).toBeTruthy();
    expect(within(row).getByText('1 phòng vượt số người')).toBeTruthy();
  });

  it('marks owner, room count and licence columns as low priority', async () => {
    renderTab();
    const row = (await screen.findByText('Nhà trọ Bình An')).closest('tr') as HTMLElement;
    const low = Array.from(row.closest('table')?.querySelectorAll('th[data-priority="low"]') ?? []).map(th => th.textContent);
    expect(low).toEqual(expect.arrayContaining(['Chủ trọ', 'Phòng', 'Hạn giấy phép']));
  });

  it('filters undeclared tenants from the quick-figure tile', async () => {
    renderTab();
    await screen.findByText('Nhà trọ Bình An');
    expect(screen.getByRole('heading', { level: 2, name: 'Nhà trọ' })).toBeTruthy();
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Số liệu nhanh nhà trọ' })).getByRole('button', { name: /Có người chưa khai báo/ }),
    );
    await waitFor(() =>
      expect(axios.get).toHaveBeenCalledWith('/api/boarding-houses', { params: expect.objectContaining({ due: 'UNDECLARED' }) }),
    );
  });

  it('shows tenants as a figure, not a filter', async () => {
    renderTab();
    await screen.findByText('Nhà trọ Bình An');
    const tiles = screen.getByRole('group', { name: 'Số liệu nhanh nhà trọ' });
    expect(within(tiles).getByText('Người đang thuê')).toBeTruthy();
    expect(within(tiles).queryByRole('button', { name: /Người đang thuê/ })).toBeNull();
  });

  it('keeps the other warnings reachable as chips', async () => {
    renderTab();
    await screen.findByText('Nhà trọ Bình An');
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Lọc theo cảnh báo' })).getByRole('button', { name: /Phòng vượt số người tối đa/ }),
    );
    await waitFor(() =>
      expect(axios.get).toHaveBeenCalledWith('/api/boarding-houses', { params: expect.objectContaining({ due: 'OVER_CAPACITY' }) }),
    );
  });

  it('shows a load error with a retry that loads the list again', async () => {
    let failList = true;
    vi.mocked(axios.get).mockImplementation(url => {
      const u = String(url);
      if (u.endsWith('/summary')) return Promise.resolve({ data: summary });
      if (failList) return Promise.reject(new Error('offline'));
      return Promise.resolve({ data: { items: [house], total: 1, page: 0, pageSize: 30 } });
    });
    renderTab();
    const alert = await screen.findByRole('alert');
    failList = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Nhà trọ Bình An')).toBeTruthy();
  });

  it('opens rooms with their tenants and history', async () => {
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Nhà trọ Bình An' }));
    const detail = await screen.findByRole('region', { name: 'Nhà trọ Nhà trọ Bình An' });
    expect(within(detail).getByText('Phòng P01 · Tầng 1 · 12,5 m²')).toBeTruthy();
    expect(within(detail).getByText('2/1 người · vượt số người tối đa')).toBeTruthy();
    expect(within(detail).getByText('Trần Thị Thuê')).toBeTruthy();
    expect(within(detail).getAllByText('Chưa khai báo').length).toBe(1);
    expect(within(detail).getByText('Phòng trống.')).toBeTruthy();
    expect(within(detail).getByText('Người Cũ')).toBeTruthy();
  });

  it('renders exactly 4 StatTiles matching MASTER specification', async () => {
    renderTab();
    await screen.findByText('Nhà trọ Bình An');
    const tiles = screen.getByRole('group', { name: 'Số liệu nhanh nhà trọ' });
    const statItems = tiles.querySelectorAll('.ui-stat');
    expect(statItems).toHaveLength(4);
    expect(within(tiles).getByText('Tổng nhà trọ')).toBeTruthy();
    expect(within(tiles).getByText('Người đang thuê')).toBeTruthy();
    expect(within(tiles).getByText(/Chưa khai báo/i)).toBeTruthy();
    expect(within(tiles).getByText(/hết hạn ở/i)).toBeTruthy();
  });

  it('shows the boarding house detail beside the list on desktop (≥ 1024px)', async () => {
    stubViewport(true);
    const { container } = renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Nhà trọ Bình An' }));
    const pane = await screen.findByRole('complementary', { name: 'Nhà trọ Bình An' });
    expect(pane.classList.contains('roster-detail-pane')).toBe(true);
    expect(screen.queryByRole('dialog', { name: 'Nhà trọ Bình An' })).toBeNull();
    expect(container.querySelector('.roster-workspace')?.classList.contains('has-selection')).toBe(true);
    fireEvent.click(within(pane).getByRole('button', { name: 'Đóng chi tiết' }));
    expect(screen.queryByRole('complementary', { name: 'Nhà trọ Bình An' })).toBeNull();
  });

  it('opens row detail inside DetailDrawer with pinned close button and opens phone filter sheet', async () => {
    stubViewport(false);
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Nhà trọ Bình An' }));
    const drawer = await screen.findByRole('dialog', { name: 'Nhà trọ Bình An' });
    expect(drawer.classList.contains('ui-drawer')).toBe(true);
    fireEvent.click(within(drawer).getByRole('button', { name: 'Đóng chi tiết' }));
    expect(screen.queryByRole('dialog', { name: 'Nhà trọ Bình An' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Bộ lọc' }));
    const filterDialog = await screen.findByRole('dialog', { name: 'Bộ lọc' });
    expect(filterDialog.classList.contains('ui-dialog')).toBe(true);
    fireEvent.click(within(filterDialog).getByRole('button', { name: 'Áp dụng' }));
    expect(screen.queryByRole('dialog', { name: 'Bộ lọc' })).toBeNull();
  });
});

describe('Boarding house detail', () => {
  beforeEach(() => {
    vi.mocked(axios.get).mockReset();
    vi.mocked(axios.get).mockImplementation(url =>
      String(url) === '/api/facilities/h1' ? Promise.resolve({ data: facility }) : Promise.resolve({ data: { items: [] } }),
    );
  });
  afterEach(cleanup);

  it('shows the owner, employees and violations of the same household', async () => {
    render(
      <BoardingHouseDetail
        house={{ ...house, canManageFacilities: true }}
        canManage={false}
        onChanged={vi.fn()}
        onOpenFacility={vi.fn()}
      />,
    );
    expect(await screen.findByText('Ngô Văn Quản Lý')).toBeTruthy();
    expect(screen.getByText('Không khai báo lưu trú')).toBeTruthy();
    expect(screen.getByText('Lịch sử vi phạm (1)')).toBeTruthy();
    expect(vi.mocked(axios.get)).toHaveBeenCalledWith('/api/facilities/h1');
    // Employee and violation entry follow the establishment permission, separate from the room permission.
    expect(screen.getByText('+ Nhân viên')).toBeTruthy();
    expect(screen.getByText('+ Vi phạm')).toBeTruthy();
  });

  it('hides write actions without the manage permission', () => {
    render(<BoardingHouseDetail house={house} canManage={false} onChanged={vi.fn()} onOpenFacility={vi.fn()} />);
    expect(screen.queryByText('+ Phòng')).toBeNull();
    expect(screen.queryByText('+ Người thuê')).toBeNull();
    expect(screen.queryByText('Chuyển đi')).toBeNull();
    expect(screen.queryByText('+ Nhân viên')).toBeNull();
    // The establishment screen stays reachable for editing the licence.
    expect(screen.getByText('Mở ở Cơ sở kinh doanh')).toBeTruthy();
  });

  it('registers a tenant from outside the hamlet in a room', async () => {
    const onChanged = vi.fn();
    vi.mocked(axios.post).mockReset();
    vi.mocked(axios.post).mockResolvedValue({ data: house });
    render(<BoardingHouseDetail house={house} canManage onChanged={onChanged} onOpenFacility={vi.fn()} />);
    fireEvent.click(screen.getAllByText('+ Người thuê')[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Người ngoài địa bàn' }));
    fireEvent.change(screen.getByLabelText('Họ và tên *'), { target: { value: 'Phạm Thị Mới' } });
    fireEvent.change(screen.getByLabelText('Số ĐDCN / CCCD (giữ số 0 đầu)'), { target: { value: '079300000555' } });
    fireEvent.change(screen.getByLabelText('Ở đến ngày (dự kiến / hạn tạm trú)'), { target: { value: '2027-05-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(vi.mocked(axios.post).mock.calls[0][0]).toBe('/api/boarding-houses/h1/rooms/r2/tenants');
    expect(vi.mocked(axios.post).mock.calls[0][1]).toMatchObject({
      fullName: 'Phạm Thị Mới',
      identity: '079300000555',
      expectedUntil: '2027-05-01',
    });
  });

  it('refuses a short identity number before sending', async () => {
    vi.mocked(axios.post).mockReset();
    render(<BoardingHouseDetail house={house} canManage onChanged={vi.fn()} onOpenFacility={vi.fn()} />);
    fireEvent.click(screen.getAllByText('+ Người thuê')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Người ngoài địa bàn' }));
    fireEvent.change(screen.getByLabelText('Họ và tên *'), { target: { value: 'A' } });
    fireEvent.change(screen.getByLabelText('Số ĐDCN / CCCD (giữ số 0 đầu)'), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect((await screen.findByRole('alert')).textContent).toContain('9–12 chữ số');
    expect(screen.getByLabelText('Số ĐDCN / CCCD (giữ số 0 đầu)').getAttribute('aria-invalid')).toBe('true');
    expect(axios.post).not.toHaveBeenCalled();
  });

  it('moves a tenant out', async () => {
    const onChanged = vi.fn();
    vi.mocked(axios.post).mockReset();
    vi.mocked(axios.post).mockResolvedValue({ data: house });
    render(<BoardingHouseDetail house={house} canManage onChanged={onChanged} onOpenFacility={vi.fn()} />);
    fireEvent.click(screen.getAllByText('Chuyển đi')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(vi.mocked(axios.post).mock.calls[0][0]).toBe('/api/boarding-houses/h1/tenants/t1/move-out');
    expect(vi.mocked(axios.post).mock.calls[0][1]).toHaveProperty('date');
  });

  it('opens TenantDialog inside ResponsiveDialog', () => {
    render(<BoardingHouseDetail house={house} canManage onChanged={vi.fn()} onOpenFacility={vi.fn()} />);
    fireEvent.click(screen.getAllByText('+ Người thuê')[0]);
    const dialog = screen.getByRole('dialog', { name: 'Đăng ký người thuê phòng P01' });
    expect(dialog.classList.contains('ui-dialog')).toBe(true);
    expect(dialog.querySelector('.ui-dialog-foot')?.textContent).toContain('Lưu');
  });
});
