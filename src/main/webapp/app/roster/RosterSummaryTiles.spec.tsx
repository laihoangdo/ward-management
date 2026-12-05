import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import axios from 'axios';
import RosterPage from './RosterPage';
import { ALL_HAMLETS, setActiveHamlet } from '../shared/hamlet/hamletScope';

vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), isCancel: () => false, isAxiosError: () => false } }));
vi.mock('maplibre-gl', () => ({ default: {}, setWorkerUrl: vi.fn() }));

const HOUSEHOLD_SUMMARY = { total: 1321, headConflict: 45, unvisited: 1321, temporaryExpiring: 4, warningDays: 30, unvisitedDays: 30 };
const RESIDENT_SUMMARY = { total: 5179, permanent: 4000, temporary: 900, temporaryExpiring: 12, warningDays: 30 };

type Handler = (url: string) => unknown;
const serve = (overrides: Handler = () => undefined) =>
  vi.mocked(axios.get).mockImplementation(async (raw: string) => {
    await Promise.resolve();
    const url = String(raw);
    const custom = overrides(url);
    if (custom instanceof Error) throw custom;
    if (custom !== undefined) return { data: custom };
    if (url.endsWith('/households/summary')) return { data: HOUSEHOLD_SUMMARY };
    if (url.endsWith('/residents/summary')) return { data: RESIDENT_SUMMARY };
    if (url.endsWith('/overview')) return { data: { hamlet_name: 'Trung Chánh 2', households: 1321, residents: 5179, review_rows: 0 } };
    if (url.endsWith('/households'))
      return { data: { items: [{ id: 'h1', code: 'TC2-1', raw_address: 'Số 1 Hẻm 2', member_count: 3 }], total: 1 } };
    if (url.endsWith('/residents')) return { data: { items: [], total: 0 } };
    return { data: [] };
  });

const RouteProbe = () => <output data-testid="route">{useLocation().search}</output>;

const listParams = (path: string) =>
  vi
    .mocked(axios.get)
    .mock.calls.filter(([url]) => String(url).endsWith(path))
    .map(([, config]) => (config as { params?: Record<string, unknown> })?.params ?? {});

const renderRoster = (initialTab: 'households' | 'residents') =>
  render(
    <MemoryRouter>
      <RosterPage initialTab={initialTab} currentUser={{ role: 'sub-admin', subAdminPermissions: {} as never }} />
    </MemoryRouter>,
  );

