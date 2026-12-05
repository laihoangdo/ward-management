import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import { Fact, FactList, RecordItem, RecordSection } from './RecordParts';
import { ResidentPicker } from './ResidentPicker';

vi.mock('axios', () => ({ default: { get: vi.fn(), isAxiosError: () => false } }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Record parts', () => {
  it('shows a titled list of facts with wide items spanning both columns', () => {
    render(
      <FactList>
        <Fact label="Số HSCT">0153</Fact>
        <Fact label="Địa chỉ" wide>
          9 hẻm 30
        </Fact>
      </FactList>,
    );
    expect(screen.getByText('Số HSCT').tagName).toBe('DT');
    expect(screen.getByText('9 hẻm 30').closest('div')?.className).toContain('sm:col-span-2');
  });

  it('opens a section by default with its count, and shows the empty text when there are no items', () => {
    render(
      <RecordSection title="Lịch sử vi phạm" count={0} empty="Chưa ghi nhận vi phạm.">
        {null}
      </RecordSection>,
    );
    const details = screen.getByText('Lịch sử vi phạm (0)').closest('details') as HTMLDetailsElement;
    expect(details.open).toBe(true);
    expect(screen.getByText('Chưa ghi nhận vi phạm.')).toBeTruthy();
  });

  it('renders an item with joined meta, skipping empty parts, and its action', () => {
    render(
      <ul>
        <RecordItem
          title="Không trình báo lưu trú"
          meta={['01/10/2026', null, '', 'Phạt 2.000.000đ']}
          action={<button type="button">Ghi nghỉ việc</button>}
        />
      </ul>,
    );
    expect(screen.getByText('01/10/2026 · Phạt 2.000.000đ')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ghi nghỉ việc' })).toBeTruthy();
  });
});

describe('ResidentPicker', () => {
  it('searches residents after 2 characters and reports the chosen one', async () => {
    vi.useFakeTimers();
    vi.mocked(axios.get).mockResolvedValue({ data: [{ id: 'r1', full_name: 'Lê Văn Ngoài', birth_year: 1990 }] });
    const onChange = vi.fn();
    render(<ResidentPicker id="pick" label="Tìm nhân khẩu" value={null} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Tìm nhân khẩu'), { target: { value: 'Lê' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(axios.get).toHaveBeenCalledWith('/api/roster/residents/search', { params: { search: 'Lê' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lê Văn Ngoài' }));
    expect(onChange).toHaveBeenCalledWith({ id: 'r1', full_name: 'Lê Văn Ngoài', birth_year: 1990 });
  });

  it('shows the chosen resident with "Chọn người khác" unless locked', () => {
    const person = { id: 'r1', full_name: 'Lê Văn Ngoài', birth_year: 1990 };
    const onChange = vi.fn();
    const { rerender } = render(<ResidentPicker id="pick" label="Nhân khẩu" value={person} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Chọn người khác' }));
    expect(onChange).toHaveBeenCalledWith(null);
    rerender(<ResidentPicker id="pick" label="Nhân khẩu" value={person} onChange={onChange} locked />);
    expect(screen.queryByRole('button', { name: 'Chọn người khác' })).toBeNull();
  });
});
