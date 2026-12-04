import React, { useState } from 'react';
import { PageHeader } from '../../shared/ui';
import { useRouteQuery } from '../utils/useRouteQuery';
import axios from 'axios';
import {
  ShieldAlert,
  Users,
  Settings2,
  MapPin,
  Mail,
  BellRing,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  XCircle,
  Upload,
  Search,
  Eye,
  EyeOff,
  Ban,
  ShieldCheck,
  FileCheck,
  AlertOctagon,
} from 'lucide-react';
import {
  AppUser,
  AllowedEmailEntry,
  DynamicMenuItemConfig,
  HcmAdminUnit,
  SecurityAlert,
  UserRole,
  NavigationTab,
  BlacklistedIpEntry,
} from '../types';
import {
  fetchRbacAreas,
  updateDynamicMenusOnServer,
  saveAllowedEmailOnServer,
  deleteAllowedEmailOnServer,
  saveUserOnServer,
  deleteUserOnServer,
  saveHcmAdminUnitOnServer,
  deleteHcmAdminUnitOnServer,
  createSecurityAlert,
  subscribeBlacklistedIps,
  addIpToBlacklist,
  removeIpFromBlacklist,
  resolveSecurityAlert,
} from '../services/authService';
import { SecurityAlertsChart } from './SecurityAlertsChart';
import { fetchAccessPolicy, saveAccessPolicy, fetchPermissionGroups } from '../services/rbacApiService';
import { PermissionGroupsPanel } from './PermissionGroupsPanel';
import type { PermissionGroup } from '../types';
import { FormCheckSummary, useFormCheck } from './useFormCheck';
import '../../shared/stack-table.css';
import { matchesWords } from '../utils/householdSearch';

interface SuperAdminHubTabProps {
  currentUser: AppUser;
  usersList?: AppUser[];
  allowedEmails?: AllowedEmailEntry[];
  allowedEmailsList?: AllowedEmailEntry[];
  dynamicMenus?: DynamicMenuItemConfig[];
  dynamicMenusList?: DynamicMenuItemConfig[];
  hcmUnits?: HcmAdminUnit[];
  hcmUnitsList?: HcmAdminUnit[];
  securityAlerts?: SecurityAlert[];
  securityAlertsList?: SecurityAlert[];
  onShowToast?: (msg: string) => void;
  onSwitchAccount?: () => void;
}

