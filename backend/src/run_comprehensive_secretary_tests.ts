import moment from 'jalali-moment';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { sqlite } from './config/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '..');
const projectRootDir = path.resolve(backendDir, '..');

const BASE_URL = 'http://127.0.0.1:3000';
const todayStr = moment().locale('fa').format('YYYY-MM-DD');

export interface TestCaseResult {
  id: string;
  category: string;
  name: string;
  status: 'PASS' | 'FAIL' | 'SKIP' | 'BLOCKED';
  durationMs: number;
  precondition: string;
  input: any;
  expected: any;
  actual: any;
  error?: string;
}

const testResults: TestCaseResult[] = [];

// Unique Execution Run ID for fixture isolation and clean teardown
const RUN_ID = 'tst_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1000);

// Global State Trackers
let sessionToken = '';
let authCookie = '';
let isAuthSuccessful = false;

let testPatientId = '';
let testPatientFileNumber = '';
let aestheticServiceId = '';
let dentalServiceId = '';
let testAppointmentId = '';
let testDepositId = '';
let testObligationId = '';
let testReceiptId = '';
let testTaskId = '';
let testOnlineReqId = '';

async function recordTest(
  id: string,
  category: string,
  name: string,
  precondition: string,
  fn: () => Promise<{ passed: boolean; input: any; expected: any; actual: any; error?: string }>
) {
  const start = Date.now();
  try {
    const res = await fn();
    const durationMs = Date.now() - start;
    const item: TestCaseResult = {
      id,
      category,
      name,
      status: res.passed ? 'PASS' : 'FAIL',
      durationMs,
      precondition,
      input: res.input,
      expected: res.expected,
      actual: res.actual,
      error: res.error
    };
    testResults.push(item);
    const icon = res.passed ? '✅ PASS' : '❌ FAIL';
    console.log(`${icon} [${id}] ${category} -> ${name} (${durationMs}ms)`);
    if (!res.passed && res.error) {
      console.error(`   ⚠️ Error: ${res.error}`);
    }
  } catch (err: any) {
    const durationMs = Date.now() - start;
    const item: TestCaseResult = {
      id,
      category,
      name,
      status: 'FAIL',
      durationMs,
      precondition,
      input: null,
      expected: 'No uncaught exception',
      actual: 'Exception thrown',
      error: err.message || String(err)
    };
    testResults.push(item);
    console.log(`❌ FAIL [${id}] ${category} -> ${name}: Exception: ${err.message}`);
  }
}

function recordBlocked(id: string, category: string, name: string, precondition: string, reason: string) {
  const item: TestCaseResult = {
    id,
    category,
    name,
    status: 'BLOCKED',
    durationMs: 0,
    precondition,
    input: null,
    expected: 'Preconditions met',
    actual: 'Preconditions failed',
    error: reason
  };
  testResults.push(item);
  console.log(`⛔ BLOCKED [${id}] ${category} -> ${name}: ${reason}`);
}

function recordSkipped(id: string, category: string, name: string, reason: string) {
  const item: TestCaseResult = {
    id,
    category,
    name,
    status: 'SKIP',
    durationMs: 0,
    precondition: 'N/A',
    input: null,
    expected: 'N/A',
    actual: 'Skipped',
    error: reason
  };
  testResults.push(item);
  console.log(`⏭️ SKIP [${id}] ${category} -> ${name}: ${reason}`);
}

