import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ConfirmFloorsControl from './ConfirmFloorsControl';
import { FieldHouse } from '../utils/fieldHouseGeometry';

const house: FieldHouse = {
  type: 'Feature',
  id: 'b-1',
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [106, 10],
        [106.001, 10],
        [106.001, 10.001],
        [106, 10],
      ],
    ],
  },
  properties: { buildingId: 'b-1', height: 9.6, estimated: true, heightSource: 'google-2.5d-2023', name: 'Nhà A', roofColor: '#727d83' },
};

afterEach(cleanup);

describe('ConfirmFloorsControl', () => {
  it('saves N floors as manual', async () => {
    const onSave = vi.fn(() => Promise.resolve());
    render(<ConfirmFloorsControl house={house} busy={false} onSave={onSave} />);
    expect(screen.getByRole('group', { name: 'Xác nhận số tầng' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = (onSave.mock.calls[0] as unknown as [FieldHouse])[0];
    expect(saved.geometry).toEqual(house.geometry);
    expect(saved.properties).toMatchObject({
      buildingId: 'b-1',
      name: 'Nhà A',
      roofColor: '#727d83',
      height: 10.5,
      levels: 3,
      floors: 3,
      floorHeight: 3.5,
      heightSource: 'manual',
      estimated: false,
    });
  });

  it('accepts 7–20 from the number input and rejects 21', async () => {
    const onSave = vi.fn(() => Promise.resolve());
    render(<ConfirmFloorsControl house={house} busy={false} onSave={onSave} />);
    const input = screen.getByLabelText('Số tầng khác (7–20)');
    const confirm = screen.getByRole('button', { name: 'Lưu số tầng' });
    fireEvent.change(input, { target: { value: '21' } });
    fireEvent.click(confirm);
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('Số tầng phải là số nguyên từ 1 đến 20.');
    fireEvent.change(input, { target: { value: '20' } });
    fireEvent.click(confirm);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect((onSave.mock.calls[0] as unknown as [FieldHouse])[0].properties).toMatchObject({ floors: 20, levels: 20, height: 70 });
    await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(false));
    fireEvent.change(input, { target: { value: '7' } });
    fireEvent.click(confirm);
    expect((onSave.mock.calls[1] as unknown as [FieldHouse])[0].properties).toMatchObject({ floors: 7, levels: 7, height: 24.5 });
  });

  it('shows an error and keeps the old label when saving fails', async () => {
    const onSave = vi.fn(() => Promise.reject(new Error('network')));
    const confirmed: FieldHouse = {
      ...house,
      properties: { ...house.properties, height: 7, levels: 2, floors: 2, heightSource: 'manual', estimated: false },
    };
    render(<ConfirmFloorsControl house={confirmed} busy={false} onSave={onSave} />);
    expect(screen.getByRole('button', { name: '2' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    expect(await screen.findByText('Chưa lưu được số tầng. Kiểm tra kết nối hoặc quyền rồi thử lại.')).toBeDefined();
    expect(screen.getByRole('group', { name: 'Xác nhận số tầng' })).toBeDefined();
    expect(screen.getByRole('button', { name: '2' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: '3' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('names a confirmed count of 7 or more, which has no quick button to highlight', () => {
    const tall: FieldHouse = {
      ...house,
      properties: { ...house.properties, height: 31.5, levels: 9, floors: 9, heightSource: 'manual', estimated: false },
    };
    render(<ConfirmFloorsControl house={tall} busy={false} onSave={vi.fn(() => Promise.resolve())} />);
    expect(screen.getByText('Đã xác nhận: 9 tầng')).toBeDefined();
  });

  it('does not repeat a confirmed count that a quick button already shows', () => {
    const low: FieldHouse = {
      ...house,
      properties: { ...house.properties, levels: 4, floors: 4, heightSource: 'manual', estimated: false },
    };
    render(<ConfirmFloorsControl house={low} busy={false} onSave={vi.fn(() => Promise.resolve())} />);
    expect(screen.queryByText(/Đã xác nhận:/)).toBeNull();
  });

  it('disables every choice while a save is running', () => {
    render(<ConfirmFloorsControl house={house} busy onSave={vi.fn(() => Promise.resolve())} />);
    for (const name of ['1', '6', 'Lưu số tầng']) expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
  });
});
