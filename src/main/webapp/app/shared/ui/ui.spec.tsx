import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionMenu, DetailDrawer, EmptyState, FilterBar, PageHeader, ResponsiveDialog, Section, StatTiles, StatusPill } from './index';

afterEach(cleanup);

/** Radix menus open on pointerdown (a real click always starts with one) or from the keyboard. */
const openMenu = (trigger: HTMLElement) => fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' });

/** Outside tap as a browser sends it: pointerdown then click; Radix listens one tick after opening. */
async function tapOutside(target: HTMLElement) {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  await act(async () => {
    fireEvent.pointerDown(target, { button: 0, pointerType: 'mouse' });
    fireEvent.click(target, { button: 0 });
    await Promise.resolve();
  });
}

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
    expect(screen.getByText('Chưa xác minh').className).toContain('text-status-warning');
  });

  it('EmptyState uses role status with its title', () => {
    render(<EmptyState title="Chưa có hộ nào khớp bộ lọc">Bỏ bớt bộ lọc để xem thêm.</EmptyState>);
    expect(screen.getByRole('status').textContent).toContain('Chưa có hộ nào khớp bộ lọc');
  });
});

describe('ResponsiveDialog', () => {
  it('renders modal dialog with sticky header, footer and closes on Escape or scrim click', async () => {
    const onClose = vi.fn();
    const opener = document.createElement('button');
    opener.textContent = 'Mở hộp thoại';
    document.body.appendChild(opener);
    opener.focus();

    const { rerender } = render(
      <ResponsiveDialog
        open={true}
        onClose={onClose}
        title="Cập nhật hồ sơ"
        subtitle="Hộ TC2-001"
        headerExtra={<span>Bước 1</span>}
        footer={<button type="button">Lưu</button>}
        size="lg"
      >
        <p>Nội dung hộp thoại</p>
      </ResponsiveDialog>,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)?.textContent).toContain('Cập nhật hồ sơ');
    expect(dialog.className).toContain('ui-dialog--lg');
    expect(dialog.querySelector('.ui-dialog-head')?.textContent).toContain('Hộ TC2-001');
    expect(dialog.querySelector('.ui-dialog-head')?.textContent).toContain('Bước 1');
    expect(dialog.querySelector('.ui-dialog-body')?.textContent).toContain('Nội dung hộp thoại');
    expect(dialog.querySelector('.ui-dialog-foot')?.textContent).toContain('Lưu');
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.pointerDown(dialog);
    expect(onClose).not.toHaveBeenCalled();

    const scrim = dialog.parentElement as HTMLElement;
    expect(scrim.className).toContain('ui-dialog-scrim');
    await tapOutside(scrim);
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(3);

    rerender(
      <ResponsiveDialog open={true} onClose={onClose} title="Đang lưu" preventClose={true} closeDisabled={true} closeLabel="Đóng biểu mẫu">
        <p>Đang xử lý</p>
      </ResponsiveDialog>,
    );
    const customClose = screen.getByRole('button', { name: 'Đóng biểu mẫu' }) as HTMLButtonElement;
    expect(customClose).toBeTruthy();
    expect(customClose.disabled).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    await tapOutside(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(3);

    rerender(
      <ResponsiveDialog open={false} onClose={onClose} title="Đang lưu">
        <p>Đang xử lý</p>
      </ResponsiveDialog>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(opener));
    opener.remove();
  });

  it('can be an alertdialog with a description for confirmations', () => {
    render(
      <ResponsiveDialog
        open={true}
        onClose={vi.fn()}
        title="Bạn có thay đổi chưa lưu"
        role="alertdialog"
        description="Tiếp tục hoặc bỏ thay đổi."
      >
        <p>Nội dung</p>
      </ResponsiveDialog>,
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Bạn có thay đổi chưa lưu' });
    expect(dialog.getAttribute('aria-describedby')).toBe(screen.getByText('Tiếp tục hoặc bỏ thay đổi.').id);
  });

  it('retains autoFocus on child input when opening and restores focus to opener on close', async () => {
    const onClose = vi.fn();
    const opener = document.createElement('button');
    opener.textContent = 'Mở biểu mẫu';
    document.body.appendChild(opener);
    opener.focus();

    const { rerender } = render(
      <ResponsiveDialog open={true} onClose={onClose} title="Nhập liệu">
        <input aria-label="Tên chủ hộ" autoFocus />
      </ResponsiveDialog>,
    );

    const input = screen.getByLabelText('Tên chủ hộ');
    expect(document.activeElement).toBe(input);

    rerender(
      <ResponsiveDialog open={false} onClose={onClose} title="Nhập liệu">
        <input aria-label="Tên chủ hộ" autoFocus />
      </ResponsiveDialog>,
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(opener));
    opener.remove();
  });
});

describe('Overlay stacking', () => {
  it('Escape closes only the topmost overlay when ResponsiveDialog opens above DetailDrawer', () => {
    const drawerOnClose = vi.fn();
    const dialogOnClose = vi.fn();

    const { rerender } = render(
      <>
        <DetailDrawer open={true} onClose={drawerOnClose} title="Chi tiết hộ">
          <p>Thông tin hộ</p>
        </DetailDrawer>
        <ResponsiveDialog open={true} onClose={dialogOnClose} title="Xác nhận">
          <p>Bạn có chắc chắn?</p>
        </ResponsiveDialog>
      </>,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(dialogOnClose).toHaveBeenCalledTimes(1);
    expect(drawerOnClose).not.toHaveBeenCalled();

    rerender(
      <>
        <DetailDrawer open={true} onClose={drawerOnClose} title="Chi tiết hộ">
          <p>Thông tin hộ</p>
        </DetailDrawer>
        <ResponsiveDialog open={false} onClose={dialogOnClose} title="Xác nhận">
          <p>Bạn có chắc chắn?</p>
        </ResponsiveDialog>
      </>,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(drawerOnClose).toHaveBeenCalledTimes(1);
  });

  it('Escape closes nested ActionMenu inside ResponsiveDialog without closing parent dialog', () => {
    const dialogOnClose = vi.fn();
    const onSelect = vi.fn();

    render(
      <ResponsiveDialog open={true} onClose={dialogOnClose} title="Hộp thoại">
        <ActionMenu label="Thao tác" items={[{ key: 'edit', label: 'Chỉnh sửa', onSelect }]} />
      </ResponsiveDialog>,
    );

    const menuTrigger = screen.getByRole('button', { name: 'Thao tác' });
    openMenu(menuTrigger);
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(dialogOnClose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(menuTrigger);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(dialogOnClose).toHaveBeenCalledTimes(1);
  });
});

describe('DetailDrawer', () => {
  it('keeps the same panel and focus when switching from non-modal to modal while editing', () => {
    const props = { open: true, onClose: vi.fn(), title: 'Hồ sơ hộ' };
    const { rerender } = render(
      <DetailDrawer {...props} mode="non-modal">
        <textarea aria-label="Ghi chú" />
      </DetailDrawer>,
    );
    const panel = screen.getByRole('dialog');
    const note = screen.getByLabelText('Ghi chú');
    note.focus();
    rerender(
      <DetailDrawer {...props} mode="modal">
        <textarea aria-label="Ghi chú" />
      </DetailDrawer>,
    );
    expect(screen.getByRole('dialog')).toBe(panel);
    expect(panel.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(note);
  });

  it('DetailDrawer non-modal mode sets aria-modal false, supports collapse toggle and portals into custom fullscreen container', () => {
    const onClose = vi.fn();
    const onToggleCollapse = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);

    const { rerender } = render(
      <DetailDrawer
        open={true}
        onClose={onClose}
        title="Hồ sơ hộ dân"
        subtitle="Ấp Trung Chánh 2"
        badge={<StatusPill tone="ok">Đã xác minh</StatusPill>}
        headerActions={<button type="button">In</button>}
        footer={<button type="button">Mở hồ sơ đầy đủ</button>}
        mode="non-modal"
        collapsible={true}
        collapsed={false}
        onToggleCollapse={onToggleCollapse}
        portalContainer={container}
      >
        <p>Danh sách nhân khẩu</p>
      </DetailDrawer>,
    );

    const drawer = screen.getByRole('dialog');
    expect(container.contains(drawer)).toBe(true);
    expect(drawer.getAttribute('aria-modal')).toBe('false');
    const scrim = drawer.parentElement as HTMLElement;
    expect(scrim.className).toContain('ui-drawer-scrim--passthrough');
    expect(screen.getByText('Đã xác minh')).toBeTruthy();
    expect(screen.getByText('Danh sách nhân khẩu')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mở hồ sơ đầy đủ' })).toBeTruthy();

    fireEvent.pointerDown(scrim);
    fireEvent.click(scrim);
    expect(onClose).not.toHaveBeenCalled();

    const collapseBtn = screen.getByRole('button', { name: /Thu gọn/ });
    expect(collapseBtn.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(collapseBtn);
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);

    rerender(
      <DetailDrawer
        open={true}
        onClose={onClose}
        title="Hồ sơ hộ dân"
        footer={<button type="button">Mở hồ sơ đầy đủ</button>}
        mode="non-modal"
        collapsible={true}
        collapsed={true}
        onToggleCollapse={onToggleCollapse}
        portalContainer={container}
      >
        <p>Danh sách nhân khẩu</p>
      </DetailDrawer>,
    );

    const expandBtn = screen.getByRole('button', { name: /Mở rộng/ });
    expect(expandBtn.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Danh sách nhân khẩu')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mở hồ sơ đầy đủ' })).toBeNull();

    rerender(
      <DetailDrawer
        open={true}
        onClose={onClose}
        title="Hồ sơ hộ dân"
        closeLabel="Đóng hồ sơ"
        closeDisabled={true}
        collapsible={true}
        collapseDisabled={true}
        portalContainer={container}
      >
        <p>Danh sách nhân khẩu</p>
      </DetailDrawer>,
    );
    expect((screen.getByRole('button', { name: 'Đóng hồ sơ' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Thu gọn/ }) as HTMLButtonElement).disabled).toBe(true);

    container.remove();
  });
});

describe('ActionMenu', () => {
  it('ActionMenu opens popover, invokes selected item, closes on Escape and skips disabled items', () => {
    const onCapture = vi.fn();
    const onExport = vi.fn();

    render(
      <ActionMenu
        label="Công cụ"
        align="right"
        items={[
          { key: 'capture', label: 'Chụp ảnh PNG', onSelect: onCapture },
          { key: 'export', label: 'Xuất dữ liệu', disabled: true, onSelect: onExport },
        ]}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Công cụ' });
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu')).toBeNull();

    openMenu(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const menu = screen.getByRole('menu');
    expect(menu.getAttribute('data-align')).toBe('end');

    const disabledItem = screen.getByRole('menuitem', { name: 'Xuất dữ liệu' });
    expect((disabledItem as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(disabledItem);
    expect(onExport).not.toHaveBeenCalled();
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Chụp ảnh PNG' }));
    expect(onCapture).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    openMenu(trigger);
    expect(screen.getByRole('menu')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('supports ArrowDown/ArrowUp/Home/End navigation from trigger skipping disabled items and closes on Tab', () => {
    const onFirst = vi.fn();
    const onDisabled = vi.fn();
    const onLast = vi.fn();

    render(
      <ActionMenu
        label="Công cụ"
        items={[
          { key: 'first', label: 'Mục 1', onSelect: onFirst },
          { key: 'disabled', label: 'Mục khoá', disabled: true, onSelect: onDisabled },
          { key: 'last', label: 'Mục 3', onSelect: onLast },
        ]}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Công cụ' });
    trigger.focus();

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const firstItem = screen.getByRole('menuitem', { name: 'Mục 1' });
    const lastItem = screen.getByRole('menuitem', { name: 'Mục 3' });
    expect(document.activeElement).toBe(firstItem);

    fireEvent.keyDown(firstItem, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(lastItem);

    fireEvent.keyDown(lastItem, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(firstItem);

    fireEvent.keyDown(firstItem, { key: 'End' });
    expect(document.activeElement).toBe(lastItem);

    fireEvent.keyDown(lastItem, { key: 'Home' });
    expect(document.activeElement).toBe(firstItem);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.keyDown(trigger, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Mục 3' }));

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();

    openMenu(trigger);
    expect(screen.getByRole('menu')).toBeTruthy();
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Mục 1' }));

    fireEvent.keyDown(document, { key: 'Escape' });
    openMenu(trigger);
    expect(screen.getByRole('menu')).toBeTruthy();
    fireEvent.keyDown(trigger, { key: 'Tab' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('renders the menu inside its own container so it works in fullscreen maps and portaled dialogs', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    render(<ActionMenu label="Công cụ" items={[{ key: 'a', label: 'Mục 1', onSelect: vi.fn() }]} />, { container: host });
    openMenu(screen.getByRole('button', { name: 'Công cụ' }));
    expect(host.contains(screen.getByRole('menu'))).toBe(true);
    host.remove();
  });
});

describe('Responsive overlay CSS contracts', () => {
  it('enforces >=44px touch targets across dialog/drawer body controls and prevents 14px tie with 16px coarse/mobile inputs', () => {
    const uiCss = fs.readFileSync(path.resolve(__dirname, 'ui.css'), 'utf8');
    const gisCss = fs.readFileSync(path.resolve(__dirname, '../../gis/index.css'), 'utf8');
    const rosterCss =
      fs.readFileSync(path.resolve(__dirname, '../list/listPage.css'), 'utf8') +
      fs.readFileSync(path.resolve(__dirname, '../../roster/roster.css'), 'utf8');

    expect(uiCss).toMatch(/\.ui-dialog-scrim\s+\.ui-dialog[\s\S]*?\[role='combobox'\][\s\S]*?min-height:\s*44px/);
    expect(gisCss).toContain(
      ":where(#__page-root [role='dialog'], .ui-dialog-scrim .ui-dialog:not(.roster-entry-dialog), .ui-drawer-scrim .ui-drawer)",
    );
    expect(rosterCss).toContain(':where(.ui-dialog.roster-entry-dialog)');
    expect(rosterCss).toMatch(/@media \(pointer: coarse\)[\s\S]*?\.ui-dialog\.roster-entry-dialog[\s\S]*?min-height:\s*44px/);
  });

  it('defines light-mode --gis-* tokens (including --gis-primary and --gis-focus) on portaled overlay scrims and explicit fallbacks', () => {
    const gisCss = fs.readFileSync(path.resolve(__dirname, '../../gis/index.css'), 'utf8');

    const tokenBlockMatch = gisCss.match(
      /#__page-root,\s*\.gis-login,\s*\.ui-dialog-scrim,\s*\.ui-drawer-scrim,\s*\.ui-menu,\s*\.ui-kbd\s*\{([^}]+)\}/,
    );
    expect(tokenBlockMatch).not.toBeNull();
    const tokenBlock = tokenBlockMatch?.[1] ?? '';
    expect(tokenBlock).toContain('--gis-primary:');
    expect(tokenBlock).toContain('--gis-focus:');

    expect(gisCss).toMatch(
      /:is\(#__page-root,\s*\.ui-dialog-scrim,\s*\.ui-drawer-scrim\)\s*:is\(button:not\(\[data-ui\]\),\s*a\)\.bg-blue-600\s*\{[^}]*var\(--gis-primary,\s*#1c4e3a\)\s*!important[^}]*var\(--gis-on-primary,\s*#ffffff\)/,
    );
    expect(gisCss).toMatch(
      /:is\(#__page-root,\s*\.ui-dialog-scrim,\s*\.ui-drawer-scrim\)\s*:is\(button:not\(\[data-ui\]\),\s*a\)\.bg-blue-600:hover\s*\{[^}]*var\(--gis-primary-hover,\s*#153c2c\)\s*!important/,
    );
    expect(gisCss).toContain('border-color: var(--gis-control-border, #84939c);');
    expect(gisCss).toContain('accent-color: var(--gis-primary, #1c4e3a);');
    expect(gisCss).toContain('outline: 3px solid var(--gis-focus, #2563eb);');
  });
});
