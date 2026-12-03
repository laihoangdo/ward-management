import React, { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  Search,
  RefreshCw,
  Menu,
  X,
  Sun,
  Moon,
  Mic,
  Bell,
  PanelLeftClose,
  PanelLeftOpen,
  HelpCircle,
  Home,
  User,
  ChevronDown,
  Settings,
  LogOut,
  MapPin,
} from 'lucide-react';
import { NavigationTab, AppUser } from '../types';
import { VoiceSearchModal } from './VoiceSearchModal';
import { getOfficerDisplayInfo, getRoleBadge, TerritorySummary } from './Sidebar';
import { isTopOverlay, popOverlay, pushOverlay } from '../../shared/ui/overlayStack';

export interface HeaderProps {
  activeTab: NavigationTab;
  /** Label of the open menu, as the sidebar shows it. */
  title?: string;
  warningCount: number;
  onOpenWarnings: () => void;
  onRefresh: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onToggleMobileSidebar?: () => void;
  onToggleDesktopSidebar?: () => void;
  isDesktopSidebarOpen?: boolean;
  backendStatus?: 'checking' | 'online' | 'offline';
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onTabChange?: (tab: NavigationTab) => void;
  currentUser?: AppUser;
  onLogout?: () => void;
  onSwitchAccount?: () => void;
  onOpenSettings?: () => void;
  scopeLabel?: string;
  isRefreshing?: boolean;
  onOpenGuide?: () => void;
}

const FALLBACK_TITLES: Partial<Record<NavigationTab, string>> = {
  overview: 'Tổng quan & thống kê',
  'area-map': 'Bản đồ số hóa khu vực',
  'field-3d-map': 'Bản đồ 3D',
  'bando-3d': 'Bản đồ 3D',
  households: 'Danh sách hộ dân',
  residents: 'Quản lý nhân khẩu',
  subjects: 'Quản lý đối tượng',
  facilities: 'Cơ sở kinh doanh & DN',
  guidance: 'Văn bản hướng dẫn CSKV',
  documents: 'Quản lý giấy tờ & ANTT',
  areas: 'Quản lý khu vực & tuyến',
  logs: 'Nhật ký thao tác',
  'subadmin-delegation': 'Phân quyền cán bộ & CAV',
  'superadmin-hub': 'Trung tâm quản trị tối cao',
  settings: 'Cài đặt & tài khoản',
};

const iconButton =
  'h-11 w-11 lg:h-10 lg:w-10 rounded-lg border border-[var(--gis-border,#dce3e6)] text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] transition-colors flex items-center justify-center shrink-0 cursor-pointer';

interface OfficerAccountMenuProps {
  currentUser: AppUser;
  onOpenSettings?: () => void;
  onSwitchAccount?: () => void;
  onLogout?: () => void;
}

