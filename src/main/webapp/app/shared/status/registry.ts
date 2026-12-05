import type { Tone } from '../ui/primitives/badge';

export type { Tone };
export interface StatusInfo {
  label: string;
  tone: Tone;
}

/**
 * One place for business status labels and colours. A tone is a meaning (ok, warning, danger, info, neutral),
 * never decoration; warning/danger only for something that needs action.
 */
export const STATUS_REGISTRY: Record<string, Record<string, StatusInfo>> = {
  subjectDue: {
    ENDED: { label: 'Đã kết thúc', tone: 'neutral' },
    MANAGEMENT_EXPIRED: { label: 'Quá hạn quản lý', tone: 'danger' },
    MANAGEMENT_DUE: { label: 'Sắp hết hạn quản lý', tone: 'warning' },
    SUMMON_OVERDUE: { label: 'Quá hạn gọi hỏi', tone: 'danger' },
    SUMMON_DUE: { label: 'Sắp đến hạn gọi hỏi', tone: 'warning' },
  },
  facilityLicense: {
    CONDITIONAL: { label: 'Ngành nghề có điều kiện về ANTT', tone: 'ok' },
    EXPIRED: { label: 'Giấy phép hết hạn', tone: 'danger' },
    DUE: { label: 'Giấy phép sắp hết hạn', tone: 'warning' },
  },
};

export function statusOf(kind: string, value: string): StatusInfo | null {
  return STATUS_REGISTRY[kind]?.[value] ?? null;
}
