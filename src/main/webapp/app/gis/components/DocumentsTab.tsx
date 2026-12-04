import { matchesWords } from '../utils/householdSearch';
import React, { useState, useEffect, useMemo } from 'react';
import { PageHeader, ResponsiveDialog, StatTiles } from '../../shared/ui';
import { FileText, AlertTriangle, Clock, Send, Search, FileCheck } from 'lucide-react';
import { DocumentRecord } from '../types';
import { Pagination } from './Pagination';
import { documentExpiry, hcmToday } from '../services/documentLifecycle';

export type DocumentStatusFilter = 'all' | 'expiring_soon' | 'expired' | 'valid';

interface DocumentsTabProps {
  documents: DocumentRecord[];
  canRenew?: boolean;
  canRemind?: boolean;
  filterStatus?: DocumentStatusFilter;
  onFilterStatusChange?: (status: DocumentStatusFilter) => void;
  onRenewDocument: (id: string) => void;
  onSendReminder: (id: string) => void;
  onCreateDocument?: () => void;
  onHistory?: (document: DocumentRecord) => void;
}

export const DocumentsTab: React.FC<DocumentsTabProps> = ({
  documents: sourceDocuments,
  canRenew = true,
  canRemind = true,
  onRenewDocument,
  onSendReminder,
  onCreateDocument,
  onHistory,
  filterStatus: externalFilter,
  onFilterStatusChange,
}) => {
  const [today, setToday] = useState(hcmToday);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(hcmToday()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const documents = useMemo(
    () =>
      sourceDocuments.map(document => {
        const expiry = documentExpiry(document.householdId ? document.expiryOn : undefined, today);
        return { ...document, ...expiry, daysRemaining: expiry.daysRemaining };
      }),
    [sourceDocuments, today],
  );
  const [localFilter, setLocalFilter] = useState<DocumentStatusFilter>('all');
  const filterStatus = externalFilter ?? localFilter;
  const setFilterStatus = onFilterStatusChange ?? setLocalFilter;
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [confirmReminderId, setConfirmReminderId] = useState<string | null>(null);
  const confirmReminderDoc = canRemind && confirmReminderId ? (documents.find(d => d.id === confirmReminderId) ?? null) : null;

  useEffect(() => {
    if (confirmReminderId && !confirmReminderDoc) {
      setConfirmReminderId(null);
    }
  }, [confirmReminderId, confirmReminderDoc]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterStatus, search]);

  const filteredDocs = useMemo(() => {
    return documents.filter(doc => {
      if (filterStatus !== 'all' && doc.status !== filterStatus) return false;
      return matchesWords(search, [doc.title, doc.targetName, doc.docCode, doc.address]);
    });
  }, [documents, filterStatus, search]);

  useEffect(() => {
    setCurrentPage(page => Math.min(page, Math.max(1, Math.ceil(filteredDocs.length / pageSize))));
  }, [filteredDocs.length, pageSize]);

  const paginatedDocs = useMemo(() => {
    const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filteredDocs.length / pageSize)));
    const start = (safePage - 1) * pageSize;
    return filteredDocs.slice(start, start + pageSize);
  }, [filteredDocs, currentPage, pageSize]);

  const expiringCount = documents.filter(d => d.status === 'expiring_soon').length;
  const expiredCount = documents.filter(d => d.status === 'expired').length;
  const validCount = documents.filter(d => d.status === 'valid').length;

  return (
    <div className="space-y-4 sm:space-y-6 max-w-7xl mx-auto text-[var(--gis-text,#172c35)]">
      <PageHeader
        title="Giấy tờ & ANTT"
        count={`${documents.length.toLocaleString('vi-VN')} hồ sơ`}
        actions={
          <>
            {/* Warning colour only when something is actually expiring. */}
            <span
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${
                expiringCount > 0
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-700/60'
                  : 'bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-muted,#526170)] border-[var(--gis-border,#dce3e6)]'
              }`}
            >
              {expiringCount > 0 && <AlertTriangle aria-hidden="true" className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
              <span>
                {expiringCount > 0
                  ? `${expiringCount.toLocaleString('vi-VN')} hồ sơ hết hạn trong 30 ngày tới`
                  : 'Không có hồ sơ hết hạn trong 30 ngày tới'}
              </span>
            </span>
            {onCreateDocument && (
              <button type="button" disabled={!canRenew} onClick={onCreateDocument} className="gis-btn-primary">
                Thêm hồ sơ
              </button>
            )}
          </>
        }
      />

      <StatTiles
        label="Số liệu nhanh hồ sơ giấy tờ"
        items={[
          { key: 'all', label: 'Tổng hồ sơ', value: documents.length },
          { key: 'expiring_soon', label: 'Sắp hết hạn', value: expiringCount, tone: 'warning' },
          { key: 'expired', label: 'Đã quá hạn', value: expiredCount, tone: 'warning' },
          { key: 'valid', label: 'Còn hiệu lực', value: validCount },
        ]}
        selected={filterStatus}
        onSelect={key => setFilterStatus((key as DocumentStatusFilter | null) ?? 'all')}
      />

      {documents.some(d => d.status === 'unverified') && (
        <p
          role="status"
          className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-700/60 px-3 py-2 text-sm text-amber-900"
        >
          {documents.filter(d => d.status === 'unverified').length.toLocaleString('vi-VN')} hồ sơ chưa đối chiếu ngày/hộ. Không được tính là
          giấy phép hợp lệ; tên và ngày nguyên văn chỉ là dữ liệu nguồn.
        </p>
      )}

      {/* Filter and search bar */}
      <div className="bg-[var(--gis-surface,#ffffff)] p-3 sm:p-4 rounded-xl border border-[var(--gis-border,#dce3e6)] flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="relative flex-1 max-w-md">
          <Search aria-hidden="true" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--gis-muted,#526170)]" />
          <input
            type="search"
            aria-label="Tìm hồ sơ theo số hiệu, cơ sở hoặc người đại diện"
            placeholder="Tìm số hiệu, cơ sở, người đại diện..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:text-base pl-9 pr-3 py-2 text-sm bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-control-border,#84939c)] rounded-lg focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)] text-[var(--gis-text,#172c35)] placeholder-[var(--gis-muted,#526170)]"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer border ${
              filterStatus === 'all'
                ? 'bg-[var(--gis-primary,#1c4e3a)] border-[var(--gis-primary,#1c4e3a)] text-white'
                : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-selected,#e8f1ec)]'
            }`}
          >
            Tất cả ({documents.length.toLocaleString('vi-VN')})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('expiring_soon')}
            className={`px-3 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer border ${
              filterStatus === 'expiring_soon'
                ? 'bg-amber-600 border-amber-600 text-white'
                : expiringCount > 0
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/60 border-amber-300 dark:border-amber-700/60'
                  : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-selected,#e8f1ec)]'
            }`}
          >
            <AlertTriangle aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Sắp hết hạn ({expiringCount.toLocaleString('vi-VN')})</span>
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('expired')}
            className={`px-3 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer border ${
              filterStatus === 'expired'
                ? 'bg-red-700 border-red-700 text-white'
                : expiredCount > 0
                  ? 'bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-300 border-red-300 dark:border-red-700/60 hover:bg-red-100 dark:hover:bg-red-950/60'
                  : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-selected,#e8f1ec)]'
            }`}
          >
            Đã quá hạn ({expiredCount.toLocaleString('vi-VN')})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('valid')}
            className={`px-3 py-2 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer border ${
              filterStatus === 'valid'
                ? 'bg-[var(--gis-primary,#1c4e3a)] border-[var(--gis-primary,#1c4e3a)] text-white'
                : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-selected,#e8f1ec)]'
            }`}
          >
            Hợp lệ ({validCount.toLocaleString('vi-VN')})
          </button>
        </div>
      </div>

      {(!canRenew || !canRemind) && (
        <p className="text-sm text-[var(--gis-muted,#526170)]">
          {!canRenew ? 'Bạn chưa được cấp quyền gia hạn hồ sơ. ' : ''}
          {!canRemind ? 'Bạn chưa được cấp quyền gửi yêu cầu đôn đốc.' : ''}
        </p>
      )}
      {/* Document List */}
      <div className="bg-[var(--gis-surface,#ffffff)] p-4 sm:p-6 rounded-xl border border-[var(--gis-border,#dce3e6)] space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--gis-border,#dce3e6)]">
          <h3 id="document-list-title" className="gis-panel-title text-[var(--gis-text,#172c35)] flex items-center gap-2">
            <FileText aria-hidden="true" className="w-4 h-4 text-[var(--gis-muted,#526170)]" />
            <span className="tabular-nums">Danh sách giấy tờ đang theo dõi ({filteredDocs.length.toLocaleString('vi-VN')})</span>
          </h3>
          <span className="text-[12px] sm:text-xs text-[var(--gis-muted,#526170)] hidden sm:inline">
            Cập nhật tự động theo mốc thời gian hành chính
          </span>
        </div>

        <div className="space-y-3">
          {paginatedDocs.length === 0 ? (
            <div className="text-center py-12 text-[var(--gis-muted,#526170)] text-sm">Không tìm thấy hồ sơ nào phù hợp.</div>
          ) : (
            paginatedDocs.map(doc => {
              const isExpiring = doc.status === 'expiring_soon';
              const isExpired = doc.status === 'expired';
              const hasNotes = Boolean(doc.notes && doc.notes.trim());
              return (
                <div
                  key={doc.id}
                  className={`p-3.5 sm:p-4 rounded-xl border transition-colors ${
                    isExpired
                      ? 'bg-red-50/70 dark:bg-red-950/20 border-red-300 dark:border-red-700/60'
                      : isExpiring
                        ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700/60 hover:border-amber-400'
                        : 'bg-[var(--gis-surface-soft,#f1f5f3)] border-[var(--gis-border,#dce3e6)]'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-[var(--gis-surface,#ffffff)] text-[var(--gis-accent-text,#1c4e3a)] font-mono text-[12px] font-bold border border-[var(--gis-border,#dce3e6)]">
                          {doc.docCode}
                        </span>
                        <span className="text-xs font-bold text-[var(--gis-text,#172c35)]">• {doc.categoryLabel}</span>
                        <span className="text-xs font-semibold text-[var(--gis-muted,#526170)]">
                          {doc.householdId ? `Hộ #${doc.householdId}` : 'Chưa liên kết hộ'}
                        </span>
                      </div>

                      <h4 className="gis-item-title text-[var(--gis-text,#172c35)]">{doc.title}</h4>

                      <div className="text-xs text-[var(--gis-muted,#526170)] font-medium">
                        Tên / địa chỉ nguồn: <strong className="text-[var(--gis-text,#172c35)]">{doc.targetName}</strong>{' '}
                        {doc.address && `(${doc.address})`}
                      </div>
                    </div>

                    {/* Expiry Badge and Actions */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between lg:justify-end gap-2.5 sm:gap-3 lg:self-center shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--gis-border,#dce3e6)]">
                      <div className="flex items-center justify-between sm:block sm:text-right">
                        <div className="text-[12px] text-[var(--gis-muted,#526170)]">Hạn hiệu lực:</div>
                        <div
                          className={`text-xs font-bold tabular-nums ${
                            isExpiring ? 'text-amber-900 dark:text-amber-300' : 'text-[var(--gis-text,#172c35)]'
                          }`}
                        >
                          {doc.expiryOn || 'Chưa xác nhận'}
                          {doc.status === 'expired' && <span className="ml-2 text-red-700 dark:text-red-400">Đã hết hạn</span>}
                          {doc.daysRemaining !== undefined && (
                            <span
                              className={`ml-1.5 text-[12px] font-bold ${
                                isExpired
                                  ? 'text-red-700 dark:text-red-400'
                                  : isExpiring
                                    ? 'text-amber-800 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {doc.daysRemaining < 0 ? `(Quá hạn ${-doc.daysRemaining} ngày)` : `(Còn ${doc.daysRemaining} ngày)`}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmReminderId(doc.id)}
                          disabled={!canRemind}
                          className={`flex-1 sm:flex-initial px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            isExpiring
                              ? 'bg-amber-600 hover:bg-amber-700 text-white'
                              : 'bg-[var(--gis-surface,#ffffff)] hover:bg-[var(--gis-selected,#e8f1ec)] text-[var(--gis-text,#172c35)] border border-[var(--gis-control-border,#84939c)]'
                          }`}
                        >
                          <Send aria-hidden="true" className="w-3 h-3" />
                          <span>Đôn đốc</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onRenewDocument(doc.id)}
                          disabled={!canRenew}
                          className="flex-1 sm:flex-initial px-3 py-2 bg-[var(--gis-primary,#1c4e3a)] hover:bg-[var(--gis-primary-hover,#153c2c)] text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <FileCheck aria-hidden="true" className="w-3 h-3" />
                          <span>{doc.expiryOn ? 'Gia hạn' : 'Đối chiếu'}</span>
                        </button>
                        {onHistory && (
                          <button
                            type="button"
                            onClick={() => onHistory(doc)}
                            className="rounded-lg border border-[var(--gis-control-border,#84939c)] bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] px-3 py-2 text-xs font-semibold min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] cursor-pointer"
                          >
                            Lịch sử
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {doc.legacyExpiryDate && (
                    <p className="mt-2 text-xs text-[var(--gis-muted,#526170)]">
                      Ngày nguyên văn nguồn (chưa dùng để tính hạn): {doc.legacyExpiryDate}
                    </p>
                  )}

                  {hasNotes && (
                    <div className="mt-2.5 pt-2 border-t border-[var(--gis-border,#dce3e6)] text-xs text-[var(--gis-muted,#526170)] flex items-start gap-2">
                      <Clock aria-hidden="true" className="w-3.5 h-3.5 text-[var(--gis-muted,#526170)] shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-[var(--gis-text,#172c35)]">Chỉ đạo CSKV:</strong> {doc.notes}
                      </span>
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
          totalItems={filteredDocs.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[5, 10, 20, 50]}
        />
      </div>

      <ResponsiveDialog
        open={Boolean(confirmReminderDoc)}
        onClose={() => setConfirmReminderId(null)}
        size="sm"
        title="Xác nhận gửi đôn đốc"
        closeLabel="Đóng xác nhận"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmReminderId(null)}
              className="rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] hover:bg-[var(--gis-surface-soft,#f1f5f3)] px-4 py-2 text-sm font-semibold min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => {
                if (!confirmReminderDoc) return;
                onSendReminder(confirmReminderDoc.id);
                setConfirmReminderId(null);
              }}
              className="rounded-lg bg-[var(--gis-primary,#1c4e3a)] hover:bg-[var(--gis-primary-hover,#153c2c)] text-white px-4 py-2 text-sm font-semibold min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] cursor-pointer"
            >
              Xác nhận gửi
            </button>
          </>
        }
      >
        {confirmReminderDoc && (
          <div className="space-y-3 text-sm text-[var(--gis-text,#172c35)]">
            <p className="m-0 text-[var(--gis-muted,#526170)]">Hệ thống sẽ lưu yêu cầu nhắc nhở / đôn đốc gia hạn giấy tờ cho hồ sơ sau:</p>
            <div className="rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface-soft,#f1f5f3)] p-3 space-y-1">
              <p className="m-0 font-bold text-[var(--gis-text,#172c35)]">{confirmReminderDoc.title}</p>
              <p className="m-0 text-xs text-[var(--gis-muted,#526170)]">
                Đối tượng: <strong className="text-[var(--gis-text,#172c35)]">{confirmReminderDoc.targetName}</strong> · Mã:{' '}
                {confirmReminderDoc.docCode}
              </p>
            </div>
          </div>
        )}
      </ResponsiveDialog>
    </div>
  );
};
