import React, { useState, useMemo, useEffect } from 'react';
import {
  Building,
  Store,
  AlertTriangle,
  Users,
  ArrowRight,
  CheckCircle2,
  UserCheck,
  Boxes,
  BedDouble,
  FileText,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { AuditLogEntry, DocumentRecord, HouseholdFacility, NavigationTab } from '../types';
import { formatActorLabel, formatLogActionLabel, formatLogHeading, formatVnDateTime, stripEmbeddedUuids } from '../utils/formatters';
import { getEffectiveResidentsList } from '../utils/residentRosterUtils';
import { Pagination } from './Pagination';
import { OverviewSummary } from '../services/overviewApi';
import { StatusPill } from '../../shared/ui';

export interface OverviewTabProps {
  households: HouseholdFacility[];
  onNavigateTab: (tab: NavigationTab) => void;
  canNavigate?: (tab: NavigationTab) => boolean;
  onOpenExpiringDocuments?: () => void;
  onSelectHousehold: (household: HouseholdFacility) => void;
  summary?: OverviewSummary;
  warningPagination?: { page: number; size: number; onPageChange: (page: number) => void; onPageSizeChange: (size: number) => void };
  /** "Biến động địa bàn", shown right after "Cần chú ý". */
  movement?: React.ReactNode;
  expiringDocumentCount?: number | null;
  expiringDocumentsLoading?: boolean;
  expiringDocumentsError?: string;
  onRetryExpiringDocuments?: () => void;
  recentLogs?: AuditLogEntry[];
  recentLogsLoading?: boolean;
  recentLogsError?: string;
  onRetryRecentLogs?: () => void;
}

const MOBILE_QUICK_TILES: { tab: NavigationTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { tab: 'households', label: 'Hộ dân', icon: Users },
  { tab: 'residents', label: 'Nhân khẩu', icon: UserCheck },
  { tab: 'field-3d-map', label: 'Bản đồ 3D', icon: Boxes },
  { tab: 'facilities', label: 'Cơ sở KD', icon: Store },
  { tab: 'boarding-houses', label: 'Nhà trọ', icon: BedDouble },
  { tab: 'documents', label: 'Giấy tờ', icon: FileText },
];

const CARD_BASE_CLASS =
  'rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)]';
const KPI_BUTTON_CLASS = `${CARD_BASE_CLASS} p-3.5 sm:p-4 text-left flex flex-col justify-between gap-2 transition-colors hover:bg-[var(--gis-surface-soft,#f1f5f3)] cursor-pointer disabled:cursor-not-allowed disabled:hover:bg-[var(--gis-surface,#ffffff)]`;
const LINK_ACTION_CLASS =
  'inline-flex items-center gap-1 text-xs font-semibold text-[var(--gis-accent-text,#1c4e3a)] hover:underline px-2 py-1 rounded-md cursor-pointer bg-transparent border-0 shrink-0 min-h-[40px]';

export function countExpiringDocuments(documents: Pick<DocumentRecord, 'status'>[]): number {
  return documents.filter(doc => doc.status === 'expiring_soon' || doc.status === 'expired').length;
}

function formatHouseholdAddress(h: HouseholdFacility): string {
  const houseNumber = String(h.houseNumber ?? '').trim();
  const street = String(h.street ?? '').trim();
  const hamlet = String(h.hamlet ?? '').trim();
  const streetPart = [houseNumber ? `Số ${houseNumber}` : '', street].filter(Boolean).join(' ');
  return [streetPart, hamlet].filter(Boolean).join(', ') || 'Chưa cập nhật địa chỉ';
}

function formatAttentionSubtitle(h: HouseholdFacility): string {
  const houseNumber = String(h.houseNumber ?? '').trim();
  const street = String(h.street ?? '').trim();
  const streetPart = [houseNumber ? `Số ${houseNumber}` : '', street].filter(Boolean).join(' ');
  return [streetPart, h.hamlet].filter(Boolean).join(' · ') || 'Chưa cập nhật địa chỉ';
}

function formatFeaturedTitleAttr(h: HouseholdFacility): string | undefined {
  const address = [String(h.houseNumber ?? '').trim(), String(h.street ?? '').trim()].filter(Boolean).join(' ');
  const name = h.ownerName || h.businessName || '';
  return [address, name].filter(Boolean).join(' - ') || undefined;
}

function getHouseholdStatusPill(status: HouseholdFacility['status']): { tone: 'neutral' | 'ok' | 'warning' | 'danger'; label: string } {
  switch (status) {
    case 'alert':
      return { tone: 'danger', label: 'Khẩn cấp' };
    case 'warning':
      return { tone: 'warning', label: 'Cảnh báo' };
    case 'business':
      return { tone: 'neutral', label: 'Cơ sở KD' };
    case 'normal':
      return { tone: 'ok', label: 'Bình thường' };
    default:
      return { tone: 'neutral', label: 'Chưa xác minh' };
  }
}

interface DemographicStats {
  totalResidents: number;
  totalFemale: number;
  totalMale: number;
  totalUnder18: number;
  totalAbove18: number;
  unknownAge: number;
  unknownGender: number;
  femalePercent: number;
  malePercent: number;
  under18Percent: number;
  above18Percent: number;
}

function computeDemographicStats(households: HouseholdFacility[], summary?: OverviewSummary): DemographicStats {
  const allResidents = summary ? [] : households.flatMap(h => getEffectiveResidentsList(h));
  const totalResidents =
    summary?.residents ?? (allResidents.length > 0 ? allResidents.length : households.reduce((sum, h) => sum + (h.residentsCount || 0), 0));
  const totalFemale =
    summary?.female ??
    (allResidents.length > 0
      ? allResidents.filter(r => r.gender === 'Nữ').length
      : households.reduce((sum, h) => sum + (h.femaleCount || 0), 0));
  const totalMale =
    summary?.male ??
    (allResidents.length > 0
      ? allResidents.filter(r => r.gender === 'Nam').length
      : households.reduce((sum, h) => sum + (h.maleCount || 0), 0));
  const totalUnder18 =
    summary?.under18 ??
    (allResidents.length > 0
      ? allResidents.filter(r => r.birthYear != null && new Date().getFullYear() - r.birthYear < 18).length
      : households.reduce((sum, h) => sum + (h.under18Count || 0), 0));
  const totalAbove18 =
    summary?.above18 ??
    (allResidents.length > 0
      ? allResidents.filter(r => r.birthYear != null && new Date().getFullYear() - r.birthYear >= 18).length
      : households.reduce((sum, h) => sum + (h.above18Count ?? 0), 0));

  const pct = (value: number) => (totalResidents > 0 ? Math.round((value / totalResidents) * 100) : 0);
  return {
    totalResidents,
    totalFemale,
    totalMale,
    totalUnder18,
    totalAbove18,
    unknownAge: Math.max(0, totalResidents - totalAbove18 - totalUnder18),
    unknownGender: Math.max(0, totalResidents - totalMale - totalFemale),
    femalePercent: pct(totalFemale),
    malePercent: pct(totalMale),
    under18Percent: pct(totalUnder18),
    above18Percent: pct(totalAbove18),
  };
}

interface WarningKpiCardProps {
  warningCount: number;
  expiringDocumentCount?: number | null;
  expiringDocumentsLoading: boolean;
  expiringDocumentsError?: string;
  onRetryExpiringDocuments?: () => void;
  canOpenDocuments: boolean;
  canOpenHouseholds: boolean;
  onOpenExpiringDocuments?: () => void;
  onNavigateTab: (tab: NavigationTab) => void;
}

const WarningKpiCard: React.FC<WarningKpiCardProps> = ({
  warningCount,
  expiringDocumentCount,
  expiringDocumentsLoading,
  expiringDocumentsError,
  onRetryExpiringDocuments,
  canOpenDocuments,
  canOpenHouseholds,
  onOpenExpiringDocuments,
  onNavigateTab,
}) => {
  const hasExpiringDocsProp = expiringDocumentCount !== undefined && expiringDocumentCount !== null;
  const docIssueCount = hasExpiringDocsProp ? expiringDocumentCount : 0;
  const combinedCount = docIssueCount + warningCount;
  const hasActionable = combinedCount > 0;
  const canOpenAction = canOpenDocuments || (canOpenHouseholds && warningCount > 0);

  const handleClick = () => {
    if (canOpenDocuments) {
      if (docIssueCount > 0 && onOpenExpiringDocuments) onOpenExpiringDocuments();
      else onNavigateTab('documents');
      return;
    }
    if (canOpenHouseholds && warningCount > 0) onNavigateTab('households');
  };

  let footerContent: React.ReactNode;
  if (expiringDocumentsError) {
    footerContent = (
      <>
        <span className="text-rose-700 dark:text-rose-300 font-medium">{expiringDocumentsError}</span>
        {onRetryExpiringDocuments && (
          <button
            type="button"
            onClick={onRetryExpiringDocuments}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] text-xs font-semibold text-[var(--gis-accent-text,#1c4e3a)] cursor-pointer min-h-[40px]"
          >
            <RotateCcw aria-hidden="true" className="w-3 h-3" />
            <span>Thử lại</span>
          </button>
        )}
      </>
    );
  } else if (expiringDocumentsLoading && !hasExpiringDocsProp) {
    footerContent = <span className="tabular-nums">Đang kiểm tra giấy tờ… · {warningCount.toLocaleString('vi-VN')} hộ cảnh báo</span>;
  } else if (hasExpiringDocsProp) {
    footerContent = (
      <span className="tabular-nums">
        {docIssueCount.toLocaleString('vi-VN')} giấy tờ cần xử lý · {warningCount.toLocaleString('vi-VN')} hộ cảnh báo
      </span>
    );
  } else {
    footerContent = (
      <span className="tabular-nums">
        {warningCount > 0 ? `${warningCount.toLocaleString('vi-VN')} hộ mang trạng thái cảnh báo` : 'Không có hồ sơ cần xử lý'}
      </span>
    );
  }

  return (
    <div
      id="stat-warning-card"
      className={`rounded-lg border p-3.5 sm:p-4 flex flex-col justify-between gap-2 transition-colors ${
        hasActionable
          ? 'border-amber-300 dark:border-amber-700/80 bg-amber-50/40 dark:bg-amber-950/25'
          : 'border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)]'
      }`}
    >
      <button
        type="button"
        disabled={!canOpenAction}
        onClick={handleClick}
        className="w-full text-left flex flex-col justify-between gap-2 flex-1 bg-transparent border-0 p-0 cursor-pointer disabled:cursor-not-allowed"
      >
        <div className="w-full flex items-start justify-between gap-2">
          <span
            id="stat-warning-label"
            className={`text-xs font-semibold ${hasActionable ? 'text-amber-800 dark:text-amber-300' : 'text-[var(--gis-muted,#526170)]'}`}
          >
            Hồ sơ sắp hết hạn / Cảnh báo
          </span>
          <AlertTriangle
            aria-hidden="true"
            className={`w-4 h-4 shrink-0 mt-0.5 ${
              hasActionable ? 'text-amber-700 dark:text-amber-300' : 'text-[var(--gis-muted,#526170)]'
            }`}
          />
        </div>
        <div className="flex items-baseline gap-1.5 flex-wrap">
          <span
            id="stat-warning-value"
            className={`text-2xl sm:text-[28px] font-semibold tabular-nums leading-tight ${
              hasActionable ? 'text-amber-950 dark:text-amber-200' : 'text-[var(--gis-text,#172c35)]'
            }`}
          >
            {combinedCount.toLocaleString('vi-VN')}
          </span>
          <span className={`text-xs ${hasActionable ? 'text-amber-800 dark:text-amber-300' : 'text-[var(--gis-muted,#526170)]'}`}>
            {hasActionable ? 'cần xử lý' : 'hồ sơ'}
          </span>
        </div>
      </button>

      <div
        className={`pt-2 border-t text-xs flex items-center justify-between gap-2 flex-wrap ${
          hasActionable
            ? 'border-amber-200/80 dark:border-amber-800/70 text-amber-900 dark:text-amber-200'
            : 'border-[var(--gis-border,#dce3e6)] text-[var(--gis-muted,#526170)]'
        }`}
      >
        {footerContent}
      </div>
    </div>
  );
};

interface DemographicsSectionProps {
  totalCount: number;
  stats: DemographicStats;
  spanTabletFull: boolean;
}

const DemographicsSection: React.FC<DemographicsSectionProps> = ({ totalCount, stats, spanTabletFull }) => (
  <section
    aria-labelledby="demographic-stats-title"
    className={`${CARD_BASE_CLASS} p-4 flex flex-col gap-4 min-w-0 ${spanTabletFull ? 'md:col-span-2 xl:col-span-1' : ''}`}
  >
    <div className="flex items-center justify-between gap-2">
      <h3 id="demographic-stats-title" className="gis-panel-title text-[var(--gis-text,#172c35)]">
        Cơ cấu nhân khẩu
      </h3>
      <span className="text-xs font-medium tabular-nums text-[var(--gis-muted,#526170)]">
        {stats.totalResidents.toLocaleString('vi-VN')} nhân khẩu
      </span>
    </div>

    <div id="gender-orb-card" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h4 id="gender-orb-title" className="m-0 text-xs font-semibold text-[var(--gis-muted,#526170)]">
          Tỷ lệ nam nữ
        </h4>
        <span className="text-xs text-[var(--gis-muted,#526170)] tabular-nums">{totalCount.toLocaleString('vi-VN')} hộ & cơ sở</span>
      </div>

      <div className="w-full h-2.5 bg-[var(--gis-surface-soft,#f1f5f3)] rounded-full overflow-hidden flex gap-px border border-[var(--gis-border,#dce3e6)]">
        <div
          className="h-full bg-rose-600 dark:bg-rose-400 transition-[width] duration-300"
          style={{ width: `${stats.femalePercent}%` }}
          title={`Nữ: ${stats.totalFemale.toLocaleString('vi-VN')} (${stats.femalePercent}%)`}
        />
        <div
          className="h-full bg-sky-700 dark:bg-sky-400 transition-[width] duration-300"
          style={{ width: `${stats.malePercent}%` }}
          title={`Nam: ${stats.totalMale.toLocaleString('vi-VN')} (${stats.malePercent}%)`}
        />
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-[var(--gis-muted,#526170)]">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-rose-600 dark:bg-rose-400 shrink-0" />
            <span>Nữ</span>
          </span>
          <span id="gender-female-label" className="font-semibold tabular-nums text-[var(--gis-text,#172c35)]">
            {stats.totalFemale.toLocaleString('vi-VN')} ({stats.femalePercent}%)
          </span>
        </div>
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-[var(--gis-muted,#526170)]">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-sky-700 dark:bg-sky-400 shrink-0" />
            <span>Nam</span>
          </span>
          <span id="gender-male-label" className="font-semibold tabular-nums text-[var(--gis-text,#172c35)]">
            {stats.totalMale.toLocaleString('vi-VN')} ({stats.malePercent}%)
          </span>
        </div>
        {stats.unknownGender > 0 && (
          <div className="col-span-2 flex items-center justify-between gap-1.5 text-[var(--gis-muted,#526170)]">
            <span>Chưa rõ giới tính</span>
            <span className="tabular-nums font-medium">{stats.unknownGender.toLocaleString('vi-VN')}</span>
          </div>
        )}
      </div>
    </div>

    <div id="age-orb-card" className="space-y-2 pt-3 border-t border-[var(--gis-border,#dce3e6)]">
      <h4 id="age-orb-title" className="m-0 text-xs font-semibold text-[var(--gis-muted,#526170)]">
        Cơ cấu độ tuổi
      </h4>

      <div className="w-full h-2.5 bg-[var(--gis-surface-soft,#f1f5f3)] rounded-full overflow-hidden flex gap-px border border-[var(--gis-border,#dce3e6)]">
        <div
          className="h-full bg-[var(--gis-primary,#1c4e3a)] dark:bg-emerald-400 transition-[width] duration-300"
          style={{ width: `${stats.above18Percent}%` }}
          title={`Từ 18 trở lên: ${stats.totalAbove18.toLocaleString('vi-VN')} (${stats.above18Percent}%)`}
        />
        <div
          className="h-full bg-amber-500 dark:bg-amber-400 transition-[width] duration-300"
          style={{ width: `${stats.under18Percent}%` }}
          title={`Dưới 18: ${stats.totalUnder18.toLocaleString('vi-VN')} (${stats.under18Percent}%)`}
        />
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-[var(--gis-muted,#526170)]">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-[var(--gis-primary,#1c4e3a)] dark:bg-emerald-400 shrink-0" />
            <span>Từ 18 tuổi</span>
          </span>
          <span id="age-adult-label" className="font-semibold tabular-nums text-[var(--gis-text,#172c35)]">
            {stats.totalAbove18.toLocaleString('vi-VN')} ({stats.above18Percent}%)
          </span>
        </div>
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-[var(--gis-muted,#526170)]">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400 shrink-0" />
            <span>Dưới 18</span>
          </span>
          <span id="age-under-label" className="font-semibold tabular-nums text-[var(--gis-text,#172c35)]">
            {stats.totalUnder18.toLocaleString('vi-VN')} ({stats.under18Percent}%)
          </span>
        </div>
        {stats.unknownAge > 0 && (
          <div className="col-span-2 flex items-center justify-between gap-1.5 text-[var(--gis-muted,#526170)]">
            <span>Chưa rõ độ tuổi</span>
            <span className="tabular-nums font-medium">{stats.unknownAge.toLocaleString('vi-VN')}</span>
          </div>
        )}
      </div>
    </div>

    {(stats.unknownAge > 0 || stats.unknownGender > 0) && (
      <p className="m-0 mt-auto text-xs text-[var(--gis-muted,#526170)]">
        Chưa đủ dữ liệu phân loại tuổi: {stats.unknownAge.toLocaleString('vi-VN')}; chưa có giới tính:{' '}
        {stats.unknownGender.toLocaleString('vi-VN')}. Không tự suy đoán từ họ tên hoặc địa chỉ.
      </p>
    )}
  </section>
);

interface RecentActivitySectionProps {
  logs?: AuditLogEntry[];
  loading: boolean;
  error?: string;
  onRetry?: () => void;
  onOpenLogs: () => void;
}

const RecentActivitySection: React.FC<RecentActivitySectionProps> = ({ logs, loading, error, onRetry, onOpenLogs }) => {
  const visibleLogs = logs ? logs.slice(0, 5) : [];

  let body: React.ReactNode;
  if (error) {
    body = (
      <div
        role="alert"
        className="rounded-lg border border-rose-300 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200"
      >
        <span>{error}</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] text-xs font-semibold text-[var(--gis-accent-text,#1c4e3a)] cursor-pointer min-h-[40px]"
          >
            <RotateCcw aria-hidden="true" className="w-3 h-3" />
            <span>Thử lại</span>
          </button>
        )}
      </div>
    );
  } else if (loading && visibleLogs.length === 0) {
    body = (
      <p role="status" className="m-0 text-sm text-[var(--gis-muted,#526170)]">
        Đang tải hoạt động gần đây…
      </p>
    );
  } else if (visibleLogs.length === 0) {
    body = <p className="m-0 text-sm text-[var(--gis-muted,#526170)]">Chưa có hoạt động nào được ghi nhận gần đây.</p>;
  } else {
    body = (
      <ul className="m-0 p-0 list-none divide-y divide-[var(--gis-border,#dce3e6)]">
        {visibleLogs.map(log => {
          const heading = formatLogHeading(log);
          const cleanedAction = stripEmbeddedUuids(log.actionLabel);
          const fallbackAction = formatLogActionLabel(log.actionType, cleanedAction);
          const primaryTitle = cleanedAction ? fallbackAction : stripEmbeddedUuids(log.details) || fallbackAction;
          const cleanedHeadingTitle = stripEmbeddedUuids(heading.title);
          const targetPart =
            cleanedHeadingTitle && cleanedHeadingTitle !== primaryTitle && cleanedHeadingTitle !== fallbackAction
              ? cleanedHeadingTitle
              : '';
          const subtitle = [targetPart, heading.badge, formatActorLabel(log.officerName)].filter(Boolean).join(' · ');
          const timeLabel = log.timestamp ? formatVnDateTime(log.timestamp) : '';

          return (
            <li key={log.id} className="py-2.5 px-1 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-[var(--gis-text,#172c35)] truncate">{primaryTitle}</div>
                <div className="text-xs text-[var(--gis-muted,#526170)] truncate">{subtitle}</div>
              </div>
              {timeLabel && (
                <span className="text-xs tabular-nums text-[var(--gis-muted,#526170)] shrink-0 whitespace-nowrap">{timeLabel}</span>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <section aria-labelledby="recent-activity-title" className={`${CARD_BASE_CLASS} p-4 flex flex-col gap-3 min-w-0`}>
      <div className="flex items-center justify-between gap-2">
        <h3 id="recent-activity-title" className="gis-panel-title text-[var(--gis-text,#172c35)] truncate">
          Hoạt động địa bàn gần đây
        </h3>
        <button type="button" onClick={onOpenLogs} className={LINK_ACTION_CLASS}>
          <span>Nhật ký</span>
          <ChevronRight aria-hidden="true" className="w-3.5 h-3.5" />
        </button>
      </div>
      {body}
    </section>
  );
};

export const OverviewTab: React.FC<OverviewTabProps> = ({
  households,
  onNavigateTab,
  onSelectHousehold,
  canNavigate = () => true,
  onOpenExpiringDocuments,
  summary,
  warningPagination,
  movement,
  expiringDocumentCount,
  expiringDocumentsLoading = false,
  expiringDocumentsError,
  onRetryExpiringDocuments,
  recentLogs,
  recentLogsLoading = false,
  recentLogsError,
  onRetryRecentLogs,
}) => {
  const totalCount = summary?.total ?? households.length;
  const businessCount = summary?.business ?? households.filter(h => h.type === 'business').length;
  const warningCount = summary?.warnings ?? households.filter(h => h.status === 'warning').length;
  const docIssueCount = expiringDocumentCount ?? 0;

  const demographicStats = useMemo(() => computeDemographicStats(households, summary), [households, summary]);
  const hamletNames = useMemo(
    () => summary?.hamlets ?? Array.from(new Set(households.map(h => h.hamlet).filter(Boolean))),
    [households, summary],
  );

  const warningHouseholds = summary?.warningItems ?? households.filter(h => h.status === 'warning');
  const totalWarningItems = summary ? warningCount : warningHouseholds.length;
  const [localWarningPage, setLocalWarningPage] = useState<number>(1);
  const [localWarningSize, setLocalWarningSize] = useState<number>(10);
  const warningCurrentPage = warningPagination?.page ?? localWarningPage;
  const warningPageSize = warningPagination?.size ?? localWarningSize;
  const setWarningCurrentPage = warningPagination?.onPageChange ?? setLocalWarningPage;
  const setWarningPageSize = warningPagination?.onPageSizeChange ?? setLocalWarningSize;

  useEffect(() => {
    if (!summary) setLocalWarningPage(1);
  }, [warningHouseholds.length, warningPageSize, summary]);

  const paginatedWarnings = useMemo(() => {
    const start = (warningCurrentPage - 1) * warningPageSize;
    return summary ? warningHouseholds : warningHouseholds.slice(start, start + warningPageSize);
  }, [warningHouseholds, warningCurrentPage, warningPageSize, summary]);

  const permittedQuickTiles = useMemo(() => MOBILE_QUICK_TILES.filter(tile => canNavigate(tile.tab)), [canNavigate]);
  const featuredHouseholds = useMemo(() => households.slice(0, 5), [households]);

  const canOpenDocuments = canNavigate('documents');
  const canOpenHouseholds = canNavigate('households');
  const canOpenResidents = canNavigate('residents');
  const canOpenFacilities = canNavigate('facilities');
  const canOpenAreaMap = canNavigate('area-map');
  const canOpenLogs = canNavigate('logs');

  const attention = (
    <section aria-labelledby="work-queue-title" className={`${CARD_BASE_CLASS} p-4 flex flex-col gap-3 min-w-0`}>
      <div className="flex items-center justify-between gap-2">
        <h3 id="work-queue-title" className="gis-panel-title text-[var(--gis-text,#172c35)]">
          Cần chú ý
        </h3>
        {warningCount > 0 && <StatusPill tone="warning">{warningCount.toLocaleString('vi-VN')} hộ</StatusPill>}
      </div>

      {warningCount === 0 ? (
        <div className="space-y-2.5">
          <p className="m-0 text-sm text-[var(--gis-muted,#526170)] flex items-start gap-2">
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-[var(--gis-accent-text,#1c4e3a)] shrink-0 mt-0.5" />
            <span>Không có hộ mang trạng thái cảnh báo trong phạm vi đang xem.</span>
          </p>
          {expiringDocumentCount != null && docIssueCount > 0 && canOpenDocuments && (
            <p className="m-0 px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50/60 dark:bg-amber-950/30 text-xs font-medium text-amber-900 dark:text-amber-200">
              Có <strong className="tabular-nums">{docIssueCount.toLocaleString('vi-VN')}</strong> hồ sơ giấy tờ sắp hết hạn hoặc đã quá
              hạn.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <ul className="m-0 p-0 list-none divide-y divide-[var(--gis-border,#dce3e6)]">
            {paginatedWarnings.map(household => (
              <li key={household.id}>
                <button
                  type="button"
                  onClick={() => onSelectHousehold(household)}
                  className="w-full py-2.5 px-1.5 text-left flex items-center gap-2.5 hover:bg-[var(--gis-surface-soft,#f1f5f3)] rounded-lg transition-colors cursor-pointer"
                >
                  <AlertTriangle aria-hidden="true" className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="flex-1 min-w-0">
                    <strong className="block text-sm font-semibold text-[var(--gis-text,#172c35)] truncate">
                      {[household.ownerName || household.businessName, household.code].filter(Boolean).join(' · ') || 'Hộ chưa có tên'}
                    </strong>
                    <span className="block text-xs text-[var(--gis-muted,#526170)] truncate">{formatAttentionSubtitle(household)}</span>
                  </span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4 text-[var(--gis-muted,#526170)] shrink-0" />
                </button>
              </li>
            ))}
          </ul>

          {totalWarningItems > warningPageSize && (
            <Pagination
              currentPage={warningCurrentPage}
              totalItems={totalWarningItems}
              pageSize={warningPageSize}
              pageSizeOptions={[10, 20, 50]}
              onPageChange={setWarningCurrentPage}
              onPageSizeChange={setWarningPageSize}
              itemLabel="cơ sở cảnh báo"
            />
          )}
        </div>
      )}

      {(canOpenDocuments || canOpenAreaMap || canOpenHouseholds) && (
        <div className="mt-auto pt-3 border-t border-[var(--gis-border,#dce3e6)] flex flex-wrap gap-2">
          {canOpenDocuments && (
            <button
              type="button"
              onClick={onOpenExpiringDocuments || (() => onNavigateTab('documents'))}
              className="min-h-[40px] rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface-soft,#f1f5f3)] hover:bg-[var(--gis-selected,#e8f1ec)] px-3 py-1.5 text-xs font-semibold text-[var(--gis-accent-text,#1c4e3a)] transition-colors cursor-pointer"
            >
              Xem hồ sơ sắp hết hạn
            </button>
          )}
          {canOpenAreaMap && (
            <button
              type="button"
              onClick={() => onNavigateTab('area-map')}
              className="min-h-[40px] rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] px-3 py-1.5 text-xs font-semibold text-[var(--gis-text,#172c35)] transition-colors cursor-pointer"
            >
              Sơ đồ khu vực
            </button>
          )}
          {canOpenHouseholds && (
            <button
              type="button"
              onClick={() => onNavigateTab('households')}
              className="min-h-[40px] rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] px-3 py-1.5 text-xs font-semibold text-[var(--gis-text,#172c35)] transition-colors cursor-pointer"
            >
              Danh sách hộ
            </button>
          )}
        </div>
      )}
    </section>
  );

  return (
    <div className="gis-overview space-y-4 max-w-7xl mx-auto">
      {(hamletNames.length > 0 || totalCount === 0) && (
        <p id="overview-description" className="m-0 text-xs sm:text-sm text-[var(--gis-muted,#526170)]">
          {hamletNames.length > 0
            ? `Phạm vi đang xem: ${hamletNames.join(', ')}`
            : 'Chưa có hộ nào trong phạm vi được giao. Nhập danh sách hoặc thêm hộ để bắt đầu.'}
        </p>
      )}

      {/* Tier 1: 4 Flat Real KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          id="stat-total-card"
          disabled={!canOpenHouseholds}
          onClick={() => canOpenHouseholds && onNavigateTab('households')}
          className={KPI_BUTTON_CLASS}
        >
          <div className="w-full flex items-start justify-between gap-2">
            <span id="stat-total-label" className="text-xs font-semibold text-[var(--gis-muted,#526170)]">
              Hộ dân & cơ sở
            </span>
            <Building aria-hidden="true" className="w-4 h-4 text-[var(--gis-muted,#526170)] shrink-0 mt-0.5" />
          </div>
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span
              id="stat-total-value"
              className="text-2xl sm:text-[28px] font-semibold tabular-nums leading-tight text-[var(--gis-text,#172c35)]"
            >
              {totalCount.toLocaleString('vi-VN')}
            </span>
            <span className="text-xs text-[var(--gis-muted,#526170)]">hộ & cơ sở</span>
          </div>
          <div className="w-full pt-2 border-t border-[var(--gis-border,#dce3e6)] text-xs text-[var(--gis-muted,#526170)]">
            {hamletNames.length > 0 ? `${hamletNames.length.toLocaleString('vi-VN')} ấp trong phạm vi` : 'Hồ sơ trong phạm vi quản lý'}
          </div>
        </button>

        <button
          type="button"
          id="stat-population-card"
          disabled={!canOpenResidents}
          onClick={() => canOpenResidents && onNavigateTab('residents')}
          className={KPI_BUTTON_CLASS}
          title="Mở danh sách Quản lý nhân khẩu"
        >
          <div className="w-full flex items-start justify-between gap-2">
            <span id="stat-population-label" className="text-xs font-semibold text-[var(--gis-muted,#526170)]">
              Nhân khẩu
            </span>
            <UserCheck aria-hidden="true" className="w-4 h-4 text-[var(--gis-muted,#526170)] shrink-0 mt-0.5" />
          </div>
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span
              id="stat-population-value"
              className="text-2xl sm:text-[28px] font-semibold tabular-nums leading-tight text-[var(--gis-text,#172c35)]"
            >
              {demographicStats.totalResidents.toLocaleString('vi-VN')}
            </span>
            <span className="text-xs text-[var(--gis-muted,#526170)]">người dân</span>
          </div>
          <div className="w-full pt-2 border-t border-[var(--gis-border,#dce3e6)] text-xs text-[var(--gis-muted,#526170)] tabular-nums">
            {totalCount > 0
              ? `TB ~${(demographicStats.totalResidents / totalCount).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} người / hộ`
              : 'Theo hồ sơ cư trú'}
          </div>
        </button>

        <button
          type="button"
          id="stat-business-card"
          disabled={!canOpenFacilities}
          onClick={() => canOpenFacilities && onNavigateTab('facilities')}
          className={KPI_BUTTON_CLASS}
        >
          <div className="w-full flex items-start justify-between gap-2">
            <span id="stat-business-label" className="text-xs font-semibold text-[var(--gis-muted,#526170)]">
              CSKD có điều kiện
            </span>
            <Store aria-hidden="true" className="w-4 h-4 text-[var(--gis-muted,#526170)] shrink-0 mt-0.5" />
          </div>
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span
              id="stat-business-value"
              className="text-2xl sm:text-[28px] font-semibold tabular-nums leading-tight text-[var(--gis-text,#172c35)]"
            >
              {businessCount.toLocaleString('vi-VN')}
            </span>
            <span className="text-xs text-[var(--gis-muted,#526170)]">cơ sở</span>
          </div>
          <div className="w-full pt-2 border-t border-[var(--gis-border,#dce3e6)] text-xs text-[var(--gis-muted,#526170)]">
            Cơ sở ngành nghề có điều kiện
          </div>
        </button>

        <WarningKpiCard
          warningCount={warningCount}
          expiringDocumentCount={expiringDocumentCount}
          expiringDocumentsLoading={expiringDocumentsLoading}
          expiringDocumentsError={expiringDocumentsError}
          onRetryExpiringDocuments={onRetryExpiringDocuments}
          canOpenDocuments={canOpenDocuments}
          canOpenHouseholds={canOpenHouseholds}
          onOpenExpiringDocuments={onOpenExpiringDocuments}
          onNavigateTab={onNavigateTab}
        />
      </div>

      {/* Mobile 3x2 Quick-Access Launcher (<768px) */}
      {permittedQuickTiles.length > 0 && (
        <section aria-labelledby="quick-access-title" className="md:hidden space-y-2">
          <h3 id="quick-access-title" className="gis-panel-title text-[var(--gis-text,#172c35)]">
            Truy cập nhanh
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {permittedQuickTiles.map(tile => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.tab}
                  type="button"
                  onClick={() => onNavigateTab(tile.tab)}
                  className={`${CARD_BASE_CLASS} min-h-[68px] p-2.5 flex flex-col items-center justify-center gap-1.5 text-center hover:bg-[var(--gis-surface-soft,#f1f5f3)] transition-colors cursor-pointer`}
                >
                  <span className="w-8 h-8 rounded-md bg-[var(--gis-selected,#e8f1ec)] text-[var(--gis-accent-text,#1c4e3a)] flex items-center justify-center shrink-0">
                    <Icon aria-hidden="true" className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-semibold text-[var(--gis-text,#172c35)] leading-tight">{tile.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Tier 2: Analytical & Action Blocks */}
      <div
        className={
          movement
            ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch'
            : 'grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch'
        }
      >
        {attention}
        {movement}
        <DemographicsSection totalCount={totalCount} stats={demographicStats} spanTabletFull={Boolean(movement)} />
      </div>

      {/* Tier 3: Operational Queues */}
      <div className={canOpenLogs ? 'grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch' : 'grid grid-cols-1 gap-4'}>
        <section aria-labelledby="overview-status-title" className={`${CARD_BASE_CLASS} p-4 flex flex-col gap-3 min-w-0`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h3 id="overview-status-title" className="gis-panel-title text-[var(--gis-text,#172c35)] truncate">
                Hộ dân nổi bật / cần theo dõi
              </h3>
              <span className="text-xs tabular-nums text-[var(--gis-muted,#526170)] shrink-0">({totalCount.toLocaleString('vi-VN')})</span>
            </div>
            {canOpenHouseholds && (
              <button type="button" onClick={() => onNavigateTab('households')} className={LINK_ACTION_CLASS}>
                <span>Xem thêm</span>
                <ChevronRight aria-hidden="true" className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {featuredHouseholds.length === 0 ? (
            <p className="m-0 text-sm text-[var(--gis-muted,#526170)]">Chưa có hộ dân trong phạm vi đang xem.</p>
          ) : (
            <ul className="m-0 p-0 list-none divide-y divide-[var(--gis-border,#dce3e6)]">
              {featuredHouseholds.map(h => {
                const pill = getHouseholdStatusPill(h.status);
                const primaryName = h.ownerName || h.businessName || h.code || 'Hộ chưa định danh';
                return (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => onSelectHousehold(h)}
                      title={formatFeaturedTitleAttr(h)}
                      className="w-full py-2.5 px-1.5 text-left flex items-center justify-between gap-3 hover:bg-[var(--gis-surface-soft,#f1f5f3)] rounded-lg transition-colors cursor-pointer"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-[var(--gis-text,#172c35)] truncate">
                          {primaryName}
                          {h.code && primaryName !== h.code && (
                            <span className="ml-1.5 text-xs font-normal tabular-nums text-[var(--gis-muted,#526170)]">({h.code})</span>
                          )}
                        </span>
                        <span className="block text-xs text-[var(--gis-muted,#526170)] truncate">{formatHouseholdAddress(h)}</span>
                      </span>
                      <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {canOpenLogs && (
          <RecentActivitySection
            logs={recentLogs}
            loading={recentLogsLoading}
            error={recentLogsError}
            onRetry={onRetryRecentLogs}
            onOpenLogs={() => onNavigateTab('logs')}
          />
        )}
      </div>
    </div>
  );
};
