import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SelectFilter } from './SelectFilter';

afterEach(cleanup);

describe('SelectFilter', () => {
  it('labels a native select, lists the "all" option first and reports changes', () => {
    const onChange = vi.fn();
    render(
      <SelectFilter
        label="Nguồn khởi tạo"
        value="EXCEL"
        allLabel="Tất cả"
        options={[
          ['EXCEL', 'Excel gốc'],
          ['MANUAL', 'Nhập trực tiếp'],
        ]}
        onChange={onChange}
      />,
    );
    const select = screen.getByLabelText('Nguồn khởi tạo') as HTMLSelectElement;
    expect(Array.from(select.options).map(o => o.textContent)).toEqual(['Tất cả', 'Excel gốc', 'Nhập trực tiếp']);
    expect(select.value).toBe('EXCEL');
    fireEvent.change(select, { target: { value: 'MANUAL' } });
    expect(onChange).toHaveBeenCalledWith('MANUAL');
  });
});
