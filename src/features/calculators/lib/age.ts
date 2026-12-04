/**
 * Calendar-date math on plain {year, month, day} values. Never touches the JS Date
 * timezone machinery, so results don't shift with the device's zone or DST.
 */

/** month is 1–12. */
export type CivilDate = { year: number; month: number; day: number };

export const MIN_YEAR = 1000;
export const MAX_YEAR = 9999;

export const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export type DateParse = { ok: true; date: CivilDate } | { ok: false; error: string | null };

/** Validates DD / MM / YYYY field text. `error: null` means still incomplete (show nothing). */
export function parseDateFields(dd: string, mm: string, yyyy: string): DateParse {
  if (dd === '' && mm === '' && yyyy === '') return { ok: false, error: null };
  if (![dd, mm, yyyy].every((s) => /^\d*$/.test(s))) return { ok: false, error: 'Digits only' };
  if (dd === '' || mm === '' || yyyy.length < 4) return { ok: false, error: null };
  const day = Number(dd);
  const month = Number(mm);
  const year = Number(yyyy);
  if (year < MIN_YEAR || year > MAX_YEAR) return { ok: false, error: 'Enter a 4-digit year' };
  if (month < 1 || month > 12) return { ok: false, error: 'Month must be 1–12' };
  const max = daysInMonth(year, month);
  if (day < 1 || day > max) {
    return { ok: false, error: `Day must be 1–${max} for that month` };
  }
  return { ok: true, date: { year, month, day } };
}

/** Days since 1970-01-01 (proleptic Gregorian). Howard Hinnant's days_from_civil. */
export function toDayNumber({ year, month, day }: CivilDate): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function compareDates(a: CivilDate, b: CivilDate): number {
  return toDayNumber(a) - toDayNumber(b);
}

/** 0 = Sunday. 1970-01-01 was a Thursday. */
export function weekday(date: CivilDate): number {
  return (((toDayNumber(date) + 4) % 7) + 7) % 7;
}

/**
 * Adds whole months to `date`, clamping the day to the target month's length
 * (Jan 31 + 1 month = Feb 28/29).
 */
export function addMonths(date: CivilDate, months: number): CivilDate {
  const index = date.year * 12 + (date.month - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return { year, month, day: Math.min(date.day, daysInMonth(year, month)) };
}

export type AgeResult = {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  /** Days until the next birthday; 0 when `asOf` is the birthday. */
  daysToNextBirthday: number;
  nextBirthday: CivilDate;
  /** Age turned on the next birthday. */
  nextAge: number;
  bornWeekday: (typeof WEEKDAYS)[number];
};

/**
 * Age from `dob` to `asOf`. Months are counted by anniversary with month-end clamping,
 * so a Feb 29 birthday is observed on Feb 28 in common years. `null` when dob > asOf.
 */
export function calculateAge(dob: CivilDate, asOf: CivilDate): AgeResult | null {
  if (compareDates(dob, asOf) > 0) return null;

  let totalMonths = (asOf.year - dob.year) * 12 + (asOf.month - dob.month);
  if (compareDates(addMonths(dob, totalMonths), asOf) > 0) totalMonths--;
  const anchor = addMonths(dob, totalMonths);

  // At least 1: being born today isn't a birthday.
  let nextAge = Math.max(1, asOf.year - dob.year);
  let nextBirthday = addMonths(dob, nextAge * 12);
  if (compareDates(nextBirthday, asOf) < 0) {
    nextAge++;
    nextBirthday = addMonths(dob, nextAge * 12);
  }

  return {
    years: Math.floor(totalMonths / 12),
    months: totalMonths % 12,
    days: compareDates(asOf, anchor),
    totalDays: compareDates(asOf, dob),
    daysToNextBirthday: compareDates(nextBirthday, asOf),
    nextBirthday,
    nextAge,
    bornWeekday: WEEKDAYS[weekday(dob)],
  };
}

export function formatDate({ year, month, day }: CivilDate): string {
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}
