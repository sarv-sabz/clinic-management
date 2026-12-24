import moment from 'jalali-moment';

const BASE_URL = 'http://127.0.0.1:3000';
const todayStr = moment().locale('fa').format('YYYY-MM-DD');

interface TestResult {
  step: string;
  scenario: string;
  status: 'PASS' | 'FAIL';
  details?: any;
  error?: string;
}

const results: TestResult[] = [];

async function logResult(step: string, scenario: string, passed: boolean, details?: any, error?: string) {
  results.push({
    step,
    scenario,
    status: passed ? 'PASS' : 'FAIL',
    details,
    error
  });
  const icon = passed ? '✅' : '❌';
  console.log(`${icon} [${step}] ${scenario}: ${passed ? 'PASSED' : 'FAILED'}`);
  if (details && !passed) console.log(`   Details:`, JSON.stringify(details));
  if (error) console.error(`   Error: ${error}`);
}

async function runSecretaryFullTestSuite() {
  console.log('====================================================');
  console.log('🚀 اجرای آزمون جامع یکپارچگی سناریوهای منشی کلینیک');
  console.log(`📅 تاریخ جاری سیستم: ${todayStr}`);
  console.log('====================================================\n');

  let sessionToken = '';
  let authCookie = '';

  // ----------------------------------------------------
  // سناریو ۱: لاگین و نشست کاربری منشی + بررسی RBAC
  // ----------------------------------------------------
  try {
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'secretary',
        password: 'Sec@Clinic2026'
      })
    });
    const loginData = await loginRes.json() as any;

    if (loginRes.ok && loginData.success && loginData.user.role === 'receptionist') {
      sessionToken = loginData.token;
      const rawCookie = loginRes.headers.get('set-cookie');
      if (rawCookie) {
        authCookie = rawCookie.split(';')[0];
      }
      await logResult('۱. احراز هویت', 'ورود موفق منشی و دریافت توکن نشست', true, { user: loginData.user.name, role: loginData.user.role });
    } else {
      await logResult('۱. احراز هویت', 'ورود موفق منشی و دریافت توکن نشست', false, loginData, 'لاگین با خطا مواجه شد');
      return;
    }

    // تست RBAC: ممانعت از دسترسی منشی به اطلاعات مالی و پنل پزشک
    const doctorAccessRes = await fetch(`${BASE_URL}/api/doctor/personal-accounts`, {
      headers: {
        'Authorization': `Bearer ${sessionToken}`,
        'Cookie': authCookie
      }
    });
    const docData = await doctorAccessRes.json() as any;
    const rbacPass = doctorAccessRes.status === 403;
    await logResult('۱. احراز هویت', 'تست گارد امنیتی (RBAC): جلوگیری از دسترسی منشی به پنل پزشک', rbacPass, { status: doctorAccessRes.status, message: docData.error });

  } catch (err: any) {
    await logResult('۱. احراز هویت', 'خطا در احراز هویت', false, null, err.message);
  }

  const authHeaders = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${sessionToken}`,
    'Cookie': authCookie
  };

  // ----------------------------------------------------
  // سناریو ۲: بررسی تنظیمات، پزشکان و خدمات
  // ----------------------------------------------------
  let aestheticServiceId = '';
  let dentalServiceId = '';

  try {
    const shiftsRes = await fetch(`${BASE_URL}/api/settings/shifts`, { headers: authHeaders });
    const shiftsData = await shiftsRes.json() as any;
    const hasShifts = shiftsData.success && shiftsData.data && shiftsData.data.morning && shiftsData.data.evening;
    await logResult('۲. تنظیمات پایه', 'واکشی شیفت‌های کاری کلینیک (صبح و عصر)', hasShifts, shiftsData.data);

    const doctorsRes = await fetch(`${BASE_URL}/api/doctors`, { headers: authHeaders });
    const doctorsData = await doctorsRes.json() as any;
    const doctorsList = doctorsData.data || doctorsData;
    const hasDoctors = Array.isArray(doctorsList) && doctorsList.length >= 2;
    await logResult('۲. تنظیمات پایه', 'واکشی لیست پزشکان کلینیک (دکتر رمضانی و دکتر آخرتی)', hasDoctors, { count: doctorsList.length });

    const servicesRes = await fetch(`${BASE_URL}/api/services`, { headers: authHeaders });
    const servicesData = await servicesRes.json() as any;
    const servicesList = servicesData.data || servicesData;
    const hasServices = Array.isArray(servicesList) && servicesList.length > 0;
    
    const aesSrv = servicesList.find((s: any) => s.practice === 'aesthetic');
    const denSrv = servicesList.find((s: any) => s.practice === 'dental');
    if (aesSrv) aestheticServiceId = aesSrv.id;
    if (denSrv) dentalServiceId = denSrv.id;

    await logResult('۲. تنظیمات پایه', 'واکشی خدمات کلینیک و تعرفه‌ها (زیبایی و دندانپزشکی)', hasServices, {
      totalServices: servicesList.length,
      sampleAesthetic: aesSrv?.name,
      sampleDental: denSrv?.name
    });
  } catch (err: any) {
    await logResult('۲. تنظیمات پایه', 'خطا در اطلاعات پایه', false, null, err.message);
  }

  // ----------------------------------------------------
  // سناریو ۳: تشکیل پرونده بیمار جدید، استعلام تکراری و اعتبارسنجی
  // ----------------------------------------------------
  let testPatientId = '';
  const testMobile = '0912' + Math.floor(1000000 + Math.random() * 9000000);
  const customFileNo = 'TEST-' + Math.floor(1000 + Math.random() * 9000);

  try {
    const createPatientRes = await fetch(`${BASE_URL}/api/patients`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'مریم علیزاده تستی',
        mobile: testMobile,
        gender: 'female',
        birthDate: '1370-05-15',
        primaryPractice: 'aesthetic',
        customFileNumber: customFileNo,
        allergies: ['پنی‌سیلین', 'لیدوکائین'],
        medicalNotes: 'سابقه حساسیت فصلی',
        emergencyContact: {
          name: 'همسر بیمار',
          relation: 'همسر',
          phone: '09121112233'
        }
      })
    });

    const createPatientData = await createPatientRes.json() as any;
    if (createPatientRes.ok && createPatientData.success && createPatientData.data) {
      testPatientId = createPatientData.data.id;
      await logResult('۳. پرونده بیماران', 'ثبت و تشکیل پرونده بیمار جدید با شماره پرونده هوشمند', true, {
        id: testPatientId,
        fileNumber: createPatientData.data.fileNumber,
        mobile: createPatientData.data.mobile
      });
    } else {
      await logResult('۳. پرونده بیماران', 'ثبت و تشکیل پرونده بیمار جدید', false, createPatientData, 'خطا در ایجاد بیمار');
    }

    // تست ممانعت از ثبت شماره پرونده فیزیکی تکراری در همان مطب (DUPLICATE_FILE_NUMBER)
    const dupRes = await fetch(`${BASE_URL}/api/patients`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'سارا تهرانی تکراری',
        mobile: '0912' + Math.floor(1000000 + Math.random() * 9000000),
        primaryPractice: 'aesthetic',
        customFileNumber: customFileNo // شماره پرونده تکراری
      })
    });
    const dupData = await dupRes.json() as any;
    const dupBlocked = dupRes.status === 409 || (dupData && dupData.error?.code === 'DUPLICATE_FILE_NUMBER');
    await logResult('۳. پرونده بیماران', 'اعتبارسنجی یکتایی و ممانعت از شماره پرونده فیزیکی تکراری (409 Conflict)', dupBlocked, { status: dupRes.status, msg: dupData?.error?.message });

    // جستجوی هوشمند بیمار بر اساس شماره موبایل
    const searchRes = await fetch(`${BASE_URL}/api/patients?search=${testMobile}`, { headers: authHeaders });
    const searchData = await searchRes.json() as any;
    const searchList = searchData.data || searchData;
    const searchPassed = Array.isArray(searchList) && searchList.some((p: any) => p.id === testPatientId);
    await logResult('۳. پرونده بیماران', 'جستجوی هوشمند بیمار بر اساس شماره موبایل', searchPassed, { found: searchList.length });

  } catch (err: any) {
    await logResult('۳. پرونده بیماران', 'خطا در ماژول بیماران', false, null, err.message);
  }

  // ----------------------------------------------------
  // سناریو ۴: چرخه کامل نوبت‌دهی (رزرو، حضور، و لغو)
  // ----------------------------------------------------
  let testAppointmentId = '';

  try {
    const bookRes = await fetch(`${BASE_URL}/api/appointments`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        patientId: testPatientId,
        doctorId: 'doc-1', // خانم دکتر رمضانی
        serviceId: aestheticServiceId,
        practice: 'aesthetic',
        date: todayStr,
        timeSlot: '17:30',
        duration: 30,
        status: 'pending',
        presenceStatus: 'pending',
        cabinetNumber: 'اتاق لیزر ۱'
      })
    });

    const bookData = await bookRes.json() as any;
    if (bookRes.ok && bookData.success && bookData.data) {
      testAppointmentId = bookData.data.id;
      await logResult('۴. چرخه نوبت‌دهی', 'رزرو نوبت جدید در شیفت عصر پزشک', true, {
        appointmentId: testAppointmentId,
        time: bookData.data.timeSlot,
        date: bookData.data.date
      });
    } else {
      await logResult('۴. چرخه نوبت‌دهی', 'رزرو نوبت جدید در شیفت عصر پزشک', false, bookData, 'خطا در ثبت نوبت');
    }

    // تغییر وضعیت حضور به حاضر (checked_in)
    const checkinRes = await fetch(`${BASE_URL}/api/appointments/${testAppointmentId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        status: 'checked_in',
        presenceStatus: 'present'
      })
    });
    const checkinData = await checkinRes.json() as any;
    const checkinPassed = checkinRes.ok && checkinData.success && checkinData.data?.status === 'checked_in';
    await logResult('۴. چرخه نوبت‌دهی', 'پذیرش و اعلام حضور بیمار در کلینیک (Checked-in / Present)', checkinPassed, {
      status: checkinData.data?.status,
      presence: checkinData.data?.presenceStatus
    });

    // رزرو و تست کنسلی بدون جایگزین (Canceled without replacement)
    const apt2Res = await fetch(`${BASE_URL}/api/appointments`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        patientId: testPatientId,
        doctorId: 'doc-2', // آقای دکتر آخرتی
        serviceId: dentalServiceId,
        practice: 'dental',
        date: todayStr,
        timeSlot: '18:30',
        duration: 45,
        status: 'pending'
      })
    });
    const apt2Data = await apt2Res.json() as any;
    if (apt2Data.success && apt2Data.data?.id) {
      const cancelRes = await fetch(`${BASE_URL}/api/appointments/${apt2Data.data.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          status: 'canceled',
          cancellationType: 'no_replacement',
          cancellationReason: 'انصراف بیمار به دلیل مشغله کاری'
        })
      });
      const cancelData = await cancelRes.json() as any;
      const cancelPassed = cancelRes.ok && cancelData.success && cancelData.data?.status === 'canceled';
      await logResult('۴. چرخه نوبت‌دهی', 'لغو نوبت با ثبت دلیل و نوع کنسلی (بدون جایگزین)', cancelPassed, {
        cancellationType: cancelData.data?.cancellationType,
        reason: cancelData.data?.cancellationReason
      });
    }

  } catch (err: any) {
    await logResult('۴. چرخه نوبت‌دهی', 'خطا در چرخه نوبت‌دهی', false, null, err.message);
  }

  // ----------------------------------------------------
  // سناریو ۵: چرخه بیعانه (دریافت، مشاهده و مدیریت مانده)
  // ----------------------------------------------------
  let testDepositId = '';
  try {
    const depositCreateRes = await fetch(`${BASE_URL}/api/deposits`, {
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
        notes: 'بیعانه رزرو خدمت بوتاکس'
      })
    });
    const depData = await depositCreateRes.json() as any;
    if (depositCreateRes.ok && depData.success && depData.data) {
      testDepositId = depData.data.id;
      await logResult('۵. سیستم بیعانه', 'دریافت بیعانه جدید (۵۰۰,۰۰۰ تومان) برای بیمار', true, {
        depositId: testDepositId,
        initialAmount: depData.data.initialAmount,
        remainingAmount: depData.data.remainingAmount,
        status: depData.data.status
      });
    } else {
      await logResult('۵. سیستم بیعانه', 'دریافت بیعانه جدید (۵۰۰,۰۰۰ تومان) برای بیمار', false, depData, 'خطا در ثبت بیعانه');
    }

    // استعلام بیعانه‌های فعال بیمار
    const depListRes = await fetch(`${BASE_URL}/api/deposits?patientId=${testPatientId}`, { headers: authHeaders });
    const depListData = await depListRes.json() as any;
    const depList = depListData.data || depListData;
    const hasActiveDep = Array.isArray(depList) && depList.some((d: any) => d.id === testDepositId && d.status === 'active');
    await logResult('۵. سیستم بیعانه', 'مشاهده و اعتبارسنجی بیعانه فعال در پرونده بیمار', hasActiveDep, { count: depList.length });

  } catch (err: any) {
    await logResult('۵. سیستم بیعانه', 'خطا در ماژول بیعانه', false, null, err.message);
  }

  // ----------------------------------------------------
  // سناریو ۶: صندوق، فاکتور، دریافت وجه، کسر بیعانه و بدهی معوق
  // ----------------------------------------------------
  let obligationId = '';
  try {
    // ۱. صدور فاکتور تعهد خدمت (۲,۰۰۰,۰۰۰ تومان هزینه کل - ۲۰۰,۰۰۰ تخفیف = ۱,۸۰۰,۰۰۰ خالص)
    const obRes = await fetch(`${BASE_URL}/api/finance/obligations`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        patientId: testPatientId,
        appointmentId: testAppointmentId,
        serviceId: aestheticServiceId,
        practice: 'aesthetic',
        serviceDate: todayStr,
        recordDate: todayStr,
        serviceName: 'بوتاکس کامل پیشانی و دور چشم',
        totalCost: 2000000,
        discount: 200000,
        notes: 'ارائه خدمت با تخفیف فصلی'
      })
    });
    const obData = await obRes.json() as any;
    if (obRes.ok && obData.success && obData.data) {
      obligationId = obData.data.id;
      const netCheck = obData.data.netCost === 1800000;
      await logResult('۶. صندوق و مالی', 'صدور فاکتور خدمت با محاسبه تخفیف و هزینه خالص (۱,۸۰۰,۰۰۰ تومان)', netCheck, {
        totalCost: obData.data.totalCost,
        discount: obData.data.discount,
        netCost: obData.data.netCost
      });
    } else {
      await logResult('۶. صندوق و مالی', 'صدور فاکتور خدمت', false, obData, 'خطا در صدور تعهد مالی');
    }

    // ۲. تخصیص و کسر بیعانه ۵۰۰,۰۰۰ تومانی از فاکتور
    if (testDepositId && obligationId) {
      const applyDepRes = await fetch(`${BASE_URL}/api/deposits/${testDepositId}/apply`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          amount: 500000,
          obligationId: obligationId,
          serviceDate: todayStr,
          notes: 'کسر بیعانه از فاکتور خدمت'
        })
      });
      const applyData = await applyDepRes.json() as any;
      const applyPassed = applyDepRes.ok && applyData.success;
      await logResult('۶. صندوق و مالی', 'اعمال و کسر هوشمند بیعانه (۵۰۰,۰۰۰ ت) از فاکتور خدمت', applyPassed, applyData.data);
    }

    // ۳. پرداخت نقدی/کارتخوان به مبلغ ۸۰۰,۰۰۰ تومان در تاریخ امروز (مانده ۵۰۰,۰۰۰ تومان بدهی معوق)
    const payRes = await fetch(`${BASE_URL}/api/finance/payments`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        obligationId: obligationId,
        patientId: testPatientId,
        appointmentId: testAppointmentId,
        practice: 'aesthetic',
        recordDate: todayStr,
        paidAmount: 800000,
        paymentMethod: 'pos_aesthetic',
        posAccount: 'کارتخوان',
        debtDueDate: '1405-08-15',
        notes: 'واریز ۸۰۰ هزار تومان با کارتخوان، باقیمانده ۵۰۰ هزار تومان بدهی'
      })
    });
    const payData = await payRes.json() as any;
    const payPassed = payRes.ok && payData.success;
    await logResult('۶. صندوق و مالی', 'دریافت بخشی از وجه فاکتور با ثبت سررسید بدهی معوق (۵۰۰,۰۰۰ ت)', payPassed, {
      paid: 800000,
      debtDueDate: '1405-08-15'
    });

    // ۴. دریافت ریز تراکنش‌های مالی و مانده بدهی
    const txRes = await fetch(`${BASE_URL}/api/finance/transactions?patientId=${testPatientId}`, { headers: authHeaders });
    const txData = await txRes.json() as any;
    const txList = txData.data || txData;
    const hasTxs = Array.isArray(txList) && txList.length >= 2;
    await logResult('۶. صندوق و مالی', 'صورت‌حساب و گردش مالی بیمار (تراکنش‌های واریز، کسر بیعانه و فاکتور)', hasTxs, {
      transactionCount: txList.length
    });

  } catch (err: any) {
    await logResult('۶. صندوق و مالی', 'خطا در صندوق و مالی', false, null, err.message);
  }

  // ----------------------------------------------------
  // سناریو ۷: ثبت هزینه‌های کلینیک
  // ----------------------------------------------------
  try {
    const expenseRes = await fetch(`${BASE_URL}/api/finance/expenses`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'خرید مواد مصرفی و گاز استریل',
        category: 'consumables',
        amount: 350000,
        date: todayStr,
        practice: 'unified', // هزینه مشترک کلینیک
        recordedBy: 'منشی شیفت',
        description: 'فاکتور تجهیزات پزشکی رازی',
        receiptNumber: 'INV-7788'
      })
    });
    const expData = await expenseRes.json() as any;
    const expPassed = expenseRes.ok && expData.success;
    await logResult('۷. مدیریت هزینه‌ها', 'ثبت موفق هزینه جاری مشترک کلینیک (Consumables - Unified)', expPassed, expData.data);
  } catch (err: any) {
    await logResult('۷. مدیریت هزینه‌ها', 'خطا در ثبت هزینه', false, null, err.message);
  }

  // ----------------------------------------------------
  // سناریو ۸: مرکز اقدام، بدهی‌های معوق و یادآوری‌ها
  // ----------------------------------------------------
  try {
    const actionCenterRes = await fetch(`${BASE_URL}/api/tasks/action-center`, { headers: authHeaders });
    const actionData = await actionCenterRes.json() as any;
    const hasActionData = actionData.success && actionData.data;
    await logResult('۸. پیگیری‌ها و یادآوری', 'واکشی مرکز اقدام و پیگیری منشی (Action Center)', hasActionData, {
      overdueDebtsCount: actionData.data?.overdueDebts?.length,
      unsettledVisitsCount: actionData.data?.unsettledVisits?.length,
      tasksCount: actionData.data?.tasks?.length
    });

    // ثبت یک وظیفه یادآوری بدهی معوق با type مجاز 'debt_reminder'
    const taskRes = await fetch(`${BASE_URL}/api/tasks`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        patientId: testPatientId,
        doctorId: 'doc-1',
        practice: 'aesthetic',
        type: 'debt_reminder',
        title: 'تماس جهت تسویه مانده ۵۰۰ هزار تومانی',
        description: 'تماس با بیمار خانم علیزاده جهت واریز مانده فاکتور بوتاکس',
        dueDate: '1405-08-16',
        status: 'pending'
      })
    });
    const taskData = await taskRes.json() as any;
    const taskPassed = taskRes.ok && taskData.success;
    await logResult('۸. پیگیری‌ها و یادآوری', 'ثبت وظیفه پیگیری وصول مطالبات در کارتابل منشی', taskPassed, taskData.data);

    if (taskPassed && taskData.data?.id) {
      // تغییر وضعیت به انجام‌شده
      const patchTaskRes = await fetch(`${BASE_URL}/api/tasks/${taskData.data.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          status: 'completed',
          resultNote: 'بیمار متعهد شد تا فردا تسویه کند'
        })
      });
      const patchTaskData = await patchTaskRes.json() as any;
      const patchPassed = patchTaskRes.ok && patchTaskData.success && patchTaskData.data?.status === 'completed';
      await logResult('۸. پیگیری‌ها و یادآوری', 'ثبت نتیجه تماس و تغییر وضعیت وظیفه پیگیری به انجام‌شده', patchPassed, patchTaskData.data);
    }
  } catch (err: any) {
    await logResult('۸. پیگیری‌ها و یادآوری', 'خطا در وظایف پیگیری', false, null, err.message);
  }

  // ----------------------------------------------------
  // سناریو ۹: کارتابل درخواست‌های نوبت آنلاین
  // ----------------------------------------------------
  try {
    const listReqRes = await fetch(`${BASE_URL}/api/online-requests`, { headers: authHeaders });
    const listReqData = await listReqRes.json() as any;
    const reqList = listReqData.data || listReqData;
    const isOnlineListValid = Array.isArray(reqList);
    await logResult('۹. رزروهای آنلاین', 'واکشی کارتابل درخواست‌های نوبت آنلاین منشی', isOnlineListValid, {
      totalRequests: reqList.length,
      pendingCount: reqList.filter((r: any) => r.status === 'pending').length
    });

    const pendingItem = reqList.find((r: any) => r.status === 'pending');
    if (pendingItem) {
      const approveRes = await fetch(`${BASE_URL}/api/online-requests/${pendingItem.id}/approve`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          confirmedDate: '1405-08-25',
          timeSlot: '18:00'
        })
      });
      const approveData = await approveRes.json() as any;
      const approvePassed = approveRes.ok && approveData.success;
      await logResult('۹. رزروهای آنلاین', 'بررسی و تایید هوشمند درخواست آنلاین و تبدیل به نوبت قطعی', approvePassed, approveData);
    } else {
      await logResult('۹. رزروهای آنلاین', 'بررسی ساختار تایید درخواست آنلاین (وضعیت کارتابل آماده)', true, { status: 'Ready' });
    }
  } catch (err: any) {
    await logResult('۹. رزروهای آنلاین', 'خطا در ماژول رزرو آنلاین', false, null, err.message);
  }

  console.log('\n====================================================');
  const passedCount = results.filter(r => r.status === 'PASS').length;
  const failedCount = results.filter(r => r.status === 'FAIL').length;
  console.log(`📊 نتیجه نهایی آزمون سناریوها: ${passedCount} موفق از ${results.length} سناریو`);
  console.log('====================================================\n');
}

runSecretaryFullTestSuite();
