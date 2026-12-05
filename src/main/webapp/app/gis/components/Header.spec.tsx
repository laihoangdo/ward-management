import React from 'react';
import { cleanup, fireEvent, render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { Header } from './Header';
import { AppUser, DEFAULT_OFFICER } from '../types';

vi.mock('./VoiceSearchModal', () => ({
  VoiceSearchModal: ({ isOpen, onApplySearch }: { isOpen: boolean; onApplySearch: (value: string) => void }) =>
    isOpen ? <button onClick={() => onApplySearch('kiểm thử')}>Áp dụng giọng nói kiểm thử</button> : null,
}));
afterEach(cleanup);

it('preserves search, refresh, theme, warning and sidebar actions and titles the open menu', () => {
  const props = {
    activeTab: 'overview' as const,
    warningCount: 2,
    searchQuery: 'abc',
    onSearchChange: vi.fn(),
    onOpenWarnings: vi.fn(),
    onRefresh: vi.fn(),
    onTabChange: vi.fn(),
    onToggleTheme: vi.fn(),
    onToggleDesktopSidebar: vi.fn(),
    onToggleMobileSidebar: vi.fn(),
    onLogout: vi.fn(),
    currentUser: {
      ...DEFAULT_OFFICER,
      id: 'test',
      username: 'test',
      role: 'superadmin',
      status: 'active',
      createdAt: '2026-10-29',
    } as AppUser,
  };
  render(
    <MemoryRouter>
      <Header {...props} title="Tổng quan & Thống kê" />
    </MemoryRouter>,
  );
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tổng quan & Thống kê');
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'hồ sơ' } });
  expect(props.onSearchChange).toHaveBeenLastCalledWith('hồ sơ');
  fireEvent.click(screen.getByTitle('Xóa tìm kiếm'));
  expect(props.onSearchChange).toHaveBeenLastCalledWith('');
  fireEvent.click(screen.getByRole('button', { name: 'Cập nhật dữ liệu' }));
  expect(props.onRefresh).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByTitle('Chuyển sang Chế độ Tối (Ban đêm)'));
  expect(props.onToggleTheme).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByTitle('Thông báo & Cảnh báo an ninh địa bàn (2)'));
  expect(props.onOpenWarnings).toHaveBeenCalledOnce();
  // Sign-out moved to the sidebar account block: the header no longer duplicates it.
  expect(screen.queryByTitle('Đăng xuất')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Ẩn menu bên trái' }));
  expect(props.onToggleDesktopSidebar).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Mở menu điều hành' }));
  expect(props.onToggleMobileSidebar).toHaveBeenCalledOnce();
});

it('keeps the mobile search disclosure and voice-search application functional', () => {
  const search = vi.fn(),
    navigate = vi.fn();
  const view = render(
    <MemoryRouter>
      <Header
        activeTab="overview"
        warningCount={0}
        onOpenWarnings={vi.fn()}
        onRefresh={vi.fn()}
        searchQuery=""
        onSearchChange={search}
        onTabChange={navigate}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByTitle('Tìm kiếm nhanh'));
  expect(screen.getByTitle('Tìm kiếm nhanh').getAttribute('aria-expanded')).toBe('true');
  fireEvent.change(view.container.querySelector('#gis-mobile-search input')!, { target: { value: 'địa bàn' } });
  expect(search).toHaveBeenLastCalledWith('địa bàn');
  fireEvent.click(screen.getByTitle('Bấm để nói'));
  fireEvent.click(screen.getByText('Áp dụng giọng nói kiểm thử'));
  expect(search).toHaveBeenLastCalledWith('kiểm thử');
  expect(view.container.querySelector('#gis-mobile-search')).toBeNull();
});

const minimalProps = () => ({
  activeTab: 'households' as const,
  warningCount: 0,
  searchQuery: '',
  onSearchChange: vi.fn(),
  onOpenWarnings: vi.fn(),
  onRefresh: vi.fn(),
  onToggleMobileSidebar: vi.fn(),
});

