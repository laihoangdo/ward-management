import React, { useEffect, useId } from 'react';
import {
  LayoutDashboard,
  Map,
  Users,
  FileText,
  Building2,
  Settings,
  ShieldCheck,
  History,
  LogOut,
  ShieldAlert,
  Crown,
  Grid,
  RefreshCw,
  UserCheck,
  UserSearch,
  Store,
  Boxes,
  MapPin,
  X,
  BookOpen,
  BedDouble,
  Sun,
  Moon,
} from 'lucide-react';
import { Link } from 'react-router';
import { NavigationTab, OfficerProfile, AppUser, DynamicMenuItemConfig } from '../types';
import { DEFAULT_MENUS as INITIAL_DYNAMIC_MENUS } from '../data/defaultMenus';
import { canViewMapTab } from '../utils/mapViewAccess';
import { isTopOverlay, popOverlay, pushOverlay } from '../../shared/ui/overlayStack';
import { WIDE_SCREEN_QUERY } from '../../shared/ui/useWideScreen';

interface SidebarProps {
  backendStatus?: 'checking' | 'online' | 'offline';
  activeTab: NavigationTab;
  onTabChange: (tab: NavigationTab) => void;
  officer: OfficerProfile;
  currentUser: AppUser;
  dynamicMenus: DynamicMenuItemConfig[];
  warningCount: number;
  isOpenMobile?: boolean;
  isOpenDesktop?: boolean;
  onCloseMobile?: () => void;
  onLogout: () => void;
  onSwitchAccount: () => void;
  onOpenGuide?: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

/** Role badge labels and light/dark-compatible visual classes. */
export function getRoleBadge(role: AppUser['role']) {
  switch (role) {
    case 'superadmin':
      return {
        label: 'Quản trị hệ thống',
        bg: 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/80 dark:text-red-300 dark:border-red-700/60',
        indicator: 'bg-red-600 dark:bg-red-500',
      };
    case 'admin':
      return {
        label: 'Trưởng Công an xã',
        bg: 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-700/60',
        indicator: 'bg-amber-600 dark:bg-amber-500',
      };
    case 'sub-admin':
      return {
        label: 'Công an phụ trách ấp',
        bg: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/80 dark:text-blue-300 dark:border-blue-700/60',
        indicator: 'bg-blue-600 dark:bg-blue-500',
      };
    case 'officer':
    default:
      return {
        label: 'Công an viên địa bàn',
        bg: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-700/60',
        indicator: 'bg-emerald-600 dark:bg-emerald-500',
      };
  }
}

/** Deduplicates rank when already prefixed in fullName or repeated in position. */
export function getOfficerDisplayInfo(user: AppUser): { displayName: string; displayPosition: string } {
  const rank = (user.rank || '').trim();
  const fullName = (user.fullName || '').trim();
  const position = (user.position || '').trim();

  const hasRankPrefix =
    Boolean(rank) &&
    fullName.toLowerCase().startsWith(rank.toLowerCase()) &&
    (fullName.length === rank.length || /[\s,.-]/.test(fullName.charAt(rank.length)));

  const displayName = hasRankPrefix ? fullName : [rank, fullName].filter(Boolean).join(' ');
  const displayPosition = position && (!rank || position.toLowerCase() !== rank.toLowerCase()) ? position : '';

  return { displayName: displayName || user.username, displayPosition };
}

/** Assigned territory: a short list is shown in full; a commune-wide list folds behind a count. */
export const TerritorySummary: React.FC<{ ward?: string; hamlets: string[] }> = ({ ward, hamlets }) => {
  const label = [ward, hamlets.length > 3 ? `${hamlets.length} ấp được giao` : hamlets.join(', ')].filter(Boolean).join(' · ');
  if (hamlets.length <= 3) return <span className="min-w-0 break-words">{label}</span>;
  return (
    <details className="min-w-0">
      <summary className="cursor-pointer">{label}</summary>
      <p className="m-0 mt-1 break-words">{hamlets.join(', ')}</p>
    </details>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  backendStatus = 'checking',
  activeTab,
  onTabChange,
  currentUser,
  dynamicMenus,
  warningCount,
  isOpenMobile = false,
  isOpenDesktop = true,
  onCloseMobile,
  onLogout,
  onSwitchAccount,
  onOpenGuide,
  theme = 'light',
  onToggleTheme,
}) => {
  const drawerOverlayId = useId();

  useEffect(() => {
    if (!isOpenMobile || !onCloseMobile) return undefined;
    pushOverlay(drawerOverlayId);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape' && isTopOverlay(drawerOverlayId)) {
        event.preventDefault();
        event.stopPropagation();
        onCloseMobile();
      }
    };
    const desktopQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_SCREEN_QUERY) : null;
    const handleDesktopBreakpoint = (event: MediaQueryListEvent) => {
      if (event.matches) {
        onCloseMobile();
      }
    };
    if (desktopQuery) {
      if (typeof desktopQuery.addEventListener === 'function') {
        desktopQuery.addEventListener('change', handleDesktopBreakpoint);
      } else if (typeof desktopQuery.addListener === 'function') {
        desktopQuery.addListener(handleDesktopBreakpoint);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      popOverlay(drawerOverlayId);
      window.removeEventListener('keydown', handleKeyDown);
      if (desktopQuery) {
        if (typeof desktopQuery.removeEventListener === 'function') {
          desktopQuery.removeEventListener('change', handleDesktopBreakpoint);
        } else if (typeof desktopQuery.removeListener === 'function') {
          desktopQuery.removeListener(handleDesktopBreakpoint);
        }
      }
    };
  }, [isOpenMobile, onCloseMobile, drawerOverlayId]);

  // Map icon names to icon components
  const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
    overview: LayoutDashboard,
    'area-map': Map,
    'advanced-map': Grid,
    'field-3d-map': Boxes,
    'bando-3d': Boxes,
    households: Users,
    residents: UserCheck,
    subjects: UserSearch,
    facilities: Store,
    'boarding-houses': BedDouble,
    guidance: BookOpen,
    documents: FileText,
    areas: Building2,
    logs: History,
    'subadmin-delegation': ShieldAlert,
    'superadmin-hub': Crown,
    settings: Settings,
  };

  const effectiveMenus = React.useMemo(() => {
    const list = dynamicMenus.filter(menu => !['spatial-3d-map', 'vietmap-compare', 'advanced-map'].includes(String(menu.id)));
    if (!list.some(m => m.id === 'field-3d-map')) {
      const defF3D = INITIAL_DYNAMIC_MENUS.find(m => m.id === 'field-3d-map');
      if (defF3D) {
        const idxArea = list.findIndex(m => m.id === 'area-map');
        if (idxArea >= 0) list.splice(idxArea + 1, 0, defF3D);
        else list.push(defF3D);
      }
    }
    return list;
  }, [dynamicMenus]);

  // Filter menus based on dynamic configuration and user's role
  const visibleMenus = effectiveMenus.filter(item => {
    if (!canViewMapTab(currentUser, item.id)) return false;
    // Check role inclusion
    const roleAllowed = item.visibleRoles.includes(currentUser.role);
    if (!roleAllowed) return false;

    // If officer, check if subordinate feature permission is required
    if (currentUser.role !== 'superadmin' && item.requiredPermission) {
      return currentUser.subAdminPermissions?.[item.requiredPermission] === true;
    }
    return true;
  });

  const menuGroup = (id: NavigationTab) => {
    if (['overview', 'households', 'residents', 'subjects', 'facilities', 'boarding-houses', 'guidance', 'documents'].includes(id))
      return 'Công việc hằng ngày';
    if (['area-map', 'advanced-map', 'field-3d-map', 'bando-3d', 'areas'].includes(id)) return 'Địa bàn và bản đồ';
    if (id === 'logs') return 'Lịch sử kiểm tra';
    if (id === 'settings') return 'Tài khoản của tôi';
    return 'Quản trị và phân quyền';
  };
  const groups = ['Công việc hằng ngày', 'Địa bàn và bản đồ', 'Lịch sử kiểm tra', 'Quản trị và phân quyền', 'Tài khoản của tôi'];
  // Display order follows daily work, whatever order the server's menu configuration stores.
  const workOrder: string[] = [
    'overview',
    'households',
    'residents',
    'subjects',
    'facilities',
    'boarding-houses',
    'documents',
    'guidance',
    'area-map',
    'field-3d-map',
    'bando-3d',
    'advanced-map',
    'areas',
    'logs',
    'subadmin-delegation',
    'superadmin-hub',
    'settings',
  ];
  const rank = (id: NavigationTab) => {
    const i = workOrder.indexOf(id);
    return i < 0 ? workOrder.length : i;
  };
  const groupedMenus = groups.flatMap(group =>
    visibleMenus.filter(menu => menuGroup(menu.id) === group).sort((x, y) => rank(x.id) - rank(y.id)),
  );

  const handleSelect = (id: NavigationTab) => {
    onTabChange(id);
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  const roleInfo = getRoleBadge(currentUser.role);
  const { displayName, displayPosition } = getOfficerDisplayInfo(currentUser);
  const brandSubtitle =
    currentUser.unit ||
    currentUser.assignedWard ||
    (currentUser.assignedHamlets?.length === 1 ? currentUser.assignedHamlets[0] : '') ||
    'Quản lý địa bàn';

  const renderSidebarContent = (isMobileDrawer = false) => (
    <div className="gis-sidebar flex flex-col h-full w-full bg-[var(--gis-sidebar-background,#ffffff)] text-[var(--gis-sidebar-text,#172c35)] select-none">
      {/* Brand Header */}
      <div className="gis-sidebar-brand h-14 px-3.5 border-b border-[var(--gis-sidebar-border,#dce3e6)] flex items-center justify-between gap-2 shrink-0">
        <Link
          to="/dashboard?tab=overview"
          className="gis-sidebar-brand-link flex items-center gap-2.5 group hover:opacity-90 transition-opacity cursor-pointer min-w-0"
          title="Về Tổng quan"
        >
          <div
            aria-label="Biểu tượng ứng dụng"
            className="gis-brand-icon w-9 h-9 rounded-md flex items-center justify-center text-white shrink-0"
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="gis-sidebar-brand-text min-w-0">
            <div id="brand-name" className="text-sm font-bold text-[var(--gis-sidebar-text,#172c35)] leading-tight">
              QLĐB AN NINH
            </div>
            <div
              id="brand-subtitle"
              className="text-xs font-medium text-[var(--gis-sidebar-muted,#526170)] leading-snug truncate"
              title={brandSubtitle}
            >
              {brandSubtitle}
            </div>
          </div>
        </Link>

        {/* Mobile close button */}
        {isMobileDrawer && onCloseMobile && (
          <button
            type="button"
            aria-label="Đóng menu"
            onClick={onCloseMobile}
            className="lg:hidden h-11 w-11 flex items-center justify-center text-[var(--gis-sidebar-muted,#526170)] hover:text-[var(--gis-sidebar-text,#172c35)] rounded-lg hover:bg-[var(--gis-sidebar-surface,#f1f5f3)] transition-colors shrink-0 cursor-pointer"
            title="Đóng menu"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav aria-label="Menu điều hành" className="gis-sidebar-nav flex-1 min-h-0 px-2 py-1 space-y-px overflow-y-auto">
        {groupedMenus.map((item, index) => {
          const Icon = iconMap[item.id] || LayoutDashboard;
          const isActive = activeTab === item.id;
          // Administration entries stand out (subtle amber) so they are not mistaken for daily work.
          const isSpecial = item.id === 'superadmin-hub' || item.id === 'subadmin-delegation';
          const badgeVal = item.id === 'overview' || item.id === 'documents' ? warningCount : undefined;

          return (
            <React.Fragment key={item.id}>
              {(index === 0 || menuGroup(groupedMenus[index - 1].id) !== menuGroup(item.id)) && (
                <div
                  className={`gis-menu-group px-2.5 ${index === 0 ? 'pt-1 pb-0.5' : 'pt-2 pb-0.5'} text-xs font-semibold text-[var(--gis-sidebar-muted,#526170)]`}
                >
                  {menuGroup(item.id)}
                </div>
              )}
              <button
                type="button"
                aria-current={isActive ? 'page' : undefined}
                id={`nav-${item.id}`}
                title={item.label}
                onClick={() => handleSelect(item.id)}
                className={`gis-nav-item w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors duration-150 min-h-[44px] lg:min-h-[38px] cursor-pointer ${
                  isActive
                    ? 'bg-[var(--gis-sidebar-active,#e8f1ec)] text-[var(--gis-sidebar-active-text,#153c2c)] border-l-[3px] border-l-[var(--gis-primary,#1c4e3a)] dark:border-l-[var(--gis-accent-text,#a7dfbd)] font-bold'
                    : isSpecial
                      ? 'gis-nav-special bg-amber-50/70 text-amber-900 border border-amber-300/80 hover:bg-amber-100/70 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-500/40 dark:hover:bg-amber-950/50'
                      : 'text-[var(--gis-sidebar-text,#172c35)] hover:bg-[var(--gis-sidebar-surface,#f1f5f3)]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 text-left">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? 'text-[var(--gis-sidebar-active-text,#153c2c)]'
                        : isSpecial
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-[var(--gis-sidebar-muted,#526170)]'
                    }`}
                  />
                  <span className="gis-nav-item-label whitespace-normal break-words leading-snug">{item.label}</span>
                </div>
                {badgeVal !== undefined && badgeVal > 0 && (
                  <span
                    className={`gis-nav-item-badge px-1.5 py-0.5 rounded-full text-xs font-bold tabular-nums shrink-0 ${
                      isActive
                        ? 'bg-[var(--gis-primary,#1c4e3a)] text-white dark:bg-amber-400 dark:text-slate-950'
                        : 'bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/40'
                    }`}
                  >
                    {badgeVal}
                  </span>
                )}
              </button>
            </React.Fragment>
          );
        })}
        {onOpenGuide && (
          <button
            type="button"
            id="sidebar-btn-feature-guide"
            onClick={() => {
              onOpenGuide();
              if (onCloseMobile) onCloseMobile();
            }}
            className="gis-nav-guide gis-nav-item w-full flex items-center px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors duration-150 min-h-[44px] lg:min-h-[38px] cursor-pointer text-[var(--gis-sidebar-text,#172c35)] hover:bg-[var(--gis-sidebar-surface,#f1f5f3)]"
            title="Cẩm nang hướng dẫn sử dụng các chức năng"
          >
            <div className="flex items-center gap-2 min-w-0">
              <BookOpen className="w-4 h-4 text-[var(--gis-sidebar-muted,#526170)] shrink-0" />
              <span className="gis-nav-item-label truncate">Hướng dẫn sử dụng</span>
            </div>
          </button>
        )}
      </nav>

      {/* Compact Officer Profile Card: mobile & tablet drawer only (desktop uses Header account popover). */}
      {isMobileDrawer && (
        <div
          id="account-card"
          className="gis-account-card p-3 mx-2.5 my-2 rounded-xl border border-[var(--gis-sidebar-border,#dce3e6)] bg-[var(--gis-sidebar-surface,#f1f5f3)] shrink-0 max-h-[42dvh] overflow-y-auto"
        >
          <div className="gis-account-header flex items-start justify-between gap-2">
            <div className="gis-account-details min-w-0">
              <span className={`gis-role-badge inline-block text-xs font-bold px-1.5 py-0.5 rounded border mb-1 ${roleInfo.bg}`}>
                {roleInfo.label}
              </span>
              <div id="officer-name" className="text-sm font-semibold text-[var(--gis-sidebar-text,#172c35)] leading-snug break-words">
                {displayName}
              </div>
              {displayPosition && (
                <div className="text-xs text-[var(--gis-sidebar-muted,#526170)] mt-0.5 break-words">{displayPosition}</div>
              )}
            </div>
          </div>

          {currentUser.badgeNumber && (
            <div className="gis-account-meta mt-2 pt-2 border-t border-[var(--gis-sidebar-border,#dce3e6)] flex items-center gap-1.5 text-xs">
              <span aria-hidden="true" className={`w-2 h-2 rounded-full shrink-0 ${roleInfo.indicator}`} />
              <span className="text-[var(--gis-sidebar-text,#172c35)] tabular-nums break-words">Số hiệu: {currentUser.badgeNumber}</span>
            </div>
          )}

          {(currentUser.assignedWard || currentUser.assignedHamlets?.length > 0) && (
            <div className="gis-sidebar-territory mt-2 text-xs text-[var(--gis-sidebar-muted,#526170)] flex items-start gap-1.5">
              <MapPin aria-hidden="true" className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <TerritorySummary ward={currentUser.assignedWard} hamlets={currentUser.assignedHamlets ?? []} />
            </div>
          )}

          <div className="mt-2.5 pt-2 border-t border-[var(--gis-sidebar-border,#dce3e6)] flex flex-wrap items-center justify-between gap-1.5">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
                className="min-h-[44px] px-2.5 rounded-lg border border-[var(--gis-sidebar-border,#dce3e6)] bg-[var(--gis-sidebar-background,#ffffff)] text-xs font-medium text-[var(--gis-sidebar-text,#172c35)] flex items-center gap-1.5 cursor-pointer"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun aria-hidden="true" className="w-3.5 h-3.5 text-amber-500" />
                    <span>Giao diện sáng</span>
                  </>
                ) : (
                  <>
                    <Moon aria-hidden="true" className="w-3.5 h-3.5" />
                    <span>Giao diện tối</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onSwitchAccount}
              className="min-h-[44px] px-2 rounded-lg text-xs font-semibold text-[var(--gis-primary,#1c4e3a)] dark:text-amber-300 hover:bg-[var(--gis-sidebar-background,#ffffff)] flex items-center gap-1 shrink-0 cursor-pointer"
              title="Chuyển tài khoản khác"
            >
              <RefreshCw aria-hidden="true" className="w-3.5 h-3.5" />
              <span>Đổi tài khoản</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Đăng xuất khỏi hệ thống"
              className="gis-account-logout min-h-[44px] px-2.5 rounded-lg text-xs font-semibold text-[var(--gis-error,#b42318)] dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors shrink-0 flex items-center gap-1.5 cursor-pointer"
              title="Đăng xuất khỏi hệ thống"
            >
              <LogOut aria-hidden="true" className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      )}

      {/* Footer: connection status */}
      <div className="gis-sidebar-footer px-3.5 py-2 border-t border-[var(--gis-sidebar-border,#dce3e6)] text-xs shrink-0">
        <span
          id="sidebar-status"
          title={
            backendStatus === 'online'
              ? 'Máy chủ trực tuyến'
              : backendStatus === 'offline'
                ? 'Mất kết nối máy chủ'
                : 'Đang kiểm tra máy chủ'
          }
          className={`flex items-center gap-1.5 font-semibold ${
            backendStatus === 'online' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-800 dark:text-amber-300'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full inline-block shrink-0 ${backendStatus === 'online' ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-amber-500 dark:bg-amber-400'}`}
          />
          <span className="gis-sidebar-footer-label">
            {backendStatus === 'online'
              ? 'Máy chủ trực tuyến'
              : backendStatus === 'offline'
                ? 'Mất kết nối máy chủ'
                : 'Đang kiểm tra máy chủ'}
          </span>
        </span>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar (>=1024px) */}
      {isOpenDesktop && (
        <aside
          id="gis-desktop-sidebar"
          className="hidden lg:flex w-60 h-full shrink-0 border-r border-[var(--gis-sidebar-border,#dce3e6)] overflow-hidden"
        >
          {renderSidebarContent(false)}
        </aside>
      )}

      {/* Mobile & Tablet Drawer (<1024px) */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Đóng menu điều hành"
            onClick={onCloseMobile}
            className="fixed inset-0 gis-modal-scrim transition-opacity animate-in fade-in duration-200"
          />

          {/* Drawer Panel */}
          <div className="gis-mobile-drawer relative w-72 max-w-[min(300px,85vw)] h-full z-10 animate-in slide-in-from-left duration-200">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
