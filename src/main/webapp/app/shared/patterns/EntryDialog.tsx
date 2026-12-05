import React, { useId, useState } from 'react';
import { ResponsiveDialog } from '../ui/ResponsiveDialog';
import { Button, Input, NativeSelect, Textarea } from '../ui/primitives';
import { FormField } from './FormField';
import { FormErrorSummary, type FormError } from './FormErrorSummary';
import { todayIso } from '../util/format';
import { errorText } from '../util/apiError';

export type Field = {
  key: string;
  label: string;
  type?: 'date' | 'textarea' | 'select';
  required?: boolean;
  /** [value, label] pairs for a select. */
  options?: string[][];
  max?: number;
};

export interface EntryDialogProps {
  title: string;
  fields: Field[];
  initial: Record<string, string>;
  submit: (data: Record<string, string>) => Promise<void>;
  onClose: () => void;
}

/** Small form dialog (a record, an interview, ending a period…): required fields are checked before submit. */
export function EntryDialog({ title, fields, initial, submit, onClose }: EntryDialogProps) {
  const [data, setData] = useState(initial);
  const [errors, setErrors] = useState<FormError[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = useId();
  const fieldId = (key: string) => `${formId}-${key}`;
  const fieldError = (key: string) => errors.find(e => e.field === fieldId(key))?.message;
  const set = (key: string, value: string) => {
    setData(current => ({ ...current, [key]: value }));
    setErrors(current => current.filter(e => e.field !== fieldId(key) || !value.trim()));
  };

  const save = async () => {
    const missing = fields
      .filter(f => f.required && !String(data[f.key] ?? '').trim())
      .map(f => ({ field: fieldId(f.key), message: `Nhập ${f.label.toLowerCase()}` }));
    setErrors(missing);
    if (missing.length) return;
    setBusy(true);
    try {
      await submit(data);
      onClose();
    } catch (e) {
      setErrors([{ field: fieldId(fields[0]?.key ?? ''), message: errorText(e) }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResponsiveDialog
      open={true}
      onClose={onClose}
      title={title}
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
      <FormErrorSummary errors={errors} />
      <form
        id={formId}
        noValidate
        className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={e => {
          e.preventDefault();
          void save();
        }}
      >
        {fields.map((f, index) => (
          <FormField
            key={f.key}
            label={f.label}
            required={f.required}
            error={fieldError(f.key)}
            className={f.type === 'textarea' ? 'sm:col-span-2' : undefined}
          >
            {f.type === 'select' ? (
              <NativeSelect id={fieldId(f.key)} autoFocus={index === 0} value={data[f.key]} onChange={e => set(f.key, e.target.value)}>
                {f.options?.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            ) : f.type === 'textarea' ? (
              <Textarea
                id={fieldId(f.key)}
                autoFocus={index === 0}
                rows={3}
                maxLength={f.max ?? 2000}
                value={data[f.key] ?? ''}
                onChange={e => set(f.key, e.target.value)}
              />
            ) : (
              <Input
                id={fieldId(f.key)}
                autoFocus={index === 0}
                type={f.type ?? 'text'}
                max={f.type === 'date' ? todayIso() : undefined}
                maxLength={f.max ?? 1000}
                value={data[f.key] ?? ''}
                onChange={e => set(f.key, e.target.value)}
              />
            )}
          </FormField>
        ))}
      </form>
    </ResponsiveDialog>
  );
}
