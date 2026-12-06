import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axios from 'axios';
import { stubViewport } from '../shared/ui/stubViewport';
import SubjectsTab from './SubjectsTab';
import SubjectDetail from './SubjectDetail';
import SubjectForm from './SubjectForm';
import ResidentSubjects from './ResidentSubjects';
import type { AppUser } from '../gis/types';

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
  byCategory: { AN: 0, HS: 2, MT: 1, TNXH: 0, NV: 0 },
  active: 3,
  managementDue: 1,
  summonDue: 2,
  managementWarningDays: 30,
  summonWarningDays: 7,
  canManage: true,
  canViewPolitical: false,
};
const subject = {
  id: 's1',
  resident_id: 'r1',
  full_name: 'Nguyễn Văn Mẫu',
  birth_year: 1985,
  gender: 'MALE',
  identity_masked: '079••••••001',
  category: 'HS',
  subgroup: 'Tù tha về',
  managed_from: '2026-01-10',
  managed_until: '2026-12-01',
  summon_interval_months: 1,
  next_summon_due: '2026-11-10',
  status: 'ACTIVE',
  version: 0,
  management_due: true,
  management_expired: false,
  summon_due: false,
  summon_overdue: true,
  records: [],
  summons: [],
};
const user = (permissions: Partial<AppUser['subAdminPermissions']>) =>
  ({ id: 'u1', role: 'sub-admin', subAdminPermissions: permissions }) as unknown as AppUser;

