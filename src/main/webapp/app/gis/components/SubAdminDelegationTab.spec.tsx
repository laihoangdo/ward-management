import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { AppUser } from '../types';
import { fetchDelegationRoads, fetchPermissionGroups, fetchRbacAreas, saveDelegation } from '../services/authService';
import { SubAdminDelegationTab } from './SubAdminDelegationTab';

vi.mock('./AdministrativeDirectory', () => ({ AdministrativeDirectory: () => null }));

vi.mock('../services/authService', () => ({
  fetchDelegationRoads: vi.fn(),
  fetchRbacAreas: vi.fn(),
  saveDelegation: vi.fn(),
  fetchPermissionGroups: vi.fn().mockResolvedValue([]),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('offers DB roads only in assigned areas and preserves an existing legacy assignment', async () => {
  const officer = {
    id: 'officer',
    role: 'officer',
    fullName: 'Synthetic officer',
    assignedHamlets: ['DB hamlet'],
    hamletIds: [7],
    assignedStreets: ['Legacy road'],
  } as AppUser;
  vi.mocked(fetchRbacAreas).mockResolvedValue([{ id: 7, hamletId: 7, communeId: 1, name: 'DB area', hamletName: 'DB hamlet' }]);
  vi.mocked(fetchDelegationRoads).mockResolvedValue([
    { hamletId: 7, name: 'DB road' },
    { hamletId: 8, name: 'Other area road' },
  ]);
  render(
    <SubAdminDelegationTab currentUser={{ ...officer, id: 'actor', role: 'superadmin' }} usersList={[officer]} onShowToast={vi.fn()} />,
  );
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'DB road' })).toBeTruthy());
  expect(screen.queryByRole('checkbox', { name: 'Other area road' })).toBeNull();
  expect((screen.getByRole('checkbox', { name: 'Legacy road' }) as HTMLInputElement).checked).toBe(true);
  expect(screen.getByRole('checkbox', { name: /DB hamlet/ })).toBeTruthy();
  vi.mocked(saveDelegation).mockResolvedValue(officer);
  fireEvent.click(screen.getByRole('button', { name: /Lưu cấu hình phân quyền/ }));
  await waitFor(() => expect(saveDelegation).toHaveBeenCalledWith(expect.objectContaining({ hamletIds: [7] })));
});

it('fills the group defaults without saving, and locks permissions outside the group ceiling with a reason', async () => {
  const officer = {
    id: 'officer',
    role: 'officer',
    fullName: 'Cán bộ kiểm thử',
    assignedHamlets: [],
    assignedStreets: [],
    permissionGroupId: 'g1',
    permissionGroupName: 'CAV tuần tra',
    permissionCeiling: ['canScanOcr', 'canUpdateInspection'],
  } as AppUser;
  vi.mocked(fetchRbacAreas).mockResolvedValue([]);
  vi.mocked(fetchDelegationRoads).mockResolvedValue([]);
  vi.mocked(fetchPermissionGroups).mockResolvedValue([
    {
      id: 'g1',
      name: 'CAV tuần tra',
      description: '',
      role: 'officer',
      ceiling: ['canScanOcr', 'canUpdateInspection'],
      defaults: ['canScanOcr'],
    },
  ]);
  render(
    <SubAdminDelegationTab currentUser={{ ...officer, id: 'actor', role: 'superadmin' }} usersList={[officer]} onShowToast={vi.fn()} />,
  );
  const scan = await screen.findByRole('checkbox', { name: /Quét Camera/ });
  const reveal = screen.getByRole('checkbox', { name: /Xem số CCCD đầy đủ/ });
  expect(reveal.getAttribute('aria-disabled')).toBe('true');
  expect(reveal.textContent).toContain('Ngoài phạm vi nhóm do Super Admin đặt');
  fireEvent.click(reveal);
  expect(reveal.getAttribute('aria-checked')).toBe('false');
  expect(screen.getByText('CAV tuần tra')).toBeTruthy();

  expect(scan.getAttribute('aria-checked')).toBe('false');
  fireEvent.click(await screen.findByRole('button', { name: 'Áp dụng mặc định của nhóm' }));
  expect(scan.getAttribute('aria-checked')).toBe('true');
  expect(saveDelegation).not.toHaveBeenCalled();
});

