import React, { useEffect, useRef, useState } from 'react';
import { OverviewTab } from './OverviewTab';
import { fetchOverviewSummary, OverviewScope, OverviewSummary } from '../services/overviewApi';
import { loadHouseholdDetail } from '../services/householdBrowse';
import { fetchPatrolLogsFromBackend } from '../services/householdApiService';
import { AuditLogEntry, HouseholdFacility, NavigationTab } from '../types';
import { MovementBlock } from './MovementBlock';

interface Props {
  search: string;
  refreshKey: number;
  onScopeLoaded: (scope: OverviewScope) => void;
  onNavigateTab: (tab: NavigationTab) => void;
  canNavigate: (tab: NavigationTab) => boolean;
  onOpenExpiringDocuments: () => void;
  onSelectHousehold: (household: HouseholdFacility) => void;
  /** Opens the household list on unvisited households; the movement block shows only when given. */
  onOpenUnvisited?: () => void;
  expiringDocumentCount?: number | null;
  expiringDocumentsLoading?: boolean;
  expiringDocumentsError?: string;
  onRetryExpiringDocuments?: () => void;
}

export function ServerOverviewTab({
  search,
  refreshKey,
  onScopeLoaded,
  onOpenUnvisited,
  expiringDocumentCount,
  expiringDocumentsLoading,
  expiringDocumentsError,
  onRetryExpiringDocuments,
  ...props
}: Props) {
  const [summary, setSummary] = useState<OverviewSummary>();
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detailLoading, setDetailLoading] = useState(false);
  const detailRequestRef = useRef<AbortController | null>(null);

  const canViewLogs = props.canNavigate('logs');
  const [recentLogs, setRecentLogs] = useState<AuditLogEntry[]>([]);
  const [recentLogsLoading, setRecentLogsLoading] = useState(false);
  const [recentLogsError, setRecentLogsError] = useState('');
  const [logsRetry, setLogsRetry] = useState(0);

  useEffect(() => () => detailRequestRef.current?.abort(), []);
  useEffect(() => {
    setPage(1);
  }, [search, size]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        setLoading(true);
        void fetchOverviewSummary(search, page - 1, size, controller.signal)
          .then(data => {
            if (controller.signal.aborted) return;
            setSummary(data);
            setPage(data.warningPage + 1);
            onScopeLoaded(data.scope);
            setError('');
          })
          .catch(() => {
            if (!controller.signal.aborted) setError('Chưa tải được tổng quan. Vui lòng thử lại.');
          })
          .finally(() => {
            if (!controller.signal.aborted) setLoading(false);
          });
      },
      search ? 250 : 0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search, page, size, refreshKey, retry, onScopeLoaded]);

  useEffect(() => {
    if (!canViewLogs) {
      setRecentLogs([]);
      setRecentLogsLoading(false);
      setRecentLogsError('');
      return;
    }
    const controller = new AbortController();
    setRecentLogsLoading(true);
    setRecentLogsError('');
    void fetchPatrolLogsFromBackend(5, controller.signal)
      .then(logs => {
        if (controller.signal.aborted) return;
        setRecentLogs(logs.slice(0, 5));
        setRecentLogsError('');
      })
      .catch(() => {
        if (!controller.signal.aborted) setRecentLogsError('Chưa tải được hoạt động gần đây.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setRecentLogsLoading(false);
      });
    return () => controller.abort();
  }, [canViewLogs, refreshKey, logsRetry]);

  const select = async (household: HouseholdFacility) => {
    detailRequestRef.current?.abort();
    const controller = new AbortController();
    detailRequestRef.current = controller;
    setDetailLoading(true);
    try {
      const complete = await loadHouseholdDetail(household.id, controller.signal);
      if (!controller.signal.aborted) props.onSelectHousehold(complete);
    } catch {
      if (!controller.signal.aborted) setError('Chưa tải được hồ sơ hộ dân đầy đủ. Vui lòng chọn lại.');
    } finally {
      if (!controller.signal.aborted) setDetailLoading(false);
    }
  };
  return (
    <div aria-busy={loading || detailLoading} className="space-y-3">
      {loading && (
        <p role="status" className="m-0 text-sm text-[var(--gis-muted,#526170)]">
          Đang tải thống kê địa bàn…
        </p>
      )}
      {detailLoading && (
        <p role="status" className="m-0 text-sm text-[var(--gis-muted,#526170)]">
          Đang tải hồ sơ hộ dân…
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-sm text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            {error} {summary && 'Kết quả bên dưới là lần tải trước.'}
          </span>
          <button type="button" onClick={() => setRetry(value => value + 1)} className="gis-btn-secondary">
            Thử lại
          </button>
        </div>
      )}
      {summary && (
        <OverviewTab
          {...props}
          onSelectHousehold={select}
          movement={onOpenUnvisited ? <MovementBlock key={refreshKey} onOpenUnvisited={onOpenUnvisited} /> : undefined}
          households={summary.previewItems}
          summary={summary}
          warningPagination={{ page, size, onPageChange: setPage, onPageSizeChange: setSize }}
          expiringDocumentCount={expiringDocumentCount}
          expiringDocumentsLoading={expiringDocumentsLoading}
          expiringDocumentsError={expiringDocumentsError}
          onRetryExpiringDocuments={onRetryExpiringDocuments}
          recentLogs={recentLogs}
          recentLogsLoading={recentLogsLoading}
          recentLogsError={recentLogsError}
          onRetryRecentLogs={() => setLogsRetry(value => value + 1)}
        />
      )}
    </div>
  );
}
