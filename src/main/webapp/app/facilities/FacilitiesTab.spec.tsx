import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import axios from 'axios';
import { stubViewport } from '../shared/ui/stubViewport';
import FacilitiesTab from './FacilitiesTab';
import FacilityDetail from './FacilityDetail';

vi.mock('axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    isAxiosError: () => false,
    interceptors: { request: { use: vi.fn() } },
  },
}));

const summary = {
  conditional: 2,
  other: 5,
  license_due: 1,
  byType: { BUSINESS: 4, BOARDING_HOUSE: 2, ENTERPRISE: 1, RELIGIOUS: 0 },
  licenseWarningDays: 30,
  canManage: true,
  canEditHousehold: true,
};
const facility = {
  id: 'h1',
  business_name: 'Nhà trọ Bình An',
  type: 'BOARDING_HOUSE',
  business_category: 'Cho thuê phòng',
  raw_address: '12 Đường số 3',
  representative_name: 'Trần Văn Chủ',
  license_type: 'SECURITY_CONDITION',
  license_number: '123/ANTT',
  license_expiry_on: '2026-12-01',
  is_conditional: true,
  license_due: true,
  license_expired: false,
  employee_count: 1,
  violation_count: 1,
  owner: null,
  employees: [{ id: 'e1', full_name: 'Lê Văn Ngoài', position: 'Bảo vệ', identity_masked: '079••••••123', started_on: '2026-01-02' }],
  violations: [{ id: 'v1', content: 'Không trình báo lưu trú', penalty: 'Phạt 2.000.000đ', occurred_on: '2026-10-01' }],
  documents: [{ id: 1, doc_name: 'GCN ANTT', document_number: '45/GCN', expiry_on: '2027-05-01' }],
};

const renderTab = (props: React.ComponentProps<typeof FacilitiesTab> = {}) =>
  render(
    <MemoryRouter>
      <FacilitiesTab {...props} />
    </MemoryRouter>,
  );