it('tells a hamlet manager they cannot grant a permission they do not hold', async () => {
  const officer = { id: 'officer', role: 'officer', fullName: 'Cán bộ', assignedHamlets: [], assignedStreets: [] } as AppUser;
  vi.mocked(fetchRbacAreas).mockResolvedValue([]);
  vi.mocked(fetchDelegationRoads).mockResolvedValue([]);
  render(
    <SubAdminDelegationTab
      currentUser={{
        ...officer,
        id: 'manager',
        role: 'sub-admin',
        subAdminPermissions: { canScanOcr: true } as AppUser['subAdminPermissions'],
      }}
      usersList={[officer]}
      onShowToast={vi.fn()}
    />,
  );
  const reports = await screen.findByRole('checkbox', { name: /Xuất Báo cáo/ });
  expect(reports.textContent).toContain('Bạn chưa có quyền này nên không thể cấp');
  expect(screen.getByRole('checkbox', { name: /Quét Camera/ }).getAttribute('aria-disabled')).toBeNull();
  expect(screen.getByRole('checkbox', { name: /bản đồ không gian 3D/ }).getAttribute('aria-disabled')).toBeNull();
});

it('exposes permission state and lets the keyboard toggle the same permission without saving', async () => {
  const officer = {
    id: 'officer',
    role: 'officer',
    fullName: 'Cán bộ kiểm thử',
    assignedHamlets: [],
    assignedStreets: [],
  } as AppUser;
  vi.mocked(fetchRbacAreas).mockResolvedValue([]);
  vi.mocked(fetchDelegationRoads).mockResolvedValue([]);
  render(
    <SubAdminDelegationTab currentUser={{ ...officer, id: 'actor', role: 'superadmin' }} usersList={[officer]} onShowToast={vi.fn()} />,
  );
  const permission = await screen.findByRole('checkbox', { name: /Quét Camera/ });
  expect(permission.getAttribute('aria-checked')).toBe('false');
  fireEvent.keyDown(permission, { key: ' ' });
  expect(permission.getAttribute('aria-checked')).toBe('true');
  fireEvent.keyDown(permission, { key: 'Enter' });
  expect(permission.getAttribute('aria-checked')).toBe('false');
  expect(saveDelegation).not.toHaveBeenCalled();
});

it('saves the hamlets and roads chosen through the checklists', async () => {
  const officer = {
    id: 'officer',
    role: 'officer',
    fullName: 'Synthetic officer',
    assignedHamlets: [],
    hamletIds: [],
    assignedStreets: [],
  } as AppUser;
  vi.mocked(fetchRbacAreas).mockResolvedValue([
    { id: 7, hamletId: 7, communeId: 1, name: 'Area A', hamletName: 'Hamlet A' },
    { id: 8, hamletId: 8, communeId: 1, name: 'Area B', hamletName: 'Hamlet B' },
  ]);
  vi.mocked(fetchDelegationRoads).mockResolvedValue([{ hamletId: 8, name: 'Road B' }]);
  render(
    <SubAdminDelegationTab currentUser={{ ...officer, id: 'actor', role: 'superadmin' }} usersList={[officer]} onShowToast={vi.fn()} />,
  );
  fireEvent.click(await screen.findByRole('checkbox', { name: /Hamlet B/ }));
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Road B' }));
  expect(screen.getByText('Đã chọn 1/2')).toBeTruthy();
  vi.mocked(saveDelegation).mockResolvedValue(officer);
  fireEvent.click(screen.getByRole('button', { name: /Lưu cấu hình phân quyền/ }));
  await waitFor(() =>
    expect(saveDelegation).toHaveBeenCalledWith(expect.objectContaining({ hamletIds: [8], assignedStreets: ['Road B'] })),
  );
});

