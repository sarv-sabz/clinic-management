/**
 * Date Utility for Backend Database Standardization
 * Stores Jalali dates strictly as YYYY-MM-DD with English digits and hyphen separator.
 * Example: "1405-06-16" (NOT "۱۴۰۵/۰۶/۱۶" and NOT Gregorian "2026-09-07").
 */
import moment from 'jalali-moment';

export function toEnglishDigits(str: string | number | null | undefined): string {
  if (str === null || str === undefined) return '';
  return str.toString().replace(/[۰-۹]/g, (w) => (w.charCodeAt(0) - 1776).toString());
}

export function toStandardJalaliDbDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const clean = toEnglishDigits(dateStr).trim().replace(/\//g, '-');
  const parts = clean.split('-').map(p => p.trim());
  if (parts.length === 3) {
    let [year, month, day] = parts;
    if (year.length <= 2 && day.length === 4) {
      const temp = year;
      year = day;
      day = temp;
    }
    return `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  return clean;
}

/**
 * Standard 33-year arithmetic Jalali leap year check (Kazimierz M. Borkowski algorithm)
 */
export function isJalaliLeapYear(jy: number): boolean {
  if (isNaN(jy)) return false;
  const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  const bl = breaks.length;
  const jp = breaks[0];
  if (jy < jp || jy >= breaks[bl - 1]) return false;

  let jm: number;
  let jump = 0;
  let currentJp = jp;
  for (let i = 1; i < bl; i += 1) {
    jm = breaks[i];
    jump = jm - currentJp;
    if (jy < jm) break;
    currentJp = jm;
  }
  let n = jy - currentJp;
  if (jump - n < 6) {
    n = n - jump + Math.floor((jump + 4) / 33) * 33;
  }
  let leap = (((n + 1) % 33) - 1) % 4;
  if (leap === -1) {
    leap = 4;
  }
  return leap === 0;
}

/**
 * Full calendar validation for Solar (Jalali) dates.
 * Validates year, month, and exact days in month taking leap years into account.
 * Rejects 31 days in months 7-11, 30/31 days in month 12 in non-leap years.
 */
export function isValidJalaliDate(dateStr: string | null | undefined): boolean {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const clean = toEnglishDigits(dateStr).trim().replace(/\//g, '-');
  const parts = clean.split('-').map(p => p.trim());
  if (parts.length !== 3) return false;

  let [yearStr, monthStr, dayStr] = parts;
  if (yearStr.length <= 2 && dayStr.length === 4) {
    const temp = yearStr;
    yearStr = dayStr;
    dayStr = temp;
  }

  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const day = parseInt(dayStr, 10);

  if (isNaN(year) || isNaN(month) || isNaN(day)) return false;
  if (year < 1300 || year > 1500) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1) return false;

  if (month <= 6) {
    if (day > 31) return false;
  } else if (month <= 11) {
    if (day > 30) return false;
  } else {
    // Month 12 (Esfand)
    const maxDays = isJalaliLeapYear(year) ? 30 : 29;
    if (day > maxDays) return false;
  }

  return true;
}

/**
 * Adds (or subtracts) whole days to a Jalali DB date using real Jalali calendar arithmetic.
 * Input may contain Persian digits or unpadded parts; output is the standard DB format (YYYY-MM-DD, English digits).
 * Returns '' for invalid input (checked with isValidJalaliDate, because jalali-moment silently accepts e.g. 1404-12-30).
 * Never parse a Jalali string with a Gregorian format: moment('1403-06-31', 'YYYY-MM-DD') is 'Invalid date'.
 */
export function addDaysToJalaliDbDate(jalaliDate: string | null | undefined, days: number): string {
  const normalized = toStandardJalaliDbDate(jalaliDate);
  if (!isValidJalaliDate(normalized) || !Number.isFinite(days)) return '';
  const m = moment.from(normalized, 'fa', 'YYYY-MM-DD');
  if (!m.isValid()) return '';
  return m.add(Math.trunc(days), 'day').locale('fa').format('YYYY-MM-DD');
}
