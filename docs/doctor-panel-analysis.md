# مستند تحلیل جامع معماری و مدل‌های داده برای توسعهٔ پنل مدیریتی پزشکان
**تاریخ تحلیل:** آبان ۱۴۰۵ / October 2026  
**نسخه:** ۱.۰.۰  
**مخزن:** `refrenc` (سامانه مدیریت یکپارچه کلینیک تخصصی زیبایی و دندانپزشکی)

---

## ۱. معرفی و اهداف تحلیل

این مستند بر اساس بررسی موشکافانهٔ کدهای واقعی، اسکیمای دیتابیس لایو (`clinic-live-backup.db`)، مایگریشن‌ها، روت‌های Fastify، رابط کاربری React و منطق تجاری پنل منشی موجود تدوین شده است.
هدف این مستند، تضمین این است که توسعهٔ **پنل مدیریتی پزشکان** کاملاً همخوان، سازگار و یکپارچه با ساختار واقعی سامانه باشد و از ایجاد مدل‌های فرضی، دیتابیس‌های موازی یا بازنویسی بخش‌های فعال جلوگیری کند.

---

## ۲. خلاصه وضعیت محیط و آمار داده‌های واقعی لوکال

سامانه با دیتابیس SQLite فعال (`data/clinic-live-backup.db`) با مد WAL و کلیدهای خارجی فعال کار می‌کند.
بررسی شمارش رکوردهای دیتابیس زنده نشان داد:
- **بیماران (`patients`):** ۳,۳۶۲ رکورد واقعی
- **عضویت مطب‌ها (`patient_practice_memberships`):** ۳,۳۶۳ رکورد واقعی
- **پزشکان (`doctors`):** ۲ پزشک واقعی
- **برنامه کاری پزشکان (`doctor_schedules`):** ۱۴ رکورد (۷ روز هفته برای هر پزشک)
- **خدمات درمانی و زیبایی (`services`):** ۷۰ خدمت تعریف‌شده و قیمت‌گذاری‌شده
- **نوبت‌ها (`appointments`):** ۱۴ نوبت در جریان
- **حساب‌های بانکی و پوز (`payment_accounts`):** ۱۴ حساب ثبت‌شده به تفکیک مطب‌ها
- **تنظیمات کلینیک (`clinic_settings`):** شیفت‌های کاری کلینیک و دسته‌بندی‌های هزینه

### پزشکان فعال در سامانه:
۱. **خانم دکتر فهیمه رمضانی** (`id: 'doc-1'`):
   - تخصص: متخصص داخلی و زیبایی
   - حوزه کاری: `aesthetic` (مطب ۱ - پوست، زیبایی و لیزر)
   - رنگ تم سازمانی: `indigo`
۲. **آقای دکتر مجتبی آخرتی** (`id: 'doc-2'`):
   - تخصص: جراح و دندانپزشک
   - حوزه کاری: `dental` (مطب ۲ - دندانپزشکی)
   - رنگ تم سازمانی: `teal`

این دو پزشک شرکای کلینیک هستند و پنل مدیریتی جدید، یک پنل مدیریتی مشترک با امکان مشاهده دید کلان (کلینیک یکپارچه) و تفکیک اختصاصی هر پزشک خواهد بود.

---

## ۳. مدل‌های دادهٔ موجود و فیلدهای واقعی

### ۳.۱. مدل پزشکان (`doctors` و `doctor_schedules`)
- **جدول `doctors`**:
  - `id` (TEXT, PK): شناسه یکتا (`doc-1`, `doc-2`)
  - `name` (TEXT): نام و نام خانوادگی پزشک
  - `specialty` (TEXT): تخصص و عنوان
  - `practice` (TEXT): حوزه مطب (`aesthetic` | `dental`)
  - `phone` (TEXT): شماره موبایل پزشک
  - `avatar` (TEXT): تصویر پرتره
  - `working_hours` (TEXT): شرح ساعات کاری
  - `color` (TEXT): کد رنگ شاخص در تقویم
- **جدول `doctor_schedules`**:
  - `id` (INTEGER, PK AutoIncrement)
  - `doctor_id` (TEXT, FK -> doctors.id)
  - `day` (TEXT): نام روز هفته به فارسی ('شنبه' تا 'جمعه')
  - `morning_active` (BOOLEAN): فعال بودن در شیفت صبح
  - `evening_active` (BOOLEAN): فعال بودن در شیفت عصر

