import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import axios from 'axios';
import { MovementBlock } from './MovementBlock';

vi.mock('axios', () => ({ default: { get: vi.fn(), isCancel: () => false } }));

const bucketsFor = (to: string, length: number) =>
  Array.from({ length: 8 }, (_, i) => {
    const end = new Date(`${to}T00:00:00Z`);
    end.setUTCDate(end.getUTCDate() - (7 - i) * length);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - (length - 1));
    return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
  });

const movement = (period: string, length: number, movedIn: number[]) => ({
  period,
  timezone: 'Asia/Ho_Chi_Minh',
  buckets: bucketsFor('2026-12-02', length),
  metrics: [
    { key: 'MOVED_IN', label: 'Nhân khẩu chuyển đến', basis: 'RECORDED', series: movedIn },
    { key: 'MOVED_OUT', label: 'Nhân khẩu chuyển đi', basis: 'RECORDED', series: [0, 0, 0, 0, 0, 0, 4, 3] },
    { key: 'TEMPORARY_NEW', label: 'Tạm trú đăng ký mới', basis: 'DOCUMENT', series: [0, 0, 0, 0, 0, 0, 0, 0] },
  ],
  unvisited: 1291,
  unvisitedDays: 30,
});

const getMock = () => vi.mocked(axios.get);

beforeEach(() => {
  getMock().mockReset();
  getMock().mockImplementation(async (url: string, config?: { params?: Record<string, unknown> }) => {
    if (url === '/api/roster/movement') {
      const period = config?.params?.period;
      return {
        data: period === 'MONTH' ? movement('MONTH', 30, [1, 1, 1, 1, 1, 1, 9, 30]) : movement('WEEK', 7, [0, 0, 0, 0, 0, 0, 5, 12]),
      };
    }
    if (url === '/api/roster/movement/items')
      return {
        data: {
          items: [{ residentId: 'r1', fullName: 'Nguyễn Văn Mẫu', householdCode: 'TC2-1', address: 'Số 1 Hẻm 2', date: '2026-12-01' }],
          total: 31,
          page: 0,
        },
      };
    return { data: {} };
  });
});
afterEach(cleanup);

it('shows each metric with this period, the previous period and the change', async () => {
  render(<MovementBlock onOpenUnvisited={vi.fn()} />);
  const row = (await screen.findByText('Nhân khẩu chuyển đến')).closest('[data-metric]') as HTMLElement;
  expect(within(row).getByText('12')).toBeTruthy();
  expect(within(row).getByText('kỳ trước 5')).toBeTruthy();
  expect(within(row).getByText('▲ 7')).toBeTruthy();
  const out = screen.getByText('Nhân khẩu chuyển đi').closest('[data-metric]') as HTMLElement;
  expect(within(out).getByText('▼ 1')).toBeTruthy();
  expect(screen.getByText(/theo ngày ghi nhận/)).toBeTruthy();
  expect(getMock()).toHaveBeenCalledWith('/api/roster/movement', expect.objectContaining({ params: { period: 'WEEK' } }));
});

it('switches to Tháng and ignores a late answer for the earlier period', async () => {
  let releaseWeek!: () => void;
  getMock().mockImplementation(async (url: string, config?: { params?: Record<string, unknown>; signal?: AbortSignal }) => {
    if (config?.params?.period === 'WEEK') {
      await new Promise<void>(resolve => (releaseWeek = resolve));
      return { data: movement('WEEK', 7, [0, 0, 0, 0, 0, 0, 5, 12]) };
    }
    return { data: movement('MONTH', 30, [1, 1, 1, 1, 1, 1, 9, 30]) };
  });
  render(<MovementBlock onOpenUnvisited={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Tháng' }));
  const row = (await screen.findByText('Nhân khẩu chuyển đến')).closest('[data-metric]') as HTMLElement;
  expect(within(row).getByText('30')).toBeTruthy();
  releaseWeek();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(within(screen.getByText('Nhân khẩu chuyển đến').closest('[data-metric]') as HTMLElement).getByText('30')).toBeTruthy();
});

it('opens the people of the current period and pages them', async () => {
  render(<MovementBlock onOpenUnvisited={vi.fn()} />);
  const row = (await screen.findByText('Nhân khẩu chuyển đến')).closest('[data-metric]') as HTMLElement;
  fireEvent.click(within(row).getByRole('button', { name: /Xem danh sách/ }));
  expect(await screen.findByText('Nguyễn Văn Mẫu')).toBeTruthy();
  expect(getMock()).toHaveBeenCalledWith(
    '/api/roster/movement/items',
    expect.objectContaining({ params: { metric: 'MOVED_IN', from: '2026-11-26', to: '2026-12-02', page: 0 } }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  await waitFor(() =>
    expect(getMock()).toHaveBeenLastCalledWith(
      '/api/roster/movement/items',
      expect.objectContaining({ params: expect.objectContaining({ page: 1 }) }),
    ),
  );
});

it('sends the unvisited figure to the household list', async () => {
  const onOpenUnvisited = vi.fn();
  render(<MovementBlock onOpenUnvisited={onOpenUnvisited} />);
  const row = (await screen.findByText('Hộ chưa thăm 30 ngày')).closest('[data-metric]') as HTMLElement;
  expect(within(row).getByText('1.291')).toBeTruthy();
  fireEvent.click(within(row).getByRole('button', { name: /Xem danh sách/ }));
  expect(onOpenUnvisited).toHaveBeenCalledOnce();
});

it('shows a neutral line for officers assigned to streets instead of an error', async () => {
  getMock().mockRejectedValue({ response: { status: 403 } });
  render(<MovementBlock onOpenUnvisited={vi.fn()} />);
  expect(await screen.findByText('Biến động địa bàn tính cho cán bộ được giao toàn ấp.')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('offers a retry when the figures fail to load', async () => {
  const base = getMock().getMockImplementation()!;
  let failed = false;
  getMock().mockImplementation(async (url: string, config?: { params?: Record<string, unknown> }) => {
    if (url === '/api/roster/movement' && !failed) {
      failed = true;
      throw Object.assign(new Error('500'), { response: { status: 500 } });
    }
    return base(url, config);
  });
  render(<MovementBlock onOpenUnvisited={vi.fn()} />);
  const alert = await screen.findByRole('alert');
  fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByText('Nhân khẩu chuyển đến')).toBeTruthy();
});

it('names the hamlet view the figures cover', async () => {
  const base = getMock().getMockImplementation()!;
  getMock().mockImplementation(async (url: string, config?: { params?: Record<string, unknown> }) => {
    if (url === '/api/roster/hamlets')
      return { data: [{ id: 28, name: 'Trung Chánh 2', full_name: 'Ấp Trung Chánh 2', is_default: true }] };
    if (url === '/api/roster/scope') return { data: { all: false } };
    return base(url, config);
  });
  render(<MovementBlock onOpenUnvisited={vi.fn()} />);
  expect(await screen.findByText(/Phạm vi: Ấp Trung Chánh 2/)).toBeTruthy();
});
