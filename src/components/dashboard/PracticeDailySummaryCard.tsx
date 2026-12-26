import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  Stethoscope,
  Zap,
  PanelRightOpen,
  Users,
  Wallet,
  Pin,
  X,
  CheckCircle2,
  UserCheck,
  XCircle,
  CalendarX,
  ChevronLeft
} from 'lucide-react';
import { AnimatedNumber } from '../common/AnimatedNumber';
import { formatCurrency, toEnglishDigits, toFarsiDigits } from '../../utils/persianUtils';
import type { Appointment, FinancialTransaction, PracticeType, WalkInVisit } from '../../types';

export interface PracticeDailyStats {
  practice: PracticeType;
  label: string;
  shortLabel: string;
  totalVisitors: number;
  settledTotal: number;
  waitingTotal: number;
  presentWaiting: number;
  absentWaiting: number;
  walkInCount: number;
  canceledCount: number;
  rescheduledCount: number;
  checkoutRevenue: number;
  walkInRevenue: number;
  debtCollectionRevenue: number;
  depositRevenue: number;
  refundAmount: number;
  depositAllocatedNote: number;
  totalRevenue: number;
}

interface PracticeDailySummaryCardProps {
  selectedDateLabel: string;
  isToday: boolean;
  normSelectedDate: string;
  appointments: Appointment[];
  walkInVisits: WalkInVisit[];
  transactions: FinancialTransaction[];
  serviceTrxsByAppointmentId: Map<string, FinancialTransaction[]>;
  onExpand: () => void;
}

interface ActivePopover {
  practice: PracticeType;
  left: number;
  top: number;
  pinned: boolean;
}

const PRACTICES_ORDER: Array<{ practice: PracticeType; label: string; shortLabel: string }> = [
  { practice: 'aesthetic', label: 'مطب زیبایی', shortLabel: 'زیبایی' },
  { practice: 'dental', label: 'مطب دندانپزشکی', shortLabel: 'دندانپزشکی' },
  { practice: 'laser', label: 'مطب لیزر', shortLabel: 'لیزر' }
];

const POPOVER_WIDTH = 310;
const VIEWPORT_PADDING = 12;

