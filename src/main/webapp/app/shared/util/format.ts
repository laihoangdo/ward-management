/** Display helpers shared by the roster, subject, facility, boarding-house and guidance screens. */

type Row = Record<string, any>;

/** Text of a primitive API value; objects are never shown. */
const str = (value: unknown) => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');

/** `yyyy-mm-dd…` → `dd/mm/yyyy`; other values are shown as they are, empty values as ''. */
export const displayDay = (value: unknown) => {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(value));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : str(value);
};

/** Birth date when the day is known, otherwise the birth year, otherwise "Chưa rõ". */
export const birthText = (row: Row) =>
  row.birth_date_precision === 'DAY' && row.birth_date ? displayDay(row.birth_date) : row.birth_year ? String(row.birth_year) : 'Chưa rõ';

/** Today in the officer's local time as `yyyy-mm-dd` (value of a date input). */
export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const genderLabel = (code: unknown) => (code === 'MALE' ? 'Nam' : code === 'FEMALE' ? 'Nữ' : code === 'OTHER' ? 'Khác' : 'Chưa rõ');

/** Strict calendar date `yyyy-mm-dd[T…]` → `dd/mm/yyyy` without turning a birth date into a timezone-dependent instant. */
export function displayDate(value: unknown): string {
  if (typeof value !== 'string') return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}
