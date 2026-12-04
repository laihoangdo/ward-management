import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DocumentsTab } from './DocumentsTab';
import { DocumentHistoryDialog } from './DocumentHistoryDialog';
import * as documentLifecycle from '../services/documentLifecycle';
import type { DocumentRecord } from '../types';

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

const props = { onRenewDocument: vi.fn(), onSendReminder: vi.fn() };

const sampleDoc = (over: Partial<DocumentRecord> = {}): DocumentRecord => ({
  id: '101',
  docCode: 'ANTT-001',
  title: 'Giấy chứng nhận đủ điều kiện về ANTT',
  targetName: 'Nhà trọ Bình An',
  address: '12 Đường số 3',
  hamlet: 'Ấp Trung Chánh 2',
  category: 'license_security',
  categoryLabel: 'GCN ANTT',
  issueDate: '2025-11-01',
  expiryDate: '2026-12-20',
  expiryOn: documentLifecycle.hcmToday(),
  householdId: 12,
  status: 'expiring_soon',
  urgency: 'medium',
  notes: '',
  ...over,
});

it('keeps the expiry summary neutral when nothing is expiring', () => {
  render(<DocumentsTab documents={[]} {...props} />);
  const summary = screen.getByText('Không có hồ sơ hết hạn trong 30 ngày tới');
  expect(summary.parentElement?.className).not.toMatch(/amber/);
  expect(screen.getByRole('button', { name: /Sắp hết hạn \(0\)/ }).className).not.toMatch(/amber-50/);
  expect(screen.queryByText('Kiểm soát hồ sơ')).toBeNull();
});

it('uses the shared page heading with the add action beside it', () => {
  render(<DocumentsTab documents={[]} {...props} onCreateDocument={vi.fn()} />);
  const heading = screen.getByRole('heading', { level: 2, name: 'Giấy tờ & ANTT' });
  expect(heading.closest('.ui-page-header')).toBeTruthy();
  expect(heading.closest('.ui-page-header')?.textContent).toContain('Thêm hồ sơ');
});

it('renders 4 StatTiles, hides empty Chỉ đạo CSKV label, and asks for confirmation before executing reminder ("Đôn đốc")', () => {
  const onSendReminder = vi.fn();
  const doc = sampleDoc({ id: '101', notes: '   ' });
  render(<DocumentsTab documents={[doc]} onRenewDocument={vi.fn()} onSendReminder={onSendReminder} />);

  const tiles = screen.getByRole('group', { name: 'Số liệu nhanh hồ sơ giấy tờ' });
  expect(tiles.querySelectorAll('.ui-stat')).toHaveLength(4);
  expect(within(tiles).getByText('Tổng hồ sơ')).toBeTruthy();
  expect(within(tiles).getByText('Sắp hết hạn')).toBeTruthy();
  expect(within(tiles).getByText('Đã quá hạn')).toBeTruthy();
  expect(within(tiles).getByText('Còn hiệu lực')).toBeTruthy();

  expect(screen.queryByText(/Chỉ đạo CSKV:/)).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: /Đôn đốc/ }));
  expect(onSendReminder).not.toHaveBeenCalled();

  const confirmDialog = screen.getByRole('dialog', { name: 'Xác nhận gửi đôn đốc' });
  expect(confirmDialog.classList.contains('ui-dialog')).toBe(true);
  expect(confirmDialog.textContent).toContain('Nhà trọ Bình An');

  fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Xác nhận gửi' }));
  expect(onSendReminder).toHaveBeenCalledTimes(1);
  expect(onSendReminder).toHaveBeenCalledWith('101');
  expect(screen.queryByRole('dialog', { name: 'Xác nhận gửi đôn đốc' })).toBeNull();
});

it('formats ISO date and UUID actor cleanly inside DocumentHistoryDialog', async () => {
  vi.spyOn(documentLifecycle, 'documentHistory').mockResolvedValue([
    {
      id: 1,
      operation: 'RENEW',
      actor: '123e4567-e89b-12d3-a456-426614174000',
      reason: 'Gia hạn định kỳ',
      recorded_at: '2026-11-08T13:42:22.830Z',
      previous_expiry: '2026-11-01',
      expiry_on: '2027-11-01',
      document_number: 'ANTT-001',
      issuing_authority: 'Công an xã',
    },
  ]);

  render(<DocumentHistoryDialog document={sampleDoc()} onClose={vi.fn()} />);

  expect(await screen.findByText(/Cán bộ \(mã 123e4567\)/)).toBeTruthy();
  expect(screen.getByText(/08\/11\/2026 20:42/)).toBeTruthy();
  expect(screen.queryByText(/123e4567-e89b-12d3-a456-426614174000/)).toBeNull();
  expect(screen.queryByText(/2026-11-08T13:42:22\.830Z/)).toBeNull();
});

it('closes the confirmation dialog automatically if the pending document disappears or canRemind becomes false', () => {
  const onSendReminder = vi.fn();
  const doc = sampleDoc({ id: '101' });

  const { rerender } = render(
    <DocumentsTab documents={[doc]} canRemind={true} onRenewDocument={vi.fn()} onSendReminder={onSendReminder} />,
  );
  fireEvent.click(screen.getByRole('button', { name: /Đôn đốc/ }));
  expect(screen.getByRole('dialog', { name: 'Xác nhận gửi đôn đốc' })).toBeTruthy();

  rerender(<DocumentsTab documents={[]} canRemind={true} onRenewDocument={vi.fn()} onSendReminder={onSendReminder} />);
  expect(screen.queryByRole('dialog', { name: 'Xác nhận gửi đôn đốc' })).toBeNull();

  rerender(<DocumentsTab documents={[doc]} canRemind={true} onRenewDocument={vi.fn()} onSendReminder={onSendReminder} />);
  expect(screen.queryByRole('dialog', { name: 'Xác nhận gửi đôn đốc' })).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: /Đôn đốc/ }));
  expect(screen.getByRole('dialog', { name: 'Xác nhận gửi đôn đốc' })).toBeTruthy();

  rerender(<DocumentsTab documents={[doc]} canRemind={false} onRenewDocument={vi.fn()} onSendReminder={onSendReminder} />);
  expect(screen.queryByRole('dialog', { name: 'Xác nhận gửi đôn đốc' })).toBeNull();

  rerender(<DocumentsTab documents={[doc]} canRemind={true} onRenewDocument={vi.fn()} onSendReminder={onSendReminder} />);
  expect(screen.queryByRole('dialog', { name: 'Xác nhận gửi đôn đốc' })).toBeNull();
  expect(onSendReminder).not.toHaveBeenCalled();
});
