import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppUser, HouseholdFacility, SecurityAlert } from '../types';
import { addIpToBlacklist, resolveSecurityAlert } from '../services/authService';
import { WarningDetailModal } from './WarningDetailModal';

vi.mock('../services/authService', () => ({
  addIpToBlacklist: vi.fn(),
  resolveSecurityAlert: vi.fn(),
}));

const alert: SecurityAlert = {
  id: 'synthetic-alert',
  timestamp: '2026-10-11',
  severity: 'high',
  title: 'Synthetic test alert',
  details: 'Synthetic only',
  sourceIp: '192.0.2.1',
  targetResource: 'test-db-resource',
  emailNotified: false,
  adminEmailTarget: 'test@example.invalid',
  resolved: false,
};

const warningHousehold = {
  id: 'hh-warn-1',
  code: 'HK-WARN-1',
  ownerName: 'Chủ cơ sở thử nghiệm',
  ownerPhone: '0909000001',
  houseNumber: '12',
  street: 'Phan Văn Hớn',
  hamlet: 'Ấp Bắc Lân',
  type: 'business',
  businessName: 'Nhà trọ thử nghiệm',
  status: 'warning',
  licenseExpiry: '2026-12-30',
  coordinates: [10.85, 106.6],
} as unknown as HouseholdFacility;

const makeUser = (role: AppUser['role']): AppUser => ({
  id: `synthetic-${role}`,
  username: `test-${role}`,
  fullName: `Synthetic ${role}`,
  role,
  rank: '',
  position: '',
  unit: '',
  badgeNumber: '',
  phone: '',
  assignedWard: '',
  assignedHamlets: [],
  assignedStreets: [],
  status: 'active',
  createdAt: '2026-10-11',
});

const superAdminUser = makeUser('superadmin');
const officerUser = makeUser('officer');

function openModal(currentUser?: AppUser, households: HouseholdFacility[] = [warningHousehold]) {
  return render(
    <WarningDetailModal
      isOpen
      onClose={vi.fn()}
      households={households}
      onSelectHousehold={vi.fn()}
      securityAlerts={[alert]}
      currentUser={currentUser}
    />,
  );
}

