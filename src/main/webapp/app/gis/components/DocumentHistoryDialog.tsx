import React, { useEffect, useState } from 'react';
import { DocumentRecord } from '../types';
import { documentHistory, DocumentHistoryEntry } from '../services/documentLifecycle';
import { ResponsiveDialog } from '../../shared/ui';
import { formatActorLabel, formatVnDateTime } from '../utils/formatters';

export function DocumentHistoryDialog({ document, onClose }: { document: DocumentRecord; onClose: () => void }) {
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<DocumentHistoryEntry[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setRows([]);
    void documentHistory(document.id, page, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setRows(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Không đọc được lịch sử; kiểm tra kết nối hoặc quyền truy cập.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [document.id, page]);
  return (
    <ResponsiveDialog
      open={true}
      onClose={onClose}
      size="lg"
      title={`Lịch sử hồ sơ — ${document.docCode}`}
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={loading || page === 0}
              onClick={() => setPage(p => p - 1)}
              className="px-3 py-1.5 rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] font-semibold min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] cursor-pointer disabled:opacity-50"
            >
              Trang trước
            </button>
            <span className="tabular-nums text-[var(--gis-muted,#526170)] font-semibold">Trang {(page + 1).toLocaleString('vi-VN')}</span>
            <button
              type="button"
              disabled={loading || rows.length < 50}
              onClick={() => setPage(p => p + 1)}
              className="px-3 py-1.5 rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] font-semibold min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] cursor-pointer disabled:opacity-50"
            >
              Trang sau
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] px-4 py-2 text-xs font-semibold min-h-[40px] [@media(pointer:coarse)]:min-h-[44px] cursor-pointer"
          >
            Đóng
          </button>
        </div>
      }
    >
      <div className="space-y-3 text-[var(--gis-text,#172c35)]">
        {loading && (
          <p role="status" className="text-sm text-[var(--gis-muted,#526170)] m-0">
            Đang tải lịch sử…
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300 m-0">
            {error}
          </p>
        )}
        {!loading && !error && rows.length === 0 && (
          <p className="text-sm text-[var(--gis-muted,#526170)] m-0">
            Chưa có thao tác xác nhận/gia hạn. Dữ liệu nguồn cũ chưa được đối chiếu.
          </p>
        )}
        {rows.map(row => (
          <article
            key={row.id}
            className="rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] p-3 text-sm space-y-1"
          >
            <strong>{{ REGISTER: 'Đăng ký', CONFIRM: 'Xác nhận nguồn', RENEW: 'Gia hạn' }[row.operation]}</strong>
            <p className="m-0 tabular-nums">
              {row.previous_expiry || 'Chưa xác nhận'} → {row.expiry_on}
            </p>
            <p className="m-0">
              Số giấy tờ: {row.document_number || 'Chưa ghi nhận'} · Cơ quan cấp: {row.issuing_authority || 'Chưa ghi nhận'}
            </p>
            <p className="m-0 text-[var(--gis-muted,#526170)] tabular-nums">
              Cán bộ: {formatActorLabel(row.actor)} · {formatVnDateTime(row.recorded_at)}
            </p>
            <p className="m-0">Lý do: {row.reason}</p>
          </article>
        ))}
      </div>
    </ResponsiveDialog>
  );
}
