import type { DocumentRecord, SecurityAlert } from '../types';
import {
  fetchCompleteHouseholdsFromBackend,
  fetchAllDocumentRecords,
  fetchPatrolLogsFromBackend,
  fetchSecurityAlertsFromBackend,
} from '../services/householdApiService';

export interface LoadOperationalDataOptions {
  includeSecurityAlerts?: boolean;
  includeDocuments?: boolean;
}

/** Each dataset succeeds or fails independently; an empty successful response is valid. */
export function loadOperationalData(options: LoadOperationalDataOptions = {}) {
  const { includeSecurityAlerts = true, includeDocuments = true } = options;
  return Promise.allSettled([
    fetchCompleteHouseholdsFromBackend(),
    includeDocuments ? fetchAllDocumentRecords(1000) : Promise.resolve<DocumentRecord[] | null>(null),
    fetchPatrolLogsFromBackend(200),
    includeSecurityAlerts ? fetchSecurityAlertsFromBackend(100) : Promise.resolve<SecurityAlert[]>([]),
  ] as const);
}

export const OPERATIONAL_DATA_LABELS = ['Hộ dân và nhân khẩu', 'Hồ sơ giấy tờ', 'Nhật ký tuần tra', 'Cảnh báo an ninh'];

export function collectRefreshFailures(results: Awaited<ReturnType<typeof loadOperationalData>>, docsRefreshFailed: boolean): string[] {
  const failed = results.flatMap((result, index) => (result.status === 'rejected' ? [OPERATIONAL_DATA_LABELS[index]] : []));
  if (docsRefreshFailed && !failed.includes(OPERATIONAL_DATA_LABELS[1]) && !failed.includes('Giấy tờ & ANTT')) {
    failed.push('Giấy tờ & ANTT');
  }
  return failed;
}
