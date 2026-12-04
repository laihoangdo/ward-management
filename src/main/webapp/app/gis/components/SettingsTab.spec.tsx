import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_OFFICER } from '../types';
import { SettingsTab } from './SettingsTab';

afterEach(cleanup);

it('labels every account field and shows only real connection facts', () => {
  render(
    <SettingsTab
      officer={{ ...DEFAULT_OFFICER, username: 'can-bo', badgeNumber: '', unit: 'Công an Xã Bà Điểm' }}
      onUpdateOfficer={vi.fn()}
      backendStatus="online"
    />,
  );
  for (const label of [
    'Tài khoản đăng nhập (Hệ thống điều hành):',
    'Cấp bậc / Chức vụ:',
    'Số hiệu CAND:',
    'Họ và tên cán bộ CSKV:',
    'Đơn vị công tác:',
  ]) {
    expect(screen.getByLabelText(label)).toBeDefined();
  }
  expect(screen.getByText('Đang kết nối')).toBeDefined();
  expect(screen.queryByText(/Đã xác thực CAND|Express REST|Spring Boot 3|Bản v2/)).toBeNull();
});

it('hides the permission summary box when the profile has none', () => {
  const { rerender } = render(<SettingsTab officer={{ ...DEFAULT_OFFICER, permissions: '' }} onUpdateOfficer={vi.fn()} />);
  expect(screen.queryByText('Phân quyền địa bàn được cấp:')).toBeNull();
  rerender(<SettingsTab officer={{ ...DEFAULT_OFFICER, permissions: 'Ấp Trung Chánh 2 · cập nhật kiểm tra' }} onUpdateOfficer={vi.fn()} />);
  expect(screen.getByText('Ấp Trung Chánh 2 · cập nhật kiểm tra')).toBeDefined();
});

it('uses the shared page heading', () => {
  render(<SettingsTab officer={DEFAULT_OFFICER} onUpdateOfficer={vi.fn()} />);
  expect(screen.getByRole('heading', { level: 2, name: 'Cài đặt' }).closest('.ui-page-header')).toBeTruthy();
});

it('displays assigned territory instead of officer rank and hides empty unit input and unwired controls', async () => {
  const onUpdateOfficer = vi.fn().mockResolvedValue(undefined);
  const onSetTheme = vi.fn();

  render(
    <SettingsTab
      officer={{
        ...DEFAULT_OFFICER,
        username: 'cav_tc2',
        officerName: 'Nguyễn Văn An',
        badgeNumber: '284-789',
        unit: '',
        rank: 'Trung tá',
        permissions: 'Trung tá',
      }}
      assignedTerritory="Ấp Trung Chánh 2, Xã Bà Điểm"
      onUpdateOfficer={onUpdateOfficer}
      backendStatus="online"
      theme="light"
      onSetTheme={onSetTheme}
    />,
  );

  expect(screen.getByText('Phân quyền địa bàn được cấp:')).toBeDefined();
  expect(screen.getByText('Ấp Trung Chánh 2, Xã Bà Điểm')).toBeDefined();
  expect(screen.queryByLabelText('Đơn vị công tác:')).toBeNull();
  expect(screen.queryByText('Cảnh báo âm thanh hồ sơ quá hạn')).toBeNull();
  expect(screen.queryByText('Tần suất đồng bộ dữ liệu thực địa:')).toBeNull();
  expect(document.getElementById('settings-preference-note')).toBeNull();

  expect(screen.getByText('Kết nối máy chủ')).toBeDefined();
  expect(screen.getByText('Đang kết nối')).toBeDefined();

  fireEvent.click(document.getElementById('theme-select-dark') as HTMLElement);
  expect(onSetTheme).toHaveBeenCalledWith('dark');

  fireEvent.change(screen.getByLabelText('Họ và tên cán bộ CSKV:'), { target: { value: 'Nguyễn Văn Bình' } });
  fireEvent.change(screen.getByLabelText('Cấp bậc / Chức vụ:'), { target: { value: 'Thiếu tá' } });
  fireEvent.click(screen.getByRole('button', { name: /Cập nhật thông tin cán bộ/ }));

  await waitFor(() =>
    expect(onUpdateOfficer).toHaveBeenCalledWith({
      officerName: 'Nguyễn Văn Bình',
      rank: 'Thiếu tá',
    }),
  );
});

it('renders unit field when officer.unit is non-empty and omits territory block when neither assignedTerritory nor non-rank permissions exist', () => {
  const { rerender } = render(
    <SettingsTab
      officer={{
        ...DEFAULT_OFFICER,
        username: 'canbo_1',
        unit: 'Công an Xã Bà Điểm',
        rank: 'Trung tá',
        permissions: 'trung tá',
      }}
      onUpdateOfficer={vi.fn()}
    />,
  );

  const unitInput = screen.getByLabelText('Đơn vị công tác:') as HTMLInputElement;
  expect(unitInput.value).toBe('Công an Xã Bà Điểm');
  expect(screen.queryByText('Phân quyền địa bàn được cấp:')).toBeNull();

  rerender(
    <SettingsTab
      officer={{
        ...DEFAULT_OFFICER,
        username: 'canbo_1',
        unit: '   ',
        rank: 'Trung tá',
        permissions: 'Cán bộ tổng hợp',
      }}
      assignedTerritory=""
      onUpdateOfficer={vi.fn()}
    />,
  );

  expect(screen.queryByLabelText('Đơn vị công tác:')).toBeNull();
  expect(screen.queryByText('Phân quyền địa bàn được cấp:')).toBeNull();
});
