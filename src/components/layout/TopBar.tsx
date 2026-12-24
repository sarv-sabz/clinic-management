import React, { useState, useEffect } from 'react';
import {
  Search,
  Clock,
  LogOut,
  ChevronRight,
  ChevronLeft,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext';
import { getTodayJalaliDate, toFarsiDigits, getJalaliDateOffset } from '../../utils/persianUtils';
import { PracticeScopeDropdown } from '../common/PracticeScopeDropdown';
import { JalaliDatePicker } from '../common/JalaliDatePicker';
import { subscribeNetworkActivity } from '../../services/api/httpClient';

interface TopBarProps {
  onLogout?: () => void;
  currentUser?: any;
}

export const TopBar: React.FC<TopBarProps> = ({ onLogout, currentUser }) => {
  const {
    setIsGlobalSearchOpen,
    dashboardDate,
    setDashboardDate,
    isSidebarOpen,
    toggleSidebar,
    isTopBarOpen,
    setIsTopBarOpen,
    toggleTopBar
  } = useClinic();

  const [currentTime, setCurrentTime] = useState<string>('');
  const [isNetworkActive, setIsNetworkActive] = useState<boolean>(false);
  useEffect(() => {
    return subscribeNetworkActivity((count) => {
      setIsNetworkActive(count > 0);
    });
  }, []);


  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const hours = toFarsiDigits(now.getHours().toString().padStart(2, '0'));
      const minutes = toFarsiDigits(now.getMinutes().toString().padStart(2, '0'));
      const seconds = toFarsiDigits(now.getSeconds().toString().padStart(2, '0'));
      setCurrentTime(`${hours}:${minutes}:${seconds}`);
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Hotkey listener for Cmd+K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsGlobalSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setIsGlobalSearchOpen]);

  const todayStr = getTodayJalaliDate();

  const handlePrevDay = () => {
    const current = dashboardDate || todayStr;
    const prev = getJalaliDateOffset(current, -1);
    setDashboardDate(prev);
  };

  const handleNextDay = () => {
    const current = dashboardDate || todayStr;
    const next = getJalaliDateOffset(current, 1);
    setDashboardDate(next);
  };

  return (
    <>
      {/* Mobile Backdrop Overlay when TopBar panel is open on mobile */}
      {isTopBarOpen && (
        <div
          onClick={() => setIsTopBarOpen(false)}
          className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-35 md:hidden animate-in fade-in duration-200"
          aria-hidden="true"
        />
      )}

      {/* Floating Mini Controls when TopBar is collapsed */}
      {!isTopBarOpen && (
        <div className="fixed top-2 right-2.5 z-50 flex items-center gap-1.5 p-1 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-lg animate-in fade-in zoom-in-95 duration-200">
          {/* TopBar Expand Button (v) */}
          <button
            type="button"
            onClick={toggleTopBar}
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200/80 active:scale-95 text-slate-700 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
            title="باز کردن نوار بالا"
            aria-label="باز کردن نوار بالا"
          >
            <ChevronDown className="w-5 h-5 text-slate-700" />
          </button>

          {/* Sidebar Toggle Button (< or >) */}
          {currentUser?.role !== 'doctor' && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200/80 active:scale-95 text-slate-700 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
              title={isSidebarOpen ? 'بستن منوی کناری' : 'باز کردن منوی کناری'}
              aria-label={isSidebarOpen ? 'بستن منوی کناری' : 'باز کردن منوی کناری'}
            >
              {isSidebarOpen ? (
                <ChevronRight className="w-5 h-5 text-slate-700" />
              ) : (
                <ChevronLeft className="w-5 h-5 text-slate-700" />
              )}
            </button>
          )}
        </div>
      )}

      {/* Main Header (Desktop Single-Row + Mobile Multi-Row Drawer) */}
      <header
        className={`z-40 transition-all duration-300 ease-in-out ${
          isTopBarOpen
            ? 'translate-y-0 opacity-100'
            : '-translate-y-full opacity-0 pointer-events-none md:h-0 md:overflow-hidden md:border-none'
        } fixed md:sticky top-0 inset-x-0 md:h-16 glass-header border-b border-slate-200 shadow-xs`}
      >
        {/* ======================================================== */}
        {/* DESKTOP LAYOUT (>= md: single clean horizontal 64px row) */}
        {/* ======================================================== */}
        <div className="hidden md:flex items-center justify-between w-full h-16 px-4 md:px-6">
          {/* Right Side: Toggle buttons, Logo & Global Practice Scope Dropdown */}
          <div className="flex items-center gap-3">
            {/* Sidebar Toggle Button (Only for views with sidebar) */}
            {currentUser?.role !== 'doctor' && (
              <button
                type="button"
                onClick={toggleSidebar}
                className="w-10 h-10 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-100 active:scale-95 text-slate-700 shadow-2xs hover:border-slate-300 transition-all flex items-center justify-center cursor-pointer shrink-0"
                title={isSidebarOpen ? 'بستن منوی کناری' : 'باز کردن منوی کناری'}
                aria-label={isSidebarOpen ? 'بستن منوی کناری' : 'باز کردن منوی کناری'}
              >
                {isSidebarOpen ? (
                  <ChevronRight className="w-5 h-5 text-slate-700 transition-transform duration-200" />
                ) : (
                  <ChevronLeft className="w-5 h-5 text-slate-700 transition-transform duration-200" />
                )}
              </button>
            )}

            {/* TopBar Toggle Button (Up / Down) */}
            <button
              type="button"
              onClick={toggleTopBar}
              className="w-10 h-10 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-100 active:scale-95 text-slate-700 shadow-2xs hover:border-slate-300 transition-all flex items-center justify-center cursor-pointer shrink-0"
              title={isTopBarOpen ? 'بستن نوار بالا' : 'باز کردن نوار بالا'}
              aria-label={isTopBarOpen ? 'بستن نوار بالا' : 'باز کردن نوار بالا'}
            >
              {isTopBarOpen ? (
                <ChevronUp className="w-5 h-5 text-slate-700 transition-transform duration-200" />
              ) : (
                <ChevronDown className="w-5 h-5 text-slate-700 transition-transform duration-200" />
              )}
            </button>

            {/* Brand */}
            <div className="flex items-center gap-2.5">
              <div
                style={{ backgroundColor: '#312e81', color: '#ffffff', boxShadow: '0 2px 6px rgba(49, 46, 129, 0.3)' }}
                className="w-10 h-10 rounded-xl text-white flex items-center justify-center font-bold text-lg shrink-0"
              >
                م‌ک
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-800 leading-tight">کلینیک تخصصی متمرکز</h1>
                <p className="text-xs text-slate-500 font-medium">زیبایی & دندانپزشکی</p>
              </div>
            </div>

            {/* Global Synchronized Practice Selector Dropdown */}
            <PracticeScopeDropdown labelPrefix="انتخاب مطب:" />
          </div>

          {/* Middle: Jalali Date Picker for Dashboard & Time Display with Prev/Next navigation */}
          <div className="flex items-center gap-1.5">
            {/* Right Arrow: Previous Day (روز قبل) */}
            <button
              type="button"
              onClick={handlePrevDay}
              className="w-8 h-8 rounded-xl bg-white hover:bg-slate-100 active:bg-slate-200 border border-slate-200 text-slate-600 hover:text-slate-900 shadow-2xs flex items-center justify-center cursor-pointer transition-colors"
              title="روز قبل"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {/* Date & Time Container Box */}
            <div className="flex items-center gap-3 bg-slate-100/70 border border-slate-200 px-3 py-1 rounded-xl text-xs font-medium text-slate-700">
              <div className="flex items-center gap-2 text-slate-600">
                <div className="w-36">
                  <JalaliDatePicker
                    value={dashboardDate || todayStr}
                    onChange={(newDate) => setDashboardDate(newDate || todayStr)}
                  />
                </div>
                {dashboardDate && dashboardDate !== todayStr && (
                  <button
                    type="button"
                    onClick={() => setDashboardDate(todayStr)}
                    className="px-2 py-1 bg-indigo-100 hover:bg-indigo-200 text-indigo-700 rounded-lg text-[10px] font-bold cursor-pointer transition-colors whitespace-nowrap"
                    title="بازگشت به امروز"
                  >
                    امروز
                  </button>
                )}
              </div>
              <div className="w-px h-3.5 bg-slate-300"></div>
              <div className="flex items-center gap-1.5 font-bold text-slate-800 dir-ltr">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>{currentTime || '۱۲:۴۰:۰۰'}</span>
              </div>
            </div>

            {/* Left Arrow: Next Day (روز بعد) */}
            <button
              type="button"
              onClick={handleNextDay}
              className="w-8 h-8 rounded-xl bg-white hover:bg-slate-100 active:bg-slate-200 border border-slate-200 text-slate-600 hover:text-slate-900 shadow-2xs flex items-center justify-center cursor-pointer transition-colors"
              title="روز بعد"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          {/* Left Side: Global Search & Role */}
          <div className="flex items-center gap-3">
            {/* Global Search Button */}
            <button
              onClick={() => setIsGlobalSearchOpen(true)}
              className="flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200/70 text-slate-600 rounded-xl text-xs font-medium border border-slate-200/80 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4 text-slate-500" />
              <span>جستجوی بیمار، پرونده...</span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-semibold bg-white text-slate-500 rounded border border-slate-200 shadow-2xs">
                Cmd+K
              </kbd>
            </button>

            {/* Network Radar Ping Status */}
            <div className="flex items-center gap-1.5" title={isNetworkActive ? 'در حال ارسال و دریافت اطلاعات با سرور' : 'ارتباط با سرور متصل و همگام است'}>
              {isNetworkActive ? (
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 text-xs font-bold animate-pulse shadow-2xs">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-600"></span>
                  </span>
                  <span className="text-[11px]">در حال ارسال...</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 text-xs font-semibold">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span className="text-[11px] text-slate-600">متصل</span>
                </div>
              )}
            </div>

            {/* User Profile & Logout */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-1.5 bg-white rounded-xl border border-slate-200 text-xs">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold ${
                  currentUser?.role === 'doctor' ? 'bg-indigo-100 text-indigo-700' : 'bg-teal-100 text-teal-700'
                }`}>
                  {currentUser?.role === 'doctor' ? 'پ' : 'م'}
                </div>
                <div className="text-right">
                  <p className="font-bold text-slate-800 leading-tight">
                    {currentUser?.name || (currentUser?.role === 'doctor' ? 'پزشک کلینیک' : 'منشی پذیرش')}
                  </p>
                  <p className={`text-[10px] font-medium ${
                    currentUser?.role === 'doctor' ? 'text-indigo-600' : 'text-teal-600'
                  }`}>
                    {currentUser?.role === 'doctor' ? 'پزشک مدیر کلینیک' : 'پرسنل پذیرش کلینیک'}
                  </p>
                </div>
              </div>

              {onLogout && (
                <button
                  onClick={onLogout}
                  className="px-3 py-2 bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 rounded-xl border border-slate-200 hover:border-rose-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                  title="خروج از حساب"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>خروج</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ======================================================== */}
        {/* MOBILE EXPANDED PANEL (< md: 4 clean, spacious rows)     */}
        {/* ======================================================== */}
        <div className="md:hidden flex flex-col p-3.5 space-y-3 bg-white/98 backdrop-blur-2xl rounded-b-3xl border-b border-slate-200 shadow-2xl">
          {/* Row 1: Controls & Practice Scope */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            {/* Right: Toggle Buttons & Logo */}
            <div className="flex items-center gap-2">
              {currentUser?.role !== 'doctor' && (
                <button
                  type="button"
                  onClick={toggleSidebar}
                  className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:scale-95 text-slate-700 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                  title="منوی سایدبار"
                >
                  {isSidebarOpen ? (
                    <ChevronRight className="w-5 h-5 text-slate-700" />
                  ) : (
                    <ChevronLeft className="w-5 h-5 text-slate-700" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={toggleTopBar}
                className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:scale-95 text-slate-700 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                title="بستن نوار بالا"
              >
                <ChevronUp className="w-5 h-5 text-slate-700" />
              </button>

              <div className="flex items-center gap-1.5">
                <div
                  style={{ backgroundColor: '#312e81', color: '#ffffff' }}
                  className="w-9 h-9 rounded-xl text-white flex items-center justify-center font-bold text-sm shadow-2xs"
                >
                  م‌ک
                </div>
                <div>
                  <h1 className="text-xs font-bold text-slate-800 leading-tight">کلینیک متمرکز</h1>
                  <p className="text-[9px] text-slate-400 font-medium">زیبایی & دندانپزشکی</p>
                </div>
              </div>
            </div>

            {/* Left: Practice Scope Dropdown */}
            <PracticeScopeDropdown labelPrefix="" />
          </div>

          {/* Row 2: Date Selector & Live Clock */}
          <div className="flex items-center justify-between gap-2 p-2 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <button
                type="button"
                onClick={handlePrevDay}
                className="w-8 h-8 rounded-xl bg-white hover:bg-slate-100 active:bg-slate-200 border border-slate-200 text-slate-600 shadow-2xs flex items-center justify-center cursor-pointer shrink-0"
                title="روز قبل"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <div className="flex-1 min-w-0">
                <JalaliDatePicker
                  value={dashboardDate || todayStr}
                  onChange={(newDate) => setDashboardDate(newDate || todayStr)}
                />
              </div>

              {dashboardDate && dashboardDate !== todayStr && (
                <button
                  type="button"
                  onClick={() => setDashboardDate(todayStr)}
                  className="px-2 py-1 bg-indigo-100 hover:bg-indigo-200 text-indigo-700 rounded-lg text-[10px] font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  امروز
                </button>
              )}

              <button
                type="button"
                onClick={handleNextDay}
                className="w-8 h-8 rounded-xl bg-white hover:bg-slate-100 active:bg-slate-200 border border-slate-200 text-slate-600 shadow-2xs flex items-center justify-center cursor-pointer shrink-0"
                title="روز بعد"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800 dir-ltr shrink-0 shadow-2xs">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span>{currentTime || '۱۲:۴۰:۰۰'}</span>
            </div>
          </div>

          {/* Row 3: Global Search Bar */}
          <button
            type="button"
            onClick={() => {
              setIsGlobalSearchOpen(true);
              setIsTopBarOpen(false);
            }}
            className="w-full flex items-center justify-between px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 rounded-2xl border border-slate-200 text-xs font-medium text-slate-500 transition-all cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-2.5 text-slate-600">
              <Search className="w-4 h-4 text-slate-400" />
              <span className="text-xs text-slate-500">جستجوی پرونده، نام بیمار، کد ملی...</span>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-white text-[10px] text-slate-400 font-bold border border-slate-200">
              جستجو
            </span>
          </button>

          {/* Row 4: User Profile, Sync Status & Logout */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2 p-1.5 bg-slate-50 rounded-xl border border-slate-200 flex-1 min-w-0">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                  currentUser?.role === 'doctor' ? 'bg-indigo-100 text-indigo-700' : 'bg-teal-100 text-teal-700'
                }`}
              >
                {currentUser?.role === 'doctor' ? 'پ' : 'م'}
              </div>
              <div className="text-right truncate">
                <p className="font-bold text-slate-800 text-xs truncate">
                  {currentUser?.name || (currentUser?.role === 'doctor' ? 'پزشک کلینیک' : 'منشی پذیرش')}
                </p>
                <p className={`text-[10px] font-medium truncate ${
                  currentUser?.role === 'doctor' ? 'text-indigo-600' : 'text-teal-600'
                }`}>
                  {currentUser?.role === 'doctor' ? 'پزشک مدیر کلینیک' : 'پرسنل پذیرش کلینیک'}
                </p>
              </div>
            </div>

            <div
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs shrink-0"
              title={isNetworkActive ? 'در حال ارسال و دریافت اطلاعات با سرور' : 'ارتباط با سرور متصل و همگام است'}
            >
              {isNetworkActive ? (
                <div className="flex items-center gap-1.5 text-amber-700 font-bold text-[11px]">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-600"></span>
                  </span>
                  <span>ارسال...</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-emerald-700 font-semibold text-[11px]">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span className="text-slate-600">متصل</span>
                </div>
              )}
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="p-2 px-3 bg-rose-50 hover:bg-rose-100 active:bg-rose-200 text-rose-600 rounded-xl border border-rose-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 shadow-2xs"
                title="خروج از حساب"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>خروج</span>
              </button>
            )}
          </div>
        </div>
      </header>
    </>
  );
};