export const PracticeDailySummaryCard: React.FC<PracticeDailySummaryCardProps> = ({
  normSelectedDate,
  appointments,
  walkInVisits,
  transactions,
  serviceTrxsByAppointmentId,
  onExpand
}) => {
  const [popover, setPopover] = useState<ActivePopover | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const isOverPopoverRef = useRef<boolean>(false);

  // Compute complete per-practice stats for selectedDate (independent of global scope when collapsed)
  const practiceStats = useMemo<PracticeDailyStats[]>(() => {
    const byPractice = new Map<PracticeType, PracticeDailyStats>();

    for (const meta of PRACTICES_ORDER) {
      byPractice.set(meta.practice, {
        practice: meta.practice,
        label: meta.label,
        shortLabel: meta.shortLabel,
        totalVisitors: 0,
        settledTotal: 0,
        waitingTotal: 0,
        presentWaiting: 0,
        absentWaiting: 0,
        walkInCount: 0,
        canceledCount: 0,
        rescheduledCount: 0,
        checkoutRevenue: 0,
        walkInRevenue: 0,
        debtCollectionRevenue: 0,
        depositRevenue: 0,
        refundAmount: 0,
        depositAllocatedNote: 0,
        totalRevenue: 0
      });
    }

    // 1. Appointments for selected date
    for (let i = 0; i < appointments.length; i++) {
      const apt = appointments[i];
      const normDate = toEnglishDigits(apt.date).trim().replace(/\//g, '-');
      if (normDate !== normSelectedDate) continue;
      const bucket = byPractice.get(apt.practice);
      if (!bucket) continue;

      if (apt.status === 'canceled') {
        bucket.canceledCount++;
        continue;
      }
      if (apt.status === 'rescheduled') {
        bucket.rescheduledCount++;
        continue;
      }

      bucket.totalVisitors++;
      const hasOb = (serviceTrxsByAppointmentId.get(apt.id)?.length || 0) > 0;
      if (hasOb || apt.status === 'completed') {
        bucket.settledTotal++;
      } else {
        bucket.waitingTotal++;
        const isPresent =
          apt.presenceStatus === 'present' ||
          (apt.status === 'checked_in' && apt.presenceStatus !== 'absent');
        if (isPresent) {
          bucket.presentWaiting++;
        } else {
          bucket.absentWaiting++;
        }
      }
    }

    // 2. Walk-in visits for selected date
    for (let i = 0; i < walkInVisits.length; i++) {
      const w = walkInVisits[i];
      const normWDate = toEnglishDigits(w.visitDate).trim().replace(/\//g, '-');
      if (normWDate !== normSelectedDate) continue;
      const bucket = byPractice.get(w.practice as PracticeType);
      if (!bucket) continue;

      bucket.walkInCount++;
      bucket.totalVisitors++;
      bucket.settledTotal++;
      if (w.status !== 'converted') {
        bucket.walkInRevenue += w.amount || 0;
      }
    }

    // 3. Financial transactions for selected date (accurate real cash-in, zero double-counting of deposit_allocation)
    for (let i = 0; i < transactions.length; i++) {
      const t = transactions[i];
      const normTDate = toEnglishDigits(t.date || '').trim().replace(/\//g, '-');
      if (normTDate !== normSelectedDate) continue;
      const bucket = byPractice.get(t.practice);
      if (!bucket) continue;

      if (t.trxType === 'service') {
        let actualCash = 0;
        if (Array.isArray(t.payments) && t.payments.length > 0) {
          for (let j = 0; j < t.payments.length; j++) {
            actualCash += t.payments[j].amount || 0;
          }
        } else if (t.posAccount && t.posAccount.includes('بیعانه')) {
          actualCash = 0;
        } else {
          actualCash = t.paidAmount || 0;
        }
        bucket.checkoutRevenue += actualCash;

        const depositPortion = Math.max(0, (t.paidAmount || 0) - actualCash);
        if (depositPortion > 0) {
          bucket.depositAllocatedNote += depositPortion;
        }
      } else if (t.trxType === 'payment') {
        if (t.receiptType === 'deposit') {
          bucket.depositRevenue += t.paidAmount || 0;
        } else if (t.receiptType === 'refund') {
          bucket.refundAmount += Math.abs(t.paidAmount || 0);
        } else if (t.receiptType === 'deposit_allocation') {
          // Already counted on deposit payment day
        } else {
          bucket.debtCollectionRevenue += t.paidAmount || 0;
        }
      }
    }

    const result: PracticeDailyStats[] = [];
    for (const meta of PRACTICES_ORDER) {
      const b = byPractice.get(meta.practice)!;
      b.totalRevenue =
        b.checkoutRevenue +
        b.walkInRevenue +
        b.debtCollectionRevenue +
        b.depositRevenue -
        b.refundAmount;
      result.push(b);
    }
    return result;
  }, [appointments, walkInVisits, transactions, serviceTrxsByAppointmentId, normSelectedDate]);

  const totalVisitorsAll = useMemo(
    () => practiceStats.reduce((sum, s) => sum + s.totalVisitors, 0),
    [practiceStats]
  );

  // Close pinned popover on outside click or Escape
  useEffect(() => {
    if (!popover) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopover(null);
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (
        target.closest('[data-practice-summary-popover="true"]') ||
        target.closest('[data-practice-summary-trigger="true"]')
      ) {
        return;
      }
      setPopover(null);
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('pointerdown', handlePointerDown, true);
    };
  }, [popover]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Position HoverCard cleanly to the LEFT of the right-side card (into the open center space!), falling back below on narrow viewports
  const computePopoverPos = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const estHeight = 330;

    // Prefer opening to the left of the right-side 220px card (since we're in RTL and open space is to its left)
    const spaceLeft = rect.left - VIEWPORT_PADDING;
    let left: number;
    let top: number;

    if (spaceLeft >= POPOVER_WIDTH + 10) {
      left = rect.left - POPOVER_WIDTH - 12;
      top = Math.max(
        VIEWPORT_PADDING,
        Math.min(rect.top - 12, window.innerHeight - estHeight - VIEWPORT_PADDING)
      );
    } else {
      left = Math.max(
        VIEWPORT_PADDING,
        Math.min(rect.left + rect.width / 2 - POPOVER_WIDTH / 2, window.innerWidth - POPOVER_WIDTH - VIEWPORT_PADDING)
      );
      top = Math.min(window.innerHeight - estHeight - VIEWPORT_PADDING, rect.bottom + 8);
    }

    return { left, top: Math.max(VIEWPORT_PADDING, top) };
  };

  const openHoverPopover = (el: HTMLElement, practice: PracticeType) => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setPopover(prev => {
      if (prev && prev.pinned && prev.practice !== practice) return prev;
      const pos = computePopoverPos(el);
      return { practice, ...pos, pinned: prev?.practice === practice ? prev.pinned : false };
    });
  };

  const scheduleHoverClose = () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      if (!isOverPopoverRef.current) {
        setPopover(prev => (prev && prev.pinned ? prev : null));
      }
    }, 120);
  };

  const togglePinPopover = (el: HTMLElement, practice: PracticeType) => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setPopover(prev => {
      if (prev && prev.practice === practice && prev.pinned) {
        return null;
      }
      const pos = computePopoverPos(el);
      return { practice, ...pos, pinned: true };
    });
  };

  const activeStats = popover
    ? practiceStats.find(s => s.practice === popover.practice) || null
    : null;

  return (
    <div
      id="dashboard-appointments-panel"
      className="bg-white/92 backdrop-blur-xs rounded-2xl border border-indigo-200/80 shadow-2xs p-3 space-y-2.5 flex flex-col justify-between min-w-0 transition-all duration-300"
    >
      <div>
        {/* Symmetrical Compact Header (Exact mirror of "سررسیدها" card on the left) */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2 gap-2">
          <button
            type="button"
            onClick={onExpand}
            aria-expanded={false}
            title="باز کردن جدول کامل نوبت‌های روز"
            className="group w-full flex items-center justify-between gap-2 min-w-0 rounded-xl px-1.5 py-1 hover:bg-indigo-50/70 transition-colors cursor-pointer text-right"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                <PanelRightOpen className="w-4 h-4" />
              </span>
              <h3 className="text-xs font-extrabold text-slate-800 group-hover:text-indigo-700 transition-colors truncate">
                نوبت‌های روز
              </h3>
            </div>

            <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200/70 font-bold rounded-md text-xs shrink-0">
              <AnimatedNumber value={totalVisitorsAll} />
            </span>
          </button>
        </div>

        {/* Enriched 3 Practice Rows (Name + Inline Animated Visitor Count & Real Revenue) — exact same fixed height (186px) as "سررسیدها" */}
        <div className="h-[186px] overflow-y-auto overscroll-contain rounded-xl border border-slate-100 divide-y divide-slate-100 flex flex-col">
          {practiceStats.map((st) => {
            const isAesthetic = st.practice === 'aesthetic';
            const isLaser = st.practice === 'laser';
            const isPinned = popover?.practice === st.practice && popover.pinned;
            const isHovered = popover?.practice === st.practice;

            const rowAccent = isLaser
              ? isPinned
                ? 'bg-fuchsia-100/90 border-r-4 border-r-fuchsia-600 text-fuchsia-950'
                : 'bg-fuchsia-50/55 hover:bg-fuchsia-100/75 border-r-4 border-r-fuchsia-600 text-slate-800'
              : isAesthetic
                ? isPinned
                  ? 'bg-purple-100/90 border-r-4 border-r-purple-600 text-purple-950'
                  : 'bg-purple-50/55 hover:bg-purple-100/75 border-r-4 border-r-purple-600 text-slate-800'
                : isPinned
                  ? 'bg-teal-100/90 border-r-4 border-r-teal-600 text-teal-950'
                  : 'bg-teal-50/55 hover:bg-teal-100/75 border-r-4 border-r-teal-600 text-slate-800';

            const badgeAccent = isLaser
              ? 'bg-fuchsia-100 text-fuchsia-900 border-fuchsia-200/80'
              : isAesthetic
                ? 'bg-purple-100 text-purple-900 border-purple-200/80'
                : 'bg-teal-100 text-teal-900 border-teal-200/80';

            return (
              <button
                key={st.practice}
                type="button"
                data-practice-summary-trigger="true"
                onMouseEnter={(e) => openHoverPopover(e.currentTarget, st.practice)}
                onMouseLeave={scheduleHoverClose}
                onClick={(e) => togglePinPopover(e.currentTarget, st.practice)}
                className={`flex-1 w-full text-right px-3 py-2 transition-colors flex flex-col justify-center gap-1 cursor-pointer select-none ${rowAccent}`}
              >
                {/* Row Top: Practice Name + Visitor Count Pill */}
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="inline-flex items-center gap-1.5 min-w-0 font-extrabold text-xs">
                    {isLaser ? (
                      <Zap className="w-3.5 h-3.5 text-fuchsia-600 shrink-0" />
                    ) : isAesthetic ? (
                      <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                    ) : (
                      <Stethoscope className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    )}
                    <span className="truncate">{st.shortLabel}</span>
                  </span>

                  <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-black shrink-0 inline-flex items-center gap-0.5 ${badgeAccent}`}>
                    <AnimatedNumber value={st.totalVisitors} />
                    <span>نفر</span>
                  </span>
                </div>

                {/* Row Bottom: Real Cash-In Revenue + Pin/Chevron indicator */}
                <div className="flex items-center justify-between gap-1.5 w-full">
                  <span
                    className={`text-[11px] font-black dir-ltr inline-flex items-center gap-1 ${
                      st.totalRevenue > 0 ? 'text-emerald-700' : 'text-slate-400 font-bold'
                    }`}
                  >
                    <AnimatedNumber value={st.totalRevenue} format="money" />
                    <span className="text-[9px] font-bold">تومان</span>
                  </span>

                  {isPinned ? (
                    <Pin className="w-3 h-3 text-indigo-600 shrink-0" />
                  ) : (
                    <ChevronLeft
                      className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                        isHovered ? 'text-indigo-600 -translate-x-0.5' : 'text-slate-400'
                      }`}
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Unified Practice Hover / Click-Pinned Detail Card */}
      {popover && activeStats && typeof document !== 'undefined' &&
        createPortal(
          <div
            data-practice-summary-popover="true"
            onMouseEnter={() => {
              isOverPopoverRef.current = true;
              if (closeTimerRef.current !== null) {
                window.clearTimeout(closeTimerRef.current);
                closeTimerRef.current = null;
              }
            }}
            onMouseLeave={() => {
              isOverPopoverRef.current = false;
              if (!popover.pinned) setPopover(null);
            }}
            style={{
              position: 'fixed',
              left: `${popover.left}px`,
              top: `${popover.top}px`,
              width: `${POPOVER_WIDTH}px`,
              zIndex: 9992
            }}
          >
            <div
              style={{ ['--hc-enter-y' as any]: '-4px' }}
              className="clinic-hovercard-popup bg-white/98 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-2xl shadow-slate-900/15 ring-1 ring-slate-900/5 p-3.5 space-y-3 text-right font-vazirmatn text-xs"
            >
              {/* Popover Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center gap-1.5 font-black text-slate-900 text-xs">
                  {activeStats.practice === 'laser' ? (
                    <Zap className="w-4 h-4 text-fuchsia-600" />
                  ) : activeStats.practice === 'aesthetic' ? (
                    <Sparkles className="w-4 h-4 text-purple-600" />
                  ) : (
                    <Stethoscope className="w-4 h-4 text-teal-600" />
                  )}
                  <span>گزارش امروز {activeStats.label}</span>
                </div>

                {popover.pinned ? (
                  <button
                    type="button"
                    onClick={() => setPopover(null)}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[10px] font-bold cursor-pointer"
                  >
                    <Pin className="w-3 h-3" />
                    <X className="w-3 h-3" />
                  </button>
                ) : (
                  <span className="text-[10px] text-slate-400 font-semibold">کلیک = ثابت</span>
                )}
              </div>

              {/* Section 1: Visitors Summary */}
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center gap-1 text-[10px] font-extrabold text-indigo-700">
                  <Users className="w-3.5 h-3.5" />
                  <span>وضعیت مراجعین</span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                    <span className="text-slate-600 font-bold">کل مراجعین:</span>
                    <span className="font-black text-slate-900">
                      <AnimatedNumber value={activeStats.totalVisitors} />
                    </span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-xl bg-emerald-50/70 border border-emerald-100 flex items-center justify-between">
                    <span className="text-emerald-800 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>تسویه:</span>
                    </span>
                    <span className="font-black text-emerald-700">
                      <AnimatedNumber value={activeStats.settledTotal} />
                    </span>
                  </div>
                </div>

                <div className="p-2 rounded-xl bg-amber-50/70 border border-amber-200/70 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-amber-900 font-bold">در انتظار تسویه:</span>
                    <span className="font-black text-amber-800">
                      <AnimatedNumber value={activeStats.waitingTotal} /> نفر
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="flex-1 inline-flex items-center justify-center gap-1 py-0.5 px-2 rounded-lg bg-emerald-100/90 text-emerald-900 font-extrabold text-[10px]">
                      <UserCheck className="w-3 h-3 text-emerald-600" />
                      <span>{toFarsiDigits(activeStats.presentWaiting)} حاضر</span>
                    </span>
                    <span className="flex-1 inline-flex items-center justify-center gap-1 py-0.5 px-2 rounded-lg bg-rose-100/90 text-rose-900 font-extrabold text-[10px]">
                      <XCircle className="w-3 h-3 text-rose-600" />
                      <span>{toFarsiDigits(activeStats.absentWaiting)} غایب</span>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between">
                    <span className="text-slate-500 font-semibold">مراجع بار اول:</span>
                    <span className="font-black text-amber-700">{toFarsiDigits(activeStats.walkInCount)}</span>
                  </div>
                  <div className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between">
                    <span className="text-slate-500 font-semibold flex items-center gap-0.5">
                      <CalendarX className="w-3 h-3 text-rose-400" />
                      <span>لغو/انتقال:</span>
                    </span>
                    <span className="font-black text-rose-600">
                      {toFarsiDigits(activeStats.canceledCount + activeStats.rescheduledCount)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 2: Real Cash-In Revenue Breakdown */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[10px] font-extrabold text-emerald-700">
                    <Wallet className="w-3.5 h-3.5" />
                    <span>دریافتی واقعی امروز</span>
                  </span>
                  <span className="font-black text-emerald-700 text-xs dir-ltr inline-flex items-center gap-1">
                    <AnimatedNumber value={activeStats.totalRevenue} format="money" />
                    <span className="text-[10px] font-bold">تومان</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="px-2 py-1 rounded-lg bg-slate-50 flex flex-col">
                    <span className="text-slate-500">تسویه نوبت‌ها</span>
                    <span className="font-extrabold text-slate-800 dir-ltr text-right">
                      {formatCurrency(activeStats.checkoutRevenue)}
                    </span>
                  </div>
                  <div className="px-2 py-1 rounded-lg bg-slate-50 flex flex-col">
                    <span className="text-slate-500">مراجعین بار اول</span>
                    <span className="font-extrabold text-slate-800 dir-ltr text-right">
                      {formatCurrency(activeStats.walkInRevenue)}
                    </span>
                  </div>
                  <div className="px-2 py-1 rounded-lg bg-slate-50 flex flex-col">
                    <span className="text-slate-500">وصول بدهی‌ها</span>
                    <span className="font-extrabold text-slate-800 dir-ltr text-right">
                      {formatCurrency(activeStats.debtCollectionRevenue)}
                    </span>
                  </div>
                  <div className="px-2 py-1 rounded-lg bg-slate-50 flex flex-col">
                    <span className="text-slate-500">بیعانه جدید امروز</span>
                    <span className="font-extrabold text-slate-800 dir-ltr text-right">
                      {formatCurrency(activeStats.depositRevenue)}
                    </span>
                  </div>
                </div>

                {activeStats.refundAmount > 0 && (
                  <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-rose-50 text-rose-700 text-[10px] font-bold">
                    <span>استرداد امروز:</span>
                    <span className="dir-ltr">-{formatCurrency(activeStats.refundAmount)}</span>
                  </div>
                )}

                {activeStats.depositAllocatedNote > 0 && (
                  <p className="text-[10px] text-indigo-600 bg-indigo-50/70 rounded-lg px-2 py-1 leading-relaxed">
                    کسر از بیعانه‌های قبلی: {formatCurrency(activeStats.depositAllocatedNote)}
                  </p>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
