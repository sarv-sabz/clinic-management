import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Filter,
  Calendar,
  Wallet,
  Clock,
  RefreshCw,
  TrendingUp,
  FileText,
  UserPlus,
  Shield,
  CheckCircle2,
  AlertTriangle,
  ArrowUpDown,
  Zap,
  LogIn,
  LogOut,
  Layers,
  Eye,
  Building2,
  Stethoscope,
  X,
  RotateCcw,
  FileSpreadsheet
} from 'lucide-react';
import { doctorApi } from '../../services/api';
import { toFarsiDigits, toEnglishDigits, formatMoneyNumber } from '../../utils/persianUtils';
import { JalaliDatePicker } from '../common/JalaliDatePicker';
import moment from 'jalali-moment';

interface DoctorSecretaryAuditViewProps {
  initialSecretaryId?: string;
}

const getTodayJalaliEn = () => toEnglishDigits(moment().locale('fa').format('YYYY-MM-DD'));

export const DoctorSecretaryAuditView: React.FC<DoctorSecretaryAuditViewProps> = ({
  initialSecretaryId = 'all'
}) => {
  const [selectedSecretaryId, setSelectedSecretaryId] = useState<string>(initialSecretaryId);
  const [startDate, setStartDate] = useState<string>(() => getTodayJalaliEn());
  const [endDate, setEndDate] = useState<string>(() => getTodayJalaliEn());
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingFinancialMaster, setIsExportingFinancialMaster] = useState(false);
  const [selectedLogDetail, setSelectedLogDetail] = useState<any | null>(null);

  // Data states from API
  const [logs, setLogs] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalActions: 0,
    totalCollected: 0,
    totalAppointments: 0,
    totalNewPatients: 0
  });
  const [secretaries, setSecretaries] = useState<any[]>([]);

  // Calculate Jalali date parameters based on calendar fields
  const dateParams = useMemo(() => {
    const cleanStart = startDate ? toEnglishDigits(startDate).trim().replace(/\//g, '-') : '';
    const cleanEnd = endDate ? toEnglishDigits(endDate).trim().replace(/\//g, '-') : '';

    if (cleanStart && cleanEnd) {
      if (cleanStart === cleanEnd) {
        return { date: cleanStart };
      }
      return { startDate: cleanStart, endDate: cleanEnd };
    }
    if (cleanStart) {
      return { startDate: cleanStart };
    }
    if (cleanEnd) {
      return { endDate: cleanEnd };
    }
    return { date: getTodayJalaliEn() };
  }, [startDate, endDate]);

  const handleResetToToday = () => {
    const today = getTodayJalaliEn();
    setStartDate(today);
    setEndDate(today);
  };

  const handleSelectCurrentMonth = () => {
    const m = moment().locale('fa');
    setStartDate(toEnglishDigits(m.clone().startOf('jMonth').format('YYYY-MM-DD')));
    setEndDate(toEnglishDigits(m.clone().endOf('jMonth').format('YYYY-MM-DD')));
  };

  const handleSelectPreviousMonth = () => {
    const m = moment().locale('fa').subtract(1, 'jMonth');
    setStartDate(toEnglishDigits(m.clone().startOf('jMonth').format('YYYY-MM-DD')));
    setEndDate(toEnglishDigits(m.clone().endOf('jMonth').format('YYYY-MM-DD')));
  };

  const handleExportExcel = async () => {
    try {
      setIsExportingExcel(true);
      await doctorApi.exportActivityLogsExcel({
        userId: selectedSecretaryId,
        category: selectedCategory,
        ...dateParams
      });
    } catch (err: any) {
      console.error('Excel export failed:', err);
      alert(err?.message || 'خطا در دریافت فایل اکسل گزارشات');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportFinancialMasterExcel = async () => {
    try {
      setIsExportingFinancialMaster(true);
      await doctorApi.exportFinancialMasterExcel({
        ...dateParams
      });
    } catch (err: any) {
      console.error('Financial master Excel export failed:', err);
      alert(err?.message || 'خطا در دریافت فایل اکسل گزارش مالی جامع');
    } finally {
      setIsExportingFinancialMaster(false);
    }
  };

  // Fetch Activity Logs
  const fetchActivityData = async () => {
    try {
      setIsLoading(true);
      const res = await doctorApi.getActivityLogs({
        userId: selectedSecretaryId,
        category: selectedCategory,
        limit: 300,
        ...dateParams
      });

      if (res) {
        setLogs(res.logs || []);
        setSummary(res.summary || {
          totalActions: 0,
          totalCollected: 0,
          totalAppointments: 0,
          totalNewPatients: 0
        });
        setSecretaries(res.secretaries || []);
      }
    } catch (err) {
      console.error('Failed to load activity logs:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchActivityData();
  }, [selectedSecretaryId, startDate, endDate, selectedCategory]);

  // Client-side search filtering
  const filteredLogs = useMemo(() => {
    if (!searchTerm.trim()) return logs;
    const term = searchTerm.toLowerCase().trim();
    return logs.filter(log => {
      return (
        (log.userName && log.userName.toLowerCase().includes(term)) ||
        (log.username && log.username.toLowerCase().includes(term)) ||
        (log.patientName && log.patientName.toLowerCase().includes(term)) ||
        (log.description && log.description.toLowerCase().includes(term)) ||
        (log.actionType && log.actionType.toLowerCase().includes(term)) ||
        (log.timeStr && log.timeStr.includes(term))
      );
    });
  }, [logs, searchTerm]);

  // Secretary color palette helper (light theme)
  const getSecretaryBadge = (username: string, userName: string) => {
    switch (username) {
      case 'shojaii':
        return {
          bg: 'bg-purple-50 border-purple-200 text-purple-700',
          dot: 'bg-purple-500',
          label: userName || 'خانم شجاعی'
        };
      case 'rajabi':
        return {
          bg: 'bg-sky-50 border-sky-200 text-sky-700',
          dot: 'bg-sky-500',
          label: userName || 'خانم رجبی'
        };
      case 'mirzaii':
        return {
          bg: 'bg-emerald-50 border-emerald-200 text-emerald-700',
          dot: 'bg-emerald-500',
          label: userName || 'خانم میرزائی'
        };
      case 'attar':
        return {
          bg: 'bg-amber-50 border-amber-200 text-amber-700',
          dot: 'bg-amber-500',
          label: userName || 'خانم عطار'
        };
      default:
        return {
          bg: 'bg-teal-50 border-teal-200 text-teal-700',
          dot: 'bg-teal-500',
          label: userName || username
        };
    }
  };

  // Action badge & icon helper (light theme)
  const getActionBadge = (actionType: string) => {
    switch (actionType) {
      case 'create_appointment':
        return {
          label: 'ثبت نوبت',
          badge: 'bg-teal-50 border-teal-200 text-teal-700',
          icon: Calendar
        };
      case 'cancel_appointment':
        return {
          label: 'لغو نوبت',
          badge: 'bg-rose-50 border-rose-200 text-rose-700',
          icon: AlertTriangle
        };
      case 'reschedule_appointment':
        return {
          label: 'جابجایی نوبت',
          badge: 'bg-amber-50 border-amber-200 text-amber-700',
          icon: Clock
        };
      case 'checkout':
        return {
          label: 'تسویه و پذیرش',
          badge: 'bg-emerald-50 border-emerald-200 text-emerald-700',
          icon: Wallet
        };
      case 'walkin_visit':
        return {
          label: 'مراجعه آزاد (بار اول)',
          badge: 'bg-blue-50 border-blue-200 text-blue-700',
          icon: UserPlus
        };
      case 'convert_walkin':
        return {
          label: 'تبدیل مراجعه آزاد به پرونده',
          badge: 'bg-indigo-50 border-indigo-200 text-indigo-700',
          icon: Layers
        };
      case 'payment_received':
      case 'payment_collection':
        return {
          label: 'دریافت وجه / وصول بدهی',
          badge: 'bg-green-50 border-green-200 text-green-700',
          icon: TrendingUp
        };
      case 'deposit_received':
        return {
          label: 'ثبت بیعانه',
          badge: 'bg-cyan-50 border-cyan-200 text-cyan-700',
          icon: Wallet
        };
      case 'deposit_refunded':
        return {
          label: 'استرداد بیعانه',
          badge: 'bg-rose-50 border-rose-200 text-rose-700',
          icon: ArrowUpDown
        };
      case 'deposit_applied':
        return {
          label: 'اعمال بیعانه',
          badge: 'bg-teal-50 border-teal-200 text-teal-700',
          icon: CheckCircle2
        };
      case 'deposit_adjusted':
        return {
          label: 'اصلاح مبلغ بیعانه',
          badge: 'bg-amber-50 border-amber-200 text-amber-700',
          icon: Wallet
        };
      case 'manual_debt':
        return {
          label: 'ثبت بدهی دستی',
          badge: 'bg-amber-50 border-amber-200 text-amber-700',
          icon: FileText
        };
      case 'expense_created':
        return {
          label: 'ثبت هزینه جاری',
          badge: 'bg-rose-50 border-rose-200 text-rose-700',
          icon: ArrowUpDown
        };
      case 'create_patient':
        return {
          label: 'تشکیل پرونده',
          badge: 'bg-blue-50 border-blue-200 text-blue-700',
          icon: UserPlus
        };
      case 'edit_patient':
        return {
          label: 'ویرایش پرونده',
          badge: 'bg-indigo-50 border-indigo-200 text-indigo-700',
          icon: FileText
        };
      case 'delete_patient':
        return {
          label: 'حذف پرونده',
          badge: 'bg-rose-50 border-rose-200 text-rose-700',
          icon: AlertTriangle
        };
      case 'merge_patients':
        return {
          label: 'ادغام پرونده‌ها',
          badge: 'bg-violet-50 border-violet-200 text-violet-700',
          icon: Layers
        };
      case 'excel_import':
        return {
          label: 'ورود از اکسل',
          badge: 'bg-fuchsia-50 border-fuchsia-200 text-fuchsia-700',
          icon: FileText
        };
      case 'login':
        return {
          label: 'ورود به سامانه',
          badge: 'bg-slate-100 border-slate-200 text-slate-700',
          icon: LogIn
        };
      case 'logout':
        return {
          label: 'خروج از سامانه',
          badge: 'bg-slate-100 border-slate-200 text-slate-600',
          icon: LogOut
        };
      default:
        return {
          label: actionType,
          badge: 'bg-slate-100 border-slate-200 text-slate-600',
          icon: CheckCircle2
        };
    }
  };

  // Practice display helper (light theme)
  const getPracticeDisplay = (practice?: string | null) => {
    if (!practice) return null;
    if (practice === 'laser') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
          <Zap className="w-3 h-3 text-purple-600" />
          <span>اپراتور لیزر</span>
        </span>
      );
    }
    if (practice === 'dental') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
          <Stethoscope className="w-3 h-3 text-teal-600" />
          <span>دندانپزشکی</span>
        </span>
      );
    }
    if (practice === 'aesthetic') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-pink-50 text-pink-700 border border-pink-200">
          <Building2 className="w-3 h-3 text-pink-600" />
          <span>پوست و زیبایی</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
        <span>کلینیک مشترک</span>
      </span>
    );
  };

  return (
    <div className="space-y-6 font-vazirmatn text-slate-800 animate-in fade-in duration-300">
      {/* 1. Secretary Selector Cards / Tabs */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-teal-600" />
            <span>انتخاب منشی جهت بررسی عملکرد:</span>
          </span>
          <span className="text-[11px] text-slate-500 font-medium">
            {secretaries.length > 0 ? `${toFarsiDigits(secretaries.length)} منشی در سیستم` : 'در حال بارگذاری...'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Card All */}
          <button
            type="button"
            onClick={() => setSelectedSecretaryId('all')}
            className={`p-3.5 rounded-2xl border text-right transition-all cursor-pointer flex flex-col justify-between shadow-sm ${
              selectedSecretaryId === 'all'
                ? 'bg-teal-50/80 border-teal-500 text-teal-900 ring-2 ring-teal-500/20 shadow-md'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-black text-slate-900">همه منشی‌ها</span>
              <span className={`w-2 h-2 rounded-full ${selectedSecretaryId === 'all' ? 'bg-teal-600 animate-pulse' : 'bg-slate-300'}`} />
            </div>
            <div className="text-[11px] text-slate-500">
              مجموع کلینیک ({toFarsiDigits(summary.totalActions)} عملیات)
            </div>
          </button>

          {/* Cards for each Secretary */}
          {secretaries.map(sec => {
            const isSelected = selectedSecretaryId === sec.id;
            const badge = getSecretaryBadge(sec.username, sec.name);

            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setSelectedSecretaryId(sec.id)}
                className={`p-3.5 rounded-2xl border text-right transition-all cursor-pointer flex flex-col justify-between shadow-sm ${
                  isSelected
                    ? 'bg-teal-50/80 border-teal-500 text-teal-900 ring-2 ring-teal-500/20 shadow-md'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${badge.dot}`} />
                    <span className="text-xs font-black text-slate-900">{sec.name}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 dir-ltr font-mono font-bold">
                    {sec.username}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1.5 border-t border-slate-100">
                  <span>{toFarsiDigits(sec.actionCount)} اقدام</span>
                  <span className="text-emerald-600 font-bold font-mono">
                    {sec.collectedAmount > 0 ? `${toFarsiDigits(formatMoneyNumber(sec.collectedAmount))} ت` : 'بدون وصولی'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Filters Bar (Calendar Range, Category & Excel Export) */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 shadow-sm">
        {/* Date Range Pickers + Reset to Today */}
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs text-slate-500 font-bold shrink-0">بازه زمانی:</span>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500">از:</span>
            <div className="w-40">
              <JalaliDatePicker
                value={startDate}
                onChange={(val) => setStartDate(toEnglishDigits(val).replace(/\//g, '-'))}
                placeholder="از تاریخ"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500">تا:</span>
            <div className="w-40">
              <JalaliDatePicker
                value={endDate}
                onChange={(val) => setEndDate(toEnglishDigits(val).replace(/\//g, '-'))}
                placeholder="تا تاریخ"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetToToday}
            title="پاک کردن تاریخ‌ها و بازگشت به امروز"
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 border border-slate-200 hover:border-teal-300 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>امروز</span>
          </button>

          <button
            type="button"
            onClick={handleSelectCurrentMonth}
            title="انتخاب کل ماه جاری شمسی"
            className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-300 text-xs font-bold transition-all cursor-pointer shrink-0"
          >
            ماه جاری
          </button>

          <button
            type="button"
            onClick={handleSelectPreviousMonth}
            title="انتخاب کل ماه گذشته شمسی"
            className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-300 text-xs font-bold transition-all cursor-pointer shrink-0"
          >
            ماه قبل
          </button>
        </div>

        {/* Category Selector & Excel Export Icons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 flex-1 sm:flex-initial">
            <Filter className="w-4 h-4 text-teal-600 shrink-0" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-teal-500 cursor-pointer font-bold"
            >
              <option value="all">همه دسته‌بندی‌های عملیات</option>
              <option value="finance">امور مالی و دریافتی‌ها</option>
              <option value="appointment">ثبت، تغییر و لغو نوبت‌ها</option>
              <option value="patient">تشکیل، ویرایش و ادغام پرونده‌ها</option>
              <option value="import">بارگذاری فایل‌های اکسل</option>
              <option value="auth">ورود به سیستم</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportFinancialMasterExcel}
            disabled={isExportingFinancialMaster}
            title="خروجی ۵ شیته مالی (گزارش مالی نقدی، عدم تسویه‌ها از ابتدا، خلاصه گزارش، روزانه دندانپزشکی، روزانه زیبایی و لیزر با فرمول زنده)"
            className="px-3.5 py-2 rounded-xl bg-[#1E3A5F] hover:bg-[#162d4a] text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm disabled:opacity-60 shrink-0"
          >
            <FileSpreadsheet className={`w-4 h-4 text-amber-300 ${isExportingFinancialMaster ? 'animate-pulse' : ''}`} />
            <span>{isExportingFinancialMaster ? 'در حال ساخت گزارش مالی...' : 'گزارش مالی جامع (۵ شیت)'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExportingExcel}
            title="دریافت اکسل عملکرد و مراجعات منشی‌ها در بازه انتخابی"
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm disabled:opacity-60 shrink-0"
          >
            <FileSpreadsheet className={`w-4 h-4 ${isExportingExcel ? 'animate-pulse' : ''}`} />
            <span>{isExportingExcel ? 'در حال ساخت اکسل...' : 'اکسل عملکرد منشی‌ها'}</span>
          </button>
        </div>
      </div>

      {/* 4. KPI Stat Cards (Light Theme) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-bold text-slate-500 block mb-1">مجموع وصولی و تسویه</span>
            <div className="text-xl sm:text-2xl font-black text-emerald-600 font-mono">
              {toFarsiDigits(formatMoneyNumber(summary.totalCollected))} <span className="text-xs font-normal text-slate-500 font-vazirmatn">تومان</span>
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block">دریافت نقدی، پوز و انتقال</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-bold text-slate-500 block mb-1">نوبت‌های ثبت‌شده</span>
            <div className="text-xl sm:text-2xl font-black text-teal-700 font-mono">
              {toFarsiDigits(summary.totalAppointments)} <span className="text-xs font-normal text-slate-500 font-vazirmatn">نوبت</span>
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block">رزروهای جدید در سامانه</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-600">
            <Calendar className="w-6 h-6" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-bold text-slate-500 block mb-1">تشکیل پرونده جدید</span>
            <div className="text-xl sm:text-2xl font-black text-indigo-700 font-mono">
              {toFarsiDigits(summary.totalNewPatients)} <span className="text-xs font-normal text-slate-500 font-vazirmatn">بیمار</span>
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block">ورود بیمار جدید به کلینیک</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
            <UserPlus className="w-6 h-6" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-bold text-slate-500 block mb-1">کل اقدامات و لاگ‌ها</span>
            <div className="text-xl sm:text-2xl font-black text-purple-700 font-mono">
              {toFarsiDigits(summary.totalActions)} <span className="text-xs font-normal text-slate-500 font-vazirmatn">عملیات</span>
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block">ثبت شده در بازه انتخابی</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600">
            <Layers className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 4. Activity Timeline Table (Clean Light Medical Theme) */}
      <div className="rounded-3xl border border-slate-200/80 bg-white overflow-hidden shadow-sm">
        {/* Table Top Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-slate-900">
              ریز رویدادها و فعالیت‌های ثبت‌شده
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold">
              {toFarsiDigits(filteredLogs.length)} ردیف
            </span>
          </div>

          <div className="relative w-full sm:w-72">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="جستجو در نام، منشی، شرح یا زمان..."
              className="w-full pr-9 pl-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 font-medium shadow-sm"
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          </div>
        </div>

        {/* Table Content */}
        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
            <RefreshCw className="w-8 h-8 text-teal-600 animate-spin" />
            <span className="text-xs">در حال واکشی اطلاعات و لاگ‌های منشی‌ها...</span>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-2">
            <FileText className="w-10 h-10 text-slate-300 mb-1" />
            <span className="text-sm font-bold text-slate-700">هیچ لاگ یا فعالیتی یافت نشد</span>
            <span className="text-xs text-slate-400">
              برای فیلتر انتخابی شما در این بازه زمانی، اقدامی ثبت نشده است.
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-3 px-4">زمان و تاریخ</th>
                  <th className="py-3 px-4">منشی ثبت‌کننده</th>
                  <th className="py-3 px-4">نوع عملیات</th>
                  <th className="py-3 px-4">بیمار / پرونده</th>
                  <th className="py-3 px-4">بخش / مطب</th>
                  <th className="py-3 px-4">مبلغ (تومان)</th>
                  <th className="py-3 px-4 min-w-[280px]">شرح و جزئیات اقدام</th>
                  <th className="py-3 px-4 text-center">جزئیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map(log => {
                  const secBadge = getSecretaryBadge(log.username, log.userName);
                  const actBadge = getActionBadge(log.actionType);
                  const ActIcon = actBadge.icon;

                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      {/* Time & Date */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-800">
                          {toFarsiDigits(log.timeStr)}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                          {toFarsiDigits(log.jalaliDate)}
                        </div>
                      </td>

                      {/* Secretary */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${secBadge.bg}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${secBadge.dot}`} />
                          <span>{secBadge.label}</span>
                        </span>
                      </td>

                      {/* Action Type */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${actBadge.badge}`}>
                          <ActIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>{actBadge.label}</span>
                        </span>
                      </td>

                      {/* Patient Name */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {log.patientName ? (
                          <div className="font-bold text-slate-900">
                            {log.patientName}
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Practice */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {getPracticeDisplay(log.practice)}
                      </td>

                      {/* Amount */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono">
                        {log.amount > 0 ? (
                          <span className="font-bold text-emerald-600">
                            {toFarsiDigits(formatMoneyNumber(log.amount))}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Description */}
                      <td className="py-3.5 px-4 text-slate-700 font-medium">
                        <div className="line-clamp-2" title={log.description}>
                          {log.description}
                        </div>
                      </td>

                      {/* Detail View Button */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedLogDetail(log)}
                          className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-all cursor-pointer"
                          title="مشاهده جزئیات کامل"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 7. Modal for Technical Log Detail (Clean Light Style) */}
      {selectedLogDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 text-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-600" />
                <h3 className="text-sm font-black text-slate-900">
                  جزئیات کامل تراکنش و لاگ فعالیت
                </h3>
              </div>
              <button
                onClick={() => setSelectedLogDetail(null)}
                className="p-1.5 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-800 hover:bg-slate-200 transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">منشی ثبت‌کننده:</span>
                <span className="font-bold text-slate-900">
                  {selectedLogDetail.userName} ({selectedLogDetail.username})
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">تاریخ و زمان:</span>
                <span className="font-mono text-teal-700 font-bold">
                  {toFarsiDigits(selectedLogDetail.jalaliDate)} ساعت {toFarsiDigits(selectedLogDetail.timeStr)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">نوع عملیات:</span>
                <span className="font-bold text-slate-900">
                  {selectedLogDetail.actionType} ({selectedLogDetail.actionCategory})
                </span>
              </div>
              {selectedLogDetail.patientName && (
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">نام بیمار:</span>
                  <span className="font-bold text-slate-900">{selectedLogDetail.patientName}</span>
                </div>
              )}
              {selectedLogDetail.amount > 0 && (
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">مبلغ دریافتی:</span>
                  <span className="font-bold text-emerald-600 font-mono">
                    {toFarsiDigits(formatMoneyNumber(selectedLogDetail.amount))} تومان
                  </span>
                </div>
              )}
              <div className="py-1.5 border-b border-slate-100">
                <span className="text-slate-500 block mb-1">شرح رویداد:</span>
                <p className="text-slate-800 bg-slate-50 p-3 rounded-xl font-medium border border-slate-100">
                  {selectedLogDetail.description}
                </p>
              </div>

              {selectedLogDetail.details && (
                <div className="py-1.5">
                  <span className="text-slate-500 block mb-1">متغیرها و پارامترهای فنی ثبت‌شده:</span>
                  <pre className="bg-slate-900 text-teal-300 p-3.5 rounded-xl text-[11px] font-mono overflow-x-auto dir-ltr">
                    {JSON.stringify(selectedLogDetail.details, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setSelectedLogDetail(null)}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs transition-all cursor-pointer shadow-sm"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
