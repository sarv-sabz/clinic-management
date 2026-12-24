import type { PracticeType } from '../../types';
import React, { useState, useEffect, useMemo } from 'react';
import { useClinic, hasPracticeMembership, getPatientFileNumberDisplay } from '../../context/ClinicContext';
import { 
 formatCurrency, 
 toFarsiDigits, 
 formatJalaliDateDisplay, 
 toEnglishDigits,
 getCurrentAndNextJalaliWeekRange
} from '../../utils/persianUtils';
import { 
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  PlusCircle,
  Layers,
  Users
} from 'lucide-react';
import { ExpensesLogTab } from './ExpensesLogTab';
import { NewManualDebtModal } from '../modals/NewManualDebtModal';
import { ManualPaymentView } from './ManualPaymentView';
import { useHashRoute } from '../../router/hashRouter';

type FinanceTab = 'payments' | 'debts' | 'manual_payment' | 'expenses';

export const FinanceView: React.FC = () => {
 const { 
 scope, 
 transactions, 
 patients, 
 paymentAccounts,
 openPatientProfile
 } = useClinic();

 const [route] = useHashRoute();
 const [activeTab, setActiveTab] = useState<FinanceTab>('payments');
 const [selectedAccountFilter, setSelectedAccountFilter] = useState<string>('all');
  const [isNewDebtModalOpen, setIsNewDebtModalOpen] = useState<boolean>(false);

 // Debtors sorting & search & pagination state
 type DebtorSortField = 'fileNumber' | 'patientName' | 'debtService' | 'targetPractice' | 'totalCost' | 'paidAmount' | 'remainingDebt';
 const [debtSearchQuery, setDebtSearchQuery] = useState<string>('');
 const [debtSortField, setDebtSortField] = useState<DebtorSortField>('remainingDebt');
 const [debtSortDir, setDebtSortDir] = useState<'asc' | 'desc'>('desc');
 const [debtPage, setDebtPage] = useState<number>(1);
  const [debtViewMode, setDebtViewMode] = useState<'detailed' | 'aggregated'>('detailed');
 const DEBT_ITEMS_PER_PAGE = 20;

 // Jalali Week Range: Saturday of this week to Friday of next week
 const { startCurrentWeek, endNextWeek } = useMemo(() => {
 return getCurrentAndNextJalaliWeekRange();
 }, []);

 // Sync tab from route subOption
 useEffect(() => {
 if (route.secretary?.category === 'finance' && route.secretary?.subOption) {
 const sub = route.secretary.subOption;
 if (sub === 'expenses' && activeTab !== 'expenses') {
 setActiveTab('expenses');
 } else if (sub === 'debts' && activeTab !== 'debts') {
 setActiveTab('debts');
 } else if (sub === 'manual_payment' && activeTab !== 'manual_payment') {
 setActiveTab('manual_payment');
 } else if ((sub === 'payments' || sub === 'transactions') && activeTab !== 'payments') {
 setActiveTab('payments');
 }
 }
 }, [route.secretary?.category, route.secretary?.subOption, activeTab]);

 // Reset debt page when query or tab changes
 useEffect(() => {
 setDebtPage(1);
 }, [debtSearchQuery, activeTab]);

 // Filter accounts for active practice scope
 const availableAccounts = useMemo(() => {
 return paymentAccounts.filter(acc => scope === 'unified' || acc.practice === scope || (scope === 'laser' && acc.practice === 'aesthetic'));
 }, [paymentAccounts, scope]);

 // Payments received within current week to next week (strictly paidAmount > 0)
 const filteredPayments = useMemo(() => {
 return transactions.filter(t => {
 // Practice scope
 const scopeMatch = scope === 'unified' || t.practice === scope;
 if (!scopeMatch) return false;

 // POS account filter
 const accountMatch = selectedAccountFilter === 'all' || 
 t.posAccount === selectedAccountFilter || 
 (t.posAccount && t.posAccount.includes(selectedAccountFilter));
 if (!accountMatch) return false;

 // Must have actual money received into clinic/doctor account
 if (!t.paidAmount || t.paidAmount <= 0) return false;

 // Date constraint: Current Jalali week (Saturday) to Next Jalali week (Friday)
 const normDate = toEnglishDigits(t.date).trim().replace(/\//g, '-');
 if (normDate < startCurrentWeek || normDate > endNextWeek) return false;

 return true;
 });
 }, [transactions, scope, selectedAccountFilter, startCurrentWeek, endNextWeek]);

 // Debtors list (unpaid balances)
  const debtorsList = useMemo(() => {
    return patients.filter(p => {
      const scopeMatch = hasPracticeMembership(p, scope);
      if (!scopeMatch) return false;

      // Has negative balance in profile
      if (p.balance && p.balance < 0) return true;

      // Or has any active service transaction with remaining debt > 0
      const pTrxs = transactions.filter(t => t.patientId === p.id && t.trxType === 'service');
      const hasUnsettledDebt = pTrxs.some(t => {
        const remaining = t.currentRemainingDebt !== undefined ? t.currentRemainingDebt : t.remainingDebt;
        return (remaining || 0) > 0;
      });

      return hasUnsettledDebt;
    });
  }, [patients, scope, transactions]);

  // Detailed Debtors List (per service/obligation)
  const detailedDebtors = useMemo(() => {
    const list: Array<{
      id: string;
      patient: any;
      fileNumber: string;
      patientName: string;
      patientMobile: string;
      debtService: string;
      debtDate?: string;
      targetPractice: PracticeType;
      totalCost: number;
      paidAmount: number;
      remainingDebt: number;
      serviceCount?: number;
    }> = [];

    for (const pat of debtorsList) {
      const patTrxs = transactions.filter(t => t.patientId === pat.id && t.trxType === 'service');
      const activeDebtTrxs = patTrxs.filter(t => {
        const rem = t.currentRemainingDebt !== undefined ? t.currentRemainingDebt : t.remainingDebt;
        return (rem || 0) > 0;
      });

      if (activeDebtTrxs.length > 0) {
        for (const debtTrx of activeDebtTrxs) {
          const remainingDebt = (debtTrx.currentRemainingDebt !== undefined ? debtTrx.currentRemainingDebt : debtTrx.remainingDebt) || 0;
          if (remainingDebt <= 0) continue;

          const totalCost = debtTrx.netCost || debtTrx.totalCost || 0;
          const paidAmount = debtTrx.currentPaidAmount !== undefined ? debtTrx.currentPaidAmount : (debtTrx.paidAmount || 0);
          const debtService = debtTrx.serviceName || 'خدمت درمانی';
          const targetPractice: PracticeType = (debtTrx.practice || (scope === 'unified' ? (pat.primaryPractice || 'aesthetic') : scope)) as PracticeType;
          const fileNumber = getPatientFileNumberDisplay(pat, targetPractice);

          list.push({
            id: debtTrx.id || `${pat.id}_trx_${debtTrx.obligationId || Math.random()}`,
            patient: pat,
            fileNumber,
            patientName: pat.name || '',
            patientMobile: pat.mobile || '',
            debtService,
            debtDate: debtTrx.serviceDate || debtTrx.date || '',
            targetPractice,
            totalCost,
            paidAmount,
            remainingDebt,
            serviceCount: 1
          });
        }
      } else if (pat.balance && pat.balance < 0) {
        const remainingDebt = Math.abs(pat.balance);
        const targetPractice: PracticeType = (scope === 'unified' ? (pat.primaryPractice || 'aesthetic') : scope) as PracticeType;
        const fileNumber = getPatientFileNumberDisplay(pat, targetPractice);

        list.push({
          id: `bal_${pat.id}`,
          patient: pat,
          fileNumber,
          patientName: pat.name || '',
          patientMobile: pat.mobile || '',
          debtService: 'مانده بدهی در حساب بیمار',
          debtDate: '',
          targetPractice,
          totalCost: remainingDebt,
          paidAmount: 0,
          remainingDebt,
          serviceCount: 1
        });
      }
    }

    return list;
  }, [debtorsList, transactions, scope]);

  // Aggregated Debtors List (grouped per patient)
  const aggregatedDebtors = useMemo(() => {
    const grouped = new Map<string, {
      id: string;
      patient: any;
      fileNumber: string;
      patientName: string;
      patientMobile: string;
      debtService: string;
      debtDate?: string;
      targetPractice: PracticeType;
      totalCost: number;
      paidAmount: number;
      remainingDebt: number;
      serviceCount: number;
    }>();

    for (const item of detailedDebtors) {
      const pid = item.patient.id;
      const existing = grouped.get(pid);
      if (!existing) {
        grouped.set(pid, {
          id: `agg_${pid}`,
          patient: item.patient,
          fileNumber: item.fileNumber,
          patientName: item.patientName,
          patientMobile: item.patientMobile,
          debtService: item.debtService,
          debtDate: item.debtDate,
          targetPractice: item.targetPractice,
          totalCost: item.totalCost,
          paidAmount: item.paidAmount,
          remainingDebt: item.remainingDebt,
          serviceCount: 1
        });
      } else {
        existing.totalCost += item.totalCost;
        existing.paidAmount += item.paidAmount;
        existing.remainingDebt += item.remainingDebt;
        existing.serviceCount += 1;
        if (!existing.debtService.includes(item.debtService)) {
          existing.debtService += `، ${item.debtService}`;
        }
      }
    }

    return Array.from(grouped.values()).map(entry => {
      if (entry.serviceCount > 1) {
        return {
          ...entry,
          debtService: `${toFarsiDigits(entry.serviceCount)} خدمت: ${entry.debtService}`
        };
      }
      return entry;
    });
  }, [detailedDebtors]);

  const resolvedDebtors = useMemo(() => {
    return debtViewMode === 'aggregated' ? aggregatedDebtors : detailedDebtors;
  }, [debtViewMode, aggregatedDebtors, detailedDebtors]);

  const handleDebtSort = (field: DebtorSortField) => {
 if (debtSortField === field) {
 setDebtSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
 } else {
 setDebtSortField(field);
 if (field === 'totalCost' || field === 'paidAmount' || field === 'remainingDebt') {
 setDebtSortDir('desc');
 } else {
 setDebtSortDir('asc');
 }
 }
 };

 const filteredAndSortedDebtors = useMemo(() => {
 const q = debtSearchQuery.trim().toLowerCase();
 const qEn = toEnglishDigits(q);

 let list = resolvedDebtors.filter(item => {
 if (!q) return true;
 const matchName = item.patientName.toLowerCase().includes(q);
 const matchMobile = item.patientMobile.includes(qEn);
 const matchFile = item.fileNumber.includes(qEn);
 return matchName || matchMobile || matchFile;
 });

 return list.sort((a, b) => {
 let comp = 0;
 if (debtSortField === 'totalCost' || debtSortField === 'paidAmount' || debtSortField === 'remainingDebt') {
 comp = a[debtSortField] - b[debtSortField];
 } else if (debtSortField === 'fileNumber') {
 const numA = parseInt(toEnglishDigits(a.fileNumber).replace(/\D/g, '') || '0', 10);
 const numB = parseInt(toEnglishDigits(b.fileNumber).replace(/\D/g, '') || '0', 10);
 comp = numA - numB;
 } else if (debtSortField === 'patientName') {
 comp = a.patientName.localeCompare(b.patientName, 'fa');
 } else if (debtSortField === 'debtService') {
 comp = a.debtService.localeCompare(b.debtService, 'fa');
 } else if (debtSortField === 'targetPractice') {
 comp = a.targetPractice.localeCompare(b.targetPractice);
 }
 return debtSortDir === 'asc' ? comp : -comp;
 });
 }, [resolvedDebtors, debtSearchQuery, debtSortField, debtSortDir]);

 const totalDebtCount = filteredAndSortedDebtors.length;
 const totalDebtPages = Math.max(1, Math.ceil(totalDebtCount / DEBT_ITEMS_PER_PAGE));
 const safeDebtPage = Math.min(debtPage, totalDebtPages);

 const paginatedDebtors = useMemo(() => {
 const start = (safeDebtPage - 1) * DEBT_ITEMS_PER_PAGE;
 return filteredAndSortedDebtors.slice(start, start + DEBT_ITEMS_PER_PAGE);
 }, [filteredAndSortedDebtors, safeDebtPage]);

 const renderSortHeader = (label: string, field: DebtorSortField, align: 'right' | 'center' = 'right') => {
 const isCurrent = debtSortField === field;
 return (
 <th
 onClick={() => handleDebtSort(field)}
 className={`py-3 px-4 font-bold text-slate-700 cursor-pointer select-none hover:bg-slate-100 transition-colors ${
 align === 'center' ? 'text-center' : 'text-right'
 }`}
 title="برای مرتب‌سازی کلیک کنید"
 >
 <div className={`inline-flex items-center gap-1.5 ${align === 'center' ? 'justify-center' : ''}`}>
 <span>{label}</span>
 {isCurrent ? (
 debtSortDir === 'asc' ? (
 <ArrowUp className="w-3.5 h-3.5 text-indigo-600" />
 ) : (
 <ArrowDown className="w-3.5 h-3.5 text-indigo-600" />
 )
 ) : (
 <ArrowUpDown className="w-3 h-3 text-slate-300 hover:text-slate-500" />
 )}
 </div>
 </th>
 );
 };

 return (
 <div className="space-y-6 pb-12">
 {/* Account Filter (Placed on right side / start in RTL for Payments) */}
 {activeTab === 'payments' && (
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
 <div className="flex items-center gap-2">
 <span className="text-xs font-bold text-slate-600">فیلتر حساب:</span>
 <select
 value={selectedAccountFilter}
 onChange={(e) => setSelectedAccountFilter(e.target.value)}
 className="bg-slate-50 border border-slate-300 text-xs font-bold text-slate-800 rounded-xl px-3 py-2 outline-none cursor-pointer focus:bg-white focus:border-indigo-500 transition-colors shadow-2xs"
 >
 <option value="all">همه حساب‌ها / کارتخوان‌ها</option>
 {availableAccounts.map(acc => (
 <option key={acc.id} value={acc.name}>
 {acc.name} ({acc.practice === 'aesthetic' ? 'مطب ۱ / زیبایی' : acc.practice === 'laser' ? 'مطب ۳ / لیزر' : 'مطب ۲ / دندانپزشکی'})
 </option>
 ))}
 </select>
 </div>
 </div>
 )}

 {/* TAB 1: Payments Table (دفتر پرداختی‌ها) */}
 {activeTab === 'payments' && (
 <div className="space-y-3">
 
 {/* Jalali Week Range Indicator Banner */}
 

 <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
 <div className="overflow-x-auto">
 <table className="w-full text-xs text-right">
 <thead>
 <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
 <th className="py-3 px-4">تاریخ ثبت</th>
 <th className="py-3 px-4">نام بیمار</th>
 <th className="py-3 px-4">شماره پرونده</th>
 <th className="py-3 px-4">خدمت ارائه شده</th>
 <th className="py-3 px-4">مطب مربوطه</th>
 <th className="py-3 px-4">هزینه کل</th>
 <th className="py-3 px-4 text-emerald-600">پرداختی قطعی</th>
 <th className="py-3 px-4 text-rose-600">بدهی باقیمانده</th>
 <th className="py-3 px-4">حساب کارتخوان مقصد</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
 {filteredPayments.length === 0 ? (
 <tr>
 <td colSpan={9} className="py-12 text-center text-slate-400 font-semibold">
 در بازه زمانی هفته جاری تا هفته بعد هیچ پرداختی ثبت شده‌ای با فیلترهای انتخابی یافت نشد.
 </td>
 </tr>
 ) : (
 filteredPayments.map((trx) => (
 <tr key={trx.id} className="hover:bg-slate-50">
 <td className="py-3.5 px-4 font-bold text-slate-800 dir-ltr">{formatJalaliDateDisplay(trx.date)}</td>
 <td 
 className="py-3.5 px-4 font-bold text-slate-900 hover:text-indigo-600 hover:underline cursor-pointer transition-colors" 
 onClick={() => openPatientProfile(trx.patientId)}
 title="مشاهده پرونده بیمار"
 >
 {trx.patientName}
 </td>
 <td className="py-3.5 px-4 font-bold text-indigo-600 ">
 {toFarsiDigits(
 (() => {
 const p = patients.find(pat => pat.id === trx.patientId);
 return p ? getPatientFileNumberDisplay(p, trx.practice) : (trx.fileNumber || '-');
 })()
 )}
 </td>
 <td className="py-3.5 px-4 font-semibold text-slate-800">{trx.serviceName}</td>
 <td className="py-3.5 px-4">
 {trx.practice === 'laser' ? (
                        <span className="px-2.5 py-0.5 bg-fuchsia-50 text-fuchsia-700 rounded font-semibold text-[10px]">مطب ۳ - لیزر</span>
                      ) : trx.practice === 'aesthetic' ? (
                        <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 rounded font-semibold text-[10px]">مطب ۱ - زیبایی</span>
                      ) : (
                        <span className="px-2.5 py-0.5 bg-teal-50 text-teal-700 rounded font-semibold text-[10px]">مطب ۲ - دندانپزشکی</span>
                      )}
 </td>
 <td className="py-3.5 px-4">{formatCurrency(trx.totalCost)}</td>
 <td className="py-3.5 px-4 font-bold text-emerald-600">{formatCurrency(trx.paidAmount)}</td>
 <td className="py-3.5 px-4 font-bold text-rose-600">
 {trx.remainingDebt > 0 ? formatCurrency(trx.remainingDebt) : '۰'}
 </td>
 <td className="py-3.5 px-4 text-slate-600 font-bold text-[11px]">{trx.posAccount || '-'}</td>
 </tr>
 ))
 )}
 </tbody>
 </table>
 </div>
 </div>
 </div>
 )}

 {/* TAB 2: Debts List (لیست بدهی‌ها) */}
 {activeTab === 'debts' && (
 <div className="space-y-4">
 {/* Debts Header & Search Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold text-slate-800">لیست مطالبات و بدهی‌های بیماران</span>
              <span className="px-2 py-0.5 rounded-full text-xs font-black bg-rose-50 text-rose-700 border border-rose-200">
                {toFarsiDigits(totalDebtCount)} {debtViewMode === 'aggregated' ? 'بیمار' : 'مورد بدهی'}
              </span>
            </div>

            {/* Toggle between Detailed (per service) and Aggregated (per patient) */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
              <button
                type="button"
                onClick={() => { setDebtViewMode('detailed'); setDebtPage(1); }}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  debtViewMode === 'detailed'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="نمایش هر خدمت معوقه به صورت یک سطر مجزا با تاریخ"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>ریز خدمات ({toFarsiDigits(detailedDebtors.length)})</span>
              </button>
              <button
                type="button"
                onClick={() => { setDebtViewMode('aggregated'); setDebtPage(1); }}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  debtViewMode === 'aggregated'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="تجمیع بدهی‌ها به تفکیک بیمار (هر بیمار دقیقاً یک سطر)"
              >
                <Users className="w-3.5 h-3.5" />
                <span>تجمیع به تفکیک بیمار ({toFarsiDigits(aggregatedDebtors.length)})</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            {/* Search Input for Debts */}
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={debtSearchQuery}
                onChange={(e) => setDebtSearchQuery(e.target.value)}
                placeholder="جستجوی نام بیمار، موبایل یا پرونده..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-9 pl-4 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white transition-colors"
              />
            </div>

            {/* Button to Create Manual Debt */}
            <button
              type="button"
              onClick={() => setIsNewDebtModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm hover:shadow-md cursor-pointer shrink-0"
              title="ثبت بدهی جدید برای بیمار"
            >
              <PlusCircle className="w-4 h-4" />
              <span>ثبت بدهی جدید</span>
            </button>
          </div>
        </div>

 {/* Table */}
 <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
 <div className="overflow-x-auto">
 <table className="w-full text-xs text-right">
 <thead>
 <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
 {renderSortHeader('شماره پرونده', 'fileNumber')}
 {renderSortHeader('نام بیمار بدهکار', 'patientName')}
 {renderSortHeader('خدمت / عنوان بدهی', 'debtService')}
 {renderSortHeader('مطب مربوطه', 'targetPractice')}
 {renderSortHeader('مبلغ خدمت', 'totalCost')}
 {renderSortHeader('پرداختی تا کنون', 'paidAmount')}
 {renderSortHeader('مانده بدهی', 'remainingDebt')}
 <th className="py-3 px-4">وضعیت</th>
 <th className="py-3 px-4 text-center">عملیات پرونده / تسویه</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
 {filteredAndSortedDebtors.length === 0 ? (
 <tr>
 <td colSpan={9} className="py-12 text-center text-slate-400 font-semibold">
 {debtSearchQuery ? 'موردی با مشخصات جستجو شده یافت نشد.' : 'هیچ بیماری دارای مانده بدهی تسویه‌نشده در این حوزه یافت نشد.'}
 </td>
 </tr>
 ) : (
 paginatedDebtors.map((item) => (
 <tr key={item.id} className="hover:bg-rose-50/20">
 <td className="py-3.5 px-4 font-bold text-indigo-600 ">
 {toFarsiDigits(item.fileNumber)}
 </td>
 <td 
 className="py-3.5 px-4 font-bold text-slate-900 hover:text-indigo-600 hover:underline cursor-pointer"
 onClick={() => openPatientProfile(item.patient.id)}
 >
 <div>{item.patientName}</div>
 {item.patientMobile && (
 <div className="text-[11px] text-slate-400 font-normal dir-ltr text-right">
 {toFarsiDigits(item.patientMobile)}
 </div>
 )}
 </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-800">
                    <div>{item.debtService}</div>
                    {item.debtDate && (
                      <div className="text-[11px] text-slate-400 font-normal mt-0.5 dir-ltr text-right">
                        {toFarsiDigits(formatJalaliDateDisplay(item.debtDate))}
                      </div>
                    )}
                  </td>
 <td className="py-3.5 px-4">
 {item.targetPractice === 'laser' ? (
                        <span className="px-2.5 py-0.5 bg-fuchsia-50 text-fuchsia-700 rounded font-semibold text-[10px]">مطب ۳ - لیزر</span>
                      ) : item.targetPractice === 'aesthetic' ? (
                        <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 rounded font-semibold text-[10px]">مطب ۱ - زیبایی</span>
                      ) : (
                        <span className="px-2.5 py-0.5 bg-teal-50 text-teal-700 rounded font-semibold text-[10px]">مطب ۲ - دندانپزشکی</span>
                      )}
 </td>
 <td className="py-3.5 px-4">{formatCurrency(item.totalCost)}</td>
 <td className="py-3.5 px-4 font-bold text-emerald-700">{formatCurrency(item.paidAmount)}</td>
 <td className="py-3.5 px-4 font-bold text-rose-600">{formatCurrency(item.remainingDebt)}</td>
 <td className="py-3.5 px-4">
 <span className="px-2 py-0.5 bg-rose-50 border border-rose-200 text-rose-700 font-bold rounded text-[10px]">
 معوقه
 </span>
 </td>
 <td className="py-3.5 px-4 text-center">
 <button
 onClick={() => openPatientProfile(item.patient.id)}
 className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
 >
 مشاهده و تسویه
 </button>
 </td>
 </tr>
 ))
 )}
 </tbody>
 </table>
 </div>

 {/* Pagination Controls */}
 {totalDebtPages > 1 && (
 <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 bg-slate-50/90 border-t border-slate-200 text-xs text-slate-600 font-semibold">
 <div>
 <span>نمایش </span>
 <span className="font-bold text-slate-800">
 {toFarsiDigits((safeDebtPage - 1) * DEBT_ITEMS_PER_PAGE + 1)} تا {toFarsiDigits(Math.min(safeDebtPage * DEBT_ITEMS_PER_PAGE, totalDebtCount))}
 </span>
 <span> از </span>
 <span className="font-bold text-slate-800">{toFarsiDigits(totalDebtCount)}</span>
 <span> مورد</span>
 </div>

 <div className="flex items-center gap-1.5">
 <button
 type="button"
 disabled={safeDebtPage <= 1}
 onClick={() => setDebtPage(p => Math.max(1, p - 1))}
 className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
 >
 قبلی
 </button>

 <div className="flex items-center gap-1">
 {Array.from({ length: totalDebtPages }, (_, idx) => idx + 1).map((pg) => {
 if (
 pg === 1 || 
 pg === totalDebtPages || 
 (pg >= safeDebtPage - 1 && pg <= safeDebtPage + 1)
 ) {
 return (
 <button
 key={pg}
 type="button"
 onClick={() => setDebtPage(pg)}
 className={`w-8 h-8 rounded-lg text-xs font-bold transition-all cursor-pointer ${
 pg === safeDebtPage
 ? 'bg-indigo-600 text-white shadow-xs'
 : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
 }`}
 >
 {toFarsiDigits(pg)}
 </button>
 );
 }
 if (pg === safeDebtPage - 2 || pg === safeDebtPage + 2) {
 return <span key={pg} className="px-1 text-slate-400">...</span>;
 }
 return null;
 })}
 </div>

 <button
 type="button"
 disabled={safeDebtPage >= totalDebtPages}
 onClick={() => setDebtPage(p => Math.min(totalDebtPages, p + 1))}
 className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
 >
 بعدی
 </button>
 </div>
 </div>
 )}
 </div>
 </div>
 )}

 {/* TAB 3: Dedicated Manual Payment View (ثبت مبالغ گذشته) */}
 {activeTab === 'manual_payment' && <ManualPaymentView />}

 {/* TAB 4: Expenses Log (دفتر هزینه‌ها) */}
 {activeTab === 'expenses' && <ExpensesLogTab />}

 <NewManualDebtModal
 isOpen={isNewDebtModalOpen}
 onClose={() => setIsNewDebtModalOpen(false)}
 defaultPractice={scope !== 'unified' ? scope : 'aesthetic'}
 />

 </div>
 );
};