export const SuperAdminHubTab: React.FC<SuperAdminHubTabProps> = ({
  currentUser,
  usersList = [],
  allowedEmails,
  allowedEmailsList,
  dynamicMenus,
  dynamicMenusList,
  hcmUnits,
  hcmUnitsList,
  securityAlerts,
  securityAlertsList,
  onShowToast = () => {},
}) => {
  const blacklistCheck = useFormCheck('blacklist-form-errors');
  const newUserCheck = useFormCheck('new-user-form-errors');
  const allowedEmailCheck = useFormCheck('allowed-email-form-errors');
  const newUnitCheck = useFormCheck('new-unit-form-errors');
  const [rbacAreas, setRbacAreas] = useState<{ id: number; name: string; hamletName: string }[]>([]);
  const [whitelistEnabled, setWhitelistEnabled] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [serverAudit, setServerAudit] = useState<{ id: number; actor: string; action: string; target: string; occurred_at: string }[]>([]);
  const refreshServerAudit = async () => {
    try {
      setServerAudit((await axios.get('/api/rbac/audit')).data);
    } catch {
      onShowToast('Không thể tải nhật ký phân quyền');
    }
  };
  React.useEffect(() => {
    void fetchAccessPolicy()
      .then(p => setWhitelistEnabled(p.emailWhitelistEnabled))
      .catch(() => {
        onShowToast('Không thể tải chính sách truy cập');
        setLoadError('Không thể tải chính sách truy cập hoặc danh mục địa bàn. Kiểm tra quyền và kết nối.');
      });
  }, [reloadKey]);
  React.useEffect(() => {
    void fetchRbacAreas()
      .then(setRbacAreas)
      .catch(() => {
        onShowToast('Không thể tải danh mục địa bàn');
        setLoadError('Không thể tải chính sách truy cập hoặc danh mục địa bàn. Kiểm tra quyền và kết nối.');
      });
  }, [reloadKey]);
  const retryInitialLoad = () => {
    setLoadError('');
    setReloadKey(key => key + 1);
  };
  const effectiveMenusList = dynamicMenusList || dynamicMenus || [];
  const effectiveUnitsList = hcmUnitsList || hcmUnits || [];
  const effectiveEmailsList = allowedEmailsList || allowedEmails || [];
  const effectiveAlertsList = securityAlertsList || securityAlerts || [];
  const effectiveUsersList = usersList || [];

  const { params: routeParams, updateQuery } = useRouteQuery();
  const sections = ['menus', 'hcm-units', 'users', 'groups', 'whitelist', 'security'];
  const [permissionGroups, setPermissionGroups] = useState<PermissionGroup[]>([]);
  React.useEffect(() => {
    void fetchPermissionGroups()
      .then(setPermissionGroups)
      .catch(() => {
        /* Accounts can still be saved; the server then uses the role's built-in group. */
      });
  }, []);
  const section = routeParams.get('section') ?? 'menus';
  const activeSubTab = sections.includes(section) ? section : 'menus';
  const setActiveSubTab = (value: string) => updateQuery({ section: value });

  // Dynamic Menus State
  const [menus, setMenus] = useState<DynamicMenuItemConfig[]>(effectiveMenusList);

  // Synchronize when effectiveMenusList changes from the parent (server settings)
  React.useEffect(() => {
    if (effectiveMenusList && effectiveMenusList.length > 0) {
      setMenus(effectiveMenusList);
    }
  }, [effectiveMenusList]);

  // Users State
  const [userSearch, setUserSearch] = useState('');
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [newUserForm, setNewUserForm] = useState<Partial<AppUser>>({
    username: '',
    temporaryPassword: '',
    hamletIds: [],
    fullName: '',
    role: 'officer',
    rank: 'Thượng úy',
    position: 'Công an viên Phụ trách Tuyến',
    unit: '',
    badgeNumber: '',
    phone: '',
    assignedWard: '',
    assignedHamlets: [],
    assignedStreets: [],
    status: 'active',
  });

  // Whitelist State
  const [newEmailForm, setNewEmailForm] = useState<{
    email: string;
    fullName: string;
    role: UserRole;
    rank: string;
    position: string;
    assignedWard: string;
    assignedHamlets: string;
    note: string;
  }>({
    email: '',
    fullName: '',
    role: 'officer',
    rank: 'Thượng úy',
    position: 'Công an viên',
    assignedWard: 'Xã Bà Điểm',
    assignedHamlets: 'Ấp Bắc Lân',
    note: 'Cán bộ được cấp phép truy cập ứng dụng',
  });
  const [isAddEmailOpen, setIsAddEmailOpen] = useState(false);

  // HCM Units State
  const [hcmSearch, setHcmSearch] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('all');
  const [newUnitForm, setNewUnitForm] = useState<{
    district: string;
    ward: string;
    hamlet: string;
    streetsAndAlleys: string;
    officerInChargeName: string;
    totalHouseholds: number;
  }>({
    district: 'TP. Hồ Chí Minh',
    ward: 'Xã Bà Điểm',
    hamlet: '',
    streetsAndAlleys: '',
    officerInChargeName: '',
    totalHouseholds: 0,
  });
  const [isAddUnitOpen, setIsAddUnitOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);

  // Security Alert State
  const [isSendingTestAlert, setIsSendingTestAlert] = useState(false);
  const targetAdminEmail = currentUser.email || '';

  // Blacklist IP State
  const [blacklistedIps, setBlacklistedIps] = useState<BlacklistedIpEntry[]>([]);
  const [newIpAddress, setNewIpAddress] = useState('');
  const [newIpReason, setNewIpReason] = useState('');
  const [newIpNotes, setNewIpNotes] = useState('');
  const [isSubmittingIp, setIsSubmittingIp] = useState(false);

  // Security Alert Resolution State
  const [resolvingAlertId, setResolvingAlertId] = useState<string | null>(null);
  const [resolveNoteText, setResolveNoteText] = useState('');

  // Load blacklisted IPs from the server
  React.useEffect(() => {
    const unsubscribe = subscribeBlacklistedIps(ips => {
      setBlacklistedIps(ips);
    });
    return () => unsubscribe();
  }, []);

  const handleAddBlacklistIp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIpAddress.trim()) {
      alert('Vui lòng nhập địa chỉ IP cần chặn.');
      return;
    }
    setIsSubmittingIp(true);
    try {
      await addIpToBlacklist(
        newIpAddress.trim(),
        newIpReason.trim() || 'Hành vi truy vấn bất thường / scanner bot',
        currentUser,
        undefined,
        newIpNotes.trim(),
      );
      setNewIpAddress('');
      setNewIpReason('');
      setNewIpNotes('');
      onShowToast(`Đã thêm IP ${newIpAddress.trim()} vào danh sách đen & kích hoạt tường lửa!`);
    } catch (err: any) {
      alert('Lỗi thêm IP: ' + err.message);
    } finally {
      setIsSubmittingIp(false);
    }
  };

  const handleQuickAddBlacklist = async (ip: string, reason: string, alertId: string) => {
    try {
      await addIpToBlacklist(ip, reason, currentUser, alertId, `Chặn khẩn cấp từ cảnh báo an ninh ${alertId}`);
      onShowToast(`Đã chặn IP ${ip} tại API ứng dụng`);
    } catch (err: any) {
      alert('Lỗi chặn IP: ' + err.message);
    }
  };

  const handleRemoveBlacklistIp = async (id: string, ip: string) => {
    try {
      await removeIpFromBlacklist(id, currentUser, ip);
      onShowToast(`Đã gỡ chặn địa chỉ IP ${ip}.`);
    } catch (err: any) {
      window.alert('Lỗi gỡ chặn: ' + err.message);
    }
  };

  const handleResolveAlertSubmit = async (alertItem: SecurityAlert) => {
    setResolvingAlertId(alertItem.id);
    try {
      await resolveSecurityAlert(alertItem.id, currentUser, resolveNoteText.trim() || 'Đã xác minh và xử lý xong');
      onShowToast(`Đã xác nhận xử lý xong cảnh báo ${alertItem.id} và tự động ghi Audit Log!`);
      setResolveNoteText('');
    } catch (err: any) {
      window.alert('Lỗi cập nhật cảnh báo: ' + err.message);
    } finally {
      setResolvingAlertId(null);
    }
  };

  // 1. Handlers for Dynamic Menus
  const toggleMenuRole = async (menuId: NavigationTab, role: UserRole) => {
    const updated = menus.map(m => {
      if (m.id === menuId) {
        const hasRole = m.visibleRoles.includes(role);
        const newRoles = hasRole ? m.visibleRoles.filter(r => r !== role) : [...m.visibleRoles, role];
        return { ...m, visibleRoles: newRoles };
      }
      return m;
    });
    setMenus(updated);
    try {
      await updateDynamicMenusOnServer(updated);
      onShowToast(`Đã cập nhật hiển thị menu [${menuId}] cho vai trò ${role}.`);
    } catch (e) {
      console.warn('Update dynamic menus error:', e);
    }
  };

  // 2. Handlers for Whitelist Emails
  const handleAddAllowedEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmailForm.email.trim() || !newEmailForm.email.includes('@')) {
      alert('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }

    const hamletsArr = newEmailForm.assignedHamlets
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const entry: AllowedEmailEntry = {
      id: `WHT-${Date.now()}`,
      email: newEmailForm.email.trim().toLowerCase(),
      fullName: newEmailForm.fullName || 'Cán bộ Công an',
      role: newEmailForm.role,
      rank: newEmailForm.rank,
      position: newEmailForm.position,
      assignedWard: newEmailForm.assignedWard,
      assignedHamlets: hamletsArr.length ? hamletsArr : ['Ấp 1'],
      note: newEmailForm.note,
      addedBy: `${currentUser.rank} ${currentUser.fullName} (${currentUser.email || currentUser.username})`,
      addedAt: new Date().toLocaleString('vi-VN'),
      status: 'active',
    };

    try {
      await saveAllowedEmailOnServer(entry);
      setIsAddEmailOpen(false);
      setNewEmailForm({
        email: '',
        fullName: '',
        role: 'officer',
        rank: 'Thượng úy',
        position: 'Công an viên',
        assignedWard: 'Xã Bà Điểm',
        assignedHamlets: 'Ấp Bắc Lân',
        note: '',
      });
      onShowToast(`Đã thêm email ${entry.email} vào danh sách cấp phép`);
    } catch (err: any) {
      alert('Lỗi khi thêm email: ' + err.message);
    }
  };

  const handleDeleteAllowedEmail = async (id: string, email: string) => {
    if (window.confirm(`Bạn có chắc muốn xóa email [${email}] khỏi danh sách cấp phép?`)) {
      try {
        await deleteAllowedEmailOnServer(id);
        onShowToast(`Đã xóa email ${email} khỏi Whitelist.`);
      } catch (err: any) {
        alert('Lỗi khi xóa email: ' + err.message);
      }
    }
  };

  // 3. Handlers for Users Management
  const handleSaveNewUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserForm.username || !newUserForm.fullName) {
      alert('Vui lòng điền tên đăng nhập và họ tên cán bộ.');
      return;
    }

    const newUser: AppUser = {
      id: newUserForm.id || '',
      temporaryPassword: newUserForm.temporaryPassword,
      version: newUserForm.version,
      hamletIds: newUserForm.hamletIds || [],
      username: newUserForm.username.trim().toLowerCase(),
      email: newUserForm.email?.trim() || '',
      fullName: newUserForm.fullName.trim(),
      role: newUserForm.role || 'officer',
      rank: newUserForm.rank || 'Thượng úy',
      position: newUserForm.position || 'Công an viên',
      unit: newUserForm.unit || '',
      badgeNumber: newUserForm.badgeNumber || '',
      phone: newUserForm.phone || '',
      assignedWard: newUserForm.assignedWard || '',
      assignedHamlets: newUserForm.assignedHamlets || [],
      assignedStreets: newUserForm.assignedStreets || [],
      // Left out for a new account so the server applies the role's daily-work preset; an edit keeps existing grants.
      subAdminPermissions: newUserForm.subAdminPermissions,
      permissionGroupId: newUserForm.permissionGroupId,
      status: newUserForm.status || 'active',
      createdAt: new Date().toLocaleDateString('vi-VN'),
      isOnline: false,
    };

    try {
      await saveUserOnServer(newUser);
      setIsAddUserOpen(false);
      setNewUserForm({ username: '', fullName: '', role: 'officer', hamletIds: [] });
      onShowToast(`Đã đồng bộ tài khoản ${newUser.username} với Keycloak`);
    } catch (err: any) {
      alert('Lỗi tạo tài khoản: ' + err.message);
    }
  };

  const handleToggleUserStatus = async (user: AppUser) => {
    if (user.role === 'superadmin') {
      alert('Không thể khóa tài khoản Super Admin!');
      return;
    }
    const newStatus = user.status === 'active' ? 'locked' : 'active';
    const updated = { ...user, status: newStatus as 'active' | 'locked' };
    try {
      await saveUserOnServer(updated);
      onShowToast(`Đã chuyển trạng thái tài khoản ${user.username} sang [${newStatus}].`);
    } catch (err: any) {
      alert('Lỗi cập nhật: ' + err.message);
    }
  };

  // 4. Handlers for HCM Admin Units & Alleys
  const handleSaveNewHcmUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const streetsArr = newUnitForm.streetsAndAlleys
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const newUnit: HcmAdminUnit = {
      id: `HCM-${Date.now()}`,
      district: newUnitForm.district,
      ward: newUnitForm.ward,
      hamlet: newUnitForm.hamlet,
      streetsAndAlleys: streetsArr,
      officerInChargeName: newUnitForm.officerInChargeName,
      totalHouseholds: Number(newUnitForm.totalHouseholds),
      updatedAt: new Date().toLocaleDateString('vi-VN'),
    };

    try {
      await saveHcmAdminUnitOnServer(newUnit);
      setIsAddUnitOpen(false);
      onShowToast(
        `Đã lưu đơn vị hành chính [${newUnit.hamlet} - ${newUnit.ward} - ${newUnit.district}] kèm ${streetsArr.length} đường hẻm.`,
      );
    } catch (err: any) {
      alert('Lỗi lưu đơn vị: ' + err.message);
    }
  };

  const handleImportJsonUnits = async () => {
    try {
      const parsed = JSON.parse(importJsonText);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of list) {
        const u: HcmAdminUnit = {
          id: item.id || `HCM-IMP-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          district: item.district || 'TP. Hồ Chí Minh',
          ward: item.ward || 'Xã Bà Điểm',
          hamlet: item.hamlet || '',
          streetsAndAlleys: Array.isArray(item.streetsAndAlleys) ? item.streetsAndAlleys : [],
          officerInChargeName: item.officerInChargeName || '',
          totalHouseholds: item.totalHouseholds ?? 0,
          updatedAt: new Date().toLocaleDateString('vi-VN'),
        };
        await saveHcmAdminUnitOnServer(u);
      }
      setShowImportModal(false);
      setImportJsonText('');
      onShowToast(`Đã import thành công ${list.length} đơn vị hành chính & tuyến hẻm mới vào hệ thống TP.HCM.`);
    } catch (e: any) {
      alert('Định dạng JSON không hợp lệ: ' + e.message);
    }
  };

  // 5. Handlers for Security Alerts & Email Dispatch
  const handleTriggerTestSecurityAlert = async () => {
    setIsSendingTestAlert(true);
    try {
      await createSecurityAlert({
        severity: 'critical',
        title: 'CẢNH BÁO KIỂM THỬ: Phát hiện truy vấn bất thường vào cơ sở dữ liệu',
        details: `Cảnh báo kiểm thử bảo mật định kỳ do Super Admin phát động. Địa chỉ IP 113.161.72.19 phát hiện thực hiện 5 lần cập nhật trường đặc biệt không hợp lệ trên bảng "appUsers".`,
        sourceIp: '113.161.72.19',
        attemptedEmailOrUser: 'suspicious_scanner_bot',
        targetResource: '/api/rbac/users',
        adminEmailTarget: targetAdminEmail,
      });

      onShowToast('Đã lưu cảnh báo kiểm thử. Chưa gửi email.');
    } catch (e: any) {
      alert('Lỗi phát tín hiệu cảnh báo: ' + e.message);
    } finally {
      setIsSendingTestAlert(false);
    }
  };

  const cardClass = 'bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] rounded-xl p-4 sm:p-6 space-y-6';
  const softCardClass = 'bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)] rounded-xl';
  const inputClass =
    'w-full min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-control-border,#84939c)] rounded-lg px-3 py-2 text-sm [@media(pointer:coarse)]:text-base text-[var(--gis-text,#172c35)] placeholder:text-[var(--gis-muted,#526170)] focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)] transition-colors';

  return (
    <div id="superadmin-hub-tab" className="space-y-5">
      <PageHeader
        title="Trung tâm quản trị"
        count={`Chỉ dành cho Super Admin · ${[currentUser.rank, currentUser.fullName].filter(Boolean).join(' ')}${
          currentUser.badgeNumber ? ` · Số hiệu ${currentUser.badgeNumber}` : ''
        }`}
        actions={
          <button
            type="button"
            id="btn-test-security-alert"
            onClick={handleTriggerTestSecurityAlert}
            disabled={isSendingTestAlert}
            className="gis-btn-secondary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] py-2 px-3 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <BellRing aria-hidden="true" className="w-4 h-4 text-amber-600 dark:text-amber-300" />
            {isSendingTestAlert ? 'Đang lưu...' : 'Tạo cảnh báo kiểm thử'}
          </button>
        }
      />
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 px-3 py-2 text-sm text-rose-900 dark:text-rose-100"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={retryInitialLoad}
            className="gis-btn-secondary min-h-[36px] [@media(pointer:coarse)]:min-h-[44px] px-2.5 py-1 text-xs font-semibold"
          >
            Thử lại
          </button>
        </div>
      )}
      <div className="bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] rounded-xl px-2.5 py-2 relative overflow-hidden">
        {/* Sub navigation: one row of tabs that scrolls sideways on narrow screens instead of wrapping. */}
        <nav aria-label="Mục quản trị" className="gis-admin-subnav">
          <div className="flex flex-nowrap gap-1 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'menus', icon: Settings2, label: 'Cài đặt menu động' },
                { id: 'hcm-units', icon: MapPin, label: 'Đơn vị hành chính & đường hẻm', count: effectiveUnitsList.length },
                { id: 'users', icon: Users, label: 'Tài khoản cán bộ', count: effectiveUsersList.length },
                { id: 'groups', icon: ShieldAlert, label: 'Nhóm quyền', count: permissionGroups.length },
                { id: 'whitelist', icon: Mail, label: 'Email được cấp phép', count: effectiveEmailsList.length },
                {
                  id: 'security',
                  icon: ShieldAlert,
                  label: 'Cảnh báo an ninh',
                  count: effectiveAlertsList.length,
                  dot: effectiveAlertsList.some(a => !a.resolved),
                },
              ] as const
            ).map(tab => {
              const Icon = tab.icon;
              const active = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`shrink-0 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] px-3 rounded-lg text-sm font-semibold whitespace-nowrap flex items-center gap-2 transition-colors border cursor-pointer ${
                    active
                      ? 'bg-[var(--gis-primary,#1c4e3a)] text-[var(--gis-on-primary,#ffffff)] border-[var(--gis-primary,#1c4e3a)]'
                      : 'bg-transparent text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] border-transparent'
                  }`}
                >
                  <Icon aria-hidden="true" className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {'count' in tab && <span className="tabular-nums opacity-85">({tab.count})</span>}
                  {'dot' in tab && tab.dot && <span aria-label="Có cảnh báo chưa xử lý" className="w-2 h-2 rounded-full bg-amber-400" />}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* SUB-TAB 1: DYNAMIC MENUS CONFIGURATION */}
      {activeSubTab === 'menus' && (
        <div className={cardClass}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--gis-text,#172c35)] flex items-center gap-2">
                <Settings2 aria-hidden="true" className="w-5 h-5 text-amber-600 dark:text-amber-300" />
                Cấu hình hiển thị menu theo vai trò
              </h2>
              <p className="text-xs text-[var(--gis-muted,#526170)] mt-1">
                Chọn vai trò được phép nhìn thấy menu. Quyền thao tác và địa bàn được kiểm tra riêng tại máy chủ.
              </p>
            </div>
            <span className="text-xs px-3 py-1 rounded-lg bg-[var(--gis-selected,#e8f1ec)] border border-[var(--gis-border,#dce3e6)] text-[var(--gis-on-selected,#153c2c)] font-semibold">
              Đồng bộ dữ liệu máy chủ
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="gis-stack-table w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--gis-border,#dce3e6)] text-xs font-semibold text-[var(--gis-muted,#526170)] bg-[var(--gis-surface-soft,#f1f5f3)]">
                  <th className="py-3 px-4">Menu & tính năng</th>
                  <th className="py-3 px-4 text-center">Super Admin</th>
                  <th className="py-3 px-4 text-center">Admin (Trưởng CAX)</th>
                  <th className="py-3 px-4 text-center">Sub-admin (CA Phụ trách Ấp)</th>
                  <th className="py-3 px-4 text-center">Công an viên</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--gis-border,#dce3e6)] text-xs">
                {menus.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 px-4 text-center text-sm text-[var(--gis-muted,#526170)]">
                      Máy chủ chưa lưu cấu hình menu nào, nên mọi vai trò đang dùng cấu hình mặc định của ứng dụng.
                    </td>
                  </tr>
                )}
                {menus.map(item => (
                  <tr key={item.id} className="hover:bg-[var(--gis-surface-soft,#f1f5f3)] transition-colors">
                    <td data-label="Menu & tính năng" className="py-3.5 px-4">
                      <div className="font-semibold text-[var(--gis-text,#172c35)]" title={`Mã tab: ${item.id}`}>
                        {item.label}
                      </div>
                      <div className="text-xs text-[var(--gis-muted,#526170)] mt-0.5">{item.description}</div>
                    </td>

                    {/* Role: superadmin */}
                    <td data-label="Super Admin" className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={item.visibleRoles.includes('superadmin')}
                        onChange={() => toggleMenuRole(item.id, 'superadmin')}
                        className="w-6 h-6 rounded border-[var(--gis-control-border,#84939c)] cursor-pointer"
                      />
                    </td>

                    {/* Role: admin */}
                    <td data-label="Admin (Trưởng CAX)" className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={item.visibleRoles.includes('admin')}
                        onChange={() => toggleMenuRole(item.id, 'admin')}
                        className="w-6 h-6 rounded border-[var(--gis-control-border,#84939c)] cursor-pointer"
                      />
                    </td>

                    {/* Role: sub-admin */}
                    <td data-label="Sub-admin (CA Phụ trách Ấp)" className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={item.visibleRoles.includes('sub-admin')}
                        onChange={() => toggleMenuRole(item.id, 'sub-admin')}
                        className="w-6 h-6 rounded border-[var(--gis-control-border,#84939c)] cursor-pointer"
                      />
                    </td>

                    {/* Role: officer */}
                    <td data-label="Công an viên" className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={item.visibleRoles.includes('officer')}
                        onChange={() => toggleMenuRole(item.id, 'officer')}
                        className="w-6 h-6 rounded border-[var(--gis-control-border,#84939c)] cursor-pointer"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: HCM ADMINISTRATIVE UNITS & ALLEYS */}
      {activeSubTab === 'hcm-units' && (
        <div className={cardClass}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--gis-text,#172c35)] flex items-center gap-2">
                <MapPin aria-hidden="true" className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                Quản lý đơn vị hành chính & mạng lưới đường hẻm TP. Hồ Chí Minh
              </h2>
              <p className="text-xs text-[var(--gis-muted,#526170)] mt-1">
                Import, cập nhật danh mục phường, xã, ấp/khu phố và các tuyến đường, hẻm dân cư mới nhất ở TP.HCM.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="gis-btn-secondary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] py-2 px-3 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors"
              >
                <Upload aria-hidden="true" className="w-3.5 h-3.5 text-[var(--gis-accent-text,#1c4e3a)]" />
                Import dữ liệu JSON
              </button>
              <button
                type="button"
                onClick={() => setIsAddUnitOpen(true)}
                className="gis-btn-primary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] py-2 px-3 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors"
              >
                <Plus aria-hidden="true" className="w-3.5 h-3.5" />
                Thêm đơn vị & tuyến hẻm mới
              </button>
            </div>
          </div>

          {/* Search and Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search aria-hidden="true" className="w-4 h-4 text-[var(--gis-muted,#526170)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={hcmSearch}
                onChange={e => setHcmSearch(e.target.value)}
                placeholder="Tìm kiếm theo tên đơn vị, xã, ấp hoặc tên đường, hẻm (e.g. Phan Văn Hớn, Nguyễn Ảnh Thủ, Bắc Lân)..."
                className={`${inputClass} pl-9`}
              />
            </div>

            <select
              value={selectedDistrict}
              onChange={e => setSelectedDistrict(e.target.value)}
              className="min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-control-border,#84939c)] rounded-lg px-3 py-2 text-sm [@media(pointer:coarse)]:text-base text-[var(--gis-text,#172c35)] focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)]"
            >
              <option value="all">Tất cả Khu vực / Đơn vị TP.HCM</option>
              <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
              <option value="Cụm Bà Điểm - Phan Văn Hớn">Cụm Bà Điểm - Phan Văn Hớn</option>
              <option value="Cụm Xuân Thới Thượng">Cụm Xuân Thới Thượng</option>
              <option value="Cụm Trung Chánh">Cụm Trung Chánh</option>
            </select>
          </div>

          {/* List of Units */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {effectiveUnitsList
              .filter(u => {
                const matchDist = selectedDistrict === 'all' || u.district === selectedDistrict;
                const matchSearch = matchesWords(hcmSearch, [u.district, u.ward, u.hamlet, ...u.streetsAndAlleys]);
                return matchDist && matchSearch;
              })
              .map(unit => (
                <div key={unit.id} className={`${softCardClass} p-4 flex flex-col justify-between transition-colors`}>
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <span className="px-2 py-0.5 rounded bg-[var(--gis-selected,#e8f1ec)] text-[var(--gis-on-selected,#153c2c)] border border-[var(--gis-border,#dce3e6)] text-xs font-semibold">
                          {unit.district}
                        </span>
                        <h3 className="text-sm font-bold text-[var(--gis-text,#172c35)] mt-1">
                          {unit.hamlet} — {unit.ward}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteHcmAdminUnitOnServer(unit.id)}
                        className="p-2 min-h-[36px] min-w-[36px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:min-w-[44px] rounded-lg text-[var(--gis-muted,#526170)] hover:text-rose-700 dark:hover:text-rose-300 hover:bg-[var(--gis-surface,#ffffff)] transition-colors flex items-center justify-center"
                        title="Xóa đơn vị"
                        aria-label={`Xóa đơn vị ${unit.hamlet}`}
                      >
                        <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-xs text-[var(--gis-muted,#526170)] space-y-1 mb-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span>
                          Cán bộ phụ trách:{' '}
                          <strong className="text-[var(--gis-text,#172c35)]">{unit.officerInChargeName || 'Chưa phân công'}</strong>
                        </span>
                        <span className="tabular-nums">
                          Quy mô: <strong className="text-[var(--gis-text,#172c35)]">{unit.totalHouseholds}</strong> hộ
                        </span>
                      </div>
                    </div>

                    <div>
                      <span className="text-xs font-semibold text-amber-800 dark:text-amber-300 block mb-1 tabular-nums">
                        Danh mục đường & hẻm mới nhất ({unit.streetsAndAlleys.length} tuyến):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {unit.streetsAndAlleys.map((st, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded-md bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] text-xs text-[var(--gis-text,#172c35)]"
                          >
                            {st}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-2 border-t border-[var(--gis-border,#dce3e6)] text-xs text-[var(--gis-muted,#526170)] flex justify-between tabular-nums">
                    <span>Mã dữ liệu: {unit.id}</span>
                    <span>Cập nhật: {unit.updatedAt}</span>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: USERS & RBAC MANAGEMENT */}
      {activeSubTab === 'users' && (
        <div className={cardClass}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--gis-text,#172c35)] flex items-center gap-2">
                <Users aria-hidden="true" className="w-5 h-5 text-[var(--gis-accent-text,#1c4e3a)]" />
                Quản lý tất cả tài khoản cán bộ & chiến sĩ CAND
              </h2>
              <p className="text-xs text-[var(--gis-muted,#526170)] mt-1">
                Phân quyền chức vụ rõ ràng (Super Admin, Admin Trưởng CAX, Sub-admin CA Ấp, Công an viên).
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setNewUserForm({
                  username: '',
                  fullName: '',
                  email: '',
                  role: 'officer',
                  status: 'active',
                  hamletIds: [],
                  assignedHamlets: [],
                  assignedStreets: [],
                  temporaryPassword: '',
                });
                setIsAddUserOpen(true);
              }}
              className="gis-btn-primary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] py-2 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors"
            >
              <Plus aria-hidden="true" className="w-3.5 h-3.5" />
              Tạo mới tài khoản cán bộ
            </button>
          </div>

          {/* User Filter */}
          <div className="relative">
            <Search aria-hidden="true" className="w-4 h-4 text-[var(--gis-muted,#526170)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userSearch}
              onChange={e => setUserSearch(e.target.value)}
              placeholder="Tìm kiếm theo họ tên cán bộ, số hiệu CAND, tên đăng nhập hoặc chức vụ..."
              className={`${inputClass} pl-9`}
            />
          </div>

          {/* Users Table */}
          <div className="overflow-x-auto">
            <table className="gis-stack-table w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--gis-border,#dce3e6)] text-xs font-semibold text-[var(--gis-muted,#526170)] bg-[var(--gis-surface-soft,#f1f5f3)]">
                  <th className="py-3 px-4">Cán bộ & số hiệu</th>
                  <th className="py-3 px-4">Vai trò RBAC</th>
                  <th className="py-3 px-4">Chức vụ & đơn vị</th>
                  <th className="py-3 px-4">Địa bàn phụ trách</th>
                  <th className="py-3 px-4 text-center">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--gis-border,#dce3e6)] text-xs">
                {effectiveUsersList
                  .filter(u => {
                    return matchesWords(userSearch, [u.fullName, u.username, u.badgeNumber, u.position]);
                  })
                  .map(u => (
                    <tr key={u.id} className="hover:bg-[var(--gis-surface-soft,#f1f5f3)] transition-colors">
                      <td data-label="Cán bộ & số hiệu" className="py-3 px-4">
                        <div className="font-semibold text-[var(--gis-text,#172c35)] flex items-center gap-1.5">
                          {u.rank} {u.fullName}
                          {u.isOnline && <span className="w-2 h-2 rounded-full bg-emerald-500" title="Đang trực tuyến" />}
                        </div>
                        <div className="text-xs text-[var(--gis-muted,#526170)] tabular-nums">
                          Số hiệu: <strong className="text-amber-800 dark:text-amber-300">{u.badgeNumber}</strong> | User: {u.username}
                        </div>
                        {u.email && <div className="text-xs text-[var(--gis-muted,#526170)]">{u.email}</div>}
                      </td>

                      <td data-label="Vai trò RBAC" className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-semibold border ${
                            u.role === 'superadmin'
                              ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-900 dark:text-rose-200 border-rose-200 dark:border-rose-700/70'
                              : u.role === 'admin'
                                ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-700/70'
                                : u.role === 'sub-admin'
                                  ? 'bg-sky-50 dark:bg-sky-950/70 text-sky-900 dark:text-sky-200 border-sky-200 dark:border-sky-700/70'
                                  : 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700/70'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>

                      <td data-label="Chức vụ & đơn vị" className="py-3 px-4">
                        <div className="text-[var(--gis-text,#172c35)] font-medium">{u.position}</div>
                        <div className="text-xs text-[var(--gis-muted,#526170)]">{u.unit}</div>
                      </td>

                      <td data-label="Địa bàn phụ trách" className="py-3 px-4">
                        <div className="text-[var(--gis-text,#172c35)]">{u.assignedWard}</div>
                        <div className="text-xs text-[var(--gis-muted,#526170)]">{u.assignedHamlets?.join(', ') || 'Chưa phân công'}</div>
                      </td>

                      <td data-label="Trạng thái" className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${
                            u.status === 'active'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700/70'
                              : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-700/70'
                          }`}
                        >
                          {u.status === 'active' ? 'Hoạt động' : 'Tạm khóa'}
                        </span>
                      </td>

                      <td data-label="Thao tác" className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {u.id !== currentUser.id && (
                            <button
                              type="button"
                              title="Chỉnh sửa tài khoản và vai trò"
                              aria-label={`Sửa tài khoản ${u.username}`}
                              onClick={() => {
                                setNewUserForm({ ...u, temporaryPassword: '' });
                                setIsAddUserOpen(true);
                              }}
                              className="p-2 min-h-[36px] min-w-[36px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:min-w-[44px] rounded-lg text-[var(--gis-accent-text,#1c4e3a)] hover:bg-[var(--gis-selected,#e8f1ec)] transition-colors inline-flex items-center justify-center"
                            >
                              <Edit2 aria-hidden="true" className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {u.role !== 'superadmin' && (
                            <button
                              type="button"
                              onClick={() => handleToggleUserStatus(u)}
                              className="p-2 min-h-[36px] min-w-[36px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:min-w-[44px] rounded-lg text-[var(--gis-muted,#526170)] hover:text-amber-700 dark:hover:text-amber-300 hover:bg-[var(--gis-surface-soft,#f1f5f3)] transition-colors inline-flex items-center justify-center"
                              title={u.status === 'active' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                              aria-label={u.status === 'active' ? `Khóa tài khoản ${u.username}` : `Mở khóa tài khoản ${u.username}`}
                            >
                              {u.status === 'active' ? (
                                <EyeOff aria-hidden="true" className="w-3.5 h-3.5" />
                              ) : (
                                <Eye aria-hidden="true" className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          {u.role !== 'superadmin' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm('Delete this Keycloak account?'))
                                  void deleteUserOnServer(u.id).catch(() => onShowToast('Cannot delete account'));
                              }}
                              className="p-2 min-h-[36px] min-w-[36px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:min-w-[44px] rounded-lg text-[var(--gis-muted,#526170)] hover:text-rose-700 dark:hover:text-rose-300 hover:bg-[var(--gis-surface-soft,#f1f5f3)] transition-colors inline-flex items-center justify-center"
                              title="Xóa tài khoản"
                              aria-label={`Xóa tài khoản ${u.username}`}
                            >
                              <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB: PERMISSION GROUPS (CEILINGS) */}
      {activeSubTab === 'groups' && <PermissionGroupsPanel onShowToast={onShowToast} />}

      {/* SUB-TAB 4: ALLOWED EMAILS WHITELIST */}
      {activeSubTab === 'whitelist' && (
        <div className="space-y-5">
          <label className="gis-check-row w-full min-h-[44px] flex items-center gap-3 p-4 rounded-xl bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] text-sm text-[var(--gis-text,#172c35)] cursor-pointer">
            <input
              type="checkbox"
              checked={whitelistEnabled}
              onChange={async e => {
                const enabled = e.target.checked;
                try {
                  await saveAccessPolicy(enabled);
                  setWhitelistEnabled(enabled);
                  onShowToast('Đã lưu chính sách email');
                } catch {
                  onShowToast('Không thể lưu chính sách email');
                }
              }}
            />
            <span>Chỉ cho phép email đang hoạt động trong danh sách cấp phép (Super Admin luôn truy cập được)</span>
          </label>

          <div className={cardClass}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--gis-text,#172c35)] flex items-center gap-2">
                  <Mail aria-hidden="true" className="w-5 h-5 text-amber-600 dark:text-amber-300" />
                  Danh sách email được cấp phép truy cập (Whitelist)
                </h2>
                <p className="text-xs text-[var(--gis-muted,#526170)] mt-1">
                  Khi bật chính sách email, API chỉ chấp nhận tài khoản có email đang hoạt động trong danh sách này.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsAddEmailOpen(true)}
                className="gis-btn-primary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] py-2 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors"
              >
                <Plus aria-hidden="true" className="w-3.5 h-3.5" />
                Thêm email vào whitelist
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {effectiveEmailsList.map(item => (
                <div key={item.id} className={`${softCardClass} p-4 flex flex-col justify-between transition-colors`}>
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="truncate">
                        <span className="text-sm font-bold text-[var(--gis-accent-text,#1c4e3a)] truncate block">{item.email}</span>
                        <span className="text-xs font-semibold text-[var(--gis-text,#172c35)] block">
                          {item.fullName} ({item.position})
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2 py-0.5 rounded text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-700/60">
                          {item.role}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteAllowedEmail(item.id, item.email)}
                          className="p-2 min-h-[36px] min-w-[36px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:min-w-[44px] rounded-lg text-[var(--gis-muted,#526170)] hover:text-rose-700 dark:hover:text-rose-300 hover:bg-[var(--gis-surface,#ffffff)] transition-colors inline-flex items-center justify-center"
                          title="Xóa khỏi Whitelist"
                          aria-label={`Xóa email ${item.email}`}
                        >
                          <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-xs text-[var(--gis-muted,#526170)] space-y-1">
                      <div>
                        Địa bàn: <strong className="text-[var(--gis-text,#172c35)]">{item.assignedWard}</strong> (
                        {item.assignedHamlets?.join(', ')})
                      </div>
                      {item.note && <div className="italic">{item.note}</div>}
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-[var(--gis-border,#dce3e6)] text-xs text-[var(--gis-muted,#526170)] flex justify-between gap-2 tabular-nums">
                    <span>Thêm bởi: {item.addedBy}</span>
                    <span>{item.addedAt}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 5: SECURITY ALERTS & IP BLACKLIST MANAGEMENT */}
      {activeSubTab === 'security' && (
        <div className="space-y-6">
          <section className={`${cardClass} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--gis-text,#172c35)]">Nhật ký phân quyền từ máy chủ</h2>
              <button
                type="button"
                onClick={() => void refreshServerAudit()}
                className="gis-btn-secondary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] text-xs font-semibold"
              >
                Tải nhật ký phân quyền từ máy chủ
              </button>
            </div>
            <div className="max-h-72 overflow-auto">
              <table className="gis-stack-table w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-muted,#526170)]">
                    <th className="py-2 px-3">Thời gian</th>
                    <th className="py-2 px-3">Chủ thể Keycloak</th>
                    <th className="py-2 px-3">Thao tác</th>
                    <th className="py-2 px-3">Đối tượng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--gis-border,#dce3e6)]">
                  {serverAudit.map(row => (
                    <tr key={row.id}>
                      <td data-label="Thời gian" className="py-2 px-3 tabular-nums">
                        {String(row.occurred_at)}
                      </td>
                      <td data-label="Chủ thể Keycloak" className="py-2 px-3">
                        {row.actor}
                      </td>
                      <td data-label="Thao tác" className="py-2 px-3">
                        {row.action}
                      </td>
                      <td data-label="Đối tượng" className="py-2 px-3">
                        {row.target}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* SECTION 0: RECHARTS SECURITY ALERTS ANALYTICS */}
          <SecurityAlertsChart alerts={effectiveAlertsList} blacklistedCount={blacklistedIps.length} />

          {/* SECTION 1: SECURITY ALERTS */}
          <div className={cardClass}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[var(--gis-text,#172c35)] flex items-center gap-2">
                  <ShieldAlert aria-hidden="true" className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                  Giám sát an ninh & cảnh báo cơ sở dữ liệu
                </h2>
                <p className="text-xs text-[var(--gis-muted,#526170)] mt-1">
                  Tự động phát hiện các thao tác lạ với database, cập nhật trường trái phép và gửi thông báo khẩn cấp tới email Quản trị.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[var(--gis-muted,#526170)]">Email nhận cảnh báo:</span>
                <span className="px-2.5 py-1 rounded-lg bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)] text-xs font-semibold text-amber-800 dark:text-amber-300">
                  {targetAdminEmail}
                </span>
              </div>
            </div>

            <div className="space-y-3.5">
              {effectiveAlertsList.map(alert => (
                <div
                  key={alert.id}
                  className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                    alert.resolved
                      ? 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)]'
                      : alert.severity === 'critical'
                        ? 'bg-rose-50/70 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/70'
                        : alert.severity === 'high'
                          ? 'bg-amber-50/70 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70'
                          : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)]'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-semibold border ${
                            alert.severity === 'critical'
                              ? 'bg-rose-100 dark:bg-rose-900/70 text-rose-900 dark:text-rose-100 border-rose-200 dark:border-rose-700'
                              : alert.severity === 'high'
                                ? 'bg-amber-100 dark:bg-amber-900/70 text-amber-900 dark:text-amber-100 border-amber-200 dark:border-amber-700'
                                : 'bg-sky-100 dark:bg-sky-900/70 text-sky-900 dark:text-sky-100 border-sky-200 dark:border-sky-700'
                          }`}
                        >
                          {alert.severity}
                        </span>
                        <h4 className="text-sm font-bold text-[var(--gis-text,#172c35)]">{alert.title}</h4>

                        {/* Resolved Status Badge */}
                        {alert.resolved ? (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-700/60 flex items-center gap-1">
                            <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5" />
                            Đã xác minh & xử lý xong
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-700/60 flex items-center gap-1">
                            <AlertOctagon aria-hidden="true" className="w-3.5 h-3.5" />
                            Cần xác minh & xử lý
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[var(--gis-text,#172c35)] leading-relaxed max-w-3xl">{alert.details}</p>

                      <div className="text-xs text-[var(--gis-muted,#526170)] flex flex-wrap gap-3 pt-1">
                        <span className="tabular-nums">
                          Thời gian: <strong className="text-[var(--gis-text,#172c35)]">{alert.timestamp}</strong>
                        </span>
                        <span className="tabular-nums">
                          IP nguồn: <strong className="text-rose-700 dark:text-rose-300 font-semibold">{alert.sourceIp}</strong>
                        </span>
                        <span>
                          Đối tượng: <strong className="text-[var(--gis-text,#172c35)]">{alert.attemptedEmailOrUser || 'Không rõ'}</strong>
                        </span>
                        <span className="text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                          <CheckCircle2 aria-hidden="true" className="w-3 h-3" />{' '}
                          {alert.emailNotified ? `Đã gửi tới ${alert.adminEmailTarget}` : 'Chưa gửi email'}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      <span
                        data-id
                        className="text-xs px-2.5 py-1 rounded bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] text-[var(--gis-muted,#526170)] tabular-nums"
                      >
                        {alert.id}
                      </span>
                    </div>
                  </div>

                  {/* Resolution History / Information */}
                  {alert.resolved && (
                    <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 mt-1">
                      <div className="flex items-center gap-2">
                        <FileCheck aria-hidden="true" className="w-4 h-4 shrink-0" />
                        <div>
                          <span className="tabular-nums">
                            Biên bản xử lý hoàn tất lúc: <strong>{alert.resolvedAt}</strong>
                          </span>
                          {alert.resolvedBy && <span className="block sm:inline sm:ml-2">Bởi: {alert.resolvedBy}</span>}
                          {alert.resolvedNotes && <div className="text-xs italic mt-0.5">Ghi chú: "{alert.resolvedNotes}"</div>}
                        </div>
                      </div>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[var(--gis-surface,#ffffff)] border border-emerald-200 dark:border-emerald-700/60 shrink-0">
                        Audit Log: Đã lưu
                      </span>
                    </div>
                  )}

                  {/* Unresolved Alert Actions */}
                  {!alert.resolved && (
                    <div className="pt-3 border-t border-[var(--gis-border,#dce3e6)] flex flex-wrap items-center justify-between gap-2 mt-1">
                      <div className="flex items-center gap-2">
                        {alert.sourceIp && (
                          <button
                            type="button"
                            onClick={() => handleQuickAddBlacklist(alert.sourceIp, `Chặn từ cảnh báo ${alert.id}`, alert.id)}
                            className="min-h-[36px] [@media(pointer:coarse)]:min-h-[44px] py-1.5 px-3 rounded-lg bg-rose-50 dark:bg-rose-950/70 hover:bg-rose-100 dark:hover:bg-rose-900/70 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Ban aria-hidden="true" className="w-3.5 h-3.5" />
                            Chặn IP {alert.sourceIp} vào Blacklist
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={resolvingAlertId === alert.id}
                          onClick={() => handleResolveAlertSubmit(alert)}
                          className="gis-btn-primary min-h-[36px] [@media(pointer:coarse)]:min-h-[44px] py-1.5 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5" />
                          {resolvingAlertId === alert.id ? 'Đang xác nhận...' : 'Đã xác minh & xử lý xong'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* SECTION 2: IP BLACKLIST MANAGEMENT (TƯỜNG LỬA CHẶN TRUY CẬP) */}
          <div className={cardClass}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--gis-border,#dce3e6)] pb-4">
              <div>
                <h2 className="text-base font-bold text-[var(--gis-text,#172c35)] flex items-center gap-2">
                  <Ban aria-hidden="true" className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                  Quản lý danh sách IP chặn truy cập API
                </h2>
                <p className="text-xs text-[var(--gis-muted,#526170)] mt-1">
                  Chặn yêu cầu API từ địa chỉ IP bị khóa. Đây là chính sách truy cập ứng dụng hoặc cập nhật bất thường.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="text-xs text-[var(--gis-muted,#526170)]">Chính sách truy cập API:</span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-700/60 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  Đang bật bảo vệ (Active)
                </span>
              </div>
            </div>

            {/* Form Add Suspicious IP */}
            <form
              noValidate
              onSubmit={blacklistCheck.guard(handleAddBlacklistIp)}
              onChange={blacklistCheck.onFieldChange}
              className={`${softCardClass} p-4 space-y-3`}
            >
              <FormCheckSummary id="blacklist-form-errors" problems={blacklistCheck.problems} summaryRef={blacklistCheck.summaryRef} />
              <h3 className="text-sm font-semibold text-[var(--gis-text,#172c35)] flex items-center gap-1.5">
                <Plus aria-hidden="true" className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                Thêm địa chỉ IP nghi vấn vào danh sách đen
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[var(--gis-muted,#526170)] font-medium mb-1">Địa chỉ IPv4 / IPv6 (*)</label>
                  <input
                    type="text"
                    required
                    value={newIpAddress}
                    onChange={e => setNewIpAddress(e.target.value)}
                    placeholder="e.g. 113.161.72.19 hoặc 14.161.x.x"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className="block text-[var(--gis-muted,#526170)] font-medium mb-1">Lý do ngăn chặn (*)</label>
                  <input
                    type="text"
                    required
                    value={newIpReason}
                    onChange={e => setNewIpReason(e.target.value)}
                    placeholder="e.g. Quét lỗ hổng, truy vấn bất thường"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-[var(--gis-muted,#526170)] font-medium mb-1">Ghi chú bổ sung (tùy chọn)</label>
                  <input
                    type="text"
                    value={newIpNotes}
                    onChange={e => setNewIpNotes(e.target.value)}
                    placeholder="e.g. Bot scanner kiểm thử"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isSubmittingIp}
                  className="min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] py-2 px-4 rounded-lg bg-rose-700 hover:bg-rose-800 text-[var(--gis-on-primary,#ffffff)] text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Ban aria-hidden="true" className="w-3.5 h-3.5" />
                  {isSubmittingIp ? 'Đang lưu...' : 'Thêm IP vào danh sách chặn'}
                </button>
              </div>
            </form>

            {/* List of Blacklisted IPs */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--gis-text,#172c35)] tabular-nums">
                  Danh sách IP đang bị chặn ({blacklistedIps.length})
                </h3>
                <span className="text-xs text-[var(--gis-muted,#526170)]">Có hiệu lực tại API của ứng dụng</span>
              </div>

              {blacklistedIps.length === 0 ? (
                <div className={`p-6 text-center text-[var(--gis-muted,#526170)] text-xs ${softCardClass}`}>
                  Chưa có IP nào trong danh sách chặn
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {blacklistedIps.map(entry => (
                    <div
                      key={entry.id}
                      className="p-4 rounded-xl bg-[var(--gis-surface-soft,#f1f5f3)] border border-rose-200 dark:border-rose-800/60 transition-colors space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Ban aria-hidden="true" className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                          <div>
                            <div className="text-sm font-bold text-rose-800 dark:text-rose-300 tabular-nums">{entry.ipAddress}</div>
                            <span className="text-xs font-semibold text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 rounded border border-rose-200 dark:border-rose-800/60">
                              Chặn truy cập API & web
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveBlacklistIp(entry.id, entry.ipAddress)}
                          className="gis-btn-secondary min-h-[36px] [@media(pointer:coarse)]:min-h-[44px] py-1 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                          title="Gỡ chặn IP"
                        >
                          <ShieldCheck aria-hidden="true" className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                          Gỡ chặn
                        </button>
                      </div>

                      <div className="text-xs text-[var(--gis-text,#172c35)]">
                        <strong>Lý do:</strong> {entry.reason}
                      </div>

                      {entry.sourceAlertId && (
                        <div className="text-xs text-[var(--gis-muted,#526170)] tabular-nums">
                          Mã cảnh báo: <span className="text-amber-800 dark:text-amber-300 font-semibold">{entry.sourceAlertId}</span>
                        </div>
                      )}

                      {entry.notes && <div className="text-xs text-[var(--gis-muted,#526170)] italic">"{entry.notes}"</div>}

                      <div className="pt-2 border-t border-[var(--gis-border,#dce3e6)] flex items-center justify-between text-xs text-[var(--gis-muted,#526170)] tabular-nums">
                        <span>
                          Chặn bởi: <strong className="text-[var(--gis-text,#172c35)]">{entry.blockedBy}</strong>
                        </span>
                        <span>{entry.blockedAt}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD NEW USER */}
      {isAddUserOpen && (
        <div className="fixed inset-0 z-50 gis-modal-scrim flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tạo mới tài khoản cán bộ và phân quyền"
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] rounded-xl p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[var(--gis-border,#dce3e6)] pb-3">
              <h3 className="text-base font-bold text-[var(--gis-text,#172c35)] flex items-center gap-2">
                <Users aria-hidden="true" className="w-4 h-4 text-[var(--gis-accent-text,#1c4e3a)]" />
                Tạo mới tài khoản cán bộ & phân quyền
              </h3>
              <button
                type="button"
                onClick={() => setIsAddUserOpen(false)}
                className="p-2 min-h-[40px] min-w-[40px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:min-w-[44px] rounded-lg text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] inline-flex items-center justify-center"
                aria-label="Đóng"
              >
                <XCircle className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form
              noValidate
              onSubmit={newUserCheck.guard(handleSaveNewUser)}
              onChange={newUserCheck.onFieldChange}
              className="space-y-3 text-xs"
            >
              <FormCheckSummary id="new-user-form-errors" problems={newUserCheck.problems} summaryRef={newUserCheck.summaryRef} />
              <div>
                <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">
                  Mật khẩu tạm (ít nhất 12 ký tự; tài khoản mới phải đổi khi đăng nhập)
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  required={!newUserForm.id}
                  value={newUserForm.temporaryPassword || ''}
                  onChange={e => setNewUserForm({ ...newUserForm, temporaryPassword: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">
                  Địa bàn được phân công (giữ Ctrl để chọn nhiều)
                </label>
                <select
                  multiple
                  value={(newUserForm.hamletIds || []).map(String)}
                  onChange={e => setNewUserForm({ ...newUserForm, hamletIds: Array.from(e.target.selectedOptions, o => Number(o.value)) })}
                  className={inputClass}
                >
                  {rbacAreas.map(a => (
                    <option key={a.id} value={a.id}>
                      {a.hamletName} / {a.name} (ID {a.id})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Email</label>
                <input
                  type="email"
                  value={newUserForm.email || ''}
                  onChange={e => setNewUserForm({ ...newUserForm, email: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Tên đăng nhập (username)*</label>
                  <input
                    type="text"
                    required
                    value={newUserForm.username}
                    onChange={e => setNewUserForm({ ...newUserForm, username: e.target.value })}
                    placeholder="e.g. cav_nguyenvana"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Số hiệu CAND*</label>
                  <input
                    type="text"
                    value={newUserForm.badgeNumber || ''}
                    onChange={e => setNewUserForm({ ...newUserForm, badgeNumber: e.target.value })}
                    placeholder="e.g. 284-789"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Họ và tên cán bộ*</label>
                <input
                  type="text"
                  required
                  value={newUserForm.fullName}
                  onChange={e => setNewUserForm({ ...newUserForm, fullName: e.target.value })}
                  placeholder="e.g. Thượng úy Nguyễn Văn A"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Cấp bậc</label>
                  <select
                    value={newUserForm.rank}
                    onChange={e => setNewUserForm({ ...newUserForm, rank: e.target.value })}
                    className={inputClass}
                  >
                    <option value="Đại tá">Đại tá</option>
                    <option value="Thượng tá">Thượng tá</option>
                    <option value="Trung tá">Trung tá</option>
                    <option value="Thiếu tá">Thiếu tá</option>
                    <option value="Đại úy">Đại úy</option>
                    <option value="Thượng úy">Thượng úy</option>
                    <option value="Trung úy">Trung úy</option>
                    <option value="Thiếu úy">Thiếu úy</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Vai trò phân quyền RBAC</label>
                  <select
                    value={newUserForm.role}
                    onChange={e => setNewUserForm({ ...newUserForm, role: e.target.value as UserRole, permissionGroupId: undefined })}
                    className={inputClass}
                  >
                    <option value="superadmin">Super Admin (Tối cao)</option>
                    <option value="admin">Admin (Trưởng Công an Xã)</option>
                    <option value="sub-admin">Sub-admin (Công an Quản lý Ấp)</option>
                    <option value="officer">Công an viên (Quản lý Tuyến/Hẻm)</option>
                  </select>
                </div>
                {newUserForm.role && newUserForm.role !== 'superadmin' && (
                  <div className="sm:col-span-2">
                    <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1" htmlFor="new-user-permission-group">
                      Nhóm quyền
                    </label>
                    <select
                      id="new-user-permission-group"
                      value={newUserForm.permissionGroupId ?? ''}
                      onChange={e => setNewUserForm({ ...newUserForm, permissionGroupId: e.target.value || undefined })}
                      className={inputClass}
                    >
                      <option value="">Nhóm gốc của vai trò</option>
                      {permissionGroups
                        .filter(group => group.role === newUserForm.role)
                        .map(group => (
                          <option key={group.id} value={group.id}>
                            {group.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Chức vụ cụ thể</label>
                <input
                  type="text"
                  value={newUserForm.position}
                  onChange={e => setNewUserForm({ ...newUserForm, position: e.target.value })}
                  placeholder="e.g. Cán bộ CSKV Phụ trách Ấp 2"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Phường / Xã phụ trách</label>
                  <input
                    type="text"
                    value={newUserForm.assignedWard}
                    onChange={e => setNewUserForm({ ...newUserForm, assignedWard: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Số điện thoại liên hệ</label>
                  <input
                    type="text"
                    value={newUserForm.phone}
                    onChange={e => setNewUserForm({ ...newUserForm, phone: e.target.value })}
                    placeholder="0908.xxx.xxx"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--gis-border,#dce3e6)]">
                <button
                  type="button"
                  onClick={() => setIsAddUserOpen(false)}
                  className="gis-btn-secondary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px]"
                >
                  Hủy bỏ
                </button>
                <button type="submit" className="gis-btn-primary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px]">
                  Tạo tài khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD WHITELIST EMAIL */}
      {isAddEmailOpen && (
        <div className="fixed inset-0 z-50 gis-modal-scrim flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Thêm email vào danh sách cấp phép"
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] rounded-xl p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[var(--gis-border,#dce3e6)] pb-3">
              <h3 className="text-base font-bold text-[var(--gis-text,#172c35)] flex items-center gap-2">
                <Mail aria-hidden="true" className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                Thêm email vào danh sách cấp phép
              </h3>
              <button
                type="button"
                onClick={() => setIsAddEmailOpen(false)}
                className="p-2 min-h-[40px] min-w-[40px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:min-w-[44px] rounded-lg text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] inline-flex items-center justify-center"
                aria-label="Đóng"
              >
                <XCircle className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form
              noValidate
              onSubmit={allowedEmailCheck.guard(handleAddAllowedEmail)}
              onChange={allowedEmailCheck.onFieldChange}
              className="space-y-3 text-xs"
            >
              <FormCheckSummary
                id="allowed-email-form-errors"
                problems={allowedEmailCheck.problems}
                summaryRef={allowedEmailCheck.summaryRef}
              />
              <div>
                <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Địa chỉ Gmail (*)</label>
                <input
                  type="email"
                  required
                  value={newEmailForm.email}
                  onChange={e => setNewEmailForm({ ...newEmailForm, email: e.target.value })}
                  placeholder="e.g. canbo.badiem@gmail.com"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Họ tên cán bộ sở hữu</label>
                <input
                  type="text"
                  required
                  value={newEmailForm.fullName}
                  onChange={e => setNewEmailForm({ ...newEmailForm, fullName: e.target.value })}
                  placeholder="e.g. Đại úy Trần Văn Nam"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Vai trò cấp quyền</label>
                  <select
                    value={newEmailForm.role}
                    onChange={e => setNewEmailForm({ ...newEmailForm, role: e.target.value as UserRole })}
                    className={inputClass}
                  >
                    <option value="superadmin">Super Admin</option>
                    <option value="admin">Admin (Trưởng CAX)</option>
                    <option value="sub-admin">Sub-admin (Công an Quản lý Ấp)</option>
                    <option value="officer">Công an viên</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Cấp bậc</label>
                  <input
                    type="text"
                    value={newEmailForm.rank}
                    onChange={e => setNewEmailForm({ ...newEmailForm, rank: e.target.value })}
                    placeholder="Đại úy"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Chức vụ cụ thể</label>
                <input
                  type="text"
                  value={newEmailForm.position}
                  onChange={e => setNewEmailForm({ ...newEmailForm, position: e.target.value })}
                  placeholder="CSKV Phụ trách Ấp"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Ghi chú kiểm soát</label>
                <textarea
                  rows={2}
                  value={newEmailForm.note}
                  onChange={e => setNewEmailForm({ ...newEmailForm, note: e.target.value })}
                  placeholder="Ghi chú phê duyệt..."
                  className={inputClass}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--gis-border,#dce3e6)]">
                <button
                  type="button"
                  onClick={() => setIsAddEmailOpen(false)}
                  className="gis-btn-secondary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px]"
                >
                  Hủy bỏ
                </button>
                <button type="submit" className="gis-btn-primary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px]">
                  Thêm whitelist
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD HCM ADMIN UNIT & ALLEYS */}
      {isAddUnitOpen && (
        <div className="fixed inset-0 z-50 gis-modal-scrim flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Thêm đơn vị hành chính và tuyến hẻm mới"
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] rounded-xl p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[var(--gis-border,#dce3e6)] pb-3">
              <h3 className="text-base font-bold text-[var(--gis-text,#172c35)] flex items-center gap-2">
                <MapPin aria-hidden="true" className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                Thêm đơn vị hành chính & tuyến hẻm mới ở TP.HCM
              </h3>
              <button
                type="button"
                onClick={() => setIsAddUnitOpen(false)}
                className="p-2 min-h-[40px] min-w-[40px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:min-w-[44px] rounded-lg text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] inline-flex items-center justify-center"
                aria-label="Đóng"
              >
                <XCircle className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form
              noValidate
              onSubmit={newUnitCheck.guard(handleSaveNewHcmUnit)}
              onChange={newUnitCheck.onFieldChange}
              className="space-y-3 text-xs"
            >
              <FormCheckSummary id="new-unit-form-errors" problems={newUnitCheck.problems} summaryRef={newUnitCheck.summaryRef} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Quận / Huyện / TP thuộc TP.HCM*</label>
                  <input
                    type="text"
                    required
                    value={newUnitForm.district}
                    onChange={e => setNewUnitForm({ ...newUnitForm, district: e.target.value })}
                    placeholder="TP. Hồ Chí Minh"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Xã / Phường phụ trách*</label>
                  <input
                    type="text"
                    required
                    value={newUnitForm.ward}
                    onChange={e => setNewUnitForm({ ...newUnitForm, ward: e.target.value })}
                    placeholder="Xã Bà Điểm"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Ấp / Khu phố phụ trách*</label>
                  <input
                    type="text"
                    required
                    value={newUnitForm.hamlet}
                    onChange={e => setNewUnitForm({ ...newUnitForm, hamlet: e.target.value })}
                    placeholder="Ấp Bắc Lân"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Số lượng hộ dân ước tính</label>
                  <input
                    type="number"
                    value={newUnitForm.totalHouseholds}
                    onChange={e => setNewUnitForm({ ...newUnitForm, totalHouseholds: Number(e.target.value) })}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">Cán bộ phụ trách dự kiến</label>
                <input
                  type="text"
                  value={newUnitForm.officerInChargeName}
                  onChange={e => setNewUnitForm({ ...newUnitForm, officerInChargeName: e.target.value })}
                  placeholder="Đại úy Nguyễn Văn Bình"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-[var(--gis-text,#172c35)] font-medium mb-1">
                  Danh sách đường & hẻm mới nhất (ngăn cách bằng dấu phẩy)*
                </label>
                <textarea
                  rows={3}
                  required
                  value={newUnitForm.streetsAndAlleys}
                  onChange={e => setNewUnitForm({ ...newUnitForm, streetsAndAlleys: e.target.value })}
                  placeholder="Đường Phan Văn Hớn, Hẻm 1403 Phan Văn Hớn, Đường Nguyễn Ảnh Thủ, Đường Bà Điểm 4..."
                  className={inputClass}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--gis-border,#dce3e6)]">
                <button
                  type="button"
                  onClick={() => setIsAddUnitOpen(false)}
                  className="gis-btn-secondary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px]"
                >
                  Hủy bỏ
                </button>
                <button type="submit" className="gis-btn-primary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px]">
                  Lưu đơn vị hành chính
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: IMPORT JSON DATA */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 gis-modal-scrim flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Nhập dữ liệu đơn vị hành chính JSON"
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] rounded-xl p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[var(--gis-border,#dce3e6)] pb-3">
              <h3 className="text-base font-bold text-[var(--gis-text,#172c35)] flex items-center gap-2">
                <Upload aria-hidden="true" className="w-4 h-4 text-[var(--gis-accent-text,#1c4e3a)]" />
                Nhập dữ liệu đơn vị hành chính & tuyến hẻm mới TP.HCM
              </h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-2 min-h-[40px] min-w-[40px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:min-w-[44px] rounded-lg text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] inline-flex items-center justify-center"
                aria-label="Đóng"
              >
                <XCircle className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs text-[var(--gis-muted,#526170)]">
              Dán dữ liệu JSON theo cấu trúc đơn vị hành chính TP.HCM để cập nhật hàng loạt:
            </p>

            <textarea
              rows={8}
              value={importJsonText}
              onChange={e => setImportJsonText(e.target.value)}
              placeholder={`[
  {
    "district": "TP. Hồ Chí Minh",
    "ward": "Xã Bà Điểm",
    "hamlet": "Ấp Tiền Lân",
    "streetsAndAlleys": ["Đường Phan Văn Hớn", "Hẻm 345 Phan Văn Hớn", "Đường Bà Điểm 4"],
    "totalHouseholds": 190
  }
]`}
              className={`${inputClass} font-mono`}
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--gis-border,#dce3e6)]">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="gis-btn-secondary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px]"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleImportJsonUnits}
                className="gis-btn-primary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px]"
              >
                Bắt đầu import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