describe('Roster quick figures', () => {
  beforeEach(() => serve());
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    setActiveHamlet('', false);
  });

  it('shows the household summary and filters the list by due when a tile is clicked, then clears it', async () => {
    renderRoster('households');
    const conflict = await screen.findByRole('button', { name: /Cần đối soát chủ hộ\s*45/ });
    expect(screen.getByRole('heading', { name: 'Hộ dân' })).toBeTruthy();
    fireEvent.click(conflict);
    await waitFor(() => expect(listParams('/households').at(-1)).toMatchObject({ due: 'HEAD_CONFLICT', page: 0 }));
    fireEvent.click(screen.getByRole('button', { name: /Cần đối soát chủ hộ/ }));
    await waitFor(() => expect(listParams('/households').at(-1)?.due).toBeUndefined());
  });

  it('keeps the unvisited tile neutral even when every household is unvisited', async () => {
    renderRoster('households');
    const unvisited = await screen.findByRole('button', { name: /Chưa thăm 30 ngày\s*1\.321/ });
    expect(unvisited.getAttribute('data-warning')).toBeNull();
    expect(screen.getByRole('button', { name: /Có tạm trú sắp hết hạn/ }).getAttribute('data-warning')).toBe('true');
  });

  it('asks the resident list for temporary residences expiring within 30 days from its tile', async () => {
    renderRoster('residents');
    fireEvent.click(await screen.findByRole('button', { name: /Tạm trú sắp hết hạn\s*12/ }));
    await waitFor(() => expect(listParams('/residents').at(-1)).toMatchObject({ expiringDays: '30', page: 0 }));
    fireEvent.click(screen.getByRole('button', { name: /^Thường trú/ }));
    await waitFor(() => expect(listParams('/residents').at(-1)).toMatchObject({ kind: 'PERMANENT', status: 'ACTIVE' }));
    expect(listParams('/residents').at(-1)?.expiringDays).toBeUndefined();
  });

  it('leaves the tiles at … and still loads the list when the summary fails', async () => {
    serve(url => (url.endsWith('/households/summary') ? new Error('500') : undefined));
    renderRoster('households');
    expect(await screen.findByText('Số 1 Hẻm 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Tổng hộ\s*…/ })).toBeTruthy();
  });

  it('disables adding a household with a hint while every hamlet is in view', async () => {
    setActiveHamlet(ALL_HAMLETS, false);
    serve(url => {
      if (url.endsWith('/hamlets'))
        return [
          { id: 1, name: 'Trung Chánh 2' },
          { id: 2, name: 'Tiền Lân 4' },
        ];
      if (url.endsWith('/scope')) return { all: true, label: 'Tất cả ấp' };
      return undefined;
    });
    renderRoster('households');
    const add = await screen.findByRole('button', { name: '+ Thêm hộ' });
    expect((add as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Chọn một ấp để thêm hộ')).toBeTruthy();
  });

  it('keeps the extra filters behind a "Bộ lọc" toggle that phones show', async () => {
    renderRoster('households');
    const toggle = await screen.findByRole('button', { name: 'Bộ lọc' });
    const bar = toggle.closest('.roster-filter-bar') as HTMLElement;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(bar.dataset.open).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(bar.dataset.open).toBe('true');
    expect(screen.getByLabelText('Phân nhóm hộ')).toBeTruthy();
  });

  it('clears the record-kind select when the expiring tile is chosen so the two filters never cancel out', async () => {
    renderRoster('residents');
    await screen.findByRole('button', { name: /Tạm trú sắp hết hạn/ });
    fireEvent.change(screen.getByLabelText('Loại hồ sơ'), { target: { value: 'PERMANENT' } });
    fireEvent.click(screen.getByRole('button', { name: /Tạm trú sắp hết hạn/ }));
    await waitFor(() => expect(listParams('/residents').at(-1)).toMatchObject({ expiringDays: '30', kind: '' }));
  });

  it('shows on the phone filter button how many folded filters are active', async () => {
    renderRoster('households');
    await screen.findByRole('button', { name: 'Bộ lọc' });
    fireEvent.change(screen.getByLabelText('Phân nhóm hộ'), { target: { value: 'HSCT' } });
    expect(screen.getByRole('button', { name: 'Bộ lọc (1)' })).toBeTruthy();
  });

  it('opens with the due filter given in the address (from the overview)', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard?tab=households&due=UNVISITED']}>
        <RosterPage initialTab="households" currentUser={{ role: 'sub-admin', subAdminPermissions: {} as never }} />
      </MemoryRouter>,
    );
    const unvisited = await screen.findByRole('button', { name: /Chưa thăm 30 ngày/ });
    expect(unvisited.getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(listParams('/households').at(-1)).toMatchObject({ due: 'UNVISITED' }));
  });

  it('keeps the due filter in the address in step with the tiles', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard?tab=households&due=UNVISITED']}>
        <RosterPage initialTab="households" currentUser={{ role: 'sub-admin', subAdminPermissions: {} as never }} />
        <RouteProbe />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /Chưa thăm 30 ngày/ }));
    await waitFor(() => expect(screen.getByTestId('route').textContent).not.toContain('due='));
    fireEvent.click(screen.getByRole('button', { name: /Cần đối soát chủ hộ/ }));
    await waitFor(() => expect(screen.getByTestId('route').textContent).toContain('due=HEAD_CONFLICT'));
  });
});