it('uses the shared page heading with the save action beside it', async () => {
  vi.mocked(fetchRbacAreas).mockResolvedValue([]);
  vi.mocked(fetchDelegationRoads).mockResolvedValue([]);
  render(
    <SubAdminDelegationTab
      currentUser={{ id: 'actor', role: 'superadmin', fullName: 'Quản trị' } as AppUser}
      usersList={[]}
      onShowToast={vi.fn()}
    />,
  );
  const header = screen.getByRole('heading', { level: 2, name: 'Phân quyền nghiệp vụ' }).closest('.ui-page-header') as HTMLElement;
  expect(header).toBeTruthy();
  expect(header.textContent).toContain('Lưu cấu hình phân quyền');
  await waitFor(() => expect(fetchRbacAreas).toHaveBeenCalled());
});

it('scopes selectable hamlets to currentUser.assignedHamlets for sub-admin role', async () => {
  const fiveAreas = [
    { id: 10, hamletId: 10, communeId: 1, name: 'Khu vực Trung Chánh 2', hamletName: 'Ấp Trung Chánh 2' },
    { id: 11, hamletId: 11, communeId: 1, name: 'Khu vực Bắc Lân', hamletName: 'Ấp Bắc Lân' },
    { id: 12, hamletId: 12, communeId: 1, name: 'Khu vực Nam Lân', hamletName: 'Ấp Nam Lân' },
    { id: 13, hamletId: 13, communeId: 1, name: 'Khu vực Đông Lân', hamletName: 'Ấp Đông Lân' },
    { id: 14, hamletId: 14, communeId: 1, name: 'Khu vực Hậu Lân', hamletName: 'Ấp Hậu Lân' },
  ];
  const officer = {
    id: 'officer-1',
    role: 'officer',
    fullName: 'Công an viên 1',
    assignedHamlets: ['Ấp Trung Chánh 2'],
    hamletIds: [10],
    assignedStreets: [],
  } as AppUser;
  vi.mocked(fetchRbacAreas).mockResolvedValue(fiveAreas);
  vi.mocked(fetchDelegationRoads).mockResolvedValue([]);

  render(
    <SubAdminDelegationTab
      currentUser={
        {
          id: 'subadmin-1',
          role: 'sub-admin',
          fullName: 'Cán bộ quản lý ấp',
          assignedHamlets: ['Trung Chánh 2'],
          assignedStreets: [],
        } as AppUser
      }
      usersList={[officer]}
      onShowToast={vi.fn()}
    />,
  );

  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Ấp Trung Chánh 2' })).toBeTruthy());
  expect(screen.getByText('Đã chọn 1/1')).toBeTruthy();
  expect(screen.queryByRole('checkbox', { name: 'Ấp Bắc Lân' })).toBeNull();
  expect(screen.queryByRole('checkbox', { name: 'Ấp Nam Lân' })).toBeNull();
  expect(screen.queryByRole('checkbox', { name: 'Ấp Đông Lân' })).toBeNull();
  expect(screen.queryByRole('checkbox', { name: 'Ấp Hậu Lân' })).toBeNull();
});

it('allows admin role to view all commune hamlets and clears road loading message after fetch completes', async () => {
  const fiveAreas = [
    { id: 10, hamletId: 10, communeId: 1, name: 'Khu vực Trung Chánh 2', hamletName: 'Ấp Trung Chánh 2' },
    { id: 11, hamletId: 11, communeId: 1, name: 'Khu vực Bắc Lân', hamletName: 'Ấp Bắc Lân' },
    { id: 12, hamletId: 12, communeId: 1, name: 'Khu vực Nam Lân', hamletName: 'Ấp Nam Lân' },
    { id: 13, hamletId: 13, communeId: 1, name: 'Khu vực Đông Lân', hamletName: 'Ấp Đông Lân' },
    { id: 14, hamletId: 14, communeId: 1, name: 'Khu vực Hậu Lân', hamletName: 'Ấp Hậu Lân' },
  ];
  const officer = {
    id: 'officer-2',
    role: 'officer',
    fullName: 'Công an viên 2',
    assignedHamlets: ['Ấp Trung Chánh 2'],
    hamletIds: [10],
    assignedStreets: [],
  } as AppUser;
  vi.mocked(fetchRbacAreas).mockResolvedValue(fiveAreas);
  vi.mocked(fetchDelegationRoads).mockResolvedValue([]);

  render(
    <SubAdminDelegationTab
      currentUser={
        {
          id: 'admin-1',
          role: 'admin',
          fullName: 'Trưởng CAX',
          assignedHamlets: ['Ấp Trung Chánh 2'],
          assignedStreets: [],
        } as AppUser
      }
      usersList={[officer]}
      onShowToast={vi.fn()}
    />,
  );

  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Ấp Hậu Lân' })).toBeTruthy());
  expect(screen.getByText('Đã chọn 1/5')).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: 'Ấp Bắc Lân' })).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: 'Ấp Nam Lân' })).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: 'Ấp Đông Lân' })).toBeTruthy();
  expect(screen.queryByText('Đang tải tuyến đường từ DB...')).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('Chưa có tuyến đường/hẻm');
});

