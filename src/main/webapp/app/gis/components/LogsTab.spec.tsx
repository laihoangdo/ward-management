import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { AuditLogEntry } from '../types';
import { LogsTab } from './LogsTab';

afterEach(cleanup);

const entry = (over: Partial<AuditLogEntry>): AuditLogEntry =>
  ({
    id: 'log-1',
    timestamp: '18/10/2026 15:38:23',
    createdAt: 1,
    actionType: 'coordinate_update',
    actionLabel: 'Sửa tọa độ',
    officerName: 'Cán bộ thử nghiệm',
    officerBadge: '',
    targetType: 'household',
    targetTitle: 'Hộ thử nghiệm',
    details: 'Di chuyển / sửa polygon',
    ...over,
  }) as AuditLogEntry;

it('folds raw JSON changes, shows plain values in full and makes no unbacked claims', () => {
  render(
    <LogsTab
      households={[]}
      logs={[
        entry({ id: 'a', previousValue: '{"type":"Feature","height":7}', newValue: '{"type":"Feature","height":8}' }),
        entry({ id: 'b', previousValue: 'Ghi chú cũ', newValue: 'Ghi chú mới đầy đủ không bị cắt' }),
      ]}
    />,
  );
  const folded = screen.getByText('Xem dữ liệu thay đổi').closest('details') as HTMLDetailsElement;
  expect(folded.open).toBe(false);
  expect(folded.textContent).toContain('"height":8');
  expect(screen.getByText('Ghi chú mới đầy đủ không bị cắt').closest('details')).toBeNull();
  expect(screen.queryByText('Thời gian thực')).toBeNull();
  expect(screen.queryByText('Mã hóa kiểm toán')).toBeNull();
  expect(screen.queryAllByText('()')).toHaveLength(0);
});

it('uses the shared page heading with export and manual entry beside it', () => {
  render(<LogsTab households={[]} logs={[]} />);
  const header = screen.getByRole('heading', { level: 2, name: 'Nhật ký thao tác' }).closest('.ui-page-header') as HTMLElement;
  expect(header.textContent).toContain('Xuất nhật ký (CSV)');
});

it('opens manual log creation inside ResponsiveDialog with role dialog', () => {
  render(<LogsTab households={[]} logs={[]} onAddManualLog={vi.fn().mockResolvedValue(true)} />);
  fireEvent.click(screen.getByRole('button', { name: 'Ghi nhật ký mới' }));

  const dialog = screen.getByRole('dialog', { name: 'Ghi nhật ký tuần tra / kiểm tra thực địa' });
  expect(dialog.classList.contains('ui-dialog')).toBe(true);
  expect(within(dialog).getByRole('button', { name: 'Hủy' })).toBeTruthy();
  expect(within(dialog).getByRole('button', { name: 'Lưu nhật ký' })).toBeTruthy();

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog', { name: 'Ghi nhật ký tuần tra / kiểm tra thực địa' })).toBeNull();
});

it('hides raw custom-UUID from log headline and badge while preserving code in technical details', () => {
  const rawUuidCode = 'custom-fd9b7519-1234-4abc-9def-0123456789ab';
  render(
    <LogsTab
      households={[]}
      logs={[
        entry({
          id: 'log-uuid',
          actionType: 'profile_update',
          actionLabel: 'profile_update',
          targetTitle: rawUuidCode,
          targetCode: rawUuidCode,
          officerName: '123e4567-e89b-12d3-a456-426614174000',
          timestamp: '2026-11-08T13:42:22.830Z',
          details: 'Kiểm tra hộ dân thực địa',
        }),
      ]}
    />,
  );

  const card = document.getElementById('audit-log-log-uuid') as HTMLElement;
  const heading = within(card).getByTestId('log-heading');
  expect(heading.textContent).toContain('Cập nhật dữ liệu hộ dân');
  expect(heading.textContent).not.toContain('fd9b7519');
  expect(within(card).getByText('Cán bộ (mã 123e4567)')).toBeTruthy();
  expect(within(card).getByText('08/11/2026 20:42')).toBeTruthy();

  const folded = within(card).getByText('Xem dữ liệu thay đổi').closest('details') as HTMLDetailsElement;
  expect(folded.open).toBe(false);
  expect(folded.textContent).toContain(rawUuidCode);

  fireEvent.click(within(card).getByRole('button', { name: 'Chi tiết' }));
  expect(card.textContent).toContain(rawUuidCode);
});
