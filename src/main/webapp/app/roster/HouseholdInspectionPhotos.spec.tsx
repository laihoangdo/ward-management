import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import axios from 'axios';
import HouseholdInspectionPhotos from './HouseholdInspectionPhotos';

vi.mock('axios', () => ({
  default: { get: vi.fn(), isAxiosError: () => false, interceptors: { request: { use: vi.fn() } } },
}));

beforeEach(() => {
  vi.mocked(axios.get).mockReset();
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:photo'), revokeObjectURL: vi.fn() });
});
afterEach(cleanup);

it('shows the inspection photos taken on the map for the household', async () => {
  vi.mocked(axios.get).mockImplementation(url =>
    String(url).endsWith('/content')
      ? Promise.resolve({ data: new Blob(['x']) })
      : Promise.resolve({
          data: [
            {
              id: 'p1',
              url: '/api/gis/households/42/inspection-photos/p1/content',
              caption: 'Mặt tiền nhà trọ',
              category: 'facade',
              timestamp: '2026-11-19T08:00:00Z',
              takenBy: 'Cán bộ thử',
            },
          ],
        }),
  );
  render(<HouseholdInspectionPhotos gisHouseholdId={42} />);
  expect(await screen.findByAltText('Mặt tiền nhà trọ')).toBeTruthy();
  expect(screen.getByText('Ảnh hiện trạng (1)')).toBeTruthy();
  expect(screen.getByText('Mặt tiền')).toBeTruthy();
  expect(vi.mocked(axios.get).mock.calls[0][0]).toBe('/api/gis/households/42/inspection-photos');
});

it('explains when the household is not on the map', () => {
  render(<HouseholdInspectionPhotos gisHouseholdId={null} />);
  expect(screen.getByText('Hộ chưa có trên bản đồ nên chưa có ảnh hiện trạng.')).toBeTruthy();
  expect(axios.get).not.toHaveBeenCalled();
});

it('reports a failed load', async () => {
  vi.mocked(axios.get).mockRejectedValue(new Error('offline'));
  render(<HouseholdInspectionPhotos gisHouseholdId={7} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Không tải được ảnh hiện trạng');
});