describe('WarningDetailModal role gating and security actions (Decision 3A)', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it('keeps the Security & Database tab and full resolve/blacklist actions for superadmin', async () => {
    vi.mocked(resolveSecurityAlert).mockResolvedValue(undefined);
    vi.mocked(addIpToBlacklist).mockResolvedValue({
      id: 'bl-1',
      ipAddress: alert.sourceIp,
      reason: 'test',
      blockedAt: '2026-10-11',
      blockedBy: 'superadmin',
      status: 'blocked',
      hitCount: 0,
    });
    openModal(superAdminUser);

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Cảnh báo an ninh & Database/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Cảnh báo giấy phép cơ sở/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Thêm IP.*Blacklist/ }));
    await waitFor(() =>
      expect(addIpToBlacklist).toHaveBeenCalledWith(alert.sourceIp, expect.any(String), superAdminUser, alert.id, expect.any(String)),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Đã xác minh & Xử lý xong' }));
    await waitFor(() => expect(resolveSecurityAlert).toHaveBeenCalledWith(alert.id, superAdminUser, expect.any(String)));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Đã xác minh & Xử lý xong' })).toBeNull());
  });

  it('keeps an alert unresolved for superadmin when the backend rejects the action', async () => {
    vi.mocked(resolveSecurityAlert).mockRejectedValue(new Error('Forbidden'));
    const onAlertResolved = vi.fn();
    render(
      <WarningDetailModal
        isOpen
        onClose={vi.fn()}
        households={[]}
        onSelectHousehold={vi.fn()}
        securityAlerts={[alert]}
        currentUser={superAdminUser}
        onAlertResolved={onAlertResolved}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Đã xác minh & Xử lý xong' }));
    await waitFor(() => expect(screen.getByText(/Forbidden/)).toBeTruthy());
    expect(onAlertResolved).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Đã xác minh & Xử lý xong' })).toBeTruthy();
  });

  it.each<[string, AppUser | undefined]>([
    ['officer', makeUser('officer')],
    ['sub-admin', makeUser('sub-admin')],
    ['admin', makeUser('admin')],
    ['undefined', undefined],
  ])('hides Security & Database tab, IP/DB fields and actions for %s and opens directly on household warnings', (_label, currentUser) => {
    openModal(currentUser);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Cảnh báo an ninh & Database/ })).toBeNull();
    expect(screen.queryByText(alert.sourceIp)).toBeNull();
    expect(screen.queryByText(alert.targetResource)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Đã xác minh & Xử lý xong' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Thêm IP.*Blacklist/ })).toBeNull();

    expect(screen.getByText('Nhà trọ thử nghiệm')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gửi nhắc hẹn' })).toBeTruthy();
  });

  it('keeps the same hook order when a mounted modal opens and closes', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const props = { onClose: vi.fn(), households: [], onSelectHousehold: vi.fn(), securityAlerts: [alert], currentUser: officerUser };
      const view = render(<WarningDetailModal {...props} isOpen={false} />);
      for (let cycle = 0; cycle < 2; cycle++) {
        view.rerender(<WarningDetailModal {...props} isOpen />);
        expect(screen.getByRole('button', { name: 'Đóng cảnh báo' })).toBeTruthy();
        view.rerender(<WarningDetailModal {...props} isOpen={false} />);
        expect(screen.queryByRole('button', { name: 'Đóng cảnh báo' })).toBeNull();
      }
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });

  it('displays expiring documents for non-superadmin when documents prop is provided and navigates on action', () => {
    const onOpenExpiringDocuments = vi.fn();
    render(
      <WarningDetailModal
        isOpen
        onClose={vi.fn()}
        households={[]}
        onSelectHousehold={vi.fn()}
        currentUser={officerUser}
        documents={[
          {
            id: 'doc-1',
            docCode: 'GP-01',
            title: 'Giấy chứng nhận đủ điều kiện ANTT',
            targetName: 'Cơ sở mẫu',
            address: '12 Phan Văn Hớn',
            hamlet: 'Ấp Bắc Lân',
            category: 'license_security',
            categoryLabel: 'Giấy phép ANTT',
            issueDate: '2025-12-01',
            expiryDate: '2026-12-15',
            expiryOn: '2026-12-15',
            status: 'expiring_soon',
            urgency: 'medium',
            notes: '',
            daysRemaining: 12,
          },
          {
            id: 'doc-2',
            docCode: 'GP-02',
            title: 'Giấy tờ còn hạn',
            targetName: 'Cơ sở hợp lệ',
            address: '14 Phan Văn Hớn',
            hamlet: 'Ấp Bắc Lân',
            category: 'license_security',
            categoryLabel: 'Giấy phép ANTT',
            issueDate: '2025-01-01',
            expiryDate: '2028-01-01',
            expiryOn: '2028-01-01',
            status: 'valid',
            urgency: 'normal',
            notes: '',
            daysRemaining: 400,
          },
        ]}
        onOpenExpiringDocuments={onOpenExpiringDocuments}
      />,
    );

    expect(screen.getByText('1 cần xử lý')).toBeTruthy();
    expect(screen.getByText('Giấy chứng nhận đủ điều kiện ANTT')).toBeTruthy();
    expect(screen.queryByText('Giấy tờ còn hạn')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mở Giấy tờ & ANTT' }));
    expect(onOpenExpiringDocuments).toHaveBeenCalledOnce();
  });

  it('clears previously displayed security alerts when securityAlerts rerenders as empty', () => {
    const view = render(
      <WarningDetailModal
        isOpen
        onClose={vi.fn()}
        households={[]}
        onSelectHousehold={vi.fn()}
        securityAlerts={[alert]}
        currentUser={superAdminUser}
      />,
    );
    expect(screen.getByText(alert.title)).toBeTruthy();

    view.rerender(
      <WarningDetailModal
        isOpen
        onClose={vi.fn()}
        households={[]}
        onSelectHousehold={vi.fn()}
        securityAlerts={[]}
        currentUser={superAdminUser}
      />,
    );
    expect(screen.queryByText(alert.title)).toBeNull();
  });
});
