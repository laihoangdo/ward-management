import React, { useState, useEffect } from 'react';
import { PageHeader } from '../../shared/ui';
import axios from 'axios';
import {
  ShieldCheck,
  Users,
  MapPin,
  Check,
  Sliders,
  Award,
  FileText,
  Camera,
  Map,
  Grid3X3,
  Boxes,
  Download,
  BellRing,
  Building,
  Building2,
  Edit3,
  Eye,
  Lock,
  UserSearch,
  ClipboardList,
  ShieldAlert,
  Store,
  BedDouble,
} from 'lucide-react';
import { AppUser, SubAdminFeaturePermissions } from '../types';
import { saveDelegation, fetchRbacAreas, fetchDelegationRoads, fetchPermissionGroups } from '../services/authService';
import { MAP_VIEW_PERMISSIONS } from '../data/permissionCatalog';
import type { PermissionGroup } from '../types';
import { AdministrativeDirectory } from './AdministrativeDirectory';

interface SubAdminDelegationTabProps {
  currentUser: AppUser;
  usersList: AppUser[];
  onShowToast: (msg: string) => void;
}

interface AssignmentOption {
  value: string;
  label: string;
}

const normalizeHamletKey = (value?: string): string =>
  (value ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/^ấp\s+/u, '')
    .replace(/\s+/g, ' ');

interface RbacAreaItem {
  id: number;
  hamletId: number;
  communeId: number;
  name: string;
  hamletName: string;
}

const filterScopedAreas = (areas: RbacAreaItem[], user: AppUser): RbacAreaItem[] => {
  if (user.role !== 'sub-admin') return areas;
  const assignedHamletKeys = new Set((user.assignedHamlets ?? []).map(normalizeHamletKey).filter(Boolean));
  const assignedHamletIdSet = new Set(user.hamletIds ?? []);
  if (assignedHamletKeys.size === 0 && assignedHamletIdSet.size === 0) return areas;
  return areas.filter(
    area =>
      assignedHamletIdSet.has(area.hamletId) ||
      assignedHamletIdSet.has(area.id) ||
      assignedHamletKeys.has(normalizeHamletKey(area.hamletName)) ||
      assignedHamletKeys.has(normalizeHamletKey(area.name)),
  );
};

const getRoadStatusMessage = (
  roadsLoaded: boolean,
  roadsError: boolean,
  availableRoadCount: number,
  selectedHamletCount: number,
): string => {
  if (!roadsLoaded) return 'Đang tải tuyến đường từ DB...';
  if (roadsError) return 'Không thể tải tuyến đường từ máy chủ. Phân công hiện tại được giữ nguyên.';
  if (availableRoadCount === 0) {
    return selectedHamletCount === 0
      ? 'Chọn ít nhất một ấp để xem danh sách tuyến đường/hẻm.'
      : 'Chưa có tuyến đường/hẻm nào trong hồ sơ hộ dân của các ấp đã chọn.';
  }
  return `${availableRoadCount} tuyến đường/hẻm có trong hồ sơ hộ dân của các địa bàn đã chọn.`;
};

