import { describe, expect, it } from 'vitest';
import { formatActorLabel, formatLogHeading, formatVnDateTime, stripEmbeddedUuids } from './formatters';

describe('formatVnDateTime', () => {
  it('converts ISO UTC timestamp to DD/MM/YYYY HH:mm in Asia/Ho_Chi_Minh', () => {
    expect(formatVnDateTime('2026-11-08T13:42:22.830Z')).toBe('08/11/2026 20:42');
    expect(formatVnDateTime('2026-11-08T18:05:00Z')).toBe('09/11/2026 01:05');
  });

  it('converts ISO timestamp with explicit offset to Asia/Ho_Chi_Minh', () => {
    expect(formatVnDateTime('2026-11-08T13:42:00+07:00')).toBe('08/11/2026 13:42');
  });

  it('returns fallback for empty, null, or whitespace values', () => {
    expect(formatVnDateTime()).toBe('Chưa ghi nhận');
    expect(formatVnDateTime(null)).toBe('Chưa ghi nhận');
    expect(formatVnDateTime('   ')).toBe('Chưa ghi nhận');
  });

  it('preserves already formatted human text', () => {
    expect(formatVnDateTime(' 08/11/2026 09:15 ')).toBe('08/11/2026 09:15');
    expect(formatVnDateTime('18/10/2026 15:38:23')).toBe('18/10/2026 15:38:23');
  });
});

describe('formatActorLabel', () => {
  it('returns Hệ thống for empty, null, or whitespace actor', () => {
    expect(formatActorLabel()).toBe('Hệ thống');
    expect(formatActorLabel(null)).toBe('Hệ thống');
    expect(formatActorLabel('  ')).toBe('Hệ thống');
  });

  it('replaces raw UUID or custom-UUID with concise officer label', () => {
    const label = formatActorLabel('123e4567-e89b-12d3-a456-426614174000');
    expect(label).toBe('Cán bộ (mã 123e4567)');
    expect(label).not.toContain('426614174000');
    expect(formatActorLabel('custom-123e4567-e89b-12d3-a456-426614174000')).toBe('Cán bộ (mã 123e4567)');
  });

  it('preserves human officer names unchanged', () => {
    expect(formatActorLabel(' Trung tá Nguyễn Văn Thành ')).toBe('Trung tá Nguyễn Văn Thành');
  });
});

describe('formatLogHeading', () => {
  it('builds readable Vietnamese headline and omits raw custom-UUID from title and badge', () => {
    const result = formatLogHeading({
      actionType: 'profile_update',
      actionLabel: 'profile_update',
      targetTitle: 'custom-fd9b7519-1234-4abc-9def-0123456789ab',
      targetCode: 'custom-fd9b7519-1234-4abc-9def-0123456789ab',
      details: 'Cập nhật nhân khẩu hộ',
    });
    expect(result.title).toBe('Cập nhật dữ liệu hộ dân');
    expect(result.title).not.toContain('fd9b7519');
    expect(result.badge).toBeUndefined();
  });

  it('keeps human targetTitle and non-UUID business code badge while omitting raw UUID badge', () => {
    expect(
      formatLogHeading({
        actionType: 'coordinate_update',
        actionLabel: 'Sửa tọa độ',
        targetTitle: '1403 Phan Văn Hớn',
        targetCode: 'HK-001',
        details: '',
      }),
    ).toEqual({ title: '1403 Phan Văn Hớn', badge: 'HK-001' });

    expect(
      formatLogHeading({
        actionType: 'reminder_sent',
        actionLabel: 'Nhắc nhở & đôn đốc',
        targetTitle: 'Nhà trọ Bình An',
        targetCode: 'fd9b7519-1234-4abc-9def-0123456789ab',
        details: '',
      }),
    ).toEqual({ title: 'Nhà trọ Bình An', badge: undefined });
  });
});

describe('stripEmbeddedUuids', () => {
  it('removes raw UUID and custom-UUID tokens from summary text without leaving stray punctuation', () => {
    expect(stripEmbeddedUuids('Bản đồ 3D: Lưu công trình custom-fd9b7519-1234-4abc-9def-0123456789ab')).toBe('Bản đồ 3D: Lưu công trình');
    expect(stripEmbeddedUuids('custom-fd9b7519-1234-4abc-9def-0123456789ab')).toBe('');
    expect(stripEmbeddedUuids('Công trình [fd9b7519-1234-4abc-9def-0123456789ab] (2 tầng)')).toBe('Công trình (2 tầng)');
  });
});