describe('Subjects tab', () => {
  beforeEach(() => {
    vi.mocked(axios.get).mockReset();
    vi.mocked(axios.post).mockReset();
    vi.mocked(axios.get).mockImplementation(url => {
      const u = String(url);
      if (u.endsWith('/summary')) return Promise.resolve({ data: summary });
      if (u.endsWith('/photos')) return Promise.resolve({ data: [] });
      if (u === '/api/subjects/s1') return Promise.resolve({ data: subject });
      return Promise.resolve({ data: { items: [subject], total: 1, page: 0, pageSize: 30 } });
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lists subjects with due warnings and hides the political category without its permission', async () => {
    render(<SubjectsTab currentUser={user({ canViewSubjects: true, canManageSubjects: true })} />);
    expect(await screen.findByText('Nguyễn Văn Mẫu')).toBeTruthy();
    const row = screen.getByText('Nguyễn Văn Mẫu').closest('tr') as HTMLElement;
    expect(within(row).getByText('Sắp hết hạn quản lý')).toBeTruthy();
    expect(within(row).getByText('Quá hạn gọi hỏi')).toBeTruthy();
    expect(within(row).getByText('079••••••001')).toBeTruthy();
    const filters = screen.getByRole('group', { name: 'Lọc theo hệ đối tượng' });
    expect(within(filters).queryByText('Chính trị')).toBeNull();
    expect(within(filters).getByText('Hình sự')).toBeTruthy();
    expect(screen.getByText(/Hệ chính trị được ẩn/)).toBeTruthy();
  });

  it('keeps hidden secondary values under the name for tablets', async () => {
    render(<SubjectsTab currentUser={user({ canViewSubjects: true })} />);
    const row = (await screen.findByText('Nguyễn Văn Mẫu')).closest('tr') as HTMLElement;
    expect(within(row).getByText('ĐDCN 079••••••001')).toBeTruthy();
    expect(within(row).getByText('Sinh 1985')).toBeTruthy();
  });

  it('puts the page title, count and add action on one heading row with quick figures below', async () => {
    render(<SubjectsTab currentUser={user({ canViewSubjects: true, canManageSubjects: true })} />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Đối tượng' })).toBeTruthy();
    const figures = screen.getByRole('group', { name: 'Số liệu nhanh đối tượng' });
    expect(within(figures).getByRole('button', { name: /Đang quản lý\s*3/ })).toBeTruthy();
    expect(
      within(figures)
        .getByRole('button', { name: /Hết \/ sắp hết hạn quản lý\s*1/ })
        .getAttribute('data-warning'),
    ).toBe('true');
  });

  it('applies the management-due filter from its tile and returns to the first page when the tile changes', async () => {
    vi.mocked(axios.get).mockImplementation(url => {
      const u = String(url);
      if (u.endsWith('/summary')) return Promise.resolve({ data: summary });
      return Promise.resolve({ data: { items: [subject], total: 95, page: 0, pageSize: 30 } });
    });
    render(<SubjectsTab currentUser={user({ canViewSubjects: true })} />);
    await screen.findByText('Nguyễn Văn Mẫu');
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/subjects', { params: expect.objectContaining({ page: 1 }) }));
    const figures = screen.getByRole('group', { name: 'Số liệu nhanh đối tượng' });
    fireEvent.click(within(figures).getByRole('button', { name: /Hết \/ sắp hết hạn quản lý/ }));
    await waitFor(() =>
      expect(axios.get).toHaveBeenLastCalledWith('/api/subjects', { params: expect.objectContaining({ due: 'MANAGEMENT', page: 0 }) }),
    );
    fireEvent.click(within(figures).getByRole('button', { name: /Đang quản lý/ }));
    await waitFor(() =>
      expect(vi.mocked(axios.get).mock.lastCall?.[1]).toEqual({ params: expect.not.objectContaining({ due: expect.anything() }) }),
    );
  });

  it('folds status and export controls behind a "Bộ lọc" toggle for phones', async () => {
    render(<SubjectsTab currentUser={user({ canViewSubjects: true, canExportReports: true })} />);
    const toggle = await screen.findByRole('button', { name: 'Bộ lọc' });
    expect((toggle.closest('.roster-filter-bar') as HTMLElement).dataset.open).toBe('false');
    expect(screen.getAllByLabelText('Trạng thái')).toHaveLength(1);
    fireEvent.click(toggle);
    expect((toggle.closest('.roster-filter-bar') as HTMLElement).dataset.open).toBe('true');
    const dialog = await screen.findByRole('dialog', { name: 'Bộ lọc' });
    expect(dialog.classList.contains('ui-dialog')).toBe(true);
    expect(screen.getAllByLabelText('Trạng thái')).toHaveLength(1);
  });

  it('names the single hamlet of an officer beside the title when there is no picker', async () => {
    vi.mocked(axios.get).mockImplementation(url => {
      const u = String(url);
      if (u.endsWith('/api/roster/hamlets'))
        return Promise.resolve({ data: [{ id: 28, name: 'Trung Chánh 2', full_name: 'Ấp Trung Chánh 2', is_default: true }] });
      if (u.endsWith('/api/roster/scope')) return Promise.resolve({ data: { all: false } });
      if (u.endsWith('/summary')) return Promise.resolve({ data: summary });
      return Promise.resolve({ data: { items: [subject], total: 1, page: 0, pageSize: 30 } });
    });
    render(<SubjectsTab currentUser={user({ canViewSubjects: true })} />);
    const heading = await screen.findByRole('heading', { level: 2, name: 'Đối tượng' });
    await waitFor(() => expect(heading.closest('.ui-page-header')?.textContent).toContain('Ấp Trung Chánh 2'));
  });

  it('filters by category and by due interviews through the API', async () => {
    render(<SubjectsTab currentUser={user({ canViewSubjects: true })} />);
    await screen.findByText('Nguyễn Văn Mẫu');
    fireEvent.click(within(screen.getByRole('group', { name: 'Lọc theo hệ đối tượng' })).getByText('Ma túy'));
    await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/subjects', { params: expect.objectContaining({ category: 'MT' }) }));
    fireEvent.click(screen.getByText('Đến hạn gọi hỏi, răn đe'));
    await waitFor(() =>
      expect(axios.get).toHaveBeenCalledWith('/api/subjects', { params: expect.objectContaining({ category: 'MT', due: 'SUMMON' }) }),
    );
  });

  it('prints full identity numbers only when allowed and asked for', async () => {
    const { unmount } = render(<SubjectsTab currentUser={user({ canViewSubjects: true, canExportReports: true })} />);
    await screen.findByRole('button', { name: 'Nguyễn Văn Mẫu' });
    expect(screen.queryByLabelText('In số ĐDCN đầy đủ')).toBeNull();
    unmount();

    const listMock = vi.mocked(axios.get).getMockImplementation()!;
    const sheet = { kind: 'subjects', commune: '', title: 'Danh sách', scope: '', summary: '', totalLine: '', columns: [], rows: [] };
    vi.mocked(axios.get).mockImplementation((url, config) =>
      String(url).endsWith('/export/print') ? Promise.resolve({ data: sheet }) : listMock(url, config),
    );
    render(<SubjectsTab currentUser={user({ canViewSubjects: true, canExportReports: true, canRevealIdentity: true })} />);
    await screen.findByRole('button', { name: 'Nguyễn Văn Mẫu' });
    fireEvent.click(screen.getByLabelText('In số ĐDCN đầy đủ'));
    fireEvent.click(screen.getByRole('button', { name: /In danh sách/ }));
    await waitFor(() =>
      expect(axios.get).toHaveBeenCalledWith('/api/subjects/export/print', {
        params: expect.objectContaining({ fullIdentity: 'true' }),
      }),
    );
  });

  it('opens the detail with resident facts and photos', async () => {
    stubViewport(false);
    render(<SubjectsTab currentUser={user({ canViewSubjects: true, canManageSubjects: true })} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nguyễn Văn Mẫu' }));
    const drawer = await screen.findByRole('dialog', { name: 'Nguyễn Văn Mẫu' });
    expect(drawer.classList.contains('ui-drawer')).toBe(true);
    expect(await screen.findByRole('region', { name: 'Hồ sơ đối tượng Nguyễn Văn Mẫu' })).toBeTruthy();
    expect(screen.getByText('Gọi hỏi, răn đe (0)')).toBeTruthy();
    await waitFor(() => expect(axios.get).toHaveBeenCalledWith('/api/roster/residents/r1/photos'));
    fireEvent.click(within(drawer).getByRole('button', { name: 'Đóng chi tiết' }));
    expect(screen.queryByRole('dialog', { name: 'Nguyễn Văn Mẫu' })).toBeNull();
  });

  it('shows the detail beside the list on desktop (≥ 1024px) instead of a drawer', async () => {
    stubViewport(true);
    const { container } = render(<SubjectsTab currentUser={user({ canViewSubjects: true, canManageSubjects: true })} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nguyễn Văn Mẫu' }));
    const pane = await screen.findByRole('complementary', { name: 'Nguyễn Văn Mẫu' });
    expect(pane.classList.contains('roster-detail-pane')).toBe(true);
    expect(screen.queryByRole('dialog', { name: 'Nguyễn Văn Mẫu' })).toBeNull();
    expect(container.querySelector('.roster-workspace')?.classList.contains('has-selection')).toBe(true);
    expect(within(pane).getByRole('region', { name: 'Hồ sơ đối tượng Nguyễn Văn Mẫu' })).toBeTruthy();
    fireEvent.click(within(pane).getByRole('button', { name: 'Đóng chi tiết' }));
    expect(screen.queryByRole('complementary', { name: 'Nguyễn Văn Mẫu' })).toBeNull();
    expect(container.querySelector('.roster-workspace')?.classList.contains('has-selection')).toBe(false);
  });

  it('opens SubjectForm inside ResponsiveDialog and marks secondary columns as low priority', async () => {
    render(<SubjectsTab currentUser={user({ canViewSubjects: true, canManageSubjects: true })} />);
    const row = (await screen.findByText('Nguyễn Văn Mẫu')).closest('tr') as HTMLElement;
    const lowPriority = Array.from(row.closest('table')?.querySelectorAll('th[data-priority="low"]') ?? []).map(th => th.textContent);
    expect(lowPriority).toEqual(expect.arrayContaining(['Ngày sinh', 'Số ĐDCN', 'Đưa vào QL', 'Hạn QL', 'Gọi hỏi tiếp']));

    fireEvent.click(screen.getByRole('button', { name: '+ Đưa vào diện quản lý' }));
    const dialog = screen.getByRole('dialog', { name: 'Đưa nhân khẩu vào diện quản lý đối tượng' });
    expect(dialog.classList.contains('ui-dialog')).toBe(true);
    expect(dialog.querySelector('.ui-dialog-foot')?.textContent).toContain('Đưa vào diện quản lý');
  });
  it('shows an error with Thử lại and keeps the list when a page fails to load', async () => {
    let failNext = false;
    vi.mocked(axios.get).mockImplementation(url => {
      const u = String(url);
      if (u.endsWith('/summary')) return Promise.resolve({ data: summary });
      if (failNext) {
        failNext = false;
        return Promise.reject(new Error('offline'));
      }
      return Promise.resolve({ data: { items: [subject], total: 95, page: 0, pageSize: 30 } });
    });
    render(<SubjectsTab currentUser={user({ canViewSubjects: true })} />);
    await screen.findByText('Nguyễn Văn Mẫu');
    failNext = true;
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Không thể hoàn tất thao tác');
    expect(screen.getByText('Nguyễn Văn Mẫu')).toBeTruthy();
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});

describe('Subject form', () => {
  afterEach(cleanup);

  it('asks for a resident before saving and focuses the error summary', async () => {
    vi.mocked(axios.post).mockReset();
    render(<SubjectForm political={false} onSaved={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Đưa vào diện quản lý' }));
    const errorSummary = await screen.findByRole('alert');
    expect(errorSummary.textContent).toContain('Chọn nhân khẩu cần đưa vào diện quản lý');
    await waitFor(() => expect(document.activeElement).toBe(errorSummary));
    expect(axios.post).not.toHaveBeenCalled();
  });
});

describe('Subject detail', () => {
  afterEach(cleanup);
  beforeEach(() => vi.mocked(axios.get).mockResolvedValue({ data: [] }));

  it('shows the full identity number only through the audited roster endpoint and hides it again', async () => {
    vi.mocked(axios.post).mockResolvedValue({ data: { number: '079085000001' } });
    render(
      <SubjectDetail
        subject={{ ...subject, identity_id: 'i1' }}
        canManage={false}
        canRevealIdentity
        political={false}
        onChanged={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xem số đầy đủ (ghi nhật ký)' }));
    expect(await screen.findByText('079085000001')).toBeTruthy();
    expect(vi.mocked(axios.post).mock.calls[0][0]).toBe('/api/roster/residents/r1/identities/i1/reveal');
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn số' }));
    expect(screen.queryByText('079085000001')).toBeNull();
    expect(screen.getByText('079••••••001')).toBeTruthy();
  });

  it('offers no reveal without the permission', () => {
    render(<SubjectDetail subject={{ ...subject, identity_id: 'i1' }} canManage={false} political={false} onChanged={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Xem số đầy đủ/ })).toBeNull();
  });

  it('offers only violations for the security category', () => {
    render(<SubjectDetail subject={{ ...subject, category: 'AN' }} canManage political={false} onChanged={vi.fn()} />);
    fireEvent.click(screen.getByText('+ Vi phạm'));
    const kind = screen.getByLabelText('Loại') as HTMLSelectElement;
    expect(Array.from(kind.options).map(o => o.value)).toEqual(['VI_PHAM']);
  });

  it('records an interview and passes the updated subject back', async () => {
    const onChanged = vi.fn();
    vi.mocked(axios.post).mockResolvedValue({ data: { ...subject, summon_overdue: false } });
    render(<SubjectDetail subject={subject} canManage political={false} onChanged={onChanged} />);
    fireEvent.click(screen.getByText('+ Ghi gọi hỏi, răn đe'));
    fireEvent.change(screen.getByLabelText('Nội dung gọi hỏi, răn đe *'), { target: { value: 'Răn đe không tái phạm' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(vi.mocked(axios.post).mock.calls[0][0]).toBe('/api/subjects/s1/summons');
    expect(vi.mocked(axios.post).mock.calls[0][1]).toMatchObject({ content: 'Răn đe không tái phạm' });
  });

  it('separates the actions from the facts with a rule', () => {
    render(<SubjectDetail subject={subject} canManage political={false} onChanged={vi.fn()} inDrawer />);
    const actions = screen.getByRole('button', { name: '+ Ghi gọi hỏi, răn đe' }).closest('div.flex.flex-col') as HTMLElement;
    expect(actions.className).toContain('border-b');
  });

  it('hides write actions without the manage permission', () => {
    render(<SubjectDetail subject={subject} canManage={false} political={false} onChanged={vi.fn()} />);
    expect(screen.queryByText('Kết thúc quản lý')).toBeNull();
  });
});

describe('Resident subjects section', () => {
  afterEach(cleanup);

  it('is not rendered and does not call the API without subject permissions', () => {
    vi.mocked(axios.get).mockReset();
    const { container } = render(<ResidentSubjects person={{ id: 'r1', full_name: 'A' }} currentUser={user({})} />);
    expect(container.innerHTML).toBe('');
    expect(axios.get).not.toHaveBeenCalled();
  });
});