### ۳.۲. مدل بیماران و پرونده‌ها (`patients` و `patient_practice_memberships`)
- **جدول `patients`**:
  - `id` (TEXT, PK): شناسه تولیدی سامانه (مانند `pat-1792206888336-2`)
  - `file_number` (TEXT): شماره پرونده سیستمی کلینیک (مانند `CL-1001`)
  - `national_id` (TEXT, Nullable): کدملی بیمار
  - `name` (TEXT): نام و نام خانوادگی بیمار
  - `mobile` (TEXT): شماره همراه اصلی (استانداردسازی‌شده با ارقام انگلیسی در دیتابیس)
  - `gender` (TEXT): جنسیت (`female` | `male`)
  - `birth_date` (TEXT): تاریخ تولد جلالی (`YYYY-MM-DD`)
  - `primary_practice` (TEXT): مطب اصلی رجوع (`aesthetic` | `dental`)
  - `allergies` (TEXT JSON Array): حساسیت‌های دارویی
  - `medical_notes` (TEXT): سوابق پزشکی
  - `emergency_contact` (TEXT JSON): اطلاعات تماس اضطراری
  - `profile_status` (TEXT): وضعیت پرونده (`completed` | `incomplete`)
  - `created_at` (TEXT): تاریخ تشکیل پرونده به فرمت جلالی استاندارد (`YYYY-MM-DD`)
- **جدول `patient_practice_memberships`**:
  - `patient_id` (TEXT, FK -> patients.id)
  - `practice` (TEXT): مطب (`aesthetic` | `dental`)
  - `physical_file_number` (TEXT): شماره پرونده فیزیکی و بایگانی در مطب
  - `joined_at` (TEXT): تاریخ عضویت مطب (جلالی `YYYY-MM-DD`)
  - `phone` (TEXT, Nullable): شماره تلفن اختصاصی در این مطب

### ۳.۳. مدل خدمات کلینیک (`services`)
- **جدول `services`**:
  - `id` (TEXT, PK): شناسه خدمت
  - `name` (TEXT): عنوان خدمت (مثلاً "بوتاکس کامل صورت"، "مشاوره"، "معاینه"، "جرم‌گیری")
  - `code` (TEXT, Unique): کد خدمت (مانند `AES-101`)
  - `practice` (TEXT): مطب ارائه‌دهنده (`aesthetic` | `dental`)
  - `price` (INTEGER): قیمت پیش‌فرض به **تومان**
  - `duration` (INTEGER): مدت زمان استاندارد نوبت به دقیقه
  - `default_payment_term_days` (INTEGER): مهلت پیش‌فرض تسویه بدهی به روز
  - `active` (BOOLEAN): وضعیت فعال/غیرفعال

### ۳.۴. مدل نوبت‌دهی (`appointments`)
- **جدول `appointments`**:
  - `id` (TEXT, PK): شناسه نوبت
  - `patient_id` (TEXT, FK -> patients.id)
  - `doctor_id` (TEXT, FK -> doctors.id)
  - `service_id` (TEXT, FK -> services.id)
  - `practice` (TEXT): حوزه (`aesthetic` | `dental`)
  - `date` (TEXT): تاریخ جلالی به فرمت استاندارد `YYYY-MM-DD` (با ارقام انگلیسی)
  - `time_slot` (TEXT): ساعت نوبت (مثلاً `17:30`)
  - `duration` (INTEGER): مدت زمان به دقیقه
  - `status` (TEXT): وضعیت (`pending` | `checked_in` | `completed` | `canceled` | `rescheduled` | `unsettled`)
  - `presence_status` (TEXT): وضعیت حضور (`present` | `absent` | `pending`)
  - `cabinet_number` (TEXT): شماره اتاق یا یونیت
  - `cancellation_reason` / `cancellation_type` / `canceled_at`: اطلاعات لغو و کنسلی

### ۳.۵. مدل تعهدات مالی و دریافت‌ها (`financial_obligations` و `payment_receipts`)
- **جدول `financial_obligations`** (رویداد ارائه خدمت و بدهی ایجادشده):
  - `id` (TEXT, PK): شناسه یکتای تعهد (مانند `ob-...`)
  - `patient_id` (TEXT, FK -> patients.id)
  - `appointment_id` (TEXT, FK -> appointments.id)
  - `service_id` (TEXT, FK -> services.id)
  - `practice` (TEXT): مطب (`aesthetic` | `dental`)
  - `service_date` (TEXT): تاریخ انجام خدمت (جلالی `YYYY-MM-DD`)
  - `record_date` (TEXT): تاریخ ثبت حسابداری (جلالی `YYYY-MM-DD`)
  - `service_name` (TEXT): عنوان خدمت انجام‌شده
  - `total_cost` (INTEGER): هزینه کل به **تومان**
  - `discount` (INTEGER): تخفیف به **تومان**
  - `net_cost` (INTEGER): خالص هزینه (`total_cost - discount`)
  - `due_date` (TEXT, Nullable): تاریخ سررسید قسط یا باقیمانده به جلالی
  - `notes` (TEXT): توضیحات
