import React, { useState, useEffect, useMemo } from 'react';
import { useClinic, getPhysicalFileNumber, hasPracticeMembership } from '../../context/ClinicContext';
import { toFarsiDigits, toEnglishDigits, formatCurrency } from '../../utils/persianUtils';
import { normalizePersianChars } from '../../utils/validation';
import { Search, X, Sparkles, Stethoscope, Zap } from 'lucide-react';
import type { Patient } from '../../types';

const MAX_RENDERED_RESULTS = 40;

interface IndexedPatient {
  patient: Patient;
  normName: string;
  mobile: string;
  nationalId: string;
  sysFile: string;
  dentalFile: string;
  aestheticFile: string;
  laserFile: string;
  hasDental: boolean;
  hasAesthetic: boolean;
  hasLaser: boolean;
}

export const GlobalSearchModal: React.FC = () => {
  const { isGlobalSearchOpen, setIsGlobalSearchOpen, patients, setSelectedPatient } = useClinic();
  const [query, setQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');

  useEffect(() => {
    if (isGlobalSearchOpen) {
      setQuery('');
      setDebouncedQuery('');
    }
  }, [isGlobalSearchOpen]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setDebouncedQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 100);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!isGlobalSearchOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsGlobalSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isGlobalSearchOpen, setIsGlobalSearchOpen]);

  // Pre-compute normalized searchable fields once whenever patients list changes
  const indexedPatients = useMemo<IndexedPatient[]>(() => {
    return patients.map(p => ({
      patient: p,
      normName: normalizePersianChars(p.name || '').toLowerCase(),
      mobile: toEnglishDigits(p.mobile || ''),
      nationalId: p.nationalId ? toEnglishDigits(p.nationalId) : '',
      sysFile: p.fileNumber ? toEnglishDigits(p.fileNumber).toLowerCase() : '',
      dentalFile: toEnglishDigits(getPhysicalFileNumber(p, 'dental')).toLowerCase(),
      aestheticFile: toEnglishDigits(getPhysicalFileNumber(p, 'aesthetic')).toLowerCase(),
      laserFile: toEnglishDigits(getPhysicalFileNumber(p, 'laser')).toLowerCase(),
      hasDental: hasPracticeMembership(p, 'dental'),
      hasAesthetic: hasPracticeMembership(p, 'aesthetic'),
      hasLaser: hasPracticeMembership(p, 'laser')
    }));
  }, [patients]);

  const { displayedResults, totalMatchCount } = useMemo(() => {
    if (!isGlobalSearchOpen || !debouncedQuery) {
      return { displayedResults: [] as IndexedPatient[], totalMatchCount: 0 };
    }
    const q = normalizePersianChars(toEnglishDigits(debouncedQuery)).toLowerCase().trim();
    if (!q) {
      return { displayedResults: [] as IndexedPatient[], totalMatchCount: 0 };
    }

    const exactMatches: IndexedPatient[] = [];
    const partialMatches: IndexedPatient[] = [];
    let total = 0;

    for (let i = 0; i < indexedPatients.length; i++) {
      const item = indexedPatients[i];
      const isExactFile =
        item.dentalFile === q ||
        item.aestheticFile === q ||
        item.laserFile === q ||
        item.sysFile === q ||
        item.mobile === q;

      if (isExactFile) {
        total++;
        if (exactMatches.length < MAX_RENDERED_RESULTS) {
          exactMatches.push(item);
        }
        continue;
      }

      const isMatch =
        item.normName.includes(q) ||
        item.mobile.includes(q) ||
        item.dentalFile.includes(q) ||
        item.aestheticFile.includes(q) ||
        item.laserFile.includes(q) ||
        item.sysFile.includes(q) ||
        item.nationalId.includes(q);

      if (isMatch) {
        total++;
        if (partialMatches.length < MAX_RENDERED_RESULTS) {
          partialMatches.push(item);
        }
      }
    }

    const merged = exactMatches.length >= MAX_RENDERED_RESULTS
      ? exactMatches.slice(0, MAX_RENDERED_RESULTS)
      : [...exactMatches, ...partialMatches.slice(0, MAX_RENDERED_RESULTS - exactMatches.length)];

    return { displayedResults: merged, totalMatchCount: total };
  }, [isGlobalSearchOpen, debouncedQuery, indexedPatients]);

  if (!isGlobalSearchOpen) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setIsGlobalSearchOpen(false);
        }
      }}
      className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-start justify-center pt-16 p-4"
    >
      <div className="bg-white rounded-3xl max-w-xl w-full p-4 space-y-3 shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-150">

        {/* Search Bar Input */}
        <div className="flex items-center gap-3 bg-slate-100 px-4 py-3 rounded-2xl border border-slate-200 focus-within:border-indigo-400 focus-within:bg-white transition-colors">
          <Search className="w-5 h-5 text-indigo-600 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی سریع بیمار با نام، شماره پرونده، کد ملی یا شماره موبایل..."
            className="w-full bg-transparent text-xs font-bold text-slate-800 outline-none placeholder:text-slate-400"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setDebouncedQuery('');
              }}
              className="text-slate-400 hover:text-slate-600 cursor-pointer p-0.5 rounded-lg hover:bg-slate-200/70"
              title="پاک کردن جستجو"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsGlobalSearchOpen(false)}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
            title="بستن (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Result Count & Truncation Hint */}
        {debouncedQuery && totalMatchCount > 0 && (
          <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 font-medium">
            <span>
              نتایج یافت‌شده: <strong className="text-slate-800">{toFarsiDigits(totalMatchCount)}</strong> پرونده
            </span>
            {totalMatchCount > MAX_RENDERED_RESULTS && (
              <span className="text-amber-600 font-bold">
                نمایش {toFarsiDigits(MAX_RENDERED_RESULTS)} مورد اول (برای دقت بیشتر تایپ کنید)
              </span>
            )}
          </div>
        )}

        {/* Search Results List */}
        <div className="max-h-80 overflow-y-auto space-y-2">
          {debouncedQuery && displayedResults.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-400 font-medium">
              هیچ بیماری با مشخصات «{debouncedQuery}» پیدا نشد.
            </div>
          )}

          {!query.trim() && (
            <div className="py-6 text-center text-xs text-slate-400 font-medium">
              برای جستجو شروع به تایپ کنید... (مثلاً مریم حسینی، 101 یا 0912...)
            </div>
          )}

          {displayedResults.map(({ patient: pat, dentalFile, aestheticFile, laserFile, hasDental, hasAesthetic, hasLaser }) => (
            <div
              key={pat.id}
              onClick={() => {
                setIsGlobalSearchOpen(false);
                setSelectedPatient(pat);
              }}
              className="p-3 bg-slate-50 hover:bg-indigo-50/50 rounded-2xl border border-slate-200 cursor-pointer transition-all flex items-center justify-between group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-indigo-600 font-bold flex items-center justify-center text-sm shadow-2xs shrink-0">
                  {pat.name.charAt(0)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-xs text-slate-900 group-hover:text-indigo-700">{pat.name}</span>

                    {/* Membership Badges */}
                    {hasDental && (
                      <span className="px-1.5 py-0.5 bg-teal-100 text-teal-900 rounded font-bold text-[10px] flex items-center gap-1">
                        <Stethoscope className="w-3 h-3 text-teal-600" />
                        <span>دندان ({toFarsiDigits(dentalFile || '-')})</span>
                      </span>
                    )}
                    {hasAesthetic && (
                      <span className="px-1.5 py-0.5 bg-purple-100 text-purple-900 rounded font-bold text-[10px] flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-purple-600" />
                        <span>زیبایی ({toFarsiDigits(aestheticFile || '-')})</span>
                      </span>
                    )}
                    {hasLaser && (
                      <span className="px-1.5 py-0.5 bg-fuchsia-100 text-fuchsia-900 rounded font-bold text-[10px] flex items-center gap-1">
                        <Zap className="w-3 h-3 text-fuchsia-600" />
                        <span>لیزر ({toFarsiDigits(laserFile || '-')})</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    موبایل: {toFarsiDigits(pat.mobile)} • کد ملی: {pat.nationalId ? toFarsiDigits(pat.nationalId) : 'ثبت نشده'}
                  </p>
                </div>
              </div>

              <div className="text-left shrink-0 mr-2">
                <span className={`text-[11px] font-bold ${
                  pat.balance < 0 ? 'text-rose-600' : pat.balance > 0 ? 'text-emerald-600' : 'text-slate-500'
                }`}>
                  {pat.balance < 0 && `بدهکار (${formatCurrency(Math.abs(pat.balance))})`}
                  {pat.balance > 0 && `بستانکار (${formatCurrency(pat.balance)})`}
                  {pat.balance === 0 && 'تسویه کامل'}
                </span>
                <p className="text-[10px] text-indigo-600 font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                  نمایش پرونده ←
                </p>
              </div>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
};
