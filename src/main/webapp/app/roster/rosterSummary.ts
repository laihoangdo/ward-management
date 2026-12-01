import type { StatTileItem } from '../shared/ui';

export type HouseholdSummary = {
  total: number;
  headConflict: number;
  unvisited: number;
  temporaryExpiring: number;
  warningDays: number;
  unvisitedDays: number;
};

export type ResidentSummary = {
  total: number;
  permanent: number;
  temporary: number;
  temporaryExpiring: number;
  warningDays: number;
};

/** Quick figures of the household list; the key of a filtering tile is the `due` value the list API takes. */
export const householdTiles = (s: HouseholdSummary | null): StatTileItem[] => [
  { key: 'total', label: 'Tổng hộ', value: s?.total ?? null },
  { key: 'HEAD_CONFLICT', label: 'Cần đối soát chủ hộ', value: s?.headConflict ?? null, tone: 'warning' },
  // A work queue, not an alert: visits are only logged since 11/2026, so it starts near the total.
  { key: 'UNVISITED', label: `Chưa thăm ${s?.unvisitedDays ?? 30} ngày`, value: s?.unvisited ?? null },
  { key: 'TEMPORARY_EXPIRING', label: 'Có tạm trú sắp hết hạn', value: s?.temporaryExpiring ?? null, tone: 'warning' },
];

export const residentTiles = (s: ResidentSummary | null): StatTileItem[] => [
  { key: 'total', label: 'Tổng nhân khẩu', value: s?.total ?? null },
  { key: 'PERMANENT', label: 'Thường trú', value: s?.permanent ?? null },
  { key: 'TEMPORARY', label: 'Tạm trú', value: s?.temporary ?? null },
  { key: 'EXPIRING', label: 'Tạm trú sắp hết hạn', value: s?.temporaryExpiring ?? null, tone: 'warning' },
];

/** List parameters of a resident tile: exactly the filters the server counted it with (see RosterService.residentSummary). */
export const residentTileParams = (key: string | null): Record<string, string> =>
  key === 'PERMANENT'
    ? { kind: 'PERMANENT', status: 'ACTIVE' }
    : key === 'TEMPORARY'
      ? { kind: 'TEMPORARY', status: 'ACTIVE' }
      : key === 'EXPIRING'
        ? { expiringDays: '30' }
        : {};