- **جدول `payment_receipts`** (رویداد جریان نقد و دریافت پول):
  - `id` (TEXT, PK): شناسه رسید دریافت وجه
  - `obligation_id` (TEXT, FK -> financial_obligations.id, Nullable)
  - `patient_id` (TEXT, FK -> patients.id)
  - `appointment_id` (TEXT, FK -> appointments.id, Nullable)
  - `practice` (TEXT): مطب (`aesthetic` | `dental`)
  - `record_date` (TEXT): تاریخ واریز (جلالی `YYYY-MM-DD`)
  - `service_date` (TEXT, Nullable): تاریخ خدمت مربوطه
  - `paid_amount` (INTEGER): مبلغ واریز شده به **تومان**
  - `payment_method` (TEXT): روش پرداخت (`cash` | `pos_aesthetic` | `pos_dental` | `card_transfer`)
  - `payment_account_id` (TEXT, FK -> payment_accounts.id)
  - `pos_account` (TEXT): نام و عنوان حساب بانکی/پوز
  - `timestamp` (TEXT): ساعت پرداخت
  - `debt_due_date` (TEXT, Nullable): سررسید تعیین‌شده برای مانده بدهی
  - `receipt_type` (TEXT): نوع رسید (`normal` | `deposit` | `refund` | `deposit_allocation`)
  - `deposit_id` (TEXT, Nullable): پیوند با بیعانه

### ۳.۶. مدل بیعانه‌ها (`deposits`)
- **جدول `deposits`**:
  - `id` (TEXT, PK)
  - `patient_id` (TEXT, FK -> patients.id)
  - `practice` (TEXT): `aesthetic` | `dental`
  - `service_id` (TEXT, FK -> services.id, Nullable)
  - `appointment_id` (TEXT, FK -> appointments.id, Nullable)
  - `initial_amount` (INTEGER): مبلغ اولیه بیعانه (تومان)
  - `remaining_amount` (INTEGER): مانده مصرف‌نشده بیعانه (تومان)
  - `status` (TEXT): `active` | `applied` | `refunded` | `partially_applied` | `partially_refunded`
  - `payment_method` / `payment_account_id` / `pos_account` / `payment_date`
  - `history` (TEXT JSON Array): لاگ‌های تراکنش بیعانه

### ۳.۷. مدل هزینه‌های کلینیک (`expenses`)
- **جدول `expenses`**:
  - `id` (TEXT, PK)
  - `title` (TEXT): عنوان هزینه
  - `category` (TEXT): شناسه دسته هزینه (`consumables`, `rent`, `salaries`, `equipment`, `utilities`, `other`)
  - `amount` (INTEGER): مبلغ هزینه به **تومان**
  - `date` (TEXT): تاریخ جلالی (`YYYY-MM-DD`)
  - `practice` (TEXT): تفکیک مطب (`aesthetic` | `dental` | `unified`)
    - نکته مهم: `unified` نشان‌دهنده هزینه‌های مشترک کلینیک است!
  - `recorded_by` (TEXT): ثبت‌کننده
  - `description` (TEXT): توضیحات
  - `receipt_number` (TEXT): شماره فاکتور یا سند

### ۳.۸. مدل حساب‌های بانکی و پوز (`payment_accounts`)
- **جدول `payment_accounts`**:
  - `id` (TEXT, PK)
  - `name` (TEXT): عنوان حساب یا پوز
  - `practice` (TEXT): مطب (`aesthetic` | `dental`)

---

## ۴. بررسی جریان و محاسبات مالی فعلی

۱. **واحد پول:** کاملاً یکدست و **تومان** است. هیچ تبدیل ریالی در دیتابیس صورت نگرفته و مبالغ مستقیماً به تومان ذخیره و واکشی می‌شوند.
۲. **تاریخ‌ها:** کلیه تاریخ‌ها در دیتابیس به صورت رشته جلالی استاندارد `YYYY-MM-DD` (با ارقام انگلیسی برای امکان مقایسه الفبایی سریع `<` و `>`) ذخیره شده‌اند و در لایه نمایش با توابع `persianUtils` با ارقام فارسی نمایش می‌یابند.
۳. **تفکیک جریان نقدی و بدهی:**
   - درآمد نقدی محقق‌شده: بر اساس مجموع مبالغ واقعی ثبت‌شده در `payment_receipts` (با نوع normal و deposit).
   - تعهد/فروش تعهدی: در `financial_obligations` با مجموع `net_cost`.
   - مانده بدهی تسویه‌نشده: مازاد `net_cost` نسبت به مجموع `paid_amount` های مرتبط.
   - مانده حساب بیمار: فرمول کلی `مجموع واریزی‌ها - مجموع هزینه‌های خدمات`.
