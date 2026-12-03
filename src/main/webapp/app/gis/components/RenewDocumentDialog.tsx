import React, { useEffect, useId, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { DocumentRecord } from '../types';
import { browseHouseholds } from '../services/householdBrowse';
import { DocumentCommand, hcmToday } from '../services/documentLifecycle';
import { DiscardChangesDialog } from './DiscardChangesDialog';
import { useUnsavedPageGuard } from '../utils/useUnsavedPageGuard';
import { FormCheckSummary, useFormCheck } from './useFormCheck';
import { ResponsiveDialog } from '../../shared/ui';

export function RenewDocumentDialog({
  document,
  onClose,
  onSave,
}: {
  document: DocumentRecord | null;
  onClose: () => void;
  onSave: (command: DocumentCommand) => Promise<void>;
}) {
  const source: Partial<DocumentRecord> = document || {};
  const renewCheck = useFormCheck('renew-document-form-errors');
  const [date, setDate] = useState('');
  const [issuedOn, setIssuedOn] = useState(source.issueDate || '');
  const [reason, setReason] = useState('');
  const [number, setNumber] = useState(source.documentNumber || '');
  const [authority, setAuthority] = useState(source.issuingAuthority || '');
  const [name, setName] = useState(source.title || '');
  const [kind, setKind] = useState(source.categoryLabel || '');
  const [householdId, setHouseholdId] = useState(source.householdId ? String(source.householdId) : '');
  const [search, setSearch] = useState('');
  const [houses, setHouses] = useState<{ id: string; code: string; address: string }[]>([]);
  const [searchError, setSearchError] = useState('');
  const [searching, setSearching] = useState(false);
  const requestRef = useRef<{ fingerprint: string; id: string } | null>(null);
  const dirty = Boolean(date || reason || (!source.householdId && householdId) || (!document && (name || kind)));
  const action = !document ? 'Đăng ký hồ sơ' : document.expiryOn ? 'Xác nhận gia hạn' : 'Xác nhận đối chiếu';
  useUnsavedPageGuard(dirty);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showDiscard, setShowDiscard] = useState(false);
  const requestClose = () => {
    if (saving) return;
    if (dirty) setShowDiscard(true);
    else onClose();
  };
  const formId = useId();
  useEffect(() => {
    if (source.householdId) return;
    const controller = new AbortController();
    setSearching(true);
    setSearchError('');
    const timer = window.setTimeout(() => {
      void browseHouseholds({ page: 0, size: 12, search, hamlet: 'all', type: 'all', residence: 'all' }, controller.signal)
        .then(page => {
          if (!controller.signal.aborted)
            setHouses(
              page.items.map(h => ({ id: h.id, code: h.code, address: [h.houseNumber, h.street, h.hamlet].filter(Boolean).join(', ') })),
            );
        })
        .catch(() => {
          if (!controller.signal.aborted) setSearchError('Không tải được danh sách hộ. Hãy thử tìm lại.');
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [source.householdId, search]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || !date || !householdId || !reason.trim()) return;
    setSaving(true);
    setError('');
    try {
      const values = {
        version: source.version,
        householdId: Number(householdId),
        expiryOn: date,
        issuedOn: issuedOn || null,
        documentNumber: number,
        issuingAuthority: authority,
        reason: reason.trim(),
        docName: name,
        docType: kind,
      };
      const fingerprint = JSON.stringify(values);
      if (requestRef.current?.fingerprint !== fingerprint) requestRef.current = { fingerprint, id: crypto.randomUUID() };
      await onSave({ ...values, requestId: requestRef.current.id });
      onClose();
    } catch (failure) {
      const status = (failure as { response?: { status?: number } }).response?.status;
      setError(
        status === 409
          ? 'Hồ sơ đã thay đổi hoặc mã yêu cầu không khớp. Đóng hộp thoại và tải lại dữ liệu.'
          : 'Chưa thể xác nhận. Kiểm tra quyền, hộ đã chọn, ngày hết hạn và kết nối trước khi thử lại.',
      );
    } finally {
      setSaving(false);
    }
  };
  const dialogTitle = !document ? 'Đăng ký hồ sơ' : document.expiryOn ? 'Gia hạn hồ sơ' : 'Đối chiếu hồ sơ nguồn';

  return (
    <ResponsiveDialog
      open={true}
      onClose={requestClose}
      size="md"
      title={dialogTitle}
      preventClose={saving || showDiscard}
      closeDisabled={saving}
      footer={
        <>
          <button
            type="button"
            disabled={saving}
            onClick={requestClose}
            className="rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] px-4 py-2 text-sm font-semibold min-h-[40px] cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            form={formId}
            disabled={saving || !householdId || !reason.trim()}
            className="rounded-lg bg-[var(--gis-primary,#1c4e3a)] hover:bg-[var(--gis-primary-hover,#153c2c)] px-4 py-2 text-sm font-semibold text-white min-h-[40px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {action}
          </button>
        </>
      }
    >
      <DiscardChangesDialog open={showDiscard} onContinue={() => setShowDiscard(false)} onDiscard={onClose} />
      <form
        id={formId}
        noValidate
        onSubmit={renewCheck.guard(submit)}
        onChange={renewCheck.onFieldChange}
        aria-busy={saving}
        className="space-y-4"
      >
        <FormCheckSummary id="renew-document-form-errors" problems={renewCheck.problems} summaryRef={renewCheck.summaryRef} />
        <p className="text-xs text-[var(--gis-muted,#526170)] m-0">
          Chỉ dùng cho hồ sơ có ngày hết hạn xác định. Không nhập ngày giả cho giấy tờ không thời hạn hoặc chưa biết hạn.
        </p>
        {document && (
          <div className="rounded-lg border border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface-soft,#f1f5f3)] p-3 text-sm">
            <strong>{document.title}</strong>
            <p className="mb-1">
              {document.docCode} · {document.targetName}
            </p>
            <p className="mb-0">Hạn đã xác nhận: {document.expiryOn || 'Chưa đối chiếu'}</p>
            {document.legacyExpiryDate && <p className="mb-0">Ngày nguyên văn nguồn: {document.legacyExpiryDate}</p>}
          </div>
        )}
        <fieldset disabled={saving} className="space-y-3">
          {!document && (
            <>
              <label className="block text-sm">
                Tên hồ sơ
                <input required maxLength={255} value={name} onChange={e => setName(e.target.value)} className="gis-control mt-1" />
              </label>
              <label className="block text-sm">
                Loại hồ sơ
                <input required maxLength={255} value={kind} onChange={e => setKind(e.target.value)} className="gis-control mt-1" />
              </label>
            </>
          )}
          <p className="text-sm m-0">
            Hộ đã chọn: <strong>{householdId ? `#${householdId}` : 'Chưa chọn'}</strong>. Không tự ghép theo tên nguồn.
          </p>
          {!source.householdId && (
            <div className="space-y-2">
              <label className="block text-sm">
                Tìm hộ theo mã hoặc địa chỉ
                <input value={search} onChange={e => setSearch(e.target.value)} className="gis-control mt-1" />
              </label>
              {searching && <p role="status">Đang tìm hộ…</p>}
              {searchError && <p role="alert">{searchError}</p>}
              <div className="max-h-36 overflow-auto space-y-1">
                {houses.map(h => (
                  <button
                    key={h.id}
                    type="button"
                    aria-pressed={householdId === h.id}
                    onClick={() => setHouseholdId(h.id)}
                    className="block w-full rounded border border-[var(--gis-border,#dce3e6)] p-2 text-left text-sm cursor-pointer"
                  >
                    {householdId === h.id && <Check className="inline-block h-4 w-4 mr-1" aria-hidden="true" />}
                    {h.code} — {h.address}
                  </button>
                ))}
              </div>
            </div>
          )}
          <label className="block text-sm">
            Số giấy tờ (nếu biết)
            <input maxLength={255} value={number} onChange={e => setNumber(e.target.value)} className="gis-control mt-1" />
          </label>
          <label className="block text-sm">
            Cơ quan cấp (nếu biết)
            <input maxLength={255} value={authority} onChange={e => setAuthority(e.target.value)} className="gis-control mt-1" />
          </label>
          <label className="block text-sm">
            Ngày cấp (nếu biết)
            <input
              type="date"
              value={issuedOn}
              max={date || undefined}
              onChange={e => setIssuedOn(e.target.value)}
              className="gis-control mt-1"
            />
          </label>
          <label className="block text-sm font-semibold">
            Ngày hết hạn mới
            <input
              type="date"
              min={source.expiryOn ? hcmToday() : issuedOn || undefined}
              required
              disabled={saving}
              value={date}
              onChange={event => setDate(event.target.value)}
              className="gis-control mt-1"
            />
          </label>
          <label className="block text-sm">
            Lý do / căn cứ đối chiếu
            <textarea required maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} className="gis-control mt-1" />
          </label>
        </fieldset>
        {date && !source.expiryOn && date < hcmToday() && (
          <p role="status" className="text-sm text-amber-700 dark:text-amber-300 m-0">
            Đang xác nhận một hồ sơ đã hết hạn, không phải gia hạn. Trạng thái sẽ được tính theo ngày này.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300 m-0">
            {error}
          </p>
        )}
        {saving && (
          <p role="status" className="text-sm m-0">
            Đang xác nhận gia hạn…
          </p>
        )}
      </form>
    </ResponsiveDialog>
  );
}
