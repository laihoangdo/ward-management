import axios from 'axios';

/**
 * The server's own Vietnamese reason from an error body. JHipster problem responses carry it in `detail`; `message` is then a
 * translation key such as "error.http.409", which must never reach the officer.
 */
export function problemText(data: unknown): string {
  const body = (data ?? {}) as Record<string, unknown>;
  const useful = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '' && !/^error\.[\w.]+$/.test(value);
  const text = [body.detail, body.message, body.title].find(useful) ?? '';
  // A ResponseStatusException reads `409 CONFLICT "reason"`: keep only the reason.
  return /^\d{3} [A-Z_]+ "([\s\S]*)"$/.exec(text)?.[1] ?? text;
}

/** Officer-facing text for a failed request: the server's reason, else a hint for 403/409, else `fallback`. */
export function errorText(e: unknown, fallback = 'Không thể hoàn tất thao tác. Kiểm tra quyền và kết nối.') {
  if (axios.isAxiosError(e)) {
    const message = problemText(e.response?.data);
    if (message) return message;
    if (e.response?.status === 403) return 'Chưa được cấp quyền cho thao tác này.';
    if (e.response?.status === 409) return 'Dữ liệu đã có hoặc đã được người khác sửa; tải lại rồi thử lại.';
  }
  return fallback;
}

/** Same as {@link problemText} for a response read as a Blob (file downloads): the JSON body is parsed first. */
export async function blobProblemText(data: unknown): Promise<string> {
  if (data instanceof Blob) {
    try {
      return problemText(JSON.parse(await data.text()));
    } catch {
      return '';
    }
  }
  return problemText(data);
}
