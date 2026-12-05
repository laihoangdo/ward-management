import axios from 'axios';
import { errorText } from '../shared/util/apiError';
import { facilityTypes, licenseTypes } from './householdForm';

/** Shared model of the roster screens (Danh sách hộ dân, Quản lý nhân khẩu): field definitions, labels and helpers. */

export type Row = Record<string, any>;
export type Field = {
  key: string;
  label: string;
  type?: string;
  options?: string[][];
  required?: boolean;
  /** Shown (and validated) only while this returns true for the current form values. */
  showWhen?: (data: Row) => boolean;
};
export const text = (v: unknown): string =>
  v == null ? '' : typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? `${v}` : JSON.stringify(v);
export const kinds = [
  ['PERMANENT', 'Thường trú'],
  ['TEMPORARY', 'Tạm trú'],
  ['NOHT', 'Khai báo nơi ở hiện tại'],
  ['ARTICLE19', 'Nguồn Đ19'],
];
export const campaigns = [
  ['MILITARY', 'Nghĩa vụ quân sự (nam 18–27, thường trú)'],
  ['ID_UNDER_6', 'Căn cước: dưới 6 tuổi'],
  ['ID_6_TO_14', 'Căn cước: từ 6 đến dưới 14 tuổi'],
  ['ID_AGE_14', 'Căn cước: đủ 14 tuổi trong năm'],
  ['ID_AGE_25', 'Căn cước: đủ 25 tuổi trong năm'],
  ['ID_AGE_40', 'Căn cước: đủ 40 tuổi trong năm'],
  ['ID_AGE_60', 'Căn cước: đủ 60 tuổi trong năm'],
  ['ELDERLY_80', 'Người cao tuổi từ 80 tuổi'],
  ['TEMP_EXPIRING', 'Tạm trú hết hạn trong 15 ngày'],
];
export const personFields: Field[] = [
  { key: 'fullName', label: 'Họ và tên', required: true },
  {
    key: 'birthPrecision',
    label: 'Thông tin ngày sinh',
    options: [
      ['UNKNOWN', 'Chưa rõ'],
      ['YEAR', 'Chỉ biết năm'],
      ['DAY', 'Đủ ngày tháng năm'],
    ],
  },
  { key: 'birthDate', label: 'Ngày sinh (khi biết đầy đủ)', type: 'date' },
  { key: 'birthYear', label: 'Năm sinh (khi chỉ biết năm)', type: 'number' },
  {
    key: 'gender',
    label: 'Giới tính',
    options: [
      ['', 'Chưa rõ'],
      ['MALE', 'Nam'],
      ['FEMALE', 'Nữ'],
      ['OTHER', 'Khác'],
    ],
  },
  { key: 'fatherName', label: 'Họ tên cha' },
  { key: 'motherName', label: 'Họ tên mẹ' },
  { key: 'occupation', label: 'Nghề nghiệp / việc làm' },
  { key: 'workplace', label: 'Nơi làm việc' },
  { key: 'notes', label: 'Lưu ý khác', type: 'textarea' },
];
export const facilityLabel = (code: unknown) => facilityTypes.find(([value]) => value === code)?.[1] ?? 'Hộ gia đình';
export const licenseLabel = (code: unknown) => licenseTypes.find(([value]) => value === code)?.[1] ?? text(code);
export const recordFields: Field[] = [
  { key: 'kind', label: 'Loại hồ sơ', options: [['', 'Chọn loại hồ sơ'], ...kinds], required: true },
  { key: 'registrationDate', label: 'Ngày đăng ký', type: 'date' },
  { key: 'validFrom', label: 'Ngày bắt đầu hiệu lực (nếu biết)', type: 'date' },
  { key: 'validTo', label: 'Ngày kết thúc / hết hạn', type: 'date' },
  { key: 'permanentAddress', label: 'Nơi thường trú' },
  { key: 'temporaryAddress', label: 'Nơi tạm trú' },
  { key: 'currentAddress', label: 'Nơi ở hiện tại' },
  {
    key: 'presence',
    label: 'Thực tế cư trú',
    options: [
      ['UNKNOWN', 'Chưa xác minh'],
      ['PRESENT', 'Đang cư trú'],
      ['ABSENT', 'Không cư trú'],
    ],
  },
];
export const labels: Record<string, string> = {
  READY: 'Sẵn sàng',
  REVIEW: 'Chờ đối soát',
  APPLIED: 'Đã áp dụng',
  EXCLUDED: 'Không nhập nghiệp vụ',
  STAGED: 'Đã lưu nguồn',
  INSERT: 'Tạo mới',
  UPDATE: 'Cập nhật',
  DELETE: 'Gỡ liên kết / kết thúc',
  BASELINE_IMPORT: 'Nhập dữ liệu nguồn',
  CORRECTION: 'Sửa / bổ sung dữ liệu',
  HOUSEHOLD_CREATED: 'Tạo hộ',
  MEMBER_ADDED: 'Thêm thành viên',
  MEMBERSHIP_CHANGE: 'Đổi quan hệ hộ',
  RENEWAL: 'Gia hạn',
  RESIDENCE_ENDED: 'Kết thúc hồ sơ cư trú',
  RESIDENCE_ADDED: 'Thêm hồ sơ cư trú',
  RESIDENT_CREATED: 'Thêm nhân khẩu',
  MEMBER_TRANSFER: 'Chuyển hộ',
  IDENTITY_UPDATE: 'Bổ sung / đối soát giấy tờ',
  VERIFICATION: 'Xác minh thực tế',
  household: 'Hộ',
  resident: 'Cá nhân',
  residence_record: 'Hồ sơ cư trú',
  household_membership: 'Thành viên hộ',
  resident_identity: 'Giấy tờ',
  residence_verification: 'Xác minh',
  residence_record_address: 'Địa chỉ hồ sơ',
};

/** Plain wording for where a household sits on the map (tc2_roster.household.coordinate_method). */
export const coordinateLabel = (method: unknown) =>
  method === 'RANDOM_WITHIN_TC2'
    ? 'tạm đặt trong địa bàn Trung Chánh 2, chưa xác minh tại thực địa'
    : method === 'VERIFIED'
      ? 'đã xác minh'
      : 'chưa có vị trí';
export const caseSuffix = (caseNumber?: string | null) => (caseNumber ? ` · HSCT ${caseNumber}` : '');
/** Officers recognise a household by its address; the code is the fallback. */
export const householdTitle = (h: Row) => (h.raw_address as string) || (h.code as string);

/** Server reason (never a translation key such as "error.http.409"), else the roster's own fallbacks. */
export function errorMessage(e: unknown) {
  return axios.isAxiosError(e) ? errorText(e, 'Không thể lưu. Kiểm tra quyền, kết nối và dữ liệu.') : 'Không thể hoàn tất thao tác.';
}
