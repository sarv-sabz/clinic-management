import React, { useState } from 'react';
import { useClinic, hasPracticeMembership, getPhysicalFileNumber } from '../../context/ClinicContext';
import { formatCurrency, formatMoneyNumber, toFarsiDigits, formatJalaliDateDisplay } from '../../utils/persianUtils';
import { validatePhysicalFileNumber, validatePersianName, validateIranianMobile, validateIranianNationalId } from '../../utils/validation';
import { patientsApi } from '../../services/api';
import { 
 ArrowRight,
 User, 
 AlertTriangle, 
 CalendarDays, 
 Wallet, 
 Stethoscope, 
 Sparkles,
 Zap,
 UploadCloud,
 Edit2,
 Filter,
 Check,
 RotateCcw,
 GitMerge,
 Trash2,
 CalendarPlus,
 CreditCard
} from 'lucide-react';
import { MergePatientModal } from '../modals/MergePatientModal';
import { PatientEditConfirmationModal } from '../modals/PatientEditConfirmationModal';
import { computePatientChanges, type PatientChangeItem } from '../../utils/patientChangeDiff';
import type { Patient, ClinicScope, PracticeType } from '../../types';

interface PatientDetailViewProps {
 patient: Patient;
 onBack: () => void;
}

export const PatientDetailView: React.FC<PatientDetailViewProps> = ({ patient, onBack }) => {
 const { 
 patients, 
 appointments, 
 transactions, 
 openPaymentCollection, 
 openNewAppointment, 
 refreshPatients, 
 releasePhysicalFileNumber, 
 softDeletePatient 
 } = useClinic();

 // Always derive fresh patient from context state so balance & profile data is 100% reactive
 const currentPatient = patients.find(p => p.id === patient.id) || patient;

 const hasDental = hasPracticeMembership(currentPatient, 'dental');
 const hasAesthetic = hasPracticeMembership(currentPatient, 'aesthetic');
 const hasLaser = hasPracticeMembership(currentPatient, 'laser');
 const dentalMem = currentPatient.memberships?.find(m => m.practice === 'dental');
 const aestheticMem = currentPatient.memberships?.find(m => m.practice === 'aesthetic');
 const laserMem = currentPatient.memberships?.find(m => m.practice === 'laser');

 // Initial scope: if in both, 'unified'; if only dental, 'dental'; if only aesthetic, 'aesthetic'
 const initialScope = ((hasDental ? 1 : 0) + (hasAesthetic ? 1 : 0) + (hasLaser ? 1 : 0)) > 1 ? 'unified' : (hasDental ? 'dental' : hasLaser ? 'laser' : 'aesthetic');
 const [detailScope, setDetailScope] = useState<ClinicScope>(initialScope);

 const [activeTab, setActiveTab] = useState<'ledger' | 'basic' | 'appointments' | 'treatments'>('ledger');
 const [newDoctorNote, setNewDoctorNote] = useState<string>('');
 const [isMergeModalOpen, setIsMergeModalOpen] = useState<boolean>(false);
 
 // Release File Number & Soft Delete states
 const [releasingPractice, setReleasingPractice] = useState<PracticeType | null>(null);
 const [isReleasingFileNumber, setIsReleasingFileNumber] = useState<boolean>(false);
 const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
 const [deleteReason, setDeleteReason] = useState<string>('درخواست بیمار');
 const [deleteNotes, setDeleteNotes] = useState<string>('');
 const [isDeletingPatient, setIsDeletingPatient] = useState<boolean>(false);

 // Draft Edit State for Personal Info & Practice File Numbers
 const [isEditingPersonal, setIsEditingPersonal] = useState<boolean>(false);
 const [draftName, setDraftName] = useState<string>('');
 const [draftMobile, setDraftMobile] = useState<string>('');
 const [draftNationalId, setDraftNationalId] = useState<string>('');
 const [draftBirthDate, setDraftBirthDate] = useState<string>('');
 const [draftGender, setDraftGender] = useState<'female' | 'male' | ''>('');
 const [draftDentalFile, setDraftDentalFile] = useState<string>('');
 const [draftAestheticFile, setDraftAestheticFile] = useState<string>('');
 const [draftLaserFile, setDraftLaserFile] = useState<string>('');
 const [draftMedicalNotes, setDraftMedicalNotes] = useState<string>('');
 const [draftEmergencyName, setDraftEmergencyName] = useState<string>('');
 const [draftEmergencyPhone, setDraftEmergencyPhone] = useState<string>('');
 const [draftEmergencyRelation, setDraftEmergencyRelation] = useState<string>('');
  const [isSavingPersonal, setIsSavingPersonal] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [pendingChanges, setPendingChanges] = useState<PatientChangeItem[]>([]);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);

 const handleConfirmReleaseFileNumber = async () => {
 if (!releasingPractice) return;
 setIsReleasingFileNumber(true);
 try {
 await releasePhysicalFileNumber(currentPatient.id, releasingPractice);
 alert('شماره پرونده فیزیکی با موفقیت آزاد شد و سوابق بیمار حفظ گردید.');
 setReleasingPractice(null);
 } catch (err: any) {
 alert(err.message || 'خطا در آزادسازی شماره پرونده فیزیکی');
 } finally {
 setIsReleasingFileNumber(false);
 }
 };

 const handleConfirmSoftDelete = async () => {
 if (!deleteReason) {
 alert('ثبت دلیل حذف الزامی است.');
 return;
 }
 setIsDeletingPatient(true);
 try {
 await softDeletePatient(currentPatient.id, deleteReason, deleteNotes);
 alert('پرونده بیمار با موفقیت از فهرست فعال خارج و حذف گردید.');
 setIsDeleteModalOpen(false);
 onBack();
 } catch (err: any) {
 alert(err.message || 'خطا در حذف پرونده بیمار');
 } finally {
 setIsDeletingPatient(false);
 }
 };

 const startEditingPersonal = () => {
 setDraftName(currentPatient.name || '');
 setDraftMobile(currentPatient.mobile || '');
 setDraftNationalId(currentPatient.nationalId || '');
 setDraftBirthDate(currentPatient.birthDate || '');
 setDraftGender(currentPatient.gender || '');
 setDraftDentalFile(getPhysicalFileNumber(currentPatient, 'dental'));
 setDraftAestheticFile(getPhysicalFileNumber(currentPatient, 'aesthetic'));
 setDraftLaserFile(getPhysicalFileNumber(currentPatient, 'laser'));
 setDraftMedicalNotes(currentPatient.medicalNotes || '');
 setDraftEmergencyName(currentPatient.emergencyContact?.name || '');
 setDraftEmergencyPhone(currentPatient.emergencyContact?.phone || '');
 setDraftEmergencyRelation(currentPatient.emergencyContact?.relation || '');
 setIsEditingPersonal(true);
 setSaveSuccessMsg(null);
 };

 const cancelEditingPersonal = () => {
 setIsEditingPersonal(false);
 setSaveSuccessMsg(null);
 };

  const saveEditingPersonal = () => {
    const nameVal = validatePersianName(draftName, 'نام بیمار');
    if (!nameVal.isValid) {
      alert(nameVal.error);
      return;
    }
    const mobileVal = validateIranianMobile(draftMobile);
    if (!mobileVal.isValid) {
      alert(mobileVal.error);
      return;
    }
    if (draftNationalId && draftNationalId.trim()) {
      const natVal = validateIranianNationalId(draftNationalId, true);
      if (!natVal.isValid) {
        alert(natVal.error);
        return;
      }
    }

    const currentDental = getPhysicalFileNumber(currentPatient, 'dental') || '';
    if (draftDentalFile.trim() !== currentDental) {
      const val = validatePhysicalFileNumber(draftDentalFile, true);
      if (!val.isValid) {
        alert(`خطا در شماره پرونده دندانپزشکی: ${val.error}`);
        return;
      }
    }

    const currentAesthetic = getPhysicalFileNumber(currentPatient, 'aesthetic') || '';
    if (draftAestheticFile.trim() !== currentAesthetic) {
      const val = validatePhysicalFileNumber(draftAestheticFile, true);
      if (!val.isValid) {
        alert(`خطا در شماره پرونده زیبایی: ${val.error}`);
        return;
      }
    }

    const currentLaser = getPhysicalFileNumber(currentPatient, 'laser') || '';
    if (draftLaserFile.trim() !== currentLaser) {
      const val = validatePhysicalFileNumber(draftLaserFile, true);
      if (!val.isValid) {
        alert(`خطا در شماره پرونده لیزر: ${val.error}`);
        return;
      }
    }

    const changes = computePatientChanges(
      {
        name: currentPatient.name,
        mobile: currentPatient.mobile,
        nationalId: currentPatient.nationalId,
        birthDate: currentPatient.birthDate,
        gender: currentPatient.gender,
        dentalFile: currentDental,
        aestheticFile: currentAesthetic,
        laserFile: currentLaser,
        medicalNotes: currentPatient.medicalNotes,
        emergencyName: currentPatient.emergencyContact?.name,
        emergencyPhone: currentPatient.emergencyContact?.phone,
        emergencyRelation: currentPatient.emergencyContact?.relation
      },
      {
        name: draftName,
        mobile: draftMobile,
        nationalId: draftNationalId,
        birthDate: draftBirthDate,
        gender: draftGender,
        dentalFile: draftDentalFile,
        aestheticFile: draftAestheticFile,
        laserFile: draftLaserFile,
        medicalNotes: draftMedicalNotes,
        emergencyName: draftEmergencyName,
        emergencyPhone: draftEmergencyPhone,
        emergencyRelation: draftEmergencyRelation
      }
    );

    if (changes.length === 0) {
      alert('هیچ تغییری در مشخصات یا شماره پرونده‌های بیمار داده نشده است.');
      return;
    }

    setPendingChanges(changes);
    setIsConfirmModalOpen(true);
  };

  const confirmAndExecuteSave = async () => {
    const nameVal = validatePersianName(draftName, 'نام بیمار');
    const mobileVal = validateIranianMobile(draftMobile);
    let cleanNationalId: string | undefined = undefined;
    if (draftNationalId && draftNationalId.trim()) {
      const natVal = validateIranianNationalId(draftNationalId, true);
      cleanNationalId = natVal.normalized;
    }

    setIsSavingPersonal(true);
    try {
      await patientsApi.updatePatient(currentPatient.id, {
        name: nameVal.normalized,
        mobile: mobileVal.normalized,
        nationalId: cleanNationalId,
        birthDate: draftBirthDate.trim() || undefined,
        gender: (draftGender as any) || undefined,
        medicalNotes: draftMedicalNotes.trim() || undefined,
        emergencyContact: {
          name: draftEmergencyName.trim() || undefined,
          phone: draftEmergencyPhone.trim() || undefined,
          relation: draftEmergencyRelation.trim() || undefined
        }
      });

      const currentDental = getPhysicalFileNumber(currentPatient, 'dental') || '';
      if (draftDentalFile.trim() !== currentDental) {
        const val = validatePhysicalFileNumber(draftDentalFile, true);
        await patientsApi.updatePhysicalFileNumber(currentPatient.id, 'dental', val.normalized || '');
      }

      const currentAesthetic = getPhysicalFileNumber(currentPatient, 'aesthetic') || '';
      if (draftAestheticFile.trim() !== currentAesthetic) {
        const val = validatePhysicalFileNumber(draftAestheticFile, true);
        await patientsApi.updatePhysicalFileNumber(currentPatient.id, 'aesthetic', val.normalized || '');
      }

      const currentLaser = getPhysicalFileNumber(currentPatient, 'laser') || '';
      if (draftLaserFile.trim() !== currentLaser) {
        const val = validatePhysicalFileNumber(draftLaserFile, true);
        await patientsApi.updatePhysicalFileNumber(currentPatient.id, 'laser', val.normalized || '');
      }

      await refreshPatients();
      setIsConfirmModalOpen(false);
      setIsEditingPersonal(false);
      setSaveSuccessMsg('مشخصات بیمار با موفقیت ذخیره و به‌روزرسانی شد.');
      setTimeout(() => setSaveSuccessMsg(null), 4000);
    } catch (err: any) {
      alert(err.message || 'خطا در ویرایش اطلاعات بیمار');
    } finally {
      setIsSavingPersonal(false);
    }
  };

 // Filter patient specific data based on chosen detailScope
 const patientAppointments = appointments.filter(a => {
 if (a.patientId !== currentPatient.id) return false;
 if (detailScope === 'unified') return true;
 return a.practice === detailScope;
 });

 const patientTransactions = transactions.filter(t => {
 if (t.patientId !== currentPatient.id) return false;
 if (detailScope === 'unified') return true;
 return t.practice === detailScope;
 });

 // Total spent & paid calculations for selected scope
 const totalSpent = patientTransactions.reduce((sum, t) => sum + t.netCost, 0);
 const totalPaid = patientTransactions.reduce((sum, t) => sum + t.paidAmount, 0);

 return (
 <div className="space-y-6 pb-12 animate-in fade-in duration-150">
 
 {/* Top Navigation Bar: Back Button & Quick Actions */}
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
 <button
 onClick={onBack}
 className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs w-fit"
 >
 <ArrowRight className="w-4 h-4 text-slate-600" />
 <span>بازگشت به لیست پرونده‌ها</span>
 </button>

 <div className="flex items-center gap-2 flex-wrap">
 <button
 onClick={() => openNewAppointment({ patient: currentPatient })}
 className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs"
 >
 <CalendarPlus className="w-4 h-4" />
 <span>رزرو نوبت جدید</span>
 </button>

 {currentPatient.balance < 0 && (
 <button
 onClick={() => {
 const targetTrx = patientTransactions.find(t => (t.currentRemainingDebt !== undefined ? t.currentRemainingDebt : t.remainingDebt) > 0);
 openPaymentCollection(currentPatient, targetTrx || null, targetTrx?.practice || (detailScope === 'unified' ? undefined : detailScope));
 }}
 className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs"
 >
 <CreditCard className="w-4 h-4" />
 <span>ثبت دریافت وجه / تسویه</span>
 </button>
 )}

 <button
 type="button"
 onClick={() => setIsMergeModalOpen(true)}
 className="flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
 title="ادغام با پرونده دیگر"
 >
 <GitMerge className="w-4 h-4 text-amber-600" />
 <span>ادغام پرونده</span>
 </button>

 <button
 type="button"
 onClick={() => setIsDeleteModalOpen(true)}
 className="flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
 title="حذف پرونده"
 >
 <Trash2 className="w-4 h-4 text-rose-600" />
 <span>حذف پرونده</span>
 </button>
 </div>
 </div>

 {saveSuccessMsg && (
 <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-bold flex items-center gap-2 shadow-2xs animate-in fade-in duration-200">
 <Check className="w-4 h-4 text-emerald-600 shrink-0" />
 <span>{saveSuccessMsg}</span>
 </div>
 )}

 {/* Patient Header Card */}
 <div className="bg-slate-900 text-white p-5 rounded-3xl shadow-md space-y-4">
 <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
 <div className="flex items-center gap-3.5">
 <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-teal-400 text-white flex items-center justify-center font-black text-2xl shadow-md shrink-0">
 {currentPatient.name.charAt(0)}
 </div>
 <div>
 <div className="flex items-center gap-2.5 flex-wrap">
 <h2 className="text-lg font-black">{currentPatient.name}</h2>
 <span className="px-2.5 py-0.5 bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold">
 کد ملی: {currentPatient.nationalId ? toFarsiDigits(currentPatient.nationalId) : 'ثبت نشده'}
 </span>
 <span className="px-2.5 py-0.5 bg-slate-800 text-indigo-300 rounded-lg text-xs font-semibold ">
 شناسه سیستم: {currentPatient.id}
 </span>
 </div>
 <div className="text-xs text-slate-400 mt-1.5 flex items-center gap-2.5 flex-wrap">
 <span>موبایل: {toFarsiDigits(currentPatient.mobile)}</span>
 <span>•</span>
 <span className="font-semibold text-slate-300">عضویت در مطب‌ها:</span>
 <div className="flex items-center gap-2">
 {hasDental && (
 <span className="px-2.5 py-0.5 bg-teal-900/90 text-teal-200 border border-teal-700/60 rounded-md text-[11px] font-bold flex items-center gap-1">
 <Stethoscope className="w-3.5 h-3.5 text-teal-400" />
 <span>دندانپزشکی ({toFarsiDigits(getPhysicalFileNumber(currentPatient, 'dental') || '-')})</span>
 {dentalMem?.phone && dentalMem.phone !== currentPatient.mobile && (
 <span className="text-teal-300 text-[10px] mr-1">({toFarsiDigits(dentalMem.phone)})</span>
 )}
 </span>
 )}
 {hasAesthetic && (
 <span className="px-2.5 py-0.5 bg-purple-900/90 text-purple-200 border border-purple-700/60 rounded-md text-[11px] font-bold flex items-center gap-1">
 <Sparkles className="w-3.5 h-3.5 text-purple-400" />
 <span>زیبایی ({toFarsiDigits(getPhysicalFileNumber(currentPatient, 'aesthetic') || '-')})</span>
 {aestheticMem?.phone && aestheticMem.phone !== currentPatient.mobile && (
 <span className="text-purple-300 text-[10px] mr-1">({toFarsiDigits(aestheticMem.phone)})</span>
 )}
 </span>
 )}
 {hasLaser && (
 <span className="px-2.5 py-0.5 bg-fuchsia-900/90 text-fuchsia-200 border border-fuchsia-700/60 rounded-md text-[11px] font-bold flex items-center gap-1">
 <Zap className="w-3.5 h-3.5 text-fuchsia-400" />
 <span>لیزر ({toFarsiDigits(getPhysicalFileNumber(currentPatient, 'laser') || '-')})</span>
 {laserMem?.phone && laserMem.phone !== currentPatient.mobile && (
 <span className="text-fuchsia-300 text-[10px] mr-1">({toFarsiDigits(laserMem.phone)})</span>
 )}
 </span>
 )}
 </div>
 </div>
 </div>
 </div>

 <div className="flex items-center gap-3">
 {/* Scope Filter */}
 <div className="flex items-center gap-1.5 bg-slate-800 p-1.5 rounded-xl border border-slate-700">
 <Filter className="w-4 h-4 text-indigo-400 mr-1.5 shrink-0" />
 <span className="text-xs font-bold text-slate-300 ml-1">نمایش:</span>
 <select
 value={detailScope}
 onChange={(e) => setDetailScope(e.target.value as any)}
 className="bg-slate-900 text-white text-xs font-bold rounded-lg px-3 py-1.5 outline-none border border-slate-700 cursor-pointer"
 >
 {((hasDental ? 1 : 0) + (hasAesthetic ? 1 : 0) + (hasLaser ? 1 : 0)) > 1 && (
 <option value="unified">همه بخش‌ها</option>
 )}
 {hasDental && (
 <option value="dental">مطب دندانپزشکی</option>
 )}
 {hasAesthetic && (
 <option value="aesthetic">مطب زیبایی</option>
 )}
 {hasLaser && (
 <option value="laser">اپراتور لیزر</option>
 )}
 </select>
 </div>

 {/* Balance Badge */}
 <div className="text-left bg-slate-800/80 px-4 py-2 rounded-xl border border-slate-700">
 <p className="text-[10px] text-slate-400 font-semibold">مانده حساب:</p>
 <p className={`text-sm font-black inline-flex items-center gap-1 ${
 currentPatient.balance < 0 ? 'text-rose-400' : currentPatient.balance > 0 ? 'text-emerald-400' : 'text-slate-300'
 }`}>
 <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
 {currentPatient.balance < 0
 ? `-${formatMoneyNumber(Math.abs(currentPatient.balance))}`
 : formatMoneyNumber(currentPatient.balance || 0)}
 </span>
 <span>تومان</span>
 </p>
 </div>
 </div>
 </div>
 </div>

 {/* Tabs Navigation Header */}
 <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
 <div className="bg-slate-100 px-4 pt-3 border-b border-slate-200 flex items-center gap-2 text-xs font-bold overflow-x-auto">
 <button
 onClick={() => setActiveTab('ledger')}
 className={`px-4 py-2.5 rounded-t-xl border-t border-x transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${
 activeTab === 'ledger'
 ? 'bg-white border-slate-200 text-indigo-700 font-extrabold shadow-2xs'
 : 'border-transparent text-slate-600 hover:text-slate-900'
 }`}
 >
 <Wallet className="w-4 h-4" />
 <span>گردش حساب و امور مالی</span>
 </button>

 <button
 onClick={() => setActiveTab('basic')}
 className={`px-4 py-2.5 rounded-t-xl border-t border-x transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${
 activeTab === 'basic'
 ? 'bg-white border-slate-200 text-indigo-700 font-extrabold shadow-2xs'
 : 'border-transparent text-slate-600 hover:text-slate-900'
 }`}
 >
 <User className="w-4 h-4" />
 <span>اطلاعات پایه و ویرایش پرونده</span>
 </button>

 <button
 onClick={() => setActiveTab('appointments')}
 className={`px-4 py-2.5 rounded-t-xl border-t border-x transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${
 activeTab === 'appointments'
 ? 'bg-white border-slate-200 text-indigo-700 font-extrabold shadow-2xs'
 : 'border-transparent text-slate-600 hover:text-slate-900'
 }`}
 >
 <CalendarDays className="w-4 h-4" />
 <span>سوابق نوبت‌ها ({toFarsiDigits(patientAppointments.length)})</span>
 </button>

 <button
 onClick={() => setActiveTab('treatments')}
 className={`px-4 py-2.5 rounded-t-xl border-t border-x transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${
 activeTab === 'treatments'
 ? 'bg-white border-slate-200 text-indigo-700 font-extrabold shadow-2xs'
 : 'border-transparent text-slate-600 hover:text-slate-900'
 }`}
 >
 <Stethoscope className="w-4 h-4" />
 <span>درمان‌ها و یادداشت‌های بالینی</span>
 </button>
 </div>

 {/* Tab Body */}
 <div className="p-6">
 
 {/* TAB 1: Financial Ledger */}
 {activeTab === 'ledger' && (
 <div className="space-y-4">
 
 {/* Financial KPI bar */}
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs">
 <div>
 <span className="text-slate-500 font-semibold">مجموع خدمات ({detailScope === 'unified' ? 'همه بخش‌ها' : detailScope === 'dental' ? 'دندانپزشکی' : detailScope === 'laser' ? 'مطب ۳ - لیزر' : 'زیبایی'}):</span>
 <p className="text-sm font-bold text-slate-900 mt-0.5">{formatCurrency(totalSpent)}</p>
 </div>
 <div>
 <span className="text-slate-500 font-semibold">مجموع پرداختی‌های قطعی:</span>
 <p className="text-sm font-bold text-emerald-600 mt-0.5">{formatCurrency(totalPaid)}</p>
 </div>
 <div className="flex items-center justify-between">
 <div>
 <span className="text-slate-500 font-semibold">مانده بدهی:</span>
 <p className={`text-sm font-bold mt-0.5 ${currentPatient.balance < 0 ? 'text-rose-600' : 'text-slate-700'}`}>
 {currentPatient.balance < 0 ? formatCurrency(Math.abs(currentPatient.balance)) : '۰ تومان'}
 </p>
 </div>
 {currentPatient.balance < 0 && (
 <button
 onClick={() => {
 const targetTrx = patientTransactions.find(t => (t.currentRemainingDebt !== undefined ? t.currentRemainingDebt : t.remainingDebt) > 0);
 openPaymentCollection(currentPatient, targetTrx || null, targetTrx?.practice || (detailScope === 'unified' ? undefined : detailScope));
 }}
 className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs text-xs cursor-pointer"
 >
 + ثبت دریافت وجه
 </button>
 )}
 </div>
 </div>

 {/* Transactions Ledger Table */}
 <div className="border border-slate-200 rounded-2xl overflow-x-auto shadow-2xs">
 <table className="w-full text-xs text-right">
 <thead>
 <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
 <th className="py-3 px-3.5">تاریخ ثبت</th>
 {detailScope === 'unified' && <th className="py-3 px-3.5">مطب</th>}
 <th className="py-3 px-3.5">خدمت ارائه شده</th>
 <th className="py-3 px-3.5">مبلغ کل</th>
 <th className="py-3 px-3.5">مبلغ دریافتی</th>
 <th className="py-3 px-3.5 text-rose-600">بدهی باقیمانده</th>
 <th className="py-3 px-3.5">حساب</th>
 <th className="py-3 px-3.5">سررسید</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
 {patientTransactions.length === 0 ? (
 <tr>
 <td colSpan={detailScope === 'unified' ? 8 : 7} className="py-8 text-center text-slate-400 font-semibold">
 هیچ تراکنش مالی در این محدوده یافت نشد.
 </td>
 </tr>
 ) : (
 patientTransactions.map(t => (
 <tr key={t.id} className={t.remainingDebt > 0 ? "hover:bg-rose-50/40" : "hover:bg-slate-50"}>
 <td className="py-3.5 px-3.5 font-bold text-slate-800 dir-ltr">{formatJalaliDateDisplay(t.date)}</td>
 {detailScope === 'unified' && (
 <td className="py-3.5 px-3.5">
 {t.practice === 'laser' ? (
                          <span className="px-2 py-0.5 bg-fuchsia-100 text-fuchsia-900 rounded font-bold text-[10px]">مطب ۳ - لیزر</span>
                        ) : t.practice === 'aesthetic' ? (
                          <span className="px-2 py-0.5 bg-purple-100 text-purple-900 rounded font-bold text-[10px]">زیبایی</span>
                        ) : (
                          <span className="px-2 py-0.5 bg-teal-100 text-teal-900 rounded font-bold text-[10px]">دندانپزشکی</span>
                        )}
 </td>
 )}
 <td className="py-3.5 px-3.5 font-bold text-slate-900">{t.serviceName}</td>
 <td className="py-3.5 px-3.5">{formatCurrency(t.totalCost)}</td>
 <td className="py-3.5 px-3.5 font-bold text-emerald-600">{formatCurrency(t.paidAmount)}</td>
 <td className="py-3.5 px-3.5 font-bold text-rose-600">
 {t.remainingDebt > 0 ? formatCurrency(t.remainingDebt) : '۰'}
 </td>
 <td className="py-3.5 px-3.5 text-slate-500 text-[11px]">{t.posAccount || (t.paymentMethod === 'cash' ? 'نقد' : t.paymentMethod === 'card_transfer' ? 'کارت به کارت' : t.paymentMethod === 'pos_laser' ? 'کارتخوان لیزر' : t.paymentMethod === 'pos_aesthetic' ? 'کارتخوان زیبایی' : t.paymentMethod === 'pos_dental' ? 'کارتخوان دندانپزشکی' : 'کارتخوان')}</td>
 <td className="py-3.5 px-3.5 font-bold text-slate-700 dir-ltr text-right">
 {t.debtDueDate ? formatJalaliDateDisplay(t.debtDueDate) : '-'}
 </td>
 </tr>
 ))
 )}
 </tbody>
 </table>
 </div>

 </div>
 )}

 {/* TAB 2: Basic Info & Editable Physical File Numbers */}
 {activeTab === 'basic' && (
 <div className="space-y-4">
 {/* Action Bar for Edit Mode */}
 <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
 <div>
 <h3 className="font-extrabold text-sm text-slate-800 flex items-center gap-2">
 <User className="w-4 h-4 text-indigo-600" />
 <span>مشخصات فردی و پرونده‌های فیزیکی</span>
 </h3>
 <p className="text-[11px] text-slate-500 font-medium mt-0.5">
 {isEditingPersonal 
 ? 'در حال ویرایش مشخصات بیمار. برای ثبت تغییرات روی دکمه ذخیره کلیک کنید.' 
 : 'مشاهده مشخصات هویتی و شماره پرونده‌های فیزیکی اختصاص داده شده در مطب‌ها'}
 </p>
 </div>

 <div>
 {isEditingPersonal ? (
 <div className="flex items-center gap-2">
 <button
 onClick={saveEditingPersonal}
 disabled={isSavingPersonal}
 className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
 >
 <Check className="w-4 h-4" />
 <span>{isSavingPersonal ? 'در حال ذخیره...' : 'ذخیره تغییرات'}</span>
 </button>

 <button
 onClick={cancelEditingPersonal}
 disabled={isSavingPersonal}
 className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
 >
 <RotateCcw className="w-4 h-4 text-slate-500" />
 <span>انصراف</span>
 </button>
 </div>
 ) : (
 <button
 onClick={startEditingPersonal}
 className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
 >
 <Edit2 className="w-4 h-4 text-indigo-600" />
 <span>ویرایش اطلاعات پرونده</span>
 </button>
 )}
 </div>
 </div>

 {isEditingPersonal ? (
 /* DRAFT EDIT FORM */
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-700 bg-white p-5 rounded-2xl border border-indigo-200 shadow-2xs">
 
 {/* Left Column: Personal Info Inputs */}
 <div className="space-y-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
 <h4 className="font-bold text-xs text-indigo-900 border-b border-slate-200 pb-2">ویرایش مشخصات فردی</h4>
 
 <div>
 <label className="block font-bold text-slate-700 mb-1">نام و نام خانوادگی بیمار: *</label>
 <input
 type="text"
 value={draftName}
 onChange={(e) => setDraftName(e.target.value)}
 placeholder="نام و نام خانوادگی..."
 className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
 />
 </div>

 <div>
 <label className="block font-bold text-slate-700 mb-1">شماره همراه (موبایل): *</label>
 <input
 type="text"
 value={draftMobile}
 onChange={(e) => setDraftMobile(e.target.value)}
 placeholder="09123456789"
 className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 dir-ltr text-right"
 />
 </div>

 <div>
 <label className="block font-bold text-slate-700 mb-1">کد ملی (۱۰ رقم):</label>
 <input
 type="text"
 value={draftNationalId}
 onChange={(e) => setDraftNationalId(e.target.value)}
 placeholder="کد ملی ۱۰ رقمی..."
 className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 dir-ltr text-right"
 />
 </div>

 <div>
 <label className="block font-bold text-slate-700 mb-1">تاریخ تولد (هجری شمسی):</label>
 <input
 type="text"
 value={draftBirthDate}
 onChange={(e) => setDraftBirthDate(e.target.value)}
 placeholder="مثال: 1370/05/12"
 className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 dir-ltr text-right"
 />
 </div>

                <div>
                  <label className="block font-bold text-teal-800 mb-1">شماره پرونده فیزیکی دندانپزشکی:</label>
                  <input
                    type="text"
                    value={draftDentalFile}
                    onChange={(e) => setDraftDentalFile(e.target.value)}
                    placeholder="اختیاری - شماره پرونده دندانپزشکی..."
                    className="w-full bg-white border border-teal-300 rounded-xl px-3 py-2 text-xs font-bold text-teal-900 outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-purple-800 mb-1">شماره پرونده فیزیکی زیبایی:</label>
                  <input
                    type="text"
                    value={draftAestheticFile}
                    onChange={(e) => setDraftAestheticFile(e.target.value)}
                    placeholder="اختیاری - شماره پرونده زیبایی..."
                    className="w-full bg-white border border-purple-300 rounded-xl px-3 py-2 text-xs font-bold text-purple-900 outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-fuchsia-800 mb-1">شماره پرونده فیزیکی لیزر:</label>
                  <input
                    type="text"
                    value={draftLaserFile}
                    onChange={(e) => setDraftLaserFile(e.target.value)}
                    placeholder="اختیاری - شماره پرونده لیزر..."
                    className="w-full bg-white border border-fuchsia-300 rounded-xl px-3 py-2 text-xs font-bold text-fuchsia-900 outline-none focus:border-fuchsia-500"
                  />
                </div>
 </div>

 {/* Right Column: Medical Notes & Emergency Contact Inputs */}
 <div className="space-y-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
 <h4 className="font-bold text-xs text-indigo-900 border-b border-slate-200 pb-2">تماس اضطراری و یادداشت پزشکی</h4>

 <div>
 <label className="block font-bold text-slate-700 mb-1">نام فرد تماس اضطراری:</label>
 <input
 type="text"
 value={draftEmergencyName}
 onChange={(e) => setDraftEmergencyName(e.target.value)}
 placeholder="نام تماس اضطراری..."
 className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
 />
 </div>

 <div className="grid grid-cols-2 gap-2">
 <div>
 <label className="block font-bold text-slate-700 mb-1">شماره تماس اضطراری:</label>
 <input
 type="text"
 value={draftEmergencyPhone}
 onChange={(e) => setDraftEmergencyPhone(e.target.value)}
 placeholder="شماره تماس..."
 className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 dir-ltr text-right"
 />
 </div>
 <div>
 <label className="block font-bold text-slate-700 mb-1">نسبت:</label>
 <input
 type="text"
 value={draftEmergencyRelation}
 onChange={(e) => setDraftEmergencyRelation(e.target.value)}
 placeholder="مثال: همسر / پدر"
 className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
 />
 </div>
 </div>

 <div>
 <label className="block font-bold text-slate-700 mb-1">یادداشت سوابق پزشکی:</label>
 <textarea
 rows={4}
 value={draftMedicalNotes}
 onChange={(e) => setDraftMedicalNotes(e.target.value)}
 placeholder="سوابق بیماری، توضیحات پزشکی یا آلرژی..."
 className="w-full bg-white border border-slate-300 rounded-xl p-3 text-xs text-slate-800 outline-none focus:border-indigo-500"
 />
 </div>
 </div>

 </div>
 ) : (
 /* NORMAL DISPLAY READ-ONLY VIEW */
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-700">
 
 {/* Left Column: Personal Info & Practice File Numbers */}
 <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
 <h4 className="font-bold text-xs text-slate-800 border-b border-slate-200 pb-2">مشخصات هویتی و شماره پرونده‌ها</h4>
 
 <p className="py-1">
 نام و نام خانوادگی: <strong className="text-slate-900 font-extrabold">{currentPatient.name}</strong>
 </p>

 <p className="py-1">
 شناسه داخلی سیستم: <strong className="text-indigo-600 ">{currentPatient.id}</strong>
 </p>

 {hasDental && (
 <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200">
 <div>
 <span className="text-slate-500 font-semibold">شماره پرونده فیزیکی دندانپزشکی: </span>
 <strong className="text-teal-700 font-bold text-sm dir-ltr inline-block">
 {getPhysicalFileNumber(currentPatient, 'dental') ? toFarsiDigits(getPhysicalFileNumber(currentPatient, 'dental')) : 'آزادشده / بدون شماره'}
 </strong>
 </div>
 <div className="flex items-center gap-2">
 {dentalMem?.phone && dentalMem.phone !== currentPatient.mobile && (
 <span className="text-[10px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
 موبایل این پرونده: {toFarsiDigits(dentalMem.phone)}
 </span>
 )}
 {getPhysicalFileNumber(currentPatient, 'dental') && (
 <button
 type="button"
 onClick={() => setReleasingPractice('dental')}
 className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
 title="آزادسازی این شماره فیزیکی جهت تخصیص مجدد"
 >
 آزادسازی شماره
 </button>
 )}
 </div>
 </div>
 )}

 {hasAesthetic && (
 <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200">
 <div>
 <span className="text-slate-500 font-semibold">شماره پرونده فیزیکی زیبایی: </span>
 <strong className="text-purple-700 font-bold text-sm dir-ltr inline-block">
 {getPhysicalFileNumber(currentPatient, 'aesthetic') ? toFarsiDigits(getPhysicalFileNumber(currentPatient, 'aesthetic')) : 'آزادشده / بدون شماره'}
 </strong>
 </div>
 <div className="flex items-center gap-2">
 {aestheticMem?.phone && aestheticMem.phone !== currentPatient.mobile && (
 <span className="text-[10px] font-bold text-purple-800 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
 موبایل این پرونده: {toFarsiDigits(aestheticMem.phone)}
 </span>
 )}
 {getPhysicalFileNumber(currentPatient, 'aesthetic') && (
 <button
 type="button"
 onClick={() => setReleasingPractice('aesthetic')}
 className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
 title="آزادسازی این شماره فیزیکی جهت تخصیص مجدد"
 >
 آزادسازی شماره
 </button>
 )}
 </div>
 </div>
 )}

 {hasLaser && (
 <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200">
 <div>
 <span className="text-slate-500 font-semibold">شماره پرونده فیزیکی لیزر: </span>
 <strong className="text-fuchsia-700 font-bold text-sm dir-ltr inline-block">
 {getPhysicalFileNumber(currentPatient, 'laser') ? toFarsiDigits(getPhysicalFileNumber(currentPatient, 'laser')) : 'آزادشده / بدون شماره'}
 </strong>
 </div>
 <div className="flex items-center gap-2">
 {laserMem?.phone && laserMem.phone !== currentPatient.mobile && (
 <span className="text-[10px] font-bold text-fuchsia-800 bg-fuchsia-50 px-2 py-0.5 rounded-md border border-fuchsia-200">
 موبایل این پرونده: {toFarsiDigits(laserMem.phone)}
 </span>
 )}
 {getPhysicalFileNumber(currentPatient, 'laser') && (
 <button
 type="button"
 onClick={() => setReleasingPractice('laser')}
 className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
 title="آزادسازی این شماره فیزیکی جهت تخصیص مجدد"
 >
 آزادسازی شماره
 </button>
 )}
 </div>
 </div>
 )}

 <div className="py-1">
 <span>کد ملی: </span>
 <strong className="text-slate-800">
 {currentPatient.nationalId ? toFarsiDigits(currentPatient.nationalId) : 'ثبت نشده'}
 </strong>
 </div>

 <p className="py-1">
 شماره موبایل: <strong>{toFarsiDigits(currentPatient.mobile)}</strong>
 </p>

 <div className="py-1">
 <span>تاریخ تولد: </span>
 <strong className="text-slate-800">
 {currentPatient.birthDate ? formatJalaliDateDisplay(currentPatient.birthDate) : 'ثبت نشده'}
 </strong>
 </div>

 <p className="py-1">
 تاریخ تشکیل پرونده: <strong>{currentPatient.createdAt ? formatJalaliDateDisplay(currentPatient.createdAt) : '-'}</strong>
 </p>
 </div>

 {/* Right Column: Medical Notes & Contacts */}
 <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
 <h4 className="font-bold text-xs text-slate-800 border-b border-slate-200 pb-2">اطلاعات اضطراری و حساسیت‌ها</h4>
 
 <div className="py-1">
 <span>تماس اضطراری: </span>
 <strong className="text-slate-800">
 {currentPatient.emergencyContact && currentPatient.emergencyContact.name ? (
 `${currentPatient.emergencyContact.name} (${currentPatient.emergencyContact.relation || '-'}) - ${toFarsiDigits(currentPatient.emergencyContact.phone)}`
 ) : (
 'ثبت نشده'
 )}
 </strong>
 </div>
 
 <div>
 <span className="font-bold block mb-1 text-slate-800">حساسیت‌های دارویی / پزشکی:</span>
 {currentPatient.allergies && currentPatient.allergies.length > 0 ? (
 <div className="flex flex-wrap gap-1.5">
 {currentPatient.allergies.map((alg, idx) => (
 <span key={idx} className="px-2.5 py-1 bg-rose-100 text-rose-800 rounded-lg font-bold text-[11px] flex items-center gap-1">
 <AlertTriangle className="w-3 h-3" /> {alg}
 </span>
 ))}
 </div>
 ) : (
 <span className="text-slate-400 block">
 هیچ حساسیتی ثبت نشده است
 </span>
 )}
 </div>

 <div>
 <span className="font-bold block mb-1 text-slate-800">یادداشت سوابق پزشکی:</span>
 <p className="p-2.5 rounded-xl leading-relaxed bg-white border border-slate-200 text-slate-600">
 {currentPatient.medicalNotes || 'توضیحات خاصی ثبت نشده است.'}
 </p>
 </div>
 </div>
 </div>
 )}
 </div>
 )}

 {/* TAB 3: Appointment History */}
 {activeTab === 'appointments' && (
 <div className="space-y-3">
 <div className="flex items-center justify-between">
 <h3 className="text-xs font-bold text-slate-800">
 تاریخچه نوبت‌های بیمار ({detailScope === 'unified' ? 'همه بخش‌ها' : detailScope === 'dental' ? 'مطب ۲ - دندانپزشکی' : detailScope === 'laser' ? 'مطب ۳ - لیزر' : 'مطب ۱ - زیبایی'})
 </h3>
 <button
 onClick={() => openNewAppointment({ patient: currentPatient })}
 className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
 >
 + رزرو نوبت جدید
 </button>
 </div>

 <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
 <table className="w-full text-xs text-right">
 <thead>
 <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
 <th className="py-2.5 px-3">تاریخ نوبت</th>
 <th className="py-2.5 px-3">ساعت</th>
 {detailScope === 'unified' && <th className="py-2.5 px-3">مطب</th>}
 <th className="py-2.5 px-3">پزشک معالج</th>
 <th className="py-2.5 px-3">خدمت</th>
 <th className="py-2.5 px-3">وضعیت</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
 {patientAppointments.length === 0 ? (
 <tr>
 <td colSpan={detailScope === 'unified' ? 6 : 5} className="py-8 text-center text-slate-400 font-semibold">
 هیچ نوبتی در این محدوده ثبت نشده است.
 </td>
 </tr>
 ) : (
 patientAppointments.map(a => (
 <tr key={a.id} className="hover:bg-slate-50">
 <td className="py-3 px-3 font-bold text-slate-900 dir-ltr">{formatJalaliDateDisplay(a.date)}</td>
 <td className="py-3 px-3 font-bold text-indigo-600 dir-ltr text-right">{toFarsiDigits(a.timeSlot)}</td>
 {detailScope === 'unified' && (
 <td className="py-3 px-3">
 {a.practice === 'laser' ? (
                          <span className="px-2 py-0.5 bg-fuchsia-100 text-fuchsia-900 rounded font-bold text-[10px]">مطب ۳ - لیزر</span>
                        ) : a.practice === 'aesthetic' ? (
                          <span className="px-2 py-0.5 bg-purple-100 text-purple-900 rounded font-bold text-[10px]">زیبایی</span>
                        ) : (
                          <span className="px-2 py-0.5 bg-teal-100 text-teal-900 rounded font-bold text-[10px]">دندانپزشکی</span>
                        )}
 </td>
 )}
 <td className="py-3 px-3">{a.doctorName}</td>
 <td className="py-3 px-3">{a.serviceName || 'ویزیت'}</td>
 <td className="py-3 px-3">
 {a.status === 'completed' && <span className="text-emerald-600 font-bold">تکمیل‌شده</span>}
 {a.status === 'pending' && <span className="text-amber-600 font-bold">در انتظار</span>}
 {a.status === 'checked_in' && <span className="text-blue-600 font-bold">حاضر</span>}
 {a.status === 'unsettled' && <span className="text-rose-600 font-bold">بلاتکلیف مالی</span>}
 {a.status === 'canceled' && <span className="text-rose-600 font-bold">لغوشده</span>}
 {a.status === 'rescheduled' && <span className="text-indigo-600 font-bold">جابجا شده</span>}
 </td>
 </tr>
 ))
 )}
 </tbody>
 </table>
 </div>
 </div>
 )}

 {/* TAB 4: Treatments & Doctor Notes */}
 {activeTab === 'treatments' && (
 <div className="space-y-4">
 
 {/* Doctor Log Entry Input */}
 <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
 <h3 className="text-xs font-bold text-slate-800">ثبت شرح درمان جدید توسط پزشک</h3>
 <textarea
 rows={3}
 value={newDoctorNote}
 onChange={(e) => setNewDoctorNote(e.target.value)}
 placeholder="توضیحات فنی درمان، شماره دندان یا زون تزریق..."
 className="w-full bg-white border border-slate-300 rounded-xl p-3 text-xs text-slate-800 outline-none focus:border-indigo-500"
 />
 
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
 <button className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer">
 <UploadCloud className="w-4 h-4 text-indigo-600" />
 <span>آپلود عکس رادیوگرافی X-Ray / تصویر قبل و بعد</span>
 </button>

 <button
 onClick={() => {
 if (!newDoctorNote) return;
 alert('یادداشت درمان با موفقیت در پرونده دیجیتال بیمار ثبت گردید.');
 setNewDoctorNote('');
 }}
 className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
 >
 ثبت در پرونده
 </button>
 </div>
 </div>

 {/* Timeline logs */}
 <div className="space-y-3">
 <h4 className="text-xs font-bold text-slate-700">تاریخچه درمان‌های ثبت‌شده:</h4>
 <div className="p-4 bg-white rounded-2xl border border-slate-200 text-xs space-y-1">
 <div className="flex items-center justify-between text-slate-500 font-bold border-b border-slate-100 pb-2">
 <span>ثبت‌شده درتاریخ ۱۰ شهریور ۱۴۰۵ توسط دکتر رمضانی</span>
 <span className="text-indigo-600">مطب زیبایی</span>
 </div>
 <p className="pt-2 text-slate-800 leading-relaxed font-medium">
 تزریق ۱ سی‌سی ژل هیالورونیک لب با تکنیک ناتشورال. روتوش پس از ۱۴ روز انجام خواهد شد. بیمار هیچگونه عارضه جانبی ثبت نکرد.
 </p>
 </div>
 </div>

 </div>
 )}
 </div>
 </div>

 {/* Merge Patient Modal */}
 {isMergeModalOpen && (
 <MergePatientModal
 currentPatient={currentPatient}
 isOpen={isMergeModalOpen}
 onClose={() => setIsMergeModalOpen(false)}
 onSuccess={() => {
 setIsMergeModalOpen(false);
 }}
 />
 )}

 {/* Modal: Release Physical File Number Confirmation */}
 {releasingPractice && (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
 <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 border border-slate-200 space-y-4">
 <div className="flex items-center gap-2.5 text-amber-600">
 <AlertTriangle className="w-6 h-6 shrink-0" />
 <h3 className="text-sm font-bold text-slate-800">
 آزادسازی شماره پرونده فیزیکی ({releasingPractice === 'dental' ? 'مطب دندانپزشکی' : releasingPractice === 'laser' ? 'اپراتور لیزر' : 'مطب زیبایی'})
 </h3>
 </div>
 <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
 <p>
 آیا از آزادسازی شماره پرونده فیزیکی <strong className="text-slate-900 font-bold dir-ltr inline-block">«{toFarsiDigits(getPhysicalFileNumber(currentPatient, releasingPractice))}»</strong> اطمینان دارید؟
 </p>
 <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-[11px] font-medium leading-relaxed">
 ✓ با این اقدام، شماره پرونده برای اختصاص به بیمار دیگر در این مطب آزاد می‌گردد، اما پرونده بیمار، عضویت او، نوبت‌های گذشته و کلیه سوابق مالی کاملاً حفظ خواهند شد.
 </div>
 </div>
 <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
 <button
 type="button"
 onClick={() => setReleasingPractice(null)}
 disabled={isReleasingFileNumber}
 className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors"
 >
 انصراف
 </button>
 <button
 type="button"
 onClick={handleConfirmReleaseFileNumber}
 disabled={isReleasingFileNumber}
 className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5"
 >
 {isReleasingFileNumber ? 'در حال آزادسازی...' : 'تأیید آزادسازی شماره'}
 </button>
 </div>
 </div>
 </div>
 )}

 {/* Modal: Soft Delete Patient Confirmation */}
 {isDeleteModalOpen && (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
 <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-5 border border-slate-200 space-y-4">
 <div className="flex items-center gap-2.5 text-rose-600">
 <Trash2 className="w-6 h-6 shrink-0" />
 <h3 className="text-sm font-bold text-slate-800">
 حذف پرونده بیمار ({currentPatient.name})
 </h3>
 </div>

 <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
 <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px] font-medium leading-relaxed">
 توجه: این عملیات بیمار را از فهرست فعال و نتایج جست‌وجو خارج نموده و شماره پرونده‌های فیزیکی او را آزاد می‌کند. تمامی سوابق مالی، رسیدها و نوبت‌ها در سیستم حفظ شده و از بخش «بیماران حذف‌شده» قابل بازیابی است.
 </div>

 <div>
 <label className="block text-slate-700 font-bold mb-1">دلیل حذف پرونده: *</label>
 <select
 value={deleteReason}
 onChange={(e) => setDeleteReason(e.target.value)}
 className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-semibold outline-none focus:border-rose-500 focus:bg-white transition-colors cursor-pointer text-xs"
 >
 <option value="مهاجرت">مهاجرت</option>
 <option value="فوت">فوت</option>
 <option value="انتقال به مرکز درمانی دیگر">انتقال به مرکز درمانی دیگر</option>
 <option value="درخواست بیمار">درخواست بیمار</option>
 <option value="پرونده تکراری یا اشتباه">پرونده تکراری یا اشتباه</option>
 <option value="سایر">سایر علل</option>
 </select>
 </div>

 <div>
 <label className="block text-slate-700 font-bold mb-1">توضیحات تکمیلی منشی (اختیاری):</label>
 <textarea
 value={deleteNotes}
 onChange={(e) => setDeleteNotes(e.target.value)}
 placeholder="توضیحات تکمیلی در مورد علت حذف پرونده..."
 rows={3}
 className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 font-medium outline-none focus:border-rose-500 focus:bg-white transition-colors text-xs resize-none"
 />
 </div>
 </div>

 <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
 <button
 type="button"
 onClick={() => setIsDeleteModalOpen(false)}
 disabled={isDeletingPatient}
 className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors"
 >
 انصراف
 </button>
 <button
 type="button"
 onClick={handleConfirmSoftDelete}
 disabled={isDeletingPatient || !deleteReason}
 className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5 shadow-xs"
 >
 {isDeletingPatient ? 'در حال حذف...' : 'تأیید و خروج پرونده'}
 </button>
 </div>
 </div>
 </div>
 )}
      {/* Patient Edit Confirmation Diff Modal */}
      <PatientEditConfirmationModal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        onConfirm={confirmAndExecuteSave}
        patientName={currentPatient.name}
        changes={pendingChanges}
        isSubmitting={isSavingPersonal}
      />

 </div>
 );
};
