import React, { useState, useEffect, useMemo } from 'react';
import { useClinic, getSuggestedNextFileNumber } from '../../context/ClinicContext';
import {
 X,
 UserCheck,
 AlertCircle,
 CheckCircle2,
 DollarSign,
 Stethoscope,
 Sparkles,
 CalendarPlus,
 UserPlus,
 RotateCcw,
 Check
} from 'lucide-react';
import { formatCurrency, toFarsiDigits } from '../../utils/persianUtils';
import { validatePersianName, validateIranianMobile, normalizeDigits } from '../../utils/validation';
import { MoneyInput } from '../common/MoneyInput';
import { SubmitButton } from '../common/SubmitButton';
import type { WalkInVisit } from '../../types';

export const NewWalkInModal: React.FC = () => {
 const {
 isNewWalkInOpen,
 setIsNewWalkInOpen,
 scope,
 services,
 paymentAccounts,
 patients,
 addWalkInVisit,
 addPatient,
 convertWalkInVisit,
 openNewAppointment
 } = useClinic();

 const [currentStep, setCurrentStep] = useState<'form' | 'post_settlement'>('form');
 const [createdVisit, setCreatedVisit] = useState<WalkInVisit | null>(null);

 // Form Step States
 const [practice, setPractice] = useState<'aesthetic' | 'dental'>('aesthetic');
 const [patientName, setPatientName] = useState<string>('');
 const [patientMobile, setPatientMobile] = useState<string>('');
 const [selectedServiceId, setSelectedServiceId] = useState<string>('');
 const [amount, setAmount] = useState<number>(0);
 const [paymentAccountId, setPaymentAccountId] = useState<string>('');
 const [notes, setNotes] = useState<string>('');
 const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
 const [error, setError] = useState<string>('');

 // Post-Settlement Decision States
 const [needsNextAppt, setNeedsNextAppt] = useState<boolean | null>(null);
 const [serviceTypeChoice, setServiceTypeChoice] = useState<'visit_only' | 'specialized_service' | null>(null);
 const [customFileNumber, setCustomFileNumber] = useState<string>('');
 const [suggestedFileNumber, setSuggestedFileNumber] = useState<string>('');
 const [isConverting, setIsConverting] = useState<boolean>(false);

 // Filter services for first-time visitors by practice
 const firstTimeServices = useMemo(() => {
 const marked = services.filter(s => s.practice === practice && s.isFirstTime && s.active !== false);
 if (marked.length > 0) return marked;
 return services.filter(s => s.practice === practice && s.active !== false);
 }, [services, practice]);

 // Default practice, services and payment account when opening
 useEffect(() => {
 if (isNewWalkInOpen) {
 const initialPractice = scope === 'dental' ? 'dental' : 'aesthetic';
 setPractice(initialPractice);
 setPatientName('');
 setPatientMobile('');
 setAmount(0);
 setNotes('');
 setError('');
 setCurrentStep('form');
 setCreatedVisit(null);
 setNeedsNextAppt(null);
 setServiceTypeChoice(null);
 setCustomFileNumber('');
 setSuggestedFileNumber('');
 }
 }, [isNewWalkInOpen, scope]);

 // Set default selected service when practice or service list changes
 useEffect(() => {
 if (firstTimeServices.length > 0) {
 setSelectedServiceId(prev => {
 const found = firstTimeServices.some(s => s.id === prev);
 return found ? prev : firstTimeServices[0].id;
 });
 } else {
 setSelectedServiceId('');
 }
 }, [practice, firstTimeServices]);

 // Filter payment accounts by practice
 const practiceAccounts = useMemo(() => {
 return paymentAccounts.filter(acc => acc.practice === practice);
 }, [paymentAccounts, practice]);

 // Set default payment account when practice or accounts change
 useEffect(() => {
 if (practiceAccounts.length > 0) {
 setPaymentAccountId(practiceAccounts[0].id);
 } else {
 setPaymentAccountId('');
 }
 }, [practice, practiceAccounts]);

 const handlePracticeChange = (p: 'aesthetic' | 'dental') => {
 setPractice(p);
 };

 const handleClose = () => {
 if (isSubmitting || isConverting) return;
 setIsNewWalkInOpen(false);
 };

 // Step 1: Submit and Settle WalkIn
 const handleSubmit = async (e: React.FormEvent) => {
 e.preventDefault();
 setError('');

 // Validation
 const nameVal = validatePersianName(patientName);
 if (!nameVal.isValid) {
 setError(`نام بیمار نامعتبر است: ${nameVal.error}`);
 return;
 }

 const mobileVal = validateIranianMobile(patientMobile);
 if (!mobileVal.isValid) {
 setError(`شماره تماس نامعتبر است: ${mobileVal.error}`);
 return;
 }

 if (amount <= 0) {
 setError('مبلغ مراجعه الزامی است و باید بزرگتر از صفر باشد.');
 return;
 }

 if (!paymentAccountId) {
 setError('انتخاب روش پرداخت / حساب دریافت وجه الزامی است.');
 return;
 }

 const selectedAcc = paymentAccounts.find(a => a.id === paymentAccountId);
 const posAccountName = selectedAcc ? selectedAcc.name : 'حساب کلینیک';
 const isCash = selectedAcc?.name?.includes('نقد');
 const isCardTransfer = selectedAcc?.name?.includes('کارت به کارت');
 const derivedPaymentMethod = isCash
 ? 'cash'
 : isCardTransfer
 ? 'card_transfer'
 : (practice === 'aesthetic' ? 'pos_aesthetic' : 'pos_dental');

 const chosenService = firstTimeServices.find(s => s.id === selectedServiceId);
 const serviceName = chosenService ? chosenService.name : 'ویزیت مراجع بار اول';
 const serviceId = chosenService?.id;

 setIsSubmitting(true);
 try {
 const newRec = await addWalkInVisit({
 patientName: nameVal.normalized,
 mobile: mobileVal.normalized,
 practice,
 serviceId,
 serviceName,
 amount,
 paymentMethod: derivedPaymentMethod,
 posAccount: posAccountName,
 paymentAccountId: paymentAccountId || undefined,
 notes: notes.trim() || undefined
 });

 // Prepare suggested file number for post-settlement decision (leave input empty so file number is optional)
 const suggested = getSuggestedNextFileNumber(patients, practice);
 setSuggestedFileNumber(suggested);
 setCustomFileNumber('');

 setCreatedVisit(newRec);
 setCurrentStep('post_settlement');
 } catch (err: any) {
 console.error(err);
 setError(err.message || 'خطا در ثبت مراجع بار اول');
 } finally {
 setIsSubmitting(false);
 }
 };

 // Step 2 Decision: Finish without next appointment
 const handleFinishWithoutAppointment = () => {
 alert(`اطلاعات مراجع بار اول «${createdVisit?.patientName}» با موفقیت در سیستم ثبت گردید.`);
 setIsNewWalkInOpen(false);
 };

 // Step 2 Decision: Book consultation/follow-up appointment WITHOUT creating an official patient profile
 const handleFinishVisitOnly = () => {
 if (!createdVisit) return;
 setIsNewWalkInOpen(false);
 openNewAppointment({
 newPatientName: createdVisit.patientName,
 newPatientMobile: createdVisit.mobile,
 doctorId: createdVisit.doctorId || (createdVisit.practice === 'dental' ? 'doc-2' : 'doc-1'),
 serviceId: createdVisit.serviceId || undefined,
 notes: 'نوبت مشاوره / ویزیت مجدد (مراجع بار اول)'
 });
 };

 // Step 2 Decision: Convert to official patient (file number optional) and open appointment modal for specialized service
 const handleConvertToPatientAndBookService = async () => {
 if (!createdVisit) return;
 setError('');

 const cleanFileNum = normalizeDigits(customFileNumber).trim();

 // Check duplicate file number ONLY if the secretary entered one
 if (cleanFileNum) {
 const dup = patients.find(p => {
 if (p.isDeleted) return false;
 const mem = p.memberships?.find(m => m.practice === createdVisit.practice);
 const num = mem?.physicalFileNumber || (p.primaryPractice === createdVisit.practice ? p.fileNumber?.replace(/^CL-/, '') : null);
 return num && normalizeDigits(num).trim() === cleanFileNum;
 });

 if (dup) {
 setError(`شماره پرونده «${toFarsiDigits(cleanFileNum)}» در این مطب متعلق به بیمار «${dup.name}» می‌باشد.`);
 return;
 }
 }

 setIsConverting(true);
 try {
 // 1. Create official patient profile (physical file number is optional)
 const newPatient = await addPatient({
 name: createdVisit.patientName,
 mobile: createdVisit.mobile,
 primaryPractice: createdVisit.practice,
 customFileNumber: cleanFileNum || undefined,
 memberships: [],
 allergies: []
 });

 // 2. Connect walk-in visit to newly created patient
 await convertWalkInVisit(createdVisit.id, newPatient.id);

 // 3. Close this modal and immediately launch New Appointment Modal
 setIsNewWalkInOpen(false);
 openNewAppointment({
 patient: newPatient,
 doctorId: createdVisit.doctorId || (createdVisit.practice === 'dental' ? 'doc-2' : 'doc-1')
 });
 } catch (err: any) {
 console.error(err);
 setError(err.message || 'خطا در تشکیل پرونده رسمی');
 } finally {
 setIsConverting(false);
 }
 };

 if (!isNewWalkInOpen) return null;

 return (
 <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
 <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-100 flex flex-col max-h-[90vh]">

 {/* Modal Header */}
 <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
 <div className="flex items-center gap-2.5">
 <div
 style={{
 background: 'linear-gradient(90deg, #d97706, #b45309)',
 boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)'
 }}
 className="w-9 h-9 rounded-xl text-white flex items-center justify-center font-bold text-xs shadow-xs"
 >
 <UserCheck className="w-5 h-5" />
 </div>
 <div>
 <h3 className="text-sm font-bold text-slate-800">
 {currentStep === 'form' ? 'ثبت و تسویه مراجع بار اول' : 'تعیین وضعیت نوبت بعدی مراجع'}
 </h3>
 <p className="text-[11px] text-slate-500 font-medium">
 {currentStep === 'form'
 ? 'پذیرش سریع مراجع جدید بدون پرونده قبلی همراه با تسویه آنی'
 : 'بررسی نیاز به رزرو نوبت و تشکیل پرونده درمانی'}
 </p>
 </div>
 </div>
 <button
 type="button"
 onClick={handleClose}
 disabled={isSubmitting || isConverting}
 className="w-8 h-8 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
 >
 <X className="w-4 h-4" />
 </button>
 </div>

 {/* STEP 1: Form & Payment */}
 {currentStep === 'form' && (
 <form onSubmit={handleSubmit} className="p-4 space-y-3.5 overflow-y-auto flex-1 text-xs">

 {error && (
 <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold flex items-center gap-2">
 <AlertCircle className="w-4 h-4 shrink-0" />
 <span>{error}</span>
 </div>
 )}

 {/* Practice Selector */}
 <div>
 <label className="block text-slate-700 font-bold mb-1.5">انتخاب مطب تخصصی: *</label>
 <div className="grid grid-cols-2 gap-2">
 <button
 type="button"
 onClick={() => handlePracticeChange('aesthetic')}
 className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
 practice === 'aesthetic'
 ? 'bg-purple-50 border-purple-400 text-purple-800 shadow-xs'
 : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
 }`}
 >
 <Sparkles className="w-3.5 h-3.5 text-purple-600" />
 <span>مطب زیبایی</span>
 </button>

 <button
 type="button"
 onClick={() => handlePracticeChange('dental')}
 className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
 practice === 'dental'
 ? 'bg-teal-50 border-teal-400 text-teal-800 shadow-xs'
 : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
 }`}
 >
 <Stethoscope className="w-3.5 h-3.5 text-teal-600" />
 <span>مطب دندانپزشکی</span>
 </button>
 </div>
 </div>

 {/* Patient Name & Mobile */}
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div>
 <label className="block text-slate-700 font-bold mb-1">نام و نام خانوادگی مراجع: *</label>
 <input
 type="text"
 value={patientName}
 onChange={(e) => setPatientName(e.target.value)}
 placeholder="مثال: مریم محمدی"
 className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-medium outline-none focus:border-amber-500 focus:bg-white transition-colors"
 required
 />
 </div>

 <div>
 <label className="block text-slate-700 font-bold mb-1">شماره تماس (موبایل): *</label>
 <input
 type="text"
 value={patientMobile}
 onChange={(e) => setPatientMobile(normalizeDigits(e.target.value))}
 placeholder="۰۹۱۲۳۴۵۶۷۸۹"
 className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-bold dir-ltr outline-none focus:border-amber-500 focus:bg-white transition-colors"
 required
 />
 </div>
 </div>

 {/* First-Time Eligible Service Selection Dropdown */}
 <div>
 <label className="block text-slate-700 font-bold mb-1">خدمت مراجع بار اول: *</label>
 {firstTimeServices.length > 0 ? (
 <select
 value={selectedServiceId}
 onChange={(e) => {
 const sId = e.target.value;
 setSelectedServiceId(sId);
 const s = firstTimeServices.find(item => item.id === sId);
 if (s && s.price && s.price > 0) {
 setAmount(s.price);
 }
 }}
 className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-bold outline-none focus:border-amber-500 focus:bg-white transition-colors text-xs cursor-pointer"
 required
 >
 {firstTimeServices.map(srv => (
 <option key={srv.id} value={srv.id}>
 {srv.name} ({toFarsiDigits(srv.duration)} دقیقه)
 </option>
 ))}
 </select>
 ) : (
 <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800 font-medium">
 خدمتی برای این مطب یافت نشد. لطفاً از منوی مدیریت خدمات گزینه «مراجع بار اول» را فعال نمایید.
 </div>
 )}
 </div>

 {/* Payment Section (Side by side: Amount & Payment Account labeled "روش پرداخت") */}
 <div className="p-3 bg-amber-50/50 rounded-2xl border border-amber-200/80 space-y-3">
 <div className="flex items-center justify-between border-b border-amber-200/50 pb-2">
 <span className="font-bold text-amber-900 flex items-center gap-1.5">
 <DollarSign className="w-4 h-4 text-amber-600" />
 <span>دریافت و تسویه کامل وجه (الزامی)</span>
 </span>
 <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
 ۱۰۰٪ نقدی / آنی
 </span>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 {/* Col 1: Amount */}
 <div>
 <label className="block text-slate-700 font-bold mb-1">مبلغ دریافتی (تومان): *</label>
 <MoneyInput
 value={amount}
 onChange={setAmount}
 placeholder="مبلغ پرداختی را وارد کنید"
 className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-black text-sm outline-none focus:border-amber-500 transition-colors"
 />
 </div>

 {/* Col 2: Payment Account labeled "روش پرداخت" */}
 <div>
 <label className="block text-slate-700 font-bold mb-1">روش پرداخت: *</label>
 <select
 value={paymentAccountId}
 onChange={(e) => setPaymentAccountId(e.target.value)}
 className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-slate-800 font-bold outline-none focus:border-amber-500 transition-colors cursor-pointer text-xs"
 required
 >
 {practiceAccounts.map(acc => (
 <option key={acc.id} value={acc.id}>
 {acc.name}
 </option>
 ))}
 </select>
 </div>
 </div>
 </div>

 {/* Notes */}
 <div>
 <label className="block text-slate-700 font-bold mb-1">یادداشت منشی (اختیاری):</label>
 <input
 type="text"
 value={notes}
 onChange={(e) => setNotes(e.target.value)}
 placeholder="توضیحات تکمیلی..."
 className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-800 font-medium outline-none focus:border-amber-500 focus:bg-white transition-colors"
 />
 </div>

 {/* Actions */}
 <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
 <button
 type="button"
 onClick={handleClose}
 disabled={isSubmitting}
 className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold cursor-pointer transition-colors"
 >
 انصراف
 </button>
 <SubmitButton
 type="submit"
 variant="amber"
 isSubmitting={isSubmitting}
 submittingText="در حال ثبت و تسویه..."
 disabled={amount <= 0}
 className="px-5 py-2"
 >
 <CheckCircle2 className="w-4 h-4" />
 <span>ثبت نهایی و تسویه مراجع</span>
 </SubmitButton>
 </div>
 </form>
 )}

 {/* STEP 2: Post-Settlement Decision Flow */}
 {currentStep === 'post_settlement' && createdVisit && (
 <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">

 {error && (
 <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold flex items-center gap-2">
 <AlertCircle className="w-4 h-4 shrink-0" />
 <span>{error}</span>
 </div>
 )}

 {/* Settlement Success Card */}
 <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between">
 <div className="flex items-center gap-2.5">
 <div className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold">
 <Check className="w-4 h-4" />
 </div>
 <div>
 <div className="font-black text-slate-900 text-xs">
 تسویه مبلغ {formatCurrency(createdVisit.amount)} برای «{createdVisit.patientName}» انجام شد
 </div>
 <div className="text-[10px] text-emerald-800 font-medium mt-0.5">
 ساعت ثبت: {toFarsiDigits(createdVisit.visitTime)} | روش: {createdVisit.posAccount || 'کارتخوان'}
 </div>
 </div>
 </div>
 <span className="px-2 py-0.5 bg-emerald-200/80 text-emerald-900 font-extrabold rounded-md text-[10px]">
 تسویه ۱۰۰٪
 </span>
 </div>

 {/* Question 1: Needs next appointment? */}
 {needsNextAppt === null && (
 <div className="space-y-3 pt-2">
 <div className="text-center space-y-1">
 <h4 className="text-sm font-black text-slate-800">
 آیا برای «{createdVisit.patientName}» نوبت بعدی رزرو می‌شود؟
 </h4>
 <p className="text-slate-500 text-[11px]">
 مشخص کنید آیا نیاز است نوبت جدیدی در سیستم برای این فرد ثبت گردد یا خیر.
 </p>
 </div>

 <div className="grid grid-cols-2 gap-3 pt-2">
 <button
 type="button"
 onClick={handleFinishWithoutAppointment}
 className="p-3 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 text-center"
 >
 <X className="w-5 h-5 text-slate-400" />
 <span className="text-xs font-extrabold">خیر (پایان مراجعه)</span>
 <span className="text-[10px] text-slate-400 font-normal">مراجع در کارتابل بار اول باقی می‌ماند</span>
 </button>

 <button
 type="button"
 onClick={() => setNeedsNextAppt(true)}
 className="p-3 rounded-2xl border-2 border-amber-500 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 text-center shadow-xs"
 >
 <CalendarPlus className="w-5 h-5 text-amber-600" />
 <span className="text-xs font-extrabold">بله، نیاز به نوبت دارد</span>
 <span className="text-[10px] text-amber-700 font-normal">تعیین نوع نوبت و تشکیل پرونده</span>
 </button>
 </div>
 </div>
 )}

 {/* Question 2: Service Type Choice */}
 {needsNextAppt === true && serviceTypeChoice === null && (
 <div className="space-y-3 pt-2">
 <div className="text-center space-y-1">
 <h4 className="text-sm font-black text-slate-800">
 نوع نوبت درخواستی برای مراجعه بعدی چیست؟
 </h4>
 <p className="text-slate-500 text-[11px]">
 آیا صرفاً مشاوره/ویزیت است یا قرار است خدمت تخصصی درمانی انجام شود؟
 </p>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
 {/* Choice A: Visit Only */}
 <div
 onClick={handleFinishVisitOnly}
 className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50/50 hover:bg-amber-100/70 transition-all cursor-pointer flex flex-col justify-between space-y-2 group"
 >
 <div className="flex items-center gap-2">
 <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
 ۱
 </div>
 <span className="font-black text-slate-800 text-xs">
 مشاوره / ویزیت مجدد
 </span>
 </div>
 <p className="text-[10px] text-slate-600 leading-relaxed">
 بدون تشکیل پرونده رسمی، فرم انتخاب تاریخ و ساعت نوبت بعدی (مشاوره / ویزیت مجدد) بلافاصله باز می‌شود.
 </p>
 <button
 type="button"
 className="w-full py-1.5 bg-white border border-amber-300 rounded-xl text-amber-800 font-bold text-[11px] group-hover:bg-amber-600 group-hover:text-white transition-colors"
 >
 رزرو نوبت مشاوره (بدون تشکیل پرونده)
 </button>
 </div>

 {/* Choice B: Specialized Service -> Requires Patient Profile */}
 <div
 onClick={() => setServiceTypeChoice('specialized_service')}
 className="p-3.5 rounded-2xl border-2 border-indigo-500 bg-indigo-50/60 hover:bg-indigo-100/70 transition-all cursor-pointer flex flex-col justify-between space-y-2 group shadow-xs"
 >
 <div className="flex items-center gap-2">
 <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold">
 ۲
 </div>
 <span className="font-black text-indigo-950 text-xs">
 انجام خدمت تخصصی
 </span>
 </div>
 <p className="text-[10px] text-slate-600 leading-relaxed">
 چون قرار است خدمت تخصصی (بوتاکس، فیلر، عصب‌کشی، کامپوزیت...) دریافت کند، به بیمار رسمی تبدیل شده و پرونده تشکیل می‌گردد.
 </p>
 <button
 type="button"
 className="w-full py-1.5 bg-indigo-600 text-white rounded-xl font-bold text-[11px] group-hover:bg-indigo-700 transition-colors"
 >
 تشکیل پرونده و رزرو خدمت
 </button>
 </div>
 </div>

 <div className="pt-2 text-center">
 <button
 type="button"
 onClick={() => setNeedsNextAppt(null)}
 className="text-slate-400 hover:text-slate-600 text-[11px] font-bold"
 >
 ← بازگشت به مرحله قبل
 </button>
 </div>
 </div>
 )}

 {/* Sub-Step: Specialized Service -> Assign File Number and Launch New Appointment Modal */}
 {needsNextAppt === true && serviceTypeChoice === 'specialized_service' && (
 <div className="space-y-3.5 pt-1">
 <div className="p-3 bg-indigo-50/80 rounded-2xl border border-indigo-200">
 <div className="flex items-center gap-2 text-indigo-900 font-black text-xs mb-1">
 <UserPlus className="w-4 h-4 text-indigo-600" />
 <span>تشکیل پرونده رسمی برای «{createdVisit.patientName}»</span>
 </div>
 <p className="text-[10px] text-indigo-800">
 می‌توانید شماره پرونده فیزیکی را الان وارد کنید یا خالی بگذارید (تا در پایان شیفت/هفته تکمیل شود)؛ سپس فرم رزرو نوبت با انتخاب خدمت، تاریخ و ساعت باز می‌شود.
 </p>
 </div>

 <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
 <div className="flex items-center justify-between">
 <label className="block text-slate-800 font-black text-xs">
 شماره پرونده فیزیکی (اختیاری):
 </label>
 <div className="flex items-center gap-1.5">
 <span className="text-[10px] text-slate-500 font-bold">
 پیشنهاد سیستم: <span className=" text-indigo-700 font-black">{toFarsiDigits(suggestedFileNumber)}</span>
 </span>
 {normalizeDigits(customFileNumber).trim() !== suggestedFileNumber && (
 <button
 type="button"
 onClick={() => setCustomFileNumber(suggestedFileNumber)}
 className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-0.5 cursor-pointer underline"
 >
 <RotateCcw className="w-2.5 h-2.5" />
 <span>قرار دادن پیشنهاد</span>
 </button>
 )}
 </div>
 </div>

 <input
 type="text"
 value={customFileNumber}
 onChange={(e) => setCustomFileNumber(normalizeDigits(e.target.value))}
 placeholder={`اختیاری — در صورت تمایل وارد کنید (پیشنهادی: ${toFarsiDigits(suggestedFileNumber)})`}
 className="w-full bg-white border border-slate-300 focus:border-indigo-600 rounded-xl px-3 py-2 text-slate-900 font-black text-sm outline-none transition-colors"
 />
 <p className="text-[10px] text-slate-500">
 پر کردن شماره پرونده اجباری نیست؛ می‌توانید خالی بگذارید و بعداً از پروفایل بیمار ثبت کنید.
 </p>
 </div>

 <div className="pt-2 flex items-center justify-between border-t border-slate-100">
 <button
 type="button"
 onClick={() => setServiceTypeChoice(null)}
 disabled={isConverting}
 className="px-3.5 py-2 text-slate-500 hover:text-slate-700 font-bold text-xs"
 >
 ← بازگشت
 </button>

 <SubmitButton
 type="button"
 variant="primary"
 onClick={handleConvertToPatientAndBookService}
 isSubmitting={isConverting}
 submittingText="در حال تشکیل پرونده و باز کردن نوبت‌دهی..."
 className="px-5 py-2"
 >
 <CalendarPlus className="w-4 h-4" />
 <span>ادامه و رزرو نوبت خدمت</span>
 </SubmitButton>
 </div>
 </div>
 )}

 </div>
 )}

 </div>
 </div>
 );
};
