/**
 * System-wide Validation & Normalization Utility Module (Backend)
 */

/**
 * Normalizes Persian/Arabic digits to English digits (0-9)
 */
export function normalizeDigits(str: string | number | null | undefined): string {
  if (str === null || str === undefined) return '';
  return str
    .toString()
    .replace(/[۰-۹]/g, (w) => (w.charCodeAt(0) - 1776).toString())
    .replace(/[٠-٩]/g, (w) => (w.charCodeAt(0) - 1632).toString());
}

/**
 * Normalizes Arabic characters (ي/ك) to standard Persian characters (ی/ک)
 */
export function normalizePersianChars(str: string | null | undefined): string {
  if (!str) return '';
  return str
    .toString()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک');
}

/**
 * Validates Persian Name / Full Name
 */
export function validatePersianName(name: string | null | undefined, fieldLabel: string = 'نام'): { isValid: boolean; normalized: string; error?: string } {
  if (!name || !name.trim()) {
    return { isValid: false, normalized: '', error: `${fieldLabel} الزامی است` };
  }

  const normalized = normalizePersianChars(normalizeDigits(name.trim()));

  if (normalized.length < 2) {
    return { isValid: false, normalized, error: `${fieldLabel} باید حداقل ۲ کاراکتر باشد` };
  }

  if (normalized.length > 100) {
    return { isValid: false, normalized, error: `${fieldLabel} نمی‌تواند بیش از ۱۰۰ کاراکتر باشد` };
  }

  const parts = normalized.split(/\s+/);
  for (const part of parts) {
    if (part.length > 50) {
      return { isValid: false, normalized, error: `هر بخش از ${fieldLabel} نمی‌تواند بیش از ۵۰ کاراکتر باشد` };
    }
  }

  const persianNameRegex = /^[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u200c\s0-9]+$/;
  if (!persianNameRegex.test(normalized)) {
    return { isValid: false, normalized, error: `${fieldLabel} فقط باید شامل حروف فارسی و اعداد باشد` };
  }

  if (/(.)\1{4,}/u.test(normalized) || /(.{1,5})\1{4,}/u.test(normalized)) {
    return { isValid: false, normalized, error: `${fieldLabel} وارد شده دارای الگوی تکراری غیرعادی است` };
  }

  return { isValid: true, normalized };
}

/**
 * Normalizes Iranian Mobile Number
 * - Fixes 10-digit numbers starting with 9 by prepending 0 (e.g. 9151234567 -> 09151234567)
 * - Converts 989... (12 digits) to 09...
 * - Handles numeric inputs from Excel (removing decimals like .0)
 * - Normalizes Persian/Arabic digits to English digits
 */
export function normalizeIranianMobile(mobile: string | number | null | undefined): string {
  if (mobile === null || mobile === undefined) return '';

  let str = mobile.toString().trim();
  str = str.replace(/\.0+$/, '');
  str = normalizeDigits(str);

  const digitsOnly = str.replace(/\D/g, '');

  if (digitsOnly.length === 10 && digitsOnly.startsWith('9')) {
    return '0' + digitsOnly;
  }

  if (digitsOnly.length === 12 && digitsOnly.startsWith('989')) {
    return '0' + digitsOnly.slice(2);
  }

  if (digitsOnly.length === 11 && digitsOnly.startsWith('09')) {
    return digitsOnly;
  }

  return digitsOnly;
}

/**
 * Validates Iranian Mobile Number
 */
export function validateIranianMobile(mobile: string | number | null | undefined): { isValid: boolean; normalized: string; error?: string } {
  if (mobile === null || mobile === undefined || mobile === '') {
    return { isValid: false, normalized: '', error: 'شماره موبایل الزامی است' };
  }

  const normalized = normalizeIranianMobile(mobile);

  const mobileRegex = /^09\d{9}$/;
  if (!mobileRegex.test(normalized)) {
    return {
      isValid: false,
      normalized,
      error: 'شماره موبایل باید ۱۱ رقم و با 09 شروع شود (مثال: 09123456789)'
    };
  }

  return { isValid: true, normalized };
}

/**
 * Validates Iranian National ID (کد ملی) and Foreign Resident ID (کد فراگیر اتباع)
 * - Optional if isOptional = true and input is empty
 * - Normalizes Persian/Arabic digits and strips separators (hyphens, spaces)
 * - Auto-pads 8-9 digit entries with leading zeros to 10 digits
 * - Rejects all-same patterns (e.g., 0000000000)
 * - Accepts standard 10-digit Iranian National ID and 10-12 digit Universal ID
 */
export function validateIranianNationalId(
  nationalId: string | null | undefined,
  isOptional: boolean = true
): { isValid: boolean; normalized: string; error?: string } {
  if (!nationalId || !nationalId.toString().trim()) {
    if (isOptional) return { isValid: true, normalized: '' };
    return { isValid: false, normalized: '', error: 'کد ملی الزامی است' };
  }

  // Normalize Persian/Arabic digits and strip non-digit characters (hyphens, spaces, slashes)
  let clean = normalizeDigits(nationalId.toString().trim()).replace(/\D/g, '');

  if (!clean) {
    if (isOptional) return { isValid: true, normalized: '' };
    return { isValid: false, normalized: '', error: 'کد ملی الزامی است' };
  }

  // Auto-pad 8 or 9 digits with leading zeros (common in birth certificate formats)
  if (clean.length >= 8 && clean.length < 10) {
    clean = clean.padStart(10, '0');
  }

  // Standard length: 10 digits for Iranian national ID, or 10-12 digits for foreign resident / universal codes
  if (clean.length < 10 || clean.length > 12) {
    return { isValid: false, normalized: clean, error: 'کد ملی باید ۱۰ رقم (یا ۱۰ الی ۱۲ رقم برای اتباع) باشد' };
  }

  // Reject all-same digits (0000000000, 1111111111, ..., 9999999999)
  if (/^(\d)\1+$/.test(clean)) {
    return { isValid: false, normalized: clean, error: 'کد ملی وارد شده معتبر نیست (تمام ارقام یکسان است)' };
  }

  return { isValid: true, normalized: clean };
}

/**
 * Sanitizes Free Text Fields
 */
export function sanitizeFreeText(text: string | null | undefined, maxLength: number = 1000): string | null | undefined {
  if (text === null || text === undefined) return text;
  const sanitized = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  return sanitized.slice(0, maxLength);
}
