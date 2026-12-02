import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmptyState, FilterBar, PageHeader, Section, StatTiles, StatusPill } from './index';

afterEach(cleanup);

describe('PageHeader', () => {
  it('renders one heading at the given level with count, scope and actions', () => {
    render(
      <PageHeader
        title="Hộ dân"
        headingLevel={2}
        count="1.321 hộ"
        scope={<span>Ấp Trung Chánh 2</span>}
        actions={<button>Thêm hộ</button>}
      />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Hộ dân' })).toBeTruthy();
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    expect(screen.getByText('1.321 hộ')).toBeTruthy();
    expect(screen.getByText('Ấp Trung Chánh 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Thêm hộ' })).toBeTruthy();
  });
});

describe('StatTiles', () => {
  const items = [
    { key: 'total', label: 'Tổng hộ', value: 1321 },
    { key: 'due', label: 'Cần đối soát chủ hộ', value: 45, tone: 'warning' as const },
  ];

  it('marks the selected tile and toggles it off when clicked again', () => {
    const onSelect = vi.fn();
    render(<StatTiles label="Số liệu hộ" items={items} selected="due" onSelect={onSelect} />);
    const due = screen.getByRole('button', { name: /Cần đối soát chủ hộ/ });
    expect(due.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(due);
    expect(onSelect).toHaveBeenLastCalledWith(null, 'due');
    fireEvent.click(screen.getByRole('button', { name: /Tổng hộ/ }));
    expect(onSelect).toHaveBeenLastCalledWith('total', 'total');
  });

  it('accepts several selected keys and tells which tile was toggled', () => {
    const onSelect = vi.fn();
    render(
      <StatTiles
        label="Số liệu cơ sở"
        items={[
          { key: 'OTHER', label: 'Cơ sở khác', value: 2 },
          { key: 'LICENSE', label: 'Giấy phép', value: 1, tone: 'warning' },
        ]}
        selected={['OTHER', 'LICENSE']}
        onSelect={onSelect}
      />,
    );
    expect(screen.getByRole('button', { name: /Cơ sở khác/ }).getAttribute('aria-pressed')).toBe('true');
    const license = screen.getByRole('button', { name: /Giấy phép/ });
    expect(license.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(license);
    expect(onSelect).toHaveBeenLastCalledWith(null, 'LICENSE');
  });

  it('lays tiles out in one row of all items, or two columns when its container is narrow', () => {
    render(
      <StatTiles
        label="Số liệu"
        items={[
          { key: 'a', label: 'A', value: 1 },
          { key: 'b', label: 'B', value: 2 },
          { key: 'c', label: 'C', value: 3 },
        ]}
      />,
    );
    const group = screen.getByRole('group', { name: 'Số liệu' });
    expect(group.style.getPropertyValue('--ui-stat-count')).toBe('3');
    expect(group.parentElement?.className).toBe('ui-stats-frame');
  });

  it('colours a warning tile only when its value is above zero', () => {
    render(
      <StatTiles
        label="Số liệu"
        items={[
          { key: 'a', label: 'Không có', value: 0, tone: 'warning' },
          { key: 'b', label: 'Có ba', value: 3, tone: 'warning' },
          { key: 'c', label: 'Chưa thăm 30 ngày', value: 87 },
        ]}
      />,
    );
    const tile = (text: RegExp) => screen.getByText(text).closest('.ui-stat') as HTMLElement;
    expect(tile(/Không có/).getAttribute('data-warning')).toBeNull();
    expect(tile(/Có ba/).getAttribute('data-warning')).toBe('true');
    expect(tile(/Chưa thăm/).getAttribute('data-warning')).toBeNull();
  });

  it('shows an ellipsis for an unknown value and formats numbers vi-VN', () => {
    render(
      <StatTiles
        label="Số liệu"
        items={[
          { key: 'a', label: 'Tổng', value: 1321 },
          { key: 'b', label: 'Chưa rõ', value: null },
        ]}
      />,
    );
    expect(screen.getByText('1.321')).toBeTruthy();
    expect(screen.getByText('…')).toBeTruthy();
  });

  it('renders plain tiles, not buttons, without onSelect or for a non-selectable tile', () => {
    render(
      <StatTiles
        label="Số liệu"
        items={[
          { key: 'a', label: 'Tổng', value: 1 },
          { key: 'b', label: 'Người đang thuê', value: 2, selectable: false },
        ]}
        onSelect={() => undefined}
      />,
    );
    expect(screen.getByRole('button', { name: /Tổng/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Người đang thuê/ })).toBeNull();
    expect(screen.getByRole('group', { name: 'Số liệu' })).toBeTruthy();
  });
});

describe('FilterBar', () => {
  it('wires the search box label and hides "more" until opened', () => {
    const onChange = vi.fn();
    render(
      <FilterBar
        search={{ value: '', onChange, placeholder: 'Địa chỉ, chủ hộ…', label: 'Tìm hộ' }}
        more={
          <label>
            Nguồn
            <select />
          </label>
        }
        moreLabel="Bộ lọc khác"
      />,
    );
    const box = screen.getByRole('searchbox', { name: 'Tìm hộ' });
    fireEvent.change(box, { target: { value: '36/6' } });
    expect(onChange).toHaveBeenCalledWith('36/6');
    expect(screen.queryByText('Nguồn')).toBeNull();
    const toggle = screen.getByRole('button', { name: 'Bộ lọc khác' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Nguồn')).toBeTruthy();
  });
});

describe('Section', () => {
  it('renders a heading only when a title is given', () => {
    const { rerender } = render(<Section>nội dung</Section>);
    expect(screen.queryByRole('heading')).toBeNull();
    rerender(<Section title="Danh sách">nội dung</Section>);
    expect(screen.getByRole('heading', { level: 2, name: 'Danh sách' })).toBeTruthy();
  });
});

describe('StatusPill and EmptyState', () => {
  it('StatusPill always carries its text', () => {
    render(<StatusPill tone="warning">Chưa xác minh</StatusPill>);
    expect(screen.getByText('Chưa xác minh').className).toContain('ui-pill--warning');
  });

  it('EmptyState uses role status with its title', () => {
    render(<EmptyState title="Chưa có hộ nào khớp bộ lọc">Bỏ bớt bộ lọc để xem thêm.</EmptyState>);
    expect(screen.getByRole('status').textContent).toContain('Chưa có hộ nào khớp bộ lọc');
  });
});
