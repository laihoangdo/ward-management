import axios from 'axios';

export type MovementPeriod = 'DAY' | 'WEEK' | 'MONTH';
export type MovementMetricKey = 'MOVED_IN' | 'MOVED_OUT' | 'TEMPORARY_NEW' | 'TENANT_IN' | 'TENANT_OUT';

export type MovementMetric = {
  key: MovementMetricKey;
  label: string;
  /** RECORDED: the day an officer recorded it; DOCUMENT: the date on the record (registration, move-in/out). */
  basis: 'RECORDED' | 'DOCUMENT';
  /** Eight periods, oldest first; the last is the current period. */
  series: number[];
};

export type Movement = {
  period: MovementPeriod;
  timezone: string;
  buckets: { from: string; to: string }[];
  metrics: MovementMetric[];
  unvisited: number;
  unvisitedDays: number;
};

export type MovementItem = {
  residentId?: string;
  tenancyId?: string;
  fullName?: string;
  householdId?: string;
  householdCode?: string;
  address?: string;
  date: string;
  detail?: string;
};

export const fetchMovement = async (period: MovementPeriod, signal?: AbortSignal) =>
  (await axios.get<Movement>('/api/roster/movement', { params: { period }, signal })).data;

export const fetchMovementItems = async (metric: MovementMetricKey, from: string, to: string, page: number, signal?: AbortSignal) =>
  (
    await axios.get<{ items: MovementItem[]; total: number; page: number }>('/api/roster/movement/items', {
      params: { metric, from, to, page },
      signal,
    })
  ).data;
