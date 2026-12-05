import React, { useId, useRef, useState } from 'react';
import { ResponsiveDialog } from '../shared/ui';
import { displayDate } from '../shared/util/format';
import { errorMessage, text, type Field, type Row } from './rosterModel';

/** Add/edit dialog of the roster: renders the given fields, validates required ones and shows a confirmation table. */
export default function Editor({
  title,
  fields,
  initial,
  onSave,
  onClose,
  readOnly = false,
}: {
  title: string;
  fields: Field[];
  initial: Row;
  onSave: (row: Row) => Promise<void>;
  onClose: () => void;
  readOnly?: boolean;
}) {
  const [data, setData] = useState<Row>(() => {
    const d = { requestId: crypto.randomUUID(), ...initial };
    fields.forEach(f => {
      if (d[f.key] == null) d[f.key] = f.options?.[0]?.[0] ?? '';
    });
    return d;
  });
  const [review, setReview] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Required fields left empty on "continue"; shown as a summary plus a message under each field.
  const [missing, setMissing] = useState<string[]>([]);
  const summaryRef = useRef<HTMLDivElement>(null);
  const formId = useId();
  const visible = (f: Field) => !f.showWhen || f.showWhen(data);
  const shown = fields.filter(visible);
  const isMissing = (f: Field) => visible(f) && f.required && f.type !== 'checkbox' && !text(data[f.key]).trim();
  const change = (key: string, value: unknown) => {
    setData({ ...data, [key]: value });
    if (missing.includes(key)) setMissing(missing.filter(k => k !== key));
  };
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await onSave(data);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <ResponsiveDialog
      open={true}
      onClose={onClose}
      title={title}
      size="md"
      preventClose={busy}
      closeDisabled={busy}
      className="roster-entry-dialog"
      footer={
        <div className="roster-actions roster-entry-actions">
          <button type="button" disabled={busy} onClick={onClose}>
            Hủy
          </button>
          {review ? (
            <>
              <button type="button" disabled={busy} onClick={() => setReview(false)}>
                Quay lại sửa
              </button>
              <button className="roster-primary" type="button" disabled={busy} onClick={save}>
                {busy ? 'Đang lưu…' : 'Lưu hồ sơ'}
              </button>
            </>
          ) : (
            !readOnly && (
              <button className="roster-primary" type="submit" form={formId}>
                Xem lại →
              </button>
            )
          )}
        </div>
      }
    >
      <p className="roster-entry-note">
        Địa bàn quản lý: ấp đang chọn. Bỏ trống thông tin chưa biết; vị trí hộ được tạo tạm trong ranh TC2.
      </p>
      {error && (
        <div role="alert" className="roster-error">
          {error}
        </div>
      )}
      <form
        id={formId}
        noValidate
        onSubmit={e => {
          e.preventDefault();
          const empty = fields.filter(isMissing).map(f => f.key);
          setMissing(empty);
          if (empty.length) {
            requestAnimationFrame(() => summaryRef.current?.focus());
            return;
          }
          setReview(true);
        }}
      >
        {missing.length > 0 && !review && (
          <div ref={summaryRef} tabIndex={-1} role="alert" className="roster-error roster-error-summary">
            <strong>Còn {missing.length} thông tin bắt buộc chưa nhập:</strong>
            <ul>
              {fields
                .filter(f => missing.includes(f.key))
                .map(f => (
                  <li key={f.key}>{f.label}</li>
                ))}
            </ul>
          </div>
        )}
        {!review ? (
          <div className="roster-fields">
            {shown.map(f => (
              <div key={f.key} className="roster-field">
                <label>
                  {f.label}
                  {f.required && ' *'}
                  {f.options ? (
                    <select
                      disabled={readOnly}
                      required={f.required}
                      aria-invalid={missing.includes(f.key) || undefined}
                      aria-describedby={missing.includes(f.key) ? `editor-error-${f.key}` : undefined}
                      value={text(data[f.key])}
                      onChange={e => change(f.key, e.target.value)}
                    >
                      {f.options.map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  ) : f.type === 'checkbox' ? (
                    <input type="checkbox" checked={Boolean(data[f.key])} onChange={e => change(f.key, e.target.checked)} />
                  ) : f.type === 'textarea' ? (
                    <textarea
                      readOnly={readOnly}
                      rows={3}
                      value={text(data[f.key])}
                      maxLength={2000}
                      onChange={e => change(f.key, e.target.value)}
                    />
                  ) : (
                    <input
                      required={f.required}
                      readOnly={readOnly}
                      aria-invalid={missing.includes(f.key) || undefined}
                      aria-describedby={missing.includes(f.key) ? `editor-error-${f.key}` : undefined}
                      type={f.type ?? 'text'}
                      value={text(data[f.key])}
                      maxLength={2000}
                      onChange={e => change(f.key, e.target.value)}
                    />
                  )}
                </label>
                {missing.includes(f.key) && (
                  <span id={`editor-error-${f.key}`} className="roster-field-error">
                    Vui lòng nhập {f.label.toLowerCase()}
                  </span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div>
            <h3>Kiểm tra trước khi lưu</h3>
            <table className="gis-stack-table">
              <thead>
                <tr>
                  <th>Thông tin</th>
                  <th>Trước</th>
                  <th>Sau</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(f => (
                  <tr key={f.key}>
                    <td data-label="Thông tin">{f.label}</td>
                    <td data-label="Trước">{(f.type === 'date' ? displayDate(initial[f.key]) : text(initial[f.key])) || 'Chưa có'}</td>
                    <td data-label="Sau">
                      {f.type === 'checkbox'
                        ? data[f.key]
                          ? 'Có'
                          : 'Không'
                        : f.type === 'date'
                          ? displayDate(data[f.key]) || 'Chưa rõ'
                          : (f.options?.find(o => o[0] === data[f.key])?.[1] ?? (text(data[f.key]) || 'Chưa rõ'))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </form>
    </ResponsiveDialog>
  );
}