۴. **تفکیک هزینه‌ها:**
   - هزینه مطب ۱ (خانم دکتر): `practice = 'aesthetic'`
   - هزینه مطب ۲ (آقای دکتر): `practice = 'dental'`
   - هزینه مشترک مطب: `practice = 'unified'` (قابل تسهیم ۵۰-۵۰ یا نمایش در ردیف مجزا)

---

## ۵. تحلیل امکانات مفقود و نیازمندی‌های پنل مدیریتی پزشکان

بر اساس مفاد درخواست، بخش‌های زیر در سامانه فعلی وجود ندارند و باید به صورت سازگار و مکمل اضافه شوند:

### ۵.۱. چک‌ها، اقساط، بدهی‌ها و تعهدات کلینیک (`commercial_commitments`)
- **وضعیت فعلی:** بدهی بیماران به کلینیک در `financial_obligations` مدیریت می‌شود، اما تعهدات صادره یا واردهٔ کلینیک (چک‌های صادره به تأمین‌کنندگان، اقساط وام/دستگاه، چک‌های دریافتی از بیماران، بدهی‌های آتی به شرکت‌های دارویی/مواد مصرفی) جدول مجزا ندارد.
- **راهکار سازگار:** ایجاد جدول `clinic_commitments` (یا `commercial_commitments`) با فیلدهای:
  - `id`: شناسه یکتا
  - `title`: عنوان تعهد (مثلاً "چک شرکت تجهیزات دندانپزشکی آریا"، "قسط دستگاه لیزر")
  - `type`: نوع (`check_payable` چک پرداختی | `check_receivable` چک دریافتی | `installment` قسط | `debt` بدهی تجاری/حساب باز)
  - `amount`: مبلغ به تومان
  - `counterparty`: شخص، پزشک یا شرکت طرف حساب
  - `practice`: حوزه مطب (`aesthetic` | `dental` | `unified`)
  - `doctor_id`: پزشک مرتبط یا `null` در صورت مشترک بودن
  - `due_date`: تاریخ سررسید جلالی (`YYYY-MM-DD`)
  - `status`: وضعیت (`pending` در انتظار سررسید | `paid` پرداخت/وصول‌شده | `overdue` معوق/سررسیدگذشته | `bounced` برگشتی)
  - `paid_date`: تاریخ پرداخت
  - `payment_account_id` / `pos_account`: حساب مبدا/مقصد در صورت پرداخت
  - `notes`: توضیحات و شماره چک/صیاد
  - `created_at`: تاریخ ثبت

### ۵.۲. انبارداری ساده کلینیک (`inventory`)
- **وضعیت فعلی:** هیچ مدل انباری در سیستم وجود ندارد. هزینه‌ها صرفاً در دسته `consumables` ثبت می‌شوند.
- **راهکار سازگار:** ایجاد دو جدول سبک و کارآمد:
  - جدول اقلام کالا `inventory_items`:
    - `id`, `name`, `category` (دسته‌بندی، مثلاً "ژل و بوتاکس"، "مواد دندانپزشکی"، "لوازم بهداشتی"), `current_stock`, `unit` (عدد، ویال، سرنگ، بسته), `min_stock_alert`, `practice` ('aesthetic' | 'dental' | 'unified'), `unit_cost`, `active`.
  - جدول گردش انبار `inventory_transactions`:
    - `id`, `item_id`, `type` (`in_purchase` ورود از خرید | `out_consumption` مصرف در مطب | `adjustment` اصلاح موجودی), `quantity`, `unit_price`, `total_price`, `date` (جلالی), `recorded_by`, `expense_id` (اختیاری جهت پیوند با ثبت هزینه بدون دوباره‌شماری), `notes`.

