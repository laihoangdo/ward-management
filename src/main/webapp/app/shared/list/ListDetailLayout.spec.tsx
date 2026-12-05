import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ListDetailLayout, type ListDetail } from './ListDetailLayout';
import { stubViewport } from '../ui/stubViewport';

const detail: ListDetail = {
  key: 'r1',
  title: 'Hồ sơ mẫu',
  subtitle: 'Dòng phụ',
  badge: <span>Nhãn</span>,
  body: <p>Nội dung chi tiết</p>,
};

describe('ListDetailLayout', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('puts the detail beside the list on desktop', () => {
    stubViewport(true);
    const onClose = vi.fn();
    const { container } = render(
      <ListDetailLayout listLabel="Danh sách mẫu" detail={detail} onClose={onClose}>
        <p>Bảng</p>
      </ListDetailLayout>,
    );
    const workspace = container.querySelector('.roster-workspace');
    expect(workspace?.classList.contains('has-selection')).toBe(true);
    expect(workspace?.classList.contains('roster-workspace--drawer')).toBe(false);
    expect(screen.getByLabelText('Danh sách mẫu').textContent).toBe('Bảng');
    const pane = screen.getByRole('complementary', { name: 'Hồ sơ mẫu' });
    expect(pane.textContent).toContain('Dòng phụ');
    expect(pane.textContent).toContain('Nội dung chi tiết');
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng chi tiết' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the list alone on desktop when nothing is selected', () => {
    stubViewport(true);
    const { container } = render(
      <ListDetailLayout listLabel="Danh sách mẫu" detail={null} onClose={vi.fn()}>
        <p>Bảng</p>
      </ListDetailLayout>,
    );
    expect(container.querySelector('.roster-workspace')?.classList.contains('has-selection')).toBe(false);
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('opens the detail in a drawer on tablet and phone', () => {
    stubViewport(false);
    const { container } = render(
      <ListDetailLayout listLabel="Danh sách mẫu" detail={detail} onClose={vi.fn()}>
        <p>Bảng</p>
      </ListDetailLayout>,
    );
    expect(container.querySelector('.roster-workspace')?.classList.contains('roster-workspace--drawer')).toBe(true);
    expect(screen.getByRole('dialog', { name: 'Hồ sơ mẫu' }).classList.contains('roster-detail-drawer')).toBe(true);
    expect(screen.queryByRole('complementary')).toBeNull();
  });
});
