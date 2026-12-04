import type { AuditActionType, AuditLogEntry } from '../types';

const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)?$/;
const RAW_UUID_RE = /^(?:custom-)?([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMBEDDED_UUID_RE = /\b(?:custom-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const TECHNICAL_KEY_RE = /^[a-z0-9]+(?:[_-][a-z0-9]+)+$/i;

const VN_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const ACTION_LABELS: Record<AuditActionType, string> = {
  map_3d: 'Thao tác bản đồ 3D',
  coordinate_update: 'Cập nhật tọa độ thực địa',
  profile_update: 'Cập nhật dữ liệu hộ dân',
  reminder_sent: 'Nhắc nhở & đôn đốc',
  household_add: 'Đăng ký hộ dân mới',
  document_renew: 'Gia hạn giấy tờ & ANTT',
  ocr_scan: 'Trích xuất OCR CCCD',
  officer_update: 'Cập nhật tài khoản CSKV',
  system: 'Ghi nhận kiểm tra thực địa',
};

function normalizeIsoString(raw: string): string {
  let normalized = raw.replace(' ', 'T');
  if (/[+-]\d{2}$/.test(normalized)) {
    normalized = `${normalized}:00`;
  }
  return normalized;
}

/**
 * Formats ISO UTC/offset datetime strings to `DD/MM/YYYY HH:mm` in `Asia/Ho_Chi_Minh`.
 * Preserves already formatted human text and falls back to `Chưa ghi nhận` when empty.
 */
export function formatVnDateTime(value?: string | null): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return 'Chưa ghi nhận';
  if (!ISO_DATETIME_RE.test(trimmed)) return trimmed;

  const date = new Date(normalizeIsoString(trimmed));
  if (Number.isNaN(date.getTime())) return trimmed;

  const parts = VN_DATE_TIME_FORMATTER.formatToParts(date);
  const map = Object.fromEntries(parts.map(part => [part.type, part.value]));
  if (!map.day || !map.month || !map.year || !map.hour || !map.minute) return trimmed;
  return `${map.day}/${map.month}/${map.year} ${map.hour}:${map.minute}`;
}

/**
 * Replaces raw RFC 4122 UUID / `custom-<uuid>` actor identifiers with a concise Vietnamese officer label.
 */
export function formatActorLabel(actor?: string | null): string {
  const trimmed = typeof actor === 'string' ? actor.trim() : '';
  if (!trimmed) return 'Hệ thống';
  const match = RAW_UUID_RE.exec(trimmed);
  if (match) return `Cán bộ (mã ${match[1].toLowerCase()})`;
  return trimmed;
}

function isUuidLike(value: string): boolean {
  if (RAW_UUID_RE.test(value)) return true;
  EMBEDDED_UUID_RE.lastIndex = 0;
  return EMBEDDED_UUID_RE.test(value);
}

/**
 * Strips raw RFC 4122 UUIDs and `custom-<uuid>` tokens from human-facing log text.
 */
export function stripEmbeddedUuids(value?: string | null): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || RAW_UUID_RE.test(trimmed)) return '';
  EMBEDDED_UUID_RE.lastIndex = 0;
  return trimmed
    .replace(EMBEDDED_UUID_RE, '')
    .replace(/\[\s*\]/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/^[\s·\-:]+|[\s·\-:]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function cleanHumanTargetTitle(value: string): string {
  const cleaned = stripEmbeddedUuids(value);
  return cleaned.length >= 2 ? cleaned : '';
}

/**
 * Resolves a human-readable Vietnamese action label when raw technical keys or empty labels appear.
 */
export function formatLogActionLabel(actionType: AuditActionType | (string & {}), actionLabel?: string | null): string {
  const rawLabel = typeof actionLabel === 'string' ? actionLabel.trim() : '';
  if (rawLabel && !isUuidLike(rawLabel) && !TECHNICAL_KEY_RE.test(rawLabel)) {
    return rawLabel;
  }
  return ACTION_LABELS[actionType as AuditActionType] ?? 'Ghi nhận kiểm tra thực địa';
}

/**
 * Builds a clean Vietnamese audit-log headline and optional business-code pill, omitting raw UUIDs.
 */
export function formatLogHeading(log: Pick<AuditLogEntry, 'actionLabel' | 'actionType' | 'targetTitle' | 'targetCode' | 'details'>): {
  title: string;
  badge?: string;
} {
  const rawTitle = typeof log.targetTitle === 'string' ? log.targetTitle.trim() : '';
  const cleanedTitle = rawTitle ? cleanHumanTargetTitle(rawTitle) : '';
  const title = cleanedTitle || formatLogActionLabel(log.actionType, log.actionLabel);

  const rawCode = typeof log.targetCode === 'string' ? log.targetCode.trim() : '';
  const badge = rawCode && !isUuidLike(rawCode) ? rawCode : undefined;

  return { title, badge };
}
