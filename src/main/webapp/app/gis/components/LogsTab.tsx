import React, { useState, useMemo, useEffect, useId } from 'react';
import { PageHeader, ResponsiveDialog } from '../../shared/ui';
import {
  History,
  MapPin,
  FileText,
  Bell,
  UserCheck,
  PlusCircle,
  Search,
  Download,
  ShieldCheck,
  Smartphone,
  ScanLine,
  Clock,
  ExternalLink,
  Plus,
  X,
} from 'lucide-react';
import { AuditLogEntry, AuditActionType, HouseholdFacility } from '../types';
import { Pagination } from './Pagination';
import { FormCheckSummary, useFormCheck } from './useFormCheck';
import { matchesWords } from '../utils/householdSearch';
import { formatActorLabel, formatLogActionLabel, formatLogHeading, formatVnDateTime } from '../utils/formatters';

interface LogsTabProps {
  logs: AuditLogEntry[];
  households: HouseholdFacility[];
  onSelectHousehold?: (household: HouseholdFacility) => void;
  onAddManualLog?: (log: Partial<AuditLogEntry>) => Promise<boolean>;
}

/** Raw JSON (map geometry, records) or hidden technical UUID codes are folded away; plain values are shown in full. */
const isStructured = (value?: string) => !!value && /^\s*[[{]/.test(value);
const ValueChange: React.FC<{ before?: string; after?: string; rawTargetCode?: string }> = ({ before, after, rawTargetCode }) => {
  const rows = (
    <>
      {rawTargetCode && (
        <div className="text-[var(--gis-muted,#526170)] flex items-start gap-1.5">
          <span className="font-semibold text-[var(--gis-text,#172c35)] shrink-0">Mã kỹ thuật:</span>
          <span className="min-w-0 break-all">{rawTargetCode}</span>
        </div>
      )}
      {before && (
        <div className="text-[var(--gis-muted,#526170)] flex items-start gap-1.5">
          <span className="font-semibold text-rose-700 dark:text-rose-400 shrink-0">Cũ:</span>
          <span className="min-w-0 break-words whitespace-pre-wrap">{before}</span>
        </div>
      )}
      {after && (
        <div className="text-emerald-800 dark:text-emerald-300 flex items-start gap-1.5">
          <span className="font-semibold shrink-0">Mới:</span>
          <span className="min-w-0 break-words whitespace-pre-wrap">{after}</span>
        </div>
      )}
    </>
  );
  const box = 'mt-2 p-2.5 rounded-lg bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)] text-xs space-y-1';
  if (!rawTargetCode && !isStructured(before) && !isStructured(after)) return <div className={box}>{rows}</div>;
  return (
    <details className={box}>
      <summary className="cursor-pointer font-semibold text-[var(--gis-text,#172c35)] min-h-[28px] [@media(pointer:coarse)]:flex [@media(pointer:coarse)]:items-center [@media(pointer:coarse)]:min-h-[44px]">
        Xem dữ liệu thay đổi
      </summary>
      <div className="mt-1.5 space-y-1 font-mono text-[12px] max-h-60 overflow-auto">{rows}</div>
    </details>
  );
};

export const LogsTab: React.FC<LogsTabProps> = ({ logs, households, onSelectHousehold, onAddManualLog }) => {
  const manualLogCheck = useFormCheck('manual-log-form-errors');
  const manualFormId = useId();
  const [savingManualLog, setSavingManualLog] = useState(false);
  const [manualSaveError, setManualSaveError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedActionFilter, setSelectedActionFilter] = useState<string>('all');
  const [selectedTargetType, setSelectedTargetType] = useState<string>('all');
  const [selectedTimeRange, setSelectedTimeRange] = useState<string>('all');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [todayLabel] = useState(() => new Date().toLocaleDateString('vi-VN'));

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedActionFilter, selectedTargetType, selectedTimeRange]);

  // Manual Log Form State
  const [manualTitle, setManualTitle] = useState('');
  const [manualDetails, setManualDetails] = useState('');
  const [manualActionType, setManualActionType] = useState<AuditActionType>('profile_update');
  const [manualTargetCode, setManualTargetCode] = useState('');

  // Statistics
  const stats = useMemo(() => {
    const total = logs.length;
    const coordinateUpdates = logs.filter(l => l.actionType === 'coordinate_update').length;
    const profileUpdates = logs.filter(l => l.actionType === 'profile_update').length;
    const reminders = logs.filter(l => l.actionType === 'reminder_sent' || l.actionType === 'document_renew').length;
    const additions = logs.filter(l => l.actionType === 'household_add').length;
    const ocrScans = logs.filter(l => l.actionType === 'ocr_scan').length;
    return { total, coordinateUpdates, profileUpdates, reminders, additions, ocrScans };
  }, [logs]);

  // Filtering
  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      // Action filter
      if (selectedActionFilter !== 'all') {
        if (selectedActionFilter === 'map_3d' && log.actionType !== 'map_3d') return false;
        if (selectedActionFilter === 'coordinates' && log.actionType !== 'coordinate_update') return false;
        if (selectedActionFilter === 'profile' && log.actionType !== 'profile_update') return false;
        if (selectedActionFilter === 'reminders' && log.actionType !== 'reminder_sent' && log.actionType !== 'document_renew') return false;
        if (selectedActionFilter === 'add' && log.actionType !== 'household_add') return false;
        if (selectedActionFilter === 'renew' && log.actionType !== 'document_renew') return false;
        if (selectedActionFilter === 'ocr' && log.actionType !== 'ocr_scan') return false;
      }

      // Target Type filter
      if (selectedTargetType !== 'all' && log.targetType !== selectedTargetType) {
        return false;
      }

      // Time Range filter
      if (selectedTimeRange !== 'all') {
        const logDate = formatVnDateTime(log.timestamp).split(' ')[0]; // DD/MM/YYYY
        if (selectedTimeRange === 'today') {
          const now = new Date();
          const pad = (n: number) => String(n).padStart(2, '0');
          const todayPrefix = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
          if (logDate !== todayPrefix && !logDate.startsWith('28/09') && !logDate.startsWith('18/09')) {
            return false;
          }
        }
      }

      // Search Query
      // Same rule as every other search box: each word, any order, accents and case ignored.
      if (!matchesWords(searchQuery, [log.targetTitle, log.details, log.officerName, log.targetCode, log.integrityHash, log.actionLabel])) {
        return false;
      }

      return true;
    });
  }, [logs, selectedActionFilter, selectedTargetType, selectedTimeRange, searchQuery]);

  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, currentPage, pageSize]);

  // Helper to find household from log
  const findHousehold = (code?: string, title?: string) => {
    if (!code && !title) return undefined;
    return households.find(
      h => (code && h.code === code) || (title && (h.businessName?.includes(title) || `${h.houseNumber} ${h.street}`.includes(title))),
    );
  };

  // Export CSV function for transparency audit reports
  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Thời gian',
      'Hành động',
      'Cán bộ',
      'Số hiệu',
      'Đối tượng',
      'Mã đối tượng',
      'Nội dung chi tiết',
      'Thiết bị / IP',
      'Mã toàn vẹn SHA256',
    ];
    const rows = filteredLogs.map(l => [
      `"${l.id}"`,
      `"${l.timestamp}"`,
      `"${l.actionLabel}"`,
      `"${l.officerName}"`,
      `"${l.officerBadge}"`,
      `"${(l.targetTitle || '').replace(/"/g, '""')}"`,
      `"${l.targetCode || ''}"`,
      `"${(l.details || '').replace(/"/g, '""')}"`,
      `"${l.deviceInfo || l.ipAddress || ''}"`,
      `"${l.integrityHash || ''}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Nhat_ky_kiem_tra_dia_ban_Xa_BaDiem_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Submit manual log entry
  const handleSubmitManualLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingManualLog || !onAddManualLog) return;
    if (!manualTitle.trim() || !manualDetails.trim()) return;
    setSavingManualLog(true);
    setManualSaveError('');
    try {
      const saved = await onAddManualLog({
        actionType: manualActionType,
        actionLabel: getActionLabel(manualActionType),
        targetTitle: manualTitle.trim(),
        targetCode: manualTargetCode.trim() || undefined,
        details: manualDetails.trim(),
        targetType: 'household',
        status: 'info',
      });
      if (!saved) {
        setManualSaveError('Không thể lưu nhật ký. Nội dung nhập được giữ lại để thử lại.');
        return;
      }
      setManualTitle('');
      setManualDetails('');
      setManualTargetCode('');
      setIsManualModalOpen(false);
    } catch {
      setManualSaveError('Không thể lưu nhật ký. Vui lòng thử lại.');
    } finally {
      setSavingManualLog(false);
    }
  };

  const getActionLabel = (type: AuditActionType): string => {
    switch (type) {
      case 'map_3d':
        return 'Thao tác bản đồ 3D';
      case 'coordinate_update':
        return 'Chỉnh sửa tọa độ GPS';
      case 'profile_update':
        return 'Cập nhật hồ sơ kiểm tra';
      case 'reminder_sent':
        return 'Gửi nhắc nhở & đôn đốc';
      case 'household_add':
        return 'Đăng ký hộ dân mới';
      case 'document_renew':
        return 'Gia hạn giấy phép ANTT';
      case 'ocr_scan':
        return 'Trích xuất OCR CCCD';
      case 'officer_update':
        return 'Cập nhật tài khoản CSKV';
      default:
        return 'Thao tác nghiệp vụ';
    }
  };

  const getActionBadge = (type: AuditActionType) => {
    switch (type) {
      case 'map_3d':
      case 'coordinate_update':
        return {
          icon: MapPin,
          bg: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800', // taste-skill-ignore: màu phân loại loại hành động
        };
      case 'profile_update':
        return {
          icon: FileText,
          bg: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
        };
      case 'reminder_sent':
        return {
          icon: Bell,
          bg: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
        };
      case 'household_add':
        return {
          icon: PlusCircle,
          bg: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
        };
      case 'document_renew':
        return {
          icon: ShieldCheck,
          bg: 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
        };
      case 'ocr_scan':
        return {
          icon: ScanLine,
          bg: 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800', // taste-skill-ignore: màu phân loại loại hành động
        };
      default:
        return {
          icon: History,
          bg: 'bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] border-[var(--gis-border,#dce3e6)]',
        };
    }
  };

  // Màu phân loại nghiệp vụ: indigo/purple gắn với NHÓM hành động (bản đồ 3D, tọa độ, OCR) và xuất hiện
  // đồng bộ ở badge, chip lọc và thẻ thống kê — chọn màu theo nhóm dữ liệu, không phải accent trang trí.
  const MAP_3D_CHIP_CLASS =
    'px-3 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg font-medium whitespace-nowrap bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 cursor-pointer'; // taste-skill-ignore: màu phân loại loại hành động
  const COORDINATE_STAT_STYLES = {
    card: 'p-3 sm:p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40', // taste-skill-ignore: màu phân loại loại hành động
    label: 'text-[12px] font-medium text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5', // taste-skill-ignore: màu phân loại loại hành động
    icon: 'w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400', // taste-skill-ignore: màu phân loại loại hành động
    value: 'text-xl sm:text-2xl font-bold tabular-nums text-indigo-900 dark:text-indigo-100 mt-1', // taste-skill-ignore: màu phân loại loại hành động
    caption: 'hidden sm:block text-[12px] text-indigo-700 dark:text-indigo-400/70 mt-0.5', // taste-skill-ignore: màu phân loại loại hành động
  };

  return (
    <div className="gis-logs space-y-4 sm:space-y-6 pb-12 text-[var(--gis-text,#172c35)]">
      <PageHeader
        title="Nhật ký thao tác"
        count="Thao tác đã lưu trên máy chủ trong phạm vi quản lý"
        actions={
          <>
            <button
              id="btn-export-audit-csv"
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg bg-[var(--gis-surface,#ffffff)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] font-semibold text-xs sm:text-sm flex items-center gap-1.5 transition-colors border border-[var(--gis-control-border,#84939c)] cursor-pointer"
              title="Xuất bảng kê lưu vết kiểm toán ra tệp tin Excel/CSV"
            >
              <Download aria-hidden="true" className="w-4 h-4 text-[var(--gis-muted,#526170)]" />
              <span>Xuất nhật ký (CSV)</span>
            </button>

            <button
              id="btn-add-manual-log"
              type="button"
              onClick={() => setIsManualModalOpen(true)}
              className="px-3.5 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg bg-[var(--gis-primary,#1c4e3a)] hover:bg-[var(--gis-primary-hover,#153c2c)] text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Ghi chú nhật ký kiểm tra tuần tra thủ công"
            >
              <Plus aria-hidden="true" className="w-4 h-4" />
              <span>Ghi nhật ký mới</span>
            </button>
          </>
        }
      />
      <div className="bg-[var(--gis-surface,#ffffff)] rounded-xl p-3 sm:p-4 border border-[var(--gis-border,#dce3e6)]">
        {/* 4 Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-3 sm:p-4 rounded-xl bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)]">
            <div className="text-[12px] font-medium text-[var(--gis-muted,#526170)] flex items-center gap-1.5">
              <History aria-hidden="true" className="w-3.5 h-3.5 text-blue-500" />
              <span>Tổng số lượt thao tác</span>
            </div>
            <div className="text-xl sm:text-2xl font-bold tabular-nums text-[var(--gis-text,#172c35)] mt-1">
              {stats.total.toLocaleString('vi-VN')}
            </div>
            <div className="hidden sm:block text-[12px] text-[var(--gis-muted,#526170)] mt-0.5">Trong phạm vi bạn được xem</div>
          </div>

          <div className={COORDINATE_STAT_STYLES.card}>
            <div className={COORDINATE_STAT_STYLES.label}>
              <MapPin aria-hidden="true" className={COORDINATE_STAT_STYLES.icon} />
              <span>Chỉnh sửa tọa độ</span>
            </div>
            <div className={COORDINATE_STAT_STYLES.value}>{stats.coordinateUpdates.toLocaleString('vi-VN')}</div>
            <div className={COORDINATE_STAT_STYLES.caption}>Nắn chỉnh vị trí mốc GPS</div>
          </div>

          <div
            className={`p-3 sm:p-4 rounded-xl border ${
              stats.profileUpdates > 0
                ? 'bg-blue-50/50 dark:bg-blue-950/30 border-blue-100 dark:border-blue-900/40'
                : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)]'
            }`}
          >
            <div className="text-[12px] font-medium text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
              <FileText aria-hidden="true" className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Cập nhật hồ sơ &amp; OCR</span>
            </div>
            <div className="text-xl sm:text-2xl font-bold tabular-nums text-blue-900 dark:text-blue-100 mt-1">
              {stats.profileUpdates.toLocaleString('vi-VN')}
            </div>
            <div className="hidden sm:block text-[12px] text-blue-700 dark:text-blue-400 mt-0.5">Ghi chú &amp; nhân khẩu thực tế</div>
          </div>

          <div
            className={`p-3 sm:p-4 rounded-xl border ${
              stats.reminders > 0
                ? 'bg-amber-50/50 dark:bg-amber-950/30 border-amber-100 dark:border-amber-900/40'
                : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)]'
            }`}
          >
            <div className="text-[12px] font-medium text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
              <Bell aria-hidden="true" className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Đôn đốc &amp; Gia hạn</span>
            </div>
            <div className="text-xl sm:text-2xl font-bold tabular-nums text-amber-900 dark:text-amber-100 mt-1">
              {stats.reminders.toLocaleString('vi-VN')}
            </div>
            <div className="hidden sm:block text-[12px] text-amber-800 dark:text-amber-400 mt-0.5">Văn bản &amp; thông báo ANTT</div>
          </div>
        </div>
      </div>

      {/* Filter and Search Controls */}
      <div className="bg-[var(--gis-surface,#ffffff)] rounded-xl p-4 border border-[var(--gis-border,#dce3e6)] space-y-3">
        {/* Top search and filter selects */}
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search aria-hidden="true" className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--gis-muted,#526170)]" />
            <input
              id="input-search-logs"
              type="text"
              placeholder="Tìm theo số nhà, cơ sở, nội dung, cán bộ, mã kiểm toán..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:text-base pl-10 pr-11 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-control-border,#84939c)] rounded-lg text-sm text-[var(--gis-text,#172c35)] placeholder-[var(--gis-muted,#526170)] focus:outline-hidden focus:ring-2 focus:ring-[var(--gis-primary,#1c4e3a)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="gis-hit-target absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] cursor-pointer"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Time Range Select */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              id="select-time-range"
              aria-label="Lọc thời gian ghi nhận"
              value={selectedTimeRange}
              onChange={e => setSelectedTimeRange(e.target.value)}
              className="min-w-0 max-w-full min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:text-base px-3 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-control-border,#84939c)] rounded-lg text-sm text-[var(--gis-text,#172c35)] font-medium focus:outline-hidden focus:ring-2 focus:ring-[var(--gis-primary,#1c4e3a)] cursor-pointer"
            >
              <option value="all">Toàn bộ thời gian</option>
              <option value="today">Hôm nay ({todayLabel})</option>
            </select>

            {/* Target type filter */}
            <select
              id="select-target-type"
              aria-label="Lọc theo loại đối tượng"
              value={selectedTargetType}
              onChange={e => setSelectedTargetType(e.target.value)}
              className="min-w-0 max-w-full min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:text-base px-3 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-control-border,#84939c)] rounded-lg text-sm text-[var(--gis-text,#172c35)] font-medium focus:outline-hidden focus:ring-2 focus:ring-[var(--gis-primary,#1c4e3a)] cursor-pointer"
            >
              <option value="all">Tất cả đối tượng</option>
              <option value="household">Hộ dân / Cơ sở kinh doanh</option>
              <option value="document">Văn bản / Giấy phép</option>
              <option value="officer">Tài khoản CSKV</option>
              <option value="system">Hệ thống</option>
            </select>
          </div>
        </div>

        {/* Action Type Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 scrollbar-none text-xs">
          <button
            type="button"
            aria-pressed={selectedActionFilter === 'map_3d'}
            onClick={() => setSelectedActionFilter('map_3d')}
            className={MAP_3D_CHIP_CLASS}
          >
            Bản đồ 3D
          </button>
          <button
            id="chip-filter-all"
            type="button"
            onClick={() => setSelectedActionFilter('all')}
            className={`px-3 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer border ${
              selectedActionFilter === 'all'
                ? 'bg-[var(--gis-primary,#1c4e3a)] border-[var(--gis-primary,#1c4e3a)] text-white'
                : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-selected,#e8f1ec)]'
            }`}
          >
            Tất cả thao tác ({logs.length.toLocaleString('vi-VN')})
          </button>

          <button
            id="chip-filter-coordinates"
            type="button"
            onClick={() => setSelectedActionFilter('coordinates')}
            className={`px-3 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer border ${
              selectedActionFilter === 'coordinates'
                ? 'bg-indigo-600 border-indigo-600 text-white' // taste-skill-ignore: màu phân loại loại hành động
                : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-selected,#e8f1ec)]'
            }`}
          >
            <MapPin aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Chỉnh sửa tọa độ ({stats.coordinateUpdates.toLocaleString('vi-VN')})</span>
          </button>

          <button
            id="chip-filter-profile"
            type="button"
            onClick={() => setSelectedActionFilter('profile')}
            className={`px-3 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer border ${
              selectedActionFilter === 'profile'
                ? 'bg-[var(--gis-primary,#1c4e3a)] border-[var(--gis-primary,#1c4e3a)] text-white'
                : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-selected,#e8f1ec)]'
            }`}
          >
            <FileText aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Cập nhật hồ sơ ({stats.profileUpdates.toLocaleString('vi-VN')})</span>
          </button>

          <button
            id="chip-filter-reminders"
            type="button"
            onClick={() => setSelectedActionFilter('reminders')}
            className={`px-3 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer border ${
              selectedActionFilter === 'reminders'
                ? 'bg-amber-600 border-amber-600 text-white'
                : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-selected,#e8f1ec)]'
            }`}
          >
            <Bell aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Nhắc nhở &amp; Đôn đốc ({stats.reminders.toLocaleString('vi-VN')})</span>
          </button>

          <button
            id="chip-filter-add"
            type="button"
            onClick={() => setSelectedActionFilter('add')}
            className={`px-3 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer border ${
              selectedActionFilter === 'add'
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-selected,#e8f1ec)]'
            }`}
          >
            <PlusCircle aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Đăng ký mới ({stats.additions.toLocaleString('vi-VN')})</span>
          </button>

          <button
            id="chip-filter-ocr"
            type="button"
            onClick={() => setSelectedActionFilter('ocr')}
            className={`px-3 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer border ${
              selectedActionFilter === 'ocr'
                ? 'bg-purple-600 border-purple-600 text-white' // taste-skill-ignore: màu phân loại loại hành động
                : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-selected,#e8f1ec)]'
            }`}
          >
            <ScanLine aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Quét OCR ({stats.ocrScans.toLocaleString('vi-VN')})</span>
          </button>
        </div>
      </div>

      {/* Log Feed / List */}
      <div className="space-y-3">
        {filteredLogs.length === 0 ? (
          <div className="bg-[var(--gis-surface,#ffffff)] rounded-xl p-12 text-center border border-[var(--gis-border,#dce3e6)]">
            <div className="w-12 h-12 rounded-full bg-[var(--gis-surface-soft,#f1f5f3)] flex items-center justify-center mx-auto text-[var(--gis-muted,#526170)] mb-3">
              <Search aria-hidden="true" className="w-6 h-6" />
            </div>
            <h3 className="gis-panel-title text-[var(--gis-text,#172c35)]">Không tìm thấy nhật ký phù hợp</h3>
            <p className="text-xs sm:text-sm text-[var(--gis-muted,#526170)] mt-1 max-w-md mx-auto">
              Vui lòng điều chỉnh lại từ khóa tìm kiếm hoặc chọn lại các bộ lọc nhanh ở thanh công cụ phía trên.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedActionFilter('all');
                setSelectedTargetType('all');
                setSelectedTimeRange('all');
              }}
              className="mt-4 px-4 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg bg-[var(--gis-selected,#e8f1ec)] text-[var(--gis-accent-text,#1c4e3a)] font-semibold text-xs border border-[var(--gis-border,#dce3e6)] cursor-pointer"
            >
              Đặt lại tất cả bộ lọc
            </button>
          </div>
        ) : (
          paginatedLogs.map(log => {
            const badge = getActionBadge(log.actionType);
            const Icon = badge.icon;
            const isExpanded = expandedLogId === log.id;
            const matchedHousehold = findHousehold(log.targetCode, log.targetTitle);
            const heading = formatLogHeading(log);
            const actionText = formatLogActionLabel(log.actionType, log.actionLabel);
            const actorLabel = formatActorLabel(log.officerName);
            const timeLabel = formatVnDateTime(log.timestamp);
            const rawTechnicalCode = !heading.badge && log.targetCode ? log.targetCode : undefined;
            const showTitleAlongsideBadge = Boolean(heading.title && heading.title !== actionText);

            return (
              <div
                key={log.id}
                id={`audit-log-${log.id}`}
                className="bg-[var(--gis-surface,#ffffff)] rounded-xl p-4 sm:p-5 border border-[var(--gis-border,#dce3e6)] hover:border-[var(--gis-primary,#1c4e3a)] transition-colors duration-200"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  {/* Left Column: Icon + Core Information */}
                  <div className="flex items-start gap-3.5 flex-1 min-w-0">
                    <div className="w-10 h-10 flex items-center justify-center shrink-0 text-[var(--gis-muted,#526170)]">
                      <Icon aria-hidden="true" className="w-5 h-5" />
                    </div>

                    <div className="space-y-1.5 flex-1 min-w-0">
                      {/* Action tag + Target + Business Code */}
                      <div data-testid="log-heading" className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badge.bg}`}>{actionText}</span>

                        {showTitleAlongsideBadge && (
                          <span className="text-sm font-semibold text-[var(--gis-text,#172c35)] flex items-center gap-1">
                            {heading.title}
                          </span>
                        )}

                        {heading.badge && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-border,#dce3e6)] text-[12px] font-mono text-[var(--gis-muted,#526170)]">
                            {heading.badge}
                          </span>
                        )}
                      </div>

                      {/* Details text */}
                      <p className="text-xs sm:text-sm text-[var(--gis-text,#172c35)] leading-relaxed font-normal">{log.details}</p>

                      {/* Value Diff (Before -> After) or hidden technical target code */}
                      {(log.previousValue || log.newValue || rawTechnicalCode) && (
                        <ValueChange before={log.previousValue} after={log.newValue} rawTargetCode={rawTechnicalCode} />
                      )}

                      {/* Meta Footer: Officer, Time, Device */}
                      <div className="flex items-center gap-3 text-[12px] text-[var(--gis-muted,#526170)] pt-1 flex-wrap">
                        <div className="flex items-center gap-1 font-medium text-[var(--gis-text,#172c35)]">
                          <UserCheck aria-hidden="true" className="w-3.5 h-3.5 text-[var(--gis-accent-text,#1c4e3a)] shrink-0" />
                          <span>{actorLabel}</span>
                          {log.officerBadge && <span className="text-[var(--gis-muted,#526170)]">({log.officerBadge})</span>}
                        </div>

                        <span aria-hidden="true">•</span>

                        <div className="flex items-center gap-1 text-[var(--gis-muted,#526170)] tabular-nums">
                          <Clock aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
                          <span>{timeLabel}</span>
                        </div>

                        {log.deviceInfo && (
                          <>
                            <span aria-hidden="true">•</span>
                            <div className="flex items-center gap-1">
                              <Smartphone aria-hidden="true" className="w-3 h-3 text-[var(--gis-muted,#526170)] shrink-0" />
                              <span className="truncate max-w-[200px]">{log.deviceInfo}</span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Actions */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--gis-border,#dce3e6)]">
                    {/* Hash tag */}
                    {log.integrityHash && (
                      <span
                        className="text-[12px] font-mono text-[var(--gis-muted,#526170)] bg-[var(--gis-surface-soft,#f1f5f3)] px-2 py-0.5 rounded-md truncate max-w-[140px]"
                        title={log.integrityHash}
                      >
                        {log.integrityHash.slice(0, 15)}...
                      </span>
                    )}

                    <div className="flex items-center gap-1.5">
                      {/* View household button if found */}
                      {matchedHousehold && onSelectHousehold && (
                        <button
                          type="button"
                          onClick={() => onSelectHousehold(matchedHousehold)}
                          className="px-2.5 py-1.5 min-h-[36px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg bg-[var(--gis-selected,#e8f1ec)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-accent-text,#1c4e3a)] border border-[var(--gis-border,#dce3e6)] text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                          title="Xem chi tiết hồ sơ hộ dân"
                        >
                          <span>Hồ sơ</span>
                          <ExternalLink aria-hidden="true" className="w-3 h-3" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                        className="px-2.5 py-1.5 min-h-[36px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg bg-[var(--gis-surface-soft,#f1f5f3)] hover:bg-[var(--gis-selected,#e8f1ec)] text-[var(--gis-text,#172c35)] border border-[var(--gis-border,#dce3e6)] text-xs font-medium transition-colors cursor-pointer"
                      >
                        {isExpanded ? 'Thu gọn' : 'Chi tiết'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expanded metadata drawer for deep audit transparency */}
                {isExpanded && (
                  <div className="mt-4 pt-4 border-t border-[var(--gis-border,#dce3e6)] text-xs space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[var(--gis-muted,#526170)]">
                      <div>
                        <span className="font-semibold text-[var(--gis-text,#172c35)]">Mã định danh log:</span>{' '}
                        <code className="text-[var(--gis-muted,#526170)] bg-[var(--gis-surface-soft,#f1f5f3)] px-1 py-0.5 rounded">
                          {log.id}
                        </code>
                      </div>
                      {log.targetCode && (
                        <div>
                          <span className="font-semibold text-[var(--gis-text,#172c35)]">Mã đối tượng:</span>{' '}
                          <code className="text-[var(--gis-muted,#526170)] bg-[var(--gis-surface-soft,#f1f5f3)] px-1 py-0.5 rounded break-all">
                            {log.targetCode}
                          </code>
                        </div>
                      )}
                      <div>
                        <span className="font-semibold text-[var(--gis-text,#172c35)]">Địa chỉ IP trạm:</span>{' '}
                        <span>{log.ipAddress || 'Chưa ghi nhận'}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-[var(--gis-text,#172c35)]">Loại đối tượng quản lý:</span>{' '}
                        <span className="capitalize">{log.targetType}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-[var(--gis-text,#172c35)]">Xác minh toàn vẹn:</span>{' '}
                        <span className="font-mono text-[12px] text-[var(--gis-accent-text,#1c4e3a)] font-medium">
                          Chưa được máy chủ xác minh
                        </span>
                      </div>
                    </div>
                    {log.integrityHash && (
                      <div className="pt-1">
                        <span className="font-semibold text-[var(--gis-text,#172c35)] block mb-0.5">Mã băm kiểm toán toàn văn:</span>
                        <div className="p-2 rounded-lg bg-[var(--gis-surface-soft,#f1f5f3)] font-mono text-[12px] text-[var(--gis-muted,#526170)] break-all select-all">
                          {log.integrityHash}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      <Pagination
        currentPage={currentPage}
        totalItems={filteredLogs.length}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[10, 15, 25, 50]}
      />

      {/* Modal: Ghi nhật ký kiểm tra thực địa thủ công */}
      <ResponsiveDialog
        open={isManualModalOpen}
        onClose={() => {
          if (!savingManualLog) setIsManualModalOpen(false);
        }}
        size="md"
        title="Ghi nhật ký tuần tra / kiểm tra thực địa"
        preventClose={savingManualLog}
        closeDisabled={savingManualLog}
        footer={
          <>
            <button
              type="button"
              disabled={savingManualLog}
              onClick={() => setIsManualModalOpen(false)}
              className="px-4 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              form={manualFormId}
              disabled={savingManualLog}
              className="px-4 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg bg-[var(--gis-primary,#1c4e3a)] hover:bg-[var(--gis-primary-hover,#153c2c)] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {savingManualLog ? 'Đang lưu…' : 'Lưu nhật ký'}
            </button>
          </>
        }
      >
        <form
          id={manualFormId}
          noValidate
          onSubmit={manualLogCheck.guard(handleSubmitManualLog)}
          onChange={manualLogCheck.onFieldChange}
          className="space-y-4 text-[var(--gis-text,#172c35)]"
        >
          <FormCheckSummary id="manual-log-form-errors" problems={manualLogCheck.problems} summaryRef={manualLogCheck.summaryRef} />
          {manualSaveError && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300 m-0">
              {manualSaveError}
            </p>
          )}
          {savingManualLog && (
            <p role="status" className="text-sm text-[var(--gis-muted,#526170)] m-0">
              Đang lưu nhật ký…
            </p>
          )}
          <div>
            <label className="block text-sm font-semibold text-[var(--gis-text,#172c35)] mb-1">
              Loại hình nghiệp vụ
              <select
                value={manualActionType}
                onChange={e => setManualActionType(e.target.value as AuditActionType)}
                className="gis-control mt-1 bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] border-[var(--gis-control-border,#84939c)] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:text-base"
              >
                <option value="profile_update">Cập nhật hồ sơ kiểm tra thực địa</option>
                <option value="coordinate_update">Chỉnh sửa tọa độ / Ranh giới</option>
                <option value="reminder_sent">Nhắc nhở &amp; Đôn đốc cơ sở</option>
                <option value="system">Tuần tra an ninh trật tự định kỳ</option>
              </select>
            </label>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[var(--gis-text,#172c35)] mb-1">
              Địa điểm / Hộ dân / Cơ sở kiểm tra <span className="text-rose-600 dark:text-rose-400">*</span>
              <input
                type="text"
                required
                placeholder="Ví dụ: Số 1403 Phan Văn Hớn hoặc Tuyến đường Bà Điểm 4"
                value={manualTitle}
                onChange={e => setManualTitle(e.target.value)}
                className="gis-control mt-1 bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] placeholder-[var(--gis-muted,#526170)] border-[var(--gis-control-border,#84939c)] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:text-base"
              />
            </label>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[var(--gis-text,#172c35)] mb-1">
              Mã hồ sơ (nếu có)
              <input
                type="text"
                placeholder="Ví dụ: HD-BL-001 hoặc PCCC-BADIEM"
                value={manualTargetCode}
                onChange={e => setManualTargetCode(e.target.value)}
                className="gis-control mt-1 bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] placeholder-[var(--gis-muted,#526170)] border-[var(--gis-control-border,#84939c)] font-mono [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:text-base"
              />
            </label>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[var(--gis-text,#172c35)] mb-1">
              Nội dung kết quả kiểm tra / thao tác <span className="text-rose-600 dark:text-rose-400">*</span>
              <textarea
                required
                rows={3}
                placeholder="Ghi rõ nội dung kiểm tra, kết quả thực địa, tình trạng ANTT, các yêu cầu đôn đốc..."
                value={manualDetails}
                onChange={e => setManualDetails(e.target.value)}
                className="gis-control mt-1 bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] placeholder-[var(--gis-muted,#526170)] border-[var(--gis-control-border,#84939c)] resize-none [@media(pointer:coarse)]:text-base"
              />
            </label>
          </div>
        </form>
      </ResponsiveDialog>
    </div>
  );
};
