import React, { useState, useEffect, useMemo } from 'react';
import { useClinic } from '../../context/ClinicContext';
import { importApi } from '../../services/api';
import type { ImportRecord, PracticeType } from '../../types';
import { toFarsiDigits, toEnglishDigits } from '../../utils/persianUtils';
import {
  AlertTriangle,
  UserX,
  PhoneOff,
  Users,
  Sparkles,
  Stethoscope,
  Zap,
  Trash2,
  Edit3,
  GitMerge,
  UserCheck,
  RefreshCw,
  Info,
  Check,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  CheckCircle2
} from 'lucide-react';

export const ExcelImportView: React.FC = () => {
  const { refreshPatients } = useClinic();

  const [records, setRecords] = useState<ImportRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<
    'all' | 'invalid_phone' | 'missing_name' | 'pc_conflict' | 'duplicate' | 'missing_pc'
  >('all');

  // Sorting state
  const [sortField, setSortField] = useState<'pc' | 'name' | 'row'>('pc');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Pagination state
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 15;

  // Edit Modal State
  const [editingRecord, setEditingRecord] = useState<ImportRecord | null>(null);
  const [editPc, setEditPc] = useState<string>('');
  const [editName, setEditName] = useState<string>('');
  const [editPhone, setEditPhone] = useState<string>('');
  const [editPractice, setEditPractice] = useState<PracticeType>('aesthetic');
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Duplicate Resolution Modal State
  const [resolvingRecord, setResolvingRecord] = useState<ImportRecord | null>(null);
  const [isResolving, setIsResolving] = useState<boolean>(false);

  // Toast / Notification State
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Fetch Faulty Records
  const fetchRecords = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await importApi.getFaultyRecords();
      setRecords(data);
    } catch (err: any) {
      console.error(err);
      setLoadError(err.message || 'خطا در بارگذاری پرونده‌های دارای خطا');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  // Category counts
  const counts = useMemo(() => {
    let invalidPhone = 0;
    let missingName = 0;
    let pcConflict = 0;
    let duplicate = 0;
    let missingPc = 0;

    for (const r of records) {
      if (r.category === 'invalid_phone') invalidPhone++;
      else if (r.category === 'missing_name') missingName++;
      else if (r.category === 'pc_conflict') pcConflict++;
      else if (r.category === 'duplicate') duplicate++;
      else if (r.category === 'missing_pc') missingPc++;
    }

    return {
      all: records.length,
      invalidPhone,
      missingName,
      pcConflict,
      duplicate,
      missingPc
    };
  }, [records]);

  // Filtered Records by Category and Search Query
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      // Category filter
      if (activeCategoryFilter !== 'all' && r.category !== activeCategoryFilter) {
        return false;
      }

      // Search Query filter
      if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        const normQueryDigits = toEnglishDigits(query);

        const nameMatch = (r.normalizedName || r.rawName || '').toLowerCase().includes(query);
        const pcMatch = (r.normalizedPc || r.rawPc || '').toLowerCase().includes(normQueryDigits);
        const phoneMatch = (r.rawPhone || r.normalizedPhone || '').includes(normQueryDigits);
        const rowMatch = String(r.excelRowNumber).includes(normQueryDigits);

        if (!nameMatch && !pcMatch && !phoneMatch && !rowMatch) {
          return false;
        }
      }

      return true;
    });
  }, [records, activeCategoryFilter, searchQuery]);

  // Sorted Records
  const sortedRecords = useMemo(() => {
    return [...filteredRecords].sort((a, b) => {
      if (sortField === 'pc') {
        const pcA = (a.normalizedPc || a.rawPc || '').trim();
        const pcB = (b.normalizedPc || b.rawPc || '').trim();

        const numA = parseInt(toEnglishDigits(pcA).replace(/\D/g, ''), 10);
        const numB = parseInt(toEnglishDigits(pcB).replace(/\D/g, ''), 10);

        const hasNumA = !isNaN(numA);
        const hasNumB = !isNaN(numB);

        if (hasNumA && hasNumB) {
          return sortOrder === 'asc' ? numA - numB : numB - numA;
        }
        if (hasNumA && !hasNumB) return sortOrder === 'asc' ? -1 : 1;
        if (!hasNumA && hasNumB) return sortOrder === 'asc' ? 1 : -1;
        return sortOrder === 'asc'
          ? pcA.localeCompare(pcB, 'fa', { numeric: true })
          : pcB.localeCompare(pcA, 'fa', { numeric: true });
      }

      if (sortField === 'name') {
        const nameA = (a.normalizedName || a.rawName || '').trim();
        const nameB = (b.normalizedName || b.rawName || '').trim();
        return sortOrder === 'asc'
          ? nameA.localeCompare(nameB, 'fa')
          : nameB.localeCompare(nameA, 'fa');
      }

      if (sortField === 'row') {
        return sortOrder === 'asc'
          ? a.excelRowNumber - b.excelRowNumber
          : b.excelRowNumber - a.excelRowNumber;
      }

      return 0;
    });
  }, [filteredRecords, sortField, sortOrder]);

  // Reset page when filter or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [activeCategoryFilter, searchQuery]);

  // Paginated records
  const totalPages = Math.max(1, Math.ceil(sortedRecords.length / pageSize));
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedRecords.slice(start, start + pageSize);
  }, [sortedRecords, currentPage, pageSize]);

  // Open Edit Modal
  const handleOpenEdit = (rec: ImportRecord) => {
    setEditingRecord(rec);
    setEditPc(rec.normalizedPc || rec.rawPc || '');
    setEditName(rec.normalizedName || rec.rawName || '');
    setEditPhone(rec.rawPhone || rec.normalizedPhone || '');
    setEditPractice(rec.practice || 'aesthetic');
    setEditError(null);
  };

  // Submit Edit & Directly Commit into Patients Table
  const handleSaveAndCommit = async () => {
    if (!editingRecord) return;
    setIsSavingEdit(true);
    setEditError(null);

    try {
      await importApi.fixAndCommitFaultyRecord(editingRecord.id, {
        rawPc: editPc,
        rawName: editName,
        rawPhone: editPhone,
        practice: editPractice
      });

      // Remove record from local state immediately
      setRecords((prev) => prev.filter((r) => r.id !== editingRecord.id));
      setEditingRecord(null);
      setSuccessMsg(`پرونده «${editName}» با موفقیت اصلاح و مستقیماً در دیتابیس ثبت شد.`);
      await refreshPatients();
    } catch (err: any) {
      setEditError(err.message || 'خطا در اصلاح و ثبت پرونده');
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Resolve Duplicate & Commit Directly
  const handleResolveDuplicate = async (
    resolution: 'merged_same_person' | 'separate_different_person'
  ) => {
    if (!resolvingRecord) return;
    setIsResolving(true);
    try {
      await importApi.resolveAndCommitFaultyRecord(resolvingRecord.id, {
        resolution,
        targetPatientId: resolvingRecord.duplicateTargetPatientId || resolvingRecord.matchedPatient?.id
      });

      setRecords((prev) => prev.filter((r) => r.id !== resolvingRecord.id));
      setResolvingRecord(null);
      setSuccessMsg(
        resolution === 'merged_same_person'
          ? 'پرونده با موفقیت با بیمار اصلی ادغام و ثبت گردید.'
          : 'پرونده جدید به صورت مستقل در سیستم ثبت گردید.'
      );
      await refreshPatients();
    } catch (err: any) {
      alert(err.message || 'خطا در تعیین تکلیف پرونده تکراری');
    } finally {
      setIsResolving(false);
    }
  };

  // Delete Faulty Record
  const handleDeleteRecord = async (id: string, name: string) => {
    const confirmMsg = `آیا از حذف این رکورد خطادار (${name || 'بدون نام'}) از لیست اطمینان دارید؟`;
    if (!window.confirm(confirmMsg)) return;

    try {
      await importApi.deleteFaultyRecord(id);
      setRecords((prev) => prev.filter((r) => r.id !== id));
      setSuccessMsg('رکورد با موفقیت حذف گردید.');
    } catch (err: any) {
      alert(err.message || 'خطا در حذف رکورد');
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Success Notification Alert */}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-900 text-xs font-extrabold flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-700 hover:text-emerald-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Chips / Tabs & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-4">
        {/* Category Tabs & Refresh Button */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setActiveCategoryFilter('all')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer border ${
                activeCategoryFilter === 'all'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-200'
              }`}
            >
              <span>همه پرونده‌های خطادار</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  activeCategoryFilter === 'all' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-800'
                }`}
              >
                {toFarsiDigits(counts.all)}
              </span>
            </button>

            <button
              onClick={() => setActiveCategoryFilter('invalid_phone')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer border ${
                activeCategoryFilter === 'invalid_phone'
                  ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
                  : 'bg-rose-50/60 text-rose-800 hover:bg-rose-100 border-rose-200'
              }`}
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>شماره همراه نامعتبر</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  activeCategoryFilter === 'invalid_phone' ? 'bg-white/20 text-white' : 'bg-rose-200 text-rose-900'
                }`}
              >
                {toFarsiDigits(counts.invalidPhone)}
              </span>
            </button>

            <button
              onClick={() => setActiveCategoryFilter('missing_name')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer border ${
                activeCategoryFilter === 'missing_name'
                  ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                  : 'bg-amber-50/60 text-amber-800 hover:bg-amber-100 border-amber-200'
              }`}
            >
              <UserX className="w-3.5 h-3.5" />
              <span>نام ناقص / نامشخص</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  activeCategoryFilter === 'missing_name' ? 'bg-white/20 text-white' : 'bg-amber-200 text-amber-900'
                }`}
              >
                {toFarsiDigits(counts.missingName)}
              </span>
            </button>

            <button
              onClick={() => setActiveCategoryFilter('pc_conflict')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer border ${
                activeCategoryFilter === 'pc_conflict'
                  ? 'bg-orange-600 text-white border-orange-700 shadow-xs'
                  : 'bg-orange-50/60 text-orange-800 hover:bg-orange-100 border-orange-200'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>تعارض شماره پرونده</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  activeCategoryFilter === 'pc_conflict' ? 'bg-white/20 text-white' : 'bg-orange-200 text-orange-900'
                }`}
              >
                {toFarsiDigits(counts.pcConflict)}
              </span>
            </button>

            <button
              onClick={() => setActiveCategoryFilter('duplicate')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer border ${
                activeCategoryFilter === 'duplicate'
                  ? 'bg-purple-600 text-white border-purple-700 shadow-xs'
                  : 'bg-purple-50/60 text-purple-800 hover:bg-purple-100 border-purple-200'
              }`}
            >
              <GitMerge className="w-3.5 h-3.5" />
              <span>مشکوک به تکراری</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  activeCategoryFilter === 'duplicate' ? 'bg-white/20 text-white' : 'bg-purple-200 text-purple-900'
                }`}
              >
                {toFarsiDigits(counts.duplicate)}
              </span>
            </button>

            {counts.missingPc > 0 && (
              <button
                onClick={() => setActiveCategoryFilter('missing_pc')}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer border ${
                  activeCategoryFilter === 'missing_pc'
                    ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                    : 'bg-blue-50/60 text-blue-800 hover:bg-blue-100 border-blue-200'
                }`}
              >
                <Info className="w-3.5 h-3.5" />
                <span>فاقد شماره پرونده</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    activeCategoryFilter === 'missing_pc' ? 'bg-white/20 text-white' : 'bg-blue-200 text-blue-900'
                  }`}
                >
                  {toFarsiDigits(counts.missingPc)}
                </span>
              </button>
            )}
          </div>

          {/* Refresh Button on the left */}
          <button
            onClick={fetchRecords}
            disabled={isLoading}
            className="px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer border border-slate-200 shadow-2xs shrink-0 self-start sm:self-auto"
            title="بارگذاری مجدد لیست"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-indigo-600' : ''}`} />
            <span>بروزرسانی لیست</span>
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی نام بیمار، شماره همراه، یا شماره پرونده فیزیکی..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-10 pl-10 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="py-20 text-center text-slate-400 font-bold text-xs flex flex-col items-center justify-center gap-3">
            <RefreshCw className="w-6 h-6 animate-spin text-indigo-600" />
            <span>در حال بارگذاری پرونده‌های دارای خطا...</span>
          </div>
        ) : loadError ? (
          <div className="p-8 text-center bg-rose-50 border border-rose-200 rounded-2xl m-6 text-rose-700 text-xs font-bold flex items-center justify-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            <span>{loadError}</span>
          </div>
        ) : sortedRecords.length === 0 ? (
          <div className="py-16 text-center text-slate-400 font-bold text-xs space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <p className="text-slate-700 text-sm font-black">هیچ پرونده دارای خطایی یافت نشد!</p>
            <p className="text-slate-400 font-medium">تمام پرونده‌های واردشده معتبر هستند یا با موفقیت اصلاح شده‌اند.</p>
          </div>
        ) : (
          <div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 select-none">
                    <th className="py-3.5 px-4 text-center w-14">ردیف</th>

                    {/* PC Column with Sort ASC/DESC */}
                    <th
                      onClick={() => {
                        if (sortField === 'pc') {
                          setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                        } else {
                          setSortField('pc');
                          setSortOrder('asc');
                        }
                      }}
                      className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 transition-colors"
                      title="مرتب‌سازی بر اساس شماره پرونده"
                    >
                      <div className="flex items-center gap-1">
                        <span>شماره پرونده (PC)</span>
                        {sortField === 'pc' ? (
                          sortOrder === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-indigo-600" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-indigo-600" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-50" />
                        )}
                      </div>
                    </th>

                    {/* Name Column */}
                    <th
                      onClick={() => {
                        if (sortField === 'name') {
                          setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                        } else {
                          setSortField('name');
                          setSortOrder('asc');
                        }
                      }}
                      className="py-3.5 px-4 cursor-pointer hover:bg-slate-100 transition-colors"
                      title="مرتب‌سازی بر اساس نام"
                    >
                      <div className="flex items-center gap-1">
                        <span>نام و نام خانوادگی بیمار</span>
                        {sortField === 'name' ? (
                          sortOrder === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-indigo-600" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-indigo-600" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-50" />
                        )}
                      </div>
                    </th>

                    <th className="py-3.5 px-4">شماره همراه</th>
                    <th className="py-3.5 px-4">مطب مربوطه</th>
                    <th className="py-3.5 px-4">دلیل خطا / اشکال پرونده</th>
                    <th className="py-3.5 px-4 text-center">عملیات اصلاح و ثبت</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {paginatedRecords.map((r, index) => {
                    const rowNumber = (currentPage - 1) * pageSize + index + 1;
                    const pc = r.normalizedPc || r.rawPc;
                    const name = r.normalizedName || r.rawName;
                    const phone = r.rawPhone || r.normalizedPhone;

                    return (
                      <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 text-center text-slate-400 font-bold text-[11px]">
                          {toFarsiDigits(rowNumber)}
                        </td>

                        {/* PC */}
                        <td className="py-3.5 px-4">
                          {pc ? (
                            <span className="font-extrabold text-slate-900 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded dir-ltr inline-block">
                              {toFarsiDigits(pc)}
                            </span>
                          ) : (
                            <span className="text-rose-600 font-black italic bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                              فاقد شماره پرونده
                            </span>
                          )}
                        </td>

                        {/* Name */}
                        <td className="py-3.5 px-4">
                          {name ? (
                            <span className="font-extrabold text-slate-900">{name}</span>
                          ) : (
                            <span className="text-amber-700 font-black italic bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                              نام نامشخص
                            </span>
                          )}
                        </td>

                        {/* Phone */}
                        <td className="py-3.5 px-4 dir-ltr text-right">
                          {phone ? (
                            <span
                              className={`font-bold ${
                                r.category === 'invalid_phone'
                                  ? 'text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200'
                                  : 'text-indigo-800'
                              }`}
                            >
                              {toFarsiDigits(phone)}
                            </span>
                          ) : (
                            <span className="text-rose-500 font-bold italic">بدون شماره تماس</span>
                          )}
                        </td>

                        {/* Practice */}
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              r.practice === 'dental'
                                ? 'bg-teal-50 text-teal-800 border-teal-200'
                                : r.practice === 'laser'
                                ? 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200'
                                : 'bg-purple-50 text-purple-800 border-purple-200'
                            }`}
                          >
                            {r.practice === 'dental' ? (
                              <Stethoscope className="w-3 h-3 text-teal-600" />
                            ) : r.practice === 'laser' ? (
                              <Zap className="w-3 h-3 text-fuchsia-600" />
                            ) : (
                              <Sparkles className="w-3 h-3 text-purple-600" />
                            )}
                            <span>
                              {r.practice === 'dental'
                                ? 'دندانپزشکی'
                                : r.practice === 'laser'
                                ? 'لیزر'
                                : 'پوست و زیبایی'}
                            </span>
                          </span>
                        </td>

                        {/* Error Reason / Issues */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1.5 max-w-md">
                            {r.category === 'invalid_phone' && (
                              <span className="px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-300 rounded-md text-[10px] font-black flex items-center gap-1">
                                <PhoneOff className="w-3 h-3 text-rose-600" />
                                <span>شماره همراه نامعتبر</span>
                              </span>
                            )}

                            {r.category === 'missing_name' && (
                              <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-md text-[10px] font-black flex items-center gap-1">
                                <UserX className="w-3 h-3 text-amber-600" />
                                <span>نام ناقص یا نامشخص</span>
                              </span>
                            )}

                            {r.category === 'pc_conflict' && (
                              <span className="px-2 py-0.5 bg-orange-100 text-orange-950 border border-orange-300 rounded-md text-[10px] font-black flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3 text-orange-600" />
                                <span>تعارض شماره پرونده با بیمار دیگر</span>
                              </span>
                            )}

                            {r.category === 'duplicate' && (
                              <span className="px-2 py-0.5 bg-purple-100 text-purple-950 border border-purple-300 rounded-md text-[10px] font-black flex items-center gap-1">
                                <GitMerge className="w-3 h-3 text-purple-600" />
                                <span>مشکوک به پرونده تکراری</span>
                              </span>
                            )}

                            {r.issues &&
                              r.issues.map((iss, i) => (
                                <span
                                  key={i}
                                  className="px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded-md text-[10px] font-bold"
                                >
                                  {iss}
                                </span>
                              ))}
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {r.category === 'duplicate' ? (
                              <button
                                onClick={() => setResolvingRecord(r)}
                                className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-[11px] font-bold shadow-2xs transition-all cursor-pointer flex items-center gap-1"
                              >
                                <GitMerge className="w-3.5 h-3.5" />
                                <span>تعیین تکلیف تکراری</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => handleOpenEdit(r)}
                                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[11px] font-bold shadow-2xs transition-all cursor-pointer flex items-center gap-1"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>اصلاح و ثبت مستقیم</span>
                              </button>
                            )}

                            <button
                              onClick={() => handleDeleteRecord(r.id, name || '')}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer border border-transparent hover:border-rose-200"
                              title="حذف رکورد غیرقابل‌استفاده"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 text-xs">
              <span className="text-slate-500 font-medium">
                نمایش رکوردهای{' '}
                <strong className="text-slate-800">
                  {toFarsiDigits((currentPage - 1) * pageSize + 1)} تا{' '}
                  {toFarsiDigits(Math.min(currentPage * pageSize, sortedRecords.length))}
                </strong>{' '}
                از مجموع <strong className="text-slate-900">{toFarsiDigits(sortedRecords.length)}</strong> رکورد خطادار
              </span>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  صفحه قبلی
                </button>

                <span className="px-2 font-bold text-slate-700">
                  صفحه {toFarsiDigits(currentPage)} از {toFarsiDigits(totalPages)}
                </span>

                <button
                  onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                  disabled={currentPage === totalPages}
                  className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  صفحه بعدی
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MODAL 1: Edit & Direct Commit into Patients Table */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-indigo-600" />
                <span>اصلاح اطلاعات و ثبت مستقیم در پرونده بیماران</span>
              </h4>
              <button onClick={() => setEditingRecord(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <div className="space-y-3.5 text-xs">
              {/* Patient Name */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">نام و نام خانوادگی بیمار:</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="مثال: سارا محمدی"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 font-bold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                />
              </div>

              {/* Mobile Phone */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">شماره همراه (۱۱ رقم با 09):</label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="مثال: 09123456789"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 font-bold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white dir-ltr text-right"
                />
              </div>

              {/* Physical File Number */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">شماره پرونده فیزیکی (PC):</label>
                <input
                  type="text"
                  value={editPc}
                  onChange={(e) => setEditPc(e.target.value)}
                  placeholder="مثال: 105"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 font-bold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                />
              </div>

              {/* Practice Selection */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">مطب مربوطه:</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditPractice('aesthetic')}
                    className={`py-2 px-2.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      editPractice === 'aesthetic'
                        ? 'bg-purple-600 text-white border-purple-700 shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>زیبایی</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditPractice('dental')}
                    className={`py-2 px-2.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      editPractice === 'dental'
                        ? 'bg-teal-600 text-white border-teal-700 shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Stethoscope className="w-3 h-3" />
                    <span>دندانپزشکی</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditPractice('laser')}
                    className={`py-2 px-2.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      editPractice === 'laser'
                        ? 'bg-fuchsia-600 text-white border-fuchsia-700 shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    <span>لیزر</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                انصراف
              </button>

              <button
                type="button"
                onClick={handleSaveAndCommit}
                disabled={isSavingEdit || !editName.trim() || !editPhone.trim()}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer ${
                  isSavingEdit || !editName.trim() || !editPhone.trim()
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                {isSavingEdit ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>در حال ذخیره در پرونده‌ها...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>ذخیره و ثبت مستقیم در پرونده بیماران</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Duplicate Resolution Modal */}
      {resolvingRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 space-y-5 shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-150 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-purple-900 font-extrabold text-sm">
                <GitMerge className="w-5 h-5 text-purple-600" />
                <span>تعیین تکلیف پرونده مشکوک به تکراری</span>
              </div>
              <button onClick={() => setResolvingRecord(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {resolvingRecord.duplicateReason && (
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-2xl text-purple-900 text-xs font-bold flex items-start gap-2">
                <Info className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                <span>علت شک سیستم: {resolvingRecord.duplicateReason}</span>
              </div>
            )}

            {/* Side-by-Side Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Record Data */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                <div className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-2">
                  اطلاعات رکورد ورودی
                </div>

                <div className="flex justify-between items-center text-slate-700">
                  <span>نام و نام خانوادگی:</span>
                  <span className="font-extrabold text-slate-900">
                    {resolvingRecord.normalizedName || resolvingRecord.rawName || '-'}
                  </span>
                </div>

                <div className="flex justify-between items-center text-slate-700">
                  <span>شماره همراه:</span>
                  <span className="font-bold text-indigo-700 dir-ltr">
                    {toFarsiDigits(resolvingRecord.rawPhone || '-')}
                  </span>
                </div>

                <div className="flex justify-between items-center text-slate-700">
                  <span>شماره پرونده (PC):</span>
                  <span className="font-bold text-slate-900 dir-ltr">
                    {toFarsiDigits(resolvingRecord.normalizedPc || '-')}
                  </span>
                </div>

                <div className="flex justify-between items-center text-slate-700 pt-1 border-t border-slate-200/60">
                  <span>مطب:</span>
                  <span className="font-bold text-purple-700">
                    {resolvingRecord.practice === 'dental'
                      ? 'مطب دندانپزشکی'
                      : resolvingRecord.practice === 'laser'
                      ? 'مطب لیزر'
                      : 'مطب پوست و زیبایی'}
                  </span>
                </div>
              </div>

              {/* Matched DB Patient */}
              <div className="p-4 bg-indigo-50/50 border border-indigo-200 rounded-2xl space-y-2.5">
                <div className="text-[10px] font-extrabold text-indigo-500 uppercase tracking-wider mb-2">
                  پرونده منطبق موجود در دیتابیس
                </div>

                {resolvingRecord.matchedPatient ? (
                  <>
                    <div className="flex justify-between items-center text-indigo-950">
                      <span>نام بیمار:</span>
                      <span className="font-extrabold text-indigo-950">{resolvingRecord.matchedPatient.name}</span>
                    </div>

                    <div className="flex justify-between items-center text-indigo-950">
                      <span>شماره همراه:</span>
                      <span className="font-bold text-indigo-800 dir-ltr">
                        {toFarsiDigits(resolvingRecord.matchedPatient.mobile)}
                      </span>
                    </div>

                    <div className="flex justify-between items-start text-indigo-950 pt-1 border-t border-indigo-200/60">
                      <span className="shrink-0 mt-0.5">شماره پرونده در مطب‌ها:</span>
                      <div className="flex flex-col items-end gap-1 font-bold text-indigo-900">
                        {resolvingRecord.matchedPatient.memberships && resolvingRecord.matchedPatient.memberships.length > 0 ? (
                          resolvingRecord.matchedPatient.memberships.map((m: any, idx: number) => {
                            const pName = m.practice === 'dental' ? 'دندانپزشکی' : m.practice === 'laser' ? 'لیزر' : 'زیبایی';
                            return (
                              <span key={idx} className="bg-white/80 px-2 py-0.5 rounded border border-indigo-200 text-xs font-black">
                                مطب {pName}: {m.physicalFileNumber ? `پرونده ${toFarsiDigits(m.physicalFileNumber)}` : 'بدون پرونده فیزیکی'}
                              </span>
                            );
                          })
                        ) : (
                          <span>-</span>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="py-6 text-center text-slate-400 italic">
                    مورد منطبق ردیف دیگری در همین فایل‌ها بوده است.
                  </div>
                )}
              </div>
            </div>

            {/* Decision Buttons */}
            <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-2xl space-y-3">
              <span className="text-xs font-bold text-amber-900 block">
                تأیید منشی جهت ثبت مستقیم در پرونده بیماران:
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleResolveDuplicate('merged_same_person')}
                  disabled={isResolving}
                  className="px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>«این دو نفر یک نفر هستند» (ادغام به ۱ بیمار)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleResolveDuplicate('separate_different_person')}
                  disabled={isResolving}
                  className="px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  <span>«دو فرد متفاوت هستند» (ایجاد ۲ بیمار مستقل)</span>
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setResolvingRecord(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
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
