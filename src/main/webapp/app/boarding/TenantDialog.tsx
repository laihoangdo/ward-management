import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { birthText, errorText, todayIso } from '../subjects/subjectModel';
import { BOARDING_API, type Row } from './boardingModel';

type Person = { id: string; full_name: string; birth_date?: string; birth_year?: number; birth_date_precision?: string };

/**
 * Registers a tenant in a room (a resident of the hamlet, or a person from outside the roster), or corrects a current stay
 * (`tenancy`): declaration date, expected end, contact details and notes. The expected end may lie in the future.
 */
export default function TenantDialog({
  houseId,
  room,
  tenancy,
  onSaved,
  onClose,
}: {
  houseId: string;
  room: Row;
  tenancy?: Row;
  onSaved: (house: Row) => void;
  onClose: () => void;
}) {
  const editing = Boolean(tenancy);
  const [mode, setMode] = useState<'resident' | 'outside'>('resident');
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Person[]>([]);
  const [chosen, setChosen] = useState<Person | null>(null);
  const [data, setData] = useState<Record<string, string>>((): Record<string, string> =>
    tenancy
      ? {
          movedInOn: tenancy.moved_in_on ?? '',
          expectedUntil: tenancy.expected_until ?? '',
          declaredOn: tenancy.declared_on ?? '',
          phone: tenancy.phone ?? '',
          homeAddress: tenancy.home_address ?? '',
          workplace: tenancy.workplace ?? '',
          notes: tenancy.notes ?? '',
        }
      : { movedInOn: todayIso() },
  );
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  const set = (key: string, value: string) => setData(d => ({ ...d, [key]: value }));

  useEffect(() => {
    if (editing || mode !== 'resident' || chosen || query.trim().length < 2) {
      setMatches([]);
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      axios
        .get<Person[]>('/api/roster/residents/search', { params: { search: query.trim() } })
        .then(r => !cancelled && setMatches(Array.isArray(r.data) ? r.data : []))
        .catch(e => !cancelled && setError(errorText(e)));
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, chosen, mode, editing]);

  const save = async () => {
    const missing: string[] = [];
    if (!editing && mode === 'resident' && !chosen) missing.push('resident');
    if (!editing && mode === 'outside' && !data.fullName?.trim()) missing.push('fullName');
    if (!data.movedInOn) missing.push('movedInOn');
    if (data.identity && !/^\d{9,12}$/.test(data.identity)) missing.push('identity');
    setInvalid(missing);
    if (missing.length) {
      const labels: Record<string, string> = {
        resident: 'chọn nhân khẩu',
        fullName: 'nhập họ tên',
        movedInOn: 'nhập ngày đến ở',
        identity: 'số giấy tờ phải là 9–12 chữ số',
      };
      setError(`Kiểm tra lại: ${missing.map(k => labels[k]).join(', ')}`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = editing
        ? await axios.put<Row>(`${BOARDING_API}/${houseId}/tenants/${tenancy?.id}`, data)
        : await axios.post<Row>(
            `${BOARDING_API}/${houseId}/rooms/${room.id}/tenants`,
            mode === 'resident' ? { ...data, residentId: chosen?.id } : data,
          );
      onSaved(response.data);
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const input = (key: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="roster-field">
      <label>
        {label}
        <input
          value={data[key] ?? ''}
          aria-invalid={invalid.includes(key) || undefined}
          onChange={e => set(key, e.target.value)}
          {...props}
        />
      </label>
    </div>
  );

  const title = editing ? `Sửa lượt ở: ${tenancy?.full_name}` : `Đăng ký người thuê phòng ${room.code}`;
  return (
    <div className="roster-overlay" onKeyDown={e => e.key === 'Escape' && !busy && onClose()}>
      <section role="dialog" aria-modal="true" aria-label={title} className="roster-dialog">
        <h2>{title}</h2>
        {error && (
          <div ref={errorRef} tabIndex={-1} role="alert" className="roster-error">
            {error}
          </div>
        )}
        {!editing && (
          <div className="roster-tabs" role="group" aria-label="Nguồn thông tin người thuê">
            <button type="button" aria-pressed={mode === 'resident'} onClick={() => setMode('resident')}>
              Nhân khẩu trong địa bàn
            </button>
            <button type="button" aria-pressed={mode === 'outside'} onClick={() => setMode('outside')}>
              Người ngoài địa bàn
            </button>
          </div>
        )}
        <form
          noValidate
          onSubmit={e => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="roster-fields">
            {!editing &&
              (mode === 'resident' ? (
                <div className="roster-field subject-field-wide">
                  {chosen ? (
                    <div className="roster-member-card">
                      <span>
                        <strong>{chosen.full_name}</strong> · {birthText(chosen)}
                      </span>
                      <button type="button" className="roster-btn-sm" onClick={() => setChosen(null)}>
                        Chọn người khác
                      </button>
                    </div>
                  ) : (
                    <label>
                      Tìm nhân khẩu theo họ tên hoặc số ĐDCN *
                      <input
                        autoFocus
                        type="search"
                        value={query}
                        maxLength={100}
                        aria-invalid={invalid.includes('resident') || undefined}
                        onChange={e => setQuery(e.target.value)}
                      />
                    </label>
                  )}
                  {!chosen && matches.length > 0 && (
                    <ul className="subject-match-list" aria-label="Kết quả tìm nhân khẩu">
                      {matches.map(m => (
                        <li key={m.id}>
                          <button type="button" className="roster-row-link" onClick={() => setChosen(m)}>
                            {m.full_name}
                          </button>{' '}
                          <span className="roster-subline">{birthText(m)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <>
                  {input('fullName', 'Họ và tên *', { maxLength: 255, autoFocus: true })}
                  {input('birthYear', 'Năm sinh', { type: 'number', min: 1900, max: Number(todayIso().slice(0, 4)) })}
                  <div className="roster-field">
                    <label>
                      Giới tính
                      <select value={data.gender ?? ''} onChange={e => set('gender', e.target.value)}>
                        <option value="">Chưa rõ</option>
                        <option value="MALE">Nam</option>
                        <option value="FEMALE">Nữ</option>
                        <option value="OTHER">Khác</option>
                      </select>
                    </label>
                  </div>
                  {input('identity', 'Số ĐDCN / CCCD (giữ số 0 đầu)', { inputMode: 'numeric', maxLength: 12 })}
                </>
              ))}
            {input('homeAddress', 'Nơi thường trú / quê quán', { maxLength: 500 })}
            {input('workplace', 'Nơi làm việc, học tập', { maxLength: 300 })}
            {input('phone', 'Số điện thoại', { maxLength: 30 })}
            {input('movedInOn', 'Ngày đến ở *', { type: 'date', max: todayIso() })}
            {input('declaredOn', 'Ngày khai báo tạm trú / lưu trú', { type: 'date', max: todayIso() })}
            {input('expectedUntil', 'Ở đến ngày (dự kiến / hạn tạm trú)', { type: 'date', min: data.movedInOn || undefined })}
            <div className="roster-field subject-field-wide">
              <label>
                Ghi chú
                <textarea rows={2} maxLength={2000} value={data.notes ?? ''} onChange={e => set('notes', e.target.value)} />
              </label>
            </div>
          </div>
          <p className="roster-subline">Để trống ngày khai báo nếu người thuê chưa khai báo: nhà trọ sẽ được đánh dấu cần nhắc.</p>
          <div className="roster-actions">
            <button type="button" disabled={busy} onClick={onClose}>
              Hủy
            </button>
            <button className="roster-primary" type="submit" disabled={busy}>
              {busy ? 'Đang lưu…' : 'Lưu'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
