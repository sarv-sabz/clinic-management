import React, { useState, useMemo, useEffect } from 'react';
import { useClinic, getPhysicalFileNumber } from '../../context/ClinicContext';
import {
  Clock,
  CalendarX,
  CreditCard,
  Search,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Stethoscope,
  Receipt,
  User,
  Zap
} from 'lucide-react';
import {
  formatCurrency,
  toFarsiDigits,
  getTodayJalaliDate,
  toEnglishDigits,
  formatJalaliDateDisplay
} from '../../utils/persianUtils';
import type { Patient, FinancialTransaction, PracticeType } from '../../types';
import { useHashRoute } from '../../router/hashRouter';

export const OverdueFollowupsView: React.FC = () => {
  const [route] = useHashRoute();
  const {
    scope,
    appointments,
    patients,
    transactions,
    openQuickCheckout,
    openPaymentCollection,
    openCancelAppointment,
    setSelectedPatient,
    setPendingUnattendedTab
  } = useClinic();

  const activeTab = (route.secretary?.category === 'overdue_hub' && route.secretary?.subOption === 'debts')
    ? 'debts'
    : 'appointments';

  useEffect(() => {
    setPendingUnattendedTab(activeTab);
  }, [activeTab, setPendingUnattendedTab]);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [aptSortDirection, setAptSortDirection] = useState<'asc' | 'desc'>('asc');
  const [debtSortDirection, setDebtSortDirection] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const ITEMS_PER_PAGE = 20;

  // Reset page when switching tab or search query
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchQuery]);

  const todayJalali = getTodayJalaliDate();
  const normToday = toEnglishDigits(todayJalali).trim().replace(/\//g, '-');

  // 1. Resolve Patient Map for quick lookup
  const patientMap = useMemo(() => {
    const map = new Map<string, Patient>();
    patients.forEach(p => map.set(p.id, p));
    return map;
  }, [patients]);

  // 2. Unattended Appointments
  const unattendedAppointments = useMemo(() => {
    return appointments.filter(a => {
      if (scope !== 'unified' && a.practice !== scope) return false;
      if (a.status === 'completed' || a.status === 'canceled' || a.status === 'rescheduled') {
        return false;
      }
      const normDate = toEnglishDigits(a.date).trim().replace(/\//g, '-');
      return normDate < normToday;
    });
  }, [appointments, scope, normToday]);

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qEn = toEnglishDigits(q);

    let list = unattendedAppointments.filter(a => {
      if (!q) return true;
      const patient = patientMap.get(a.patientId);
      const nameMatch = a.patientName ? a.patientName.toLowerCase().includes(q) : false;
      const mobileMatch = patient ? patient.mobile.includes(qEn) : false;
      const fileMatch = patient
        ? ((getPhysicalFileNumber(patient, a.practice) || patient.fileNumber || '').includes(qEn))
        : false;
      return nameMatch || mobileMatch || fileMatch;
    });

    return list.sort((a, b) => {
      const dateA = toEnglishDigits(a.date).trim().replace(/\//g, '-');
      const dateB = toEnglishDigits(b.date).trim().replace(/\//g, '-');
      const dateComp = dateA.localeCompare(dateB);
      if (dateComp !== 0) {
        return aptSortDirection === 'asc' ? dateComp : -dateComp;
      }
      const slotA = toEnglishDigits(a.timeSlot || '').trim();
      const slotB = toEnglishDigits(b.timeSlot || '').trim();
      return aptSortDirection === 'asc' ? slotA.localeCompare(slotB) : slotB.localeCompare(slotA);
    });
  }, [unattendedAppointments, searchQuery, patientMap, aptSortDirection]);

  // 3. Unattended Debts
  const overdueDebtItems = useMemo(() => {
    const items: Array<{
      id: string;
      obligation: FinancialTransaction;
      patient: Patient;
      practice: PracticeType;
      dueDate: string;
      remainingDebt: number;
    }> = [];

    const obligations = transactions.filter(t => t.trxType !== 'payment');

    obligations.forEach(ob => {
      if (scope !== 'unified' && ob.practice !== scope) return;

      const patient = patientMap.get(ob.patientId);
      if (!patient) return;

      const linkedPayments = transactions.filter(t =>
        t.trxType === 'payment' &&
        (t.obligationId === ob.id || (ob.appointmentId && t.appointmentId === ob.appointmentId && t.receiptType !== 'deposit'))
      );

      const totalPaid = (ob.paidAmount || 0) + linkedPayments.reduce((sum, p) => sum + (p.paidAmount || 0), 0);
      const remaining = Math.max(0, (ob.netCost || ob.totalCost || 0) - totalPaid);

      if (remaining <= 0) return;

      const latestPayment = linkedPayments[0];
      const activeDueDate = (latestPayment && latestPayment.debtDueDate) ? latestPayment.debtDueDate : ob.debtDueDate;

      if (!activeDueDate) return;

      const normDueDate = toEnglishDigits(activeDueDate).trim().replace(/\//g, '-');
      if (normDueDate < normToday) {
        items.push({
          id: ob.id,
          obligation: ob,
          patient,
          practice: ob.practice,
          dueDate: activeDueDate,
          remainingDebt: remaining
        });
      }
    });

    return items;
  }, [transactions, scope, patientMap, normToday]);

  const filteredDebts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qEn = toEnglishDigits(q);

    let list = overdueDebtItems.filter(item => {
      if (!q) return true;
      const nameMatch = item.patient.name.toLowerCase().includes(q);
      const mobileMatch = item.patient.mobile.includes(qEn);
      const fileMatch = (getPhysicalFileNumber(item.patient, item.practice) || item.patient.fileNumber || '').includes(qEn);
      return nameMatch || mobileMatch || fileMatch;
    });

    return list.sort((a, b) => {
      const dateA = toEnglishDigits(a.dueDate).trim().replace(/\//g, '-');
      const dateB = toEnglishDigits(b.dueDate).trim().replace(/\//g, '-');
      const comp = dateA.localeCompare(dateB);
      return debtSortDirection === 'asc' ? comp : -comp;
    });
  }, [overdueDebtItems, searchQuery, debtSortDirection]);

  // Pagination calculation
  const currentTotal = activeTab === 'appointments' ? filteredAppointments.length : filteredDebts.length;
  const totalPages = Math.max(1, Math.ceil(currentTotal / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedAppointments = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredAppointments.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredAppointments, safePage]);

  const paginatedDebts = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredDebts.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredDebts, safePage]);

  return (
    <div className="space-y-5 pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-rose-500 text-white flex items-center justify-center shadow-xs">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-800">
              {activeTab === 'appointments' ? 'نوبت‌های معوق' : 'مطالبات و بدهی‌ها'}
            </h2>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی نام بیمار، موبایل یا پرونده..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-9 pl-4 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white transition-colors"
          />
        </div>
      </div>

      {/* TAB 1: Unattended Appointments */}
      {activeTab === 'appointments' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="bg-slate-100/80 text-slate-600 font-bold border-b border-slate-200">
                  <th
                    className="p-3.5 cursor-pointer hover:bg-slate-200/60 transition-colors select-none"
                    onClick={() => setAptSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')}
                    title="تغییر جهت مرتب‌سازی تاریخ"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>تاریخ</span>
                      {aptSortDirection === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-indigo-600" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-indigo-600" />
                      )}
                    </div>
                  </th>
                  <th className="p-3.5">بیمار و تماس</th>
                  <th className="p-3.5">شماره پرونده</th>
                  <th className="p-3.5">مطب</th>
                  <th className="p-3.5 text-center">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {filteredAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400">
                      هیچ نوبت رسیدگی‌نشده‌ای یافت نشد. تمامی نوبت‌های گذشته رسیدگی شده‌اند.
                    </td>
                  </tr>
                ) : (
                  paginatedAppointments.map(apt => {
                    const patient = patientMap.get(apt.patientId);
                    const fileNum = patient
                      ? (getPhysicalFileNumber(patient, apt.practice) || patient.fileNumber || '-')
                      : '-';

                    return (
                      <tr key={apt.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3.5 font-bold text-slate-800 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span>{formatJalaliDateDisplay(apt.date)}</span>
                            <span className="text-[10px] text-slate-400 font-medium dir-ltr text-right">
                              {toFarsiDigits(apt.timeSlot || '')}
                            </span>
                          </div>
                        </td>

                        <td className="p-3.5 whitespace-nowrap">
                          <div className="font-bold text-slate-800">{apt.patientName || (patient ? patient.name : '-')}</div>
                          <div className="text-[11px] text-slate-500 dir-ltr text-right">
                            {patient?.mobile ? toFarsiDigits(patient.mobile) : '-'}
                          </div>
                        </td>

                        <td className="p-3.5 whitespace-nowrap font-bold text-slate-700 dir-ltr text-right">
                          {toFarsiDigits(fileNum)}
                        </td>

                        <td className="p-3.5 whitespace-nowrap">
                          {apt.practice === 'aesthetic' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">
                              <Sparkles className="w-3 h-3 text-purple-500" />
                              <span>زیبایی</span>
                            </span>
                          ) : apt.practice === 'dental' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-teal-50 text-teal-700 border border-teal-200 text-[10px] font-bold">
                              <Stethoscope className="w-3 h-3 text-teal-500" />
                              <span>دندانپزشکی</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                              <Zap className="w-3 h-3 text-rose-500" />
                              <span>لیزر</span>
                            </span>
                          )}
                        </td>

                        <td className="p-3.5 whitespace-nowrap text-center">
                          <div className="flex items-center justify-center gap-2">
                            {/* Quick Checkout */}
                            <button
                              type="button"
                              onClick={() => openQuickCheckout(apt)}
                              className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                              title="ثبت تسویه و خدمات انجام‌شده"
                            >
                              <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                              <span>تسویه سریع</span>
                            </button>

                            {/* Reschedule / Cancel */}
                            <button
                              type="button"
                              onClick={() => openCancelAppointment(apt)}
                              className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                              title="تغییر زمان یا لغو نوبت معوق"
                            >
                              <CalendarX className="w-3.5 h-3.5 text-amber-600" />
                              <span>تغییر / لغو</span>
                            </button>

                            {/* Patient Profile */}
                            {patient && (
                              <button
                                type="button"
                                onClick={() => setSelectedPatient(patient)}
                                data-patient-hover-id={patient.id}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                                title="مشاهده پرونده کامل بیمار"
                              >
                                <User className="w-3.5 h-3.5 text-slate-500" />
                                <span>پرونده</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 bg-slate-50/90 border-t border-slate-200 text-xs text-slate-600 font-semibold">
              <div>
                <span>نمایش </span>
                <span className="font-bold text-slate-800">
                  {toFarsiDigits((safePage - 1) * ITEMS_PER_PAGE + 1)} تا {toFarsiDigits(Math.min(safePage * ITEMS_PER_PAGE, currentTotal))}
                </span>
                <span> از </span>
                <span className="font-bold text-slate-800">{toFarsiDigits(currentTotal)}</span>
                <span> مورد</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  قبلی
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pg) => {
                    if (
                      pg === 1 || 
                      pg === totalPages || 
                      (pg >= safePage - 1 && pg <= safePage + 1)
                    ) {
                      return (
                        <button
                          key={pg}
                          type="button"
                          onClick={() => setCurrentPage(pg)}
                          className={`w-8 h-8 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            pg === safePage
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {toFarsiDigits(pg)}
                        </button>
                      );
                    }
                    if (pg === safePage - 2 || pg === safePage + 2) {
                      return <span key={pg} className="px-1 text-slate-400">...</span>;
                    }
                    return null;
                  })}
                </div>

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  بعدی
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Unattended Debts */}
      {activeTab === 'debts' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="bg-slate-100/80 text-slate-600 font-bold border-b border-slate-200">
                  <th
                    className="p-3.5 cursor-pointer hover:bg-slate-200/60 transition-colors select-none"
                    onClick={() => setDebtSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')}
                    title="تغییر جهت مرتب‌سازی تاریخ سررسید"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>تاریخ سررسید</span>
                      {debtSortDirection === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-indigo-600" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-indigo-600" />
                      )}
                    </div>
                  </th>
                  <th className="p-3.5">بیمار و تماس</th>
                  <th className="p-3.5">شماره پرونده</th>
                  <th className="p-3.5">مطب</th>
                  <th className="p-3.5">باقیمانده بدهی</th>
                  <th className="p-3.5 text-center">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {filteredDebts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      هیچ مطالبه معوق سررسید گذشته‌ای یافت نشد. وضعیت مطالبات به‌روز است.
                    </td>
                  </tr>
                ) : (
                  paginatedDebts.map(item => {
                    const fileNum = getPhysicalFileNumber(item.patient, item.practice) || item.patient.fileNumber || '-';

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3.5 font-bold text-rose-700 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-rose-500" />
                            <span>{formatJalaliDateDisplay(item.dueDate)}</span>
                          </div>
                        </td>

                        <td className="p-3.5 whitespace-nowrap">
                          <div className="font-bold text-slate-800">{item.patient.name}</div>
                          <div className="text-[11px] text-slate-500 dir-ltr text-right">
                            {toFarsiDigits(item.patient.mobile)}
                          </div>
                        </td>

                        <td className="p-3.5 whitespace-nowrap font-bold text-slate-700 dir-ltr text-right">
                          {toFarsiDigits(fileNum)}
                        </td>

                        <td className="p-3.5 whitespace-nowrap">
                          {item.practice === 'aesthetic' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">
                              <Sparkles className="w-3 h-3 text-purple-500" />
                              <span>زیبایی</span>
                            </span>
                          ) : item.practice === 'dental' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-teal-50 text-teal-700 border border-teal-200 text-[10px] font-bold">
                              <Stethoscope className="w-3 h-3 text-teal-500" />
                              <span>دندانپزشکی</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                              <Zap className="w-3 h-3 text-rose-500" />
                              <span>لیزر</span>
                            </span>
                          )}
                        </td>

                        <td className="p-3.5 whitespace-nowrap font-black text-rose-600">
                          <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                            {formatCurrency(item.remainingDebt)}
                          </span>
                        </td>

                        <td className="p-3.5 whitespace-nowrap text-center">
                          <div className="flex items-center justify-center gap-2">
                            {/* Payment Collection */}
                            <button
                              type="button"
                              onClick={() => openPaymentCollection(item.patient, item.obligation, item.practice)}
                              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                              title="ثبت دریافت وجه بدهی"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>دریافت وجه</span>
                            </button>

                            {/* Patient Profile */}
                            <button
                              type="button"
                              onClick={() => setSelectedPatient(item.patient)}
                              data-patient-hover-id={item.patient.id}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                              title="مشاهده پرونده کامل بیمار"
                            >
                              <User className="w-3.5 h-3.5 text-slate-500" />
                              <span>پرونده</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 bg-slate-50/90 border-t border-slate-200 text-xs text-slate-600 font-semibold">
              <div>
                <span>نمایش </span>
                <span className="font-bold text-slate-800">
                  {toFarsiDigits((safePage - 1) * ITEMS_PER_PAGE + 1)} تا {toFarsiDigits(Math.min(safePage * ITEMS_PER_PAGE, currentTotal))}
                </span>
                <span> از </span>
                <span className="font-bold text-slate-800">{toFarsiDigits(currentTotal)}</span>
                <span> مورد</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  قبلی
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pg) => {
                    if (
                      pg === 1 || 
                      pg === totalPages || 
                      (pg >= safePage - 1 && pg <= safePage + 1)
                    ) {
                      return (
                        <button
                          key={pg}
                          type="button"
                          onClick={() => setCurrentPage(pg)}
                          className={`w-8 h-8 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            pg === safePage
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {toFarsiDigits(pg)}
                        </button>
                      );
                    }
                    if (pg === safePage - 2 || pg === safePage + 2) {
                      return <span key={pg} className="px-1 text-slate-400">...</span>;
                    }
                    return null;
                  })}
                </div>

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  بعدی
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