/** Officer account pill and floating details/actions popover shown from md (>=768px) upward. */
const OfficerAccountMenu: React.FC<OfficerAccountMenuProps> = ({ currentUser, onOpenSettings, onSwitchAccount, onLogout }) => {
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const accountOverlayId = useId();
  const accountPopoverId = useId();
  const accountContainerRef = useRef<HTMLDivElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setIsAccountOpen(false);
  }, [currentUser.id]);

  useEffect(() => {
    if (!isAccountOpen) return undefined;
    pushOverlay(accountOverlayId);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape' && isTopOverlay(accountOverlayId)) {
        event.preventDefault();
        event.stopPropagation();
        setIsAccountOpen(false);
        accountTriggerRef.current?.focus();
      }
    };
    const handleOutsidePointer = (event: MouseEvent) => {
      if (accountContainerRef.current && !accountContainerRef.current.contains(event.target as Node)) {
        setIsAccountOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleOutsidePointer);
    document.addEventListener('click', handleOutsidePointer);
    return () => {
      popOverlay(accountOverlayId);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleOutsidePointer);
      document.removeEventListener('click', handleOutsidePointer);
    };
  }, [isAccountOpen, accountOverlayId]);

  const officerInfo = getOfficerDisplayInfo(currentUser);
  const roleInfo = getRoleBadge(currentUser.role);

  return (
    <div ref={accountContainerRef} className="gis-header-account relative hidden md:inline-flex shrink-0">
      <button
        ref={accountTriggerRef}
        type="button"
        id="btn-header-account"
        aria-expanded={isAccountOpen}
        aria-haspopup="dialog"
        aria-controls={isAccountOpen ? accountPopoverId : undefined}
        aria-label={`Tài khoản cán bộ: ${officerInfo.displayName}`}
        title={`Tài khoản: ${officerInfo.displayName}`}
        onClick={() => setIsAccountOpen(prev => !prev)}
        className="gis-header-account-trigger inline-flex items-center gap-1.5 h-11 lg:h-10 px-2.5 rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] transition-colors cursor-pointer"
      >
        <User aria-hidden="true" className="w-4 h-4 text-[var(--gis-accent-text,#1c4e3a)] shrink-0" />
        <span className="hidden md:inline lg:hidden xl:inline text-sm font-medium max-w-[120px] xl:max-w-[150px] truncate">
          {currentUser.fullName || currentUser.username}
        </span>
        <ChevronDown aria-hidden="true" className="w-3.5 h-3.5 text-[var(--gis-muted,#526170)] shrink-0" />
      </button>

      {isAccountOpen && (
        <div
          id={accountPopoverId}
          role="dialog"
          aria-label="Thông tin tài khoản cán bộ"
          className="gis-account-popover absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-1rem)] z-40 rounded-xl border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] p-3.5 select-text"
        >
          <div className="space-y-1.5">
            <span className={`inline-block text-xs font-bold px-2 py-0.5 rounded border ${roleInfo.bg}`}>{roleInfo.label}</span>
            <div className="text-sm font-bold text-[var(--gis-text,#172c35)] break-words">{officerInfo.displayName}</div>
            {officerInfo.displayPosition && (
              <div className="text-xs text-[var(--gis-muted,#526170)] break-words">{officerInfo.displayPosition}</div>
            )}
          </div>

          {currentUser.badgeNumber && (
            <div className="mt-2.5 pt-2 border-t border-[var(--gis-border,#dce3e6)] flex items-center gap-1.5 text-xs text-[var(--gis-text,#172c35)]">
              <span aria-hidden="true" className={`w-2 h-2 rounded-full shrink-0 ${roleInfo.indicator}`} />
              <span className="tabular-nums whitespace-normal break-words">Số hiệu: {currentUser.badgeNumber}</span>
            </div>
          )}

          {(currentUser.assignedWard || currentUser.assignedHamlets?.length > 0) && (
            <div className="mt-2 text-xs text-[var(--gis-muted,#526170)] flex items-start gap-1.5">
              <MapPin aria-hidden="true" className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <TerritorySummary ward={currentUser.assignedWard} hamlets={currentUser.assignedHamlets ?? []} />
            </div>
          )}

          <div className="mt-3 pt-2.5 border-t border-[var(--gis-border,#dce3e6)] flex flex-col gap-1">
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  setIsAccountOpen(false);
                  onOpenSettings();
                }}
                className="w-full min-h-[44px] lg:min-h-[40px] px-2.5 rounded-lg text-sm font-medium text-left text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Settings aria-hidden="true" className="w-4 h-4 text-[var(--gis-muted,#526170)] shrink-0" />
                <span>Cài đặt & Tài khoản</span>
              </button>
            )}
            {onSwitchAccount && (
              <button
                type="button"
                onClick={() => {
                  setIsAccountOpen(false);
                  onSwitchAccount();
                }}
                className="w-full min-h-[44px] lg:min-h-[40px] px-2.5 rounded-lg text-sm font-medium text-left text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] flex items-center gap-2 transition-colors cursor-pointer"
              >
                <RefreshCw aria-hidden="true" className="w-4 h-4 text-[var(--gis-accent-text,#1c4e3a)] shrink-0" />
                <span>Đổi tài khoản</span>
              </button>
            )}
            {onLogout && (
              <button
                type="button"
                onClick={() => {
                  setIsAccountOpen(false);
                  onLogout();
                }}
                className="w-full min-h-[44px] lg:min-h-[40px] px-2.5 rounded-lg text-sm font-semibold text-left text-[var(--gis-error,#b42318)] dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 flex items-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut aria-hidden="true" className="w-4 h-4 shrink-0" />
                <span>Đăng xuất khỏi hệ thống</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  title,
  warningCount,
  onOpenWarnings,
  onRefresh,
  searchQuery,
  onSearchChange,
  onToggleMobileSidebar,
  onToggleDesktopSidebar,
  isDesktopSidebarOpen = true,
  backendStatus = 'checking',
  theme = 'light',
  onToggleTheme,
  onTabChange,
  currentUser,
  onLogout,
  onSwitchAccount,
  onOpenSettings,
  scopeLabel,
  isRefreshing = false,
  onOpenGuide,
}) => {
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const pad = (n: number) => String(n).padStart(2, '0'); // taste-skill-ignore: đồng hồ thời gian thực
  const clockTime = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const dayNames = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
  const clockDate = `${dayNames[now.getDay()]}, ${now.getDate()} tháng ${now.getMonth() + 1}, ${now.getFullYear()}`;
  const statusText =
    backendStatus === 'online' ? 'Máy chủ trực tuyến' : backendStatus === 'offline' ? 'Mất kết nối máy chủ' : 'Đang kiểm tra máy chủ';

  const resolvedScopeLabel = (scopeLabel ?? (currentUser ? currentUser.unit || currentUser.assignedWard || '' : '')).trim();
  const openSettingsHandler = onOpenSettings ?? (onTabChange ? () => onTabChange('settings') : undefined);

  return (
    <header className="gis-header h-14 bg-[var(--gis-surface,#ffffff)] border-b border-[var(--gis-border,#dce3e6)] px-2 sm:px-3.5 lg:px-4 flex items-center justify-between gap-2 sticky top-0 z-20 shrink-0 w-full transition-colors select-none">
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
        {onToggleDesktopSidebar && (
          <button
            type="button"
            onClick={onToggleDesktopSidebar}
            aria-label={isDesktopSidebarOpen ? 'Ẩn menu bên trái' : 'Hiện menu bên trái'}
            title={isDesktopSidebarOpen ? 'Ẩn menu bên trái' : 'Hiện menu bên trái'}
            aria-expanded={isDesktopSidebarOpen}
            aria-controls="gis-desktop-sidebar"
            className={`${iconButton} hidden lg:flex`}
          >
            {isDesktopSidebarOpen ? <PanelLeftClose className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}
          </button>
        )}
        {onToggleMobileSidebar && (
          <button
            onClick={onToggleMobileSidebar}
            type="button"
            aria-label="Mở menu điều hành"
            className={`${iconButton} lg:hidden relative`}
            title="Mở menu điều hành"
          >
            <Menu className="w-5 h-5" />
            {warningCount > 0 && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900" />
            )}
          </button>
        )}

        <Link
          to="/"
          id="btn-header-home"
          aria-label="Về trang chủ"
          title="Về trang chủ"
          className="gis-header-home gis-header-icon hidden sm:flex items-center justify-center h-11 w-11 lg:h-10 lg:w-10 rounded-lg border border-[var(--gis-border,#dce3e6)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] transition-colors shrink-0"
        >
          <Home aria-hidden="true" className="w-4 h-4 text-[var(--gis-accent-text,#1c4e3a)]" />
        </Link>

        <div className="min-w-0 flex-1 flex items-center gap-2">
          <h1
            className="gis-header-title text-base sm:text-lg font-bold text-[var(--gis-text,#172c35)] leading-tight truncate m-0 p-0"
            style={{ margin: 0, fontWeight: 700 }}
            title={title || FALLBACK_TITLES[activeTab] || 'Quản lý địa bàn'}
          >
            {title || FALLBACK_TITLES[activeTab] || 'Quản lý địa bàn'}
          </h1>
          <span
            role="img"
            aria-label={statusText}
            title={statusText}
            className={`gis-header-connection w-2 h-2 rounded-full shrink-0 ${backendStatus === 'online' ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-amber-500 dark:bg-amber-400'}`}
          />
          {resolvedScopeLabel && (
            <span
              className="gis-header-scope hidden md:inline-flex items-center max-w-[200px] min-w-0 shrink-[99] truncate px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-muted,#526170)] border border-[var(--gis-border,#dce3e6)]"
              title={resolvedScopeLabel}
            >
              {resolvedScopeLabel}
            </span>
          )}
        </div>
      </div>

      <div className="gis-header-actions flex items-center gap-1 sm:gap-1.5 xl:gap-2 shrink-0">
        <div className="gis-header-search relative hidden lg:block w-[280px] xl:w-80 min-w-[260px] max-w-[380px] shrink-0">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--gis-muted,#526170)]" />
          <input
            type="search"
            aria-label="Tìm hộ dân, số nhà hoặc số điện thoại"
            placeholder="Tìm hộ dân: tên, số nhà, SĐT…"
            value={searchQuery}
            onChange={e => onSearchChange(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape' && searchQuery) {
                e.preventDefault();
                onSearchChange('');
              }
            }}
            className="w-full h-10 pl-9 pr-16 text-sm bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-control-border,#84939c)] rounded-lg focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)] focus:bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] placeholder-[var(--gis-muted,#526170)] transition-colors"
          />
          <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center">
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Xóa tìm kiếm"
                className="h-8 w-8 flex items-center justify-center text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] rounded-md transition-colors cursor-pointer"
                title="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              id="btn-header-voice-search-desktop"
              onClick={() => setIsVoiceModalOpen(true)}
              aria-label="Tìm kiếm bằng giọng nói"
              title="Tìm kiếm bằng giọng nói Tiếng Việt"
              className="h-8 w-8 flex items-center justify-center text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] rounded-md transition-colors cursor-pointer"
            >
              <Mic className="w-4 h-4" />
            </button>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={isMobileSearchOpen}
          aria-controls="gis-mobile-search"
          aria-label="Tìm kiếm nhanh"
          onClick={() => setIsMobileSearchOpen(!isMobileSearchOpen)}
          className={`gis-header-mobile-search-toggle lg:hidden h-11 w-11 rounded-lg border transition-colors flex items-center justify-center cursor-pointer shrink-0 ${
            isMobileSearchOpen || searchQuery
              ? 'bg-[var(--gis-selected,#e8f1ec)] border-[var(--gis-primary,#1c4e3a)] text-[var(--gis-accent-text,#1c4e3a)]'
              : 'text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)]'
          }`}
          title="Tìm kiếm nhanh"
        >
          <Search className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Cập nhật dữ liệu"
          title="Làm mới dữ liệu địa bàn"
          className={`${iconButton} hidden sm:flex`}
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'opacity-50' : ''}`} />
        </button>

        {onOpenGuide && (
          <button
            type="button"
            id="btn-header-feature-guide"
            onClick={onOpenGuide}
            aria-label="Hướng dẫn sử dụng"
            title="Cẩm nang hướng dẫn sử dụng các chức năng"
            className={iconButton}
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        )}

        <div
          className="gis-clock flex-col items-end justify-center shrink-0 px-1 leading-tight text-right select-none"
          aria-label={`${clockTime}, ${clockDate}`}
          role="timer"
        >
          <span className="font-semibold tabular-nums text-base leading-none text-[var(--gis-text,#172c35)]">{clockTime}</span>
          <span className="gis-clock-date text-xs font-medium text-[var(--gis-muted,#526170)] mt-0.5 whitespace-nowrap">{clockDate}</span>
        </div>

        {onToggleTheme && (
          <button
            type="button"
            id="btn-toggle-dark-mode"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            title={theme === 'dark' ? 'Chuyển sang Chế độ Sáng (Ban ngày)' : 'Chuyển sang Chế độ Tối (Ban đêm)'}
            className={`${iconButton} hidden sm:flex`}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenWarnings}
          aria-label={`Thông báo và cảnh báo (${warningCount})`}
          title={`Thông báo & Cảnh báo an ninh địa bàn (${warningCount})`}
          className={`${iconButton} relative`}
        >
          <Bell className={`w-4 h-4 shrink-0 ${warningCount > 0 ? 'text-amber-600 dark:text-amber-300' : ''}`} />
          {warningCount > 0 && (
            <span className="gis-header-badge absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-red-600 text-white text-xs font-bold tabular-nums rounded-full flex items-center justify-center ring-2 ring-white dark:ring-slate-900 leading-none">
              {warningCount > 99 ? '99+' : warningCount}
            </span>
          )}
        </button>

        {currentUser && (
          <OfficerAccountMenu
            currentUser={currentUser}
            onOpenSettings={openSettingsHandler}
            onSwitchAccount={onSwitchAccount}
            onLogout={onLogout}
          />
        )}
      </div>

      {/* Mobile & Tablet Expandable Search Dropdown (<1024px) */}
      {isMobileSearchOpen && (
        <div
          id="gis-mobile-search"
          onKeyDown={e => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setIsMobileSearchOpen(false);
            }
          }}
          className="absolute top-full left-0 right-0 bg-[var(--gis-surface,#ffffff)] p-3 border-b border-[var(--gis-border,#dce3e6)] lg:hidden z-30 animate-in slide-in-from-top-2 duration-150"
        >
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--gis-muted,#526170)]" />
            <input
              type="search"
              aria-label="Tìm hộ dân, số nhà hoặc số điện thoại"
              autoFocus
              placeholder="Tìm theo tên chủ hộ, số nhà, SĐT..."
              value={searchQuery}
              onChange={e => onSearchChange(e.target.value)}
              className="w-full h-11 pl-9 pr-24 text-base bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-control-border,#84939c)] rounded-lg focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)] focus:bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)]"
            />
            <div className="absolute right-0.5 top-1/2 -translate-y-1/2 flex items-center">
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Xóa tìm kiếm"
                  title="Xóa tìm kiếm"
                  onClick={() => onSearchChange('')}
                  className="h-11 w-11 flex items-center justify-center text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] rounded-md cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsVoiceModalOpen(true)}
                className="h-11 w-11 flex items-center justify-center text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] rounded-md transition-colors cursor-pointer"
                title="Bấm để nói"
                aria-label="Tìm kiếm bằng giọng nói"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VOICE SEARCH MODAL DIALOG */}
      <VoiceSearchModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        onApplySearch={query => {
          onSearchChange(query);
          setIsMobileSearchOpen(false);
        }}
        currentQuery={searchQuery}
        onAutoNavigateHouseholds={() => {
          if (onTabChange && activeTab !== 'households') {
            onTabChange('households');
          }
        }}
      />
    </header>
  );
};