### ۵.۳. گزارش تبدیل مشاوره به رزرو و پیگیری بیماران جدید (`consultation_conversion`)
- **وضعیت فعلی:** خدمات "مشاوره" (`srv-1790525125683`) و "معاینه" (`srv-1791902523091`) در دیتابیس وجود دارند و تاریخ ثبت پرونده نیز در `patients.created_at` ذخیره می‌شود. اما API و نمای تجمیعی تحلیلی نرخ تبدیل پیاده‌سازی نشده است.
- **راهکار سازگار:** افزودن روت تحلیلی `/api/doctor/analytics/consultation-conversion` که در یک بازه زمانی معین (با پنجره پیش‌فرض ۳۰ روزه) موارد زیر را بدون دوباره‌شماری گزارش دهد:
  - تعداد پرونده‌های جدید تشکیل‌شده
  - تعداد بیماران جدید دارای نوبت مشاوره یا معاینه
  - تعداد بیمارانی که پس از مشاوره، نوبت خدمت درمانی رزرو کرده‌اند
  - نرخ تبدیل (Conversion Rate %)
  - خدمات رزروشده به تفکیک (ژل، بوتاکس، عصب‌کشی، کامپوزیت و...)
  - تفکیک وضعیت (انجام‌شده، لغوشده، نامشخص/در جریان)

### ۵.۴. گزارش مالی ماتریسی ماهانه مشابه اکسل
- ساختاری جامع برای مشاهده و فیلتر درآمدها و هزینه‌ها به تفکیک ماه‌های سال جلالی، تفکیک درآمد دو پزشک، هزینه‌های اختصاصی هر پزشک، هزینه‌های مشترک، و محاسبه مانده خالص ماهانه و انباشته.

---

## ۶. معماری مسیرها و رابط کاربری پنل پزشکان (`/doctor`)

برای رعایت دقیق دستورالعمل:
- پنل منشی بدون دستکاری ساختار اصلی خود در مسیر پیش‌فرض باقی می‌ماند.
- یک ماژول مجزای رابط کاربری با پیشوند مسیر `/doctor` طراحی و سوار می‌شود.
- در سایدبار و تاپ‌بار، امکان جابجایی بین پنل عملیاتی منشی و پنل مدیریتی پزشکان برای کاربران با نقش مجاز یا سوئیچ سریع فراهم می‌شود.
- کاربران پزشک در پنل پزشک، داشبورد اختصاصی، فیلترهای زمانی هوشمند (امروز، این هفته، این ماه، ماه گذشته، سال جاری، بازه دلخواه)، تفکیک پزشکان (همه کلینیک، خانم دکتر فهیمه رمضانی، آقای دکتر مجتبی آخرتی) را در اختیار خواهند داشت.

زیرصفحات پنل پزشک:
۱. `/doctor/dashboard` - داشبورد شاخص‌های کلیدی، عملکرد مالی، نمودارها و هشدارهای سریع
۲. `/doctor/finance` - گزارش ماتریسی ماهانه درآمد و هزینه، گردش حساب‌ها و سود خالص
۳. `/doctor/commitments` - مدیریت تعهدات مالی، چک‌ها، اقساط، بدهی‌ها و سررسیدها با اعلان‌های داخلی
۴. `/doctor/conversions` - تحلیل بیماران جدید و نرخ تبدیل مشاوره به رزرو خدمات
۵. `/doctor/inventory` - انبارداری ساده، مدیریت موجودی، ورود/خروج کالا و هشدار کمبود
۶. `/doctor/settings` - تنظیمات دسته‌بندی‌های مالی، زیردسته‌ها، حساب‌ها و کالاهای انبار

---

## ۷. برنامه اقدام گام‌به‌گام پیاده‌سازی

- [x] **گام ۱:** بررسی کامل مخزن، ساختار فایل‌ها، دیتابیس لایو و شمارش داده‌ها
- [x] **گام ۲:** تدوین و ایجاد مستند تحلیل جامع معماری (`docs/doctor-panel-analysis.md`)
- [ ] **گام ۳:** ایجاد مدل‌ها و جداول سازگار برای تعهدات تجاری (`clinic_commitments`) و انبار (`inventory_items`, `inventory_transactions`) در بک‌اند با اجرای ایمن بدون شکستن داده‌های قبلی
- [ ] **گام ۴:** پیاده‌سازی APIهای بک‌اند پزشک:
  - روت تعهدات و چک‌ها (`/api/commitments`)
  - روت انبارداری (`/api/inventory`)
  - روت تحلیل‌های مدیریتی و نرخ تبدیل مشاوره (`/api/doctor/analytics`)
  - روت گزارش مالی ماتریسی ماهانه (`/api/doctor/financial-report`)
- [ ] **گام ۵:** پیاده‌سازی سرویس‌های کلاینت در `src/services/api/`
- [ ] **گام ۶:** پیاده‌سازی صفحات و کامپوننت‌های پنل مدیریتی پزشک در فرانت‌اند با طراحی بسیار شکیل، راست‌چین، واکنش‌گرا و مطابق اصول Modern Web
- [ ] **گام ۷:** تست یکپارچگی، بررسی اجرای پنل منشی، اجرای بیلد و تأیید صحت عملکرد
