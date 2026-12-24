import React, { useState, useEffect } from 'react';
import { useClinic } from '../../context/ClinicContext';
import { toFarsiDigits, formatCurrency } from '../../utils/persianUtils';
import { normalizeDigits, validateIranianNationalId } from '../../utils/validation';
import { X, UserPlus, AlertCircle, Sparkles, Stethoscope, CheckCircle2 } from 'lucide-react';
import { SubmitButton } from '../common/SubmitButton';

export const ConvertWalkInModal: React.FC = () => {
 const {
 isConvertWalkInOpen,
 closeConvertWalkIn,
 selectedWalkInForConvert,
 patients,
 addPatient,
 convertWalkInVisit
 } = useClinic();

 const [customFileNumber, setCustomFileNumber] = useState<string>('');
 const [nationalId, setNationalId] = useState<string>('');
 const [gender, setGender] = useState<'female' | 'male'>('female');
 const [medicalNotes, setMedicalNotes] = useState<string>('');
 const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
 const [error, setError] = useState<string>('');

 useEffect(() => {
 if (isConvertWalkInOpen && selectedWalkInForConvert) {
 setCustomFileNumber('');
 setNationalId('');
 setGender('female');
 setMedicalNotes('');
 setError('');
 }
 }, [isConvertWalkInOpen, selectedWalkInForConvert]);

 if (!isConvertWalkInOpen || !selectedWalkInForConvert) return null;

 const isAesthetic = selectedWalkInForConvert.practice === 'aesthetic';

 // Check if file number is already taken in this practice
 const cleanFileNum = normalizeDigits(customFileNumber).trim();
 const duplicatePatient = cleanFileNum ? patients.find(p => {
 if (p.isDeleted) return false;
 const mem = p.memberships?.find(m => m.practice === selectedWalkInForConvert.practice);
 return mem?.physicalFileNumber && normalizeDigits(mem.physicalFileNumber).trim() === cleanFileNum;
 }) : null;

 const handleSubmit = async (e: React.FormEvent) => {
 e.preventDefault();
 setError('');

 if (duplicatePatient) {
 setError(`شماره پرونده «${toFarsiDigits(cleanFileNum)}» در این مطب قبلاً برای بیمار «${duplicatePatient.name}» ثبت شده است.`);
 return;
 }

 if (nationalId.trim()) {
 const nidVal = validateIranianNationalId(nationalId.trim(), true);
 if (!nidVal.isValid) {
 setError(nidVal.error || 'کد ملی نامعتبر است.');
 return;
 }
 }

 setIsSubmitting(true);
 try {
 const newPat = await addPatient({
 name: selectedWalkInForConvert.patientName,
 mobile: selectedWalkInForConvert.mobile,
 nationalId: nationalId.trim() || undefined,
 gender,
 primaryPractice: selectedWalkInForConvert.practice,
 customFileNumber: cleanFileNum || undefined,
 medicalNotes: medicalNotes.trim() || undefined,
 memberships: [],
 allergies: []
 });

 await convertWalkInVisit(selectedWalkInForConvert.id, newPat.id);
 alert(`پرونده رسمی برای «${newPat.name}» ${cleanFileNum ? `با شماره پرونده «${toFarsiDigits(cleanFileNum)}»` : 'بدون شماره پرونده فیزیکی'} تشکیل شد و سوابق مراجعه آزاد به آن متصل گردید.`);
 closeConvertWalkIn();
 } catch (err: any) {
 console.error(err);
 setError(err.message || 'خطا در تشکیل و تبدیل پرونده');
 } finally {
 setIsSubmitting(false);
 }
 };

 return (
 <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
 <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-100 flex flex-col max-h-[90vh]">
 
 {/* Header */}
 <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
 <div className="flex items-center gap-2.5">
 <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
 <UserPlus className="w-5 h-5" />
 </div>
 <div>
 <h3 className="text-sm font-bold text-slate-800">تشکیل پرونده برای مراجع بار اول</h3>
 <p className="text-[11px] text-slate-500 font-medium">
 تبدیل مراجع به پرونده رسمی بیمار با شماره پرونده اختصاصی
 </p>
 </div>
 </div>
 <button
 type="button"
 onClick={closeConvertWalkIn}
 disabled={isSubmitting}
 className="w-8 h-8 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
 >
 <X className="w-4 h-4" />
 </button>
 </div>

 {/* Form Body */}
 <form onSubmit={handleSubmit} className="p-4 space-y-3.5 overflow-y-auto flex-1 text-xs">
 
 {error && (
 <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold flex items-center gap-2">
 <AlertCircle className="w-4 h-4 shrink-0" />
 <span>{error}</span>
 </div>
 )}

 {/* Visitor Summary Box */}
 <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-2">
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-2">
 <span className="font-black text-slate-900 text-sm">
 {selectedWalkInForConvert.patientName}
 </span>
 <span className="px-2 py-0.5 rounded-md bg-amber-600 text-white font-extrabold text-[10px]">
 مراجع بار اول
 </span>
 </div>
 <div className="flex items-center gap-1">
 {isAesthetic ? (
 <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-100 text-purple-800 font-bold text-[10px]">
 <Sparkles className="w-3 h-3 text-purple-600" />
 <span>مطب زیبایی</span>
 </span>
 ) : (
 <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-teal-100 text-teal-800 font-bold text-[10px]">
 <Stethoscope className="w-3 h-3 text-teal-600" />
 <span>مطب دندانپزشکی</span>
 </span>
 )}
 </div>
 </div>

 <div className="grid grid-cols-2 gap-2 text-slate-700 font-medium text-[11px] pt-1 border-t border-amber-200/60">
 <div>
 شماره تماس: <strong className="font-bold dir-ltr inline-block text-slate-900">{toFarsiDigits(selectedWalkInForConvert.mobile)}</strong>
 </div>
 <div>
 مبلغ تسویه‌شده: <strong className="font-black text-emerald-700 dir-ltr inline-block">{formatCurrency(selectedWalkInForConvert.amount)}</strong>
 </div>
 </div>
 </div>

 {/* Physical File Number Assignment */}
 <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
 <label className="block text-slate-800 font-black">
 شماره پرونده فیزیکی (اختیاری - ثبت دستی منشی):
 </label>

 <input
 type="text"
 value={customFileNumber}
 onChange={(e) => setCustomFileNumber(normalizeDigits(e.target.value))}
 placeholder="مثلاً: ۱۲۳ (در صورت خالی بودن، پرونده بدون شماره ثبت می‌شود)"
 className={`w-full bg-white border rounded-xl px-3 py-2 text-slate-900 font-black text-sm outline-none transition-colors ${
 duplicatePatient
 ? 'border-rose-400 focus:border-rose-600 bg-rose-50/30'
 : 'border-slate-300 focus:border-indigo-600'
 }`}
 />

 {duplicatePatient && (
 <div className="text-[11px] font-bold text-rose-600 flex items-center gap-1 mt-1">
 <AlertCircle className="w-3.5 h-3.5 shrink-0" />
 <span>
 این شماره پرونده در حال حاضر متعلق به بیمار «{duplicatePatient.name}» می‌باشد و قابل تخصیص نیست.
 </span>
 </div>
 )}
 <p className="text-[10px] text-slate-500">
 سیستم دیگر شماره‌گذاری خودکار انجام نمی‌دهد. در صورت نیاز شماره را دستی وارد کنید یا آن را برای بعد خالی بگذارید.
 </p>
 </div>

 {/* Optional Additional Info */}
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div>
 <label className="block text-slate-700 font-bold mb-1">کد ملی (اختیاری):</label>
 <input
 type="text"
 value={nationalId}
 onChange={(e) => setNationalId(normalizeDigits(e.target.value))}
 placeholder="۱۰ رقم کد ملی"
 maxLength={10}
 className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-bold dir-ltr outline-none focus:border-indigo-500 focus:bg-white transition-colors"
 />
 </div>

 <div>
 <label className="block text-slate-700 font-bold mb-1">جنسیت:</label>
 <select
 value={gender}
 onChange={(e) => setGender(e.target.value as any)}
 className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-medium outline-none focus:border-indigo-500 focus:bg-white transition-colors cursor-pointer"
 >
 <option value="female">خانم</option>
 <option value="male">آقا</option>
 </select>
 </div>
 </div>

 {/* Medical Notes */}
 <div>
 <label className="block text-slate-700 font-bold mb-1">یادداشت پرونده (اختیاری):</label>
 <input
 type="text"
 value={medicalNotes}
 onChange={(e) => setMedicalNotes(e.target.value)}
 placeholder="سابقه بیماری، حساسیت، توضیحات اولیه..."
 className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-800 font-medium outline-none focus:border-indigo-500 focus:bg-white transition-colors"
 />
 </div>

 {/* Safe Accounting Banner */}
 <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 font-medium flex items-start gap-2">
 <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
 <div>
 با تشکیل پرونده، سوابق ویزیت و مبلغ پرداخت‌شده ({formatCurrency(selectedWalkInForConvert.amount)}) به عنوان یک خدمت تسویه‌شده به حساب پرونده متصل شده و هیچ درآمدی دوبار ثبت نخواهد شد.
 </div>
 </div>

 {/* Actions */}
 <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
 <button
 type="button"
 onClick={closeConvertWalkIn}
 disabled={isSubmitting}
 className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold cursor-pointer transition-colors"
 >
 انصراف
 </button>
 <SubmitButton
 type="submit"
 variant="primary"
 isSubmitting={isSubmitting}
 submittingText="در حال تشکیل پرونده..."
 disabled={isSubmitting || !!duplicatePatient}
 className="px-5 py-2 font-black"
 >
 <UserPlus className="w-4 h-4" />
 <span>تأیید و تشکیل پرونده رسمی</span>
 </SubmitButton>
 </div>

 </form>

 </div>
 </div>
 );
};
