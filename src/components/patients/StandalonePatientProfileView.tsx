import React, { useState } from 'react';
import { useClinic, hasPracticeMembership, getPhysicalFileNumber } from '../../context/ClinicContext';
import { formatCurrency, toFarsiDigits, formatJalaliDateDisplay, getTodayJalaliDate } from '../../utils/persianUtils';
import { validatePhysicalFileNumber, validatePersianName, validateIranianMobile, validateIranianNationalId } from '../../utils/validation';
import { patientsApi } from '../../services/api';
import { 
 User, 
 AlertTriangle, 
 CalendarDays, 
 Wallet, 
 Stethoscope, 
 Sparkles,
  Zap, 
 Edit2, 
 GitMerge, 
 Trash2, 
 CalendarPlus, 
 CreditCard,
 Printer,
 X,
 Phone,
 CheckCircle2,
 Copy
} from 'lucide-react';
import { MergePatientModal } from '../modals/MergePatientModal';
import { PatientEditConfirmationModal } from '../modals/PatientEditConfirmationModal';
import { computePatientChanges, type PatientChangeItem } from '../../utils/patientChangeDiff';
import type { Patient, ClinicScope } from '../../types';

interface StandalonePatientProfileViewProps {
 patient: Patient;
 onClose: () => void;
}

