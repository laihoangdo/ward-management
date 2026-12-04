import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense } from 'react';
import { useAppDispatch, useAppSelector } from 'app/config/store';
import { getSession } from 'app/shared/reducers/authentication';
import { logoutBackendSession } from './services/backendSession';
import './index.css';
import { RenewDocumentDialog } from './components/RenewDocumentDialog';
import { DocumentHistoryDialog } from './components/DocumentHistoryDialog';
import { DocumentCommand, saveLegalDocument } from './services/documentLifecycle';
import { matchesHouseholdSearch } from './utils/householdSearch';
import { collectRefreshFailures, loadOperationalData, OPERATIONAL_DATA_LABELS } from './utils/operationalData';
import { useDeferredOperationalData } from './utils/useDeferredOperationalData';
import { LayoutDashboard, Map, Users, UserCheck, Boxes, Menu } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { countExpiringDocuments } from './components/OverviewTab';
import { ServerOverviewTab } from './components/ServerOverviewTab';
import { fetchOverviewSummary, OverviewScope } from './services/overviewApi';
import { AreaMapTab } from './components/AreaMapTab';
import { TerritoryScopeBar } from './components/TerritoryScopeBar';
import { requiresFullOperationalData, showsGuideBanner, showsTerritoryBar } from './navigation/recordShellTabs';
import { unvisitedHandoff } from './navigation/unvisitedHandoff';
const FieldHouseMap = React.lazy(() => import('./components/FieldHouseMap'));
// Super-admin only and built on Three.js: lazy, so every other login skips the ~600 KB renderer.
const BaDiem3DMapEditor = React.lazy(() => import('./components/BaDiem3DMapEditor'));
const MapLibreAreaMap = React.lazy(() => import('./components/MapLibreAreaMap'));
const UnifiedRoster = React.lazy(() => import('../roster/RosterPage'));
const SubjectsTab = React.lazy(() => import('../subjects/SubjectsTab'));
const FacilitiesTab = React.lazy(() => import('../facilities/FacilitiesTab'));
const BoardingHousesTab = React.lazy(() => import('../boarding/BoardingHousesTab'));
const GuidanceTab = React.lazy(() => import('../guidance/GuidanceTab'));
import { DocumentsTab } from './components/DocumentsTab';
import { AreasTab } from './components/AreasTab';
import { LogsTab } from './components/LogsTab';
import { SettingsTab } from './components/SettingsTab';
import { HouseholdDetailModal } from './components/HouseholdDetailModal';
import { AddHouseholdModal } from './components/AddHouseholdModal';
import { WarningDetailModal } from './components/WarningDetailModal';
import { normalizeHousehold } from './utils/householdUtils';
import { canViewMapTab } from './utils/mapViewAccess';
import { useRouteQuery, RECORD_QUERY_KEYS } from './utils/useRouteQuery';
import { useIdleSessionTimeout } from './utils/useIdleSessionTimeout';
import { loadHouseholdDetail } from './services/householdBrowse';
import {
  createHouseholdInBackend,
  updateHouseholdInBackend,
  updateHouseholdNotesInBackend,
  updateHouseholdCoordinatesInBackend,
  deleteHouseholdInBackend,
  fetchAllDocumentRecords,
  savePatrolLogInBackend,
  fetchPatrolLogsFromBackend,
} from './services/householdApiService';

import {
  NavigationTab,
  HouseholdFacility,
  HouseholdCreateInput,
  DocumentRecord,
  OfficerProfile,
  DEFAULT_OFFICER,
  AuditLogEntry,
  AppUser,
  AllowedEmailEntry,
  DynamicMenuItemConfig,
  HcmAdminUnit,
  SecurityAlert,
} from './types';
import { DEFAULT_MENUS as INITIAL_DYNAMIC_MENUS } from './data/defaultMenus';
import { sendDocumentReminder, checkBackendHealth } from './services/householdRecordService';
import {
  subscribeUsers,
  subscribeAllowedEmails,
  subscribeDynamicMenus,
  subscribeHcmAdminUnits,
  subscribeSecurityAlerts,
  subscribeCurrentRbac,
  retryCurrentRbac,
  resetRbacEventSession,
  updateOwnAccount,
  logSecurityAlert,
} from './services/authService';
import { LoginScreen } from './components/LoginScreen';
import { SuperAdminHubTab } from './components/SuperAdminHubTab';
import { SuperAdminAccessGuard } from './components/SuperAdminAccessGuard';
import { SubAdminDelegationTab } from './components/SubAdminDelegationTab';
import { FeatureGuideModal, ActiveMenuGuideBanner } from './components/FeatureGuideModal';
import { bindHamletScope } from '../roster/hamletScope';

/** Menus temporarily hidden from navigation and direct URL access; code is kept for later reuse. */
const HIDDEN_MENU_IDS: NavigationTab[] = ['advanced-map'];
const SIDEBAR_OPEN_STORAGE_KEY = 'gis.sidebar.open';

function formatScopeLabel(user: AppUser): string {
  const hamlets = user.assignedHamlets ?? [];
  const ward = user.assignedWard?.trim();
  const unit = user.unit?.trim();
  if (hamlets.length === 1) return hamlets[0];
  if (hamlets.length > 1 && hamlets.length <= 3) return hamlets.join(', ');
  if (hamlets.length > 3) return ward ? `${ward} (${hamlets.length} ấp)` : `${hamlets.length} ấp được giao`;
  return ward || unit || '';
}

function formatAssignedTerritory(user: AppUser): string {
  const hamlets = (user.assignedHamlets ?? []).map(h => h.trim()).filter(Boolean);
  const ward = user.assignedWard?.trim() ?? '';
  if (hamlets.length === 0) return ward;
  if (hamlets.length > 3) return ward ? `${ward} (${hamlets.length} ấp)` : `${hamlets.length} ấp được giao`;
  const parts = [...hamlets];
  if (ward) {
    const normalizedWard = ward.normalize('NFC').toLowerCase();
    const alreadyIncludesWard = hamlets.some(h => h.normalize('NFC').toLowerCase().includes(normalizedWard));
    if (!alreadyIncludesWard) parts.push(ward);
  }
  return parts.join(', ');
}

interface MobileBottomNavProps {
  activeTab: NavigationTab;
  canOpenMenu: (id: NavigationTab) => boolean;
  isMobileSidebarOpen: boolean;
  onSelectTab: (tab: NavigationTab) => void;
  onOpenMenu: () => void;
}

