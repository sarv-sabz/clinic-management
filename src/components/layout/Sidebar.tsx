import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  Wallet,
  Tag,
  Settings,
  Sparkles,
  Stethoscope,
  Building2,
  ChevronLeft,
  ChevronDown,
  Calendar,
  Plus,
  AlertTriangle,
  Clock,
  UserCheck,
  Globe,
  CalendarX,
  CreditCard,
  Receipt,
  History,
  TrendingDown,
  Trash2,
  FolderOpen,
  Palette,
  Sliders,
  Zap
} from 'lucide-react';
import { useClinic, hasPracticeMembership } from '../../context/ClinicContext';
import { toFarsiDigits, getTodayJalaliDate, toEnglishDigits, getCurrentAndNextJalaliWeekRange } from '../../utils/persianUtils';
import { useHashRoute, navigate } from '../../router/hashRouter';

interface NavSubItem {
  id: string;
  label: string;
  route: string;
  icon: any;
  iconColor: string;
  badge?: string | null;
}

interface NavItem {
  id: string;
  label: string;
  icon: any;
  iconColor: string;
  iconBg: string;
  defaultRoute: string;
  badge?: string | null;
  badgeColor?: string;
  subItems?: NavSubItem[];
}

export const Sidebar: React.FC = () => {
  const [route] = useHashRoute();
  const {
    activeView,
    setActiveView,
    scope,
    onlineRequests,
    openNewAppointment,
    openNewWalkIn,
    appointments,
    transactions,
    patients,
    deposits,
    walkInVisits,
    services,
    paymentAccounts,
    expenseCategories,
    isSidebarOpen,
    setIsSidebarOpen,
    isTopBarOpen
  } = useClinic();

  const closeOnMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
  };

  // Close drawer on mobile when Escape key is pressed
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isSidebarOpen && window.innerWidth < 768) {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen, setIsSidebarOpen]);

  const currentCat = route.secretary?.category || activeView;
  
  // Single Open Accordion: initially null (all closed) or matching active category
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);

  // Sync expanded category with current category
  useEffect(() => {
    if (currentCat && ['appointments', 'overdue_hub', 'patients', 'finance', 'services', 'settings', 'test_lab'].includes(currentCat)) {
      setExpandedCategory(currentCat);
    }
  }, [currentCat]);

  // Calculate badge counts
  const todayJalali = getTodayJalaliDate();
  const normToday = toEnglishDigits(todayJalali).trim().replace(/\//g, '-');

  const overdueAptsCount = useMemo(() => {
    return appointments.filter(a => {
      if (scope !== 'unified' && a.practice !== scope) return false;
      if (a.status === 'completed' || a.status === 'canceled' || a.status === 'rescheduled') return false;
      return toEnglishDigits(a.date).trim().replace(/\//g, '-') < normToday;
    }).length;
  }, [appointments, scope, normToday]);

  const overdueDebtsCount = useMemo(() => {
    return transactions.filter(t => {
      if (t.trxType === 'payment') return false;
      if (scope !== 'unified' && t.practice !== scope) return false;
      const linkedPayments = transactions.filter(p =>
        p.trxType === 'payment' &&
        (p.obligationId === t.id || (t.appointmentId && p.appointmentId === t.appointmentId && p.receiptType !== 'deposit'))
      );
      const totalPaid = (t.paidAmount || 0) + linkedPayments.reduce((sum, p) => sum + (p.paidAmount || 0), 0);
      const remaining = Math.max(0, (t.netCost || t.totalCost || 0) - totalPaid);
      if (remaining <= 0) return false;
      const latestPayment = linkedPayments[0];
      const activeDueDate = (latestPayment && latestPayment.debtDueDate) ? latestPayment.debtDueDate : t.debtDueDate;
      if (!activeDueDate) return false;
      return toEnglishDigits(activeDueDate).trim().replace(/\//g, '-') < normToday;
    }).length;
  }, [transactions, scope, normToday]);

  const totalOverdueCount = overdueAptsCount + overdueDebtsCount;
  const pendingRequestsCount = onlineRequests.filter(r => r.status === 'pending').length;
  const canceledNoReplacementCount = appointments.filter(a => {
    const isScope = scope === 'unified' || a.practice === scope;
    return isScope && a.status === 'canceled' && a.cancellationType === 'no_replacement';
  }).length;

  const scopePatients = useMemo(() => {
    return patients.filter(p => scope === 'unified' || hasPracticeMembership(p, scope));
  }, [patients, scope]);

  const activeDepositsCount = useMemo(() => {
    return deposits.filter(d => (scope === 'unified' || d.practice === scope) && d.status === 'active').length;
  }, [deposits, scope]);

  const scopeWalkInsCount = useMemo(() => {
    return walkInVisits.filter(w => scope === 'unified' || w.practice === scope).length;
  }, [walkInVisits, scope]);

  // Valid payments count for permitted week range
  const { startCurrentWeek, endNextWeek } = useMemo(() => getCurrentAndNextJalaliWeekRange(), []);
  const validPaymentsCount = useMemo(() => {
    return transactions.filter(t => {
      if (scope !== 'unified' && t.practice !== scope) return false;
      if (!t.paidAmount || t.paidAmount <= 0) return false;
      const normDate = toEnglishDigits(t.date).trim().replace(/\//g, '-');
      return normDate >= startCurrentWeek && normDate <= endNextWeek;
    }).length;
  }, [transactions, scope, startCurrentWeek, endNextWeek]);

  const debtorsCount = useMemo(() => {
    const patientIdsWithRemainingDebt = new Set<string>();
    for (let i = 0; i < transactions.length; i++) {
      const t = transactions[i];
      if (t.remainingDebt > 0) {
        patientIdsWithRemainingDebt.add(t.patientId);
      }
    }
    let count = 0;
    for (let i = 0; i < scopePatients.length; i++) {
      const p = scopePatients[i];
      if (p.balance < 0 || patientIdsWithRemainingDebt.has(p.id)) {
        count++;
      }
    }
    return count;
  }, [scopePatients, transactions]);

  const dentalServicesCount = useMemo(() => services.filter(s => s.practice === 'dental').length, [services]);
  const aestheticServicesCount = useMemo(() => services.filter(s => s.practice === 'aesthetic').length, [services]);
  const laserServicesCount = useMemo(() => services.filter(s => s.practice === 'laser').length, [services]);
  const paymentAccountsCount = useMemo(() => paymentAccounts.filter(a => scope === 'unified' || a.practice === scope).length, [paymentAccounts, scope]);
  const expenseCategoriesCount = expenseCategories.length;

  const navItems: NavItem[] = [
    {
      id: 'dashboard',
      label: 'صفحه اصلی',
      icon: LayoutDashboard,
      iconColor: '#0284c7',
      iconBg: '#e0f2fe',
      defaultRoute: '#/secretary/dashboard',
      badge: null
    },
    {
      id: 'appointments',
      label: 'نوبت‌دهی',
      icon: CalendarDays,
      iconColor: '#4f46e5',
      iconBg: '#e0e7ff',
      defaultRoute: '#/secretary/appointments/schedule',
      badge: pendingRequestsCount > 0 ? `${toFarsiDigits(pendingRequestsCount)}` : null,
      badgeColor: 'bg-amber-100 text-amber-800',
      subItems: [
        { id: 'schedule', label: 'تقویم زمانی', route: '#/secretary/appointments/schedule', icon: Calendar, iconColor: '#4f46e5' },
        { 
          id: 'online_requests', 
          label: 'درخواست‌های آنلاین', 
          route: '#/secretary/appointments/online_requests', 
          icon: Globe,
          iconColor: '#0284c7',
          badge: pendingRequestsCount > 0 ? `${toFarsiDigits(pendingRequestsCount)} جدید` : null
        },
        { 
          id: 'canceled', 
          label: 'نوبت‌های لغوشده', 
          route: '#/secretary/appointments/canceled', 
          icon: CalendarX,
          iconColor: '#e11d48',
          badge: canceledNoReplacementCount > 0 ? toFarsiDigits(canceledNoReplacementCount) : null
        }
      ]
    },
    {
      id: 'overdue_hub',
      label: 'پیگیری‌های معوق',
      icon: Clock,
      iconColor: '#e11d48',
      iconBg: '#ffe4e6',
      defaultRoute: '#/secretary/overdue_hub/appointments',
      badge: totalOverdueCount > 0 ? `${toFarsiDigits(totalOverdueCount)}` : null,
      badgeColor: 'bg-rose-100 text-rose-800 border border-rose-200',
      subItems: [
        { 
          id: 'appointments', 
          label: 'نوبت‌های معوق', 
          route: '#/secretary/overdue_hub/appointments', 
          icon: CalendarX,
          iconColor: '#d97706',
          badge: overdueAptsCount > 0 ? toFarsiDigits(overdueAptsCount) : null
        },
        { 
          id: 'debts', 
          label: 'مطالبات و بدهی‌ها', 
          route: '#/secretary/overdue_hub/debts', 
          icon: CreditCard,
          iconColor: '#e11d48',
          badge: overdueDebtsCount > 0 ? toFarsiDigits(overdueDebtsCount) : null
        }
      ]
    },
    {
      id: 'patients',
      label: 'پرونده بیماران',
      icon: Users,
      iconColor: '#16a34a',
      iconBg: '#dcfce7',
      defaultRoute: '#/secretary/patients/directory',
      badge: null,
      subItems: [
        { 
          id: 'directory', 
          label: 'پرونده‌ها', 
          route: '#/secretary/patients/directory', 
          icon: FolderOpen,
          iconColor: '#2563eb',
          badge: scopePatients.length > 0 ? toFarsiDigits(scopePatients.length) : null
        },
        { 
          id: 'faulty_records', 
          label: 'پرونده‌های دارای خطا', 
          route: '#/secretary/patients/faulty_records', 
          icon: AlertTriangle,
          iconColor: '#e11d48'
        },
        { 
          id: 'deposits', 
          label: 'بیعانه‌ها', 
          route: '#/secretary/patients/deposits', 
          icon: Wallet,
          iconColor: '#059669',
          badge: activeDepositsCount > 0 ? toFarsiDigits(activeDepositsCount) : null
        },
        { 
          id: 'walk_in_visits', 
          label: 'مراجعین بار اول', 
          route: '#/secretary/patients/walk_in_visits', 
          icon: UserCheck,
          iconColor: '#d97706',
          badge: scopeWalkInsCount > 0 ? toFarsiDigits(scopeWalkInsCount) : null
        },
        { 
          id: 'deleted_patients', 
          label: 'بیماران حذفی', 
          route: '#/secretary/patients/deleted_patients', 
          icon: Trash2,
          iconColor: '#e11d48'
        }
      ]
    },
    {
      id: 'finance',
      label: 'مدیریت مالی',
      icon: Wallet,
      iconColor: '#d97706',
      iconBg: '#fef3c7',
      defaultRoute: '#/secretary/finance/payments',
      badge: null,
      subItems: [
        { 
          id: 'payments', 
          label: 'دفتر پرداختی‌ها', 
          route: '#/secretary/finance/payments', 
          icon: Receipt,
          iconColor: '#059669',
          badge: validPaymentsCount > 0 ? toFarsiDigits(validPaymentsCount) : null
        },
        { 
          id: 'debts', 
          label: 'لیست بدهی‌ها', 
          route: '#/secretary/finance/debts', 
          icon: CreditCard,
          iconColor: '#e11d48',
          badge: debtorsCount > 0 ? toFarsiDigits(debtorsCount) : null
        },
        { 
          id: 'manual_payment', 
          label: 'ثبت مبالغ گذشته', 
          route: '#/secretary/finance/manual_payment', 
          icon: History,
          iconColor: '#4f46e5'
        },
        { 
          id: 'expenses', 
          label: 'هزینه‌های جاری', 
          route: '#/secretary/finance/expenses', 
          icon: TrendingDown,
          iconColor: '#ea580c'
        }
      ]
    },
    {
      id: 'services',
      label: 'مدیریت خدمات',
      icon: Tag,
      iconColor: '#0d9488',
      iconBg: '#ccfbf1',
      defaultRoute: '#/secretary/services/dental',
      badge: null,
      subItems: [
        { 
          id: 'dental', 
          label: 'خدمات دندانپزشکی', 
          route: '#/secretary/services/dental', 
          icon: Stethoscope,
          iconColor: '#0d9488',
          badge: toFarsiDigits(dentalServicesCount)
        },
        { 
          id: 'aesthetic', 
          label: 'خدمات زیبایی', 
          route: '#/secretary/services/aesthetic', 
          icon: Sparkles,
          iconColor: '#9333ea',
          badge: toFarsiDigits(aestheticServicesCount)
        },
        { 
          id: 'laser', 
          label: 'خدمات لیزر', 
          route: '#/secretary/services/laser', 
          icon: Zap,
          iconColor: '#e11d48',
          badge: toFarsiDigits(laserServicesCount)
        }
      ]
    },
    {
      id: 'settings',
      label: 'تنظیمات کلینیک',
      icon: Settings,
      iconColor: '#475569',
      iconBg: '#e2e8f0',
      defaultRoute: '#/secretary/settings/shifts',
      badge: null,
      subItems: [
        { 
          id: 'shifts', 
          label: 'ساعات کاری و شیفت‌ها', 
          route: '#/secretary/settings/shifts', 
          icon: Clock,
          iconColor: '#4f46e5'
        },
        { 
          id: 'payment_accounts', 
          label: 'حساب‌ها و کارتخوان‌ها', 
          route: '#/secretary/settings/payment_accounts', 
          icon: CreditCard,
          iconColor: '#059669',
          badge: toFarsiDigits(paymentAccountsCount)
        },
        { 
          id: 'expense_categories', 
          label: 'دسته‌بندی هزینه‌ها', 
          route: '#/secretary/settings/expense_categories', 
          icon: Tag,
          iconColor: '#9333ea',
          badge: toFarsiDigits(expenseCategoriesCount)
        }
      ]
    },
    {
      id: 'test_lab',
      label: 'آزمایشگاه و تست‌ها',
      icon: Palette,
      iconColor: '#ec4899',
      iconBg: '#fdf2f8',
      defaultRoute: '#/secretary/test_lab/compatibility',
      badge: 'تست',
      badgeColor: 'bg-pink-100 text-pink-700',
      subItems: [
        {
          id: 'compatibility',
          label: 'سازگاری و کدهای رنگ (HEX)',
          route: '#/secretary/test_lab/compatibility',
          icon: Sliders,
          iconColor: '#8b5cf6'
        },
        {
          id: 'animations',
          label: 'انیمیشن‌ها و ترنزیشن‌ها',
          route: '#/secretary/test_lab/animations',
          icon: Sparkles,
          iconColor: '#ec4899'
        }
      ]
    }
  ];

  // Visual tokens for practice scope
  const scopeConfig = {
    unified: {
      bg: 'bg-gradient-to-br from-indigo-50 via-slate-50 to-indigo-100/50',
      border: 'border-indigo-200',
      text: 'text-indigo-950',
      subText: 'text-indigo-600',
      badgeBg: 'bg-indigo-100 text-indigo-700',
      Icon: Building2,
      label: 'کل کلینیک',
      subLabel: 'زیبایی & دندانپزشکی'
    },
    aesthetic: {
      bg: 'bg-gradient-to-br from-purple-50 via-slate-50 to-purple-100/50',
      border: 'border-purple-200',
      text: 'text-purple-950',
      subText: 'text-purple-600',
      badgeBg: 'bg-purple-100 text-purple-700',
      Icon: Sparkles,
      label: 'داخلی و زیبایی',
      subLabel: 'مطب ۱ (پوست و زیبایی)'
    },
    dental: {
      bg: 'bg-gradient-to-br from-teal-50 via-slate-50 to-teal-100/50',
      border: 'border-teal-200',
      text: 'text-teal-950',
      subText: 'text-teal-600',
      badgeBg: 'bg-teal-100 text-teal-700',
      Icon: Stethoscope,
      label: 'دندانپزشکی',
      subLabel: 'مطب ۲ (دندانپزشکی)'
    },
    laser: {
      bg: 'bg-gradient-to-br from-rose-50 via-slate-50 to-rose-100/50',
      border: 'border-rose-200',
      text: 'text-rose-950',
      subText: 'text-rose-600',
      badgeBg: 'bg-rose-100 text-rose-700',
      Icon: Zap,
      label: 'اپراتور لیزر',
      subLabel: 'مطب ۳ (لیزر و پوست)'
    }
  };

  const currentScope = scopeConfig[scope];
  const ScopeIcon = currentScope.Icon;

  return (
    <>
      {/* Mobile Backdrop Overlay - allows tapping outside to dismiss drawer on mobile */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className={`fixed inset-0 ${isTopBarOpen ? 'top-16' : 'top-0'} bg-slate-900/40 backdrop-blur-xs z-30 md:hidden animate-in fade-in duration-200`}
          aria-hidden="true"
        />
      )}

      <aside
        style={{
          backgroundColor: '#f8fafc',
          borderLeft: isSidebarOpen ? '1.5px solid #cbd5e1' : 'none'
        }}
        className={`
          flex flex-col justify-between
          ${isTopBarOpen ? 'h-[calc(100vh-4rem)] top-16' : 'h-screen top-0'}
          fixed md:sticky right-0 z-40 md:z-20
          transition-all duration-300 ease-in-out
          overflow-y-auto
          ${
            isSidebarOpen
              ? 'translate-x-0 w-72 max-w-[85vw] shadow-2xl md:shadow-none md:w-64 md:opacity-100 md:shrink-0 pointer-events-auto'
              : 'translate-x-full md:translate-x-0 md:w-0 md:opacity-0 md:overflow-hidden md:border-none pointer-events-none'
          }
        `}
      >
      <div className="p-3.5 space-y-4">

        {/* Practice Scope Indicator */}
        <div className={`p-3 rounded-xl ${currentScope.bg} border ${currentScope.border} shadow-2xs space-y-1.5 transition-all duration-200`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">حوزه فعال سیستم</span>
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${currentScope.badgeBg}`}>
              {scope === 'unified' ? 'مشترک' : scope === 'aesthetic' ? 'مطب ۱' : scope === 'dental' ? 'مطب ۲' : 'مطب ۳'}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className={`p-1.5 rounded-lg bg-white shadow-2xs border ${currentScope.border}`}>
              <ScopeIcon className={`w-4 h-4 ${currentScope.subText}`} />
            </div>
            <div>
              <p className={`text-xs font-black ${currentScope.text} leading-tight`}>{currentScope.label}</p>
              <p className="text-[10px] text-slate-500 font-medium">{currentScope.subLabel}</p>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }} className="p-2.5 rounded-xl space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
              <Plus className="w-3.5 h-3.5 text-indigo-600" />
              <span>ثبت سریع</span>
            </span>
          </div>
          <div className="grid gap-1.5">
            <button
              onClick={() => openNewAppointment()}
              style={{
                backgroundColor: '#4f46e5',
                color: '#ffffff',
                boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)'
              }}
              className="flex items-center justify-center gap-1.5 px-2 py-2 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-colors cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>نوبت جدید</span>
            </button>
            <button
              onClick={() => openNewWalkIn()}
              style={{
                background: 'linear-gradient(90deg, #d97706, #b45309)',
                color: '#ffffff',
                boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)'
              }}
              className="flex items-center justify-center gap-1.5 px-2 py-2 hover:brightness-110 active:brightness-95 text-white rounded-lg text-[11px] font-bold transition-all cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>مراجع بار اول</span>
            </button>
          </div>
        </div>

        {/* Navigation List */}
        <nav className="space-y-1.5 pt-1">
          <div className="px-2 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            منوی اصلی
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const currentCat = route.secretary?.category || activeView;
            const isActive = currentCat === item.id;
            const hasSubItems = Boolean(item.subItems && item.subItems.length > 0);
            const isExpanded = expandedCategory === item.id;

            const handleParentClick = () => {
              if (hasSubItems) {
                if (isExpanded) {
                  // Single accordion: toggle close
                  setExpandedCategory(null);
                } else {
                  // Single accordion: close previous and open this one
                  setExpandedCategory(item.id);
                  setActiveView(item.id);
                  navigate(item.defaultRoute);
                }
              } else {
                setExpandedCategory(null);
                setActiveView(item.id);
                navigate(item.defaultRoute);
                closeOnMobile();
              }
            };

            return (
              <div key={item.id} className="space-y-1">
                <button
                  onClick={handleParentClick}
                  style={
                    isActive
                      ? {
                          background: 'linear-gradient(90deg, #1e293b, #0f172a)',
                          border: '1px solid #0f172a',
                          color: '#ffffff',
                          boxShadow: '0 2px 4px rgba(15, 23, 42, 0.15)'
                        }
                      : {
                          backgroundColor: '#ffffff',
                          border: '1px solid #e2e8f0',
                          color: '#334155'
                        }
                  }
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-200 cursor-pointer hover:border-slate-300"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      style={{
                        backgroundColor: isActive ? 'rgba(255, 255, 255, 0.15)' : item.iconBg,
                        color: isActive ? '#ffffff' : item.iconColor
                      }}
                      className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="font-bold">{item.label}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {item.badge && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] ${item.badgeColor || 'bg-slate-200 text-slate-700'}`}>
                        {item.badge}
                      </span>
                    )}

                    {hasSubItems ? (
                      <ChevronDown
                        style={{
                          transform: isExpanded ? 'rotate(0deg)' : 'rotate(90deg)',
                          transition: 'transform 0.35s cubic-bezier(0.4, 0, 0.2, 1)',
                          color: isActive ? '#94a3b8' : '#64748b'
                        }}
                        className="w-3.5 h-3.5"
                      />
                    ) : (
                      isActive && <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                </button>

                {/* Sub-items (Single Open Accordion with smooth transition and colorful icons) */}
                {hasSubItems && item.subItems && (
                  <div
                    style={{
                      maxHeight: isExpanded ? `${item.subItems.length * 48 + 24}px` : '0px',
                      opacity: isExpanded ? 1 : 0,
                      overflow: 'hidden',
                      transition: 'max-height 0.4s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s ease, margin 0.3s ease',
                      pointerEvents: isExpanded ? 'auto' : 'none',
                      marginTop: isExpanded ? '4px' : '0px'
                    }}
                    className="mr-3 pr-2.5 border-r-2 border-slate-300 space-y-1"
                  >
                    {item.subItems.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive =
                        isActive &&
                        (route.secretary?.subOption === sub.id ||
                          (!route.secretary?.subOption && sub.id === item.subItems![0].id) ||
                          (sub.id === 'payments' && route.secretary?.subOption === 'transactions') ||
                          (sub.id === 'online_requests' && route.secretary?.subOption === 'requests') ||
                          (sub.id === 'canceled' && route.secretary?.subOption === 'canceled_no_replacement'));

                      return (
                        <button
                          key={sub.id}
                          onClick={() => {
                            setActiveView(item.id);
                            navigate(sub.route);
                            closeOnMobile();
                          }}
                          style={
                            isSubActive
                              ? {
                                  backgroundColor: '#4f46e5',
                                  color: '#ffffff',
                                  boxShadow: '0 2px 4px rgba(79, 70, 229, 0.2)'
                                }
                              : {
                                  backgroundColor: '#ffffff',
                                  border: '1px solid #f1f5f9',
                                  color: '#334155'
                                }
                          }
                          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all duration-150 cursor-pointer hover:border-slate-300"
                        >
                          <div className="flex items-center gap-2">
                            <SubIcon
                              style={{ color: isSubActive ? '#ffffff' : sub.iconColor }}
                              className="w-3.5 h-3.5 shrink-0"
                            />
                            <span>{sub.label}</span>
                          </div>

                          {sub.badge && (
                            <span
                              style={
                                isSubActive
                                  ? { backgroundColor: 'rgba(255, 255, 255, 0.25)', color: '#ffffff' }
                                  : { backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0' }
                              }
                              className="px-1.5 py-0.5 rounded-full text-[10px] font-black"
                            >
                              {sub.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Footer Info */}
      <div className="p-3 border-t border-slate-100 text-[11px] text-slate-400 font-medium text-center">
        سامانه هوشمند کلینیک متمرکز
        <p className="text-[10px] text-slate-400/80 mt-0.5">زیبایی & دندانپزشکی</p>
      </div>
    </aside>
    </>
  );
};