it('disables save when areas fail to load and lets sub-admin clear out-of-scope legacy hamletIds to save', async () => {
  const officerWithLegacy = {
    id: 'officer-legacy',
    role: 'officer',
    fullName: 'Công an viên cũ',
    assignedHamlets: ['Ấp Trung Chánh 2', 'Ấp cũ không còn'],
    hamletIds: [10, 99],
    assignedStreets: [],
  } as AppUser;
  const subAdminUser = {
    id: 'subadmin-1',
    role: 'sub-admin',
    fullName: 'Cán bộ quản lý ấp',
    assignedHamlets: ['Ấp Trung Chánh 2'],
    assignedStreets: [],
  } as AppUser;

  // 1) Load failure disables save buttons instead of showing a misleading out-of-scope error.
  vi.mocked(fetchRbacAreas).mockRejectedValueOnce(new Error('network error'));
  vi.mocked(fetchDelegationRoads).mockResolvedValue([]);

  const { unmount } = render(<SubAdminDelegationTab currentUser={subAdminUser} usersList={[officerWithLegacy]} onShowToast={vi.fn()} />);

  await waitFor(() => expect(screen.getByText(/Không thể tải danh mục địa bàn/)).toBeTruthy());
  const topSaveFailed = screen.getByRole('button', { name: /Lưu cấu hình phân quyền/ }) as HTMLButtonElement;
  const bottomSaveFailed = screen.getByRole('button', { name: /Xác nhận & cập nhật quyền hạn/ }) as HTMLButtonElement;
  expect(topSaveFailed.disabled).toBe(true);
  expect(bottomSaveFailed.disabled).toBe(true);
  expect(saveDelegation).not.toHaveBeenCalled();
  unmount();

  // 2) Loaded areas with an out-of-scope/legacy hamletId surface an explicit recovery action.
  vi.mocked(fetchRbacAreas).mockResolvedValue([
    { id: 10, hamletId: 10, communeId: 1, name: 'Khu vực Trung Chánh 2', hamletName: 'Ấp Trung Chánh 2' },
    { id: 11, hamletId: 11, communeId: 1, name: 'Khu vực Bắc Lân', hamletName: 'Ấp Bắc Lân' },
  ]);
  vi.mocked(saveDelegation).mockResolvedValue({ ...officerWithLegacy, hamletIds: [10] });

  render(<SubAdminDelegationTab currentUser={subAdminUser} usersList={[officerWithLegacy]} onShowToast={vi.fn()} />);

  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Ấp Trung Chánh 2' })).toBeTruthy());
  expect(screen.getByText(/1 mã ấp cũ hoặc ngoài phạm vi/)).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Lưu cấu hình phân quyền/ }));
  expect(saveDelegation).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Bỏ các ấp ngoài phạm vi để lưu' }));
  expect(screen.queryByText(/mã ấp cũ hoặc ngoài phạm vi/)).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: /Lưu cấu hình phân quyền/ }));
  await waitFor(() => expect(saveDelegation).toHaveBeenCalledWith(expect.objectContaining({ hamletIds: [10] })));
});
