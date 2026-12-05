import React, { useState } from 'react';
import axios from 'axios';
import ResidentPhotos from '../roster/ResidentPhotos';
import SubjectForm from './SubjectForm';
import { RECORD_KINDS, SUBJECT_API, categoryLabel, recordLabel, violationsOnly, type Row } from './subjectModel';
import { birthText, displayDay, genderLabel, todayIso } from '../shared/util/format';
import { errorText } from '../shared/util/apiError';
import { Badge, Button } from '../shared/ui/primitives';
import { EntryDialog, StatusBadge } from '../shared/patterns';

/** Due badges shared with the list. */
export function DueBadges({ subject }: { subject: Row }) {
  const flags: [boolean, string][] = [
    [subject.status === 'ENDED', 'ENDED'],
    [Boolean(subject.management_expired), 'MANAGEMENT_EXPIRED'],
    [Boolean(subject.management_due), 'MANAGEMENT_DUE'],
    [Boolean(subject.summon_overdue), 'SUMMON_OVERDUE'],
    [Boolean(subject.summon_due), 'SUMMON_DUE'],
  ];
  return (
    <>
      {flags
        .filter(([on]) => on)
        .map(([, value]) => (
          <StatusBadge key={value} kind="subjectDue" value={value} />
        ))}
    </>
  );
}

const Fact = ({ label, wide = false, children }: { label: string; wide?: boolean; children: React.ReactNode }) => (
  <div className={wide ? 'sm:col-span-2' : undefined}>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="m-0 break-words">{children}</dd>
  </div>
);

const Entries = ({ title, empty, children, count }: { title: string; empty: string; count: number; children: React.ReactNode }) => (
  <details open className="rounded-lg border border-border bg-card">
    <summary className="cursor-pointer px-3 py-2.5 font-semibold">
      {title} ({count})
    </summary>
    <div className="border-t border-border px-3 py-2">
      {count === 0 ? (
        <p className="m-0 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">{children}</ul>
      )}
    </div>
  </details>
);