it('links home with an icon button named "Về trang chủ" instead of a text button', () => {
  render(
    <MemoryRouter>
      <Header {...minimalProps()} title="Danh sách hộ dân" />
    </MemoryRouter>,
  );
  const home = screen.getByRole('link', { name: 'Về trang chủ' });
  expect(home.getAttribute('href')).toBe('/');
  expect(home.textContent?.trim()).toBe('');
});

it('shows the clock with weekday and full date', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 2, 9, 5, 7));
  render(
    <MemoryRouter>
      <Header {...minimalProps()} title="Danh sách hộ dân" />
    </MemoryRouter>,
  );
  const clock = screen.getByRole('timer');
  expect(clock.textContent).toContain('09:05:07');
  expect(clock.textContent).toContain('Thứ tư, 2 tháng 12, 2026');
  vi.useRealTimers();
});

it('renders the guide button visibly on mobile without hidden class', () => {
  const onOpenGuide = vi.fn();
  render(
    <MemoryRouter>
      <Header {...minimalProps()} onOpenGuide={onOpenGuide} />
    </MemoryRouter>,
  );
  const guideButton = screen.getByRole('button', { name: 'Hướng dẫn sử dụng' });
  expect(guideButton.className.split(/\s+/)).not.toContain('hidden');
  fireEvent.click(guideButton);
  expect(onOpenGuide).toHaveBeenCalledOnce();
});

it('opens officer account popover with full badge number, deduplicated rank, settings, switch account and logout actions', async () => {
  const onOpenSettings = vi.fn();
  const onSwitchAccount = vi.fn();
  const onLogout = vi.fn();
  const currentUser: AppUser = {
    id: 'officer-1',
    username: 'cskv_thanh',
    fullName: 'Nguyễn Văn Thành',
    role: 'sub-admin',
    rank: 'Trung tá',
    position: 'trung tá',
    unit: 'Công an Xã Bà Điểm',
    badgeNumber: '1111-1111',
    phone: '',
    assignedWard: 'Xã Bà Điểm',
    assignedHamlets: ['Ấp Trung Chánh 2'],
    assignedStreets: [],
    status: 'active',
    createdAt: '2026-10-29',
  };

  render(
    <MemoryRouter>
      <Header
        {...minimalProps()}
        currentUser={currentUser}
        scopeLabel="Ấp Trung Chánh 2"
        onOpenSettings={onOpenSettings}
        onSwitchAccount={onSwitchAccount}
        onLogout={onLogout}
      />
    </MemoryRouter>,
  );

  expect(screen.getByText('Ấp Trung Chánh 2')).toBeDefined();
  expect(screen.queryByText(/Đăng xuất/)).toBeNull();

  const trigger = screen.getByRole('button', { name: /Tài khoản.*Nguyễn Văn Thành/i });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);

  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  const popover = document.querySelector('.gis-account-popover') as HTMLElement;
  expect(popover).not.toBeNull();
  const badgeEl = screen.getByText('Số hiệu: 1111-1111');
  expect(badgeEl.className).not.toContain('truncate');
  expect(popover.textContent).toContain('Trung tá Nguyễn Văn Thành');
  // Deduplicated rank: position matching rank case-insensitively is not shown separately.
  expect(popover.textContent?.match(/Trung tá/gi)?.length).toBe(1);

  fireEvent.click(screen.getByRole('button', { name: 'Cài đặt & Tài khoản' }));
  expect(onOpenSettings).toHaveBeenCalledOnce();
  expect(document.querySelector('.gis-account-popover')).toBeNull();

  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('button', { name: 'Đổi tài khoản' }));
  expect(onSwitchAccount).toHaveBeenCalledOnce();

  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất khỏi hệ thống' }));
  expect(onLogout).toHaveBeenCalledOnce();

  fireEvent.click(trigger);
  expect(document.querySelector('.gis-account-popover')).not.toBeNull();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(document.querySelector('.gis-account-popover')).toBeNull();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');

  // Outside click also closes the popover
  fireEvent.click(trigger);
  expect(document.querySelector('.gis-account-popover')).not.toBeNull();
  // A real outside tap: pointerdown then click; Radix starts listening one tick after opening.
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  await act(async () => {
    fireEvent.pointerDown(document.body, { button: 0, pointerType: 'mouse' });
    fireEvent.click(document.body, { button: 0 });
    await Promise.resolve();
  });
  expect(document.querySelector('.gis-account-popover')).toBeNull();
});

