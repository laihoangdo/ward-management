import React, { useEffect, useId, useState } from 'react';
import axios from 'axios';
import { useForm } from 'react-hook-form';
import { ResponsiveDialog } from '../shared/ui';
import { Alert, Button, Input, NativeSelect, Textarea } from '../shared/ui/primitives';
import { FormErrorSummary, FormField, type FormError } from '../shared/patterns';
import { CATEGORIES, SUBJECT_API, type Row, type SubjectCategory } from './subjectModel';
import { birthText, todayIso } from '../shared/util/format';
import { errorText } from '../shared/util/apiError';

type Person = { id: string; full_name: string; birth_date?: string; birth_year?: number; birth_date_precision?: string };

type Values = {
  category: SubjectCategory;
  subgroup: string;
  managedFrom: string;
  managedUntil: string;
  summonIntervalMonths: string;
  suspiciousSigns: string;
  tb136Scope: string;
  notes: string;
};

/**
 * Put a resident under management, or edit an active subject's period, interval and notes.
 * The category and the resident cannot change after creation; end the subject and create a new one instead.
 */
export default function SubjectForm({
  subject,
  person,
  political,
  onSaved,
  onClose,
}: {
  /** Existing subject to edit; absent to create. */
  subject?: Row;
  /** Resident chosen beforehand (from the resident detail); otherwise the form searches for one. */
  person?: Person;
  political: boolean;
  onSaved: (subject: Row) => void;
  onClose: () => void;
}) {
  const editing = Boolean(subject);
  const categories = CATEGORIES.filter(c => political || c.code !== 'CT');
  const formId = useId();
  const ids = { person: `${formId}-person`, managedFrom: `${formId}-managedFrom` };
  const [chosen, setChosen] = useState<Person | undefined>(
    person ?? (subject ? { id: subject.resident_id, full_name: subject.full_name, ...subject } : undefined),
  );
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Person[]>([]);
  const [personMissing, setPersonMissing] = useState(false);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting, submitCount },
  } = useForm<Values>({
    defaultValues: {
      category: (subject?.category as SubjectCategory) ?? categories[0]?.code ?? 'HS',
      subgroup: subject?.subgroup ?? '',
      managedFrom: subject?.managed_from ?? todayIso(),
      managedUntil: subject?.managed_until ?? '',
      summonIntervalMonths: String(subject?.summon_interval_months ?? 1),
      suspiciousSigns: subject?.suspicious_signs ?? '',
      tb136Scope: subject?.tb136_scope ?? '',
      notes: subject?.notes ?? '',
    },
  });
  const managedFrom = watch('managedFrom');
  const suspect = watch('category') === 'NV';

  useEffect(() => {
    if (chosen || query.trim().length < 2) {
      setMatches([]);
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      axios
        .get<Person[]>('/api/roster/residents/search', { params: { search: query.trim() } })
        .then(r => {
          if (!cancelled) setMatches(Array.isArray(r.data) ? r.data : []);
        })
        .catch(e => {
          if (!cancelled) setServerError(errorText(e));
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, chosen]);

  const summary: FormError[] =
    submitCount > 0
      ? [
          ...(personMissing ? [{ field: ids.person, message: 'Chọn nhân khẩu cần đưa vào diện quản lý' }] : []),
          ...(errors.managedFrom?.message ? [{ field: ids.managedFrom, message: errors.managedFrom.message }] : []),
        ]
      : [];

  const save = async (values: Values) => {
    setServerError('');
    if (!chosen) {
      setPersonMissing(true);
      return;
    }
    const body = {
      ...values,
      category: values.category ?? subject?.category,
      residentId: chosen.id,
      version: subject?.version,
    };
    try {
      const response = editing ? await axios.put<Row>(`${SUBJECT_API}/${subject?.id}`, body) : await axios.post<Row>(SUBJECT_API, body);
      onSaved(response.data);
    } catch (e) {
      setServerError(errorText(e));
    }
  };

  const title = editing ? 'Sửa hồ sơ đối tượng' : 'Đưa nhân khẩu vào diện quản lý đối tượng';
  return (
    <ResponsiveDialog
      open={true}
      onClose={onClose}
      title={title}
      size="lg"
      preventClose={isSubmitting}
      closeDisabled={isSubmitting}
      className="roster-entry-dialog"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={isSubmitting} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting}>
            {isSubmitting ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Đưa vào diện quản lý'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="m-0 text-sm text-muted-foreground">
          Thông tin cá nhân, ảnh và địa chỉ lấy từ hồ sơ nhân khẩu; ở đây chỉ ghi diện quản lý. Mọi thay đổi đều được ghi nhật ký.
        </p>
        <FormErrorSummary errors={summary} />
        {serverError && <Alert tone="danger">{serverError}</Alert>}
        <form
          id={formId}
          noValidate
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={e => {
            if (!chosen) setPersonMissing(true);
            void handleSubmit(save)(e);
          }}
        >
          {chosen ? (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-sm font-medium">Nhân khẩu</span>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted px-3 py-2 text-sm">
                <span>
                  <strong>{chosen.full_name}</strong> · {birthText(chosen)}
                </span>
                {!editing && !person && (
                  <Button variant="outline" size="sm" onClick={() => setChosen(undefined)}>
                    Chọn người khác
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <FormField
                label="Tìm nhân khẩu theo họ tên hoặc số ĐDCN"
                required
                error={personMissing && submitCount > 0 ? 'Chọn nhân khẩu cần đưa vào diện quản lý' : undefined}
              >
                <Input
                  id={ids.person}
                  autoFocus
                  type="search"
                  value={query}
                  maxLength={100}
                  placeholder="Nhập ít nhất 2 ký tự"
                  onChange={e => setQuery(e.target.value)}
                />
              </FormField>
              {matches.length > 0 && (
                <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Kết quả tìm nhân khẩu">
                  {matches.map(m => (
                    <li key={m.id} className="flex flex-wrap items-baseline gap-2">
                      <Button
                        variant="link"
                        onClick={() => {
                          setChosen(m);
                          setPersonMissing(false);
                        }}
                      >
                        {m.full_name}
                      </Button>
                      <span className="text-xs text-muted-foreground">{birthText(m)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {query.trim().length >= 2 && matches.length === 0 && (
                <span className="text-xs text-muted-foreground">Không thấy? Thêm nhân khẩu ở mục Quản lý nhân khẩu trước.</span>
              )}
            </div>
          )}
          <FormField label="Hệ đối tượng" required>
            <NativeSelect autoFocus={Boolean(chosen)} disabled={editing} {...register('category')}>
              {categories.map(c => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Hệ / loại đối tượng (ghi rõ)">
            <Input maxLength={200} {...register('subgroup')} />
          </FormField>
          <FormField label="Ngày đưa vào quản lý" required error={errors.managedFrom?.message}>
            <Input
              id={ids.managedFrom}
              type="date"
              max={todayIso()}
              {...register('managedFrom', { required: 'Nhập ngày đưa vào quản lý' })}
            />
          </FormField>
          <FormField label="Thời hạn quản lý đến (nếu có)">
            <Input type="date" min={managedFrom} {...register('managedUntil')} />
          </FormField>
          <FormField label="Gọi hỏi, răn đe mỗi (tháng)">
            <Input type="number" min={1} max={12} {...register('summonIntervalMonths')} />
          </FormField>
          {suspect && (
            <>
              <FormField label="Diện quản lý theo TB136">
                <Input maxLength={200} {...register('tb136Scope')} />
              </FormField>
              <FormField label="Biểu hiện nghi vấn" className="sm:col-span-2">
                <Textarea rows={3} maxLength={2000} {...register('suspiciousSigns')} />
              </FormField>
            </>
          )}
          <FormField label="Lưu ý khác" className="sm:col-span-2">
            <Textarea rows={3} maxLength={2000} {...register('notes')} />
          </FormField>
        </form>
      </div>
    </ResponsiveDialog>
  );
}
