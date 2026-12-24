import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useClinic, hasPracticeMembership, getPhysicalFileNumber, getPatientFileNumberDisplay } from '../../context/ClinicContext';
import { formatMoneyNumber, toFarsiDigits, formatCurrency, formatJalaliDateDisplay } from '../../utils/persianUtils';
import { patientsApi } from '../../services/api';
import type { WalkInVisit } from '../../types';
import {
 Search,
 Plus,
 Eye,
 CalendarPlus,
 CreditCard,
 Sparkles,
  Zap,
 Stethoscope,
 Users,
 Filter,
 ArrowUpDown,
 ArrowUp,
 ArrowDown,
 X,
 RotateCcw,
 Check,
 ChevronLeft,
 ChevronRight,
 SlidersHorizontal,
 Building2,
 Trash2,
 UserCheck,
 UserPlus,
 Link,
 RotateCw,
 AlertTriangle
} from 'lucide-react';
import { DepositsTableView } from './DepositsTableView';
import type { PracticeType } from '../../types';
import { useHashRoute } from '../../router/hashRouter';

type SortField = 'fileNumber' | 'name' | 'mobile' | 'nationalId' | 'balance';
type SortDirection = 'asc' | 'desc';

type FinancialStatusFilter = 'settled' | 'positive' | 'negative';

interface AppliedFilters {
  financialStatus: FinancialStatusFilter[];
  practice: PracticeType[];
  bothPractices: boolean;
  allThreePractices: boolean;
}

const INITIAL_FILTERS: AppliedFilters = {
  financialStatus: [],
  practice: [],
  bothPractices: false,
  allThreePractices: false
};