it('keeps single clear button and closes mobile search on Escape without duplicate close button', () => {
  const onSearchChange = vi.fn();
  const view = render(
    <MemoryRouter>
      <Header {...minimalProps()} searchQuery="Nguyễn" onSearchChange={onSearchChange} />
    </MemoryRouter>,
  );
  const toggle = screen.getByRole('button', { name: 'Tìm kiếm nhanh' });
  fireEvent.click(toggle);
  const mobileSearch = view.container.querySelector('#gis-mobile-search') as HTMLElement;
  expect(mobileSearch).not.toBeNull();
  const clearButtons = mobileSearch.querySelectorAll('button[aria-label="Xóa tìm kiếm"]');
  expect(clearButtons).toHaveLength(1);
  // No duplicate close X button inside mobile search
  expect(mobileSearch.querySelectorAll('button')).toHaveLength(2); // clear + mic

  fireEvent.keyDown(mobileSearch.querySelector('input')!, { key: 'Escape' });
  expect(view.container.querySelector('#gis-mobile-search')).toBeNull();
});

it('does not render settings action in account popover when onOpenSettings is undefined even if onTabChange is passed', () => {
  const onTabChange = vi.fn();
  const currentUser: AppUser = {
    id: 'officer-no-settings',
    username: 'cskv_no_settings',
    fullName: 'Trần Văn Bình',
    role: 'officer',
    rank: 'Đại úy',
    position: 'Công an viên',
    unit: 'Công an Xã Bà Điểm',
    badgeNumber: '2222-3333',
    phone: '',
    assignedWard: 'Xã Bà Điểm',
    assignedHamlets: ['Ấp Đông Lân'],
    assignedStreets: [],
    status: 'active',
    createdAt: '2026-10-29',
  };

  render(
    <MemoryRouter>
      <Header {...minimalProps()} currentUser={currentUser} onTabChange={onTabChange} onSwitchAccount={vi.fn()} onLogout={vi.fn()} />
    </MemoryRouter>,
  );

  fireEvent.click(screen.getByRole('button', { name: /Tài khoản.*Trần Văn Bình/i }));
  expect(document.querySelector('.gis-account-popover')).not.toBeNull();
  expect(screen.queryByRole('button', { name: 'Cài đặt & Tài khoản' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Đổi tài khoản' })).toBeDefined();
  expect(screen.getByRole('button', { name: 'Đăng xuất khỏi hệ thống' })).toBeDefined();
  expect(onTabChange).not.toHaveBeenCalled();
});

it('delegates header search and account name sizing to container rules so h1 is never crushed', () => {
  const currentUser: AppUser = {
    id: 'officer-layout',
    username: 'cskv_layout',
    fullName: 'Nguyễn Văn Thành',
    role: 'officer',
    rank: 'Trung tá',
    position: 'CSKV',
    unit: 'Công an Xã Bà Điểm',
    badgeNumber: '1111-1111',
    phone: '',
    assignedWard: 'Xã Bà Điểm',
    assignedHamlets: ['Ấp Trung Chánh 2'],
    assignedStreets: [],
    status: 'active',
    createdAt: '2026-10-29',
  };

  const view = render(
    <MemoryRouter>
      <Header {...minimalProps()} title="Trung tâm quản trị tối cao" currentUser={currentUser} scopeLabel="Ấp Trung Chánh 2" />
    </MemoryRouter>,
  );

  const searchBox = view.container.querySelector('.gis-header-search') as HTMLElement;
  expect(searchBox.className.split(/\s+/)).not.toContain('xl:w-80');
  expect(searchBox.className.split(/\s+/)).not.toContain('min-w-[260px]');

  const accountName = view.container.querySelector('.gis-header-account-name') as HTMLElement;
  expect(accountName).not.toBeNull();
  expect(accountName.className.split(/\s+/)).not.toContain('lg:hidden');
});
