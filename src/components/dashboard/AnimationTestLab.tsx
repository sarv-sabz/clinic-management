import React, { useState } from 'react';
import {
  Sparkles,
  Check,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Sliders,
  Layers,
  Zap,
  Activity,
  Flame,
  Calendar
} from 'lucide-react';

export const AnimationTestLab: React.FC = () => {
  // Interactive test states
  const [activeTab, setActiveTab] = useState<'all' | 'loaders' | 'accordion' | 'buttons' | 'cards'>('all');
  const [isAccordionOpen1, setIsAccordionOpen1] = useState(true);
  const [isAccordionOpen2, setIsAccordionOpen2] = useState(false);
  const [isAccordionOpen3, setIsAccordionOpen3] = useState(false);
  
  // Button interactive states
  const [buttonLoading, setButtonLoading] = useState(false);
  const [buttonSuccess, setButtonSuccess] = useState(false);
  const [pressCount, setPressCount] = useState(0);

  // Speed factor (1 = normal, 2 = slow motion)
  const [speedSlow, setSpeedSlow] = useState(false);

  const handleSimulateSubmit = () => {
    if (buttonLoading) return;
    setButtonLoading(true);
    setButtonSuccess(false);
    setTimeout(() => {
      setButtonLoading(false);
      setButtonSuccess(true);
      setTimeout(() => setButtonSuccess(false), 2500);
    }, speedSlow ? 3500 : 1500);
  };

  const durationMult = speedSlow ? 2.5 : 1;

  return (
    <div className="space-y-6 pb-12 font-vazirmatn text-slate-800">
      
      {/* Top Banner & Control Bar */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #311042 100%)',
          border: '1px solid #334155',
          boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.4)'
        }}
        className="p-6 rounded-3xl text-white space-y-4"
      >
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-pink-500/20 text-pink-400 border border-pink-500/30">
                <Sparkles className="w-5 h-5 animate-pulse" />
              </span>
              <h2 className="text-lg font-black tracking-tight">آزمایشگاه جامع انیمیشن‌ها، ترنزیشن‌ها و جلوه‌های حرکتی</h2>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              کاتالوگ تست زندهٔ انواع انیمیشن‌های لودینگ، رادارهای Ping، کشویی‌های آکاردئون و فیدبک‌های کلیک منشی با کدهای استاندارد HEX
            </p>
          </div>

          {/* Speed Toggle */}
          <div className="flex items-center gap-2 bg-slate-800/80 p-1.5 rounded-2xl border border-slate-700">
            <span className="text-xs font-bold px-2 text-slate-300">سرعت نمایش:</span>
            <button
              onClick={() => setSpeedSlow(false)}
              style={!speedSlow ? { backgroundColor: '#4f46e5', color: '#ffffff' } : { color: '#94a3b8' }}
              className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              عادی (۱x)
            </button>
            <button
              onClick={() => setSpeedSlow(true)}
              style={speedSlow ? { backgroundColor: '#ec4899', color: '#ffffff' } : { color: '#94a3b8' }}
              className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>حرکت آهسته (Slow-mo)</span>
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
          {[
            { id: 'all', label: 'همه افکت‌ها' },
            { id: 'loaders', label: '۱. لودینگ و رادارها' },
            { id: 'accordion', label: '۲. آکاردئون و باز شدن کشویی' },
            { id: 'buttons', label: '۳. دکمه‌ها و فیدبک کلیک' },
            { id: 'cards', label: '۴. کارت‌ها و ریویل (Reveal)' }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              style={
                activeTab === t.id
                  ? { backgroundColor: '#ffffff', color: '#0f172a', fontWeight: 'bold' }
                  : { backgroundColor: 'rgba(255,255,255,0.08)', color: '#cbd5e1' }
              }
              className="px-3 py-1.5 rounded-xl text-xs transition-colors cursor-pointer"
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ============================================================== */}
      {/* SECTION 1: LOADERS & RADARS */}
      {/* ============================================================== */}
      {(activeTab === 'all' || activeTab === 'loaders') && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs">
                ۱
              </div>
              <h3 className="text-sm font-black text-slate-800">لودینگ‌ها، اسپینرها و رادار پالسینگ (Ping)</h3>
            </div>
            <span className="text-[11px] text-slate-400">کدهای HEX بدون وابستگی به OKLCH</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            {/* Loader A: Multi-ring Ping Radar */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center text-center space-y-3 min-h-[160px]">
              <span className="text-xs font-bold text-slate-700">رادار پالس چند لایه (Ping)</span>
              <div className="relative flex items-center justify-center w-12 h-12">
                <span
                  style={{
                    backgroundColor: '#4f46e5',
                    animationDuration: `${1.2 * durationMult}s`
                  }}
                  className="absolute inline-flex h-10 w-10 rounded-full opacity-75 animate-ping"
                />
                <span
                  style={{
                    backgroundColor: '#818cf8',
                    animationDuration: `${1.8 * durationMult}s`
                  }}
                  className="absolute inline-flex h-8 w-8 rounded-full opacity-60 animate-ping"
                />
                <span
                  style={{ backgroundColor: '#312e81' }}
                  className="relative inline-flex rounded-full h-4 w-4 shadow-sm"
                />
              </div>
              <span className="text-[10px] text-slate-500">مناسب نشان دادن وضعیت در حال دریافت داده</span>
            </div>

            {/* Loader B: Amber Orange Radar (برای نوبت بار اول) */}
            <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/50 flex flex-col items-center justify-center text-center space-y-3 min-h-[160px]">
              <span className="text-xs font-bold text-amber-900">رادار کهربایی (مراجع بار اول)</span>
              <div className="relative flex items-center justify-center w-12 h-12">
                <span
                  style={{
                    backgroundColor: '#f59e0b',
                    animationDuration: `${1.1 * durationMult}s`
                  }}
                  className="absolute inline-flex h-10 w-10 rounded-full opacity-75 animate-ping"
                />
                <span
                  style={{ backgroundColor: '#d97706' }}
                  className="relative inline-flex rounded-full h-4 w-4 shadow-sm"
                />
              </div>
              <span className="text-[10px] text-amber-700 font-medium">مشابه آیکون نوبت بار اول</span>
            </div>

            {/* Loader C: Classic Spinner with HEX Gradient */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center text-center space-y-3 min-h-[160px]">
              <span className="text-xs font-bold text-slate-700">اسپینر چرخان هموار (Smooth Spin)</span>
              <Loader2
                style={{
                  color: '#4f46e5',
                  animationDuration: `${0.8 * durationMult}s`
                }}
                className="w-8 h-8 animate-spin"
              />
              <span className="text-[10px] text-slate-500">حالت پردازش سبک و سریع</span>
            </div>

            {/* Loader D: Pulsing Dots */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center text-center space-y-3 min-h-[160px]">
              <span className="text-xs font-bold text-slate-700">سه‌نقطه ضربان‌دار (Pulse Dots)</span>
              <div className="flex items-center gap-1.5 py-3">
                <span
                  style={{
                    backgroundColor: '#0284c7',
                    animationDuration: `${1 * durationMult}s`,
                    animationDelay: '0s'
                  }}
                  className="w-3 h-3 rounded-full animate-bounce"
                />
                <span
                  style={{
                    backgroundColor: '#0284c7',
                    animationDuration: `${1 * durationMult}s`,
                    animationDelay: '0.2s'
                  }}
                  className="w-3 h-3 rounded-full animate-bounce"
                />
                <span
                  style={{
                    backgroundColor: '#0284c7',
                    animationDuration: `${1 * durationMult}s`,
                    animationDelay: '0.4s'
                  }}
                  className="w-3 h-3 rounded-full animate-bounce"
                />
              </div>
              <span className="text-[10px] text-slate-500">مناسب لودینگ پیام‌ها و استاتوس</span>
            </div>

          </div>

          {/* Shimmer Skeleton Example */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2.5">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>پیش‌نمایش اسکلتی لودینگ سطر جدول (Shimmer Skeleton)</span>
            </span>
            <div className="space-y-2">
              <div className="h-4 bg-slate-200 rounded-md animate-pulse w-3/4" />
              <div className="h-4 bg-slate-100 rounded-md animate-pulse w-full" />
              <div className="h-4 bg-slate-200 rounded-md animate-pulse w-5/6" />
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SECTION 2: ACCORDION & SMOOTH TRANSITIONS */}
      {/* ============================================================== */}
      {(activeTab === 'all' || activeTab === 'accordion') && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center font-bold text-xs">
                ۲
              </div>
              <h3 className="text-sm font-black text-slate-800">انیمیشن باز و بسته شدن کشویی و آکاردئونی (Smooth Slide & Expand)</h3>
            </div>
            <span className="text-[11px] text-slate-400">تست دقیق نحوه باز شدن نرم زیرمنوهای سایدبار</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Box 1: Smooth Cubic Bezier */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">سبک ۱: انحنای استاندارد سایدبار</span>
                <span className="text-[10px] text-indigo-600 font-bold">۰.۴ ثانیه کشسانی</span>
              </div>
              
              <button
                type="button"
                onClick={() => setIsAccordionOpen1(!isAccordionOpen1)}
                style={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1' }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold cursor-pointer"
              >
                <span>کلیک برای باز/بسته‌شدن</span>
                <ChevronDown
                  style={{
                    transform: isAccordionOpen1 ? 'rotate(0deg)' : 'rotate(90deg)',
                    transition: `transform ${0.35 * durationMult}s cubic-bezier(0.4, 0, 0.2, 1)`,
                    color: '#64748b'
                  }}
                  className="w-4 h-4"
                />
              </button>

              <div
                style={{
                  maxHeight: isAccordionOpen1 ? '160px' : '0px',
                  opacity: isAccordionOpen1 ? 1 : 0,
                  overflow: 'hidden',
                  transition: `max-height ${0.4 * durationMult}s cubic-bezier(0.4, 0, 0.2, 1), opacity ${0.3 * durationMult}s ease`,
                  pointerEvents: isAccordionOpen1 ? 'auto' : 'none'
                }}
                className="space-y-1.5 pt-1 text-xs"
              >
                <div className="p-2 bg-indigo-50 text-indigo-900 rounded-lg border border-indigo-200">
                  آیتم شماره یک (نرم و روان کش می‌آید)
                </div>
                <div className="p-2 bg-indigo-50 text-indigo-900 rounded-lg border border-indigo-200">
                  آیتم شماره دو (بدون پرش فریم)
                </div>
              </div>
            </div>

            {/* Box 2: Spring / Snappy */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">سبک ۲: ترنزیشن سریع‌تر (Snappy)</span>
                <span className="text-[10px] text-purple-600 font-bold">۰.۲۵ ثانیه چابک</span>
              </div>
              
              <button
                type="button"
                onClick={() => setIsAccordionOpen2(!isAccordionOpen2)}
                style={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1' }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold cursor-pointer"
              >
                <span>کلیک برای تست سرعت بالا</span>
                <ChevronDown
                  style={{
                    transform: isAccordionOpen2 ? 'rotate(0deg)' : 'rotate(90deg)',
                    transition: `transform ${0.25 * durationMult}s ease-out`,
                    color: '#64748b'
                  }}
                  className="w-4 h-4"
                />
              </button>

              <div
                style={{
                  maxHeight: isAccordionOpen2 ? '160px' : '0px',
                  opacity: isAccordionOpen2 ? 1 : 0,
                  overflow: 'hidden',
                  transition: `max-height ${0.25 * durationMult}s ease-out, opacity ${0.2 * durationMult}s ease-out`,
                  pointerEvents: isAccordionOpen2 ? 'auto' : 'none'
                }}
                className="space-y-1.5 pt-1 text-xs"
              >
                <div className="p-2 bg-purple-50 text-purple-900 rounded-lg border border-purple-200">
                  آیتم سریع و فوری
                </div>
                <div className="p-2 bg-purple-50 text-purple-900 rounded-lg border border-purple-200">
                  مناسب کلیک‌های پیاپی
                </div>
              </div>
            </div>

            {/* Box 3: Flip / 180-deg Rotate */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">سبک ۳: چرخش ۱۸۰ درجه کامل فلش</span>
                <span className="text-[10px] text-emerald-600 font-bold">چرخش سرپایین/سربالا</span>
              </div>
              
              <button
                type="button"
                onClick={() => setIsAccordionOpen3(!isAccordionOpen3)}
                style={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1' }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold cursor-pointer"
              >
                <span>تست چرخش ۱۸۰ درجه فلش</span>
                <ChevronDown
                  style={{
                    transform: isAccordionOpen3 ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: `transform ${0.35 * durationMult}s cubic-bezier(0.4, 0, 0.2, 1)`,
                    color: '#059669'
                  }}
                  className="w-4 h-4"
                />
              </button>

              <div
                style={{
                  maxHeight: isAccordionOpen3 ? '160px' : '0px',
                  opacity: isAccordionOpen3 ? 1 : 0,
                  overflow: 'hidden',
                  transition: `max-height ${0.35 * durationMult}s ease, opacity ${0.25 * durationMult}s ease`,
                  pointerEvents: isAccordionOpen3 ? 'auto' : 'none'
                }}
                className="space-y-1.5 pt-1 text-xs"
              >
                <div className="p-2 bg-emerald-50 text-emerald-900 rounded-lg border border-emerald-200">
                  آیتم کشویی با فلش معکوس‌شونده
                </div>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SECTION 3: BUTTONS & INTERACTIVE CLICK FEEDBACK */}
      {/* ============================================================== */}
      {(activeTab === 'all' || activeTab === 'buttons') && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center font-bold text-xs">
                ۳
              </div>
              <h3 className="text-sm font-black text-slate-800">دکمه‌ها و فیدبک‌های تعاملی کلیک و ثبت عملیات</h3>
            </div>
            <span className="text-[11px] text-slate-400">جلوگیری از کلیک‌های تکراری منشی</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Button 1: Submit with Spinner & Success */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3 flex flex-col justify-between">
              <div className="space-y-1">
                <span className="text-xs font-bold text-slate-800">۱. دکمهٔ ثبت هوشمند با فیدبک وضعیت</span>
                <p className="text-[11px] text-slate-500">
                  با کلیک منشی، دکمه فوراً غیرفعال شده و اسپینر نمایش می‌یابد و پس از ثبت، تیک سبز می‌خورد.
                </p>
              </div>

              <button
                type="button"
                onClick={handleSimulateSubmit}
                disabled={buttonLoading}
                style={
                  buttonSuccess
                    ? { backgroundColor: '#059669', color: '#ffffff' }
                    : buttonLoading
                    ? { backgroundColor: '#475569', color: '#cbd5e1' }
                    : { backgroundColor: '#4f46e5', color: '#ffffff', boxShadow: '0 4px 6px -1px rgba(79, 70, 229, 0.25)' }
                }
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer disabled:cursor-not-allowed hover:brightness-105 active:scale-98"
              >
                {buttonLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>در حال ذخیره اطلاعات...</span>
                  </>
                ) : buttonSuccess ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-white animate-bounce" />
                    <span>با موفقیت ثبت شد ✓</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4 text-white" />
                    <span>کلیک برای شبیه‌سازی ثبت نوبت</span>
                  </>
                )}
              </button>
            </div>

            {/* Button 2: 3D Press effect */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3 flex flex-col justify-between">
              <div className="space-y-1">
                <span className="text-xs font-bold text-slate-800">۲. فشرده‌شدن سه‌بعدی کلیک (Tactile Press)</span>
                <p className="text-[11px] text-slate-500">
                  احساس فیزیکی کلیک شدن کلید برای اطمینان منشی از فشرده شدن دکمه.
                </p>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setPressCount(c => c + 1)}
                  style={{
                    backgroundColor: '#d97706',
                    boxShadow: '0 4px 0 #92400e',
                    color: '#ffffff'
                  }}
                  className="w-full py-2.5 rounded-xl text-xs font-black transition-all active:translate-y-1 active:shadow-none cursor-pointer"
                >
                  فشردن دکمه (تعداد کلیک: {pressCount})
                </button>
              </div>
            </div>

            {/* Button 3: Glowing Gradient Pulse */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3 flex flex-col justify-between">
              <div className="space-y-1">
                <span className="text-xs font-bold text-slate-800">۳. گرادیان درخشان (Glowing Border)</span>
                <p className="text-[11px] text-slate-500">
                  مناسب دکمه‌های اقدام اصلی مانند «ثبت پرداخت» یا «نوبت جدید».
                </p>
              </div>

              <button
                type="button"
                style={{
                  background: 'linear-gradient(90deg, #ec4899, #8b5cf6)',
                  boxShadow: '0 4px 14px 0 rgba(236, 72, 153, 0.39)',
                  color: '#ffffff'
                }}
                className="w-full py-2.5 rounded-xl text-xs font-black transition-all hover:brightness-110 active:scale-98 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Zap className="w-4 h-4" />
                <span>دکمه اکشن ویژه با هاله نور</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SECTION 4: CARDS & REVEAL TRANSITIONS */}
      {/* ============================================================== */}
      {(activeTab === 'all' || activeTab === 'cards') && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center font-bold text-xs">
                ۴
              </div>
              <h3 className="text-sm font-black text-slate-800">کارت‌های اطلاعاتی با ترنزیشن نمایان‌شونده (Reveal Cards)</h3>
            </div>
            <span className="text-[11px] text-slate-400">انتقال هموار ماوس روی کارت‌ها</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Card 1: Upward Slide Reveal (مثل کارت‌های داشبورد) */}
            <div className="group relative h-40 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-xl hover:border-indigo-400 p-4 flex flex-col justify-between overflow-hidden cursor-pointer transition-all duration-300 select-none">
              <div className="relative z-20 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 group-hover:text-indigo-600 transition-colors">
                  کارت با پنل بالارونده (Upward Reveal)
                </span>
                <div className="w-7 h-7 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-all duration-300">
                  <Calendar className="w-3.5 h-3.5" />
                </div>
              </div>

              <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400 font-medium group-hover:opacity-0 transition-opacity duration-200 pt-2 border-t border-slate-100">
                <span>ماوس را اینجا بیاورید</span>
                <span className="text-[10px] text-indigo-500 font-bold">جزئیات ↑</span>
              </div>

              <div className="absolute inset-x-0 bottom-0 top-[48px] p-4 bg-gradient-to-t from-white via-white to-indigo-50/50 flex flex-col justify-between z-10 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] translate-y-full group-hover:translate-y-0 border-t border-slate-100 shadow-md">
                <div className="text-base font-black text-slate-800">
                  اطلاعات تفصیلی پنهان
                </div>
                <p className="text-[11px] text-slate-500 leading-tight">
                  پنل زیرین با انیمیشن روان به بالا لغزیده و جزئیات را در لحظه آشکار می‌کند.
                </p>
              </div>
            </div>

            {/* Card 2: Scale & Elevation Hover */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">کارت شناور با افزایش ارتفاع</span>
                <Flame className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                با حرکت ماوس روی کارت، سایهٔ نرم شکل گرفته و کارت به میزان ۴ پیکسل به بالا صعود می‌کند.
              </p>
              <div className="text-[10px] font-bold text-indigo-600">
                افکت هاور استاندارد UI مدرن
              </div>
            </div>

            {/* Card 3: Spotlight Border Glow */}
            <div
              style={{
                background: 'linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)',
                border: '1.5px solid #c7d2fe'
              }}
              className="p-4 rounded-2xl shadow-2xs hover:border-indigo-500 transition-all duration-200 space-y-3 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-950">کارت گرادیانت با فید رنگ</span>
                <Activity className="w-4 h-4 text-indigo-600" />
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                ترکیب گرادیانت با خطوط حاشیه پررنگ‌تر که کنتراست عالی روی مانیتورهای قدیمی منشی فراهم می‌آورد.
              </p>
              <div className="text-[10px] font-bold text-indigo-700">
                ۱۰۰٪ خوانا و ضد خطای تصویر
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
