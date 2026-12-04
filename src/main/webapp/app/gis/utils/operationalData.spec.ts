import { describe, it, expect, vi } from 'vitest';
import { collectRefreshFailures, loadOperationalData, OPERATIONAL_DATA_LABELS } from './operationalData';
import {
  fetchCompleteHouseholdsFromBackend,
  fetchAllDocumentRecords,
  fetchPatrolLogsFromBackend,
  fetchSecurityAlertsFromBackend,
} from '../services/householdApiService';

vi.mock('../services/householdApiService', () => ({
  fetchCompleteHouseholdsFromBackend: vi.fn(),
  fetchAllDocumentRecords: vi.fn(),
  fetchPatrolLogsFromBackend: vi.fn(),
  fetchSecurityAlertsFromBackend: vi.fn(),
}));

describe('Operational data loading', () => {
  it('retains independent successes and identifies a failed dataset', async () => {
    vi.mocked(fetchCompleteHouseholdsFromBackend).mockResolvedValue([]);
    vi.mocked(fetchAllDocumentRecords).mockRejectedValue(new Error('Unavailable'));
    vi.mocked(fetchPatrolLogsFromBackend).mockResolvedValue([]);
    vi.mocked(fetchSecurityAlertsFromBackend).mockResolvedValue([]);
    const results = await loadOperationalData();
    expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'fulfilled']);
    expect(results[0]).toEqual({ status: 'fulfilled', value: [] });
  });

  it('skips fetching security alerts when includeSecurityAlerts is false', async () => {
    vi.clearAllMocks();
    vi.mocked(fetchCompleteHouseholdsFromBackend).mockResolvedValue([]);
    vi.mocked(fetchAllDocumentRecords).mockResolvedValue([]);
    vi.mocked(fetchPatrolLogsFromBackend).mockResolvedValue([]);
    vi.mocked(fetchSecurityAlertsFromBackend).mockResolvedValue([]);
    const results = await loadOperationalData({ includeSecurityAlerts: false });
    expect(fetchSecurityAlertsFromBackend).not.toHaveBeenCalled();
    expect(results[3]).toEqual({ status: 'fulfilled', value: [] });
  });

  it('skips fetching documents when includeDocuments is false', async () => {
    vi.clearAllMocks();
    vi.mocked(fetchCompleteHouseholdsFromBackend).mockResolvedValue([]);
    vi.mocked(fetchAllDocumentRecords).mockResolvedValue([]);
    vi.mocked(fetchPatrolLogsFromBackend).mockResolvedValue([]);
    vi.mocked(fetchSecurityAlertsFromBackend).mockResolvedValue([]);
    const results = await loadOperationalData({ includeDocuments: false });
    expect(fetchAllDocumentRecords).not.toHaveBeenCalled();
    expect(results[1]).toEqual({ status: 'fulfilled', value: null });
  });

  it('reports Giấy tờ & ANTT in refresh failures when cached document refresh fails without duplicating dataset errors', () => {
    const allOk = [
      { status: 'fulfilled', value: [] },
      { status: 'fulfilled', value: null },
      { status: 'fulfilled', value: [] },
      { status: 'fulfilled', value: [] },
    ] as Awaited<ReturnType<typeof loadOperationalData>>;
    expect(collectRefreshFailures(allOk, false)).toEqual([]);
    expect(collectRefreshFailures(allOk, true)).toEqual(['Giấy tờ & ANTT']);

    const docsRejected = [
      { status: 'fulfilled', value: [] },
      { status: 'rejected', reason: new Error('fail') },
      { status: 'fulfilled', value: [] },
      { status: 'fulfilled', value: [] },
    ] as Awaited<ReturnType<typeof loadOperationalData>>;
    expect(collectRefreshFailures(docsRejected, true)).toEqual([OPERATIONAL_DATA_LABELS[1]]);
  });
});
