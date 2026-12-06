import React, { useId, useState } from 'react';
import axios from 'axios';
import AttachmentGallery from '../shared/attachments/AttachmentGallery';
import HouseholdInspectionPhotos from '../roster/HouseholdInspectionPhotos';
import {
  EntryDialog,
  Fact,
  FactList,
  FilterChips,
  FormErrorSummary,
  FormField,
  RecordItem,
  RecordList,
  RecordSection,
  ResidentPicker,
  StatusBadge,
  type FormError,
  type PickedResident,
} from '../shared/patterns';
import { ResponsiveDialog } from '../shared/ui';
import { Badge, Button, Input, NativeSelect, Textarea } from '../shared/ui/primitives';
import { birthText, displayDay, genderLabel, todayIso } from '../shared/util/format';
import { errorText } from '../shared/util/apiError';
import { FACILITY_API, licenseLabel, typeLabel, type Row } from './facilityModel';

/** Add an employee: a resident of the hamlet (data stays on the resident) or a person from outside the roster. */
function EmployeeDialog({ facilityId, onSaved, onClose }: { facilityId: string; onSaved: (f: Row) => void; onClose: () => void }) {
  const [mode, setMode] = useState<'resident' | 'outside'>('resident');
  const [chosen, setChosen] = useState<PickedResident | null>(null);
  const [data, setData] = useState<Record<string, string>>({ startedOn: '' });
  const [errors, setErrors] = useState<FormError[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = useId();
  const fieldId = (key: string) => `${formId}-${key}`;
  const errorFor = (key: string) => errors.find(e => e.field === fieldId(key))?.message;
  const set = (key: string, value: string) => setData(d => ({ ...d, [key]: value }));

  const save = async () => {
    if (mode === 'resident' && !chosen) return setErrors([{ field: fieldId('resident'), message: 'Chọn nhân khẩu' }]);
    if (mode === 'outside' && !data.fullName?.trim()) return setErrors([{ field: fieldId('fullName'), message: 'Nhập họ tên nhân viên' }]);
    setBusy(true);
    setErrors([]);
    try {
      const body = mode === 'resident' ? { ...data, residentId: chosen?.id } : data;
      const response = await axios.post<Row>(`${FACILITY_API}/${facilityId}/employees`, body);
      onSaved(response.data);
      onClose();
    } catch (e) {
      setErrors([{ field: fieldId(mode === 'resident' ? 'resident' : 'fullName'), message: errorText(e) }]);
    } finally {
      setBusy(false);
    }
  };

  const text = (key: string, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <FormField label={label} error={errorFor(key)} required={key === 'fullName'}>
      <Input id={fieldId(key)} value={data[key] ?? ''} onChange={e => set(key, e.target.value)} {...props} />
    </FormField>
  );

  return (
    <ResponsiveDialog
      open={true}
      onClose={onClose}
      title="Thêm nhân viên cơ sở"
      size="lg"
      preventClose={busy}
      closeDisabled={busy}
      className="roster-entry-dialog"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form={formId} disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <FormErrorSummary errors={errors} />
        <FilterChips
          label="Nguồn thông tin nhân viên"
          selected={mode}
          onSelect={key => {
            setMode(key as 'resident' | 'outside');
            setErrors([]);
          }}
          items={[
            { key: 'resident', label: 'Nhân khẩu trong địa bàn' },
            { key: 'outside', label: 'Người ngoài địa bàn' },
          ]}
        />
        <form
          id={formId}
          noValidate
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={e => {
            e.preventDefault();
            void save();
          }}
        >
          {mode === 'resident' ? (
            <div className="sm:col-span-2">
              <ResidentPicker
                id={fieldId('resident')}
                label="Tìm nhân khẩu theo họ tên hoặc số ĐDCN"
                value={chosen}
                onChange={setChosen}
                error={errorFor('resident')}
                autoFocus
              />
            </div>
          ) : (
            <>
              {text('fullName', 'Họ và tên', { maxLength: 255, autoFocus: true })}
              {text('birthYear', 'Năm sinh', { type: 'number', min: 1900, max: Number(todayIso().slice(0, 4)) })}
              <FormField label="Giới tính">
                <NativeSelect value={data.gender ?? ''} onChange={e => set('gender', e.target.value)}>
                  <option value="">Chưa rõ</option>
                  <option value="MALE">Nam</option>
                  <option value="FEMALE">Nữ</option>
                  <option value="OTHER">Khác</option>
                </NativeSelect>
              </FormField>
              {text('identity', 'Số ĐDCN / CCCD (giữ số 0 đầu)', { inputMode: 'numeric', maxLength: 12 })}
              {text('homeAddress', 'Quê quán / nơi thường trú', { maxLength: 500 })}
            </>
          )}
          {text('position', 'Công việc / chức vụ', { maxLength: 200 })}
          {text('phone', 'Số điện thoại', { maxLength: 30 })}
          {text('startedOn', 'Ngày bắt đầu làm việc', { type: 'date', max: todayIso() })}
          <FormField label="Ghi chú" className="sm:col-span-2">
            <Textarea rows={2} maxLength={2000} value={data.notes ?? ''} onChange={e => set('notes', e.target.value)} />
          </FormField>
        </form>
      </div>
    </ResponsiveDialog>
  );
}

/** Licence warning badges shared with the list. */
export function LicenseBadges({ facility }: { facility: Row }) {
  return (
    <>
      {facility.license_expired && <StatusBadge kind="facilityLicense" value="EXPIRED" />}
      {facility.license_due && <StatusBadge kind="facilityLicense" value="DUE" />}
    </>
  );
}

export type FacilityDialog = '' | 'employee' | 'violation' | { end: Row };

/**
 * Owner, employees, violations, registered papers and attachments of an establishment, with the add-employee / violation
 * dialogs. Shared by "Cơ sở kinh doanh & DN" and the boarding-house record, which shows the same facts.
 */
export function FacilityRecordSections({
  facility,
  canManage,
  onChanged,
  dialog,
  setDialog,
}: {
  facility: Row;
  canManage: boolean;
  onChanged: (facility: Row) => void;
  dialog: FacilityDialog;
  setDialog: (dialog: FacilityDialog) => void;
}) {
  const employees: Row[] = facility.employees ?? [];
  const violations: Row[] = facility.violations ?? [];
  const documents: Row[] = facility.documents ?? [];
  const owner: Row | null = facility.owner ?? null;
  const active = employees.filter(e => !e.ended_on);
  const former = employees.filter(e => e.ended_on);

  const post = async (path: string, body: Record<string, unknown>) => {
    const { data } = await axios.post<Row>(`${FACILITY_API}/${facility.id}/${path}`, body);
    onChanged(data);
  };

  const employeeCard = (e: Row) => (
    <RecordItem
      key={e.id}
      title={e.full_name}
      badges={
        <>
          {e.position && <Badge>{e.position}</Badge>}
          {e.resident_id && <Badge tone="ok">Nhân khẩu địa bàn</Badge>}
        </>
      }
      meta={[
        e.birth_year && `Sinh ${e.birth_year}`,
        e.gender && genderLabel(e.gender),
        e.identity_masked && `ĐDCN ${e.identity_masked}`,
        e.phone,
        e.home_address,
      ]}
      action={
        canManage && !e.ended_on ? (
          <Button variant="outline" size="sm" onClick={() => setDialog({ end: e })}>
            Ghi nghỉ việc
          </Button>
        ) : undefined
      }
    >
      <span className="text-xs text-muted-foreground">
        {e.started_on ? `Từ ${displayDay(e.started_on)}` : 'Chưa rõ ngày bắt đầu'}
        {e.ended_on ? ` · nghỉ ${displayDay(e.ended_on)}` : ''}
      </span>
    </RecordItem>
  );

  return (
    <>
      <RecordSection title="Chủ cơ sở">
        {owner ? (
          <FactList>
            <Fact label="Họ và tên">{owner.full_name}</Fact>
            <Fact label="Ngày sinh">{birthText(owner)}</Fact>
            <Fact label="Giới tính">{genderLabel(owner.gender)}</Fact>
            <Fact label="Số ĐDCN">
              <span className="tabular-nums">{owner.identity_masked || 'Chưa có'}</span>
            </Fact>
            <Fact label="Số điện thoại">{facility.phone || 'Chưa có'}</Fact>
            <Fact label="Nghề nghiệp">{owner.occupation || 'Chưa có'}</Fact>
          </FactList>
        ) : (
          <p className="m-0 text-muted-foreground">
            {facility.representative_name ? `Người đại diện: ${facility.representative_name}` : 'Chưa xác minh chủ cơ sở'}
            {facility.phone ? ` · ${facility.phone}` : ''}. Gắn chủ hộ đã xác minh ở Danh sách hộ dân để có đủ thông tin cá nhân.
          </p>
        )}
      </RecordSection>

      <RecordSection title={`Nhân viên cơ sở (${active.length} đang làm)`}>
        {employees.length === 0 && <p className="m-0 text-muted-foreground">Chưa ghi nhận nhân viên.</p>}
        {active.length > 0 && <RecordList>{active.map(employeeCard)}</RecordList>}
        {former.length > 0 && (
          <RecordSection title="Đã nghỉ việc" count={former.length} defaultOpen={false}>
            <RecordList>{former.map(employeeCard)}</RecordList>
          </RecordSection>
        )}
      </RecordSection>

      <RecordSection title="Lịch sử vi phạm" count={violations.length} empty="Chưa ghi nhận vi phạm.">
        {violations.length > 0 && (
          <RecordList>
            {violations.map(v => (
              <RecordItem
                key={v.id}
                title={v.content}
                meta={[displayDay(v.occurred_on), v.decision_no && `QĐ số ${v.decision_no}`, v.authority, v.penalty]}
              >
                {v.notes && <span className="text-xs text-muted-foreground">{v.notes}</span>}
              </RecordItem>
            ))}
          </RecordList>
        )}
      </RecordSection>

      <RecordSection title="Giấy tờ đã đăng ký" count={documents.length} empty="Chưa có giấy tờ trong mục Quản lý giấy tờ & ANTT.">
        {documents.length > 0 && (
          <RecordList>
            {documents.map(d => (
              <RecordItem
                key={d.id}
                title={d.doc_name}
                meta={[
                  d.document_number && `Số ${d.document_number}`,
                  d.issuing_authority,
                  d.issued_on && `cấp ${displayDay(d.issued_on)}`,
                  d.expiry_on && `hết hạn ${displayDay(d.expiry_on)}`,
                ]}
              />
            ))}
          </RecordList>
        )}
      </RecordSection>

      <HouseholdInspectionPhotos gisHouseholdId={facility.gis_household_id} />

      <AttachmentGallery
        base={`${FACILITY_API}/${facility.id}/attachments`}
        title="Giấy tờ, hình ảnh kèm theo"
        noun="giấy tờ, hình ảnh kèm theo"
        allowPdf
        canEdit={canManage}
        hint="Ảnh JPEG/PNG (tự thu nhỏ) hoặc bản quét PDF tối đa 20 MB; tối đa 30 tệp."
      />

      {dialog === 'employee' && <EmployeeDialog facilityId={facility.id} onSaved={onChanged} onClose={() => setDialog('')} />}
      {dialog === 'violation' && (
        <EntryDialog
          title="Ghi vi phạm của cơ sở"
          initial={{}}
          fields={[
            { key: 'content', label: 'Nội dung vi phạm', required: true },
            { key: 'occurredOn', label: 'Ngày vi phạm', type: 'date' },
            { key: 'decisionNo', label: 'Số quyết định xử lý', max: 100 },
            { key: 'authority', label: 'Cơ quan xử lý', max: 200 },
            { key: 'penalty', label: 'Hình thức xử lý' },
            { key: 'notes', label: 'Ghi chú', type: 'textarea' },
          ]}
          submit={data => post('violations', data)}
          onClose={() => setDialog('')}
        />
      )}
      {typeof dialog === 'object' && (
        <EntryDialog
          title={`Ghi nghỉ việc: ${dialog.end.full_name}`}
          initial={{ endedOn: todayIso() }}
          fields={[{ key: 'endedOn', label: 'Ngày nghỉ việc', type: 'date', required: true }]}
          submit={data => post(`employees/${dialog.end.id}/end`, data)}
          onClose={() => setDialog('')}
        />
      )}
    </>
  );
}

export default function FacilityDetail({
  facility,
  canManage,
  canEditHousehold,
  onChanged,
  onEditHousehold,
  onOpenBoarding,
  onClose,
  inDrawer = false,
}: {
  facility: Row;
  canManage: boolean;
  canEditHousehold: boolean;
  onChanged: (facility: Row) => void;
  onEditHousehold: (id: string) => void;
  /** Opens the rooms and tenants of a boarding house in "Quản lý nhà trọ". */
  onOpenBoarding?: (id: string) => void;
  onClose?: () => void;
  inDrawer?: boolean;
}) {
  const [dialog, setDialog] = useState<FacilityDialog>('');
  const boarding = Boolean(onOpenBoarding) && facility.type === 'BOARDING_HOUSE';
  const hasActions = canManage || boarding || canEditHousehold || Boolean(onClose);

  return (
    <section className="flex flex-col gap-4 text-sm" aria-label={`Hồ sơ cơ sở ${facility.business_name || facility.raw_address}`}>
      {(!inDrawer || hasActions) && (
        <div className="flex flex-col gap-3 border-b border-border pb-4">
          {!inDrawer && (
            <div className="flex flex-col gap-1">
              <h2 className="m-0 text-lg font-semibold">{facility.business_name || 'Chưa có tên cơ sở'}</h2>
              <p className="m-0 text-muted-foreground">
                {typeLabel(facility.type)}
                {facility.business_category ? ` · ${facility.business_category}` : ''}
              </p>
              <div className="flex flex-wrap gap-1">
                {facility.is_conditional && <StatusBadge kind="facilityLicense" value="CONDITIONAL" />}
                <LicenseBadges facility={facility} />
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {canManage && (
              <>
                <Button onClick={() => setDialog('employee')}>+ Nhân viên</Button>
                <Button variant="outline" onClick={() => setDialog('violation')}>
                  + Vi phạm
                </Button>
              </>
            )}
            {boarding && (
              <Button variant="outline" onClick={() => onOpenBoarding?.(facility.id)}>
                Phòng &amp; người thuê
              </Button>
            )}
            {canEditHousehold && (
              <Button variant="outline" onClick={() => onEditHousehold(facility.id)}>
                Sửa tên, ngành nghề, giấy phép
              </Button>
            )}
            {onClose && (
              <Button variant="ghost" onClick={onClose}>
                Đóng
              </Button>
            )}
          </div>
        </div>
      )}

      <FactList>
        <Fact label="Địa chỉ" wide>
          {facility.raw_address}
        </Fact>
        <Fact label="Loại giấy phép">{facility.license_type ? licenseLabel(facility.license_type) : 'Chưa có'}</Fact>
        <Fact label="Số giấy phép">{facility.license_number || 'Chưa có'}</Fact>
        <Fact label="Thời hạn giấy phép">{facility.license_expiry_on ? displayDay(facility.license_expiry_on) : 'Chưa ghi'}</Fact>
        <Fact label="Số HSCT">{facility.source_case_number || 'Chưa có'}</Fact>
      </FactList>

      <FacilityRecordSections facility={facility} canManage={canManage} onChanged={onChanged} dialog={dialog} setDialog={setDialog} />
    </section>
  );
}
