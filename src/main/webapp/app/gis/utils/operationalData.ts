import type { SecurityAlert } from '../types';
import {
  fetchCompleteHouseholdsFromBackend,
  fetchAllDocumentRecords,
  fetchPatrolLogsFromBackend,
  fetchSecurityAlertsFromBackend,
} from '../services/householdApiService';

export interface LoadOperationalDataOptions {
  includeSecurityAlerts?: boolean;
}

/** Each dataset succeeds or fails independently; an empty successful response is valid. */
export function loadOperationalData(options: LoadOperationalDataOptions = {}) {
  const { includeSecurityAlerts = true } = options;
  return Promise.allSettled([
    fetchCompleteHouseholdsFromBackend(),
    fetchAllDocumentRecords(1000),
    fetchPatrolLogsFromBackend(200),
    includeSecurityAlerts ? fetchSecurityAlertsFromBackend(100) : Promise.resolve<SecurityAlert[]>([]),
  ] as const);
}

export const OPERATIONAL_DATA_LABELS = ['Hộ dân và nhân khẩu', 'Hồ sơ giấy tờ', 'Nhật ký tuần tra', 'Cảnh báo an ninh'];
