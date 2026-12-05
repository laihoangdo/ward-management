import React, { useId, useState } from 'react';
import axios from 'axios';
import { ResponsiveDialog } from '../shared/ui';
import { Button, Input, NativeSelect, Textarea } from '../shared/ui/primitives';
import { FilterChips, FormErrorSummary, FormField, ResidentPicker, type FormError, type PickedResident } from '../shared/patterns';
import { todayIso } from '../shared/util/format';
import { errorText } from '../shared/util/apiError';
import { BOARDING_API, type Row } from './boardingModel';

const MESSAGES: Record<string, string> = {
  resident: 'Chọn nhân khẩu',
  fullName: 'Nhập họ tên',
  movedInOn: 'Nhập ngày đến ở',
  identity: 'Số giấy tờ phải là 9–12 chữ số',
};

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
  const [chosen, setChosen] = useState<PickedResident | null>(null);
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
  const [errors, setErrors] = useState<FormError[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = useId();
  const fieldId = (key: string) => `${formId}-${key}`;
  const errorFor = (key: string) => errors.find(e => e.field === fieldId(key))?.message;
  const set = (key: string, value: string) => setData(d => ({ ...d, [key]: value }));

  const save = async () => {
    const missing: string[] = [];
    if (!editing && mode === 'resident' && !chosen) missing.push('resident');
    if (!editing && mode === 'outside' && !data.fullName?.trim()) missing.push('fullName');
    if (!data.movedInOn) missing.push('movedInOn');
    if (data.identity && !/^\d{9,12}$/.test(data.identity)) missing.push('identity');
    setErrors(missing.map(key => ({ field: fieldId(key), message: MESSAGES[key] })));
    if (missing.length) return;
    setBusy(true);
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
      setErrors([{ field: fieldId('movedInOn'), message: errorText(e) }]);
    } finally {
      setBusy(false);
    }
  };

  const text = (key: string, label: string, props: React.ComponentProps<typeof Input> = {}, required = false) => (
    <FormField label={label} required={required} error={errorFor(key)}>
      <Input id={fieldId(key)} value={data[key] ?? ''} onChange={e => set(key, e.target.value)} {...props} />
    </FormField>
  );

  const title = editing ? `Sửa lượt ở: ${tenancy?.full_name}` : `Đăng ký người thuê phòng ${room.code}`;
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
        <FormErrorSummary errors={errors} title="Kiểm tra lại" />
        {!editing && (
          <FilterChips
            label="Nguồn thông tin người thuê"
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
        )}
        <form
          id={formId}
          noValidate
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={e => {
            e.preventDefault();
            void save();
          }}
        >
          {!editing &&
            (mode === 'resident' ? (
              <div className="sm:col-span-2">
                <ResidentPicker
                  id={fieldId('resident')}
                  label="Tìm nhân khẩu theo họ tên hoặc số ĐDCN"
                  required
                  value={chosen}
                  onChange={setChosen}
                  error={errorFor('resident')}
                  autoFocus
                />
              </div>
            ) : (
              <>
                {text('fullName', 'Họ và tên', { maxLength: 255, autoFocus: true }, true)}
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
              </>
            ))}
          {text('homeAddress', 'Nơi thường trú / quê quán', { maxLength: 500 })}
          {text('workplace', 'Nơi làm việc, học tập', { maxLength: 300 })}
          {text('phone', 'Số điện thoại', { maxLength: 30 })}
          {text('movedInOn', 'Ngày đến ở', { type: 'date', max: todayIso() }, true)}
          {text('declaredOn', 'Ngày khai báo tạm trú / lưu trú', { type: 'date', max: todayIso() })}
          {text('expectedUntil', 'Ở đến ngày (dự kiến / hạn tạm trú)', { type: 'date', min: data.movedInOn || undefined })}
          <FormField label="Ghi chú" className="sm:col-span-2">
            <Textarea rows={2} maxLength={2000} value={data.notes ?? ''} onChange={e => set('notes', e.target.value)} />
          </FormField>
          <p className="m-0 text-xs text-muted-foreground sm:col-span-2">
            Để trống ngày khai báo nếu người thuê chưa khai báo: nhà trọ sẽ được đánh dấu cần nhắc.
          </p>
        </form>
      </div>
    </ResponsiveDialog>
  );
}