export const PatientDirectoryView: React.FC = () => {
 const {
 scope,
 patients,
 appointments,
 setIsNewPatientOpen,
 openNewAppointment,
 openPaymentCollection,
 walkInVisits,
 openNewWalkIn,
 openConvertWalkIn,
 convertWalkInVisit,
 restorePatient,
 doctors
 } = useClinic();

 const [route] = useHashRoute();
 const [activeTab, setActiveTab] = useState<'patients' | 'deposits' | 'walk_in_visits' | 'deleted_patients'>('patients');

 // Sync tab from route
 useEffect(() => {
 if (route.secretary?.category === 'patients') {
 if (route.secretary?.subOption === 'deposits' && activeTab !== 'deposits') {
 setActiveTab('deposits');
 } else if (route.secretary?.subOption === 'walk_in_visits' && activeTab !== 'walk_in_visits') {
 setActiveTab('walk_in_visits');
 } else if (route.secretary?.subOption === 'deleted_patients' && activeTab !== 'deleted_patients') {
 setActiveTab('deleted_patients');
 } else if ((route.secretary?.subOption === 'directory' || !route.secretary?.subOption) && activeTab !== 'patients') {
 setActiveTab('patients');
 }
 }
 }, [route.secretary?.category, route.secretary?.subOption, activeTab]);

 // Deleted Patients State
 const [deletedPatients, setDeletedPatients] = useState<any[]>([]);
 const [isLoadingDeleted, setIsLoadingDeleted] = useState<boolean>(false);

 // Walk-in Connect Modal State
 const [selectedWalkInForConnect, setSelectedWalkInForConnect] = useState<WalkInVisit | null>(null);
 const [walkInSearchPatient, setWalkInSearchPatient] = useState<string>('');
 const [selectedTargetPatient, setSelectedTargetPatient] = useState<any | null>(null);
 const [isConnectingWalkIn, setIsConnectingWalkIn] = useState<boolean>(false);

 // Search state
 const [searchQuery, setSearchQuery] = useState<string>('');
 const [filterNeedsFileNumber, setFilterNeedsFileNumber] = useState<boolean>(false);

  // Pre-calculate set of patient IDs who have appointments in the relevant practice: O(1) lookup
  const appointmentPatientIds = useMemo(() => {
    const targetPractice = scope !== 'unified' ? scope : null;
    const set = new Set<string>();
    for (let i = 0; i < appointments.length; i++) {
      const a = appointments[i];
      if (!targetPractice || a.practice === targetPractice) {
        set.add(a.patientId);
      }
    }
    return set;
  }, [appointments, scope]);

  // Check if patient needs a physical file number: O(1) instant lookup
  const checkPatientNeedsFileNumber = (patient: any): boolean => {
    if (patient.isDeleted) return false;
    const targetPractice = scope !== 'unified' ? scope : null;
    const physNum = getPhysicalFileNumber(patient, targetPractice);
    if (physNum && physNum.trim() !== '') return false;
    const hasApt = appointmentPatientIds.has(patient.id);
    const hasBalance = Boolean(patient.balance && patient.balance !== 0);
    return hasApt || hasBalance;
  };

 // Sort state
 const [sortField, setSortField] = useState<SortField | null>(null);
 const [sortDirection, setSortDirection] = useState<SortDirection | null>(null);

 // Filter Panel state
 const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
 const [stagedFilters, setStagedFilters] = useState<AppliedFilters>(INITIAL_FILTERS);
 const [appliedFilters, setAppliedFilters] = useState<AppliedFilters>(INITIAL_FILTERS);

 // Pagination state
 const [currentPage, setCurrentPage] = useState<number>(1);
 const [pageSize] = useState<number>(15);

 // Fetch deleted patients on tab change
 const fetchDeletedPatients = async () => {
 setIsLoadingDeleted(true);
 try {
 const list = await patientsApi.getPatients({ includeDeleted: 'deleted_only' });
 setDeletedPatients(list);
 } catch (err) {
 console.error('Failed to fetch deleted patients:', err);
 } finally {
 setIsLoadingDeleted(false);
 }
 };

 useEffect(() => {
 if (activeTab === 'deleted_patients') {
 fetchDeletedPatients();
 }
 }, [activeTab]);

 const handleRestorePatient = async (patientId: string) => {
 if (!confirm('آیا از بازیابی این بیمار و بازگرداندن پرونده او به فهرست فعال کلینیک اطمینان دارید؟')) return;
 try {
 await restorePatient(patientId);
 alert('بیمار با موفقیت به فهرست فعال بیماران بازگردانده شد.');
 setDeletedPatients(prev => prev.filter(p => p.id !== patientId));
 } catch (err: any) {
 alert(err.message || 'خطا در بازیابی بیمار');
 }
 };

 const handleConfirmConnectWalkIn = async () => {
 if (!selectedWalkInForConnect || !selectedTargetPatient) return;
 setIsConnectingWalkIn(true);
 try {
 await convertWalkInVisit(selectedWalkInForConnect.id, selectedTargetPatient.id);
 alert('مراجعه آزاد با موفقیت به پرونده بیمار متصل گردید و سوابق مالی ثبت شد.');
 setSelectedWalkInForConnect(null);
 setSelectedTargetPatient(null);
 setWalkInSearchPatient('');
 } catch (err: any) {
 alert(err.message || 'خطا در اتصال مراجعه آزاد به پرونده');
 } finally {
 setIsConnectingWalkIn(false);
 }
 };

 const matchingPatientsForWalkIn = useMemo(() => {
 if (!walkInSearchPatient.trim()) return [];
 const q = walkInSearchPatient.trim().toLowerCase();
 return patients.filter(p =>
 p.name.toLowerCase().includes(q) ||
 p.mobile.includes(q) ||
 (p.nationalId && p.nationalId.includes(q)) ||
 (p.fileNumber && p.fileNumber.includes(q))
 ).slice(0, 10);
 }, [patients, walkInSearchPatient]);

 const filteredWalkInVisits = useMemo(() => {
 return walkInVisits.filter(w => {
 if (scope !== 'unified' && w.practice !== scope) return false;
 if (!searchQuery.trim()) return true;
 const q = searchQuery.trim().toLowerCase();
 return (
 w.patientName.toLowerCase().includes(q) ||
 w.mobile.includes(q) ||
 (w.serviceName && w.serviceName.toLowerCase().includes(q))
 );
 });
 }, [walkInVisits, scope, searchQuery]);

 const filterPanelRef = useRef<HTMLDivElement>(null);

 // Close filter panel on click outside
 useEffect(() => {
 const handleClickOutside = (event: MouseEvent) => {
 if (filterPanelRef.current && !filterPanelRef.current.contains(event.target as Node)) {
 setIsFilterOpen(false);
 }
 };
 if (isFilterOpen) {
 document.addEventListener('mousedown', handleClickOutside);
 }
 return () => {
 document.removeEventListener('mousedown', handleClickOutside);
 };
 }, [isFilterOpen]);

 // Prune local practice filters outside active Top Bar scope when scope changes
 useEffect(() => {
 if (scope !== 'unified') {
 setAppliedFilters(prev => {
 const valid = prev.practice.filter(p => p === scope);
 const shouldResetBoth = prev.bothPractices;
 if (valid.length === prev.practice.length && !shouldResetBoth) return prev;
 return {
 ...prev,
 practice: valid as PracticeType[],
 bothPractices: false
 };
 });
 setStagedFilters(prev => {
 const valid = prev.practice.filter(p => p === scope);
 const shouldResetBoth = prev.bothPractices;
 if (valid.length === prev.practice.length && !shouldResetBoth) return prev;
 return {
 ...prev,
 practice: valid as PracticeType[],
 bothPractices: false
 };
 });
 }
 }, [scope]);

 // Sync staged filters when opening panel
 const handleOpenFilterPanel = () => {
 const currentPracticeFilters = scope !== 'unified'
 ? appliedFilters.practice.filter(p => p === scope)
 : appliedFilters.practice;

 setStagedFilters({
 ...appliedFilters,
 practice: currentPracticeFilters,
 bothPractices: scope !== 'unified' ? false : appliedFilters.bothPractices,
      allThreePractices: scope !== 'unified' ? false : appliedFilters.allThreePractices
 });
 setIsFilterOpen(prev => !prev);
 };

 // Base scope filtering
 const scopePatients = useMemo(() => {
 return patients.filter(p => hasPracticeMembership(p, scope));
 }, [patients, scope]);

 // Search filtering
 const searchFilteredPatients = useMemo(() => {
 if (!searchQuery.trim()) return scopePatients;
 const q = searchQuery.toLowerCase().trim();
 return scopePatients.filter(p => {
 const hasMatchName = p.name.toLowerCase().includes(q);
 const hasMatchMobile = p.mobile.includes(q);
 const hasMatchFile = (p.fileNumber && p.fileNumber.toLowerCase().includes(q)) ||
 getPhysicalFileNumber(p, 'dental').includes(q) ||
 getPhysicalFileNumber(p, 'aesthetic').includes(q) ||
        getPhysicalFileNumber(p, 'laser').includes(q);
 const hasMatchNational = p.nationalId && p.nationalId.includes(q);
 return hasMatchName || hasMatchMobile || hasMatchFile || hasMatchNational;
 });
 }, [scopePatients, searchQuery]);

 // Generic Filter logic (Group OR, Inter-group AND)
 const filterFilteredPatients = useMemo(() => {
 return searchFilteredPatients.filter(patient => {
 // 1. Financial Status Group (OR logic)
 if (appliedFilters.financialStatus.length > 0) {
 const matchesFinancial = appliedFilters.financialStatus.some(status => {
 if (status === 'settled') return patient.balance === 0;
 if (status === 'positive') return patient.balance > 0;
 if (status === 'negative') return patient.balance < 0;
 return false;
 });
 if (!matchesFinancial) return false;
 }

 // 2. Practice Membership Group (OR logic)
 if (appliedFilters.practice.length > 0) {
 const matchesPractice = appliedFilters.practice.some(pType =>
 hasPracticeMembership(patient, pType)
 );
 if (!matchesPractice) return false;
 }

 // 3. Both Practices Membership Filter (AND logic)
 // 3. Both Practices Filter (Dental + Aesthetic)
    if (appliedFilters.bothPractices) {
      const hasDental = patient.memberships?.some(m => m.practice === 'dental');
      const hasAesthetic = patient.memberships?.some(m => m.practice === 'aesthetic');
      if (!hasDental || !hasAesthetic) return false;
    }

    // 4. All Three Practices Filter (Dental + Aesthetic + Laser)
    if (appliedFilters.allThreePractices) {
      const hasDental = patient.memberships?.some(m => m.practice === 'dental');
      const hasAesthetic = patient.memberships?.some(m => m.practice === 'aesthetic');
      const hasLaser = patient.memberships?.some(m => m.practice === 'laser');
      if (!hasDental || !hasAesthetic || !hasLaser) return false;
    }

 // 4. Filter Patients Needing File Number
 if (filterNeedsFileNumber) {
 if (!checkPatientNeedsFileNumber(patient)) return false;
 }

    return true;
    });
  }, [searchFilteredPatients, appliedFilters, filterNeedsFileNumber, appointmentPatientIds, scope]);

  // Sorting logic on entire filtered dataset (optimized for instant rendering)
  const sortedPatients = useMemo(() => {
    if (!sortField || !sortDirection) return filterFilteredPatients;

    const list = [...filterFilteredPatients];
    const isAsc = sortDirection === 'asc';

    if (sortField === 'balance') {
      return list.sort((a, b) => isAsc ? a.balance - b.balance : b.balance - a.balance);
    }

    if (sortField === 'name') {
      const collator = new Intl.Collator('fa', { sensitivity: 'base' });
      return list.sort((a, b) => isAsc ? collator.compare(a.name, b.name) : collator.compare(b.name, a.name));
    }

    if (sortField === 'mobile') {
      return list.sort((a, b) => isAsc ? a.mobile.localeCompare(b.mobile) : b.mobile.localeCompare(a.mobile));
    }

    if (sortField === 'nationalId') {
      return list.sort((a, b) => {
        const natA = a.nationalId || '';
        const natB = b.nationalId || '';
        return isAsc ? natA.localeCompare(natB) : natB.localeCompare(natA);
      });
    }

    if (sortField === 'fileNumber') {
      const mapped = list.map(item => {
        const raw = getPhysicalFileNumber(item, scope) || '';
        const parsed = parseInt(raw.replace(/\D/g, ''), 10);
        return {
          item,
          raw,
          num: isNaN(parsed) ? null : parsed
        };
      });

      mapped.sort((a, b) => {
        if (a.num !== null && b.num !== null) {
          return isAsc ? a.num - b.num : b.num - a.num;
        }
        if (a.num !== null) return isAsc ? -1 : 1;
        if (b.num !== null) return isAsc ? 1 : -1;
        return isAsc ? a.raw.localeCompare(b.raw, 'fa') : b.raw.localeCompare(a.raw, 'fa');
      });

      return mapped.map(m => m.item);
    }

    return list;
  }, [filterFilteredPatients, sortField, sortDirection, scope]);

 // Reset pagination on search, filter, or sort changes
 const handleSearchChange = (val: string) => {
 setSearchQuery(val);
 setCurrentPage(1);
 };

 const handleApplyFilters = () => {
 setAppliedFilters({
 ...stagedFilters,
 bothPractices: scope !== 'unified' ? false : stagedFilters.bothPractices
 });
 setIsFilterOpen(false);
 setCurrentPage(1);
 };

 const handleClearFilters = () => {
 setStagedFilters(INITIAL_FILTERS);
 setAppliedFilters(INITIAL_FILTERS);
 setIsFilterOpen(false);
 setCurrentPage(1);
 };

 const handleRemoveSingleFilter = (type: 'financialStatus' | 'practice', value: string) => {
 const updated = {
 ...appliedFilters,
 [type]: (appliedFilters[type] as string[]).filter(v => v !== value)
 };
 setAppliedFilters(updated);
 setStagedFilters(updated);
 setCurrentPage(1);
 };

 const handleRemoveBooleanFilter = (key: 'bothPractices' | 'allThreePractices') => {
 const updated = {
 ...appliedFilters,
 [key]: false
 };
 setAppliedFilters(updated);
 setStagedFilters(updated);
 setCurrentPage(1);
 };

 // Toggle Column Sort
 const handleSortClick = (field: SortField) => {
 if (sortField !== field) {
 setSortField(field);
 setSortDirection('asc');
 } else {
 if (sortDirection === 'asc') {
 setSortDirection('desc');
 } else if (sortDirection === 'desc') {
 setSortField(null);
 setSortDirection(null);
 } else {
 setSortDirection('asc');
 }
 }
 setCurrentPage(1);
 };

 // Pagination slicing
 const totalItems = sortedPatients.length;
 const totalPages = Math.ceil(totalItems / pageSize) || 1;
 const activePage = Math.min(Math.max(1, currentPage), totalPages);
 const startIndex = (activePage - 1) * pageSize;
 const paginatedPatients = sortedPatients.slice(startIndex, startIndex + pageSize);

 // Active filter count calculation
 const activeFiltersCount =
 appliedFilters.financialStatus.length +
 appliedFilters.practice.length +
 (appliedFilters.bothPractices ? 1 : 0) +
    (appliedFilters.allThreePractices ? 1 : 0) +
 (filterNeedsFileNumber ? 1 : 0);

  const countNeedingFileNumber = useMemo(() => {
    return scopePatients.filter(p => checkPatientNeedsFileNumber(p)).length;
  }, [scopePatients, appointmentPatientIds, scope]);

 return (
 <div className="space-y-6 pb-12">

 {activeTab === 'deposits' ? (
 <DepositsTableView />
 ) : activeTab === 'walk_in_visits' ? (
 /* Walk In Visits View */
 <div className="space-y-4">
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
 <div>
 <h2 className="text-lg font-bold text-slate-800">فهرست مراجعین بار اول کلینیک</h2>
 </div>

 <div className="flex items-center gap-3">
 <div className="relative">
 <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
 <input
 type="text"
 value={searchQuery}
 onChange={(e) => setSearchQuery(e.target.value)}
 placeholder="جستجو با نام یا موبایل..."
 className="bg-slate-50 border border-slate-200 rounded-xl pr-9 pl-4 py-1.5 text-xs font-semibold text-slate-800 outline-none w-60 focus:border-amber-500 focus:bg-white transition-colors"
 />
 </div>

 <button
 type="button"
 onClick={() => openNewWalkIn()}
 className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
 >
 <Plus className="w-4 h-4" />
 <span>ثبت مراجع بار اول</span>
 </button>
 </div>
 </div>

 <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
 <div className="overflow-x-auto">
 <table className="w-full text-right text-xs">
 <thead>
 <tr className="bg-slate-100/80 text-slate-600 font-bold border-b border-slate-200">
 <th className="p-3.5">تاریخ و زمان ثبت</th>
 <th className="p-3.5">بیمار و تماس</th>
 <th className="p-3.5">مطب و پزشک</th>
 <th className="p-3.5">شرح خدمات</th>
 <th className="p-3.5">مبلغ دریافتی</th>
 <th className="p-3.5">وضعیت رکورد</th>
 <th className="p-3.5 text-center">عملیات</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
 {filteredWalkInVisits.length === 0 ? (
 <tr>
 <td colSpan={7} className="p-8 text-center text-slate-400">
 هیچ مراجع بار اولی ثبت نشده است.
 </td>
 </tr>
 ) : (
 filteredWalkInVisits.map(w => {
 const doctor = doctors.find(d => d.id === w.doctorId);
 return (
 <tr key={w.id} className="hover:bg-slate-50/80 transition-colors">
 <td className="p-3.5 font-bold text-slate-800 whitespace-nowrap">
 <div>{formatJalaliDateDisplay(w.visitDate)}</div>
 <div className="text-[10px] text-slate-400 dir-ltr text-right">{toFarsiDigits(w.visitTime)}</div>
 </td>

 <td className="p-3.5 whitespace-nowrap">
 <div className="font-bold text-slate-800">{w.patientName}</div>
 <div className="text-[11px] text-slate-500 dir-ltr text-right">{toFarsiDigits(w.mobile)}</div>
 </td>

 <td className="p-3.5 whitespace-nowrap">
 <div className="flex items-center gap-1.5">
 {w.practice === 'aesthetic' ? (
 <span className="px-2 py-0.5 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">
 زیبایی
 </span>
 ) : (
 <span className="px-2 py-0.5 rounded-lg bg-teal-50 text-teal-700 border border-teal-200 text-[10px] font-bold">
 دندانپزشکی
 </span>
 )}
 <span className="text-slate-600 text-xs font-semibold">{doctor?.name || '-'}</span>
 </div>
 </td>

 <td className="p-3.5 max-w-[200px] truncate text-slate-600">
 {w.serviceName || '-'}
 </td>

 <td className="p-3.5 whitespace-nowrap">
 <div className="font-black text-emerald-700" dir="ltr" style={{ unicodeBidi: 'isolate' }}>
 {formatCurrency(w.amount)}
 </div>
 <div className="text-[10px] text-slate-400">{w.posAccount || 'صندوق'}</div>
 </td>

 <td className="p-3.5 whitespace-nowrap">
 {w.status === 'converted' ? (
 <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
 <Check className="w-3 h-3 text-indigo-600" />
 <span>متصل به پرونده اصلی</span>
 </span>
 ) : (
 <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
 <UserCheck className="w-3.5 h-3.5 shrink-0" style={{ color: "#b45309", strokeWidth: 2.5 }} />
 <span>مراجع بار اول</span>
 </span>
 )}
 </td>

 <td className="p-3.5 whitespace-nowrap text-center">
 {w.status !== 'converted' ? (
 <button
 type="button"
 onClick={() => openConvertWalkIn(w)}
 className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 mx-auto shadow-2xs"
 title="تشکیل و تبدیل به پرونده رسمی بیمار با شماره پرونده اختصاصی"
 >
 <UserPlus className="w-3.5 h-3.5" />
 <span>تبدیل به پرونده</span>
 </button>
 ) : (
 <span className="text-[11px] text-slate-400 font-semibold">متصل شده</span>
 )}
 </td>
 </tr>
 );
 })
 )}
 </tbody>
 </table>
 </div>
 </div>
 </div>
 ) : activeTab === 'deleted_patients' ? (
 /* Deleted Patients View */
 <div className="space-y-4">
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
 <div>
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
 <Trash2 className="w-4 h-4" />
 </div>
 <h2 className="text-lg font-bold text-slate-800">بیماران حذف‌شده (بایگانی منطقی)</h2>
 </div>
 </div>

 <button
 type="button"
 onClick={fetchDeletedPatients}
 disabled={isLoadingDeleted}
 className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
 >
 <RotateCw className={`w-3.5 h-3.5 ${isLoadingDeleted ? 'animate-spin' : ''}`} />
 <span>به‌روزرسانی فهرست</span>
 </button>
 </div>

 <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
 <div className="overflow-x-auto">
 <table className="w-full text-right text-xs">
 <thead>
 <tr className="bg-slate-100/80 text-slate-600 font-bold border-b border-slate-200">
 <th className="p-3.5">نام بیمار</th>
 <th className="p-3.5">شماره تماس / کد ملی</th>
 <th className="p-3.5">تاریخ حذف</th>
 <th className="p-3.5">دلیل حذف</th>
 <th className="p-3.5">توضیحات منشی</th>
 <th className="p-3.5 text-center">عملیات</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
 {isLoadingDeleted ? (
 <tr>
 <td colSpan={6} className="p-8 text-center text-slate-400">
 در حال بارگذاری بیماران حذف‌شده...
 </td>
 </tr>
 ) : deletedPatients.length === 0 ? (
 <tr>
 <td colSpan={6} className="p-8 text-center text-slate-400">
 هیچ بیماری در فهرست حذف‌شده وجود ندارد.
 </td>
 </tr>
 ) : (
 deletedPatients.map(p => (
 <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
 <td className="p-3.5 font-bold text-slate-800 whitespace-nowrap">
 {p.name}
 </td>
 <td className="p-3.5 whitespace-nowrap">
 <div className="dir-ltr text-right">{toFarsiDigits(p.mobile)}</div>
 {p.nationalId && (
 <div className="text-[10px] text-slate-400 dir-ltr text-right">کد ملی: {toFarsiDigits(p.nationalId)}</div>
 )}
 </td>
 <td className="p-3.5 whitespace-nowrap text-slate-600 font-bold">
 {p.deletedAt ? formatJalaliDateDisplay(p.deletedAt.slice(0, 10)) : '-'}
 </td>
 <td className="p-3.5 whitespace-nowrap">
 <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-[11px] font-bold">
 {p.deleteReason || 'نامشخص'}
 </span>
 </td>
 <td className="p-3.5 max-w-[250px] truncate text-slate-600">
 {p.deleteNotes || '-'}
 </td>
 <td className="p-3.5 whitespace-nowrap text-center">
 <button
 type="button"
 onClick={() => handleRestorePatient(p.id)}
 className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center gap-1 mx-auto"
 title="بازیابی بیمار و بازگشت به فهرست فعال"
 >
 <RotateCw className="w-3.5 h-3.5" />
 <span>بازیابی بیمار</span>
 </button>
 </td>
 </tr>
 ))
 )}
 </tbody>
 </table>
 </div>
 </div>
 </div>
 ) : (
 <>
 {/* Header & Search / Filter Controls */}
 <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
 <div>
 <h2 className="text-lg font-bold text-slate-800">بانک جامع پرونده‌های دیجیتال بیماران</h2>
 </div>

 <div className="flex flex-wrap items-center gap-3">

 {/* Search Bar */}
 <div className="relative">
 <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
 <input
 type="text"
 value={searchQuery}
 onChange={(e) => handleSearchChange(e.target.value)}
 placeholder="جستجو با نام، موبایل، کد ملی یا پرونده..."
 className="bg-slate-50 border border-slate-200 rounded-xl pr-9 pl-4 py-1.5 text-xs font-semibold text-slate-800 outline-none w-64 focus:border-indigo-500 focus:bg-white transition-colors"
 />
 {searchQuery && (
 <button
 onClick={() => handleSearchChange('')}
 className="absolute left-2.5 top-2.5 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
 >
 <X className="w-3.5 h-3.5" />
 </button>
 )}
 </div>

 {/* Filter Popover Button */}
 <div className="relative" ref={filterPanelRef}>
 <button
 onClick={handleOpenFilterPanel}
 className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${activeFiltersCount > 0 || isFilterOpen
 ? 'bg-indigo-50 border-indigo-300 text-indigo-700 shadow-2xs'
 : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
 }`}
 >
 <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
 <span>فیلترها</span>
 {activeFiltersCount > 0 && (
 <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-black flex items-center justify-center">
 {toFarsiDigits(activeFiltersCount)}
 </span>
 )}
 </button>

 {/* Filter Popover Panel */}
 {isFilterOpen && (
 <div className="absolute left-0 mt-2 w-72 sm:w-80 bg-white rounded-2xl shadow-xl border border-slate-200 z-50 p-4 animate-in fade-in zoom-in-95 duration-150">
 <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
 <div className="flex items-center gap-2">
 <Filter className="w-4 h-4 text-indigo-600" />
 <h3 className="text-xs font-bold text-slate-800">فیلتر پیشرفته پرونده‌ها</h3>
 </div>
 <button
 onClick={() => setIsFilterOpen(false)}
 className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
 >
 <X className="w-4 h-4" />
 </button>
 </div>

 <div className="space-y-4 max-h-80 overflow-y-auto pr-1">

 {/* Financial Status Filter Group */}
 <div>
 <label className="text-[11px] font-bold text-slate-700 block mb-2">
 وضعیت مالی بیمار:
 </label>
 <div className="space-y-1.5">
 {[
 { id: 'negative', label: 'بالانس منفی (بدهکار)', color: 'text-rose-600' },
 { id: 'positive', label: 'بالانس مثبت (بستانکار)', color: 'text-emerald-600' },
 { id: 'settled', label: 'تسویه کامل', color: 'text-slate-600' }
 ].map(opt => {
 const isChecked = stagedFilters.financialStatus.includes(opt.id as FinancialStatusFilter);
 return (
 <label
 key={opt.id}
 className={`flex items-center justify-between p-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${isChecked
 ? 'bg-indigo-50/60 border-indigo-200 text-indigo-900'
 : 'bg-slate-50/50 border-slate-100 hover:bg-slate-50 text-slate-700'
 }`}
 >
 <span className={opt.color}>{opt.label}</span>
 <input
 type="checkbox"
 checked={isChecked}
 onChange={(e) => {
 const nextStatus = e.target.checked
 ? [...stagedFilters.financialStatus, opt.id as FinancialStatusFilter]
 : stagedFilters.financialStatus.filter(s => s !== opt.id);
 setStagedFilters({ ...stagedFilters, financialStatus: nextStatus });
 }}
 className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
 />
 </label>
 );
 })}
 </div>
 </div>

 {/* Practice / Section Filter Group */}
 <div>
 <div className="flex items-center justify-between mb-2">
 <label className="text-[11px] font-bold text-slate-700 block">
 عضویت در مطب / بخش:
 </label>
 {scope !== 'unified' && (
 <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
 محدود شده
 </span>
 )}
 </div>
 <div className="space-y-1.5">
 {[
 { id: 'dental', label: 'دندانپزشکی (دکتر آخرتی)', icon: Stethoscope, color: 'text-teal-700' },
                  { id: 'aesthetic', label: 'داخلی و زیبایی (دکتر رمضانی)', icon: Sparkles, color: 'text-indigo-700' },
                  { id: 'laser', label: 'اپراتور لیزر', icon: Zap, color: 'text-fuchsia-700' }
 ].map(opt => {
 const IconComp = opt.icon;
 const isOutsideScope = scope !== 'unified' && scope !== opt.id;
 const isChecked = stagedFilters.practice.includes(opt.id as PracticeType) && !isOutsideScope;
 return (
 <label
 key={opt.id}
 className={`flex items-center justify-between p-2 rounded-xl border text-xs font-semibold transition-colors ${isOutsideScope
 ? 'bg-slate-100/70 border-slate-200 text-slate-400 cursor-not-allowed opacity-60 select-none'
 : isChecked
 ? 'bg-indigo-50/60 border-indigo-200 text-indigo-900 cursor-pointer'
 : 'bg-slate-50/50 border-slate-100 hover:bg-slate-50 text-slate-700 cursor-pointer'
 }`}
 title={isOutsideScope ? 'این بخش خارج از محدوده مطب انتخاب‌شده در Top Bar است' : undefined}
 >
 <div className="flex items-center gap-1.5">
 <IconComp className={`w-3.5 h-3.5 ${isOutsideScope ? 'text-slate-400' : opt.color}`} />
 <span>{opt.label}</span>
 {isOutsideScope && (
 <span className="text-[10px] text-slate-400 font-normal mr-1">
 (خارج از Scope فعلی)
 </span>
 )}
 </div>
 <input
 type="checkbox"
 checked={isChecked}
 disabled={isOutsideScope}
 onChange={(e) => {
 if (isOutsideScope) return;
 const nextPractices = e.target.checked
 ? [...stagedFilters.practice, opt.id as PracticeType]
 : stagedFilters.practice.filter(p => p !== opt.id);
 setStagedFilters({ ...stagedFilters, practice: nextPractices });
 }}
 className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:cursor-not-allowed"
 />
 </label>
 );
 })}

 {/* All Three Practices Option */}
                {(() => {
                  const isOutsideScope = scope !== 'unified';
                  const isChecked = stagedFilters.allThreePractices && !isOutsideScope;
                  return (
                    <label
                      key="all-three-practices"
                      className={`flex items-center justify-between p-2 rounded-xl border text-xs font-semibold transition-colors ${isOutsideScope
                        ? 'bg-slate-100/70 border-slate-200 text-slate-400 cursor-not-allowed opacity-60 select-none'
                        : isChecked
                        ? 'bg-fuchsia-50/70 border-fuchsia-300 text-fuchsia-950 cursor-pointer'
                        : 'bg-slate-50/50 border-slate-100 hover:bg-slate-50 text-slate-700 cursor-pointer'
                      }`}
                      title={isOutsideScope ? 'این فیلتر فقط در حالت کلینیک مشترک (همه مطب‌ها) قابل انتخاب است' : undefined}
                    >
                      <div className="flex items-center gap-1.5">
                        <Building2 className={`w-3.5 h-3.5 ${isOutsideScope ? 'text-slate-400' : 'text-fuchsia-600'}`} />
                        <span>عضویت در هر سه مطب (زیبایی + دندان + لیزر)</span>
                        {isOutsideScope && (
                          <span className="text-[10px] text-slate-400 font-normal mr-1">
                            (غیرفعال در این Scope)
                          </span>
                        )}
                      </div>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isOutsideScope}
                        onChange={(e) => {
                          if (isOutsideScope) return;
                          setStagedFilters({ ...stagedFilters, allThreePractices: e.target.checked });
                        }}
                        className="w-4 h-4 rounded border-slate-300 text-fuchsia-600 focus:ring-fuchsia-500 cursor-pointer disabled:cursor-not-allowed"
                      />
                    </label>
                  );
                })()}

                {/* Both Practices Option */}
 {(() => {
 const isOutsideScope = scope !== 'unified';
 const isChecked = stagedFilters.bothPractices && !isOutsideScope;
 return (
 <label
 key="both-practices"
 className={`flex items-center justify-between p-2 rounded-xl border text-xs font-semibold transition-colors ${isOutsideScope
 ? 'bg-slate-100/70 border-slate-200 text-slate-400 cursor-not-allowed opacity-60 select-none'
 : isChecked
 ? 'bg-indigo-50/60 border-indigo-200 text-indigo-900 cursor-pointer'
 : 'bg-slate-50/50 border-slate-100 hover:bg-slate-50 text-slate-700 cursor-pointer'
 }`}
 title={isOutsideScope ? 'این فیلتر فقط در حالت کلینیک مشترک (همه مطب‌ها) قابل انتخاب است' : undefined}
 >
 <div className="flex items-center gap-1.5">
 <Building2 className={`w-3.5 h-3.5 ${isOutsideScope ? 'text-slate-400' : 'text-purple-700'}`} />
 <span>هر دو مطب</span>
 {isOutsideScope && (
 <span className="text-[10px] text-slate-400 font-normal mr-1">
 (غیرفعال در این Scope)
 </span>
 )}
 </div>
 <input
 type="checkbox"
 checked={isChecked}
 disabled={isOutsideScope}
 onChange={(e) => {
 if (isOutsideScope) return;
 setStagedFilters({ ...stagedFilters, bothPractices: e.target.checked });
 }}
 className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:cursor-not-allowed"
 />
 </label>
 );
 })()}
 </div>
 </div>

 </div>

 {/* Panel Actions */}
 <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 mt-4">
 <button
 onClick={handleClearFilters}
 className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
 >
 <RotateCcw className="w-3 h-3" />
 <span>پاک کردن</span>
 </button>
 <button
 onClick={handleApplyFilters}
 className="px-4 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
 >
 <Check className="w-3.5 h-3.5" />
 <span>اعمال فیلتر</span>
 </button>
 </div>
 </div>
 )}
 </div>

 {/* New Patient Button */}
 <button
 onClick={() => setIsNewPatientOpen(true)}
 className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
 >
 <Plus className="w-4 h-4" />
 <span>+ تشکیل پرونده جدید</span>
 </button>
 </div>
 </div>

 {/* Active Filter Chips Bar */}
 {activeFiltersCount > 0 && (
 <div className="flex flex-wrap items-center gap-2 bg-indigo-50/50 p-3 rounded-2xl border border-indigo-100/80">
 <span className="text-xs font-bold text-indigo-900 ml-1 flex items-center gap-1">
 <Filter className="w-3.5 h-3.5 text-indigo-600" />
 <span>فیلترهای فعال ({toFarsiDigits(activeFiltersCount)}):</span>
 </span>

 {appliedFilters.financialStatus.map(st => {
 const labelMap: Record<FinancialStatusFilter, string> = {
 settled: 'تسویه کامل',
 positive: 'بالانس مثبت',
 negative: 'بالانس منفی'
 };
 return (
 <span
 key={st}
 className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-indigo-200 text-indigo-900 rounded-lg text-xs font-bold shadow-2xs"
 >
 <span>{labelMap[st]}</span>
 <button
 onClick={() => handleRemoveSingleFilter('financialStatus', st)}
 className="p-0.5 hover:bg-indigo-100 rounded-md transition-colors cursor-pointer text-indigo-600"
 >
 <X className="w-3 h-3" />
 </button>
 </span>
 );
 })}

 {appliedFilters.practice.map(p => {
 const labelMap: Record<PracticeType, string> = {
 dental: 'دندانپزشکی',
 aesthetic: 'داخلی و زیبایی',
 laser: 'اپراتور لیزر'
 };
 return (
 <span
 key={p}
 className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-indigo-200 text-indigo-900 rounded-lg text-xs font-bold shadow-2xs"
 >
 <span>{labelMap[p]}</span>
 <button
 onClick={() => handleRemoveSingleFilter('practice', p)}
 className="p-0.5 hover:bg-indigo-100 rounded-md transition-colors cursor-pointer text-indigo-600"
 >
 <X className="w-3 h-3" />
 </button>
 </span>
 );
 })}

 
        {appliedFilters.allThreePractices && (
          <span
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-fuchsia-300 text-fuchsia-900 rounded-lg text-xs font-bold shadow-2xs"
          >
            <span>عضویت در هر ۳ مطب</span>
            <button
              onClick={() => handleRemoveBooleanFilter('allThreePractices')}
              className="p-0.5 hover:bg-fuchsia-100 rounded-md transition-colors cursor-pointer text-fuchsia-600"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        )}

        {appliedFilters.bothPractices && (
 <span
 className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-indigo-200 text-indigo-900 rounded-lg text-xs font-bold shadow-2xs"
 >
 <span>هر دو مطب</span>
 <button
 onClick={() => handleRemoveBooleanFilter('bothPractices')}
 className="p-0.5 hover:bg-indigo-100 rounded-md transition-colors cursor-pointer text-indigo-600"
 >
 <X className="w-3 h-3" />
 </button>
 </span>
 )}

 <button
 onClick={handleClearFilters}
 className="text-[11px] font-bold text-rose-600 hover:text-rose-800 hover:underline mr-auto cursor-pointer"
 >
 حذف همه فیلترها
 </button>
 </div>
 )}

 {/* Patients Counter & Results Indicator */}
 <div className="flex items-center justify-between border-b border-slate-200 pb-2">
 <div className="flex items-center gap-2">
 <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white shadow-xs">
 <Users className="w-4 h-4" />
 <span>نتایج پرونده‌ها</span>
 <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-white/20 text-white">
 {toFarsiDigits(totalItems)}
 </span>
 </div>

 {(activeFiltersCount > 0 || searchQuery.trim()) && (
 <span className="text-xs text-slate-500 font-medium">
 (از مجموع {toFarsiDigits(scopePatients.length)} پرونده)
 </span>
 )}

 {countNeedingFileNumber > 0 && (
 <button
 type="button"
 onClick={() => {
 setFilterNeedsFileNumber(prev => !prev);
 setCurrentPage(1);
 }}
 className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
 filterNeedsFileNumber
 ? 'bg-amber-500 text-white shadow-xs'
 : 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
 }`}
 title="فیلتر بیمارانی که نوبت یا تراکنش دارند اما شماره پرونده فیزیکی ندارند"
 >
 <AlertTriangle className={`w-3.5 h-3.5 ${filterNeedsFileNumber ? 'text-white' : 'text-amber-600'}`} />
 <span>نیازمند شماره پرونده:</span>
 <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
 filterNeedsFileNumber ? 'bg-white/20 text-white' : 'bg-amber-200 text-amber-900'
 }`}>
 {toFarsiDigits(countNeedingFileNumber)}
 </span>
 </button>
 )}
 </div>

 {/* Current Sort Indicator */}
 {sortField && sortDirection && (
 <div className="text-xs font-semibold text-slate-500 flex items-center gap-1">
 <span>مرتب‌سازی:</span>
 <span className="font-bold text-indigo-600">
 {sortField === 'name' && 'نام و نام خانوادگی'}
 {sortField === 'fileNumber' && 'شماره پرونده'}
 {sortField === 'mobile' && 'شماره موبایل'}
 {sortField === 'nationalId' && 'کد ملی'}
 {sortField === 'balance' && 'مانده حساب'}
 {' '}
 ({sortDirection === 'asc' ? 'صعودی ↑' : 'نزولی ↓'})
 </span>
 <button
 onClick={() => { setSortField(null); setSortDirection(null); }}
 className="text-slate-400 hover:text-rose-600 mr-1 cursor-pointer"
 title="حذف مرتب‌سازی"
 >
 <X className="w-3.5 h-3.5" />
 </button>
 </div>
 )}
 </div>

 {/* Patients Table */}
 <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
 <div className="overflow-x-auto">
 <table className="w-full text-xs text-right">
 <thead>
 <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 select-none">

 {/* File Number Header */}
 <th
 onClick={() => handleSortClick('fileNumber')}
 className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 transition-colors group"
 >
 <div className="flex items-center gap-1.5">
 <span>شماره پرونده</span>
 <span className="text-slate-400 group-hover:text-indigo-600">
 {sortField === 'fileNumber' ? (
 sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-indigo-600 font-bold" /> : <ArrowDown className="w-3.5 h-3.5 text-indigo-600 font-bold" />
 ) : (
 <ArrowUpDown className="w-3 h-3 text-slate-300 opacity-60 group-hover:opacity-100" />
 )}
 </span>
 </div>
 </th>

 {/* Patient Name Header */}
 <th
 onClick={() => handleSortClick('name')}
 className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 transition-colors group"
 >
 <div className="flex items-center gap-1.5">
 <span>نام و نام خانوادگی</span>
 <span className="text-slate-400 group-hover:text-indigo-600">
 {sortField === 'name' ? (
 sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-indigo-600 font-bold" /> : <ArrowDown className="w-3.5 h-3.5 text-indigo-600 font-bold" />
 ) : (
 <ArrowUpDown className="w-3 h-3 text-slate-300 opacity-60 group-hover:opacity-100" />
 )}
 </span>
 </div>
 </th>

 {/* Mobile Header */}
 <th
 onClick={() => handleSortClick('mobile')}
 className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 transition-colors group"
 >
 <div className="flex items-center gap-1.5">
 <span>شماره موبایل</span>
 <span className="text-slate-400 group-hover:text-indigo-600">
 {sortField === 'mobile' ? (
 sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-indigo-600 font-bold" /> : <ArrowDown className="w-3.5 h-3.5 text-indigo-600 font-bold" />
 ) : (
 <ArrowUpDown className="w-3 h-3 text-slate-300 opacity-60 group-hover:opacity-100" />
 )}
 </span>
 </div>
 </th>

 {/* National ID Header */}
 <th
 onClick={() => handleSortClick('nationalId')}
 className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 transition-colors group"
 >
 <div className="flex items-center gap-1.5">
 <span>کد ملی</span>
 <span className="text-slate-400 group-hover:text-indigo-600">
 {sortField === 'nationalId' ? (
 sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-indigo-600 font-bold" /> : <ArrowDown className="w-3.5 h-3.5 text-indigo-600 font-bold" />
 ) : (
 <ArrowUpDown className="w-3 h-3 text-slate-300 opacity-60 group-hover:opacity-100" />
 )}
 </span>
 </div>
 </th>


 {/* Balance Header */}
 <th
 onClick={() => handleSortClick('balance')}
 className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 transition-colors group"
 >
 <div className="flex items-center gap-1.5">
 <span>مانده حساب</span>
 <span className="text-slate-400 group-hover:text-indigo-600">
 {sortField === 'balance' ? (
 sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-indigo-600 font-bold" /> : <ArrowDown className="w-3.5 h-3.5 text-indigo-600 font-bold" />
 ) : (
 <ArrowUpDown className="w-3 h-3 text-slate-300 opacity-60 group-hover:opacity-100" />
 )}
 </span>
 </div>
 </th>

 {/* Actions Header */}
 <th className="py-3.5 px-4 text-center">عملیات پرونده</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
 {paginatedPatients.length === 0 ? (
 <tr>
 <td colSpan={6} className="py-12 text-center text-slate-400 font-semibold">
 <div className="flex flex-col items-center justify-center gap-2">
 <Users className="w-8 h-8 text-slate-300" />
 <span>هیچ پرونده‌ای با این مشخصات یافت نشد.</span>
 {(activeFiltersCount > 0 || searchQuery) && (
 <button
 onClick={() => {
 handleSearchChange('');
 handleClearFilters();
 }}
 className="mt-1 text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
 >
 پاک کردن فیلترها و جستجو
 </button>
 )}
 </div>
 </td>
 </tr>
 ) : (
 paginatedPatients.map((patient) => (
 <tr key={patient.id} className="hover:bg-slate-50/80 transition-colors">

 {/* File Number */}
 <td className="py-3.5 px-4 font-bold text-indigo-600 dir-ltr text-right">
 {getPhysicalFileNumber(patient, scope !== 'unified' ? scope : null) ? (
 toFarsiDigits(getPatientFileNumberDisplay(patient, scope))
 ) : checkPatientNeedsFileNumber(patient) ? (
 <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-300 text-[10px] font-black shadow-2xs whitespace-nowrap" title="این بیمار دارای نوبت یا گردش مالی است ولی شماره پرونده فیزیکی ندارد.">
 <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
 <span>نیازمند شماره پرونده</span>
 </span>
 ) : (
 <span className="text-slate-400 font-semibold">-</span>
 )}
 </td>

 {/* Name */}
 <td className="py-3.5 px-4">
 <div className="flex items-center gap-2">
 <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0">
 {patient.name.charAt(0)}
 </div>
 <span className="font-bold text-slate-800">{patient.name}</span>
 </div>
 </td>

 {/* Mobile */}
 <td className="py-3.5 px-4 font-bold text-slate-700 dir-ltr text-right">
 {toFarsiDigits(patient.mobile)}
 </td>

 {/* National ID */}
 <td className="py-3.5 px-4 text-slate-500 font-semibold">
 {patient.nationalId ? toFarsiDigits(patient.nationalId) : '-'}
 </td>


 {/* Account Balance */}
 <td className="py-3.5 px-4">
 {patient.balance < 0 && (
 <span className="px-2.5 py-1 bg-rose-100 text-rose-800 font-bold rounded-lg text-[11px] inline-block whitespace-nowrap">
 <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
 -{formatMoneyNumber(Math.abs(patient.balance))}
 </span>
 </span>
 )}
 {patient.balance > 0 && (
 <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 font-bold rounded-lg text-[11px] inline-block whitespace-nowrap">
 <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
 {formatMoneyNumber(patient.balance)}
 </span>
 </span>
 )}
 {(patient.balance === 0 || !patient.balance) && (
 <span className="px-2.5 py-1 bg-slate-100 text-slate-600 font-semibold rounded-lg text-[11px] inline-block whitespace-nowrap">
 <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
 {formatMoneyNumber(0)}
 </span>
 </span>
 )}
 </td>

 {/* Actions */}
 <td className="py-3.5 px-4 text-center">
 <div className="flex items-center justify-center gap-1.5">

 <button
 onClick={() => window.open('#/patient/' + patient.id, '_blank')}
 className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold shadow-2xs flex items-center gap-1 cursor-pointer"
 >
 <Eye className="w-3.5 h-3.5" />
 <span>مشاهده پرونده</span>
 </button>

 <button
 onClick={() => openNewAppointment({ patient })}
 className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
 >
 <CalendarPlus className="w-3.5 h-3.5" />
 <span>نوبت</span>
 </button>

 {patient.balance < 0 && (
 <button
 onClick={() => openPaymentCollection(patient)}
 className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
 >
 <CreditCard className="w-3.5 h-3.5" />
 <span>تسویه</span>
 </button>
 )}

 </div>
 </td>

 </tr>
 ))
 )}
 </tbody>
 </table>
 </div>

 {/* Table Pagination Footer */}
 {totalItems > 0 && (
 <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 bg-slate-50/80 border-t border-slate-200 text-xs text-slate-600 font-semibold">
 <div>
 <span>نمایش </span>
 <span className="font-bold text-slate-800">{toFarsiDigits(startIndex + 1)}</span>
 <span> تا </span>
 <span className="font-bold text-slate-800">{toFarsiDigits(Math.min(startIndex + pageSize, totalItems))}</span>
 <span> از کل </span>
 <span className="font-bold text-slate-800">{toFarsiDigits(totalItems)}</span>
 <span> پرونده</span>
 </div>

 <div className="flex items-center gap-2">
 <button
 onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
 disabled={activePage === 1}
 className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-white text-slate-700 transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center gap-1 px-2.5"
 >
 <ChevronRight className="w-4 h-4" />
 <span>قبلی</span>
 </button>

 <span className="px-3 py-1 bg-white border border-slate-200 rounded-lg font-bold text-slate-800">
 صفحه {toFarsiDigits(activePage)} از {toFarsiDigits(totalPages)}
 </span>

 <button
 onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
 disabled={activePage === totalPages}
 className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-white text-slate-700 transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center gap-1 px-2.5"
 >
 <span>بعدی</span>
 <ChevronLeft className="w-4 h-4" />
 </button>
 </div>
 </div>
 )}
 </div>
 </>
 )}


 {/* Modal: Connect Walk-in to Regular Patient */}
 {selectedWalkInForConnect && (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
 <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-5 border border-slate-200 space-y-4">
 <div className="flex items-center justify-between border-b border-slate-100 pb-3">
 <div className="flex items-center gap-2">
 <Link className="w-5 h-5 text-indigo-600" />
 <h3 className="text-sm font-bold text-slate-800">
 اتصال مراجعه آزاد به پرونده بیمار
 </h3>
 </div>
 <button
 type="button"
 onClick={() => setSelectedWalkInForConnect(null)}
 className="text-slate-400 hover:text-slate-600 text-sm cursor-pointer"
 >
 <X className="w-4 h-4" />
 </button>
 </div>

 <div className="text-xs text-slate-600 space-y-3">
 <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
 <div className="font-bold text-slate-800">اطلاعات مراجعه آزاد:</div>
 <div className="text-slate-600">
 نام: <strong className="text-slate-800">{selectedWalkInForConnect.patientName}</strong> | موبایل: <strong className="text-slate-800 dir-ltr inline-block">{toFarsiDigits(selectedWalkInForConnect.mobile)}</strong>
 </div>
 <div className="text-slate-600">
 مبلغ: <strong className="text-emerald-700 dir-ltr inline-block">{formatCurrency(selectedWalkInForConnect.amount)}</strong>
 </div>
 </div>

 <div>
 <label className="block text-slate-700 font-bold mb-1">جستجوی پرونده بیمار در سامانه:</label>
 <div className="relative">
 <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
 <input
 type="text"
 value={walkInSearchPatient}
 onChange={(e) => setWalkInSearchPatient(e.target.value)}
 placeholder="نام، شماره موبایل یا کد ملی بیمار را وارد کنید..."
 className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-9 pl-4 py-2 text-slate-800 font-semibold outline-none focus:border-indigo-500 focus:bg-white text-xs"
 />
 </div>
 </div>

 {/* Patient Candidates List */}
 <div className="space-y-1.5 max-h-48 overflow-y-auto">
 {matchingPatientsForWalkIn.length === 0 ? (
 <p className="text-center text-slate-400 py-3">بیماری با این مشخصات یافت نشد.</p>
 ) : (
 matchingPatientsForWalkIn.map(p => (
 <div
 key={p.id}
 onClick={() => setSelectedTargetPatient(p)}
 className={`p-2.5 rounded-xl border text-xs cursor-pointer flex items-center justify-between transition-all ${
 selectedTargetPatient?.id === p.id
 ? 'bg-indigo-50 border-indigo-400 text-indigo-900 shadow-xs'
 : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
 }`}
 >
 <div>
 <div className="font-bold">{p.name}</div>
 <div className="text-[11px] text-slate-500 dir-ltr text-right">{toFarsiDigits(p.mobile)}</div>
 </div>
 <div className="text-left text-[11px] text-indigo-600 font-bold">
 {p.fileNumber ? toFarsiDigits(p.fileNumber) : p.id}
 </div>
 </div>
 ))
 )}
 </div>

 {selectedTargetPatient && (
 <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-[11px] font-medium leading-relaxed">
 ✓ با تایید اتصال، این مراجعه آزاد به عنوان یک خدمت انجام‌شده به همراه رسید پرداخت به پرونده بیمار <strong className="font-bold">«{selectedTargetPatient.name}»</strong> متصل خواهد شد و هیچ درآمدی دوبار ثبت نمی‌گردد.
 </div>
 )}
 </div>

 <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
 <button
 type="button"
 onClick={() => setSelectedWalkInForConnect(null)}
 disabled={isConnectingWalkIn}
 className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
 >
 انصراف
 </button>
 <button
 type="button"
 onClick={handleConfirmConnectWalkIn}
 disabled={isConnectingWalkIn || !selectedTargetPatient}
 className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition-all flex items-center gap-1.5 ${
 selectedTargetPatient && !isConnectingWalkIn
 ? 'bg-indigo-600 hover:bg-indigo-700 cursor-pointer shadow-xs'
 : 'bg-slate-300 cursor-not-allowed'
 }`}
 >
 {isConnectingWalkIn ? 'در حال اتصال...' : 'تأیید و اتصال به پرونده'}
 </button>
 </div>
 </div>
 </div>
 )}
 </div>
 );
};