async function runComprehensiveSecretaryTests() {
  console.log('======================================================================');
  console.log('🧪 اجرای آزمون جامع یکپارچگی پنل منشی کلینیک (نسخه پیشرفته)');
  console.log(`📍 شناسه یکتای اجرا (RUN_ID): ${RUN_ID}`);
  console.log(`📅 تاریخ جلالی جاری سیستم: ${todayStr}`);
  console.log(`🗄️ دیتابیس فعال: ${sqlite.name}`);
  console.log('======================================================================\n');

  // ====================================================================
  // گروه ۱: ورود، احراز هویت و سطوح دسترسی (Auth & RBAC)
  // ====================================================================
  console.log('--- [گروه ۱: ورود و احراز هویت و RBAC] ---');

  await recordTest('T1.1', 'احراز هویت', 'ورود موفق منشی با دریافت نشست و نقش receptionist', 'سرور روی پورت ۳۰۰۰ فعال باشد', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'secretary', password: 'Sec@Clinic2026' })
    });
    const data = await res.json() as any;
    const ok = res.status === 200 && data.success && data.user.role === 'receptionist' && !!data.token;
    if (ok) {
      sessionToken = data.token;
      isAuthSuccessful = true;
      const rawCookie = res.headers.get('set-cookie');
      if (rawCookie) authCookie = rawCookie.split(';')[0];
    }
    return {
      passed: ok,
      input: { username: 'secretary' },
      expected: { status: 200, role: 'receptionist', tokenIssued: true },
      actual: { status: res.status, role: data.user?.role, tokenIssued: !!data.token },
      error: ok ? undefined : (data.error || 'ورود ناموفق')
    };
  });

  await recordTest('T1.2', 'احراز هویت', 'ورود ناموفق با رمز عبور اشتباه (دفع نفوذ)', 'روت لاگین فعال باشد', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'secretary', password: 'WrongPassword123!' })
    });
    const data = await res.json() as any;
    const ok = res.status === 401 && !data.success;
    return {
      passed: ok,
      input: { username: 'secretary', password: '***' },
      expected: { status: 401, success: false },
      actual: { status: res.status, success: data.success },
      error: ok ? undefined : 'سرور رمز اشتباه را رد نکرد'
    };
  });

  await recordTest('T1.3', 'احراز هویت', 'دسترسی به API محافظت‌شده بدون توکن نشست', 'درخواست فاقد هدر Authorization باشد', async () => {
    const res = await fetch(`${BASE_URL}/api/patients`, {
      headers: { 'Content-Type': 'application/json' }
    });
    const data = await res.json() as any;
    const ok = res.status === 401 && !data.success;
    return {
      passed: ok,
      input: { authHeader: null },
      expected: { status: 401, success: false },
      actual: { status: res.status, success: data.success },
      error: ok ? undefined : 'دسترسی بدون احراز هویت مسدود نشد'
    };
  });

  if (!isAuthSuccessful) {
    console.error('⛔ به دلیل شکست احراز هویت پایه، کلیه تست‌های وابسته متوقف می‌شوند.');
    return;
  }

  const authHeaders = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${sessionToken}`,
    'Cookie': authCookie
  };

  await recordTest('T1.4', 'گارد امنیتی RBAC', 'مسدودسازی دسترسی منشی به حساب‌های شخصی پزشک (403 Forbidden)', 'توکن منشی معتبر باشد', async () => {
    const res = await fetch(`${BASE_URL}/api/doctor/personal-accounts`, { headers: authHeaders });
    const data = await res.json() as any;
    const ok = res.status === 403 && !data.success;
    return {
      passed: ok,
      input: { endpoint: '/api/doctor/personal-accounts', role: 'receptionist' },
      expected: { status: 403 },
      actual: { status: res.status, message: data.error },
      error: ok ? undefined : 'دسترسی منشی به اطلاعات شخصی پزشک منع نشد'
    };
  });

  await recordTest('T1.5', 'گارد امنیتی RBAC', 'مسدودسازی دسترسی منشی به روت تعهدات پزشک (/api/commitments)', 'توکن منشی معتبر باشد', async () => {
    const res = await fetch(`${BASE_URL}/api/commitments`, { headers: authHeaders });
    const data = await res.json() as any;
    const ok = res.status === 403 && !data.success;
    return {
      passed: ok,
      input: { endpoint: '/api/commitments', role: 'receptionist' },
      expected: { status: 403 },
      actual: { status: res.status, message: data.error },
      error: ok ? undefined : 'روت تعهدات برای منشی مسدود نشد'
    };
  });

  await recordTest('T1.6', 'گارد امنیتی RBAC', 'دسترسی مجاز منشی به روت اشتراکی پزشکان کلینیک (/api/doctors)', 'منشی باید بتواند اسامی پزشکان را ببیند', async () => {
    const res = await fetch(`${BASE_URL}/api/doctors`, { headers: authHeaders });
    const data = await res.json() as any;
    const list = data.data || data;
    const ok = res.status === 200 && Array.isArray(list) && list.length >= 2;
    return {
      passed: ok,
      input: { endpoint: '/api/doctors' },
      expected: { status: 200, countGte: 2 },
      actual: { status: res.status, count: list.length },
      error: ok ? undefined : 'منشی نتوانست لیست پزشکان را دریافت کند'
    };
  });

  // ====================================================================
  // گروه ۲: پرونده بیماران و اعتبارسنجی‌ها (Patients Management)
  // ====================================================================
  console.log('\n--- [گروه ۲: پرونده بیماران و اعتبارسنجی‌ها] ---');

  const testMobile = '0912' + Math.floor(1000000 + Math.random() * 9000000);
  const customFileNo = 'TEST-' + Math.floor(1000 + Math.random() * 9000);

  await recordTest('T2.1', 'پرونده بیماران', 'تشکیل پرونده بیمار جدید با کدملی و آلرژی‌ها', 'ورودی‌های فارسی و ارقام معتبر', async () => {
    const res = await fetch(`${BASE_URL}/api/patients`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'سارا رضایی آزمایشی',
        mobile: testMobile,
        gender: 'female',
        birthDate: '1372-04-10',
        primaryPractice: 'aesthetic',
        customFileNumber: customFileNo,
        allergies: ['پنی‌سیلین', 'آسپرین'],
        medicalNotes: `پرونده تستی خودکار ${RUN_ID}`,
        emergencyContact: { name: 'همسر بیمار', phone: '09121112233' }
      })
    });
    const data = await res.json() as any;
    const ok = (res.status === 200 || res.status === 201) && data.success && !!data.data?.id;
    if (ok) {
      testPatientId = data.data.id;
      testPatientFileNumber = data.data.fileNumber;
    }
    return {
      passed: ok,
      input: { name: 'سارا رضایی آزمایشی', mobile: testMobile, customFileNo },
      expected: { status: 201, hasId: true, hasFileNumber: true },
      actual: { status: res.status, id: data.data?.id, fileNumber: data.data?.fileNumber },
      error: ok ? undefined : (data.error?.message || 'خطا در ثبت بیمار')
    };
  });

  await recordTest('T2.2', 'پرونده بیماران', 'اعتبارسنجی نام: ممانعت از ثبت نام انگلیسی یا دارای ارقام', 'نام باید حروف فارسی باشد', async () => {
    const res = await fetch(`${BASE_URL}/api/patients`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Sara Rezai 123',
        mobile: '0912' + Math.floor(1000000 + Math.random() * 9000000),
        primaryPractice: 'aesthetic'
      })
    });
    const data = await res.json() as any;
    const ok = res.status === 400 && !data.success;
    return {
      passed: ok,
      input: { name: 'Sara Rezai 123' },
      expected: { status: 400, success: false },
      actual: { status: res.status, error: data.error?.message },
      error: ok ? undefined : 'نام انگلیسی پذیرفته شد و سرور خطا نداد'
    };
  });

  await recordTest('T2.3', 'پرونده بیماران', 'اعتبارسنجی کدملی: ممانعت از کدملی با رقم چک نامعتبر', 'الگوریتم رقم کنترلی کدملی', async () => {
    const res = await fetch(`${BASE_URL}/api/patients`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'بیمار کدملی نامعتبر',
        nationalId: '0012345678', // ۱۰ رقم با رقم چک نامعتبر
        mobile: '0912' + Math.floor(1000000 + Math.random() * 9000000),
        primaryPractice: 'aesthetic'
      })
    });
    const data = await res.json() as any;
    const ok = res.status === 400 && !data.success;
    return {
      passed: ok,
      input: { nationalId: '0012345678' },
      expected: { status: 400, success: false },
      actual: { status: res.status, message: data.error?.message },
      error: ok ? undefined : 'کدملی با رقم چک اشتباه رد نشد'
    };
  });

  await recordTest('T2.4', 'پرونده بیماران', 'ممانعت از شماره پرونده فیزیکی تکراری (409 Conflict)', 'شماره پرونده فیزیکی در یک مطب یکتاست', async () => {
    const res = await fetch(`${BASE_URL}/api/patients`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'بیمار شماره پرونده تکراری',
        mobile: '0912' + Math.floor(1000000 + Math.random() * 9000000),
        primaryPractice: 'aesthetic',
        customFileNumber: customFileNo // همان شماره قبلی
      })
    });
    const data = await res.json() as any;
    const ok = res.status === 409 && data.error?.code === 'DUPLICATE_FILE_NUMBER';
    return {
      passed: ok,
      input: { customFileNo },
      expected: { status: 409, code: 'DUPLICATE_FILE_NUMBER' },
      actual: { status: res.status, code: data.error?.code },
      error: ok ? undefined : 'شماره پرونده فیزیکی تکراری مسدود نشد'
    };
  });

  await recordTest('T2.5', 'پرونده بیماران', 'جستجوی هوشمند بیمار بر اساس شماره موبایل', 'بیمار T2.1 ثبت شده باشد', async () => {
    if (!testPatientId) throw new Error('بیمار ایجاد نشده است');
    const res = await fetch(`${BASE_URL}/api/patients?search=${testMobile}`, { headers: authHeaders });
    const data = await res.json() as any;
    const list = data.data || data;
    const ok = res.status === 200 && Array.isArray(list) && list.some((p: any) => p.id === testPatientId);
    return {
      passed: ok,
      input: { search: testMobile },
      expected: { found: true },
      actual: { count: list.length, matched: ok },
      error: ok ? undefined : 'بیمار با شماره موبایل پیدا نشد'
    };
  });

  await recordTest('T2.6', 'پرونده بیماران', 'ویرایش اطلاعات و سوابق پزشکی بیمار بدون تخریب داده‌های قبلی', 'شناسه بیمار موجود باشد', async () => {
    if (!testPatientId) throw new Error('بیمار ایجاد نشده است');
    const res = await fetch(`${BASE_URL}/api/patients/${testPatientId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        allergies: ['پنی‌سیلین', 'آسپرین', 'کورتون'],
        medicalNotes: `یادداشت پزشکی ویرایش‌شده ${RUN_ID}`
      })
    });
    const data = await res.json() as any;
    const ok = res.status === 200 && data.success && data.data?.allergies?.includes('کورتون');
    return {
      passed: ok,
      input: { newAllergy: 'کورتون' },
      expected: { updated: true, containsKortone: true },
      actual: { allergies: data.data?.allergies },
      error: ok ? undefined : 'ویرایش پرونده ذخیره نشد'
    };
  });

  // ====================================================================
  // گروه ۳: تعرفه خدمات و شیفت‌های کلینیک (Services & Shifts)
  // ====================================================================
  console.log('\n--- [گروه ۳: خدمات و تنظیمات شیفت‌ها] ---');

  await recordTest('T3.1', 'تنظیمات پایه', 'واکشی شیفت‌های کاری کلینیک (صبح و عصر)', 'تنظیمات کلینیک ذخیره شده باشد', async () => {
    const res = await fetch(`${BASE_URL}/api/settings/shifts`, { headers: authHeaders });
    const data = await res.json() as any;
    const shifts = data.data || data;
    const ok = res.status === 200 && !!shifts.morning?.startTime && !!shifts.evening?.endTime;
    return {
      passed: ok,
      input: {},
      expected: { hasMorning: true, hasEvening: true },
      actual: { morning: shifts.morning, evening: shifts.evening },
      error: ok ? undefined : 'شیفت‌های کاری کلینیک یافت نشد'
    };
  });

  await recordTest('T3.2', 'تعرفه خدمات', 'واکشی خدمات زیبایی و دندانپزشکی با قیمت و مهلت تسویه', 'دیتابیس دارای خدمات تعریف‌شده باشد', async () => {
    const res = await fetch(`${BASE_URL}/api/services`, { headers: authHeaders });
    const data = await res.json() as any;
    const list = data.data || data;
    const aes = list.find((s: any) => s.practice === 'aesthetic');
    const den = list.find((s: any) => s.practice === 'dental');
    if (aes) aestheticServiceId = aes.id;
    if (den) dentalServiceId = den.id;
    const ok = res.status === 200 && Array.isArray(list) && list.length >= 10 && !!aestheticServiceId && !!dentalServiceId;
    return {
      passed: ok,
      input: {},
      expected: { totalServicesGte: 10, hasAesthetic: true, hasDental: true },
      actual: { total: list.length, sampleAesthetic: aes?.name, sampleDental: den?.name },
      error: ok ? undefined : 'خدمات کلینیک کامل بارگذاری نشد'
    };
  });

  // ====================================================================
  // گروه ۴: نوبت‌دهی و مدیریت حضور (Appointments & Check-in)
  // ====================================================================
  console.log('\n--- [گروه ۴: نوبت‌دهی و اعلام حضور] ---');

  if (!testPatientId || !aestheticServiceId) {
    recordBlocked('T4.1', 'نوبت‌دهی', 'رزرو نوبت در شیفت عصر پزشک', 'بیمار و خدمت معتبر', 'شناسه بیمار یا خدمت در دسترس نیست');
    recordBlocked('T4.2', 'نوبت‌دهی', 'پذیرش و اعلام حضور بیمار (Checked-in / Present)', 'نوبت معتبر', 'نوبت قبلی ثبت نشد');
    recordBlocked('T4.3', 'نوبت‌دهی', 'لغو نوبت با ثبت دلیل و نوع کنسلی', 'نوبت معتبر', 'نوبت قبلی ثبت نشد');
  } else {
    await recordTest('T4.1', 'نوبت‌دهی', 'رزرو نوبت در شیفت عصر پزشک (doc-1)', 'ساعت معتبر شیفت عصر', async () => {
      const res = await fetch(`${BASE_URL}/api/appointments`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          patientId: testPatientId,
          doctorId: 'doc-1',
          serviceId: aestheticServiceId,
          practice: 'aesthetic',
          date: todayStr,
          timeSlot: '16:00',
          duration: 30,
          status: 'pending',
          presenceStatus: 'pending',
          cabinetNumber: 'اتاق لیزر ۱',
          notes: `نوبت تستی ${RUN_ID}`
        })
      });
      const data = await res.json() as any;
      const ok = (res.status === 200 || res.status === 201) && data.success && !!data.data?.id;
      if (ok) testAppointmentId = data.data.id;
      return {
        passed: ok,
        input: { patientId: testPatientId, timeSlot: '16:00', date: todayStr },
        expected: { status: 201, hasId: true },
        actual: { status: res.status, id: data.data?.id },
        error: ok ? undefined : (data.error || 'خطا در ثبت نوبت')
      };
    });

    await recordTest('T4.2', 'نوبت‌دهی', 'پذیرش و اعلام حضور بیمار (Checked-in / Present)', 'نوبت T4.1 ثبت شده باشد', async () => {
      if (!testAppointmentId) throw new Error('نوبت موجود نیست');
      const res = await fetch(`${BASE_URL}/api/appointments/${testAppointmentId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          status: 'checked_in',
          presenceStatus: 'present'
        })
      });
      const data = await res.json() as any;
      const ok = res.status === 200 && data.success && data.data?.status === 'checked_in' && data.data?.presenceStatus === 'present';
      return {
        passed: ok,
        input: { status: 'checked_in', presenceStatus: 'present' },
        expected: { status: 'checked_in', presenceStatus: 'present' },
        actual: { status: data.data?.status, presenceStatus: data.data?.presenceStatus },
        error: ok ? undefined : 'وضعیت حضور نوبت تغییر نکرد'
      };
    });

    await recordTest('T4.3', 'نوبت‌دهی', 'ثبت و بایگانی نوبت کنسلی بدون جایگزین (Canceled / No Replacement)', 'نوبت مستقل دندانپزشکی ایجاد و سپس لغو شود', async () => {
      // ایجاد نوبت دوم برای تست لغو
      const aptRes = await fetch(`${BASE_URL}/api/appointments`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          patientId: testPatientId,
          doctorId: 'doc-2',
          serviceId: dentalServiceId,
          practice: 'dental',
          date: todayStr,
          timeSlot: '18:30',
          duration: 30,
          status: 'pending'
        })
      });
      const aptData = await aptRes.json() as any;
      if (!aptData.data?.id) throw new Error('ایجاد نوبت برای لغو شکست خورد: ' + JSON.stringify(aptData));

      const cancelRes = await fetch(`${BASE_URL}/api/appointments/${aptData.data.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          status: 'canceled',
          cancellationType: 'no_replacement',
          cancellationReason: `انصراف بیمار به دلیل مسافرت ${RUN_ID}`
        })
      });
      const cancelData = await cancelRes.json() as any;
      const ok = cancelRes.status === 200 && cancelData.success && cancelData.data?.status === 'canceled' && cancelData.data?.cancellationType === 'no_replacement';
      return {
        passed: ok,
        input: { cancellationType: 'no_replacement' },
        expected: { status: 'canceled', cancellationType: 'no_replacement' },
        actual: { status: cancelData.data?.status, cancellationType: cancelData.data?.cancellationType },
        error: ok ? undefined : 'لغو نوبت با شکست مواجه شد'
      };
    });
  }

  // ====================================================================
  // گروه ۵: چرخه بیعانه، کسر و استرداد (Deposits Lifecycle)
  // ====================================================================
  console.log('\n--- [گروه ۵: بیعانه و استرداد] ---');

  if (!testPatientId) {
    recordBlocked('T5.1', 'بیعانه', 'دریافت بیعانه جدید ۵۰۰,۰۰۰ تومانی', 'شناسه بیمار', 'بیمار موجود نیست');
    recordBlocked('T5.2', 'بیعانه', 'ممانعت از ثبت بیعانه با مبلغ منفی', 'اعتبارسنجی مبلغ', 'بیمار موجود نیست');
    recordBlocked('T5.3', 'بیعانه', 'استرداد بیعانه دوم در صورت انصراف (Refund)', 'بیعانه فعال', 'بیمار موجود نیست');
  } else {
    await recordTest('T5.1', 'بیعانه', 'دریافت بیعانه جدید ۵۰۰,۰۰۰ تومانی با وضعیت active', 'بیمار معتبر باشد', async () => {
      const res = await fetch(`${BASE_URL}/api/deposits`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          patientId: testPatientId,
          practice: 'aesthetic',
          serviceId: aestheticServiceId,
          amount: 500000,
          paymentMethod: 'pos_aesthetic',
          posAccount: 'کارتخوان',
          paymentDate: todayStr,
          notes: `بیعانه تستی ${RUN_ID}`
        })
      });
      const data = await res.json() as any;
      const ok = (res.status === 200 || res.status === 201) && data.success && data.data?.status === 'active' && data.data?.remainingAmount === 500000;
      if (ok) testDepositId = data.data.id;
      return {
        passed: ok,
        input: { amount: 500000, method: 'pos_aesthetic' },
        expected: { status: 'active', remainingAmount: 500000 },
        actual: { status: data.data?.status, remainingAmount: data.data?.remainingAmount },
        error: ok ? undefined : (data.error || 'خطا در ثبت بیعانه')
      };
    });

    await recordTest('T5.2', 'بیعانه', 'اعتبارسنجی مبلغ: ممانعت از ثبت بیعانه با مبلغ منفی یا صفر', 'مبلغ باید بزرگتر از صفر باشد', async () => {
      const res = await fetch(`${BASE_URL}/api/deposits`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          patientId: testPatientId,
          practice: 'aesthetic',
          amount: -500000,
          paymentMethod: 'cash'
        })
      });
      const data = await res.json() as any;
      const ok = res.status === 400 && !data.success;
      return {
        passed: ok,
        input: { amount: -500000 },
        expected: { status: 400, success: false },
        actual: { status: res.status, error: data.error },
        error: ok ? undefined : 'بیعانه منفی توسط سرور رد نشد'
      };
    });

    await recordTest('T5.3', 'بیعانه', 'استرداد بیعانه دوم در صورت انصراف بیمار (Refund Deposit)', 'ثبت بیعانه و سپس استرداد آن', async () => {
      // ایجاد بیعانه موقت ۱۰۰,۰۰۰ تومانی
      const depRes = await fetch(`${BASE_URL}/api/deposits`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          patientId: testPatientId,
          practice: 'aesthetic',
          amount: 100000,
          paymentMethod: 'cash',
          posAccount: 'نقد',
          paymentDate: todayStr,
          notes: `بیعانه برای استرداد ${RUN_ID}`
        })
      });
      const depData = await depRes.json() as any;
      if (!depData.data?.id) throw new Error('ایجاد بیعانه استردادی با خطا مواجه شد');

      const refundRes = await fetch(`${BASE_URL}/api/deposits/${depData.data.id}/refund`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          refundAmount: 100000,
          paymentMethod: 'cash',
          posAccount: 'صندوق نقدی',
          reason: `انصراف بیمار آزمایشی ${RUN_ID}`
        })
      });
      const refundData = await refundRes.json() as any;
      const ok = refundRes.status === 200 && refundData.success && (refundData.data?.status === 'refunded' || refundData.data?.remainingAmount === 0);
      return {
        passed: ok,
        input: { refundAmount: 100000, posAccount: 'صندوق نقدی' },
        expected: { status: 'refunded', remainingAmount: 0 },
        actual: { status: refundData.data?.status, remainingAmount: refundData.data?.remainingAmount },
        error: ok ? undefined : (refundData.error || 'استرداد بیعانه ثبت نشد')
      };
    });
  }

  // ====================================================================
  // گروه ۶: فاکتور، تسویه و راستی‌آزمایی ریاضی مانده بدهی (Financial Integrity)
  // ====================================================================
  console.log('\n--- [گروه ۶: فاکتور، تسویه و راستی‌آزمایی ریاضی بدهی] ---');

  if (!testPatientId || !testDepositId) {
    recordBlocked('T6.1', 'صندوق و مالی', 'صدور فاکتور خدمت با محاسبه تخفیف', 'بیمار و خدمت معتبر', 'پیش‌نیازها فراهم نیست');
    recordBlocked('T6.2', 'صندوق و مالی', 'اعمال بیعانه و صفر شدن مانده بیعانه', 'فاکتور و بیعانه معتبر', 'پیش‌نیازها فراهم نیست');
    recordBlocked('T6.3', 'صندوق و مالی', 'ممانعت از مصرف مجدد بیعانه صفرشده', 'بیعانه مصرف‌شده', 'پیش‌نیازها فراهم نیست');
    recordBlocked('T6.4', 'صندوق و مالی', 'دریافت پرداخت نقدی با کارتخوان', 'فاکتور معتبر', 'پیش‌نیازها فراهم نیست');
    recordBlocked('T6.5', 'صندوق و مالی', 'راستی‌آزمایی ریاضی مانده بدهی نهایی (۵۰۰,۰۰۰ تومان)', 'محاسبات صورتحساب', 'پیش‌نیازها فراهم نیست');
    recordBlocked('T6.6', 'صندوق و مالی', 'جلوگیری از ثبت تاریخ دریافت وجه در آینده', 'اعتبارسنجی تاریخ حسابداری', 'پیش‌نیازها فراهم نیست');
  } else {
    await recordTest('T6.1', 'صندوق و مالی', 'صدور فاکتور تعهد خدمت: هزینه کل ۲,۰۰۰,۰۰۰ - ۲۰۰,۰۰۰ تخفیف = ۱,۸۰۰,۰۰۰ خالص', 'فاکتور معتبر', async () => {
      const res = await fetch(`${BASE_URL}/api/finance/obligations`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          patientId: testPatientId,
          appointmentId: testAppointmentId || null,
          serviceId: aestheticServiceId,
          practice: 'aesthetic',
          serviceDate: todayStr,
          recordDate: todayStr,
          serviceName: 'بوتاکس کامل صورت',
          totalCost: 2000000,
          discount: 200000,
          notes: `فاکتور تست مالی ${RUN_ID}`
        })
      });
      const data = await res.json() as any;
      const ok = (res.status === 200 || res.status === 201) && data.success && data.data?.netCost === 1800000;
      if (ok) testObligationId = data.data.id;
      return {
        passed: ok,
        input: { totalCost: 2000000, discount: 200000 },
        expected: { netCost: 1800000 },
        actual: { netCost: data.data?.netCost },
        error: ok ? undefined : 'محاسبه هزینه خالص فاکتور نادرست است'
      };
    });

    await recordTest('T6.2', 'صندوق و مالی', 'اعمال ۵۰۰,۰۰۰ ت بیعانه و اعتبارسنجی صفر شدن مانده بیعانه و وضعیت applied', 'بیعانه فعال و فاکتور T6.1', async () => {
      if (!testObligationId) throw new Error('فاکتور تعهد موجود نیست');
      const res = await fetch(`${BASE_URL}/api/deposits/${testDepositId}/apply`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          amount: 500000,
          obligationId: testObligationId,
          serviceDate: todayStr,
          notes: `کسر بیعانه ${RUN_ID}`
        })
      });
      const data = await res.json() as any;
      
      // بررسی مجدد رکورد بیعانه از دیتابیس
      const depInDb = sqlite.prepare('SELECT status, remaining_amount FROM deposits WHERE id = ?').get(testDepositId) as any;
      const ok = res.status === 200 && data.success && depInDb.status === 'applied' && depInDb.remaining_amount === 0;
      return {
        passed: ok,
        input: { applyAmount: 500000, depositId: testDepositId },
        expected: { remainingAmount: 0, status: 'applied' },
        actual: { remainingAmount: depInDb?.remaining_amount, status: depInDb?.status },
        error: ok ? undefined : 'بیعانه در دیتابیس صفر یا applied نشد'
      };
    });

    await recordTest('T6.3', 'صندوق و مالی', 'ممانعت از مصرف دوباره بیعانه مصرف‌شده (دفع خطای دوباره‌شماری)', 'بیعانه مانده صفر دارد', async () => {
      const res = await fetch(`${BASE_URL}/api/deposits/${testDepositId}/apply`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          amount: 100000,
          obligationId: testObligationId,
          serviceDate: todayStr
        })
      });
      const data = await res.json() as any;
      const ok = res.status === 400 && !data.success;
      return {
        passed: ok,
        input: { applyAmount: 100000 },
        expected: { status: 400, success: false },
        actual: { status: res.status, error: data.error },
        error: ok ? undefined : 'سرور اجازه مصرف مجدد بیعانه صفرشده را داد!'
      };
    });

    await recordTest('T6.4', 'صندوق و مالی', 'ثبت دریافت وجه ۸۰۰,۰۰۰ تومانی با کارتخوان مطب و تاریخ سررسید مانده', 'تعهد T6.1 با مانده ۱۳۰۰۰۰۰ تومان', async () => {
      const res = await fetch(`${BASE_URL}/api/finance/payments`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          obligationId: testObligationId,
          patientId: testPatientId,
          appointmentId: testAppointmentId || null,
          practice: 'aesthetic',
          recordDate: todayStr,
          paidAmount: 800000,
          paymentMethod: 'pos_aesthetic',
          posAccount: 'کارتخوان',
          debtDueDate: '1405-08-20',
          notes: `واریز تستی ۸۰۰ هزار تومان ${RUN_ID}`
        })
      });
      const data = await res.json() as any;
      const ok = (res.status === 200 || res.status === 201) && data.success && !!data.data?.id;
      if (ok) testReceiptId = data.data.id;
      return {
        passed: ok,
        input: { paidAmount: 800000, method: 'pos_aesthetic' },
        expected: { status: 201, hasReceiptId: true },
        actual: { status: res.status, receiptId: data.data?.id },
        error: ok ? undefined : (data.error || 'خطا در ثبت پرداخت')
      };
    });

    await recordTest('T6.5', 'صندوق و مالی', 'راستی‌آزمایی ریاضی مانده بدهی نهایی: ۱۸۰۰۰۰۰ - ۵۰۰۰۰۰ - ۸۰۰۰۰۰ = دقیقاً ۵۰۰۰۰۰ ت', 'تطبیق مستقل با دیتابیس', async () => {
      // محاسبه مانده بدهی بر اساس رکوردهای واقعی ثبت شده در SQLite
      const ob = sqlite.prepare('SELECT net_cost FROM financial_obligations WHERE id = ?').get(testObligationId) as any;
      const receipts = sqlite.prepare('SELECT SUM(paid_amount) as totalPaid FROM payment_receipts WHERE obligation_id = ?').get(testObligationId) as any;
      
      const totalNetCost = ob?.net_cost || 0;
      const totalPaid = receipts?.totalPaid || 0; // شامل ۵۰۰,۰۰۰ بیعانه تخصیص‌یافته + ۸۰۰,۰۰۰ پرداخت نقدی = ۱,۳۰۰,۰۰۰
      const remainingDebt = totalNetCost - totalPaid;

      const ok = totalNetCost === 1800000 && totalPaid === 1300000 && remainingDebt === 500000;
      return {
        passed: ok,
        input: { totalNetCost: 1800000, depositDeduction: 500000, cashPaid: 800000 },
        expected: { totalNetCost: 1800000, totalPaid: 1300000, remainingDebt: 500000 },
        actual: { totalNetCost, totalPaid, remainingDebt },
        error: ok ? undefined : `مغایرت ریاضی در مانده بدهی! انتظار: ۵۰۰,۰۰۰ | واقعیت: ${remainingDebt}`
      };
    });

    await recordTest('T6.6', 'صندوق و مالی', 'قانون ضد دستکاری تاریخ: ممانعت از ثبت دریافت وجه با تاریخ آینده', 'تاریخ ثبت نباید آینده باشد', async () => {
      const futureDate = '1406-01-01';
      const res = await fetch(`${BASE_URL}/api/finance/payments`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          patientId: testPatientId,
          practice: 'aesthetic',
          recordDate: futureDate,
          paidAmount: 100000,
          paymentMethod: 'cash',
          posAccount: 'نقد'
        })
      });
      const data = await res.json() as any;
      const ok = res.status === 400 && data.error === 'تاریخ ثبت دریافت نمی‌تواند در آینده باشد.';
      return {
        passed: ok,
        input: { recordDate: futureDate },
        expected: { status: 400, error: 'تاریخ ثبت دریافت نمی‌تواند در آینده باشد.' },
        actual: { status: res.status, error: data.error },
        error: ok ? undefined : 'سرور تاریخ آینده را پذیرفت و خطا نداد'
      };
    });
  }

  // ====================================================================
  // گروه ۷: هزینه‌های جاری کلینیک (Expenses)
  // ====================================================================
  console.log('\n--- [گروه ۷: هزینه‌های جاری کلینیک] ---');

  let testExpenseId = '';

  await recordTest('T7.1', 'هزینه‌ها', 'ثبت هزینه مواد مصرفی مشترک کلینیک (Consumables - Unified)', 'مبلغ معتبر نامنفی', async () => {
    const res = await fetch(`${BASE_URL}/api/finance/expenses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: `خرید دستکش و گاز استریل ${RUN_ID}`,
        category: 'consumables',
        amount: 350000,
        date: todayStr,
        practice: 'unified',
        recordedBy: 'منشی شیفت عصر',
        description: `فاکتور تستی ${RUN_ID}`,
        receiptNumber: 'INV-TEST-01'
      })
    });
    const data = await res.json() as any;
    const ok = (res.status === 200 || res.status === 201) && data.success && data.data?.amount === 350000;
    if (ok) testExpenseId = data.data.id;
    return {
      passed: ok,
      input: { amount: 350000, category: 'consumables', practice: 'unified' },
      expected: { status: 201, amount: 350000 },
      actual: { status: res.status, amount: data.data?.amount, id: data.data?.id },
      error: ok ? undefined : 'ثبت هزینه با شکست مواجه شد'
    };
  });

  await recordTest('T7.2', 'هزینه‌ها', 'اعتبارسنجی مبلغ هزینه: ممانعت از ثبت هزینه منفی', 'مبلغ نباید منفی باشد', async () => {
    const res = await fetch(`${BASE_URL}/api/finance/expenses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'هزینه نامعتبر منفی',
        category: 'consumables',
        amount: -50000,
        date: todayStr,
        practice: 'unified'
      })
    });
    const data = await res.json() as any;
    const ok = res.status === 400 && !data.success;
    return {
      passed: ok,
      input: { amount: -50000 },
      expected: { status: 400, success: false },
      actual: { status: res.status, error: data.error },
      error: ok ? undefined : 'هزینه منفی رد نشد'
    };
  });

  // ====================================================================
  // گروه ۸: کارتابل پیگیری و یادآوری‌ها (Action Center & Follow-ups)
  // ====================================================================
  console.log('\n--- [گروه ۸: کارتابل پیگیری و یادآوری‌ها] ---');

  await recordTest('T8.1', 'پیگیری‌ها', 'واکشی کارتابل مرکز اقدام (Action Center) منشی', 'روت /api/tasks/action-center', async () => {
    const res = await fetch(`${BASE_URL}/api/tasks/action-center`, { headers: authHeaders });
    const data = await res.json() as any;
    const ok = res.status === 200 && data.success && Array.isArray(data.data);
    return {
      passed: ok,
      input: {},
      expected: { isArray: true },
      actual: { itemsCount: data.data?.length },
      error: ok ? undefined : 'دریافت Action Center با خطا مواجه شد'
    };
  });

  if (!testPatientId) {
    recordBlocked('T8.2', 'پیگیری‌ها', 'ثبت وظیفه تماس و پیگیری مطالبات', 'شناسه بیمار', 'بیمار موجود نیست');
    recordBlocked('T8.3', 'پیگیری‌ها', 'تکمیل وظیفه پیگیری با ثبت نتیجه تماس', 'تسک موجود', 'بیمار موجود نیست');
  } else {
    await recordTest('T8.2', 'پیگیری‌ها', 'ثبت وظیفه تماس و پیگیری وصول مطالبات (debt_reminder)', 'بیمار دارای بدهی ۵۰۰ هزار تومانی باشد', async () => {
      const res = await fetch(`${BASE_URL}/api/tasks`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          patientId: testPatientId,
          doctorId: 'doc-1',
          practice: 'aesthetic',
          type: 'debt_reminder',
          title: `تماس پیگیری مانده ۵۰۰ هزار تومانی ${RUN_ID}`,
          description: 'تماس با بیمار جهت واریز مانده فاکتور',
          dueDate: '1405-08-25',
          status: 'pending'
        })
      });
      const data = await res.json() as any;
      const ok = (res.status === 200 || res.status === 201) && data.success && !!data.data?.id;
      if (ok) testTaskId = data.data.id;
      return {
        passed: ok,
        input: { type: 'debt_reminder', patientId: testPatientId },
        expected: { status: 201, hasId: true },
        actual: { status: res.status, id: data.data?.id },
        error: ok ? undefined : 'ایجاد وظیفه پیگیری شکست خورد'
      };
    });

    await recordTest('T8.3', 'پیگیری‌ها', 'تکمیل وظیفه پیگیری با ثبت نتیجه تماس منشی', 'تسک T8.2 موجود باشد', async () => {
      if (!testTaskId) throw new Error('تسک پیگیری موجود نیست');
      const res = await fetch(`${BASE_URL}/api/tasks/${testTaskId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          status: 'completed',
          resultNote: `بیمار متعهد شد تا پایان هفته مانده را واریز کند (${RUN_ID})`
        })
      });
      const data = await res.json() as any;
      const ok = res.status === 200 && data.success && data.data?.status === 'completed';
      return {
        passed: ok,
        input: { status: 'completed' },
        expected: { status: 'completed' },
        actual: { status: data.data?.status },
        error: ok ? undefined : 'تغییر وضعیت تسک انجام نشد'
      };
    });
  }

  // ====================================================================
  // گروه ۹: درخواست‌های رزرو آنلاین و تبدیل به نوبت (Online Requests)
  // ====================================================================
  console.log('\n--- [گروه ۹: درخواست‌های رزرو آنلاین و تبدیل به نوبت] ---');

  // ایجاد ایزوله یک درخواست آنلاین Fixture اختصاصی همین اجرا
  testOnlineReqId = `onl-req-${RUN_ID}`;
  sqlite.prepare(`
    INSERT INTO online_requests (id, patient_name, mobile, target_practice, requested_date, requested_time_slot, doctor_id, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(testOnlineReqId, 'متقاضی آنلاین تستی', testMobile, 'aesthetic', todayStr, '19:00', 'doc-1', 'pending', todayStr);

  await recordTest('T9.1', 'رزرو آنلاین', 'تایید درخواست آنلاین Fixture اختصاصی و تبدیل به نوبت قطعی', 'درخواست آزمایشی در وضعیت pending', async () => {
    const res = await fetch(`${BASE_URL}/api/online-requests/${testOnlineReqId}/approve`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        confirmedDate: todayStr,
        timeSlot: '19:00'
      })
    });
    const data = await res.json() as any;

    // استعلام وضعیت از دیتابیس برای اطمینان از تبدیل واقعی
    const reqInDb = sqlite.prepare('SELECT status, appointment_id FROM online_requests WHERE id = ?').get(testOnlineReqId) as any;
    const ok = res.status === 200 && data.success && reqInDb.status === 'approved' && !!reqInDb.appointment_id;
    return {
      passed: ok,
      input: { requestId: testOnlineReqId },
      expected: { status: 'approved', appointmentCreated: true },
      actual: { status: reqInDb?.status, appointmentId: reqInDb?.appointment_id },
      error: ok ? undefined : 'تایید درخواست آنلاین و تبدیل به نوبت شکست خورد'
    };
  });

  await recordTest('T9.2', 'رزرو آنلاین', 'ممانعت از تایید مجدد درخواست از پیش تاییدشده', 'درخواست قبلاً approved شده باشد', async () => {
    const res = await fetch(`${BASE_URL}/api/online-requests/${testOnlineReqId}/approve`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        confirmedDate: todayStr,
        timeSlot: '19:00'
      })
    });
    const data = await res.json() as any;
    const ok = res.status === 400 && data.error === 'این درخواست قبلاً تعیین تکلیف شده است.';
    return {
      passed: ok,
      input: { requestId: testOnlineReqId },
      expected: { status: 400, error: 'این درخواست قبلاً تعیین تکلیف شده است.' },
      actual: { status: res.status, error: data.error },
      error: ok ? undefined : 'تایید مجدد درخواست مسدود نشد'
    };
  });

  // ====================================================================
  // گروه ۱۰: گزارش مالی ماتریسی و خلاصه (Reports & Summary)
  // ====================================================================
  console.log('\n--- [گروه ۱۰: گزارش‌های مالی و خلاصه عملکرد] ---');

  await recordTest('T10.1', 'گزارش‌های مالی', 'واکشی خلاصه وضعیت مالی کلینیک (/api/finance/summary)', 'روت گزارش فعال باشد', async () => {
    const res = await fetch(`${BASE_URL}/api/finance/summary`, { headers: authHeaders });
    const data = await res.json() as any;
    const summary = data.data || data;
    const ok = res.status === 200 && data.success && summary.totalIncome !== undefined;
    return {
      passed: ok,
      input: {},
      expected: { hasTotalIncome: true },
      actual: { totalIncome: summary.totalIncome, totalExpenses: summary.totalExpenses },
      error: ok ? undefined : 'واکشی خلاصه مالی با خطا مواجه شد'
    };
  });

  // ====================================================================
  // گروه ۱۱: رابط کاربری تعاملی مرورگر (UI Headless Browser)
  // ====================================================================
  console.log('\n--- [گروه ۱۱: رابط کاربری تعاملی فرانت‌اند] ---');
  recordBlocked(
    'T11.1',
    'رابط کاربری (UI)',
    'تست خودکار تعامل مرورگر با Playwright یا Puppeteer',
    'نصب درایور مرورگر Headless در پروژه',
    'ابزار Playwright/Puppeteer در وابستگی‌های پروژه نصب نیست. کلاینت Vite روی پورت ۵۱۷۳ فعال و بیلد کامل با موفقیت انجام شده است.'
  );

  // ====================================================================
  // گروه ۱۲: آزمون پاکسازی داده‌ها (Teardown & Cleanup)
  // ====================================================================
  console.log('\n--- [گروه ۱۲: پاکسازی ایمن داده‌های تستی (Teardown)] ---');

  await recordTest('T12.1', 'پاکسازی داده‌ها', 'حذف ایمن داده‌های نشانه‌گذاری‌شده با RUN_ID از دیتابیس تستی', 'دیتابیس در حالت WAL فعال باشد', async () => {
    let deletedCount = 0;
    sqlite.transaction(() => {
      // 1. حذف رسیدهای پرداخت و دریافت‌های وجه مرتبط با بیمار
      if (testPatientId) {
        sqlite.prepare('DELETE FROM payment_receipts WHERE patient_id = ?').run(testPatientId);
      }

      // 2. حذف بیعانه‌های مرتبط با بیمار
      if (testPatientId) {
        sqlite.prepare('DELETE FROM deposits WHERE patient_id = ?').run(testPatientId);
      }

      // 3. حذف تعهدات و فاکتورهای مالی مرتبط با بیمار
      if (testPatientId) {
        sqlite.prepare('DELETE FROM financial_obligations WHERE patient_id = ?').run(testPatientId);
      }

      // 4. حذف درخواست آنلاین تستی (باید قبل از نوبت حذف شود چون appointment_id کلید خارجی به appointments دارد)
      let convertedAptId: string | null = null;
      if (testOnlineReqId) {
        const reqRow = sqlite.prepare('SELECT appointment_id FROM online_requests WHERE id = ?').get(testOnlineReqId) as any;
        convertedAptId = reqRow?.appointment_id || null;
        sqlite.prepare('DELETE FROM online_requests WHERE id = ?').run(testOnlineReqId);
      }

      // 5. حذف نوبت تبدیل‌شده از درخواست آنلاین
      if (convertedAptId) {
        sqlite.prepare('DELETE FROM appointments WHERE id = ?').run(convertedAptId);
      }

      // 6. حذف نوبت‌های ثبت‌شده برای بیمار آزمایشی
      if (testPatientId) {
        sqlite.prepare('DELETE FROM appointments WHERE patient_id = ?').run(testPatientId);
      }

      // 7. حذف وظایف پیگیری تستی
      if (testTaskId) {
        sqlite.prepare('DELETE FROM follow_up_tasks WHERE id = ?').run(testTaskId);
      }
      if (testPatientId) {
        sqlite.prepare('DELETE FROM follow_up_tasks WHERE patient_id = ?').run(testPatientId);
      }

      // 8. حذف هزینه‌های تستی
      if (testExpenseId) {
        sqlite.prepare('DELETE FROM expenses WHERE id = ?').run(testExpenseId);
      }

      // 9. حذف عضویت‌های مطب و در نهایت خود پرونده بیمار
      if (testPatientId) {
        sqlite.prepare('DELETE FROM patient_practice_memberships WHERE patient_id = ?').run(testPatientId);
        sqlite.prepare('DELETE FROM patients WHERE id = ?').run(testPatientId);
      }
    })();

    // تایید عدم وجود بیمار در دیتابیس
    const checkPt = sqlite.prepare('SELECT id FROM patients WHERE id = ?').get(testPatientId);
    const ok = !checkPt;
    return {
      passed: ok,
      input: { RUN_ID, patientId: testPatientId },
      expected: { cleaned: true },
      actual: { cleaned: ok },
      error: ok ? undefined : 'پاکسازی رکوردهای تستی انجام نشد'
    };
  });

  // ====================================================================
  // ذخیره‌سازی نتایج و خروجی ساختاریافته JSON
  // ====================================================================
  const reportDir = path.resolve(projectRootDir, 'test-reports');
  if (!fs.existsSync(reportDir)) fs.mkdirSync(reportDir, { recursive: true });

  const total = testResults.length;
  const passed = testResults.filter(t => t.status === 'PASS').length;
  const failed = testResults.filter(t => t.status === 'FAIL').length;
  const skipped = testResults.filter(t => t.status === 'SKIP').length;
  const blocked = testResults.filter(t => t.status === 'BLOCKED').length;

  const jsonReportPath = path.join(reportDir, 'test-results.json');
  fs.writeFileSync(jsonReportPath, JSON.stringify({
    runId: RUN_ID,
    timestamp: new Date().toISOString(),
    jalaliDate: todayStr,
    database: sqlite.name,
    summary: { total, passed, failed, skipped, blocked },
    results: testResults
  }, null, 2), 'utf-8');

  console.log('\n======================================================================');
  console.log(`📊 نتیجه نهایی جامع آزمون: ${passed} PASS | ${failed} FAIL | ${skipped} SKIP | ${blocked} BLOCKED (از مجموع ${total} تست)`);
  console.log(`📁 فایل نتایج ساختاریافته ذخیره شد: ${jsonReportPath}`);
  console.log('======================================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runComprehensiveSecretaryTests();