/** Fixed 5-item bottom navigation bar on mobile (<768px). */
const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ activeTab, canOpenMenu, isMobileSidebarOpen, onSelectTab, onOpenMenu }) => {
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

export default function App() {
  const dispatch = useAppDispatch();
  const { account, isAuthenticated, sessionHasBeenFetched, errorMessage } = useAppSelector(state => state.authentication);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [policyError, setPolicyError] = useState('');
  useEffect(() => {
    if (!isAuthenticated) {
      setCurrentUser(null);
      return;
    }
    setCurrentUser(null);
    setPolicyError('');
    const stop = subscribeCurrentRbac(
      user => {
        setCurrentUser(user);
        setPolicyError('');
      },
      () => {
        setCurrentUser(null);
        setPolicyError('Không thể xác nhận quyền truy cập. Liên hệ quản trị đơn vị hoặc thử đăng nhập lại.');
      },
      () => {
        // Discard cached screens immediately when a rights/scope notification arrives.
        setCurrentUser(null);
        setPolicyError('');
      },
    );
    return () => {
      stop();
      resetRbacEventSession();
    };
  }, [isAuthenticated, account.login]);
  // During render, not in an effect: child screens fire their first scoped request in their own effects, which run first.
  if (currentUser)
    bindHamletScope({ login: account.login, username: currentUser.username, role: currentUser.role, hamletIds: currentUser.hamletIds });
  if (!sessionHasBeenFetched)
    return (
      <div role="status" className="p-8">
        Đang xác thực phiên đăng nhập...
      </div>
    );
  if (!isAuthenticated && /timeout|network|ECONN|502|503/i.test(errorMessage || ''))
    return (
      <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 p-6 text-center text-white">
        <h1 className="text-xl font-bold">Không thể kết nối máy chủ</h1>
        <p>Máy chủ chưa phản hồi yêu cầu xác thực. Vui lòng thử lại sau khi dịch vụ hoạt động.</p>
        <button type="button" className="rounded bg-blue-600 px-5 py-2 font-semibold" onClick={() => dispatch(getSession())}>
          Thử kết nối lại
        </button>
      </div>
    );
  if (!isAuthenticated) return <LoginScreen />;
  if (!currentUser)
    return (
      <div role="alert" className="p-8">
        {policyError || 'Đang tải quyền truy cập từ máy chủ...'}
        {policyError && (
          <button type="button" className="ml-3 rounded border px-3 py-2" onClick={retryCurrentRbac}>
            Thử tải lại quyền
          </button>
        )}
      </div>
    );
  return <AuthenticatedDashboard key={`${currentUser.id}:${currentUser.version}:${currentUser.role}`} currentUser={currentUser} />;
}

function AuthenticatedDashboard({ currentUser }: { currentUser: AppUser }) {
  const { params: routeParams, updateQuery } = useRouteQuery();
  const [usersList, setUsersList] = useState<AppUser[]>([]);
  const [allowedEmails, setAllowedEmails] = useState<AllowedEmailEntry[]>([]);
  const [dynamicMenus, setDynamicMenus] = useState<DynamicMenuItemConfig[]>([]);

  // Supplement default system menus when the database has not yet been synchronized.
  const effectiveDynamicMenus = useMemo(() => {
    const list = [...dynamicMenus];
    INITIAL_DYNAMIC_MENUS.forEach(def => {
      const existingIdx = list.findIndex(m => m.id === def.id);
      if (existingIdx === -1) {
        list.push(def);
      }
    });
    return list;
  }, [dynamicMenus]);

  const canOpenMenu = (id: NavigationTab) =>
    !HIDDEN_MENU_IDS.includes(id) &&
    effectiveDynamicMenus.some(
      menu =>
        menu.id === id &&
        canViewMapTab(currentUser, id) &&
        menu.visibleRoles.includes(currentUser.role) &&
        (currentUser.role === 'superadmin' ||
          !menu.requiredPermission ||
          currentUser.subAdminPermissions?.[menu.requiredPermission] === true),
    );

  const [hcmUnits, setHcmUnits] = useState<HcmAdminUnit[]>([]);
  const [securityAlerts, setSecurityAlerts] = useState<SecurityAlert[]>([]);

  const requestedTab = (routeParams.get('tab') || 'overview') as NavigationTab;
  // A refused menu always falls back to Tổng quan when allowed, so the destination does not depend on menu order.
  const activeTab = canOpenMenu(requestedTab)
    ? requestedTab
    : canOpenMenu('overview')
      ? 'overview'
      : (effectiveDynamicMenus.find(menu => canOpenMenu(menu.id))?.id ?? 'overview');
  const [deniedMenu, setDeniedMenu] = useState<string | null>(null);
  const setActiveTab = (tab: NavigationTab) => {
    if (canOpenMenu(tab)) {
      setDeniedMenu(null);
      updateQuery({ tab, ...RECORD_QUERY_KEYS, page: null, section: null, rosterTab: null });
    }
  };
  useEffect(() => {
    if (requestedTab === activeTab) return;
    // Say why the link did not open instead of switching screens silently.
    const known = effectiveDynamicMenus.find(menu => menu.id === requestedTab);
    if (known && !HIDDEN_MENU_IDS.includes(requestedTab)) setDeniedMenu(known.label);
    updateQuery({ tab: activeTab, ...RECORD_QUERY_KEYS, page: null, section: null, rosterTab: null }, true);
  }, [requestedTab, activeTab, updateQuery, effectiveDynamicMenus]);
  const activeMenuLabel = effectiveDynamicMenus.find(menu => menu.id === activeTab)?.label;
  const [households, setHouseholds] = useState<HouseholdFacility[]>([]);
  const [hasCompleteHouseholds, setHasCompleteHouseholds] = useState(false);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [documentsLoaded, setDocumentsLoaded] = useState(false);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentsError, setDocumentsError] = useState('');
  const documentsLoadedRef = useRef(false);
  const documentsRequestRef = useRef<Promise<DocumentRecord[] | null> | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const [officer, setOfficer] = useState<OfficerProfile>(DEFAULT_OFFICER);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  useEffect(() => {
    if (activeTab !== 'logs' || !currentUser) return;
    let active = true;
    void (async () => {
      if (!active) return;
      try {
        const logs = await fetchPatrolLogsFromBackend();
        if (active) {
          setAuditLogs(logs);
          setDataErrors(errors => errors.filter(label => label !== OPERATIONAL_DATA_LABELS[2]));
        }
      } catch {
        if (active) setDataErrors(errors => [...new Set([...errors, OPERATIONAL_DATA_LABELS[2]])]);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeTab, currentUser?.id]);
  const [renewingDocument, setRenewingDocument] = useState<DocumentRecord | null>(null);
  const [creatingDocument, setCreatingDocument] = useState(false);
  const [historyDocument, setHistoryDocument] = useState<DocumentRecord | null>(null);
  const [dataErrors, setDataErrors] = useState<string[]>([]);
  const [, setLastUpdated] = useState<Date | null>(null);
  const [documentFilter, setDocumentFilter] = useState<'all' | 'expiring_soon' | 'expired' | 'valid'>('all');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [householdListVersion, setHouseholdListVersion] = useState(0);
  const [overviewVersion, setOverviewVersion] = useState(0);
  const [overviewScope, setOverviewScope] = useState<OverviewScope>();
  const handleOverviewScope = useCallback((scope: OverviewScope) => {
    setOverviewScope(scope);
    setLastUpdated(new Date());
    setDataErrors(errors => errors.filter(label => label !== 'Thống kê địa bàn'));
  }, []);
  useEffect(() => {
    setOverviewVersion(version => version + 1);
  }, [households]);
  // Connection & Backend status
  const [backendStatus, setBackendStatus] = useState<'checking' | 'online' | 'offline'>('checking');

  // Mobile sidebar drawer & persisted desktop sidebar state
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_OPEN_STORAGE_KEY);
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch {
      // ignore storage errors
    }
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_OPEN_STORAGE_KEY, String(isDesktopSidebarOpen));
    } catch {
      // ignore storage errors
    }
  }, [isDesktopSidebarOpen]);

  // Search filter
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [selectedHousehold, setSelectedHousehold] = useState<HouseholdFacility | null>(null);
  // "Chỉ đường" from a household record on the 3D field map; the nonce restarts routing for the same household.
  const [routeTarget, setRouteTarget] = useState<{ householdId: string; nonce: number } | null>(null);
  const [householdRouteError, setHouseholdRouteError] = useState('');
  const [householdRouteLoading, setHouseholdRouteLoading] = useState(false);
  const gisHouseholdId = routeParams.get('gisHousehold');
  const openHousehold = (household: HouseholdFacility) => updateQuery({ ...RECORD_QUERY_KEYS, gisHousehold: household.id });
  useEffect(() => {
    const controller = new AbortController();
    setSelectedHousehold(null);
    setHouseholdRouteError('');
    setHouseholdRouteLoading(false);
    if (!gisHouseholdId || requestedTab !== activeTab) return () => controller.abort();
    if (!/^\d+$/.test(gisHouseholdId)) {
      setHouseholdRouteError('Mã hộ trên URL không hợp lệ.');
      return () => controller.abort();
    }
    setHouseholdRouteLoading(true);
    void loadHouseholdDetail(gisHouseholdId, controller.signal)
      .then(household => {
        if (!controller.signal.aborted) setSelectedHousehold(household);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setHouseholdRouteError('Không mở được hồ sơ hộ. Hồ sơ không tồn tại hoặc bạn không có quyền truy cập.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setHouseholdRouteLoading(false);
      });
    return () => controller.abort();
  }, [gisHouseholdId, activeTab, requestedTab, currentUser.id, currentUser.version]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedMapCoordinates, setSelectedMapCoordinates] = useState<[number, number] | null>(null);
  const [isWarningModalOpen, setIsWarningModalOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  useEffect(() => {
    setSelectedHousehold(null);
    setIsAddModalOpen(false);
    setSelectedMapCoordinates(null);
  }, [currentUser.id, currentUser.version]);

  // Fullscreen map mode for Advanced Map
  const [isMapFullscreen, setIsMapFullscreen] = useState(false);
  useEffect(() => {
    setIsMapFullscreen(false);
    setIsAddModalOpen(false);
    setIsWarningModalOpen(false);
    setSelectedMapCoordinates(null);
  }, [activeTab]);

  // Toggle map fullscreen safely via pure viewport mode (no browser gesture restrictions)
  const handleToggleMapFullscreen = () => {
    setIsMapFullscreen(prev => !prev);
  };

  // Hide outer JHipster elements and remove padding during map fullscreen if present
  useEffect(() => {
    const appHeader = document.getElementById('app-header');
    const appContainer = document.querySelector('.app-container') as HTMLElement | null;
    const viewContainer = document.querySelector('#app-view-container') as HTMLElement | null;
    const jhCard = document.querySelector('.jh-card') as HTMLElement | null;

    if (isMapFullscreen) {
      if (appHeader) appHeader.style.display = 'none';
      if (appContainer) {
        appContainer.style.paddingTop = '0px';
        appContainer.style.height = '100vh';
      }
      if (viewContainer) {
        viewContainer.style.padding = '0px';
        viewContainer.style.height = '100vh';
        viewContainer.style.maxWidth = '100vw';
      }
      if (jhCard) {
        jhCard.style.padding = '0px';
        jhCard.style.border = 'none';
        jhCard.style.boxShadow = 'none';
        jhCard.style.borderRadius = '0px';
      }
    } else {
      if (appHeader) appHeader.style.display = '';
      if (appContainer) {
        appContainer.style.paddingTop = '';
        appContainer.style.height = '';
      }
      if (viewContainer) {
        viewContainer.style.padding = '';
        viewContainer.style.height = '';
        viewContainer.style.maxWidth = '';
      }
      if (jhCard) {
        jhCard.style.padding = '';
        jhCard.style.border = '';
        jhCard.style.boxShadow = '';
        jhCard.style.borderRadius = '';
      }
    }
  }, [isMapFullscreen]);

  // Exit fullscreen on Esc key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isMapFullscreen) {
        handleToggleMapFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMapFullscreen]);

  // Toast / notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Dark/Light Theme state with localStorage persistence & system preference fallback
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const savedTheme = localStorage.getItem('app_theme');
      if (savedTheme === 'dark' || savedTheme === 'light') {
        return savedTheme;
      }
      if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch {
      // ignore storage errors
    }
    return 'light';
  });

  // Apply 'dark' class to root html element and persist preference
  useEffect(() => {
    try {
      if (theme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      localStorage.setItem('app_theme', theme);
    } catch (e) {
      console.warn('Could not persist theme:', e);
    }
  }, [theme]);

  // The theme belongs to the dashboard shell only: pages outside it (roster route, JHipster pages) have no dark styles.
  useEffect(() => () => document.documentElement.classList.remove('dark'), []);

  const handleToggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    showToast(nextTheme === 'dark' ? 'Đã bật Chế độ Tối (Dark Mode) - Dịu mắt khi thiếu sáng' : 'Đã bật Chế độ Sáng (Light Mode)');
  };

  const handleSetTheme = (newTheme: 'light' | 'dark') => {
    setTheme(newTheme);
    showToast(newTheme === 'dark' ? 'Đã bật Chế độ Tối (Dark Mode) - Dịu mắt khi thiếu sáng' : 'Đã bật Chế độ Sáng (Light Mode)');
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // Check the backend connection on app load
  useEffect(() => {
    const onRbacError = (event: Event) => showToast((event as CustomEvent<string>).detail);
    window.addEventListener('rbac-error', onRbacError);
    const unsubscribeHouseholds: () => void = () => {};
    const unsubscribeDocuments: () => void = () => {};
    const unsubscribeOfficer: () => void = () => {};
    const unsubscribeAuditLogs: () => void = () => {};

    let cancelled = false;
    const refreshHealth = async () => {
      const result = await checkBackendHealth();
      if (!cancelled) {
        setBackendStatus(result.status === 'ok' ? 'online' : 'offline');
      }
    };
    void refreshHealth();
    const healthTimer = window.setInterval(refreshHealth, 30000);

    // 5. Attach real-time listeners for RBAC, Menus, Units, and Security Alerts
    const unsubUsers = ['superadmin', 'admin', 'sub-admin'].includes(currentUser.role)
      ? subscribeUsers(users => {
          setUsersList(users);
        })
      : () => {};
    const unsubEmails =
      currentUser.role === 'superadmin'
        ? subscribeAllowedEmails(emails => {
            setAllowedEmails(emails);
          })
        : () => {};
    const unsubMenus = subscribeDynamicMenus(menus => {
      setDynamicMenus(menus);
    });
    const unsubUnits =
      currentUser.role === 'superadmin'
        ? subscribeHcmAdminUnits(units => {
            setHcmUnits(units);
          })
        : () => {};
    const unsubAlerts =
      currentUser.role === 'superadmin'
        ? subscribeSecurityAlerts(alerts => {
            if (alerts) setSecurityAlerts(alerts);
          })
        : () => {};

    return () => {
      cancelled = true;
      window.removeEventListener('rbac-error', onRbacError);
      window.clearInterval(healthTimer);
      unsubscribeHouseholds();
      unsubscribeDocuments();
      unsubscribeOfficer();
      unsubscribeAuditLogs();
      unsubUsers();
      unsubEmails();
      unsubMenus();
      unsubUnits();
      unsubAlerts();
    };
  }, []);

  // Synchronize officer profile card with current logged-in user
  useEffect(() => {
    if (currentUser) {
      setOfficer(prev => ({
        ...prev,
        officerName: currentUser.fullName,
        rank: currentUser.rank,
        unit: currentUser.unit,
        badgeNumber: currentUser.badgeNumber,
        username: currentUser.username,
        permissions: currentUser.position,
        phone: currentUser.phone || '',
        assignedHamlets: currentUser.assignedHamlets ?? [],
        isOnline: true,
        assignedArea: `${currentUser.assignedWard || ''}${
          currentUser.assignedHamlets && currentUser.assignedHamlets.length > 0 ? ` (${currentUser.assignedHamlets.join(', ')})` : ''
        }`,
      }));
    }
  }, [currentUser]);

  // Session actions
  const handleLogout = async () => {
    try {
      await logoutBackendSession();
    } catch {
      showToast('Không thể đăng xuất trên máy chủ. Vui lòng thử lại.');
    }
  };
  const handleSwitchAccount = handleLogout;
  // Sign an unattended console out before the 15-minute server session expires.
  const idleSession = useIdleSessionTimeout(handleLogout);

  // Helper date-time and integrity hash generators for audit logs
  const formatDateTime = (d: Date): string => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  // Record audit log helper with PostgreSQL Backend Persistence
  const recordAuditLog = async (log: AuditLogEntry) => {
    // 2. Lưu trực tiếp vào PostgreSQL backend (/api/patrol-logs)
    try {
      const saved = await savePatrolLogInBackend(log);
      if (saved) {
        setAuditLogs(prev => [saved, ...prev]);
      } else {
        showToast('Máy chủ chưa xác nhận lưu nhật ký. Vui lòng kiểm tra lại.');
        return false;
      }
    } catch (err) {
      console.warn('Lỗi lưu nhật ký backend:', err);
      showToast('Không thể lưu nhật ký kiểm tra. Vui lòng thử lại.');
      return false;
    }

    return true;
  };

  const handleAddManualLog = async (partial: Partial<AuditLogEntry>) => {
    const now = new Date();
    const newLog: AuditLogEntry = {
      id: `LOG-MAN-${Date.now()}`,
      timestamp: formatDateTime(now),
      createdAt: Date.now(),
      actionType: partial.actionType || 'profile_update',
      actionLabel: partial.actionLabel || 'Tuần tra thực địa',
      officerName: currentUser.fullName || '',
      officerBadge: currentUser.badgeNumber || '',
      targetType: partial.targetType || 'household',
      targetCode: partial.targetCode,
      targetTitle: partial.targetTitle || 'Địa bàn Xã Bà Điểm',
      details: partial.details || 'Ghi nhận tuần tra thực địa',
      ipAddress: undefined,
      deviceInfo: 'Tablet tuần tra chuyên dụng CSKV #01',
      integrityHash: undefined,
      status: partial.status || 'info',
    };
    const saved = await recordAuditLog(newLog);
    if (saved) showToast('Đã lưu nhật ký tuần tra thực địa vào cơ sở dữ liệu PostgreSQL.');
    return saved;
  };

  // Handlers with Backend PostgreSQL Persistence & Audit Logging
  const handleUpdateNotes = async (id: string, notes: string) => {
    const target = households.find(h => h.id === id) ?? (selectedHousehold?.id === id ? selectedHousehold : undefined);
    const today = new Date().toLocaleDateString('vi-VN');
    try {
      await updateHouseholdNotesInBackend(id, notes);
      setHouseholds(prev => prev.map(h => (h.id === id ? { ...h, notes, lastCheckedDate: today } : h)));
      setSelectedHousehold(prev => (prev?.id === id ? { ...prev, notes, lastCheckedDate: today } : prev));
      showToast('Đã lưu ghi chú kiểm tra vào cơ sở dữ liệu PostgreSQL.');
    } catch (err) {
      console.error('Lỗi khi lưu ghi chú backend:', err);
      showToast('Không thể lưu ghi chú. Nội dung nhập được giữ lại để thử lại.');
      throw err;
    }

    // Record audit log for profile / inspection update
    const noteLog: AuditLogEntry = {
      id: `LOG-NOTE-${Date.now()}`,
      timestamp: formatDateTime(new Date()),
      createdAt: Date.now(),
      actionType: 'profile_update',
      actionLabel: 'Cập nhật hồ sơ kiểm tra',
      officerName: currentUser?.fullName || officer.officerName || 'Cán bộ CSKV',
      officerBadge: currentUser?.badgeNumber || officer.badgeNumber || 'CSKV',
      targetType: 'household',
      targetId: id,
      targetCode: target?.code,
      targetTitle: target ? `${target.houseNumber} ${target.street} (${target.ownerName})` : id,
      details: `Cập nhật kết quả kiểm tra thực địa định kỳ: "${notes}"`,
      previousValue: target?.notes || 'Chưa có ghi chú',
      newValue: notes,
      ipAddress: undefined,
      deviceInfo: 'Tablet tuần tra chuyên dụng CSKV #01',
      integrityHash: undefined,
      status: 'success',
    };
    recordAuditLog(noteLog);
  };

  const handleUpdateHouseholdFull = async (updated: HouseholdFacility) => {
    try {
      const persisted = await updateHouseholdInBackend(updated);
      // These presentation/capture fields are held outside the household API.
      const saved = { ...persisted, gridPosition: updated.gridPosition, inspectionPhotos: updated.inspectionPhotos };
      setHouseholds(prev => prev.map(h => (h.id === saved.id ? saved : h)));
      setSelectedHousehold(prev => (prev?.id === saved.id ? saved : prev));
      showToast(`Đã cập nhật hộ ${updated.code} vào PostgreSQL thành công!`);
    } catch (err) {
      console.error('Lỗi khi lưu cập nhật vào PostgreSQL:', err);
      showToast('Chưa lưu đầy đủ hồ sơ. Kiểm tra lại dữ liệu trước khi thử lại.');
      throw err;
    }

    // Audit log
    const log: AuditLogEntry = {
      id: `LOG-RES-${Date.now()}`,
      timestamp: formatDateTime(new Date()),
      createdAt: Date.now(),
      actionType: 'profile_update',
      actionLabel: 'Cập nhật nhân khẩu hộ',
      officerName: currentUser.fullName || '',
      officerBadge: currentUser.badgeNumber || '',
      targetType: 'household',
      targetId: updated.id,
      targetCode: updated.code,
      targetTitle: `${updated.houseNumber} ${updated.street} (${updated.ownerName})`,
      details: `Cập nhật danh sách nhân khẩu: ${updated.residentsList?.length || updated.residentsCount} người.`,
      newValue: `Nhân khẩu: ${updated.residentsCount} (Nam: ${updated.maleCount}, Nữ: ${updated.femaleCount})`,
      ipAddress: undefined,
      deviceInfo: 'Thiết bị quản lý nhân khẩu CSKV',
      integrityHash: undefined,
      status: 'success',
    };
    recordAuditLog(log);
  };

  const handleDeleteHousehold = async (id: string | number) => {
    const idStr = String(id);
    const target = households.find(h => h.id === idStr) ?? (selectedHousehold?.id === idStr ? selectedHousehold : undefined);

    // Optimistic UI update
    setHouseholds(prev => prev.filter(h => h.id !== idStr));
    if (selectedHousehold && selectedHousehold.id === idStr) {
      setSelectedHousehold(null);
      updateQuery({ gisHousehold: null }, true);
    }

    try {
      await deleteHouseholdInBackend(id);
      showToast(`Đã xóa hộ ${target?.code || idStr} khỏi PostgreSQL thành công.`);
    } catch (err) {
      console.error('Lỗi khi xóa hộ trong backend:', err);
      showToast('Lỗi khi xóa hộ dân khỏi cơ sở dữ liệu.');
    }

    // Audit log
    const delLog: AuditLogEntry = {
      id: `LOG-DEL-${Date.now()}`,
      timestamp: formatDateTime(new Date()),
      createdAt: Date.now(),
      actionType: 'system',
      actionLabel: 'Xóa hộ dân',
      officerName: currentUser.fullName || '',
      officerBadge: currentUser.badgeNumber || '',
      targetType: 'household',
      targetId: idStr,
      targetCode: target?.code,
      targetTitle: target ? `${target.houseNumber} ${target.street} (${target.ownerName})` : idStr,
      details: `Xóa hộ dân ${target?.ownerName || idStr} khỏi cơ sở dữ liệu quản lý.`,
      ipAddress: undefined,
      deviceInfo: 'Thiết bị quản lý CSKV',
      integrityHash: undefined,
      status: 'warning',
    };
    recordAuditLog(delLog);
  };

  const handleUpdateCoordinates = async (updates: { id: string; coordinates: [number, number] }[]) => {
    // RBAC Check for Officer
    if (currentUser?.role !== 'superadmin' && currentUser.subAdminPermissions?.canEditCoordinates !== true) {
      showToast('Thẩm quyền bị khóa: Bạn chưa được Công an phụ trách phân quyền nắn chỉnh tọa độ.');
      logSecurityAlert({
        level: 'warning',
        title: 'Cố gắng sửa đổi tọa độ ngoài thẩm quyền',
        description: `Tài khoản ${currentUser.fullName} (${currentUser.badgeNumber}) đã thử nắn chỉnh tọa độ mà chưa có quyền canEditCoordinates.`,
        sourceIp: '',
        actorId: currentUser.id,
        actorName: currentUser.fullName,
      }).catch(console.warn);
      return;
    }

    // 1. Optimistic UI update
    setHouseholds(prev =>
      prev.map(h => {
        const item = updates.find(u => u.id === h.id);
        if (item) {
          return { ...h, coordinates: item.coordinates, coordinatesEstimated: false };
        }
        return h;
      }),
    );

    if (selectedHousehold) {
      const item = updates.find(u => u.id === selectedHousehold.id);
      if (item) {
        setSelectedHousehold(prev => (prev ? { ...prev, coordinates: item.coordinates, coordinatesEstimated: false } : null));
      }
    }

    // 2. Persist to PostgreSQL Backend
    try {
      await updateHouseholdCoordinatesInBackend(updates);
      showToast(`Đã lưu thành công tọa độ mới cho ${updates.length} điểm nhà vào PostgreSQL!`);
    } catch (err) {
      console.error('Lỗi khi lưu tọa độ PostgreSQL:', err);
      setHouseholds(prev =>
        prev.map(h => households.find(original => original.id === h.id && updates.some(update => update.id === h.id)) ?? h),
      );
      showToast('Không lưu được tọa độ vào PostgreSQL. Vui lòng thử lại.');
      throw err;
    }

    // Record audit log for coordinate change
    const targetHouses = households.filter(h => updates.some(u => u.id === h.id));
    const targetTitles = targetHouses.map(h => `${h.houseNumber} ${h.street}`).join(', ') || `${updates.length} điểm nhà`;
    const geoLog: AuditLogEntry = {
      id: `LOG-GEO-${Date.now()}`,
      timestamp: formatDateTime(new Date()),
      createdAt: Date.now(),
      actionType: 'coordinate_update',
      actionLabel: 'Chỉnh sửa tọa độ GPS',
      officerName: currentUser.fullName || '',
      officerBadge: currentUser.badgeNumber || '',
      targetType: 'household',
      targetCode: targetHouses[0]?.code,
      targetTitle: targetTitles,
      details: `Hiệu chỉnh mốc tọa độ thực địa cho ${updates.length} vị trí nhà tại Xã Bà Điểm (${targetTitles}).`,
      previousValue: 'Tọa độ ước lượng ban đầu',
      newValue: updates.map(u => `[${u.coordinates.map(c => c.toFixed(5)).join(', ')}]`).join('; '),
      ipAddress: undefined,
      deviceInfo: 'Tablet tuần tra chuyên dụng CSKV #01',
      integrityHash: undefined,
      status: 'success',
    };
    recordAuditLog(geoLog);
  };

  const handleAddHousehold = async (newH: HouseholdCreateInput) => {
    // RBAC Check for Officer
    if (currentUser?.role !== 'superadmin' && currentUser?.subAdminPermissions?.canAddHouseholds !== true) {
      showToast('Thẩm quyền bị khóa: Bạn chưa được Công an phụ trách phân quyền đăng ký hộ dân mới.');
      return false;
    }

    try {
      const created = await createHouseholdInBackend(newH);
      setHouseholds(prev => [normalizeHousehold(created), ...prev]);
      showToast(`Đã thêm số nhà ${created.houseNumber} (${created.hamlet}) vào PostgreSQL thành công!`);
    } catch (err) {
      console.error('Lỗi khi thêm vào PostgreSQL:', err);
      showToast('Không thể lưu hộ dân vào cơ sở dữ liệu. Vui lòng kiểm tra thông tin và thử lại.');
      return false;
    }

    // Record audit log for adding new household
    const addLog: AuditLogEntry = {
      id: `LOG-ADD-${Date.now()}`,
      timestamp: formatDateTime(new Date()),
      createdAt: Date.now(),
      actionType: 'household_add',
      actionLabel: 'Đăng ký hộ dân mới',
      officerName: currentUser.fullName || '',
      officerBadge: currentUser.badgeNumber || '',
      targetType: 'household',
      targetId: newH.id,
      targetCode: newH.code,
      targetTitle: `${newH.houseNumber} ${newH.street} (${newH.ownerName})`,
      details: `Lập hồ sơ quản lý cư trú mới cho hộ ${newH.ownerName}, ${newH.residentsCount} nhân khẩu tại ${newH.hamlet}, Xã Bà Điểm.`,
      newValue: `Mã hồ sơ: ${newH.code}, Số nhà: ${newH.houseNumber} ${newH.street}`,
      ipAddress: undefined,
      deviceInfo: 'Máy trạm CSKV Bà Điểm',
      integrityHash: undefined,
      status: 'success',
    };
    recordAuditLog(addLog);
    return true;
  };

  const handleRenewDocument = (docId: string) => {
    if (currentUser.role !== 'superadmin' && currentUser.subAdminPermissions?.canRenewDocs !== true) {
      showToast('Chưa được cấp quyền gia hạn hồ sơ');
      return;
    }
    const record = documents.find(document => document.id === docId);
    if (record) setRenewingDocument(record);
  };
  const saveDocumentRenewal = async (command: DocumentCommand) => {
    await saveLegalDocument(creatingDocument ? null : renewingDocument!.id, command);
    try {
      const freshDocuments = await fetchAllDocumentRecords();
      documentsLoadedRef.current = true;
      setDocuments(freshDocuments);
      setDocumentsLoaded(true);
      setDocumentsError('');
    } catch {
      showToast('Đã lưu hồ sơ, nhưng chưa tải lại được danh sách. Vui lòng cập nhật dữ liệu.');
      return;
    }
    showToast('Đã lưu hồ sơ và lịch sử thay đổi.');
  };

  const handleSendReminder = async (docId: string) => {
    try {
      await sendDocumentReminder(docId);
      showToast('Đã lưu yêu cầu nhắc nhở; đang chờ gửi');
    } catch {
      showToast('Không thể lưu yêu cầu nhắc nhở');
    }
  };

  const canViewSecurityAlerts = currentUser.role === 'superadmin';
  const canAccessDocuments = canOpenMenu('documents');

  const loadDocumentsCached = useCallback(
    (force = false) => {
      if (!canAccessDocuments) return Promise.resolve<DocumentRecord[] | null>(null);
      if (!force && documentsLoadedRef.current) return Promise.resolve<DocumentRecord[] | null>(null);
      if (documentsRequestRef.current) return documentsRequestRef.current;
      setDocumentsLoading(true);
      setDocumentsError('');
      const request = fetchAllDocumentRecords()
        .then(records => {
          if (mountedRef.current) {
            documentsLoadedRef.current = true;
            setDocuments(records);
            setDocumentsLoaded(true);
            setDocumentsError('');
            setDataErrors(errors => errors.filter(label => label !== OPERATIONAL_DATA_LABELS[1] && label !== 'Giấy tờ & ANTT'));
          }
          return records;
        })
        .catch(() => {
          if (mountedRef.current) {
            setDocumentsError('Chưa tải được hồ sơ giấy tờ sắp hết hạn.');
          }
          return null;
        })
        .finally(() => {
          documentsRequestRef.current = null;
          if (mountedRef.current) setDocumentsLoading(false);
        });
      documentsRequestRef.current = request;
      return request;
    },
    [canAccessDocuments],
  );

  useEffect(() => {
    if (!canAccessDocuments || backendStatus === 'offline') return;
    if (activeTab !== 'overview' && activeTab !== 'documents' && !isWarningModalOpen) return;
    if (documentsLoaded) return;
    void loadDocumentsCached();
  }, [activeTab, isWarningModalOpen, canAccessDocuments, backendStatus, documentsLoaded, loadDocumentsCached]);

  const applyOperationalData = (results: Awaited<ReturnType<typeof loadOperationalData>>) => {
    const [householdResult, documentResult, logResult, alertResult] = results;
    if (householdResult.status === 'fulfilled') {
      setHouseholds(householdResult.value);
      setHasCompleteHouseholds(true);
    }
    if (documentResult.status === 'fulfilled' && documentResult.value !== null) {
      documentsLoadedRef.current = true;
      setDocuments(documentResult.value);
      setDocumentsLoaded(true);
      setDocumentsError('');
    }
    if (logResult.status === 'fulfilled') setAuditLogs(logResult.value);
    if (canViewSecurityAlerts && alertResult.status === 'fulfilled') {
      setSecurityAlerts(alertResult.value);
    } else if (!canViewSecurityAlerts) {
      setSecurityAlerts([]);
    }
    const failed = results.flatMap((result, index) => (result.status === 'rejected' ? [OPERATIONAL_DATA_LABELS[index]] : []));
    setDataErrors(failed);
    if (!failed.length) setLastUpdated(new Date());
    return failed;
  };

  // Overview/list/documents and self-fetching tabs use bounded or dedicated APIs; map/logs screens still require complete datasets.
  const needsFullData = requiresFullOperationalData(activeTab, isWarningModalOpen);
  const { load: ensureFullData } = useDeferredOperationalData(needsFullData, applyOperationalData, setIsLoading, {
    includeSecurityAlerts: canViewSecurityAlerts,
    includeDocuments: canAccessDocuments && !documentsLoaded && !documentsLoading,
  });
  const householdWarningCount = hasCompleteHouseholds
    ? households.filter(h => h.status === 'warning').length
    : (overviewScope?.warnings ?? 0);
  const expiringDocumentCount = canAccessDocuments ? countExpiringDocuments(documents) : 0;
  const unresolvedSecurityCount = canViewSecurityAlerts ? securityAlerts.filter(a => !a.resolved).length : 0;
  const warningCount = householdWarningCount + expiringDocumentCount + unresolvedSecurityCount;

  useEffect(() => {
    if (activeTab !== 'households') return;
    const controller = new AbortController();
    void fetchOverviewSummary('', 0, 10, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) {
          setOverviewScope(data.scope);
          setDataErrors(errors => errors.filter(label => label !== 'Thống kê địa bàn'));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setDataErrors(errors => [...new Set([...errors, 'Thống kê địa bàn'])]);
      });
    return () => controller.abort();
  }, [activeTab, households, householdListVersion]);

  const handleRefresh = async () => {
    if (activeTab === 'overview' && !isWarningModalOpen) {
      setOverviewVersion(version => version + 1);
      if (canAccessDocuments && backendStatus !== 'offline') {
        void loadDocumentsCached(true);
      }
      return;
    }
    if (activeTab === 'documents' && !isWarningModalOpen) {
      if (canAccessDocuments) {
        const refreshed = await loadDocumentsCached(true);
        showToast(refreshed ? 'Đã cập nhật danh sách hồ sơ giấy tờ.' : 'Chưa tải được hồ sơ giấy tờ. Vui lòng thử lại.');
      }
      return;
    }
    if (activeTab === 'households' || activeTab === 'residents') {
      setHouseholdListVersion(version => version + 1);
      return;
    }
    if (isLoading) return;
    setIsLoading(true);
    const hadCachedDocuments = documentsLoadedRef.current;
    try {
      const [results, refreshedDocs] = await Promise.all([
        ensureFullData(),
        hadCachedDocuments && canAccessDocuments ? loadDocumentsCached(true) : Promise.resolve<DocumentRecord[] | null>([]),
      ]);
      const docsFailed = hadCachedDocuments && canAccessDocuments && refreshedDocs === null;
      const failed = collectRefreshFailures(results, docsFailed);
      if (docsFailed) {
        setDataErrors(errors => [...new Set([...errors, 'Giấy tờ & ANTT'])]);
      }
      showToast(
        failed.length
          ? `Một số dữ liệu chưa cập nhật (${failed.join(', ')}). Xem thông báo để thử lại.`
          : 'Đã cập nhật đầy đủ dữ liệu địa bàn.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateOfficer = async (updated: Partial<OfficerProfile>) => {
    try {
      const user = await updateOwnAccount(updated.officerName ?? currentUser?.fullName ?? '', updated.rank ?? currentUser?.rank ?? '');
      setOfficer(prev => ({ ...prev, officerName: user.fullName, rank: user.rank }));
      showToast('Đã lưu thông tin tài khoản vào database.');
    } catch (error) {
      showToast('Không thể lưu thông tin tài khoản. Vui lòng thử lại.');
      throw error;
    }

    // Record audit log for officer profile update
    const offLog: AuditLogEntry = {
      id: `LOG-OFF-${Date.now()}`,
      timestamp: formatDateTime(new Date()),
      createdAt: Date.now(),
      actionType: 'officer_update',
      actionLabel: 'Cập nhật tài khoản CSKV',
      officerName: updated.officerName || officer.officerName,
      officerBadge: updated.badgeNumber || officer.badgeNumber,
      targetType: 'officer',
      targetTitle: updated.officerName || officer.officerName,
      details: `Cập nhật thông tin hồ sơ cán bộ phụ trách địa bàn (${updated.rank || officer.rank})`,
      ipAddress: undefined,
      deviceInfo: 'Máy trạm chuyên dụng CSKV',
      integrityHash: undefined,
      status: 'info',
    };
    recordAuditLog(offLog);
  };

  // Territory restriction determination
  const isTerritoryRestricted = currentUser?.role === 'sub-admin' || currentUser?.role === 'officer';

  const matchesHamlet = (h: HouseholdFacility, user: AppUser | null) => {
    if (user?.hamletIds) return h.hamletId != null && user.hamletIds.includes(h.hamletId);
    if (!user || !user.assignedHamlets || user.assignedHamlets.length === 0) return false;
    if (!h.hamlet) return false;
    return user.assignedHamlets.some(ah => {
      const ahNorm = ah.toLowerCase().trim();
      const hNorm = h.hamlet.toLowerCase().trim();
      return ahNorm === hNorm;
    });
  };

  const assignedHouseholds = useMemo(() => {
    if (!isTerritoryRestricted) return households;
    return households.filter(h => matchesHamlet(h, currentUser));
  }, [households, currentUser, isTerritoryRestricted]);

  const scopedHouseholds = useMemo(() => {
    if (!isTerritoryRestricted) return households;
    return assignedHouseholds;
  }, [households, assignedHouseholds, isTerritoryRestricted]);

  // If user searched in header and pressed or typed, filter scoped view
  const displayedHouseholds = useMemo(() => {
    if (activeTab === 'households') return scopedHouseholds;
    if (!searchQuery.trim()) return scopedHouseholds;
    return scopedHouseholds.filter(household => matchesHouseholdSearch(household, searchQuery));
  }, [scopedHouseholds, searchQuery, activeTab]);

  return (
    <div
      id="__page-root"
      className={`flex h-screen h-[100dvh] w-full bg-[var(--gis-background,#f8f9fa)] text-[var(--gis-text,#172c35)] font-sans overflow-hidden ${isMapFullscreen ? 'p-0' : ''}`}
    >
      {idleSession.secondsLeft !== null && (
        <div
          role="alert"
          className="fixed top-0 left-0 right-0 z-[100] flex items-center justify-center gap-3 bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950"
        >
          <span>Không có hoạt động — phiên sẽ kết thúc sau {idleSession.secondsLeft} giây.</span>
          <button
            type="button"
            onClick={idleSession.extend}
            className="rounded border border-slate-950/40 px-2 py-0.5 hover:bg-slate-950/10"
          >
            Tiếp tục phiên
          </button>
        </div>
      )}
      <a href="#gis-main-content" className="gis-skip-link">
        Bỏ qua tới nội dung
      </a>
      {/* Left Sidebar (Desktop + Mobile Drawer) */}
      {!isMapFullscreen && (
        <Sidebar
          backendStatus={backendStatus}
          activeTab={activeTab}
          onTabChange={tab => {
            if (isMapFullscreen) setIsMapFullscreen(false);
            setActiveTab(tab);
            setSearchQuery('');
          }}
          officer={officer}
          currentUser={currentUser}
          dynamicMenus={effectiveDynamicMenus}
          warningCount={warningCount}
          isOpenMobile={isMobileSidebarOpen}
          isOpenDesktop={isDesktopSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onLogout={handleLogout}
          onSwitchAccount={handleSwitchAccount}
          onOpenGuide={() => setIsGuideOpen(true)}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />
      )}

      {/* Main Content Area */}
      <div className={`gis-workspace flex-1 flex flex-col min-w-0 h-full overflow-hidden relative ${isMapFullscreen ? 'w-full' : ''}`}>
        {/* Top Header */}
        {!isMapFullscreen && (
          <Header
            activeTab={activeTab}
            title={activeMenuLabel}
            warningCount={warningCount}
            onOpenWarnings={() => setIsWarningModalOpen(true)}
            onRefresh={handleRefresh}
            isRefreshing={isLoading}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onToggleMobileSidebar={() => setIsMobileSidebarOpen(true)}
            onToggleDesktopSidebar={() => setIsDesktopSidebarOpen(open => !open)}
            isDesktopSidebarOpen={isDesktopSidebarOpen}
            backendStatus={backendStatus}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onTabChange={tab => {
              if (isMapFullscreen) setIsMapFullscreen(false);
              setActiveTab(tab);
            }}
            currentUser={currentUser}
            onLogout={handleLogout}
            onSwitchAccount={handleSwitchAccount}
            onOpenSettings={
              canOpenMenu('settings')
                ? () => {
                    if (isMapFullscreen) setIsMapFullscreen(false);
                    setActiveTab('settings');
                  }
                : undefined
            }
            scopeLabel={formatScopeLabel(currentUser)}
            onOpenGuide={() => setIsGuideOpen(true)}
          />
        )}

        <main
          id="gis-main-content"
          tabIndex={-1}
          className={`flex-1 min-w-0 min-h-0 ${
            isMapFullscreen
              ? 'w-full h-full p-0 overflow-hidden flex flex-col'
              : activeTab === 'field-3d-map'
                ? 'w-full h-full p-0 pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0 overflow-hidden flex flex-col'
                : 'overflow-y-auto px-2.5 pt-2.5 sm:px-4 sm:pt-4 lg:px-5 lg:pt-5 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-6 scroll-smooth'
          }`}
        >
          {deniedMenu && !isMapFullscreen && (
            <div role="alert" className="gis-denied-notice mb-3 flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
              <p className="m-0 flex-1 min-w-[16rem]">
                <strong>Tài khoản chưa được cấp quyền mở “{deniedMenu}”.</strong> Đã chuyển sang {activeMenuLabel || 'màn hình được phép'}.
                Liên hệ cán bộ quản trị đơn vị nếu cần quyền này.
              </p>
              <button type="button" className="gis-btn-secondary" onClick={() => setDeniedMenu(null)}>
                Đã hiểu
              </button>
            </div>
          )}
          {householdRouteLoading && <p role="status">Đang tải hồ sơ hộ…</p>}
          {householdRouteError && <p role="alert">{householdRouteError}</p>}
          {!isMapFullscreen && ((needsFullData && isLoading) || dataErrors.length > 0) && (
            <div className="mb-3 space-y-2">
              {needsFullData && isLoading && (
                <p role="status" className="text-sm text-[var(--gis-muted,#526170)]">
                  Đang tải dữ liệu địa bàn…
                </p>
              )}
              {dataErrors.length > 0 && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 flex flex-wrap items-center gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <strong>Chưa tải được: {dataErrors.join(', ')}.</strong>
                    <p className="mb-0 mt-1">
                      Dữ liệu đã tải trước đó được giữ lại và có thể chưa cập nhật. Kiểm tra kết nối hoặc quyền truy cập.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => void handleRefresh()}
                    className="rounded-lg border border-amber-400 px-3 py-2 font-semibold"
                  >
                    Thử lại
                  </button>
                </div>
              )}
            </div>
          )}
          {canOpenMenu(activeTab) ? (
            <>
              {/* Active Search Banner when filter is engaged */}
              {searchQuery.trim() &&
                !isMapFullscreen &&
                activeTab !== 'households' &&
                activeTab !== 'residents' &&
                activeTab !== 'overview' && (
                  <div className="mb-3 p-2.5 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                      <span className="text-slate-600 dark:text-slate-300">Kết quả lọc tìm kiếm:</span>
                      <span className="font-bold text-emerald-900 dark:text-emerald-200 truncate bg-white dark:bg-slate-800 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                        "{searchQuery}"
                      </span>
                      <span className="text-slate-600 dark:text-slate-300 tabular-nums text-[12px] font-semibold">
                        ({displayedHouseholds.length} hộ phù hợp)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canOpenMenu('households') && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('households')}
                          className="px-2.5 py-1 bg-[var(--gis-primary,#1c4e3a)] hover:bg-[var(--gis-primary-hover,#153c2c)] text-white font-semibold rounded-lg border border-[var(--gis-primary,#1c4e3a)] transition-colors text-[12px] cursor-pointer"
                        >
                          Xem danh sách hộ ({displayedHouseholds.length})
                        </button>
                      )}
                      {canOpenMenu('area-map') && activeTab !== 'area-map' && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('area-map')}
                          className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-emerald-50 text-emerald-800 dark:text-emerald-200 font-semibold rounded-lg border border-emerald-300 dark:border-emerald-700 transition-colors text-[12px] cursor-pointer"
                        >
                          Xem trên sơ đồ
                        </button>
                      )}
                      <button
                        type="button"
                        id="btn-clear-active-search"
                        onClick={() => setSearchQuery('')}
                        className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 text-slate-700 dark:text-slate-300 font-semibold rounded-lg border border-slate-200 dark:border-slate-700 transition-colors shrink-0 text-[12px] flex items-center gap-1 cursor-pointer"
                      >
                        <span>Xóa bộ lọc</span>
                      </button>
                    </div>
                  </div>
                )}

              {/* Territory Scope Control Bar for Sub-Admin and Officer */}
              {isTerritoryRestricted && !isMapFullscreen && showsTerritoryBar(activeTab) && (
                <TerritoryScopeBar
                  user={currentUser}
                  householdCount={hasCompleteHouseholds ? assignedHouseholds.length : overviewScope?.total}
                />
              )}
              {/* Per-menu usage guide (the full-height 3D map uses the header guide button instead). */}
              {!isMapFullscreen && showsGuideBanner(activeTab) && (
                <ActiveMenuGuideBanner activeTab={activeTab} onOpenFullGuide={() => setIsGuideOpen(true)} />
              )}
              {activeTab === 'overview' && (
                <ServerOverviewTab
                  search={searchQuery}
                  refreshKey={overviewVersion}
                  onScopeLoaded={handleOverviewScope}
                  canNavigate={canOpenMenu}
                  expiringDocumentCount={canAccessDocuments ? (documentsLoaded ? expiringDocumentCount : null) : null}
                  expiringDocumentsLoading={canAccessDocuments ? documentsLoading : false}
                  expiringDocumentsError={canAccessDocuments ? documentsError : ''}
                  onRetryExpiringDocuments={() => void loadDocumentsCached(true)}
                  onOpenExpiringDocuments={() => {
                    setDocumentFilter('expiring_soon');
                    setActiveTab('documents');
                  }}
                  onNavigateTab={tab => {
                    if (isMapFullscreen) setIsMapFullscreen(false);
                    setActiveTab(tab);
                  }}
                  onSelectHousehold={openHousehold}
                  onOpenUnvisited={unvisitedHandoff({
                    canOpenHouseholds: canOpenMenu('households'),
                    clearSearch: () => setSearchQuery(''),
                    updateQuery,
                  })}
                />
              )}

              {activeTab === 'area-map' && (
                <AreaMapTab
                  households={displayedHouseholds}
                  onSelectHousehold={openHousehold}
                  onRefresh={handleRefresh}
                  onNavigateTab={tab => {
                    if (isMapFullscreen) setIsMapFullscreen(false);
                    setActiveTab(tab);
                  }}
                />
              )}

              {activeTab === 'advanced-map' && (
                <Suspense
                  fallback={
                    <div role="status" className="p-6">
                      Đang tải bản đồ 2D/3D...
                    </div>
                  }
                >
                  <MapLibreAreaMap
                    households={displayedHouseholds}
                    onSelectHousehold={openHousehold}
                    onUpdateCoordinates={handleUpdateCoordinates}
                  />
                </Suspense>
              )}

              {(activeTab === 'field-3d-map' || (activeTab === 'bando-3d' && currentUser?.role !== 'superadmin')) && (
                <Suspense
                  fallback={
                    <div role="status" className="p-6">
                      Đang tải bản đồ 3D...
                    </div>
                  }
                >
                  <div className="flex-1 min-h-0">
                    <FieldHouseMap
                      captureOfficer={{
                        fullName: currentUser.fullName,
                        rank: currentUser.rank,
                        unit: currentUser.unit,
                        area: currentUser.assignedHamlets?.join(', ') || currentUser.assignedWard,
                      }}
                      key={`${currentUser.id}:${currentUser.version ?? 0}`}
                      households={displayedHouseholds}
                      communeOverview={currentUser.role === 'superadmin' || currentUser.role === 'admin'}
                      canAdd={currentUser?.role === 'superadmin' || currentUser?.subAdminPermissions?.canAddHouseholds === true}
                      canLink={currentUser?.role === 'superadmin' || currentUser?.subAdminPermissions?.canEditCoordinates === true}
                      onSelect={openHousehold}
                      onAdd={() => {
                        // The legacy household API is read-only (409 on every write); create through the audited roster
                        // flow instead, then link the new household to this building with the map's link action.
                        if (!canOpenMenu('households')) {
                          showToast('Bạn không có quyền mở danh sách hộ.');
                          return;
                        }
                        showToast('Tạo hộ trong Hồ sơ dân cư, sau đó liên kết hộ với công trình trên bản đồ.');
                        setIsMapFullscreen(false);
                        updateQuery({ ...RECORD_QUERY_KEYS, tab: 'households', newHousehold: 'true', page: null, rosterTab: null });
                      }}
                      isFullscreen={isMapFullscreen}
                      onToggleFullscreen={handleToggleMapFullscreen}
                      navigation
                      routeTarget={routeTarget}
                    />
                  </div>
                </Suspense>
              )}
              {activeTab === 'bando-3d' && currentUser?.role === 'superadmin' && (
                <Suspense fallback={<p role="status">Đang tải trình soạn bản đồ 3D…</p>}>
                  <BaDiem3DMapEditor
                    isFullscreen={isMapFullscreen}
                    onToggleFullscreen={handleToggleMapFullscreen}
                    onNavigateTab={tab => {
                      if (isMapFullscreen) setIsMapFullscreen(false);
                      setActiveTab(tab);
                    }}
                    onShowToast={showToast}
                  />
                </Suspense>
              )}

              {(activeTab === 'households' || activeTab === 'residents') && (
                <Suspense fallback={<p>Đang tải hồ sơ dân cư…</p>}>
                  <UnifiedRoster
                    key={`${currentUser.id}:${currentUser.version ?? 0}`}
                    initialTab={activeTab}
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    refreshKey={householdListVersion}
                    currentUser={currentUser}
                    embedded
                  />
                </Suspense>
              )}

              {activeTab === 'subjects' && (
                <Suspense fallback={<p>Đang tải danh sách đối tượng…</p>}>
                  <SubjectsTab key={`${currentUser.id}:${currentUser.version ?? 0}`} currentUser={currentUser} />
                </Suspense>
              )}

              {activeTab === 'facilities' && (
                <Suspense fallback={<p>Đang tải danh sách cơ sở…</p>}>
                  <FacilitiesTab
                    key={`${currentUser.id}:${currentUser.version ?? 0}`}
                    onOpenHouseholds={canOpenMenu('households') ? () => setActiveTab('households') : undefined}
                  />
                </Suspense>
              )}

              {activeTab === 'boarding-houses' && (
                <Suspense fallback={<p>Đang tải danh sách nhà trọ…</p>}>
                  <BoardingHousesTab key={`${currentUser.id}:${currentUser.version ?? 0}`} />
                </Suspense>
              )}

              {activeTab === 'guidance' && (
                <Suspense fallback={<p>Đang tải sổ văn bản…</p>}>
                  <GuidanceTab key={`${currentUser.id}:${currentUser.version ?? 0}`} />
                </Suspense>
              )}

              {activeTab === 'documents' && (
                <div className="space-y-3">
                  {documentsLoading && !documentsLoaded && (
                    <p role="status" className="m-0 text-sm text-[var(--gis-muted,#526170)]">
                      Đang tải hồ sơ giấy tờ…
                    </p>
                  )}
                  {documentsError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-sm text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>{documentsError}</span>
                      <button type="button" onClick={() => void loadDocumentsCached(true)} className="gis-btn-secondary">
                        Thử lại
                      </button>
                    </div>
                  )}
                  <DocumentsTab
                    canRenew={currentUser.role === 'superadmin' || currentUser.subAdminPermissions?.canRenewDocs === true}
                    canRemind={currentUser.role === 'superadmin' || currentUser.subAdminPermissions?.canSendReminders === true}
                    filterStatus={documentFilter}
                    onFilterStatusChange={setDocumentFilter}
                    documents={documents}
                    onRenewDocument={handleRenewDocument}
                    onSendReminder={handleSendReminder}
                    onCreateDocument={() => setCreatingDocument(true)}
                    onHistory={document => setHistoryDocument(document)}
                  />
                </div>
              )}

              {activeTab === 'areas' && <AreasTab households={displayedHouseholds} onSelectHousehold={openHousehold} />}

              {activeTab === 'logs' && (
                <LogsTab logs={auditLogs} households={households} onSelectHousehold={openHousehold} onAddManualLog={handleAddManualLog} />
              )}

              {activeTab === 'subadmin-delegation' && (
                <SubAdminDelegationTab currentUser={currentUser} usersList={usersList} onShowToast={showToast} />
              )}

              {activeTab === 'superadmin-hub' &&
                (currentUser.role === 'superadmin' ? (
                  <SuperAdminHubTab
                    currentUser={currentUser}
                    dynamicMenus={dynamicMenus}
                    dynamicMenusList={dynamicMenus}
                    hcmUnits={hcmUnits}
                    hcmUnitsList={hcmUnits}
                    usersList={usersList}
                    allowedEmails={allowedEmails}
                    allowedEmailsList={allowedEmails}
                    securityAlerts={securityAlerts}
                    securityAlertsList={securityAlerts}
                    onShowToast={showToast}
                    onSwitchAccount={handleSwitchAccount}
                  />
                ) : (
                  <SuperAdminAccessGuard
                    currentUser={currentUser}
                    onSwitchToSuperAdmin={handleSwitchAccount}
                    onSwitchAccount={handleSwitchAccount}
                    onBackToOverview={() => setActiveTab('overview')}
                  />
                ))}

              {activeTab === 'settings' && (
                <SettingsTab
                  officer={officer}
                  assignedTerritory={formatAssignedTerritory(currentUser)}
                  onUpdateOfficer={handleUpdateOfficer}
                  backendStatus={backendStatus}
                  theme={theme}
                  onSetTheme={handleSetTheme}
                />
              )}
            </>
          ) : (
            <div role="status" className="p-6">
              Menu chưa được cấp phép hoặc đang tải cấu hình từ máy chủ.
            </div>
          )}
        </main>

        {/* Mobile Bottom Navigation Bar (5 clear items for thumb access on phones) */}
        {!isMapFullscreen && (
          <MobileBottomNav
            activeTab={activeTab}
            canOpenMenu={canOpenMenu}
            isMobileSidebarOpen={isMobileSidebarOpen}
            onSelectTab={setActiveTab}
            onOpenMenu={() => setIsMobileSidebarOpen(true)}
          />
        )}
      </div>

      {/* Modals & Dialogs */}
      {(renewingDocument || creatingDocument) && (
        <RenewDocumentDialog
          document={renewingDocument}
          onClose={() => {
            setRenewingDocument(null);
            setCreatingDocument(false);
          }}
          onSave={saveDocumentRenewal}
        />
      )}
      {historyDocument && <DocumentHistoryDialog document={historyDocument} onClose={() => setHistoryDocument(null)} />}
      <HouseholdDetailModal
        presentation={['area-map', 'advanced-map', 'field-3d-map'].includes(activeTab) ? 'drawer' : 'dialog'}
        household={selectedHousehold}
        currentUser={currentUser}
        onClose={() => updateQuery({ gisHousehold: null })}
        onUpdateNotes={handleUpdateNotes}
        onHouseholdUpdated={handleUpdateHouseholdFull}
        onDeleteHousehold={handleDeleteHousehold}
        onShowToast={showToast}
        onNavigate={
          activeTab === 'field-3d-map' || (activeTab === 'bando-3d' && currentUser?.role !== 'superadmin')
            ? household => {
                setRouteTarget(previous => ({ householdId: household.id, nonce: (previous?.nonce ?? 0) + 1 }));
                updateQuery({ gisHousehold: null });
              }
            : undefined
        }
        onReloadHousehold={async id => {
          // Roster writes go through /api/roster; re-read the household so the map and lists show the saved values.
          const fresh = await loadHouseholdDetail(id, new AbortController().signal);
          setHouseholds(prev => prev.map(h => (h.id === id ? { ...fresh, gridPosition: h.gridPosition } : h)));
          setSelectedHousehold(prev => (prev?.id === id ? fresh : prev));
        }}
        onOpenRoster={(household, edit) => {
          if (!canOpenMenu('households')) {
            showToast('Bạn không có quyền mở danh sách hộ.');
            return;
          }
          updateQuery({
            ...RECORD_QUERY_KEYS,
            tab: 'households',
            legacyHousehold: household.id,
            edit: edit ? 'true' : null,
            page: null,
            rosterTab: null,
          });
          setSearchQuery('');
          setIsMapFullscreen(false);
        }}
      />

      <AddHouseholdModal
        allowedHamletIds={currentUser.role === 'superadmin' ? undefined : (currentUser.hamletIds ?? [])}
        isOpen={isAddModalOpen}
        initialCoordinates={selectedMapCoordinates}
        onClose={() => {
          setIsAddModalOpen(false);
          setSelectedMapCoordinates(null);
        }}
        onAddHousehold={handleAddHousehold}
      />

      <WarningDetailModal
        isOpen={isWarningModalOpen}
        onClose={() => setIsWarningModalOpen(false)}
        households={households}
        onSelectHousehold={openHousehold}
        securityAlerts={canViewSecurityAlerts ? securityAlerts : []}
        documents={canAccessDocuments ? documents : []}
        onOpenExpiringDocuments={
          canAccessDocuments
            ? () => {
                setDocumentFilter('expiring_soon');
                setActiveTab('documents');
              }
            : undefined
        }
        currentUser={currentUser}
        onAlertResolved={alertId => {
          showToast(`Đã hoàn tất xử lý cảnh báo ${alertId} và tạo Audit Log thành công.`);
        }}
        onIpBlacklisted={ip => {
          showToast(`Đã đưa địa chỉ IP ${ip} vào danh sách đen & chặn quyền truy cập!`);
        }}
      />

      <FeatureGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        activeTab={activeTab}
        visibleMenus={effectiveDynamicMenus.filter(menu => canOpenMenu(menu.id))}
        currentUser={currentUser}
        onNavigateTab={tab => {
          if (isMapFullscreen) setIsMapFullscreen(false);
          setActiveTab(tab);
          setSearchQuery('');
        }}
      />

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-16 md:bottom-6 right-4 sm:right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl border border-slate-700 text-xs font-semibold flex items-center gap-2.5 animate-in slide-in-from-bottom-3 duration-200 max-w-[90vw]">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
          <span className="truncate">{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
