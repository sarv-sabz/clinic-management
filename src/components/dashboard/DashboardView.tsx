import React, { useEffect, useMemo, useState } from 'react';
import {
  Globe,
  CheckCircle2,
  Sparkles, Zap,
  Stethoscope,
  Receipt,
  UserCheck,
  CreditCard,
  CalendarX,
  XCircle,
  Users,
  Wallet,
  Clock,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  ChevronDown
} from 'lucide-react';
import { useClinic, hasPracticeMembership, getPatientFileNumberDisplay } from '../../context/ClinicContext';
import { formatCurrency, toFarsiDigits, getTodayJalaliDate, toEnglishDigits, formatJalaliDateDisplay } from '../../utils/persianUtils';
import { navigate } from '../../router/hashRouter';
import { GravityStarsBackground } from '../common/GravityStarsBackground';
import { PracticeDailySummaryCard } from './PracticeDailySummaryCard';
import type { PresenceStatus, Appointment, WalkInVisit, Patient, FinancialTransaction } from '../../types';

export const DashboardView: React.FC = () => {
  const {
    scope,
    appointments,
    patients,
    onlineRequests,
    transactions,
    deposits,
    walkInVisits,
    openNewDeposit,
    updateAppointmentPresenceStatus,
    openQuickCheckout,
    openPaymentCollection,
    openCancelAppointment,
    openPatientProfile,
    setActiveView,
    setAppointmentsTab,
    dashboardDate,
    setPendingUnattendedTab
  } = useClinic();

  // Collapsible state for the right-side Appointments ("نوبت‌های امروز") panel
  const [isAppointmentsCollapsed, setIsAppointmentsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('clinic_dashboard_appointments_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleAppointmentsCollapsed = () => {
    setIsAppointmentsCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('clinic_dashboard_appointments_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Collapsible state for the left-side Overdue Debts ("سررسیدها") panel
  const [isDebtsCollapsed, setIsDebtsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('clinic_dashboard_debts_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  // Single-open accordion item inside the collapsed "سررسیدها" strip (reveals ONLY the debt amount)
  const [expandedDuePatientId, setExpandedDuePatientId] = useState<string | null>(null);

  const toggleDebtsCollapsed = () => {
    setIsDebtsCollapsed(prev => {
      const next = !prev;
      if (!next) {
        setExpandedDuePatientId(null);
      }
      try {
        localStorage.setItem('clinic_dashboard_debts_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    setExpandedDuePatientId(null);
  }, [dashboardDate, scope]);

  // 1. Pre-indexed maps & memoized scope filters (eliminates O(P*T) nested loops)
  const patientById = useMemo(() => {
    const map = new Map<string, Patient>();
    for (let i = 0; i < patients.length; i++) {
      map.set(patients[i].id, patients[i]);
    }
    return map;
  }, [patients]);

  const filteredAppointments = useMemo(
    () => appointments.filter(a => scope === 'unified' || a.practice === scope),
    [appointments, scope]
  );

  const filteredPatients = useMemo(
    () => patients.filter(p => hasPracticeMembership(p, scope)),
    [patients, scope]
  );

  const filteredOnlineRequests = useMemo(
    () => onlineRequests.filter(r => scope === 'unified' || r.targetPractice === scope),
    [onlineRequests, scope]
  );

  const filteredDeposits = useMemo(
    () => deposits.filter(d => scope === 'unified' || d.practice === scope),
    [deposits, scope]
  );

  const activeDepositsCount = useMemo(
    () => filteredDeposits.filter(d => d.status === 'active').length,
    [filteredDeposits]
  );

  const todayJalali = getTodayJalaliDate();
  const normToday = toEnglishDigits(todayJalali).trim().replace(/\//g, '-');

  // Pre-index transactions in O(T) so all dashboard metrics & rows run in O(1)
  const trxIndex = useMemo(() => {
    const serviceTrxsByAppointmentId = new Map<string, FinancialTransaction[]>();
    const obligationsByPatientId = new Map<string, FinancialTransaction[]>();
    const paymentsByPatientId = new Map<string, FinancialTransaction[]>();
    const paymentsByObligationId = new Map<string, FinancialTransaction[]>();
    const nonDepositPaymentsByAppointmentId = new Map<string, FinancialTransaction[]>();
    const allObligations: FinancialTransaction[] = [];

    for (let i = 0; i < transactions.length; i++) {
      const t = transactions[i];
      if (t.trxType === 'payment') {
        let pList = paymentsByPatientId.get(t.patientId);
        if (!pList) { pList = []; paymentsByPatientId.set(t.patientId, pList); }
        pList.push(t);

        if (t.obligationId) {
          let oList = paymentsByObligationId.get(t.obligationId);
          if (!oList) { oList = []; paymentsByObligationId.set(t.obligationId, oList); }
          oList.push(t);
        }
        if (t.appointmentId && t.receiptType !== 'deposit') {
          let aList = nonDepositPaymentsByAppointmentId.get(t.appointmentId);
          if (!aList) { aList = []; nonDepositPaymentsByAppointmentId.set(t.appointmentId, aList); }
          aList.push(t);
        }
      } else {
        allObligations.push(t);
        let oList = obligationsByPatientId.get(t.patientId);
        if (!oList) { oList = []; obligationsByPatientId.set(t.patientId, oList); }
        oList.push(t);

        if (t.trxType === 'service' && t.appointmentId) {
          let sList = serviceTrxsByAppointmentId.get(t.appointmentId);
          if (!sList) { sList = []; serviceTrxsByAppointmentId.set(t.appointmentId, sList); }
          sList.push(t);
        }
      }
    }

    const obligationDetailsById = new Map<string, {
      ob: FinancialTransaction;
      linkedPayments: FinancialTransaction[];
      remainingDebt: number;
      activeDueDate?: string;
    }>();

    for (let i = 0; i < allObligations.length; i++) {
      const ob = allObligations[i];
      const byOb = paymentsByObligationId.get(ob.id) || [];
      const byApt = ob.appointmentId ? (nonDepositPaymentsByAppointmentId.get(ob.appointmentId) || []) : [];

      let linkedPayments: FinancialTransaction[];
      if (byApt.length === 0) {
        linkedPayments = byOb;
      } else if (byOb.length === 0) {
        linkedPayments = byApt;
      } else {
        const seen = new Set<string>();
        linkedPayments = [];
        for (const p of byOb) {
          if (!seen.has(p.id)) { seen.add(p.id); linkedPayments.push(p); }
        }
        for (const p of byApt) {
          if (!seen.has(p.id)) { seen.add(p.id); linkedPayments.push(p); }
        }
      }

      let linkedSum = 0;
      for (let j = 0; j < linkedPayments.length; j++) {
        linkedSum += linkedPayments[j].paidAmount || 0;
      }
      const totalPaidOnObligation = (ob.paidAmount || 0) + linkedSum;
      const baseCost = ob.netCost !== undefined ? ob.netCost : (ob.totalCost || 0);
      const remainingDebt = Math.max(0, baseCost - totalPaidOnObligation);
      const latestPayment = linkedPayments[0];
      const activeDueDate = (latestPayment && latestPayment.debtDueDate) ? latestPayment.debtDueDate : ob.debtDueDate;

      obligationDetailsById.set(ob.id, {
        ob,
        linkedPayments,
        remainingDebt,
        activeDueDate
      });
    }

    return {
      serviceTrxsByAppointmentId,
      obligationsByPatientId,
      paymentsByPatientId,
      allObligations,
      obligationDetailsById
    };
  }, [transactions]);

  // Unattended Appointments: past date (< today) & status not completed, canceled, rescheduled
  const unattendedAppointmentsCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < filteredAppointments.length; i++) {
      const a = filteredAppointments[i];
      if (a.status === 'completed' || a.status === 'canceled' || a.status === 'rescheduled') continue;
      const normDate = toEnglishDigits(a.date).trim().replace(/\//g, '-');
      if (normDate < normToday) count++;
    }
    return count;
  }, [filteredAppointments, normToday]);

  // Unattended Debts: obligations with remaining debt > 0 and active due date < today
  const unattendedDebtsCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < trxIndex.allObligations.length; i++) {
      const ob = trxIndex.allObligations[i];
      if (scope !== 'unified' && ob.practice !== scope) continue;
      const info = trxIndex.obligationDetailsById.get(ob.id);
      if (!info || info.remainingDebt <= 0 || !info.activeDueDate) continue;
      if (toEnglishDigits(info.activeDueDate).trim().replace(/\//g, '-') < normToday) {
        count++;
      }
    }
    return count;
  }, [trxIndex, scope, normToday]);

  // 2. Operational Summary Metrics & Strict Date Filter
  const selectedDate = dashboardDate || todayJalali;
  const isToday = selectedDate === todayJalali;
  const normSelectedDate = toEnglishDigits(selectedDate).trim().replace(/\//g, '-');

  const todayAppointments = useMemo(() => {
    return filteredAppointments
      .filter(a => toEnglishDigits(a.date).trim().replace(/\//g, '-') === normSelectedDate)
      .sort((a, b) => {
        const timeA = toEnglishDigits(a.timeSlot || '').trim();
        const timeB = toEnglishDigits(b.timeSlot || '').trim();
        if (timeA !== timeB) {
          return timeA.localeCompare(timeB, undefined, { numeric: true });
        }
        return (a.id || '').localeCompare(b.id || '');
      });
  }, [filteredAppointments, normSelectedDate]);

  // Calculate approximate 30-min slot time for first-time visitors (e.g. 10:11 -> 10:00)
  const getNearestSlotTime = (timeStr: string | null | undefined): string => {
    if (!timeStr) return '10:00';
    const clean = toEnglishDigits(timeStr).trim();
    const parts = clean.split(':');
    const h = parseInt(parts[0], 10) || 0;
    const m = parseInt(parts[1], 10) || 0;
    const slotM = m < 30 ? '00' : '30';
    return `${String(h).padStart(2, '0')}:${slotM}`;
  };

  const combinedTodayFlow = useMemo(() => {
    const todayWalkInItems = walkInVisits
      .filter(w => {
        const normWDate = toEnglishDigits(w.visitDate).trim().replace(/\//g, '-');
        const matchesDate = normWDate === normSelectedDate;
        const matchesScope = scope === 'unified' || w.practice === scope;
        return matchesDate && matchesScope;
      })
      .map(w => ({
        flowType: 'walk_in' as const,
        id: w.id,
        timeSlot: getNearestSlotTime(w.visitTime),
        exactTime: w.visitTime,
        patientName: w.patientName,
        patientMobile: w.mobile,
        patientId: w.convertedPatientId || null,
        practice: w.practice as 'aesthetic' | 'dental',
        rawApt: null as Appointment | null,
        rawWalkIn: w
      }));

    const todayAppointmentItems = todayAppointments.map(apt => ({
      flowType: 'appointment' as const,
      id: apt.id,
      timeSlot: apt.timeSlot,
      exactTime: null as string | null,
      patientName: apt.patientName,
      patientMobile: apt.patientMobile,
      patientId: apt.patientId,
      practice: apt.practice,
      rawApt: apt,
      rawWalkIn: null as WalkInVisit | null
    }));

    return [...todayAppointmentItems, ...todayWalkInItems].sort((a, b) => {
      const getStatusWeight = (status?: string) => {
        if (status === 'canceled') return 2;
        if (status === 'rescheduled') return 1;
        return 0;
      };
      const weightA = getStatusWeight(a.rawApt?.status);
      const weightB = getStatusWeight(b.rawApt?.status);
      if (weightA !== weightB) {
        return weightA - weightB;
      }
      const timeA = toEnglishDigits(a.timeSlot || '').trim();
      const timeB = toEnglishDigits(b.timeSlot || '').trim();
      if (timeA !== timeB) {
        return timeA.localeCompare(timeB, undefined, { numeric: true });
      }
      return a.id.localeCompare(b.id);
    });
  }, [todayAppointments, walkInVisits, normSelectedDate, scope]);

  const { activeTodayAppointments, completedCount, presentCount, absentCount } = useMemo(() => {
    const active = todayAppointments.filter(a => a.status !== 'canceled' && a.status !== 'rescheduled');
    let completed = 0;
    let present = 0;
    let nonCompleted = 0;
    for (let i = 0; i < active.length; i++) {
      const a = active[i];
      if (a.status === 'completed') {
        completed++;
      } else {
        nonCompleted++;
        if (a.presenceStatus === 'present' || (a.status === 'checked_in' && a.presenceStatus !== 'absent')) {
          present++;
        }
      }
    }
    return {
      activeTodayAppointments: active,
      completedCount: completed,
      presentCount: present,
      absentCount: nonCompleted - present
    };
  }, [todayAppointments]);

  // Daily debtors & settled debtors for selectedDate computed in O(P) using pre-indexed maps
  const { overdueDebtors, overdueDebtorRows, settledDebtorsToday } = useMemo(() => {
    const overdue: Patient[] = [];
    const overdueIds = new Set<string>();
    const rows: Array<{
      patient: Patient;
      liveRemainingDebt: number;
      targetTrx: FinancialTransaction | null;
      targetPractice: Patient['primaryPractice'];
    }> = [];
    const settled: Patient[] = [];

    for (let i = 0; i < filteredPatients.length; i++) {
      const p = filteredPatients[i];
      const pObTrxs = trxIndex.obligationsByPatientId.get(p.id);
      const pPayTrxs = trxIndex.paymentsByPatientId.get(p.id);
      if (!pObTrxs && !pPayTrxs) continue;

      let activeDueSelected: FinancialTransaction | null = null;
      let liveRemainingDebt = 0;
      let firstOb: FinancialTransaction | null = null;

      if (pObTrxs && pObTrxs.length > 0) {
        firstOb = pObTrxs[0];
        for (let j = 0; j < pObTrxs.length; j++) {
          const info = trxIndex.obligationDetailsById.get(pObTrxs[j].id);
          if (!info) continue;
          if (info.remainingDebt > 0) {
            liveRemainingDebt += info.remainingDebt;
            if (!activeDueSelected && info.activeDueDate) {
              const normDueDate = toEnglishDigits(info.activeDueDate).trim().replace(/\//g, '-');
              if (normDueDate === normSelectedDate) {
                activeDueSelected = info.ob;
              }
            }
          }
        }
      }

      if (activeDueSelected) {
        overdue.push(p);
        overdueIds.add(p.id);
        const targetTrx = activeDueSelected || firstOb;
        rows.push({
          patient: p,
          liveRemainingDebt,
          targetTrx,
          targetPractice: targetTrx ? targetTrx.practice : p.primaryPractice
        });
        continue;
      }

      // Check if dues for selectedDate were settled / handled
      let isSettledToday = false;

      if (pObTrxs) {
        for (let j = 0; j < pObTrxs.length; j++) {
          const ob = pObTrxs[j];
          const info = trxIndex.obligationDetailsById.get(ob.id);
          if (!info) continue;

          const origDue = ob.debtDueDate ? toEnglishDigits(ob.debtDueDate).trim().replace(/\//g, '-') : '';
          if (origDue === normSelectedDate && info.remainingDebt <= 0) {
            isSettledToday = true;
            break;
          }

          const hadPastDueToday = info.linkedPayments.some(lp => {
            const lpDue = lp.debtDueDate ? toEnglishDigits(lp.debtDueDate).trim().replace(/\//g, '-') : '';
            return lpDue === normSelectedDate;
          });
          if (
            hadPastDueToday &&
            (info.remainingDebt <= 0 ||
              (info.activeDueDate && toEnglishDigits(info.activeDueDate).trim().replace(/\//g, '-') !== normSelectedDate))
          ) {
            isSettledToday = true;
            break;
          }
        }
      }

      if (!isSettledToday && pPayTrxs) {
        for (let j = 0; j < pPayTrxs.length; j++) {
          const pay = pPayTrxs[j];
          const payDate = pay.date ? toEnglishDigits(pay.date).trim().replace(/\//g, '-') : '';
          if (payDate === normSelectedDate && Boolean(pay.obligationId || pay.debtDueDate)) {
            isSettledToday = true;
            break;
          }
        }
      }

      if (isSettledToday && !overdueIds.has(p.id)) {
        settled.push(p);
      }
    }

    return { overdueDebtors: overdue, overdueDebtorRows: rows, settledDebtorsToday: settled };
  }, [filteredPatients, trxIndex, normSelectedDate]);

  const hasActiveDues = overdueDebtors.length > 0;
  const hasSettledDues = settledDebtorsToday.length > 0;
  // Only show the debts table/card if there are active dues OR dues that were handled for this date
  const showDebtsSection = hasActiveDues || hasSettledDues;

  // Pending Online Requests
  const pendingOnlineRequests = useMemo(
    () => filteredOnlineRequests.filter(r => r.status === 'pending'),
    [filteredOnlineRequests]
  );

  // Presence & Status Renderer for Dashboard Table
  const renderPresenceButton = (apt: Appointment) => {
    const hasOb = (trxIndex.serviceTrxsByAppointmentId.get(apt.id)?.length || 0) > 0;

    if (hasOb || apt.status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[10px] font-bold">
          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
          <span>تکمیل</span>
        </span>
      );
    }

    if (apt.status === 'rescheduled') {
      return (
        <div className="flex flex-col items-start gap-0.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[10px] font-bold">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>نوبت جدید</span>
          </span>
          {apt.cancellationReason && (
            <span className="text-[10px] text-slate-500 font-medium truncate max-w-[130px]">
              {apt.cancellationReason}
            </span>
          )}
        </div>
      );
    }

    if (apt.status === 'canceled') {
      return (
        <div className="flex flex-col items-start gap-0.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[10px] font-bold">
            <XCircle className="w-3 h-3 text-rose-600" />
            <span>لغو شد</span>
          </span>
          {apt.cancellationReason && (
            <span className="text-[10px] text-slate-500 font-medium truncate max-w-[130px]">
              {apt.cancellationReason}
            </span>
          )}
        </div>
      );
    }

    const isPresent = apt.presenceStatus === 'present' || (apt.status === 'checked_in' && apt.presenceStatus !== 'absent');

    const handleTogglePresence = (e: React.MouseEvent) => {
      e.stopPropagation();

      const nextStatus: PresenceStatus = isPresent ? 'absent' : 'present';
      updateAppointmentPresenceStatus(apt.id, nextStatus);
    };

    if (isPresent) {
      return (
        <button
          type="button"
          onClick={handleTogglePresence}
          className="px-2.5 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 font-extrabold rounded-lg text-[10px] flex items-center gap-1 transition-colors cursor-pointer"
          title='برای تغییر به "عدم حضور" کلیک کنید'
        >
          <UserCheck className="w-3 h-3 text-emerald-600" />
          <span>حضور</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={handleTogglePresence}
        className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300 font-extrabold rounded-lg text-[10px] flex items-center gap-1 transition-colors cursor-pointer"
        title='برای تغییر به "حضور" کلیک کنید'
      >
        <XCircle className="w-3 h-3 text-rose-600" />
        <span>عدم حضور</span>
      </button>
    );
  };

  // Gravity stars are vibrant & mouse-interactive only when both operational tables are collapsed
  const isAnyTableExpanded = !isAppointmentsCollapsed || (showDebtsSection && !isDebtsCollapsed);

  return (
    <div className="relative min-h-[calc(100vh-105px)] pb-12">
      {/* Interactive Gravity Stars Canvas Background */}
      <GravityStarsBackground
        interactive={!isAnyTableExpanded}
        dimmed={isAnyTableExpanded}
        starsCount={68}
        starsSize={2.3}
        starsOpacity={0.72}
        glowIntensity={11}
        movementSpeed={0.28}
        mouseInfluence={140}
        gravityStrength={80}
        className="absolute inset-0 -inset-x-3 sm:-inset-x-4 md:-inset-x-6 -top-3 sm:-top-4 md:-top-6 z-0 rounded-2xl"
      />

      <div className="relative z-10 space-y-5">

      {/* Operational Summary Cards (Fully Clickable & Interactive with Upward Reveal) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">

        {/* Card 1: Today's / Selected Date Appointments (Desktop only, hidden on mobile) */}
        <div
          onClick={() => {
            setAppointmentsTab('schedule');
            setActiveView('appointments');
            navigate('#/secretary/appointments/schedule');
          }}
          className="group relative h-36 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-xl hover:border-blue-400 p-3.5 hidden md:flex flex-col justify-between overflow-hidden cursor-pointer transition-all duration-300 select-none"
        >
          {/* Card Header (Always visible at top): Title + Icon */}
          <div className="relative z-20 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 group-hover:text-blue-600 transition-colors">
              {isToday ? 'نوبتهای امروز' : `نوبتهای ${formatJalaliDateDisplay(selectedDate)}`}
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-all duration-300 shadow-2xs shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>

          {/* Default State Bottom Hint */}
          <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400 font-medium group-hover:opacity-0 group-focus-within:opacity-0 transition-opacity duration-200 pt-2 border-t border-slate-100/70">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
              <span>مشاهده وضعیت نوبتها</span>
            </span>
            <span className="text-[10px] text-blue-500 font-bold">جزئیات ↑</span>
          </div>

          {/* Upward Reveal Panel */}
          <div className="absolute inset-x-0 bottom-0 top-[46px] p-3.5 pt-2 bg-gradient-to-t from-white via-white to-blue-50/40 backdrop-blur-xs flex flex-col justify-between z-10 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] translate-y-full group-hover:translate-y-0 group-focus-within:translate-y-0 border-t border-slate-100 shadow-lg">
            <div className="text-xl font-black text-slate-800 leading-tight">
              {toFarsiDigits(activeTodayAppointments.length)}
              <span className="text-xs font-medium text-slate-500 mr-1">نوبت فعال</span>
            </div>

            <div className="flex items-center gap-1 text-[10px] font-bold flex-wrap pt-1">
              <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded">
                {toFarsiDigits(presentCount)} حاضر
              </span>
              <span className="px-1.5 py-0.5 bg-rose-100 text-rose-800 rounded">
                {toFarsiDigits(absentCount)} غایب
              </span>
              <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">
                {toFarsiDigits(completedCount)} انجامشده
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Unattended Appointments (نوبت‌های رسیدگی‌نشده) - Hidden on mobile */}
        <div
          onClick={() => {
            setPendingUnattendedTab('appointments');
            setActiveView('overdue_hub');
            navigate('#/secretary/overdue_hub');
          }}
          className="group relative h-36 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-xl hover:border-amber-400 p-3.5 hidden md:flex flex-col justify-between overflow-hidden cursor-pointer transition-all duration-300 select-none"
        >
          {/* Card Header (Always visible at top): Title + Icon */}
          <div className="relative z-20 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 group-hover:text-amber-600 transition-colors">
              نوبت‌های رسیدگی‌نشده
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:bg-amber-600 group-hover:text-white transition-all duration-300 shadow-2xs shrink-0">
              <CalendarX className="w-4 h-4" />
            </div>
          </div>

          {/* Default State Bottom Hint */}
          <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400 font-medium group-hover:opacity-0 group-focus-within:opacity-0 transition-opacity duration-200 pt-2 border-t border-slate-100/70">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              <span>نوبت‌های بلاتکلیف</span>
            </span>
            <span className="text-[10px] text-amber-600 font-bold">جزئیات ↑</span>
          </div>

          {/* Upward Reveal Panel */}
          <div className="absolute inset-x-0 bottom-0 top-[46px] p-3.5 pt-2 bg-gradient-to-t from-white via-white to-amber-50/40 backdrop-blur-xs flex flex-col justify-between z-10 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] translate-y-full group-hover:translate-y-0 group-focus-within:translate-y-0 border-t border-slate-100 shadow-lg">
            <div className="text-xl font-black text-amber-600 flex items-center justify-between leading-tight">
              <span>
                {toFarsiDigits(unattendedAppointmentsCount)} <span className="text-xs font-medium text-slate-500">نوبت</span>
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 text-[10px] font-bold group-hover:bg-amber-600 group-hover:text-white transition-colors">
                پیگیری ←
              </span>
            </div>
            <p className="text-[11px] font-medium text-slate-500 mt-1 line-clamp-2 leading-relaxed">
              نوبت‌های گذشته بدون تعیین تکلیف حضور یا لغو
            </p>
          </div>
        </div>

        {/* Card 3: Unattended Debts (مطالبات رسیدگی‌نشده) - Hidden on mobile */}
        <div
          onClick={() => {
            setPendingUnattendedTab('debts');
            setActiveView('overdue_hub');
            navigate('#/secretary/overdue_hub');
          }}
          className="group relative h-36 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-xl hover:border-rose-400 p-3.5 hidden md:flex flex-col justify-between overflow-hidden cursor-pointer transition-all duration-300 select-none"
        >
          {/* Card Header (Always visible at top): Title + Icon */}
          <div className="relative z-20 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 group-hover:text-rose-600 transition-colors">
              مطالبات رسیدگی‌نشده
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center group-hover:bg-rose-600 group-hover:text-white transition-all duration-300 shadow-2xs shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>

          {/* Default State Bottom Hint */}
          <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400 font-medium group-hover:opacity-0 group-focus-within:opacity-0 transition-opacity duration-200 pt-2 border-t border-slate-100/70">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
              <span>بدهی‌های معوق بیماران</span>
            </span>
            <span className="text-[10px] text-rose-600 font-bold">جزئیات ↑</span>
          </div>

          {/* Upward Reveal Panel */}
          <div className="absolute inset-x-0 bottom-0 top-[46px] p-3.5 pt-2 bg-gradient-to-t from-white via-white to-rose-50/40 backdrop-blur-xs flex flex-col justify-between z-10 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] translate-y-full group-hover:translate-y-0 group-focus-within:translate-y-0 border-t border-slate-100 shadow-lg">
            <div className="text-xl font-black text-rose-600 flex items-center justify-between leading-tight">
              <span>
                {toFarsiDigits(unattendedDebtsCount)} <span className="text-xs font-medium text-slate-500">مطالبه</span>
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-900 text-[10px] font-bold group-hover:bg-rose-600 group-hover:text-white transition-colors">
                پیگیری ←
              </span>
            </div>
            <p className="text-[11px] font-medium text-slate-500 mt-1 line-clamp-2 leading-relaxed">
              تعهدات مالی و بدهی‌های بیماران با سررسید گذشته
            </p>
          </div>
        </div>

        {/* Card 4: Online Requests - Hidden on mobile */}
        <div
          onClick={() => {
            setAppointmentsTab('online_requests');
            setActiveView('appointments');
            navigate('#/secretary/appointments/online_requests');
          }}
          className="group relative h-36 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-xl hover:border-indigo-400 p-3.5 hidden md:flex flex-col justify-between overflow-hidden cursor-pointer transition-all duration-300 select-none"
        >
          {/* Card Header (Always visible at top): Title + Icon */}
          <div className="relative z-20 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 group-hover:text-indigo-600 transition-colors">
              درخواست‌های آنلاین
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-all duration-300 shadow-2xs shrink-0">
              <Globe className="w-4 h-4" />
            </div>
          </div>

          {/* Default State Bottom Hint */}
          <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400 font-medium group-hover:opacity-0 group-focus-within:opacity-0 transition-opacity duration-200 pt-2 border-t border-slate-100/70">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
              <span>رزروهای اینترنتی</span>
            </span>
            <span className="text-[10px] text-indigo-600 font-bold">جزئیات ↑</span>
          </div>

          {/* Upward Reveal Panel */}
          <div className="absolute inset-x-0 bottom-0 top-[46px] p-3.5 pt-2 bg-gradient-to-t from-white via-white to-indigo-50/40 backdrop-blur-xs flex flex-col justify-between z-10 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] translate-y-full group-hover:translate-y-0 group-focus-within:translate-y-0 border-t border-slate-100 shadow-lg">
            <div className="text-xl font-black text-indigo-600 leading-tight">
              {toFarsiDigits(pendingOnlineRequests.length)} <span className="text-xs font-medium text-slate-500">درخواست</span>
            </div>
            <p className="text-[11px] font-medium text-slate-500 mt-1 line-clamp-2 leading-relaxed">
              درخواست‌های رزرو نیازمند بررسی و تأیید زمان
            </p>
          </div>
        </div>

        {/* Card 5: Pay Deposit (پرداخت بیعانه) - Kept visible on both mobile and desktop */}
        <div
          onClick={() => openNewDeposit()}
          className="group relative h-28 md:h-36 bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-xl hover:border-emerald-400 p-3.5 flex flex-col justify-between overflow-hidden cursor-pointer transition-all duration-300 select-none"
        >
          {/* Card Header (Always visible at top): Title + Icon */}
          <div className="relative z-20 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 group-hover:text-emerald-600 transition-colors">
              پرداخت بیعانه
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-all duration-300 shadow-2xs shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>

          {/* Default State Bottom Hint */}
          <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400 font-medium group-hover:opacity-0 group-focus-within:opacity-0 transition-opacity duration-200 pt-2 border-t border-slate-100/70">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>پیش‌پرداخت نوبت‌ها</span>
              <span className="text-emerald-700 font-bold mr-1">({toFarsiDigits(activeDepositsCount)} فعال)</span>
            </span>
            <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">+ ثبت بیعانه</span>
          </div>

          {/* Upward Reveal Panel */}
          <div className="absolute inset-x-0 bottom-0 top-[46px] p-3.5 pt-2 bg-gradient-to-t from-white via-white to-emerald-50/40 backdrop-blur-xs flex flex-col justify-between z-10 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] translate-y-full group-hover:translate-y-0 group-focus-within:translate-y-0 border-t border-slate-100 shadow-lg">
            <div className="text-xl font-black text-emerald-600 flex items-center justify-between leading-tight">
              <span>
                {toFarsiDigits(activeDepositsCount)} <span className="text-xs font-medium text-slate-500">بیعانه فعال</span>
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-bold group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                + ثبت بیعانه
              </span>
            </div>
            <p className="text-[11px] font-medium text-slate-500 mt-1 line-clamp-2 leading-relaxed">
              ثبت پیش‌پرداخت برای نوبت یا خدمت آینده
            </p>
          </div>
        </div>

      </div>

      {/* Main Operational Tables Grid — Symmetrical 240px collapsed boxes ("نوبت‌های روز" on right, "سررسیدها" on left) with open center for Gravity Stars */}
      <div
        className={`grid grid-cols-1 ${
          showDebtsSection
            ? isAppointmentsCollapsed && isDebtsCollapsed
              ? 'xl:grid-cols-[240px_minmax(0,1fr)_240px]'
              : !isAppointmentsCollapsed && isDebtsCollapsed
                ? 'xl:grid-cols-[minmax(0,1fr)_240px]'
                : isAppointmentsCollapsed && !isDebtsCollapsed
                  ? 'xl:grid-cols-[240px_minmax(0,1fr)]'
                  : '2xl:grid-cols-2'
            : isAppointmentsCollapsed
              ? 'xl:grid-cols-[240px_minmax(0,1fr)]'
              : ''
        } gap-5 min-w-0 items-start transition-all duration-300`}
      >

        {/* Table 1: Today's Appointments (Full Table OR Symmetrical Collapsed "نوبت‌های روز" Box) */}
        {isAppointmentsCollapsed ? (
          <PracticeDailySummaryCard
            selectedDateLabel={formatJalaliDateDisplay(selectedDate)}
            isToday={isToday}
            normSelectedDate={normSelectedDate}
            appointments={appointments}
            walkInVisits={walkInVisits}
            transactions={transactions}
            serviceTrxsByAppointmentId={trxIndex.serviceTrxsByAppointmentId}
            onExpand={toggleAppointmentsCollapsed}
          />
        ) : (
        <div className="bg-white/92 backdrop-blur-xs rounded-2xl border border-slate-200 shadow-2xs p-4 space-y-3 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 mb-3 gap-2">
              <button
                type="button"
                onClick={toggleAppointmentsCollapsed}
                aria-expanded={true}
                title="جمع کردن جدول به حالت خلاصه ۳ مطب"
                className="group flex items-center gap-2 min-w-0 rounded-xl px-1.5 py-1 -mr-1.5 hover:bg-slate-50 transition-colors cursor-pointer text-right"
              >
                <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 group-hover:bg-indigo-100 group-hover:text-indigo-700 flex items-center justify-center shrink-0 transition-colors">
                  <PanelRightClose className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-bold text-slate-800 group-hover:text-indigo-700 transition-colors truncate">
                  {isToday ? 'نوبت‌های امروز' : `نوبت‌های ${formatJalaliDateDisplay(selectedDate)}`}
                </h3>
                <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 font-bold rounded-md text-xs shrink-0">
                  {toFarsiDigits(combinedTodayFlow.length)} نوبت و مراجع
                </span>
              </button>
              <span className="text-[11px] text-slate-400 font-medium shrink-0">
                {isToday ? 'جریان عملیاتی امروز' : `جریان عملیاتی ${formatJalaliDateDisplay(selectedDate)}`}
              </span>
            </div>

            {combinedTodayFlow.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-xs">
                {isToday
                  ? 'هیچ نوبت یا مراجعه‌ای برای مطب انتخابی در تاریخ امروز ثبت نشده است.'
                  : `هیچ نوبت یا مراجعه‌ای برای مطب انتخابی در تاریخ ${formatJalaliDateDisplay(selectedDate)} ثبت نشده است.`}
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[380px] overflow-y-auto rounded-xl border border-slate-100">
                <table className="w-full text-xs text-right border-collapse min-w-[660px]">
                  <thead className="sticky top-0 bg-slate-50 z-10 shadow-2xs">
                    <tr className="text-slate-600 font-bold border-b border-slate-200">
                      <th className="py-2.5 px-3 whitespace-nowrap">ساعت</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">بیمار و تماس</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">شماره پرونده</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">مطب</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">خدمت</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">وضعیت حضور</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap">عملیات / پرداختی</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {combinedTodayFlow.map((item) => {
                      if (item.flowType === 'walk_in') {
                        const w = item.rawWalkIn!;
                        const isLaser = false;
                        const isAesthetic = w.practice === 'aesthetic';
                        const convPatient = w.convertedPatientId ? patientById.get(w.convertedPatientId) || null : null;
                        return (
                          <tr
                            key={item.id}
                            style={{ backgroundColor: '#fef3c7', borderRight: '4px solid #f59e0b' }}
                            className="hover:brightness-95 transition-all text-amber-950 font-bold"
                          >
                            <td className="py-3 px-3 font-bold dir-ltr text-right shrink-0 whitespace-nowrap">
                              <span className="text-sm font-black text-amber-950">{toFarsiDigits(item.timeSlot)}</span>
                              <div className="text-[10px] text-amber-800 font-bold">تسویه: {toFarsiDigits(w.visitTime)}</div>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className="font-extrabold text-slate-900">{w.patientName}</span>
                              <p className="text-[11px] text-slate-700 font-semibold dir-ltr text-right">
                                {toFarsiDigits(w.mobile)}
                              </p>
                            </td>
                            <td className="py-3 px-3 font-bold dir-ltr text-right whitespace-nowrap">
                              {convPatient ? (
                                <span
                                  onClick={() => openPatientProfile(convPatient.id)}
                                  data-patient-hover-id={convPatient.id}
                                  className="text-indigo-700 hover:underline cursor-pointer"
                                  title="مشاهده پرونده رسمی"
                                >
                                  {toFarsiDigits(getPatientFileNumberDisplay(convPatient, w.practice))}
                                </span>
                              ) : (
                                <span
                                  style={{
                                    backgroundColor: '#fef3c7',
                                    color: '#92400e',
                                    border: '1px solid #f59e0b'
                                  }}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-black shadow-2xs"
                                >
                                  <UserCheck className="w-3.5 h-3.5 shrink-0" style={{ color: '#b45309', strokeWidth: 2.5 }} />
                                  <span>مراجع بار اول</span>
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <div className="flex items-center gap-1">
                                {isLaser ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-fuchsia-200/80 text-fuchsia-900 text-[10px] font-bold">
                                  <Zap className="w-3 h-3 text-fuchsia-700" />
                                  <span>مطب ۳ - لیزر</span>
                                </span>
                              ) : isAesthetic ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-200/80 text-purple-900 text-[10px] font-bold">
                                  <Sparkles className="w-3 h-3 text-purple-700" />
                                  <span>زیبایی</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-teal-200/80 text-teal-900 text-[10px] font-bold">
                                  <Stethoscope className="w-3 h-3 text-teal-700" />
                                  <span>دندانپزشکی</span>
                                </span>
                              )}
                              </div>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className="text-[11px] font-bold text-amber-950 max-w-[160px] truncate block" title={w.serviceName || 'ویزیت مراجع بار اول'}>
                                {w.serviceName || 'ویزیت مراجع بار اول'}
                              </span>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>تکمیل</span>
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <div className="flex flex-col items-center justify-center gap-0.5">
                                {w.status === 'converted' ? (
                                  <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-lg">
                                    متصل به پرونده
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-bold text-amber-800">تسویه‌شده</span>
                                )}
                                {w.amount > 0 && (
                                  <span className="text-[11px] font-black text-emerald-700 dir-ltr">
                                    {formatCurrency(w.amount)}
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      }

                      // Regular Appointment
                      const apt = item.rawApt!;
                      const isLaser = apt.practice === 'laser';
                      const isAesthetic = apt.practice === 'aesthetic';
                      const aptServiceTrxs = trxIndex.serviceTrxsByAppointmentId.get(apt.id) || [];
                      const hasOb = aptServiceTrxs.length > 0;
                      const displayServiceName = hasOb
                        ? Array.from(new Set(aptServiceTrxs.map(t => t.serviceName).filter(Boolean))).join('، ')
                        : (apt.serviceName || '-');
                      const settledPaidAmount = hasOb
                        ? aptServiceTrxs.reduce((sum, t) => sum + (t.currentPaidAmount !== undefined ? t.currentPaidAmount : (t.paidAmount || 0)), 0)
                        : 0;
                      const rowClass = isLaser
                        ? 'bg-fuchsia-100/70 hover:bg-fuchsia-100/90 border-r-4 border-r-fuchsia-600 text-fuchsia-950'
                        : isAesthetic
                          ? 'bg-purple-100/70 hover:bg-purple-100/90 border-r-4 border-r-purple-600 text-purple-950'
                          : 'bg-teal-100/70 hover:bg-teal-100/90 border-r-4 border-r-teal-600 text-teal-950';

                      return (
                        <tr key={apt.id} className={`${rowClass} transition-colors`}>
                          <td className="py-3 px-3 font-bold text-slate-900 dir-ltr text-right shrink-0 whitespace-nowrap">
                            {toFarsiDigits(apt.timeSlot)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <p
                              onClick={() => openPatientProfile(apt.patientId)}
                              data-patient-hover-id={apt.patientId}
                              className="font-bold text-slate-900 hover:text-indigo-600 hover:underline cursor-pointer transition-colors"
                              title="مشاهده پرونده بیمار"
                            >
                              {apt.patientName}
                            </p>
                            <p className="text-[11px] text-slate-700 font-semibold dir-ltr text-right">
                              {toFarsiDigits(apt.patientMobile)}
                            </p>
                          </td>
                          <td className="py-3 px-3 font-bold text-indigo-700 dir-ltr text-right whitespace-nowrap">
                            {toFarsiDigits(
                              (() => {
                                const p = patientById.get(apt.patientId);
                                return p ? getPatientFileNumberDisplay(p, apt.practice) : (apt.fileNumber || '-');
                              })()
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              {isLaser ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-fuchsia-200/80 text-fuchsia-900 text-[10px] font-bold">
                                  <Zap className="w-3 h-3 text-fuchsia-700" />
                                  <span>مطب ۳ - لیزر</span>
                                </span>
                              ) : isAesthetic ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-200/80 text-purple-900 text-[10px] font-bold">
                                  <Sparkles className="w-3 h-3 text-purple-700" />
                                  <span>زیبایی</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-teal-200/80 text-teal-900 text-[10px] font-bold">
                                  <Stethoscope className="w-3 h-3 text-teal-700" />
                                  <span>دندانپزشکی</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`text-[11px] font-bold max-w-[165px] truncate block ${displayServiceName === '-' ? 'text-slate-400' : 'text-slate-800'}`}
                              title={displayServiceName}
                            >
                              {displayServiceName}
                            </span>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {renderPresenceButton(apt)}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              {apt.status !== 'completed' && apt.status !== 'canceled' && apt.status !== 'rescheduled' && !hasOb && (
                                <>
                                  <button
                                    onClick={() => openQuickCheckout(apt)}
                                    className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                                    title="ثبت تسویه مالی"
                                  >
                                    <Receipt className="w-3 h-3" />
                                    <span>تسویه</span>
                                  </button>

                                  <button
                                    onClick={() => openCancelAppointment(apt)}
                                    className="p-1.5 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                                    title="لغو / تغییر نوبت"
                                  >
                                    <CalendarX className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {(hasOb || apt.status === 'completed') && (
                                <div className="flex flex-col items-center justify-center gap-0.5">
                                  <span className="text-[10px] text-slate-500 font-bold">تسویه‌شده</span>
                                  {hasOb && (
                                    <span className={`text-[11px] font-black dir-ltr ${settledPaidAmount > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                                      {formatCurrency(settledPaidAmount)}
                                    </span>
                                  )}
                                </div>
                              )}
                              {apt.status === 'rescheduled' && !hasOb && (
                                <span className="text-[10px] text-slate-500 font-bold">انتقال‌یافته</span>
                              )}
                              {apt.status === 'canceled' && !hasOb && (
                                <span className="text-[10px] text-slate-500 font-bold">لغوشده</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
        )}

        {/* Transparent center spacer when BOTH panels are collapsed so they sit symmetrically at far right & far left */}
        {showDebtsSection && isAppointmentsCollapsed && isDebtsCollapsed && (
          <div aria-hidden="true" className="hidden xl:block pointer-events-none" />
        )}

        {/* Table 2: Active Overdue Debts OR Handled/Settled Success Banner (Collapsible into compact "سررسیدها" names strip) */}
        {showDebtsSection && (
          hasActiveDues ? (
            <div
              id="dashboard-debts-panel"
              className={`bg-white/92 backdrop-blur-xs rounded-2xl border shadow-2xs flex flex-col justify-between min-w-0 transition-all duration-300 ${
                isDebtsCollapsed
                  ? 'border-rose-200/80 p-3 space-y-2.5'
                  : 'border-slate-200 p-4 space-y-3'
              }`}
            >
              <div>
                <div className={`flex items-center justify-between border-b border-slate-100 ${isDebtsCollapsed ? 'pb-2 mb-2' : 'pb-2.5 mb-3'} gap-2`}>
                  <button
                    type="button"
                    onClick={toggleDebtsCollapsed}
                    aria-expanded={!isDebtsCollapsed}
                    aria-controls="dashboard-debts-content"
                    title={isDebtsCollapsed ? 'باز کردن جدول کامل بدهی‌ها و مطالبات سررسیدشده' : 'جمع کردن به حالت خلاصه «سررسیدها»'}
                    className={`group flex items-center gap-2 min-w-0 rounded-xl transition-colors cursor-pointer text-right ${
                      isDebtsCollapsed
                        ? 'w-full justify-between px-1.5 py-1 hover:bg-rose-50/70'
                        : 'px-1.5 py-1 -mr-1.5 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        isDebtsCollapsed
                          ? 'bg-rose-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white'
                          : 'bg-slate-100 text-slate-600 group-hover:bg-rose-100 group-hover:text-rose-700'
                      }`}>
                        {isDebtsCollapsed ? (
                          <PanelLeftOpen className="w-4 h-4" />
                        ) : (
                          <PanelLeftClose className="w-4 h-4" />
                        )}
                      </span>
                      <h3
                        id="dashboard-debts-heading"
                        className={`font-bold text-slate-800 group-hover:text-rose-700 transition-colors truncate ${
                          isDebtsCollapsed ? 'text-xs font-extrabold' : 'text-sm'
                        }`}
                      >
                        {isDebtsCollapsed ? 'سررسیدها' : 'بدهی‌ها و مطالبات سررسیدشده'}
                      </h3>
                    </div>

                    <span className="px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200/70 font-bold rounded-md text-xs shrink-0">
                      {isDebtsCollapsed
                        ? toFarsiDigits(overdueDebtors.length)
                        : `${toFarsiDigits(overdueDebtors.length)} پرونده`}
                    </span>
                  </button>

                  {!isDebtsCollapsed && (
                    <span className="text-[11px] text-slate-400 font-medium shrink-0">
                      {isToday ? 'اقدام امروز' : `اقدام ${formatJalaliDateDisplay(selectedDate)}`}
                    </span>
                  )}
                </div>

                <div id="dashboard-debts-content">
                  {isDebtsCollapsed ? (
                    <div
                      role="region"
                      aria-labelledby="dashboard-debts-heading"
                      tabIndex={0}
                      className="h-[186px] overflow-y-auto overscroll-contain rounded-xl border border-slate-100 divide-y divide-slate-100"
                    >
                      {overdueDebtorRows.map(({ patient, liveRemainingDebt, targetPractice }) => {
                        const isLaser = targetPractice === 'laser';
                        const isAesthetic = targetPractice === 'aesthetic';
                        const isItemOpen = expandedDuePatientId === patient.id;
                        const compactRowClass = isLaser
                          ? 'bg-fuchsia-50/70 hover:bg-fuchsia-100/80 border-r-4 border-r-fuchsia-600'
                          : isAesthetic
                            ? 'bg-purple-50/70 hover:bg-purple-100/80 border-r-4 border-r-purple-600'
                            : 'bg-teal-50/70 hover:bg-teal-100/80 border-r-4 border-r-teal-600';

                        return (
                          <div key={patient.id} className={`transition-colors ${compactRowClass}`}>
                            <button
                              type="button"
                              aria-expanded={isItemOpen}
                              onClick={() =>
                                setExpandedDuePatientId(prev => (prev === patient.id ? null : patient.id))
                              }
                              className="w-full text-right px-3 py-2.5 text-xs font-bold text-slate-800 hover:text-indigo-700 transition-colors flex items-center justify-between gap-1.5 cursor-pointer select-none"
                            >
                              <span className="truncate">{patient.name}</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
                                  isItemOpen ? 'rotate-180 text-rose-600' : ''
                                }`}
                              />
                            </button>

                            <div
                              className={`grid transition-all duration-200 ease-out ${
                                isItemOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                              }`}
                            >
                              <div className="overflow-hidden">
                                <div className="px-3 pb-2.5 pt-0.5">
                                  <div className="bg-white/90 border border-rose-200/80 rounded-lg px-2.5 py-1.5 text-center shadow-2xs">
                                    <span className="text-xs font-black text-rose-700 dir-ltr inline-block">
                                      {formatCurrency(liveRemainingDebt)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      role="region"
                      aria-labelledby="dashboard-debts-heading"
                      tabIndex={0}
                      className="overflow-x-auto max-h-[380px] overflow-y-auto overscroll-contain rounded-xl border border-slate-100"
                    >
                      <table className="w-full text-xs text-right border-collapse min-w-[500px]">
                        <thead className="sticky top-0 bg-slate-50 z-10 shadow-2xs">
                          <tr className="text-slate-600 font-bold border-b border-slate-200">
                            <th className="py-2.5 px-3 whitespace-nowrap">بیمار و تماس</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">شماره پرونده</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">مطب</th>
                            <th className="py-2.5 px-3 text-rose-700 whitespace-nowrap">باقیمانده</th>
                            <th className="py-2.5 px-3 text-center whitespace-nowrap">عملیات</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium">
                          {overdueDebtorRows.map(({ patient, liveRemainingDebt, targetTrx, targetPractice }) => {
                            const isLaser = targetPractice === 'laser';
                            const isAesthetic = targetPractice === 'aesthetic';
                            const rowClass = isLaser
                              ? 'bg-fuchsia-100/70 hover:bg-fuchsia-100/90 border-r-4 border-r-fuchsia-600 text-fuchsia-950 font-medium'
                              : isAesthetic
                                ? 'bg-purple-100/70 hover:bg-purple-100/90 border-r-4 border-r-purple-600 text-purple-950 font-medium'
                                : 'bg-teal-100/70 hover:bg-teal-100/90 border-r-4 border-r-teal-600 text-teal-950 font-medium';

                            return (
                              <tr key={patient.id} className={`${rowClass} transition-colors`}>
                                <td className="py-3 px-3 whitespace-nowrap">
                                  <p
                                    onClick={() => openPatientProfile(patient)}
                                    data-patient-hover-id={patient.id}
                                    className="font-bold text-slate-900 hover:text-indigo-600 hover:underline cursor-pointer transition-colors"
                                    title="مشاهده پرونده بیمار"
                                  >
                                    {patient.name}
                                  </p>
                                  <p className="text-[11px] text-slate-600 font-semibold dir-ltr text-right">
                                    {toFarsiDigits(patient.mobile)}
                                  </p>
                                </td>
                                <td className="py-3 px-3 font-bold text-indigo-700 dir-ltr text-right whitespace-nowrap">
                                  {toFarsiDigits(getPatientFileNumberDisplay(patient, targetPractice))}
                                </td>
                                <td className="py-3 px-3 whitespace-nowrap">
                                  {isLaser ? (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-fuchsia-200/80 text-fuchsia-900 text-[10px] font-bold">
                                      <Zap className="w-3 h-3 text-fuchsia-700" />
                                      <span>مطب ۳ - لیزر</span>
                                    </span>
                                  ) : isAesthetic ? (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-200/80 text-purple-900 text-[10px] font-bold">
                                      <Sparkles className="w-3 h-3 text-purple-700" />
                                      <span>زیبایی</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-teal-200/80 text-teal-900 text-[10px] font-bold">
                                      <Stethoscope className="w-3 h-3 text-teal-700" />
                                      <span>دندانپزشکی</span>
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-3 font-black text-rose-700 text-xs whitespace-nowrap">
                                  {formatCurrency(liveRemainingDebt)}
                                </td>
                                <td className="py-3 px-3 text-center whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1">
                                    <button
                                      onClick={() => openPaymentCollection(patient, targetTrx || null, targetPractice)}
                                      className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                                      title="ثبت دریافت وجه"
                                    >
                                      <CreditCard className="w-3.5 h-3.5" />
                                      <span>ثبت پرداخت</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Handled / Settled Status Card: All due items for this date have been handled by the secretary */
            <div
              id="dashboard-debts-panel"
              className={`bg-white/92 backdrop-blur-xs rounded-2xl border border-emerald-200/90 shadow-2xs flex flex-col justify-between min-w-0 animate-in fade-in duration-200 transition-all ${
                isDebtsCollapsed ? 'p-3 space-y-2.5' : 'p-4 space-y-3'
              }`}
            >
              <div>
                <div className={`flex items-center justify-between border-b border-emerald-100 ${isDebtsCollapsed ? 'pb-2 mb-2' : 'pb-2.5 mb-3'} gap-2`}>
                  <button
                    type="button"
                    onClick={toggleDebtsCollapsed}
                    aria-expanded={!isDebtsCollapsed}
                    aria-controls="dashboard-debts-content"
                    title={isDebtsCollapsed ? 'باز کردن جزئیات سررسیدهای رسیدگی‌شده' : 'جمع کردن به حالت خلاصه «سررسیدها»'}
                    className={`group flex items-center gap-2 min-w-0 rounded-xl transition-colors cursor-pointer text-right ${
                      isDebtsCollapsed
                        ? 'w-full justify-between px-1.5 py-1 hover:bg-emerald-50/70'
                        : 'px-1.5 py-1 -mr-1.5 hover:bg-emerald-50/50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        isDebtsCollapsed
                          ? 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white'
                          : 'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-100'
                      }`}>
                        {isDebtsCollapsed ? (
                          <PanelLeftOpen className="w-4 h-4" />
                        ) : (
                          <PanelLeftClose className="w-4 h-4" />
                        )}
                      </span>
                      <h3
                        id="dashboard-debts-heading"
                        className={`font-bold text-slate-800 group-hover:text-emerald-700 transition-colors truncate ${
                          isDebtsCollapsed ? 'text-xs font-extrabold' : 'text-sm'
                        }`}
                      >
                        {isDebtsCollapsed ? 'سررسیدها' : 'بدهی‌ها و مطالبات سررسیدشده'}
                      </h3>
                    </div>

                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-extrabold rounded-md text-xs flex items-center gap-1 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        {isDebtsCollapsed
                          ? toFarsiDigits(settledDebtorsToday.length)
                          : `رسیدگی‌شده (${toFarsiDigits(settledDebtorsToday.length)})`}
                      </span>
                    </span>
                  </button>

                  {!isDebtsCollapsed && (
                    <span className="text-[11px] text-emerald-700 font-bold shrink-0">
                      {isToday ? 'اقدام امروز' : `اقدام ${formatJalaliDateDisplay(selectedDate)}`}
                    </span>
                  )}
                </div>

                <div id="dashboard-debts-content">
                  {isDebtsCollapsed ? (
                    <div
                      role="region"
                      aria-labelledby="dashboard-debts-heading"
                      tabIndex={0}
                      className="h-[186px] overflow-y-auto overscroll-contain rounded-xl border border-emerald-100 divide-y divide-emerald-100/70"
                    >
                      {settledDebtorsToday.map((patient) => {
                        const isItemOpen = expandedDuePatientId === patient.id;
                        return (
                          <div key={patient.id} className="bg-emerald-50/40 hover:bg-emerald-50 border-r-4 border-r-emerald-500 transition-colors">
                            <button
                              type="button"
                              aria-expanded={isItemOpen}
                              onClick={() =>
                                setExpandedDuePatientId(prev => (prev === patient.id ? null : patient.id))
                              }
                              className="w-full text-right px-3 py-2.5 text-xs font-bold text-slate-800 hover:text-emerald-800 transition-colors flex items-center justify-between gap-1.5 cursor-pointer select-none"
                            >
                              <span className="truncate">{patient.name}</span>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            </button>
                            <div
                              className={`grid transition-all duration-200 ease-out ${
                                isItemOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                              }`}
                            >
                              <div className="overflow-hidden">
                                <div className="px-3 pb-2.5 pt-0.5">
                                  <div className="bg-white/90 border border-emerald-200/80 rounded-lg px-2.5 py-1 text-center text-[11px] font-bold text-emerald-700">
                                    تسویه کامل (۰ تومان)
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <>
                      <div className="p-4 bg-emerald-50/70 border border-emerald-200/70 rounded-2xl flex items-center gap-3.5 mb-3.5">
                        <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                          <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-emerald-950">
                            کلیه مطالبات سررسیدشده این تاریخ رسیدگی و تسویه شدند
                          </h4>
                          <p className="text-[11px] text-emerald-800 mt-0.5 leading-relaxed">
                            موارد سررسید امروز توسط منشی پیگیری و تسویه شده‌اند و هیچ بدهی معوق یا سررسیدشده‌ای برای این تاریخ باقی نمانده است.
                          </p>
                        </div>
                      </div>

                      <div
                        role="region"
                        aria-labelledby="dashboard-debts-heading"
                        tabIndex={0}
                        className="overflow-x-auto max-h-[290px] overflow-y-auto overscroll-contain rounded-xl border border-slate-100"
                      >
                        <table className="w-full text-xs text-right border-collapse">
                          <thead className="sticky top-0 bg-slate-50 z-10 shadow-2xs">
                            <tr className="text-slate-600 font-bold border-b border-slate-200 text-[11px]">
                              <th className="py-2.5 px-3 whitespace-nowrap">نام بیمار</th>
                              <th className="py-2.5 px-3 whitespace-nowrap">شماره تماس</th>
                              <th className="py-2.5 px-3 text-center whitespace-nowrap">وضعیت رسیدگی</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-medium">
                            {settledDebtorsToday.map((patient) => (
                              <tr key={patient.id} className="hover:bg-slate-50/80 transition-colors">
                                <td className="py-2.5 px-3 font-bold text-slate-800 whitespace-nowrap">
                                  <span
                                    onClick={() => openPatientProfile(patient)}
                                    data-patient-hover-id={patient.id}
                                    className="hover:text-indigo-600 hover:underline cursor-pointer"
                                    title="مشاهده پرونده بیمار"
                                  >
                                    {patient.name}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-slate-600 font-semibold dir-ltr text-right whitespace-nowrap">
                                  {toFarsiDigits(patient.mobile)}
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[10px] border border-emerald-200">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    <span>رسیدگی و تسویه شد</span>
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )
        )}

      </div>

      </div>
    </div>
  );
};
