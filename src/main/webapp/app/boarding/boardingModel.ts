import axios from 'axios';
// Adds the selected hamlet to every /api/boarding-houses request.
import '../shared/hamlet/hamletScope';

export const BOARDING_API = '/api/boarding-houses';
export type Row = Record<string, any>;

export type DueFilter = '' | 'UNDECLARED' | 'EXPIRING' | 'OVER_CAPACITY' | 'NO_ROOMS' | 'LICENSE';

/** Warning filters of the list, with the summary count that feeds each chip. */
export const DUE_FILTERS: { code: Exclude<DueFilter, ''>; label: string; count: keyof BoardingSummary }[] = [
  { code: 'UNDECLARED', label: 'Có người chưa khai báo', count: 'undeclared' },
  { code: 'EXPIRING', label: 'Có người sắp / đã hết hạn ở', count: 'expiring' },
  { code: 'OVER_CAPACITY', label: 'Phòng vượt số người tối đa', count: 'over_capacity' },
  { code: 'NO_ROOMS', label: 'Chưa khai phòng', count: 'no_rooms' },
  { code: 'LICENSE', label: 'Giấy phép hết / sắp hết hạn', count: 'license_due' },
];

export type BoardingSummary = {
  total: number;
  tenants: number;
  undeclared: number;
  expiring: number;
  over_capacity: number;
  no_rooms: number;
  license_due: number;
  warningDays: number;
  canManage: boolean;
};

export const fetchBoardingSummary = async () => (await axios.get<BoardingSummary>(`${BOARDING_API}/summary`)).data;
export const fetchBoardingHouses = async (params: Record<string, string | number>) =>
  (await axios.get<{ items: Row[]; total: number; page: number; pageSize: number }>(BOARDING_API, { params })).data;
export const fetchBoardingHouse = async (id: string) => (await axios.get<Row>(`${BOARDING_API}/${id}`)).data;

/** "2/3 người": current tenants over the room's capacity. */
export const occupancyText = (occupied: number, capacity: number) => `${occupied}/${capacity} người`;