export const StandalonePatientProfileView: React.FC<StandalonePatientProfileViewProps> = ({ patient, onClose }) => {
 const { 
 patients, 
 appointments, 
 transactions, 
 openPaymentCollection, 
 openNewAppointment, 
 refreshPatients, 
 softDeletePatient 
 } = useClinic();

 // Fresh patient reactive data
 const currentPatient = patients.find(p => p.id === patient.id) || patient;

  const allPatientAppointments = appointments.filter(a => a.patientId === currentPatient.id);
  const allPatientTransactions = transactions.filter(t => t.patientId === currentPatient.id);

  const hasDental = hasPracticeMembership(currentPatient, 'dental') || allPatientAppointments.some(a => a.practice === 'dental') || allPatientTransactions.some(t => t.practice === 'dental');
  const hasAesthetic = hasPracticeMembership(currentPatient, 'aesthetic') || allPatientAppointments.some(a => a.practice === 'aesthetic') || allPatientTransactions.some(t => t.practice === 'aesthetic');
  const hasLaser = hasPracticeMembership(currentPatient, 'laser') || allPatientAppointments.some(a => a.practice === 'laser') || allPatientTransactions.some(t => t.practice === 'laser');
  const dentalFileNum = getPhysicalFileNumber(currentPatient, 'dental');
  const aestheticFileNum = getPhysicalFileNumber(currentPatient, 'aesthetic');
  const laserFileNum = getPhysicalFileNumber(currentPatient, 'laser');

  // Scope: 'unified' | 'dental' | 'aesthetic' | 'laser'
  const memberCount = (hasDental ? 1 : 0) + (hasAesthetic ? 1 : 0) + (hasLaser ? 1 : 0);
  const initialScope: ClinicScope = memberCount > 1 
    ? 'unified' 
    : (hasDental ? 'dental' : hasLaser ? 'laser' : 'aesthetic');
  const [detailScope, setDetailScope] = useState<ClinicScope>(initialScope);

 const [activeTab, setActiveTab] = useState<'ledger' | 'appointments' | 'basic' | 'treatments'>('ledger');
 const [isMergeModalOpen, setIsMergeModalOpen] = useState<boolean>(false);
 const [copiedText, setCopiedText] = useState<string | null>(null);

 // Soft Delete states
 const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
 const [deleteReason, setDeleteReason] = useState<string>('درخواست بیمار');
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

 const copyToClipboard = (text: string, label: string) => {
 navigator.clipboard.writeText(text);
 setCopiedText(label);
 setTimeout(() => setCopiedText(null), 2000);
 };

 const handleConfirmSoftDelete = async () => {
 if (!deleteReason) {
 alert('ثبت دلیل حذف الزامی است.');
 return;
 }
 setIsDeletingPatient(true);
 try {
 await softDeletePatient(currentPatient.id, deleteReason);
 alert('پرونده بیمار با موفقیت از فهرست فعال خارج و حذف گردید.');
 setIsDeleteModalOpen(false);
 onClose();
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
 setDraftDentalFile(dentalFileNum);
 setDraftAestheticFile(aestheticFileNum);
    setDraftLaserFile(laserFileNum);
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

    if (draftDentalFile.trim() !== dentalFileNum) {
      const val = validatePhysicalFileNumber(draftDentalFile, true);
      if (!val.isValid) {
        alert(`خطا در شماره پرونده دندانپزشکی: ${val.error}`);
        return;
      }
    }

    if (draftAestheticFile.trim() !== aestheticFileNum) {
      const val = validatePhysicalFileNumber(draftAestheticFile, true);
      if (!val.isValid) {
        alert(`خطا در شماره پرونده زیبایی: ${val.error}`);
        return;
      }
    }

    if (draftLaserFile.trim() !== laserFileNum) {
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
        dentalFile: dentalFileNum,
        aestheticFile: aestheticFileNum,
        laserFile: laserFileNum,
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

    setIsSavingPersonal(true);
    try {
      await patientsApi.updatePatient(currentPatient.id, {
        name: nameVal.normalized,
        mobile: mobileVal.normalized,
        nationalId: draftNationalId.trim() || undefined,
        birthDate: draftBirthDate.trim() || undefined,
        gender: (draftGender as any) || undefined,
        medicalNotes: draftMedicalNotes.trim() || undefined,
        emergencyContact: {
          name: draftEmergencyName.trim() || undefined,
          phone: draftEmergencyPhone.trim() || undefined,
          relation: draftEmergencyRelation.trim() || undefined
        }
      });

      if (draftDentalFile.trim() !== dentalFileNum) {
        const val = validatePhysicalFileNumber(draftDentalFile, true);
        await patientsApi.updatePhysicalFileNumber(currentPatient.id, 'dental', val.normalized || '');
      }

      if (draftAestheticFile.trim() !== aestheticFileNum) {
        const val = validatePhysicalFileNumber(draftAestheticFile, true);
        await patientsApi.updatePhysicalFileNumber(currentPatient.id, 'aesthetic', val.normalized || '');
      }

      if (draftLaserFile.trim() !== laserFileNum) {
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

 const totalSpent = patientTransactions.reduce((sum, t) => sum + (t.netCost || t.totalCost || 0), 0);
 const totalPaid = patientTransactions.reduce((sum, t) => sum + (t.paidAmount || 0), 0);

 return (
 <div className="min-h-screen bg-slate-100/90 font-vazirmatn text-slate-800 pb-16">
 
 {/* 1. Dedicated Clinic App Top Bar */}
 <header
 style={{
 backgroundColor: '#0f172a',
 borderBottom: '1px solid #1e293b'
 }}
 className="sticky top-0 z-30 px-4 md:px-8 py-3 text-white shadow-md flex items-center justify-between"
 >
 <div className="flex items-center gap-3">
 <div
 style={{
 background: 'linear-gradient(135deg, #4f46e5, #06b6d4)',
 color: '#ffffff'
 }}
 className="w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shadow-sm"
 >
 {currentPatient.name.charAt(0)}
 </div>
 <div>
 <div className="flex items-center gap-2">
 <span className="text-sm font-black text-white">{currentPatient.name}</span>
 <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded-md border border-slate-700">
 پرونده مستقل
 </span>
 </div>
 <p className="text-[11px] text-slate-400">
 سامانه هوشمند کلینیک متمرکز • تاریخ امروز: {formatJalaliDateDisplay(getTodayJalaliDate())}
 </p>
 </div>
 </div>

 <div className="flex items-center gap-2">
 <button
 onClick={() => window.print()}
 style={{ backgroundColor: '#1e293b', border: '1px solid #334155', color: '#e2e8f0' }}
 className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-slate-700 transition-colors cursor-pointer"
 title="چاپ پرونده بیمار"
 >
 <Printer className="w-3.5 h-3.5" />
 <span>چاپ پرونده</span>
 </button>

 <button
 onClick={onClose}
 style={{ backgroundColor: '#e11d48', color: '#ffffff' }}
 className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold hover:bg-rose-700 transition-colors cursor-pointer shadow-sm"
 title="بستن این تب"
 >
 <X className="w-3.5 h-3.5" />
 <span>بستن تب</span>
 </button>
 </div>
 </header>

 {/* Main Container */}
 <main className="max-w-6xl mx-auto px-4 md:px-8 pt-6 space-y-6">

 {saveSuccessMsg && (
 <div
 style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46' }}
 className="p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2 shadow-xs animate-in fade-in"
 >
 <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
 <span>{saveSuccessMsg}</span>
 </div>
 )}

 {/* 2. Hero Patient Identity & Status Card */}
 <div
 style={{
 background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
 border: '1px solid #334155',
 boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.2)'
 }}
 className="p-6 rounded-3xl text-white space-y-5"
 >
 <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
 
 {/* Patient Identity */}
 <div className="flex items-start sm:items-center gap-4">
 <div
 style={{
 background: 'linear-gradient(135deg, #6366f1 0%, #3b82f6 50%, #14b8a6 100%)',
 boxShadow: '0 4px 12px rgba(99, 102, 241, 0.4)'
 }}
 className="w-16 h-16 rounded-2xl flex items-center justify-center font-black text-2xl text-white shrink-0"
 >
 {currentPatient.name.charAt(0)}
 </div>

 <div className="space-y-1.5">
 <div className="flex items-center gap-2.5 flex-wrap">
 <h1 className="text-xl font-black text-white">{currentPatient.name}</h1>
 <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 ">
 ID: {currentPatient.id}
 </span>
 {currentPatient.gender && (
 <span className="text-[11px] px-2 py-0.5 rounded-md bg-indigo-950 text-indigo-300 border border-indigo-800/60 font-medium">
 {currentPatient.gender === 'female' ? 'خانم' : 'آقا'}
 </span>
 )}
 </div>

 {/* Contact & National ID Badges */}
 <div className="flex items-center gap-3 text-xs text-slate-300 flex-wrap">
 <button
 onClick={() => copyToClipboard(currentPatient.mobile, 'موبایل')}
 className="flex items-center gap-1.5 bg-slate-800/80 hover:bg-slate-700/80 px-2.5 py-1 rounded-lg border border-slate-700 transition-colors cursor-pointer"
 title="کلیک برای کپی شماره موبایل"
 >
 <Phone className="w-3.5 h-3.5 text-indigo-400" />
 <span className=" font-bold">{toFarsiDigits(currentPatient.mobile)}</span>
 <Copy className="w-3 h-3 text-slate-400" />
 </button>

 <div className="flex items-center gap-1 bg-slate-800/80 px-2.5 py-1 rounded-lg border border-slate-700">
 <span className="text-slate-400">کد ملی:</span>
 <span className=" font-bold">
 {currentPatient.nationalId ? toFarsiDigits(currentPatient.nationalId) : 'ثبت نشده'}
 </span>
 </div>

 {currentPatient.birthDate && (
 <div className="flex items-center gap-1 bg-slate-800/80 px-2.5 py-1 rounded-lg border border-slate-700">
 <span className="text-slate-400">متولد:</span>
 <span className="font-bold">{formatJalaliDateDisplay(currentPatient.birthDate)}</span>
 </div>
 )}

 {copiedText && (
 <span className="text-[11px] text-emerald-400 font-bold animate-pulse">
 {copiedText} کپی شد ✓
 </span>
 )}
 </div>
 </div>
 </div>

 {/* Practice File Numbers & Quick Actions */}
 <div className="flex flex-wrap items-center gap-2.5">
 {/* Dental File Badge */}
 {hasDental && (
 <div
 style={{ backgroundColor: 'rgba(13, 148, 136, 0.15)', border: '1px solid #0d9488' }}
 className="px-3 py-1.5 rounded-xl flex items-center gap-2"
 >
 <Stethoscope className="w-4 h-4 text-teal-400" />
 <div className="text-right">
 <span className="text-[10px] text-teal-300 block leading-tight">پرونده دندانپزشکی</span>
 <span className="text-xs font-black text-white ">
 {dentalFileNum ? toFarsiDigits(dentalFileNum) : 'بدون شماره'}
 </span>
 </div>
 </div>
 )}

 {/* Aesthetic File Badge */}
 {hasAesthetic && (
 <div
 style={{ backgroundColor: 'rgba(147, 51, 234, 0.15)', border: '1px solid #9333ea' }}
 className="px-3 py-1.5 rounded-xl flex items-center gap-2"
 >
 <Sparkles className="w-4 h-4 text-purple-400" />
 <div className="text-right">
 <span className="text-[10px] text-purple-300 block leading-tight">پرونده زیبایی</span>
 <span className="text-xs font-black text-white ">
 {aestheticFileNum ? toFarsiDigits(aestheticFileNum) : 'بدون شماره'}
 </span>
 </div>
 </div>
 )}

          {/* Laser File Badge */}
          {hasLaser && (
            <div
              style={{ backgroundColor: 'rgba(192, 38, 211, 0.15)', border: '1px solid #c026d3' }}
              className="px-3 py-1.5 rounded-xl flex items-center gap-2"
            >
              <Zap className="w-4 h-4 text-fuchsia-400" />
              <div className="text-right">
                <span className="text-[10px] text-fuchsia-300 block leading-tight">پرونده لیزر</span>
                <span className="text-xs font-black text-white">
                  {laserFileNum ? toFarsiDigits(laserFileNum) : 'بدون شماره'}
                </span>
              </div>
            </div>
          )}


 <button
 type="button"
 onClick={startEditingPersonal}
 style={{ backgroundColor: '#334155', border: '1px solid #475569', color: '#ffffff' }}
 className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold hover:bg-slate-600 transition-colors cursor-pointer shadow-xs"
 >
 <Edit2 className="w-3.5 h-3.5 text-indigo-300" />
 <span>ویرایش مشخصات</span>
 </button>
 </div>
 </div>

 {/* Medical Notes Banner (If any) */}
 {currentPatient.medicalNotes && (
 <div
 style={{
 backgroundColor: 'rgba(234, 88, 12, 0.15)',
 border: '1px solid #ea580c',
 color: '#fed7aa'
 }}
 className="p-3 rounded-2xl text-xs flex items-center gap-2 font-medium"
 >
 <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
 <span>
 <strong>هشدارهای بالینی / یادداشت پزشکی:</strong> {currentPatient.medicalNotes}
 </span>
 </div>
 )}
 </div>

 {/* 3. Financial & Operational Summary Metric Cards */}
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
 
 {/* Card 1: Balance / Debt */}
 <div
 style={
 currentPatient.balance < 0
 ? { backgroundColor: '#fff1f2', border: '1.5px solid #fecdd3' }
 : currentPatient.balance > 0
 ? { backgroundColor: '#f0fdf4', border: '1.5px solid #bbf7d0' }
 : { backgroundColor: '#ffffff', border: '1.5px solid #e2e8f0' }
 }
 className="p-4 rounded-2xl shadow-2xs space-y-2"
 >
 <div className="flex items-center justify-between">
 <span className="text-xs font-bold text-slate-600">تراز مالی بیمار</span>
 <Wallet className="w-4 h-4 text-slate-500" />
 </div>
 <div className="text-lg font-black">
 {currentPatient.balance < 0 ? (
 <span className="text-rose-700">
 {formatCurrency(Math.abs(currentPatient.balance))} بدهکار
 </span>
 ) : currentPatient.balance > 0 ? (
 <span className="text-emerald-700">
 {formatCurrency(currentPatient.balance)} بستانکار
 </span>
 ) : (
 <span className="text-slate-700">تسویه کامل (۰ تومان)</span>
 )}
 </div>
 <span className="text-[10px] text-slate-500 block">مانده کل حساب نزد کلینیک</span>
 </div>

 {/* Card 2: Total Spent */}
 <div
 style={{ backgroundColor: '#ffffff', border: '1.5px solid #e2e8f0' }}
 className="p-4 rounded-2xl shadow-2xs space-y-2"
 >
 <div className="flex items-center justify-between">
 <span className="text-xs font-bold text-slate-600">مجموع خدمات دریافتی</span>
 <CreditCard className="w-4 h-4 text-indigo-600" />
 </div>
 <div className="text-lg font-black text-slate-800">
 {formatCurrency(totalSpent)}
 </div>
 <span className="text-[10px] text-slate-500 block">
 در {toFarsiDigits(patientTransactions.length)} فاکتور خدمت
 </span>
 </div>

 {/* Card 3: Total Paid */}
 <div
 style={{ backgroundColor: '#ffffff', border: '1.5px solid #e2e8f0' }}
 className="p-4 rounded-2xl shadow-2xs space-y-2"
 >
 <div className="flex items-center justify-between">
 <span className="text-xs font-bold text-slate-600">کل مبالغ پرداختی</span>
 <CheckCircle2 className="w-4 h-4 text-emerald-600" />
 </div>
 <div className="text-lg font-black text-emerald-700">
 {formatCurrency(totalPaid)}
 </div>
 <span className="text-[10px] text-slate-500 block">رسیدهای قطعی دریافت شده</span>
 </div>

 {/* Card 4: Appointments Count */}
 <div
 style={{ backgroundColor: '#ffffff', border: '1.5px solid #e2e8f0' }}
 className="p-4 rounded-2xl shadow-2xs space-y-2"
 >
 <div className="flex items-center justify-between">
 <span className="text-xs font-bold text-slate-600">تعداد نوبت‌ها و مراجعات</span>
 <CalendarDays className="w-4 h-4 text-purple-600" />
 </div>
 <div className="text-lg font-black text-slate-800">
 {toFarsiDigits(patientAppointments.length)}
 <span className="text-xs font-medium text-slate-500 mr-1">نوبت</span>
 </div>
 <span className="text-[10px] text-slate-500 block">
 {toFarsiDigits(patientAppointments.filter(a => a.status === 'completed').length)} انجام شده
 </span>
 </div>

 </div>

 {/* 4. Action Buttons Toolbar */}
 <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
 
 {/* Scope Filter Switcher */}
 <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
 {memberCount > 1 && (
 <button
 type="button"
 onClick={() => setDetailScope('unified')}
 style={detailScope === 'unified' ? { backgroundColor: '#0f172a', color: '#ffffff' } : { color: '#475569' }}
 className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
 >
 کل سوابق (مشترک)
 </button>
 )}
 {hasDental && (
 <button
 type="button"
 onClick={() => setDetailScope('dental')}
 style={detailScope === 'dental' ? { backgroundColor: '#0d9488', color: '#ffffff' } : { color: '#475569' }}
 className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
 >
 <Stethoscope className="w-3.5 h-3.5" />
 <span>دندانپزشکی</span>
 </button>
 )}
 {hasAesthetic && (
 <button
 type="button"
 onClick={() => setDetailScope('aesthetic')}
 style={detailScope === 'aesthetic' ? { backgroundColor: '#9333ea', color: '#ffffff' } : { color: '#475569' }}
 className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
 >
 <Sparkles className="w-3.5 h-3.5" />
 <span>پوست و زیبایی</span>
 </button>
 )}
 {hasLaser && (
 <button
 type="button"
 onClick={() => setDetailScope('laser')}
 style={detailScope === 'laser' ? { backgroundColor: '#c026d3', color: '#ffffff' } : { color: '#475569' }}
 className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
 >
 <Zap className="w-3.5 h-3.5" />
 <span>لیزر</span>
 </button>
 )}
 </div>

 {/* Quick Actions */}
 <div className="flex items-center gap-2 flex-wrap">
 <button
 onClick={() => openNewAppointment({ patient: currentPatient })}
 style={{ backgroundColor: '#4f46e5', color: '#ffffff' }}
 className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors cursor-pointer shadow-xs"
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
 style={{ backgroundColor: '#059669', color: '#ffffff' }}
 className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold hover:bg-emerald-700 transition-colors cursor-pointer shadow-xs"
 >
 <CreditCard className="w-4 h-4" />
 <span>تسویه بدهی ({formatCurrency(Math.abs(currentPatient.balance))})</span>
 </button>
 )}

 <button
 type="button"
 onClick={() => setIsMergeModalOpen(true)}
 style={{ backgroundColor: '#fef3c7', border: '1px solid #fde68a', color: '#92400e' }}
 className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold hover:bg-amber-100 transition-colors cursor-pointer"
 >
 <GitMerge className="w-3.5 h-3.5 text-amber-700" />
 <span>ادغام پرونده</span>
 </button>

 <button
 type="button"
 onClick={() => setIsDeleteModalOpen(true)}
 style={{ backgroundColor: '#ffe4e6', border: '1px solid #fecdd3', color: '#9f1239' }}
 className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold hover:bg-rose-100 transition-colors cursor-pointer"
 >
 <Trash2 className="w-3.5 h-3.5 text-rose-700" />
 <span>حذف</span>
 </button>
 </div>

 </div>

 {/* 5. Personal Info Inline Editor Modal / Drawer */}
 {isEditingPersonal && (
 <div
 style={{
 backgroundColor: '#ffffff',
 border: '2px solid #6366f1',
 boxShadow: '0 10px 25px -5px rgba(99, 102, 241, 0.2)'
 }}
 className="p-6 rounded-3xl space-y-4 animate-in fade-in"
 >
 <div className="flex items-center justify-between border-b border-slate-100 pb-3">
 <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
 <Edit2 className="w-4 h-4 text-indigo-600" />
 <span>ویرایش اطلاعات و پرونده‌های فیزیکی بیمار</span>
 </h3>
 <button
 onClick={cancelEditingPersonal}
 className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
 >
 انصراف ✕
 </button>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
 <div>
 <label className="block font-bold text-slate-700 mb-1">نام و نام خانوادگی:</label>
 <input
 type="text"
 value={draftName}
 onChange={(e) => setDraftName(e.target.value)}
 className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:border-indigo-500 focus:outline-hidden"
 />
 </div>

 <div>
 <label className="block font-bold text-slate-700 mb-1">شماره موبایل:</label>
 <input
 type="text"
 value={draftMobile}
 onChange={(e) => setDraftMobile(e.target.value)}
 className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:border-indigo-500 focus:outline-hidden"
 />
 </div>

 <div>
 <label className="block font-bold text-slate-700 mb-1">کد ملی:</label>
 <input
 type="text"
 value={draftNationalId}
 onChange={(e) => setDraftNationalId(e.target.value)}
 className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:border-indigo-500 focus:outline-hidden"
 />
 </div>

 <div>
 <label className="block font-bold text-slate-700 mb-1">تاریخ تولد (شمسی مثل 1370/05/12):</label>
 <input
 type="text"
 value={draftBirthDate}
 onChange={(e) => setDraftBirthDate(e.target.value)}
 className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:border-indigo-500 focus:outline-hidden"
 />
 </div>

 <div>
 <label className="block font-bold text-slate-700 mb-1">جنسیت:</label>
 <select
 value={draftGender}
 onChange={(e) => setDraftGender(e.target.value as any)}
 className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:border-indigo-500 focus:outline-hidden"
 >
 <option value="">نامشخص</option>
 <option value="female">خانم</option>
 <option value="male">آقا</option>
 </select>
 </div>

                <div>
                  <label className="block font-bold text-teal-800 mb-1">شماره پرونده فیزیکی دندانپزشکی:</label>
                  <input
                    type="text"
                    value={draftDentalFile}
                    onChange={(e) => setDraftDentalFile(e.target.value)}
                    placeholder="اختیاری - شماره پرونده دندانپزشکی..."
                    className="w-full px-3 py-2 border border-teal-300 bg-teal-50/50 rounded-xl font-bold text-teal-900 focus:border-teal-600 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-purple-800 mb-1">شماره پرونده فیزیکی زیبایی:</label>
                  <input
                    type="text"
                    value={draftAestheticFile}
                    onChange={(e) => setDraftAestheticFile(e.target.value)}
                    placeholder="اختیاری - شماره پرونده زیبایی..."
                    className="w-full px-3 py-2 border border-purple-300 bg-purple-50/50 rounded-xl font-bold text-purple-900 focus:border-purple-600 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-fuchsia-800 mb-1">شماره پرونده فیزیکی لیزر:</label>
                  <input
                    type="text"
                    value={draftLaserFile}
                    onChange={(e) => setDraftLaserFile(e.target.value)}
                    placeholder="اختیاری - شماره پرونده لیزر..."
                    className="w-full px-3 py-2 border border-fuchsia-300 bg-fuchsia-50/50 rounded-xl font-bold text-fuchsia-900 focus:border-fuchsia-600 focus:outline-hidden"
                  />
                </div>

 <div className="sm:col-span-2 lg:col-span-3">
 <label className="block font-bold text-slate-700 mb-1">هشدارهای پزشکی و بالینی:</label>
 <input
 type="text"
 value={draftMedicalNotes}
 onChange={(e) => setDraftMedicalNotes(e.target.value)}
 placeholder="حساسیت به لیدوکائین، فشار خون، بیماری زمینه‌ای و..."
 className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:border-indigo-500 focus:outline-hidden"
 />
 </div>
 </div>

 <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
 <button
 type="button"
 onClick={cancelEditingPersonal}
 className="px-4 py-2 bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
 >
 انصراف
 </button>
 <button
 type="button"
 onClick={saveEditingPersonal}
 disabled={isSavingPersonal}
 style={{ backgroundColor: '#4f46e5', color: '#ffffff' }}
 className="px-5 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
 >
 {isSavingPersonal ? 'در حال ذخیره...' : 'ذخیره تغییرات'}
 </button>
 </div>
 </div>
 )}

 {/* 6. Tabs Content Area */}
 <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
 
 {/* Tab Selector Buttons */}
 <div className="flex items-center border-b border-slate-200 bg-slate-50/80 px-4 pt-3 gap-2 overflow-x-auto">
 {[
 { id: 'ledger', label: 'دفترچه مالی و فاکتورها', icon: CreditCard, count: patientTransactions.length },
 { id: 'appointments', label: 'سوابق نوبت‌ها و مراجعات', icon: CalendarDays, count: patientAppointments.length },
 { id: 'basic', label: 'اطلاعات کامل پرونده', icon: User },
 { id: 'treatments', label: 'طرح درمان و خدمات انجام‌شده', icon: Stethoscope }
 ].map((t) => {
 const Icon = t.icon;
 const isActive = activeTab === t.id;
 return (
 <button
 key={t.id}
 type="button"
 onClick={() => setActiveTab(t.id as any)}
 style={
 isActive
 ? {
 backgroundColor: '#ffffff',
 borderTop: '2px solid #4f46e5',
 color: '#4f46e5',
 borderRight: '1px solid #e2e8f0',
 borderLeft: '1px solid #e2e8f0'
 }
 : { color: '#64748b' }
 }
 className="flex items-center gap-2 px-4 py-3 rounded-t-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
 >
 <Icon className="w-4 h-4" />
 <span>{t.label}</span>
 {t.count !== undefined && (
 <span
 style={
 isActive
 ? { backgroundColor: '#e0e7ff', color: '#4338ca' }
 : { backgroundColor: '#e2e8f0', color: '#475569' }
 }
 className="px-2 py-0.5 rounded-full text-[10px] "
 >
 {toFarsiDigits(t.count)}
 </span>
 )}
 </button>
 );
 })}
 </div>

 {/* TAB 1: LEDGER */}
 {activeTab === 'ledger' && (
 <div className="p-6 space-y-4">
 {patientTransactions.length === 0 ? (
 <div className="text-center py-12 text-slate-400 space-y-2">
 <CreditCard className="w-10 h-10 mx-auto text-slate-300" />
 <p className="text-xs font-bold">هیچ تراکنش مالی برای این بیمار ثبت نشده است.</p>
 </div>
 ) : (
 <div className="overflow-x-auto rounded-2xl border border-slate-200">
 <table className="w-full text-right text-xs">
 <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
 <tr>
 <th className="p-3">تاریخ</th>
 <th className="p-3">شرح خدمت / پرداخت</th>
 <th className="p-3">حوزه مطب</th>
 <th className="p-3">مبلغ کل</th>
 <th className="p-3">دریافتی</th>
 <th className="p-3">مانده بدهی</th>
 <th className="p-3">روش پرداخت / حساب</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100">
 {patientTransactions.map((trx) => (
 <tr key={trx.id} className="hover:bg-slate-50/60 transition-colors">
 <td className="p-3 font-medium text-slate-700">
 {formatJalaliDateDisplay(trx.date)}
 </td>
 <td className="p-3 font-bold text-slate-800">
 {trx.serviceName || (trx as any).debtService || (trx.trxType === 'payment' ? 'دریافت وجه' : 'خدمت بالینی')}
 </td>
 <td className="p-3">
 <span
 style={
                        trx.practice === 'dental'
                          ? { backgroundColor: '#ccfbf1', color: '#0f766e' }
                          : trx.practice === 'laser'
                          ? { backgroundColor: '#fdf4ff', color: '#a21caf' }
                          : { backgroundColor: '#f3e8ff', color: '#7e22ce' }
                      }
 className="px-2 py-0.5 rounded-md text-[10px] font-bold"
 >
 {trx.practice === 'dental' ? 'دندانپزشکی' : trx.practice === 'laser' ? 'لیزر' : 'زیبایی'}
 </span>
 </td>
 <td className="p-3 font-bold text-slate-700">
 {formatCurrency(trx.netCost || trx.totalCost || 0)}
 </td>
 <td className="p-3 font-bold text-emerald-700">
 {formatCurrency(trx.paidAmount || 0)}
 </td>
 <td className="p-3 font-black">
 {(trx.currentRemainingDebt || trx.remainingDebt || 0) > 0 ? (
 <span className="text-rose-600">
 {formatCurrency(trx.currentRemainingDebt || trx.remainingDebt || 0)}
 </span>
 ) : (
 <span className="text-slate-400">۰</span>
 )}
 </td>
 <td className="p-3 text-slate-600 text-[11px]">
 {trx.posAccount ? (
   <span className="font-semibold text-slate-800">{trx.posAccount}</span>
 ) : (
   <span>
     {trx.paymentMethod === 'cash'
       ? 'نقد'
       : trx.paymentMethod === 'card_transfer'
       ? 'کارت به کارت'
       : trx.paymentMethod === 'pos_laser'
       ? 'کارتخوان لیزر'
       : trx.paymentMethod === 'pos_aesthetic'
       ? 'کارتخوان زیبایی'
       : trx.paymentMethod === 'pos_dental'
       ? 'کارتخوان دندانپزشکی'
       : 'کارتخوان'}
   </span>
 )}
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 )}
 </div>
 )}

 {/* TAB 2: APPOINTMENTS */}
 {activeTab === 'appointments' && (
 <div className="p-6 space-y-4">
 {patientAppointments.length === 0 ? (
 <div className="text-center py-12 text-slate-400 space-y-2">
 <CalendarDays className="w-10 h-10 mx-auto text-slate-300" />
 <p className="text-xs font-bold">هیچ نوبتی برای این بیمار ثبت نشده است.</p>
 </div>
 ) : (
 <div className="space-y-3">
 {patientAppointments.map((apt) => (
 <div
 key={apt.id}
 style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
 className="p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-slate-300 transition-colors"
 >
 <div className="flex items-center gap-3">
 <div
 style={
                          apt.practice === 'dental'
                            ? { backgroundColor: '#ccfbf1', color: '#0f766e' }
                            : apt.practice === 'laser'
                            ? { backgroundColor: '#fdf4ff', color: '#a21caf' }
                            : { backgroundColor: '#f3e8ff', color: '#7e22ce' }
                        }
 className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs shrink-0"
 >
 {apt.practice === 'dental' ? (
                          <Stethoscope className="w-5 h-5" />
                        ) : apt.practice === 'laser' ? (
                          <Zap className="w-5 h-5" />
                        ) : (
                          <Sparkles className="w-5 h-5" />
                        )}
 </div>
 <div>
 <div className="flex items-center gap-2">
 <span className="text-xs font-black text-slate-800">
 {apt.serviceName || 'نوبت عمومی'}
 </span>
 <span
 style={
 apt.status === 'completed'
 ? { backgroundColor: '#dcfce7', color: '#15803d' }
 : apt.status === 'canceled'
 ? { backgroundColor: '#ffe4e6', color: '#be123c' }
 : { backgroundColor: '#e0e7ff', color: '#4338ca' }
 }
 className="px-2 py-0.5 rounded-md text-[10px] font-bold"
 >
 {apt.status === 'completed' ? 'انجام شده' : apt.status === 'canceled' ? 'لغو شده' : 'رزرو فعال'}
 </span>
 </div>
 <p className="text-[11px] text-slate-500 mt-0.5">
 پزشک: {apt.doctorName || 'تعیین نشده'} • تاریخ: {formatJalaliDateDisplay(apt.date)} • ساعت: {toFarsiDigits(apt.timeSlot || '')}
 </p>
 </div>
 </div>

 <div className="text-left text-xs font-bold text-slate-600">
 {toFarsiDigits(apt.timeSlot || '')}
 </div>
 </div>
 ))}
 </div>
 )}
 </div>
 )}

 {/* TAB 3: BASIC INFO */}
 {activeTab === 'basic' && (
 <div className="p-6 space-y-6">
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
 
 <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
 <h4 className="font-bold text-slate-800 flex items-center gap-1.5 border-b border-slate-200 pb-2">
 <User className="w-4 h-4 text-indigo-600" />
 <span>مشخصات فردی و شناسنامه‌ای</span>
 </h4>
 <div className="space-y-2 text-slate-600">
 <div className="flex justify-between"><span className="text-slate-400">نام کامل:</span><span className="font-bold text-slate-800">{currentPatient.name}</span></div>
 <div className="flex justify-between"><span className="text-slate-400">کد ملی:</span><span className=" font-bold text-slate-800">{currentPatient.nationalId || 'ثبت نشده'}</span></div>
 <div className="flex justify-between"><span className="text-slate-400">شماره موبایل:</span><span className=" font-bold text-slate-800">{toFarsiDigits(currentPatient.mobile)}</span></div>
 <div className="flex justify-between"><span className="text-slate-400">تاریخ تولد:</span><span className="font-bold text-slate-800">{currentPatient.birthDate ? formatJalaliDateDisplay(currentPatient.birthDate) : 'ثبت نشده'}</span></div>
 <div className="flex justify-between"><span className="text-slate-400">جنسیت:</span><span className="font-bold text-slate-800">{currentPatient.gender === 'female' ? 'خانم' : currentPatient.gender === 'male' ? 'آقا' : 'نامشخص'}</span></div>
 </div>
 </div>

 <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
 <h4 className="font-bold text-slate-800 flex items-center gap-1.5 border-b border-slate-200 pb-2">
 <Phone className="w-4 h-4 text-emerald-600" />
 <span>تماس اضطراری و پرونده فیزیکی</span>
 </h4>
 <div className="space-y-2 text-slate-600">
 <div className="flex justify-between"><span className="text-slate-400">نام تماس اضطراری:</span><span className="font-bold text-slate-800">{currentPatient.emergencyContact?.name || 'ثبت نشده'}</span></div>
 <div className="flex justify-between"><span className="text-slate-400">شماره تماس اضطراری:</span><span className=" font-bold text-slate-800">{currentPatient.emergencyContact?.phone || 'ثبت نشده'}</span></div>
 <div className="flex justify-between"><span className="text-slate-400">نسبت:</span><span className="font-bold text-slate-800">{currentPatient.emergencyContact?.relation || 'ثبت نشده'}</span></div>
 <div className="flex justify-between"><span className="text-slate-400">پرونده فیزیکی دندانپزشکی:</span><span className=" font-bold text-teal-700">{dentalFileNum || 'ندارد'}</span></div>
 <div className="flex justify-between"><span className="text-slate-400">پرونده فیزیکی زیبایی:</span><span className=" font-bold text-purple-700">{aestheticFileNum || 'ندارد'}</span></div>

                <div className="flex justify-between"><span className="text-slate-400">پرونده فیزیکی لیزر:</span><span className="font-bold text-fuchsia-700">{laserFileNum ? toFarsiDigits(laserFileNum) : 'ندارد'}</span></div>

 </div>
 </div>

 </div>
 </div>
 )}

 {/* TAB 4: TREATMENTS */}
 {activeTab === 'treatments' && (
 <div className="p-6 space-y-4">
 <div className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-200">
 <h4 className="font-bold text-slate-800 mb-2 flex items-center gap-1.5">
 <Stethoscope className="w-4 h-4 text-teal-600" />
 <span>طرح درمان و خلاصه خدمات ثبت‌شده</span>
 </h4>
 {patientTransactions.filter(t => t.trxType === 'service').length === 0 ? (
 <p className="text-slate-400">هیچ خدمت درمانی ثبت نشده است.</p>
 ) : (
 <div className="divide-y divide-slate-200">
 {patientTransactions.filter(t => t.trxType === 'service').map(s => (
 <div key={s.id} className="py-2.5 flex items-center justify-between">
 <div>
 <p className="font-bold text-slate-800">{s.serviceName || (s as any).debtService}</p>
 <p className="text-[11px] text-slate-400">تاریخ: {formatJalaliDateDisplay(s.date)}</p>
 </div>
 <span className=" font-bold text-slate-700">
 {formatCurrency(s.netCost || s.totalCost || 0)}
 </span>
 </div>
 ))}
 </div>
 )}
 </div>
 </div>
 )}

 </div>

 </main>

 {/* Modals for Standalone Profile */}
 {isMergeModalOpen && (
 <MergePatientModal
 currentPatient={currentPatient}
 isOpen={isMergeModalOpen}
 onClose={() => setIsMergeModalOpen(false)}
 onSuccess={() => {
 setIsMergeModalOpen(false);
 refreshPatients();
 }}
 />
 )}

 {/* Delete Patient Confirmation Modal */}
 {isDeleteModalOpen && (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
 <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 border border-rose-100">
 <div className="flex items-center gap-3 text-rose-600">
 <Trash2 className="w-6 h-6 shrink-0" />
 <h3 className="text-base font-black">حذف پرونده بیمار</h3>
 </div>
 <p className="text-xs text-slate-600 leading-relaxed">
 آیا از حذف پرونده <strong>{currentPatient.name}</strong> اطمینان دارید؟ پرونده به فهرست بیماران حذفی منتقل می‌شود.
 </p>
 <div>
 <label className="block text-xs font-bold text-slate-700 mb-1">دلیل حذف:</label>
 <select
 value={deleteReason}
 onChange={(e) => setDeleteReason(e.target.value)}
 className="w-full text-xs p-2.5 border border-slate-300 rounded-xl"
 >
 <option value="درخواست بیمار">درخواست بیمار</option>
 <option value="پرونده تکراری یا اشتباه">پرونده تکراری یا اشتباه</option>
 <option value="عدم مراجعه طولانی‌مدت">عدم مراجعه طولانی‌مدت</option>
 <option value="سایر موارد">سایر موارد</option>
 </select>
 </div>
 <div className="flex items-center justify-end gap-2 pt-2">
 <button
 type="button"
 onClick={() => setIsDeleteModalOpen(false)}
 className="px-4 py-2 bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
 >
 انصراف
 </button>
 <button
 type="button"
 onClick={handleConfirmSoftDelete}
 disabled={isDeletingPatient}
 style={{ backgroundColor: '#e11d48', color: '#ffffff' }}
 className="px-5 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
 >
 {isDeletingPatient ? 'در حال حذف...' : 'تأیید و حذف پرونده'}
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