describe('Facilities tab', () => {
  beforeEach(() => {
    vi.mocked(axios.get).mockReset();
    vi.mocked(axios.post).mockReset();
    vi.mocked(axios.get).mockImplementation(url => {
      const u = String(url);
      if (u.endsWith('/summary')) return Promise.resolve({ data: summary });
      if (u.endsWith('/attachments')) return Promise.resolve({ data: [] });
      if (u === '/api/facilities/h1') return Promise.resolve({ data: facility });
      return Promise.resolve({ data: { items: [facility], total: 1, page: 0, pageSize: 30 } });
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('starts on conditional businesses and shows licence warnings', async () => {
    renderTab();
    expect(await screen.findByText('Nhà trọ Bình An')).toBeTruthy();
    expect(axios.get).toHaveBeenCalledWith('/api/facilities', { params: expect.objectContaining({ group: 'CONDITIONAL' }) });
    const row = screen.getByText('Nhà trọ Bình An').closest('tr') as HTMLElement;
    expect(within(row).getByText('Giấy phép sắp hết hạn')).toBeTruthy();
    expect(within(row).getByText('123/ANTT')).toBeTruthy();
    const groups = screen.getByRole('group', { name: 'Nhóm cơ sở' });
    expect(within(groups).getByText('Cơ sở, DN địa bàn')).toBeTruthy();
  });

  it('marks owner, licence, employee and violation columns as low priority', async () => {
    renderTab();
    const row = (await screen.findByText('Nhà trọ Bình An')).closest('tr') as HTMLElement;
    const low = Array.from(row.closest('table')?.querySelectorAll('th[data-priority="low"]') ?? []).map(th => th.textContent);
    expect(low).toEqual(expect.arrayContaining(['Chủ / người đại diện', 'Số giấy phép', 'Hạn giấy phép', 'Nhân viên', 'Vi phạm']));
  });

  it('offers "Xem tất cả" on an empty filtered list and clears every filter', async () => {
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({ data: String(url).endsWith('/summary') ? summary : { items: [], total: 0, page: 0, pageSize: 30 } }),
    );
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Xem tất cả (7 cơ sở)' }));
    await waitFor(() => expect(vi.mocked(axios.get).mock.lastCall).toEqual(['/api/facilities', { params: { page: 0 } }]));
  });

  it('shows a load error with a retry that loads the list again', async () => {
    let failList = true;
    vi.mocked(axios.get).mockImplementation(url => {
      const u = String(url);
      if (u.endsWith('/summary')) return Promise.resolve({ data: summary });
      if (failList) return Promise.reject(new Error('offline'));
      return Promise.resolve({ data: { items: [facility], total: 1, page: 0, pageSize: 30 } });
    });
    renderTab();
    const alert = await screen.findByRole('alert');
    failList = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Nhà trọ Bình An')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the page heading and the group and licence figures as one row of tiles', async () => {
    renderTab();
    expect(await screen.findByRole('heading', { level: 2, name: 'Cơ sở kinh doanh' })).toBeTruthy();
    const tiles = screen.getByRole('group', { name: 'Nhóm cơ sở' });
    expect(
      within(tiles)
        .getByRole('button', { name: /CSKD có điều kiện/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(within(tiles).getByRole('button', { name: /Giấy phép hết \/ sắp hết hạn/ })).toBeTruthy();
  });

  it('colours the licence tile only when a licence is due', async () => {
    vi.mocked(axios.get).mockImplementation(url =>
      Promise.resolve({
        data: String(url).endsWith('/summary') ? { ...summary, license_due: 0 } : { items: [], total: 0, page: 0, pageSize: 30 },
      }),
    );
    renderTab();
    const license = await screen.findByRole('button', { name: /Giấy phép hết \/ sắp hết hạn\s*0/ });
    expect(license.getAttribute('data-warning')).toBeNull();
  });

  it('switches to other establishments and the licence due filter', async () => {
    renderTab();
    await screen.findByText('Nhà trọ Bình An');
    fireEvent.click(within(screen.getByRole('group', { name: 'Nhóm cơ sở' })).getByText('Cơ sở, DN địa bàn'));
    fireEvent.click(screen.getByText('Giấy phép hết / sắp hết hạn'));
    await waitFor(() =>
      expect(axios.get).toHaveBeenCalledWith('/api/facilities', { params: expect.objectContaining({ group: 'OTHER', due: 'LICENSE' }) }),
    );
  });

  it('opens the detail with employees, violations, registered papers and attachments', async () => {
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Nhà trọ Bình An' }));
    expect(await screen.findByRole('region', { name: 'Hồ sơ cơ sở Nhà trọ Bình An' })).toBeTruthy();
    expect(screen.getByText('Lê Văn Ngoài')).toBeTruthy();
    expect(screen.getByText('Không trình báo lưu trú')).toBeTruthy();
    expect(screen.getByText('GCN ANTT')).toBeTruthy();
    // The gallery requests its files from an effect after the detail renders; wait for it instead of racing it.
    await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/facilities/h1/attachments'));
  });

  it('renders non-empty placeholder on search input, shows "Tạo từ Hộ dân →" CTA, and opens row detail inside DetailDrawer', async () => {
    stubViewport(false);
    const onOpenHouseholds = vi.fn();
    renderTab({ onOpenHouseholds });
    await screen.findByText('Nhà trọ Bình An');

    const searchInput = screen.getByRole('searchbox') as HTMLInputElement;
    expect(searchInput.placeholder.trim().length).toBeGreaterThan(0);

    const cta = screen.getByRole('button', { name: 'Tạo từ Hộ dân →' });
    expect(cta.closest('.ui-page-header')).toBeTruthy();
    fireEvent.click(cta);
    expect(onOpenHouseholds).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Nhà trọ Bình An' }));
    const drawer = await screen.findByRole('dialog', { name: 'Nhà trọ Bình An' });
    expect(drawer.classList.contains('ui-drawer')).toBe(true);
    fireEvent.click(within(drawer).getByRole('button', { name: 'Đóng chi tiết' }));
    expect(screen.queryByRole('dialog', { name: 'Nhà trọ Bình An' })).toBeNull();
  });

  it('shows the facility detail beside the list on desktop (≥ 1024px)', async () => {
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

  it('opens phone filter sheet inside ResponsiveDialog without duplicate controls', async () => {
    renderTab();
    await screen.findByText('Nhà trọ Bình An');
    expect(screen.getAllByLabelText('Loại hình')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Bộ lọc' }));
    const dialog = await screen.findByRole('dialog', { name: 'Bộ lọc' });
    expect(dialog.classList.contains('ui-dialog')).toBe(true);
    expect(screen.getAllByLabelText('Loại hình')).toHaveLength(1);
  });
});

describe('Facility detail', () => {
  beforeEach(() => vi.mocked(axios.get).mockResolvedValue({ data: [] }));
  afterEach(cleanup);

  it('hides write actions without the manage permission', () => {
    render(<FacilityDetail facility={facility} canManage={false} canEditHousehold={false} onChanged={vi.fn()} onEditHousehold={vi.fn()} />);
    expect(screen.queryByText('+ Nhân viên')).toBeNull();
    expect(screen.queryByText('Ghi nghỉ việc')).toBeNull();
    expect(screen.queryByText('Sửa tên, ngành nghề, giấy phép')).toBeNull();
  });

  it('adds an employee from outside the hamlet', async () => {
    const onChanged = vi.fn();
    vi.mocked(axios.post).mockResolvedValue({ data: facility });
    render(<FacilityDetail facility={facility} canManage canEditHousehold onChanged={onChanged} onEditHousehold={vi.fn()} />);
    fireEvent.click(screen.getByText('+ Nhân viên'));
    fireEvent.click(screen.getByRole('button', { name: 'Người ngoài địa bàn' }));
    fireEvent.change(screen.getByLabelText('Họ và tên *'), { target: { value: 'Phạm Thị Mới' } });
    fireEvent.change(screen.getByLabelText('Số ĐDCN / CCCD (giữ số 0 đầu)'), { target: { value: '079300000555' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(vi.mocked(axios.post).mock.calls[0][0]).toBe('/api/facilities/h1/employees');
    expect(vi.mocked(axios.post).mock.calls[0][1]).toMatchObject({ fullName: 'Phạm Thị Mới', identity: '079300000555' });
  });

  it('sends the household editor request for name, trade and licence changes', () => {
    const onEditHousehold = vi.fn();
    render(<FacilityDetail facility={facility} canManage canEditHousehold onChanged={vi.fn()} onEditHousehold={onEditHousehold} />);
    fireEvent.click(screen.getByText('Sửa tên, ngành nghề, giấy phép'));
    expect(onEditHousehold).toHaveBeenCalledWith('h1');
  });

  it('opens EmployeeDialog inside ResponsiveDialog', () => {
    render(<FacilityDetail facility={facility} canManage canEditHousehold onChanged={vi.fn()} onEditHousehold={vi.fn()} />);
    fireEvent.click(screen.getByText('+ Nhân viên'));
    const dialog = screen.getByRole('dialog', { name: 'Thêm nhân viên cơ sở' });
    expect(dialog.classList.contains('ui-dialog')).toBe(true);
  });
});