export default function SubjectDetail({
  subject,
  canManage,
  canRevealIdentity = false,
  political,
  onChanged,
  onClose,
  inDrawer = false,
}: {
  subject: Row;
  canManage: boolean;
  /** May show the full identity number (canRevealIdentity); each reveal goes through the audited roster endpoint. */
  canRevealIdentity?: boolean;
  political: boolean;
  onChanged: (subject: Row) => void;
  onClose?: () => void;
  inDrawer?: boolean;
}) {
  const [dialog, setDialog] = useState<'' | 'edit' | 'record' | 'summon' | 'end'>('');
  const [revealed, setRevealed] = useState<{ id: string; number: string } | null>(null);
  const [revealError, setRevealError] = useState('');
  const shownNumber = revealed && revealed.id === subject.identity_id ? revealed.number : null;
  // Full numbers are only disclosed by the audited roster endpoint, which also checks the person's hamlet.
  const toggleIdentity = async () => {
    setRevealError('');
    if (shownNumber) {
      setRevealed(null);
      return;
    }
    try {
      const { data } = await axios.post<{ number: string }>(
        `/api/roster/residents/${subject.resident_id}/identities/${subject.identity_id}/reveal`,
        {},
      );
      setRevealed({ id: String(subject.identity_id), number: data.number });
    } catch (e) {
      setRevealError(errorText(e));
    }
  };
  const active = subject.status === 'ACTIVE';
  const kinds = RECORD_KINDS.filter(k => !violationsOnly(subject.category) || k.code === 'VI_PHAM');
  const records: Row[] = subject.records ?? [];
  const summons: Row[] = subject.summons ?? [];

  const post = async (path: string, body: Record<string, unknown>) => {
    const { data } = await axios.post<Row>(`${SUBJECT_API}/${subject.id}/${path}`, body);
    onChanged(data);
  };

  return (
    <section className="flex flex-col gap-4 text-sm" aria-label={`Hồ sơ đối tượng ${subject.full_name}`}>
      {(!inDrawer || (canManage && active) || Boolean(onClose)) && (
        <div className="flex flex-col gap-3">
          {!inDrawer && (
            <div className="flex flex-col gap-1">
              <h2 className="m-0 text-lg font-semibold">{subject.full_name}</h2>
              <p className="m-0 text-muted-foreground">
                {categoryLabel(subject.category)}
                {subject.subgroup ? ` · ${subject.subgroup}` : ''}
              </p>
              <div className="flex flex-wrap gap-1">
                <DueBadges subject={subject} />
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {canManage && active && (
              <>
                <Button onClick={() => setDialog('summon')}>+ Ghi gọi hỏi, răn đe</Button>
                <Button variant="outline" onClick={() => setDialog('record')}>
                  + {violationsOnly(subject.category) ? 'Vi phạm' : 'Tiền án / tiền sự / vi phạm'}
                </Button>
                <Button variant="outline" onClick={() => setDialog('edit')}>
                  Sửa diện quản lý
                </Button>
                <Button variant="outline" onClick={() => setDialog('end')}>
                  Kết thúc quản lý
                </Button>
              </>
            )}
            {onClose && (
              <Button variant="ghost" onClick={onClose}>
                Đóng
              </Button>
            )}
          </div>
        </div>
      )}

      <dl className="m-0 grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        <Fact label="Ngày sinh">{birthText(subject)}</Fact>
        <Fact label="Giới tính">{genderLabel(subject.gender)}</Fact>
        <Fact label="Số ĐDCN">
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{shownNumber ?? (subject.identity_masked || 'Chưa có')}</span>
            {canRevealIdentity && subject.identity_id && (
              <Button variant="link" size="sm" onClick={() => void toggleIdentity()}>
                {shownNumber ? 'Ẩn số' : 'Xem số đầy đủ (ghi nhật ký)'}
              </Button>
            )}
          </span>
          {revealError && (
            <span role="alert" className="block text-xs text-status-danger">
              {revealError}
            </span>
          )}
        </Fact>
        <Fact label="Số HSCT">{subject.case_number || 'Chưa có'}</Fact>
        <Fact label="Địa chỉ" wide>
          {subject.address || 'Chưa gắn hộ'}
        </Fact>
        <Fact label="Nghề nghiệp">{subject.occupation || 'Chưa có'}</Fact>
        <Fact label="Ngày đưa vào quản lý">{displayDay(subject.managed_from)}</Fact>
        <Fact label="Thời hạn quản lý">{subject.managed_until ? displayDay(subject.managed_until) : 'Không thời hạn'}</Fact>
        <Fact label="Chu kỳ gọi hỏi">{subject.summon_interval_months} tháng / lần</Fact>
        <Fact label="Gọi hỏi gần nhất">{subject.last_summon ? displayDay(subject.last_summon) : 'Chưa gọi hỏi'}</Fact>
        <Fact label="Gọi hỏi tiếp theo">{active ? displayDay(subject.next_summon_due) : '—'}</Fact>
        {subject.category === 'NV' && (
          <>
            <Fact label="Diện quản lý TB136">{subject.tb136_scope || 'Chưa ghi'}</Fact>
            <Fact label="Biểu hiện nghi vấn" wide>
              {subject.suspicious_signs || 'Chưa ghi'}
            </Fact>
          </>
        )}
        <Fact label="Lưu ý khác" wide>
          {subject.notes || 'Chưa có'}
        </Fact>
        {subject.status === 'ENDED' && (
          <Fact label="Kết thúc quản lý" wide>
            {displayDay(subject.ended_on)} · {subject.end_reason}
          </Fact>
        )}
      </dl>

      <ResidentPhotos residentId={subject.resident_id} api="/api/roster" />

      <Entries
        title={violationsOnly(subject.category) ? 'Thông tin vi phạm' : 'Tiền án, tiền sự, vi phạm'}
        empty="Chưa ghi nhận."
        count={records.length}
      >
        {records.map(r => (
          <li key={r.id} className="flex flex-col gap-1 rounded-md border border-border px-3 py-2">
            <span className="flex flex-wrap items-center gap-2">
              <Badge tone={r.kind === 'VI_PHAM' ? 'warning' : 'danger'}>{recordLabel(r.kind)}</Badge>
              <strong>{r.offense}</strong>
            </span>
            <span className="text-xs text-muted-foreground">
              {[displayDay(r.occurred_on), r.decision_no && `QĐ/BA số ${r.decision_no}`, r.authority, r.penalty]
                .filter(Boolean)
                .join(' · ')}
            </span>
            {r.notes && <span className="text-xs text-muted-foreground">{r.notes}</span>}
          </li>
        ))}
      </Entries>

      <Entries title="Gọi hỏi, răn đe" empty="Chưa gọi hỏi lần nào." count={summons.length}>
        {summons.map(s => (
          <li key={s.id} className="flex flex-col gap-1 rounded-md border border-border px-3 py-2">
            <span className="flex flex-wrap items-baseline gap-2">
              <strong>{displayDay(s.summoned_on)}</strong>
              <span className="text-xs text-muted-foreground">{s.officer}</span>
            </span>
            <span>{s.content}</span>
            {s.result && <span className="text-xs text-muted-foreground">Kết quả: {s.result}</span>}
          </li>
        ))}
      </Entries>

      {dialog === 'edit' && (
        <SubjectForm
          subject={subject}
          political={political}
          onSaved={saved => {
            onChanged(saved);
            setDialog('');
          }}
          onClose={() => setDialog('')}
        />
      )}
      {dialog === 'record' && (
        <EntryDialog
          title={violationsOnly(subject.category) ? 'Ghi thông tin vi phạm' : 'Ghi tiền án, tiền sự, vi phạm'}
          initial={{ kind: kinds[0].code }}
          fields={[
            { key: 'kind', label: 'Loại', type: 'select', options: kinds.map(k => [k.code, k.label]) },
            { key: 'offense', label: 'Tội danh / hành vi vi phạm', required: true },
            { key: 'occurredOn', label: 'Ngày (bản án / quyết định / vi phạm)', type: 'date' },
            { key: 'decisionNo', label: 'Số bản án / quyết định', max: 100 },
            { key: 'authority', label: 'Cơ quan xử lý', max: 200 },
            { key: 'penalty', label: 'Hình phạt / hình thức xử lý' },
            { key: 'notes', label: 'Ghi chú', type: 'textarea' },
          ]}
          submit={data => post('records', data)}
          onClose={() => setDialog('')}
        />
      )}
      {dialog === 'summon' && (
        <EntryDialog
          title="Ghi lần gọi hỏi, răn đe"
          initial={{ summonedOn: todayIso() }}
          fields={[
            { key: 'summonedOn', label: 'Ngày gọi hỏi', type: 'date', required: true },
            { key: 'officer', label: 'Cán bộ thực hiện (để trống: tài khoản đang dùng)', max: 255 },
            { key: 'content', label: 'Nội dung gọi hỏi, răn đe', type: 'textarea', required: true },
            { key: 'result', label: 'Kết quả, cam kết', type: 'textarea' },
          ]}
          submit={data => post('summons', data)}
          onClose={() => setDialog('')}
        />
      )}
      {dialog === 'end' && (
        <EntryDialog
          title="Kết thúc quản lý đối tượng"
          initial={{ endedOn: todayIso() }}
          fields={[
            { key: 'endedOn', label: 'Ngày kết thúc', type: 'date', required: true },
            { key: 'reason', label: 'Lý do kết thúc (hết hạn, chuyển đi, đưa ra khỏi diện…)', type: 'textarea', required: true, max: 500 },
          ]}
          submit={data => post('end', { ...data, version: subject.version })}
          onClose={() => setDialog('')}
        />
      )}
    </section>
  );
}
