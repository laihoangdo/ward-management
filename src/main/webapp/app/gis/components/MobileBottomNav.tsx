import React from 'react';
import { LayoutDashboard, Map, Users, UserCheck, Boxes, Menu } from 'lucide-react';
import type { NavigationTab } from '../types';

export interface MobileBottomNavProps {
  activeTab: NavigationTab;
  canOpenMenu: (id: NavigationTab) => boolean;
  isMobileSidebarOpen: boolean;
  onSelectTab: (tab: NavigationTab) => void;
  onOpenMenu: () => void;
}

/** Fixed 5-item bottom navigation bar on mobile (<768px). */
export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  canOpenMenu,
  isMobileSidebarOpen,
  onSelectTab,
  onOpenMenu,
}) => {
  const mobileMapTab: NavigationTab | null = canOpenMenu('field-3d-map') ? 'field-3d-map' : canOpenMenu('area-map') ? 'area-map' : null;
  const primaryMobileTabs: NavigationTab[] = ['overview', 'households', 'residents', ...(mobileMapTab ? [mobileMapTab] : [])];
  const isSecondaryTabActive = !primaryMobileTabs.includes(activeTab);
  const mobileNavBtn = (isActive: boolean) =>
    `flex flex-col items-center justify-center flex-1 py-1 px-0.5 rounded-lg transition-colors min-w-0 min-h-[44px] ${
      isActive
        ? 'text-[var(--gis-accent-text,#1c4e3a)] font-semibold bg-[var(--gis-selected,#e8f1ec)]'
        : 'text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)]'
    }`;

  return (
    <nav
      aria-label="Điều hướng nhanh trên thiết bị di động"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[var(--gis-surface,#ffffff)] border-t border-[var(--gis-border,#dce3e6)] px-1 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-0.5"
    >
      {canOpenMenu('overview') && (
        <button
          type="button"
          onClick={() => onSelectTab('overview')}
          aria-current={activeTab === 'overview' ? 'page' : undefined}
          className={mobileNavBtn(activeTab === 'overview')}
        >
          <LayoutDashboard aria-hidden="true" className="w-[18px] h-[18px] shrink-0" />
          <span className="text-[12px] tracking-tight whitespace-nowrap mt-0.5 leading-tight">Tổng quan</span>
        </button>
      )}

      {canOpenMenu('households') && (
        <button
          type="button"
          onClick={() => onSelectTab('households')}
          aria-current={activeTab === 'households' ? 'page' : undefined}
          className={mobileNavBtn(activeTab === 'households')}
        >
          <Users aria-hidden="true" className="w-[18px] h-[18px] shrink-0" />
          <span className="text-[12px] tracking-tight whitespace-nowrap mt-0.5 leading-tight">Hộ dân</span>
        </button>
      )}

      {mobileMapTab === 'field-3d-map' && (
        <button
          type="button"
          onClick={() => onSelectTab('field-3d-map')}
          aria-current={activeTab === 'field-3d-map' ? 'page' : undefined}
          className={mobileNavBtn(activeTab === 'field-3d-map')}
        >
          <Boxes aria-hidden="true" className="w-[18px] h-[18px] shrink-0" />
          <span className="text-[12px] tracking-tight whitespace-nowrap mt-0.5 leading-tight">Bản đồ 3D</span>
        </button>
      )}

      {mobileMapTab === 'area-map' && (
        <button
          type="button"
          onClick={() => onSelectTab('area-map')}
          aria-current={activeTab === 'area-map' ? 'page' : undefined}
          className={mobileNavBtn(activeTab === 'area-map')}
        >
          <Map aria-hidden="true" className="w-[18px] h-[18px] shrink-0" />
          <span className="text-[12px] tracking-tight whitespace-nowrap mt-0.5 leading-tight">Sơ đồ</span>
        </button>
      )}

      {canOpenMenu('residents') && (
        <button
          type="button"
          onClick={() => onSelectTab('residents')}
          aria-current={activeTab === 'residents' ? 'page' : undefined}
          className={mobileNavBtn(activeTab === 'residents')}
        >
          <UserCheck aria-hidden="true" className="w-[18px] h-[18px] shrink-0" />
          <span className="text-[12px] tracking-tight whitespace-nowrap mt-0.5 leading-tight">Nhân khẩu</span>
        </button>
      )}

      <button
        type="button"
        onClick={onOpenMenu}
        aria-expanded={isMobileSidebarOpen}
        aria-current={isSecondaryTabActive ? 'page' : undefined}
        className={mobileNavBtn(isSecondaryTabActive || isMobileSidebarOpen)}
      >
        <Menu aria-hidden="true" className="w-[18px] h-[18px] shrink-0" />
        <span className="text-[12px] tracking-tight whitespace-nowrap mt-0.5 leading-tight">Menu</span>
      </button>
    </nav>
  );
};