/** Multi-choice list with visible checkboxes; the result keeps the option order, like a multi-select. */
const AssignmentChecklist: React.FC<{
  label: string;
  options: AssignmentOption[];
  selected: string[];
  onChange: (values: string[]) => void;
  disabled?: boolean;
  emptyText: string;
}> = ({ label, options, selected, onChange, disabled, emptyText }) => {
  const chosen = new Set(selected);
  const toggle = (value: string, checked: boolean) => {
    const next = new Set(chosen);
    if (checked) next.add(value);
    else next.delete(value);
    onChange(options.filter(option => next.has(option.value)).map(option => option.value));
  };
  const count = options.filter(option => chosen.has(option.value)).length;
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="sr-only">{label}</legend>
      <div className="mb-1 text-xs text-[var(--gis-muted,#526170)] tabular-nums">
        Đã chọn {count}/{options.length}
      </div>
      <div className="max-h-56 overflow-y-auto rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] p-1">
        {options.length === 0 ? (
          <p className="px-2 py-2 text-xs text-[var(--gis-muted,#526170)]">{emptyText}</p>
        ) : (
          options.map(option => (
            <label
              key={option.value}
              className="gis-assignment-option min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] cursor-pointer rounded-md px-2 py-1.5 text-sm text-[var(--gis-text,#172c35)] transition-colors hover:bg-[var(--gis-surface-soft,#f1f5f3)]"
            >
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-[var(--gis-primary,#1c4e3a)]"
                checked={chosen.has(option.value)}
                onChange={e => toggle(option.value, e.target.checked)}
              />
              <span className="min-w-0 break-words">{option.label}</span>
            </label>
          ))
        )}
      </div>
    </fieldset>
  );
};

export const SubAdminDelegationTab: React.FC<SubAdminDelegationTabProps> = ({ currentUser, usersList, onShowToast }) => {
  const [areas, setAreas] = useState<RbacAreaItem[]>([]);
  const [areasLoaded, setAreasLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedHamletIds, setSelectedHamletIds] = useState<number[]>([]);
  const [selectedCommuneId, setSelectedCommuneId] = useState<number | null>(null);
  const [roads, setRoads] = useState<{ hamletId: number; name: string }[]>([]);
  const [roadsLoaded, setRoadsLoaded] = useState(false);
  const [roadsError, setRoadsError] = useState(false);
  useEffect(() => {
    let active = true;
    setRoadsLoaded(false);
    setRoadsError(false);
    void fetchDelegationRoads()
      .then(data => {
        if (active) setRoads(data);
      })
      .catch(() => {
        if (active) setRoadsError(true);
      })
      .finally(() => {
        if (active) setRoadsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);
  const [groups, setGroups] = useState<PermissionGroup[]>([]);
  useEffect(() => {
    void fetchPermissionGroups()
      .then(setGroups)
      .catch(() => {
        /* The editor still works flag by flag without the group list. */
      });
  }, [usersList]);
  useEffect(() => {
    let active = true;
    setAreasLoaded(false);
    void fetchRbacAreas()
      .then(data => {
        if (active) setAreas(data);
      })
      .catch(() => {
        if (active) {
          onShowToast('Không thể tải danh mục địa bàn.');
          setLoadError('Không thể tải danh mục địa bàn. Kiểm tra quyền và kết nối.');
        }
      })
      .finally(() => {
        if (active) setAreasLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);
  const isSuperAdmin = currentUser.role === 'superadmin';
  const isAdmin = currentUser.role === 'admin';
  const isSubAdmin = currentUser.role === 'sub-admin';

  // Scope selectable hamlets strictly to currentUser's assigned hamlets for sub-admin role.
  const scopedAreas = filterScopedAreas(areas, currentUser);
  const areasReadyForSave = areasLoaded && !loadError;
  const scopedAreaIds = new Set(scopedAreas.map(area => area.id));

  // Hamlet filter for Admin and Super Admin
  const [hamletDelegationFilter, setHamletDelegationFilter] = useState<string>('all');

  // Subordinates filtering based on RBAC hierarchy:
  // - superadmin can manage admin, sub-admin, and officer
  // - admin (Trưởng CAX) can manage sub-admin (Cán bộ quản lý ấp) and officer (Công an viên)
  // - sub-admin (Cán bộ quản lý ấp) can manage officer (Công an viên) in their specific hamlet
  const subordinates = usersList.filter(u => u.id !== currentUser.id && u.role !== 'superadmin');

  const [roleFilter, setRoleFilter] = useState<'all' | 'sub-admin' | 'officer'>('all');
  const displayedSubordinates = subordinates.filter(u => {
    const roleMatch = roleFilter === 'all' || u.role === roleFilter;
    const hamletMatch =
      hamletDelegationFilter === 'all' ||
      u.assignedHamlets?.some(h => normalizeHamletKey(h) === normalizeHamletKey(hamletDelegationFilter));
    return roleMatch && hamletMatch;
  });

  const [selectedOfficer, setSelectedOfficer] = useState<AppUser | null>(null);

  const [permissions, setPermissions] = useState<SubAdminFeaturePermissions>(
    selectedOfficer?.subAdminPermissions || {
      canViewAdvancedMap: false,
      canViewField3DMap: false,
      canEditCoordinates: false,
      canAddHouseholds: false,
      canScanOcr: false,
      canRenewDocs: false,
      canExportReports: false,
      canSendReminders: false,
      canUpdateInspection: false,
      canManageStreets: false,
      canRevealIdentity: false,
      canViewSubjects: false,
      canManageSubjects: false,
      canViewPoliticalSubjects: false,
      canManageFacilities: false,
      canManageGuidanceDocs: false,
      canManageBoardingHouses: false,
    },
  );

  const [assignedHamletsInput, setAssignedHamletsInput] = useState<string>('');

  const [assignedStreetsInput, setAssignedStreetsInput] = useState<string>('');
  const assignedRoads = assignedStreetsInput
    .split(',')
    .map(name => name.trim())
    .filter(Boolean);
  const availableRoads = Array.from(new Set(roads.filter(road => selectedHamletIds.includes(road.hamletId)).map(road => road.name)));
  const roadOptions = Array.from(new Set([...availableRoads, ...assignedRoads]));

  // Sync selection if subordinates change
  useEffect(() => {
    if (!selectedOfficer && displayedSubordinates.length > 0) {
      handleSelectOfficer(displayedSubordinates[0]);
    } else if (selectedOfficer && !displayedSubordinates.some(s => s.id === selectedOfficer.id) && displayedSubordinates.length > 0) {
      handleSelectOfficer(displayedSubordinates[0]);
    }
  }, [displayedSubordinates.length, roleFilter]);

  const handleSelectOfficer = (officer: AppUser) => {
    setSaveError('');
    setSelectedHamletIds(officer.hamletIds || []);
    setSelectedOfficer(officer);
    setPermissions(
      officer.subAdminPermissions || {
        canViewAdvancedMap: false,
        canViewField3DMap: false,
        canEditCoordinates: false,
        canAddHouseholds: false,
        canScanOcr: false,
        canRenewDocs: false,
        canExportReports: false,
        canSendReminders: false,
        canUpdateInspection: false,
        canManageStreets: false,
        canRevealIdentity: false,
        canViewSubjects: false,
        canManageSubjects: false,
        canViewPoliticalSubjects: false,
        canManageFacilities: false,
        canManageGuidanceDocs: false,
        canManageBoardingHouses: false,
      },
    );
    setAssignedHamletsInput(officer.assignedHamlets?.join(', ') || '');
    setAssignedStreetsInput(officer.assignedStreets?.join(', ') || '');
  };

  /**
   * Why a permission cannot be switched on for the selected officer, mirroring the server: it is outside the group
   * ceiling set by the super admin, or the delegate does not hold it (map viewing and existing grants excepted).
   */
  const lockReason = (key: keyof SubAdminFeaturePermissions): string | null => {
    const ceiling = selectedOfficer?.permissionCeiling;
    if (ceiling && !ceiling.includes(key)) return 'Ngoài phạm vi nhóm do Super Admin đặt';
    const canGrant =
      isSuperAdmin ||
      MAP_VIEW_PERMISSIONS.includes(key) ||
      currentUser.subAdminPermissions?.[key] === true ||
      selectedOfficer?.subAdminPermissions?.[key] === true;
    return canGrant ? null : 'Bạn chưa có quyền này nên không thể cấp';
  };
  const selectedGroup = groups.find(group => group.id === selectedOfficer?.permissionGroupId);

  const handleTogglePermission = (key: keyof SubAdminFeaturePermissions) => {
    if (!permissions[key] && lockReason(key)) return;
    setPermissions(prev => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const outOfScopeHamletIds = areasReadyForSave ? selectedHamletIds.filter(id => !scopedAreaIds.has(id)) : [];

  const handleClearOutOfScopeHamlets = () => {
    const nextIds = selectedHamletIds.filter(id => scopedAreaIds.has(id));
    setSelectedHamletIds(nextIds);
    setAssignedHamletsInput(
      scopedAreas
        .filter(area => nextIds.includes(area.id))
        .map(area => area.hamletName)
        .join(', '),
    );
    setSaveError('');
  };

  const handleSaveDelegation = async () => {
    if (!selectedOfficer || saving) return;
    setSaveError('');
    if (!areasLoaded) {
      const msg = 'Đang tải danh mục địa bàn, vui lòng chờ hoàn tất trước khi lưu.';
      setSaveError(msg);
      onShowToast(msg);
      return;
    }
    if (loadError) {
      const msg = 'Không thể lưu phân quyền khi chưa tải được danh mục địa bàn. Hãy bấm Thử lại.';
      setSaveError(msg);
      onShowToast(msg);
      return;
    }
    if (outOfScopeHamletIds.length > 0) {
      const msg = `Cán bộ đang có ${outOfScopeHamletIds.length} mã ấp cũ hoặc ngoài phạm vi quản lý. Bấm "Bỏ các ấp ngoài phạm vi để lưu" trước khi lưu.`;
      setSaveError(msg);
      onShowToast(msg);
      return;
    }

    const streets = assignedStreetsInput
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const hamlets = assignedHamletsInput
      .split(',')
      .map(h => h.trim())
      .filter(Boolean);

    const updatedOfficer: AppUser = {
      ...selectedOfficer,
      hamletIds: selectedHamletIds,
      subAdminPermissions: permissions,
      assignedStreets: streets,
      assignedHamlets: hamlets.length > 0 ? hamlets : selectedOfficer.assignedHamlets,
    };

    setSaving(true);
    try {
      const saved = await saveDelegation(updatedOfficer);
      setSelectedOfficer(saved);
      onShowToast(`Đã lưu phân quyền & phân công địa bàn cho ${selectedOfficer.rank} ${selectedOfficer.fullName}.`);
    } catch (err: unknown) {
      const detail = axios.isAxiosError(err) ? err.response?.data?.detail : undefined;
      const errText = `Lỗi lưu phân quyền: ${typeof detail === 'string' ? detail : err instanceof Error ? err.message : 'Không xác định'}`;
      setSaveError(errText);
      onShowToast(errText);
    } finally {
      setSaving(false);
    }
  };

  const permissionItems: {
    key: keyof SubAdminFeaturePermissions;
    title: string;
    desc: string;
    icon: any;
  }[] = [
    {
      key: 'canViewAdvancedMap',
      title: 'Xem bản đồ lưới chuyên sâu',
      desc: 'Cho phép mở bản đồ địa bàn MapLibre 2D/3D và xem các lớp thông tin.',
      icon: Grid3X3,
    },
    {
      key: 'canViewField3DMap',
      title: 'Xem bản đồ không gian 3D',
      desc: 'Cho phép mở bản đồ thực địa 3D và xem mô hình nhà, đường, khu vực.',
      icon: Boxes,
    },
    {
      key: 'canEditCoordinates',
      title: 'Hiệu chỉnh tọa độ nhà trên bản đồ địa bàn',
      desc: 'Cho phép nắn chỉnh vị trí số nhà thực tế và lưu tọa độ GPS mới vào hệ thống',
      icon: Map,
    },
    {
      key: 'canAddHouseholds',
      title: 'Đăng ký thêm hồ sơ Hộ dân & Cơ sở mới',
      desc: 'Cho phép khởi tạo hồ sơ nhân khẩu, cơ sở kinh doanh có điều kiện ANTT',
      icon: Users,
    },
    {
      key: 'canScanOcr',
      title: 'Quét Camera / OCR Căn cước công dân (CCCD)',
      desc: 'Tự động trích xuất thông tin nhân khẩu từ hình ảnh thẻ căn cước',
      icon: Camera,
    },
    {
      key: 'canRenewDocs',
      title: 'Duyệt Gia hạn Giấy chứng nhận ANTT / PCCC',
      desc: 'Quyền phê duyệt gia hạn giấy phép cho các cơ sở kinh doanh trên địa bàn',
      icon: FileText,
    },
    {
      key: 'canExportReports',
      title: 'Xuất Báo cáo Danh sách Dữ liệu (CSV/Excel)',
      desc: 'Tải dữ liệu danh sách hộ dân, nhân khẩu, văn bản hoặc lịch sử kiểm toán phục vụ thanh tra',
      icon: Download,
    },
    {
      key: 'canSendReminders',
      title: 'Phát hành Văn bản Nhắc nhở & Đôn đốc',
      desc: 'Gửi văn bản đôn đốc kiểm tra an toàn PCCC, an ninh trật tự tới chủ hộ',
      icon: BellRing,
    },
    {
      key: 'canUpdateInspection',
      title: 'Ghi nhận Kết quả Kiểm tra Thực địa',
      desc: 'Cập nhật ghi chú tuần tra, chụp ảnh hiện trường và lập biên bản nhắc nhở',
      icon: Edit3,
    },
    {
      key: 'canManageStreets',
      title: 'Tự phân chia Tuyến đường & Đường hẻm phụ trách',
      desc: 'Cán bộ được phép tự gắn tuyến đường hoặc hẻm mới vào danh mục theo dõi',
      icon: Building,
    },
    {
      key: 'canRevealIdentity',
      title: 'Xem số CCCD đầy đủ (có kiểm soát)',
      desc: 'Cho phép mở số định danh đầy đủ của nhân khẩu; mỗi lần xem đều được ghi nhật ký kiểm tra',
      icon: Eye,
    },
    {
      key: 'canViewSubjects',
      title: 'Xem danh sách đối tượng quản lý',
      desc: 'Xem đối tượng hệ an ninh, hình sự, ma túy, TNXH, nghi vấn trong địa bàn; mở hồ sơ đều được ghi nhật ký',
      icon: UserSearch,
    },
    {
      key: 'canManageSubjects',
      title: 'Cập nhật hồ sơ đối tượng',
      desc: 'Đưa vào / kết thúc diện quản lý, ghi tiền án, tiền sự, vi phạm và lịch gọi hỏi răn đe',
      icon: ClipboardList,
    },
    {
      key: 'canViewPoliticalSubjects',
      title: 'Xem và cập nhật đối tượng hệ chính trị',
      desc: 'Quyền riêng cho hệ chính trị; không có quyền này thì đối tượng hệ chính trị bị ẩn hoàn toàn',
      icon: ShieldAlert,
    },
    {
      key: 'canManageFacilities',
      title: 'Cập nhật hồ sơ cơ sở kinh doanh, doanh nghiệp',
      desc: 'Ghi nhân viên cơ sở, lịch sử vi phạm, giấy tờ và hình ảnh kèm theo của CSKD có điều kiện và doanh nghiệp',
      icon: Store,
    },
    {
      key: 'canManageGuidanceDocs',
      title: 'Quản lý sổ văn bản hướng dẫn CSKV',
      desc: 'Vào sổ, sửa, xoá văn bản hướng dẫn và tải lên bản quét; mọi cán bộ đều xem được sổ',
      icon: FileText,
    },
    {
      key: 'canManageBoardingHouses',
      title: 'Quản lý nhà trọ (phòng, người thuê)',
      desc: 'Khai phòng và số người tối đa, đăng ký người thuê, ghi ngày khai báo, chuyển phòng và chuyển đi; mọi cán bộ đều xem được',
      icon: BedDouble,
    },
  ];

  const subAdminCount = subordinates.filter(u => u.role === 'sub-admin').length;
  const officerCount = subordinates.filter(u => u.role === 'officer').length;
  const filteredScopedAreas = scopedAreas.filter(area => selectedCommuneId === null || area.communeId === selectedCommuneId);
  const roadStatusMessage = getRoadStatusMessage(roadsLoaded, roadsError, availableRoads.length, selectedHamletIds.length);

  return (
    <div id="subadmin-delegation-tab" className="space-y-5">
      <PageHeader
        title={isAdmin ? 'Quản lý và phân quyền cán bộ' : isSubAdmin ? 'Phân quyền địa bàn' : 'Phân quyền nghiệp vụ'}
        count={[currentUser.position, currentUser.fullName].filter(Boolean).join(' · ') || undefined}
        actions={
          <button
            type="button"
            id="btn-save-delegation"
            disabled={!selectedOfficer || saving || !areasReadyForSave}
            onClick={handleSaveDelegation}
            className="gis-btn-primary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px]"
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            {saving ? 'Đang lưu...' : 'Lưu cấu hình phân quyền'}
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
            onClick={() => {
              setLoadError('');
              setReloadKey(key => key + 1);
            }}
            className="gis-btn-secondary min-h-[36px] [@media(pointer:coarse)]:min-h-[44px] px-2.5 py-1 text-xs font-semibold"
          >
            Thử lại
          </button>
        </div>
      )}
      {saveError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 px-3 py-2 text-sm text-rose-900 dark:text-rose-100"
        >
          {saveError}
        </div>
      )}

      {/* Main Layout: List of Officers + Delegation Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Officer Selector */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="gis-admin-list-heading text-sm font-semibold text-[var(--gis-text,#172c35)] tabular-nums">
              Cán bộ cấp dưới thuộc thẩm quyền ({subordinates.length})
            </h3>
          </div>

          {/* Filter by role for Admin & Super Admin */}
          {(isAdmin || isSuperAdmin) && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 p-1 bg-[var(--gis-surface,#ffffff)] rounded-xl border border-[var(--gis-border,#dce3e6)] text-xs">
                <button
                  type="button"
                  onClick={() => setRoleFilter('all')}
                  className={`flex-1 min-h-[36px] [@media(pointer:coarse)]:min-h-[44px] py-1.5 px-2 rounded-lg font-semibold transition-colors text-[13px] tabular-nums cursor-pointer ${
                    roleFilter === 'all'
                      ? 'bg-[var(--gis-primary,#1c4e3a)] text-[var(--gis-on-primary,#ffffff)]'
                      : 'text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)]'
                  }`}
                >
                  Tất cả ({subordinates.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRoleFilter('sub-admin')}
                  className={`flex-1 min-h-[36px] [@media(pointer:coarse)]:min-h-[44px] py-1.5 px-2 rounded-lg font-semibold transition-colors text-[13px] tabular-nums cursor-pointer ${
                    roleFilter === 'sub-admin'
                      ? 'bg-[var(--gis-primary,#1c4e3a)] text-[var(--gis-on-primary,#ffffff)]'
                      : 'text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)]'
                  }`}
                >
                  QL Ấp ({subAdminCount})
                </button>
                <button
                  type="button"
                  onClick={() => setRoleFilter('officer')}
                  className={`flex-1 min-h-[36px] [@media(pointer:coarse)]:min-h-[44px] py-1.5 px-2 rounded-lg font-semibold transition-colors text-[13px] tabular-nums cursor-pointer ${
                    roleFilter === 'officer'
                      ? 'bg-[var(--gis-primary,#1c4e3a)] text-[var(--gis-on-primary,#ffffff)]'
                      : 'text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)]'
                  }`}
                >
                  CA Viên ({officerCount})
                </button>
              </div>

              {/* Filter by Hamlet: one select instead of ~50 small text buttons. */}
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--gis-muted,#526170)]">
                <span>Lọc theo ấp</span>
                <select
                  value={hamletDelegationFilter}
                  onChange={e => setHamletDelegationFilter(e.target.value)}
                  className="min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg border border-[var(--gis-control-border,#84939c)] bg-[var(--gis-surface,#ffffff)] px-2.5 text-sm [@media(pointer:coarse)]:text-base text-[var(--gis-text,#172c35)]"
                >
                  {[
                    { id: 'all', label: 'Tất cả ấp' },
                    ...Array.from(new Set(scopedAreas.map(a => a.hamletName).filter(Boolean))).map(name => ({ id: name, label: name })),
                  ].map(h => (
                    <option key={h.id} value={h.id}>
                      {h.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {displayedSubordinates.length === 0 ? (
            <div className="p-6 text-center rounded-xl bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] text-xs text-[var(--gis-muted,#526170)]">
              Không có cán bộ nào phù hợp với bộ lọc.
            </div>
          ) : (
            <div className="space-y-2 max-h-[420px] lg:max-h-[680px] overflow-y-auto pr-0.5">
              {displayedSubordinates.map(off => {
                const isSelected = selectedOfficer?.id === off.id;
                const isSubAdminRole = off.role === 'sub-admin';
                return (
                  <button
                    key={off.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectOfficer(off)}
                    className={`w-full min-h-[44px] text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--gis-selected,#e8f1ec)] border-[var(--gis-primary,#1c4e3a)] dark:border-[var(--gis-accent-text,#a7dfbd)] text-[var(--gis-text,#172c35)]'
                        : 'bg-[var(--gis-surface,#ffffff)] border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-[var(--gis-text,#172c35)]">
                          {off.rank} {off.fullName}
                        </span>
                        <span
                          className={`text-xs px-1.5 py-0.5 rounded font-semibold border ${
                            isSubAdminRole
                              ? 'bg-sky-50 dark:bg-sky-950/70 text-sky-900 dark:text-sky-200 border-sky-200 dark:border-sky-800'
                              : 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                          }`}
                        >
                          {isSubAdminRole ? 'Cán bộ QL ấp' : 'Công an viên'}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--gis-muted,#526170)] mt-0.5">{off.position}</div>
                      {/* Only the facts the profile has: no empty "Số hiệu:" or bare separators. */}
                      <div className="text-xs text-[var(--gis-muted,#526170)] mt-1">
                        {[
                          off.badgeNumber && `Số hiệu ${off.badgeNumber}`,
                          off.assignedWard,
                          off.assignedHamlets?.length
                            ? off.assignedHamlets.length > 3
                              ? `${off.assignedHamlets.length} ấp được giao`
                              : off.assignedHamlets.join(', ')
                            : 'Chưa gán ấp',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                      {off.assignedStreets && off.assignedStreets.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {off.assignedStreets.map((st, i) => (
                            <span
                              key={i}
                              className="px-1.5 py-0.5 rounded bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)] text-xs text-[var(--gis-text,#172c35)]"
                            >
                              {st}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Permission Checklist & Road Assignment */}
        <div className="lg:col-span-8">
          {selectedOfficer ? (
            <div className="bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] rounded-xl p-4 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[var(--gis-border,#dce3e6)] gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-[var(--gis-accent-text,#1c4e3a)] font-semibold">Đang thiết lập thẩm quyền cho</span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded font-semibold border ${
                        selectedOfficer.role === 'sub-admin'
                          ? 'bg-sky-50 dark:bg-sky-950/70 text-sky-900 dark:text-sky-200 border-sky-200 dark:border-sky-800'
                          : 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                      }`}
                    >
                      {selectedOfficer.role === 'sub-admin' ? 'Cán bộ quản lý ấp (sub-admin)' : 'Công an viên (officer)'}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-[var(--gis-text,#172c35)] flex items-center gap-2 mt-1 flex-wrap">
                    <Award aria-hidden="true" className="w-5 h-5 text-amber-600 dark:text-amber-300" />
                    {selectedOfficer.rank} {selectedOfficer.fullName}
                    {selectedOfficer.badgeNumber && (
                      <span
                        data-id
                        className="text-xs px-2 py-0.5 rounded bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] tabular-nums"
                      >
                        Số hiệu {selectedOfficer.badgeNumber}
                      </span>
                    )}
                  </h2>
                </div>

                {selectedOfficer.unit && (
                  <div className="text-xs text-[var(--gis-muted,#526170)]">
                    Đơn vị: <strong className="text-[var(--gis-text,#172c35)]">{selectedOfficer.unit}</strong>
                  </div>
                )}
              </div>

              {/* Assignment of Hamlets (Địa bàn Ấp/Khu phố) */}
              <div className="space-y-2 p-4 rounded-xl bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)]">
                <p className="m-0 text-sm font-semibold text-[var(--gis-accent-text,#1c4e3a)] flex items-center gap-2">
                  <Building2 aria-hidden="true" className="w-4 h-4 shrink-0" />
                  {selectedOfficer.role === 'sub-admin'
                    ? 'Phân bổ địa bàn ấp / khu phố quản lý toàn diện:'
                    : 'Phân bổ ấp / khu phố trực thuộc thực nhiệm:'}
                </p>
                <p className="text-xs text-[var(--gis-muted,#526170)] m-0">
                  {selectedOfficer.role === 'sub-admin'
                    ? 'Chỉ định các ấp do cán bộ này trực tiếp quản lý dân cư và giám sát công an viên:'
                    : 'Chỉ định ấp mà công an viên này thực hiện tuần tra kiểm soát:'}
                </p>
                <AssignmentChecklist
                  label="Area assignments"
                  options={filteredScopedAreas.map(area => ({ value: String(area.id), label: area.hamletName }))}
                  selected={selectedHamletIds.map(String)}
                  onChange={values => setSelectedHamletIds(values.map(Number))}
                  emptyText={areasLoaded ? 'Chưa có ấp nào trong phạm vi quản lý.' : 'Đang tải danh sách ấp từ DB...'}
                />
                {outOfScopeHamletIds.length > 0 && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 text-xs text-amber-900 dark:text-amber-200"
                  >
                    <span className="tabular-nums">
                      Cán bộ đang có {outOfScopeHamletIds.length} mã ấp cũ hoặc ngoài phạm vi quản lý của bạn nên chưa thể lưu.
                    </span>
                    <button
                      type="button"
                      onClick={handleClearOutOfScopeHamlets}
                      className="gis-btn-secondary min-h-[36px] [@media(pointer:coarse)]:min-h-[44px] px-2.5 py-1 text-xs font-semibold"
                    >
                      Bỏ các ấp ngoài phạm vi để lưu
                    </button>
                  </div>
                )}
              </div>

              {/* Assignment of Streets and Alleys */}
              <div className="space-y-2 p-4 rounded-xl bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)]">
                <p className="m-0 text-sm font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <MapPin aria-hidden="true" className="w-4 h-4 shrink-0" />
                  {selectedOfficer.role === 'sub-admin'
                    ? 'Tuyến đường trọng điểm & mạng lưới hẻm thuộc ấp:'
                    : 'Tuyến đường, đoạn phố & tuyến hẻm phụ trách tuần tra trực tiếp:'}
                </p>
                <p className="text-xs text-[var(--gis-muted,#526170)] m-0">
                  Giao cụ thể các tuyến đường hoặc hẻm thuộc ấp để thực hiện tuần tra, giám sát an ninh trật tự:
                </p>
                <AssignmentChecklist
                  label="Road assignments from database"
                  disabled={!roadsLoaded || roadsError}
                  options={roadOptions.map(name => ({ value: name, label: name }))}
                  selected={assignedRoads}
                  onChange={values => setAssignedStreetsInput(values.join(', '))}
                  emptyText="Chưa có tuyến đường/hẻm trong các ấp đã chọn."
                />
                <p className="text-xs text-[var(--gis-muted,#526170)] tabular-nums m-0" role="status">
                  {roadStatusMessage}
                </p>
              </div>

              <AdministrativeDirectory onCommuneChange={setSelectedCommuneId} />

              {/* Toggles for Feature permissions */}
              <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-sm font-semibold text-[var(--gis-text,#172c35)] flex items-center gap-2">
                    <Sliders aria-hidden="true" className="w-4 h-4 text-[var(--gis-accent-text,#1c4e3a)]" />
                    Bảng phân quyền tính năng nghiệp vụ
                  </h3>
                  <span className="text-xs text-[var(--gis-muted,#526170)]">Bật để cấp quyền, Tắt để khóa tính năng</span>
                </div>
                {selectedOfficer?.permissionGroupName && (
                  <p className="text-xs text-[var(--gis-muted,#526170)]">
                    Nhóm quyền: <span className="font-semibold text-[var(--gis-text,#172c35)]">{selectedOfficer.permissionGroupName}</span>{' '}
                    (Super Admin đặt phạm vi được phép; quyền cụ thể do bạn chọn)
                  </p>
                )}
                {selectedOfficer && selectedGroup && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...permissions };
                      for (const item of permissionItems)
                        next[item.key] = selectedGroup.defaults.includes(item.key) && !lockReason(item.key);
                      setPermissions(next);
                      onShowToast('Đã điền quyền mặc định của nhóm. Bấm "Xác nhận & cập nhật quyền hạn" để lưu.');
                    }}
                    className="gis-btn-secondary min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Áp dụng mặc định của nhóm
                  </button>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {permissionItems.map(item => {
                    const isGranted = !!permissions[item.key];
                    const locked = !isGranted ? lockReason(item.key) : null;
                    const IconComp = item.icon;
                    return (
                      <div
                        key={item.key}
                        role="checkbox"
                        aria-checked={isGranted}
                        aria-disabled={locked ? true : undefined}
                        aria-label={item.title}
                        title={locked ?? undefined}
                        tabIndex={0}
                        onKeyDown={event => {
                          if (event.key === ' ' || event.key === 'Enter') {
                            event.preventDefault();
                            handleTogglePermission(item.key);
                          }
                        }}
                        onClick={() => handleTogglePermission(item.key)}
                        className={`min-h-[44px] p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                          locked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                        } ${
                          isGranted
                            ? 'bg-[var(--gis-selected,#e8f1ec)] border-[var(--gis-primary,#1c4e3a)] dark:border-[var(--gis-accent-text,#a7dfbd)]'
                            : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)] hover:border-[var(--gis-control-border,#84939c)]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="mt-0.5 text-[var(--gis-muted,#526170)] shrink-0">
                            <IconComp aria-hidden="true" className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[var(--gis-text,#172c35)] leading-snug">{item.title}</div>
                            <div className="text-xs text-[var(--gis-muted,#526170)] mt-0.5 leading-relaxed">{item.desc}</div>
                            {locked && (
                              <div className="text-xs text-amber-800 dark:text-amber-300 mt-1 flex items-center gap-1">
                                <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{locked}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 mt-0.5">
                          <div
                            className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                              isGranted
                                ? 'bg-[var(--gis-primary,#1c4e3a)] border-[var(--gis-primary,#1c4e3a)] text-[var(--gis-on-primary,#ffffff)]'
                                : 'border-[var(--gis-control-border,#84939c)] bg-[var(--gis-surface,#ffffff)]'
                            }`}
                          >
                            <Check className={`w-3.5 h-3.5 ${isGranted ? 'visible' : 'invisible'}`} aria-hidden="true" />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] md:static z-10 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 bg-[var(--gis-surface,#ffffff)] border-t border-[var(--gis-border,#dce3e6)] flex justify-end">
                <button
                  type="button"
                  disabled={saving || !areasReadyForSave}
                  onClick={handleSaveDelegation}
                  className="gis-btn-primary w-full sm:w-auto min-h-[44px] py-2.5 px-6 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Xác nhận & cập nhật quyền hạn'}
                </button>
              </div>
            </div>
          ) : (
            <div className="p-12 text-center rounded-xl bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] text-[var(--gis-muted,#526170)] text-sm">
              Vui lòng chọn một cán bộ ở danh sách bên trái để phân quyền.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
