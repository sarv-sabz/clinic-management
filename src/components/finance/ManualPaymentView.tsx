import React, { useState, useMemo, useEffect } from 'react';
import { useClinic, hasPracticeMembership, getPatientFileNumberDisplay, getPhysicalFileNumber } from '../../context/ClinicContext';
import { formatCurrency, toFarsiDigits } from '../../utils/persianUtils';
import { 
 Search, 
 CreditCard, 
 Eye, 
 X, 
 Users, 
 CheckCircle2, 
 Filter,
 Sparkles,
 Stethoscope
} from 'lucide-react';
import type { Patient } from '../../types';

export const ManualPaymentView: React.FC = () => {
 const { 
 scope, 
 patients, 
 openPaymentCollection, 
 openPatientProfile 
 } = useClinic();

 const [rawSearchQuery, setRawSearchQuery] = useState<string>('');
 const [debouncedQuery, setDebouncedQuery] = useState<string>('');
 const [debtorsOnly, setDebtorsOnly] = useState<boolean>(false);

 // Debounce search query to keep typing buttery smooth with 3,600+ patients
 useEffect(() => {
 const timer = setTimeout(() => {
 setDebouncedQuery(rawSearchQuery.trim().toLowerCase());
 }, 200);
 return () => clearTimeout(timer);
 }, [rawSearchQuery]);

 // Scope-filtered patients
 const scopePatients = useMemo(() => {
 return patients.filter(p => {
 if (scope === 'unified') return true;
 return hasPracticeMembership(p, scope);
 });
 }, [patients, scope]);

 // Total debtors count in active scope
 const totalDebtorsCount = useMemo(() => {
 return scopePatients.filter(p => p.balance < 0).length;
 }, [scopePatients]);

 // Fast filtered patients list
 const filteredPatients = useMemo(() => {
 let list = scopePatients;

 if (debtorsOnly) {
 list = list.filter(p => p.balance < 0);
 }

 if (!debouncedQuery) {
 // When no query is entered, show debtor patients first, capped at 30
 return list.filter(p => p.balance < 0).slice(0, 30);
 }

 const q = debouncedQuery;
 const matches: Patient[] = [];

 for (let i = 0; i < list.length; i++) {
 const p = list[i];
 const dentalFile = getPhysicalFileNumber(p, 'dental');
 const aestheticFile = getPhysicalFileNumber(p, 'aesthetic');
 const sysFile = p.fileNumber || '';
 const natId = p.nationalId || '';

 const isMatch =
 p.name.toLowerCase().includes(q) ||
 p.mobile.includes(q) ||
 sysFile.toLowerCase().includes(q) ||
 natId.includes(q) ||
 dentalFile.includes(q) ||
 aestheticFile.includes(q);

 if (isMatch) {
 matches.push(p);
 if (matches.length >= 50) break; // Hard cap for instant rendering performance
 }
 }

 return matches;
 }, [scopePatients, debouncedQuery, debtorsOnly]);

 return (
 <div className="space-y-6 pb-12 animate-in fade-in duration-150">

 {/* Search & Quick Filter Controls */}
 <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
 
 {/* Fast Search Input */}
 <div className="relative flex-1">
 <input
 type="text"
 autoFocus
 value={rawSearchQuery}
 onChange={(e) => setRawSearchQuery(e.target.value)}
 placeholder="جستجوی سریع بیمار (نام، موبایل، کد ملی، شماره پرونده دندانپزشکی یا زیبایی)..."
 className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 pr-10 pl-10 text-xs font-bold text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
 />
 <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
 {rawSearchQuery && (
 <button
 onClick={() => setRawSearchQuery('')}
 className="absolute left-3 top-2.5 p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
 >
 <X className="w-3.5 h-3.5" />
 </button>
 )}
 </div>

 {/* Toggle: Debtors Only */}
 <button
 onClick={() => setDebtorsOnly(!debtorsOnly)}
 className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer border shrink-0 ${
 debtorsOnly
 ? 'bg-rose-50 text-rose-800 border-rose-200 shadow-2xs'
 : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
 }`}
 >
 <Filter className={`w-3.5 h-3.5 ${debtorsOnly ? 'text-rose-600' : 'text-slate-400'}`} />
 <span>فقط بیماران دارای بدهی ({toFarsiDigits(totalDebtorsCount)})</span>
 </button>
 </div>

 {/* Search indicator */}
 <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium px-1">
 <div>
 {!debouncedQuery ? (
 <span>نمایش بیماران دارای بدهی معوقه (برای ثبت گذشته سایر افراد، نام یا شماره آن‌ها را تایپ کنید)</span>
 ) : (
 <span>
 یافت شد: <strong className="text-slate-800">{toFarsiDigits(filteredPatients.length)}</strong> مورد
 </span>
 )}
 </div>
 {filteredPatients.length >= 50 && (
 <span className="text-amber-600 font-bold">نمایش به ۵۰ مورد اول محدود شده است. برای دقت بیشتر جستجو را دقیق‌تر کنید.</span>
 )}
 </div>
 </div>

 {/* Results List */}
 <div className="space-y-2.5">
 {filteredPatients.length === 0 ? (
 <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
 <Users className="w-10 h-10 text-slate-300 mx-auto" />
 <h3 className="text-sm font-bold text-slate-700">هیچ بیماری با این مشخصات یافت نشد</h3>
 <p className="text-xs text-slate-400 max-w-sm mx-auto">
 نام بیمار، شماره موبایل، کد ملی یا شماره پرونده را بررسی کنید.
 </p>
 {rawSearchQuery && (
 <button
 onClick={() => setRawSearchQuery('')}
 className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
 >
 پاک کردن جستجو
 </button>
 )}
 </div>
 ) : (
 filteredPatients.map((patient) => {
 const hasDental = hasPracticeMembership(patient, 'dental');
 const hasAesthetic = hasPracticeMembership(patient, 'aesthetic');
 const dentalFile = getPhysicalFileNumber(patient, 'dental');
 const aestheticFile = getPhysicalFileNumber(patient, 'aesthetic');
 const targetPractice = scope === 'unified' ? (patient.primaryPractice || 'aesthetic') : scope;

 return (
 <div
 key={patient.id}
 className="bg-white p-4 rounded-2xl border border-slate-200 hover:border-indigo-300 shadow-2xs hover:shadow-xs transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 group"
 >
 {/* Left: Patient Info */}
 <div className="flex items-center gap-3.5">
 <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-700 font-black flex items-center justify-center text-sm shadow-2xs shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
 {patient.name.charAt(0)}
 </div>
 <div>
 <div className="flex items-center gap-2 flex-wrap">
 <span className="font-extrabold text-xs text-slate-900 group-hover:text-indigo-700 transition-colors">
 {patient.name}
 </span>

 {/* Practice Badges */}
 {hasDental && (
 <span className="px-2 py-0.5 bg-teal-50 text-teal-800 border border-teal-200 rounded text-[10px] font-bold flex items-center gap-1">
 <Stethoscope className="w-3 h-3 text-teal-600" />
 <span>دندانپزشکی ({toFarsiDigits(dentalFile || '-')})</span>
 </span>
 )}
 {hasAesthetic && (
 <span className="px-2 py-0.5 bg-purple-50 text-purple-800 border border-purple-200 rounded text-[10px] font-bold flex items-center gap-1">
 <Sparkles className="w-3 h-3 text-purple-600" />
 <span>زیبایی ({toFarsiDigits(aestheticFile || '-')})</span>
 </span>
 )}
 </div>

 <div className="flex items-center gap-3 text-[11px] text-slate-500 font-medium mt-1">
 <span>موبایل: {toFarsiDigits(patient.mobile)}</span>
 {patient.nationalId && (
 <>
 <span>•</span>
 <span>کد ملی: {toFarsiDigits(patient.nationalId)}</span>
 </>
 )}
 <span>•</span>
 <span className="dir-ltr text-slate-400 ">
 پرونده: {toFarsiDigits(getPatientFileNumberDisplay(patient, targetPractice))}
 </span>
 </div>
 </div>
 </div>

 {/* Right: Balance & Action Buttons */}
 <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
 {/* Balance */}
 <div className="text-left">
 {patient.balance < 0 ? (
 <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-black bg-rose-50 text-rose-700 border border-rose-200">
 <span>بدهکار:</span>
 <span>{formatCurrency(Math.abs(patient.balance))}</span>
 </span>
 ) : patient.balance > 0 ? (
 <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
 <span>بستانکار:</span>
 <span>{formatCurrency(patient.balance)}</span>
 </span>
 ) : (
 <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
 <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
 <span>تسویه کامل</span>
 </span>
 )}
 </div>

 {/* Actions */}
 <div className="flex items-center gap-2">
 <button
 onClick={() => openPatientProfile(patient)}
 className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors cursor-pointer"
 title="مشاهده پرونده کامل"
 >
 <Eye className="w-4 h-4" />
 </button>

 <button
 onClick={() => openPaymentCollection(patient, null, targetPractice)}
 className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer"
 >
 <CreditCard className="w-4 h-4" />
 <span>ثبت دریافت وجه</span>
 </button>
 </div>
 </div>
 </div>
 );
 })
 )}
 </div>

 </div>
 );
};
