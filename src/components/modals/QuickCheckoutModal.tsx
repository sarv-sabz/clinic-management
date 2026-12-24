import React, { useState, useEffect } from 'react';
import { useClinic, PRACTICE_PAYMENT_ACCOUNTS, getPatientFileNumberDisplay, getPhysicalFileNumber, getSuggestedNextFileNumber, getPracticeMaxFileNumber } from '../../context/ClinicContext';
import { patientsApi } from '../../services/api';
import { formatCurrency, toFarsiDigits, toEnglishDigits, getTodayJalaliDate, getJalaliDateOffset, formatJalaliDateDisplay } from '../../utils/persianUtils';
import { X, CalendarPlus, CreditCard, Trash2, FolderPlus, Plus } from 'lucide-react';
import { JalaliDatePicker } from '../common/JalaliDatePicker';
import { TimeSlotPicker } from '../common/TimeSlotPicker';
import { SearchableServiceSelect } from '../common/SearchableServiceSelect';
import { MoneyInput } from '../common/MoneyInput';
import { SubmitButton } from '../common/SubmitButton';

export const QuickCheckoutModal: React.FC = () => {
  const {
    isQuickCheckoutOpen,
    setIsQuickCheckoutOpen,
    selectedAppointmentForCheckout,
    services,
    doctors,
    appointments,
    patients,
    deposits,
    recordCheckout,
    addAppointment,
    checkAppointmentConflict,
    getPracticePaymentAccounts
  } = useClinic();

  const apt = selectedAppointmentForCheckout;

  // Filter services strictly by Appointment -> Doctor -> Practice
  const currentDoctor = apt ? doctors.find(d => d.id === apt.doctorId) : undefined;
  const targetPractice = currentDoctor ? currentDoctor.practice : (apt?.practice || 'aesthetic');
  const validServices = services.filter(s => s.active !== false && s.practice === targetPractice);
  const availableAccounts = getPracticePaymentAccounts(targetPractice);

  interface SelectedServiceEntry {
    id: string;
    serviceId: string;
    name: string;
    cost: number;
    duration?: number;
    defaultPaymentTermDays?: number;
  }

  interface PaymentMethodEntry {
    id: string;
    posAccount: string;
    amount: number;
  }

  const [selectedServices, setSelectedServices] = useState<SelectedServiceEntry[]>([]);
  const [paymentEntries, setPaymentEntries] = useState<PaymentMethodEntry[]>([]);
  const [debtDueDate, setDebtDueDate] = useState<string>(getJalaliDateOffset(getTodayJalaliDate(), 10));
  const [notes, setNotes] = useState<string>('');
  const [applyDeposit, setApplyDeposit] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Active deposit lookup
  const activeDeposit = deposits.find(
    d => d.patientId === apt?.patientId &&
         d.practice === targetPractice &&
         (d.status === 'active' || d.status === 'partially_allocated' || d.status === 'partially_applied') &&
         d.remainingAmount > 0
  );

  // Follow-up Visit States
  const [isFollowUpVisitEnabled, setIsFollowUpVisitEnabled] = useState<boolean>(false);
  const [nextVisitDate, setNextVisitDate] = useState<string>(getJalaliDateOffset(getTodayJalaliDate(), 14));
  const [nextVisitTimeSlot, setNextVisitTimeSlot] = useState<string>('۱۰:۰۰');
  const [nextVisitDoctorId, setNextVisitDoctorId] = useState<string>('');
  const [nextVisitServiceId, setNextVisitServiceId] = useState<string>('');
  const [nextVisitError, setNextVisitError] = useState<string>('');

  // Physical File Allocation States (Optional)
  const currentPatient = apt ? patients.find(p => p.id === apt.patientId) : undefined;
  const existingPhysicalFileNumber = getPhysicalFileNumber(currentPatient, targetPractice);
  const hasPhysicalFile = Boolean(existingPhysicalFileNumber && existingPhysicalFileNumber.trim());

  const [shouldAssignFileNumber, setShouldAssignFileNumber] = useState<boolean>(false);
  const [assignedFileNumber, setAssignedFileNumber] = useState<string>('');
  const [maxFileNumber, setMaxFileNumber] = useState<string>('');
  const [suggestedNextFileNumber, setSuggestedNextFileNumber] = useState<string>('');
  const [fileNumberError, setFileNumberError] = useState<string>('');

  const practiceLabel = targetPractice === 'dental'
    ? 'مطب دندانپزشکی'
    : targetPractice === 'laser'
    ? 'بخش لیزر'
    : 'مطب زیبایی';

  useEffect(() => {
    if (isQuickCheckoutOpen && apt) {
      const doc = doctors.find(d => d.id === apt.doctorId);
      const scope = doc ? doc.practice : apt.practice;
      const valid = services.filter(s => s.active !== false && s.practice === scope);

      const matchedService = valid.find(s => s.id === apt.serviceId);
      if (matchedService) {
        setSelectedServices([{
          id: `srv-${matchedService.id}-${Date.now()}`,
          serviceId: matchedService.id,
          name: matchedService.name,
          cost: 0,
          duration: matchedService.duration,
          defaultPaymentTermDays: matchedService.defaultPaymentTermDays
        }]);
        const termDays = matchedService.defaultPaymentTermDays && matchedService.defaultPaymentTermDays > 0 ? matchedService.defaultPaymentTermDays : 10;
        setDebtDueDate(getJalaliDateOffset(getTodayJalaliDate(), termDays));
      } else {
        setSelectedServices([]);
        setDebtDueDate(getJalaliDateOffset(getTodayJalaliDate(), 10));
      }

      const accounts = getPracticePaymentAccounts(scope);
      const initialAccount = accounts[0] || (PRACTICE_PAYMENT_ACCOUNTS[scope] || PRACTICE_PAYMENT_ACCOUNTS.aesthetic)[0] || 'کارتخوان';
      setPaymentEntries([
        { id: `pay-${Date.now()}-1`, posAccount: initialAccount, amount: 0 }
      ]);
      // Check for active deposit
      const foundDeposit = deposits.find(
        d => d.patientId === apt.patientId &&
             d.practice === scope &&
             (d.status === 'active' || d.status === 'partially_allocated' || d.status === 'partially_applied') &&
             d.remainingAmount > 0
      );
      if (foundDeposit) {
        setApplyDeposit(true);
      } else {
        setApplyDeposit(false);
      }

      // Always reset temporary follow-up / next visit states on open/appointment change
      setIsFollowUpVisitEnabled(false);
      setNextVisitDate(getJalaliDateOffset(getTodayJalaliDate(), 14));
      setNextVisitTimeSlot('۱۰:۰۰');
      setNextVisitDoctorId(apt.doctorId);
      setNextVisitServiceId('');
      setNextVisitError('');

      // Reset physical file number states
      setShouldAssignFileNumber(false);
      setAssignedFileNumber('');
      setFileNumberError('');

      const localMax = getPracticeMaxFileNumber(patients, scope);
      const localNext = getSuggestedNextFileNumber(patients, scope);
      setMaxFileNumber(localMax);
      setSuggestedNextFileNumber(localNext);

      patientsApi.getNextFileNumber(scope).then(res => {
        if (res?.maxFileNumber) setMaxFileNumber(res.maxFileNumber);
        if (res?.nextFileNumber) setSuggestedNextFileNumber(res.nextFileNumber);
      }).catch(err => {
        console.warn('Failed to fetch next file number from server:', err);
      });
    }
  }, [isQuickCheckoutOpen, apt, services, doctors, deposits, patients]);

  if (!isQuickCheckoutOpen || !apt) return null;

  const handleAddService = (srvId: string) => {
    if (!srvId) return;
    const srv = validServices.find(s => s.id === srvId);
    if (!srv) return;
    if (selectedServices.some(s => s.serviceId === srvId)) return;

    setSelectedServices(prev => [
      ...prev,
      {
        id: `srv-${srv.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        serviceId: srv.id,
        name: srv.name,
        cost: 0,
        duration: srv.duration,
        defaultPaymentTermDays: srv.defaultPaymentTermDays
      }
    ]);

    if (srv.defaultPaymentTermDays && srv.defaultPaymentTermDays > 0) {
      setDebtDueDate(getJalaliDateOffset(getTodayJalaliDate(), srv.defaultPaymentTermDays));
    }
  };

  const handleUpdateServiceCost = (itemId: string, newCost: number) => {
    setSelectedServices(prev => {
      const updated = prev.map(s => s.id === itemId ? { ...s, cost: newCost } : s);
      const newTotal = updated.reduce((sum, s) => sum + s.cost, 0);
      const deduction = (applyDeposit && activeDeposit) ? Math.min(activeDeposit.remainingAmount, newTotal) : 0;
      const payable = Math.max(0, newTotal - deduction);
      setPaymentEntries(prevEntries => {
        if (prevEntries.length <= 1) {
          const acc = prevEntries[0]?.posAccount || availableAccounts[0] || 'کارتخوان';
          return [{ id: prevEntries[0]?.id || `pay-${Date.now()}`, posAccount: acc, amount: payable }];
        }
        return prevEntries;
      });
      return updated;
    });
  };

  const handleRemoveService = (itemId: string) => {
    setSelectedServices(prev => {
      const updated = prev.filter(s => s.id !== itemId);
      const newTotal = updated.reduce((sum, s) => sum + s.cost, 0);
      const deduction = (applyDeposit && activeDeposit) ? Math.min(activeDeposit.remainingAmount, newTotal) : 0;
      const payable = Math.max(0, newTotal - deduction);
      setPaymentEntries(prevEntries => {
        if (prevEntries.length <= 1) {
          const acc = prevEntries[0]?.posAccount || availableAccounts[0] || 'کارتخوان';
          return [{ id: prevEntries[0]?.id || `pay-${Date.now()}`, posAccount: acc, amount: payable }];
        }
        return prevEntries;
      });
      return updated;
    });
  };

  const handleNextVisitChange = (newDate: string, newSlot: string, srvId?: string, docIdOverride?: string) => {
    setNextVisitDate(newDate);
    setNextVisitTimeSlot(newSlot);
    if (srvId !== undefined) {
      setNextVisitServiceId(srvId);
    }

    if (isFollowUpVisitEnabled) {
      const targetDocId = docIdOverride || nextVisitDoctorId || apt?.doctorId || '';
      const isConflict = checkAppointmentConflict(newDate, newSlot, targetDocId);
      if (isConflict) {
        setNextVisitError('⚠️ ظرفیت این بازه زمانی در این مطب تکمیل شده است.');
      } else {
        setNextVisitError('');
      }
    }
  };

  const handleFileNumberChange = (val: string) => {
    setAssignedFileNumber(val);
    const trimmed = toEnglishDigits(val).trim();
    if (!trimmed) {
      setFileNumberError('لطفاً شماره پرونده را وارد کنید یا گزینه تخصیص را غیرفعال کنید.');
      return;
    }
    const isConflict = patients.some(p => {
      if (p.id === currentPatient?.id) return false;
      const mem = p.memberships?.find(m => m.practice === targetPractice);
      return mem?.physicalFileNumber && toEnglishDigits(mem.physicalFileNumber).trim() === trimmed;
    });
    if (isConflict) {
      setFileNumberError(`⚠️ شماره پرونده ${toFarsiDigits(trimmed)} قبلاً در این مطب به بیمار دیگری اختصاص یافته است.`);
    } else {
      setFileNumberError('');
    }
  };

  const totalCost = selectedServices.reduce((sum, s) => sum + s.cost, 0);
  const depositDeduction = (applyDeposit && activeDeposit) ? Math.min(activeDeposit.remainingAmount, totalCost) : 0;
  const payableAfterDeposit = Math.max(0, totalCost - depositDeduction);
  const totalPaidAmount = paymentEntries.reduce((sum, p) => sum + p.amount, 0);
  const remainingDebt = Math.max(0, payableAfterDeposit - totalPaidAmount);
  const isOverpaid = totalPaidAmount > payableAfterDeposit;

  const handleAddPaymentEntry = () => {
    if (paymentEntries.length >= 3) return;
    const unused = availableAccounts.find(acc => !paymentEntries.some(p => p.posAccount === acc)) || availableAccounts[0] || 'کارتخوان';
    const currentSum = paymentEntries.reduce((sum, p) => sum + p.amount, 0);
    const remainingToPay = Math.max(0, payableAfterDeposit - currentSum);
    setPaymentEntries(prev => [
      ...prev,
      {
        id: `pay-${Date.now()}-${prev.length + 1}`,
        posAccount: unused,
        amount: remainingToPay
      }
    ]);
  };

  const handleRemovePaymentEntry = (id: string) => {
    if (paymentEntries.length <= 1) return;
    setPaymentEntries(prev => prev.filter(p => p.id !== id));
  };

  const handleUpdatePaymentAccount = (id: string, newAccount: string) => {
    setPaymentEntries(prev => prev.map(p => p.id === id ? { ...p, posAccount: newAccount } : p));
  };

  const handleUpdatePaymentAmount = (id: string, newAmount: number) => {
    setPaymentEntries(prev => prev.map(p => p.id === id ? { ...p, amount: Math.max(0, newAmount) } : p));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || selectedServices.length === 0) return;

    if (isOverpaid) {
      alert(`⚠️ مجموع مبالغ پرداختی (${formatCurrency(totalPaidAmount)}) نمی‌تواند بیشتر از مبلغ قابل تسویه (${formatCurrency(payableAfterDeposit)}) باشد.`);
      return;
    }

    if (shouldAssignFileNumber) {
      const trimmed = toEnglishDigits(assignedFileNumber).trim();
      if (!trimmed) {
        alert('لطفاً شماره پرونده را وارد کنید یا گزینه تخصیص شماره پرونده را غیرفعال کنید.');
        return;
      }
      if (fileNumberError) {
        alert(fileNumberError);
        return;
      }
    }

    setIsSubmitting(true);
    try {

    // Generate Current Payment Timestamp e.g. "۱۴:۳۵"
    const now = new Date();
    const currentTimestamp = toFarsiDigits(now.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }));

    const validPayments = paymentEntries.filter(p => p.amount > 0);
    const primaryEntry = validPayments[0] || paymentEntries[0];
    const primaryAccount = primaryEntry?.posAccount || availableAccounts[0] || 'کارتخوان';
    const primaryMethod = primaryAccount.includes('نقد')
      ? 'cash'
      : primaryAccount.includes('کارت به کارت')
      ? 'card_transfer'
      : targetPractice === 'laser'
      ? 'pos_laser'
      : targetPractice === 'aesthetic'
      ? 'pos_aesthetic'
      : 'pos_dental';

    const paymentsPayload = validPayments.map(p => {
      const pMethod = p.posAccount.includes('نقد')
        ? 'cash'
        : p.posAccount.includes('کارت به کارت')
        ? 'card_transfer'
        : targetPractice === 'laser'
        ? 'pos_laser'
        : targetPractice === 'aesthetic'
        ? 'pos_aesthetic'
        : 'pos_dental';
      return {
        posAccount: p.posAccount,
        amount: p.amount,
        method: pMethod
      };
    });

    const finalPhysicalFileNum = (shouldAssignFileNumber && assignedFileNumber.trim()) ? assignedFileNumber.trim() : undefined;

    // Record checkout transaction for all selected services
    await recordCheckout({
      patientId: apt.patientId,
      patientName: apt.patientName,
      fileNumber: finalPhysicalFileNum || apt.fileNumber,
      customFileNumber: finalPhysicalFileNum,
      appointmentId: apt.id,
      practice: apt.practice,
      date: getTodayJalaliDate(),
      timestamp: currentTimestamp,
      services: selectedServices.map(s => ({
        serviceId: s.serviceId,
        serviceName: s.name,
        cost: s.cost,
        defaultPaymentTermDays: s.defaultPaymentTermDays
      })),
      totalCost,
      paidAmount: totalPaidAmount,
      remainingDebt,
      paymentMethod: primaryMethod,
      posAccount: primaryAccount,
      payments: paymentsPayload,
      debtDueDate: remainingDebt > 0 ? debtDueDate : undefined,
      notes,
      depositId: (applyDeposit && activeDeposit) ? activeDeposit.id : undefined
    });

    // Handle Follow-up Next Visit Appointment creation if requested
    if (isFollowUpVisitEnabled && !nextVisitError) {
      const docObj = doctors.find(d => d.id === (nextVisitDoctorId || apt.doctorId)) || currentDoctor || doctors[0];
      const followUpPracticeServices = services.filter(s => s.active !== false && s.practice === docObj.practice);
      const nextSrv = followUpPracticeServices.find(s => s.id === nextVisitServiceId);
      await addAppointment({
        patientId: apt.patientId,
        patientName: apt.patientName,
        patientMobile: apt.patientMobile,
        fileNumber: finalPhysicalFileNum || apt.fileNumber,
        doctorId: docObj.id,
        doctorName: docObj.name,
        practice: docObj.practice,
        date: nextVisitDate,
        timeSlot: nextVisitTimeSlot,
        duration: nextSrv ? nextSrv.duration : 30,
        status: 'pending',
        serviceId: nextSrv?.id,
        serviceName: nextSrv?.name,
        notes: `نوبت ویزیت مجدد رزرو شده در زمان تسویه (قبلی: ${apt.date})`,
        cabinetNumber: docObj.practice === 'aesthetic' ? 'اتاق پوست ۱' : docObj.practice === 'laser' ? 'اتاق لیزر' : 'یونیت دندانپزشکی ۱'
      });
    }

    setIsQuickCheckoutOpen(false);
    } catch (err) {
      console.error('QuickCheckout handleSubmit error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-150 overflow-hidden">

        {/* Header (Fixed) */}
        <div className="flex items-center justify-between border-b border-slate-100 p-5 shrink-0">
          <div>
            <h3 className="text-sm font-bold text-slate-800">ثبت خدمت، صورتحساب و تسویه فوری ویزیت</h3>
            <p className="text-xs text-slate-500 font-medium">بیمار: {apt.patientName} ({(() => { const p = patients.find(p => p.id === apt.patientId); return p ? getPatientFileNumberDisplay(p, apt.practice) : toFarsiDigits(apt.fileNumber); })()})</p>
          </div>
          <button onClick={() => setIsQuickCheckoutOpen(false)} className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer p-1.5 rounded-xl hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden text-xs">

          {/* Scrollable Form Body */}
          <div className="p-5 overflow-y-auto flex-1 space-y-4">
            {/* Service Searchable Selector & Add */}
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                انتخاب و افزودن خدمات ارائه شده:
              </label>
              <SearchableServiceSelect
                services={validServices.filter(s => !selectedServices.some(sel => sel.serviceId === s.id))}
                selectedServiceId=""
                onChange={handleAddService}
                placeholder="جستجو و انتخاب خدمت برای افزودن به لیست..."
              />
            </div>

            {/* Selected Services List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 text-xs">
                  فهرست خدمات انتخاب‌شده ({toFarsiDigits(selectedServices.length)} خدمت):
                </span>
                {selectedServices.length > 0 && (
                  <span className="text-[11px] text-slate-500 font-medium">
                    مبلغ هزینه هر خدمت را مشخص کنید
                  </span>
                )}
              </div>

              {selectedServices.length === 0 ? (
                <div className="p-4 border-2 border-dashed border-amber-200 bg-amber-50/50 rounded-2xl text-center space-y-1">
                  <p className="text-xs font-bold text-amber-800">
                    هنوز خدمتی انتخاب نشده است.
                  </p>
                  <p className="text-[11px] text-amber-700">
                    لطفاً از کادر بالا حداقل یک خدمت را جستجو و اضافه کنید.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-0.5">
                  {selectedServices.map((item, index) => (
                    <div
                      key={item.id}
                      className="p-3 bg-slate-50 hover:bg-slate-100/70 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors"
                    >
                      {/* Service Info */}
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                          {toFarsiDigits(index + 1)}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 text-xs truncate">{item.name}</p>
                          {item.duration && (
                            <span className="text-[10px] text-slate-500 font-medium">
                              مدت: {toFarsiDigits(item.duration)} دقیقه
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Cost Input & Remove Button */}
                      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                        <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-xl border border-slate-200 focus-within:border-indigo-500">
                          <span className="text-[10px] font-bold text-slate-500">مبلغ:</span>
                          <MoneyInput
                            value={item.cost}
                            onChange={(val) => handleUpdateServiceCost(item.id, val)}
                            unit="تومان"
                            placeholder="۰"
                            className="text-xs py-0.5 w-28 font-bold text-slate-900 border-none bg-transparent outline-none p-0"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveService(item.id)}
                          title="حذف این خدمت"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Total Cost Summary Card */}
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700">مجموع هزینه کل خدمات:</span>
                <span className="font-black text-sm text-slate-900 dir-ltr text-left">
                  {formatCurrency(totalCost)}
                </span>
              </div>

              {applyDeposit && depositDeduction > 0 && (
                <div className="flex items-center justify-between text-xs font-bold text-indigo-900 bg-indigo-50/80 p-2 rounded-xl border border-indigo-200">
                  <span>مانده قابل تسویه پس از کسر بیعانه:</span>
                  <span className="text-xs font-black dir-ltr text-left">{formatCurrency(payableAfterDeposit)}</span>
                </div>
              )}
            </div>

            {/* Active Deposit Notification Banner */}
            {activeDeposit && (
              <div className="p-3.5 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-2xl border border-indigo-200 shadow-2xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div>
                      <span className="font-bold text-slate-800 block text-xs">
                        بیعانه فعال موجود: {formatCurrency(activeDeposit.remainingAmount)}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        پرداخت‌شده در تاریخ {formatJalaliDateDisplay(activeDeposit.paymentDate)} ({activeDeposit.practice === 'aesthetic' ? 'مطب ۱ - زیبایی' : activeDeposit.practice === 'laser' ? 'مطب ۳ - لیزر' : 'مطب ۲ - دندانپزشکی'})
                      </span>
                    </div>
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-indigo-200 hover:border-indigo-400 transition-colors">
                    <input
                      type="checkbox"
                      checked={applyDeposit}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setApplyDeposit(checked);
                        const deduction = (checked && activeDeposit) ? Math.min(activeDeposit.remainingAmount, totalCost) : 0;
                        const remainingToPay = Math.max(0, totalCost - deduction);
                        setPaymentEntries(prevEntries => {
                          if (prevEntries.length <= 1) {
                            const acc = prevEntries[0]?.posAccount || availableAccounts[0] || 'کارتخوان';
                            return [{ id: prevEntries[0]?.id || `pay-${Date.now()}`, posAccount: acc, amount: remainingToPay }];
                          }
                          return prevEntries;
                        });
                      }}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span className="font-bold text-indigo-900 text-xs">اعمال بیعانه</span>
                  </label>
                </div>
                {applyDeposit && (
                  <div className="text-[11px] font-semibold text-indigo-700 bg-white/70 p-2 rounded-xl flex items-center justify-between">
                    <span>کسر از صورتحساب: {formatCurrency(depositDeduction)}</span>
                    <span>مانده قابل تسویه: {formatCurrency(payableAfterDeposit)}</span>
                  </div>
                )}
              </div>
            )}

            {/* Multi-Payment Methods Section (Up to 3 methods) */}
            <div className="space-y-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-indigo-600" />
                  <span className="font-bold text-slate-800 text-xs">روش‌ها و درگاه‌های پرداخت دریافتی:</span>
                </div>
                {paymentEntries.length < 3 && (
                  <button
                    type="button"
                    onClick={handleAddPaymentEntry}
                    className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 rounded-xl transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>افزودن روش پرداخت ({toFarsiDigits(paymentEntries.length)} از ۳)</span>
                  </button>
                )}
              </div>

              {/* Payment Entries List */}
              <div className="space-y-2.5">
                {paymentEntries.map((entry, index) => (
                  <div
                    key={entry.id}
                    className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                        <span className="w-4 h-4 rounded-full bg-indigo-50 text-indigo-700 font-black text-[10px] flex items-center justify-center">
                          {toFarsiDigits(index + 1)}
                        </span>
                        <span>روش پرداخت {toFarsiDigits(index + 1)}:</span>
                      </span>
                      {paymentEntries.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemovePaymentEntry(entry.id)}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                          title="حذف این روش پرداخت"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">درگاه / حساب مقصد:</label>
                        <select
                          value={entry.posAccount}
                          onChange={(e) => handleUpdatePaymentAccount(entry.id, e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
                        >
                          {availableAccounts.map(accountName => (
                            <option key={accountName} value={accountName}>{accountName}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-0.5">
                          <label className="text-[10px] font-bold text-slate-600">مبلغ دریافتی (تومان):</label>
                          {payableAfterDeposit > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const otherSum = paymentEntries.filter(p => p.id !== entry.id).reduce((s, p) => s + p.amount, 0);
                                handleUpdatePaymentAmount(entry.id, Math.max(0, payableAfterDeposit - otherSum));
                              }}
                              className="text-[10px] text-indigo-600 hover:underline font-semibold cursor-pointer"
                            >
                              پر کردن باقیمانده
                            </button>
                          )}
                        </div>
                        <MoneyInput
                          value={entry.amount}
                          onChange={(val) => handleUpdatePaymentAmount(entry.id, val)}
                          unit=""
                          className="text-xs py-1.5 font-bold text-emerald-700 bg-slate-50 border-slate-200"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Summary of payments */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <span className="block font-bold text-emerald-800 text-[11px] mb-1">مجموع مبالغ دریافتی:</span>
                  <div className="w-full bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5 font-black text-xs text-emerald-800 text-left dir-ltr">
                    {formatCurrency(totalPaidAmount)}
                  </div>
                </div>

                <div>
                  <span className="block font-bold text-rose-800 text-[11px] mb-1">مانده بدهی این مراجعه:</span>
                  <div className={`w-full border rounded-xl px-3 py-1.5 font-extrabold text-xs text-left dir-ltr ${remainingDebt > 0 ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`}>
                    {formatCurrency(remainingDebt)}
                  </div>
                </div>
              </div>

              {isOverpaid && (
                <p className="text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 p-2 rounded-xl">
                  ⚠️ مجموع مبالغ دریافتی ({formatCurrency(totalPaidAmount)}) نمی‌تواند بیشتر از مبلغ قابل تسویه ({formatCurrency(payableAfterDeposit)}) باشد.
                </p>
              )}

              {/* Conditional Debt Due Date Picker */}
              {remainingDebt > 0 && (
                <div className="pt-2 border-t border-slate-200 space-y-1">
                  <label className="block font-bold text-amber-800 text-[11px]">تاریخ سررسید / پیگیری بدهی باقیمانده:</label>
                  <JalaliDatePicker
                    value={debtDueDate}
                    onChange={(date) => setDebtDueDate(date)}
                  />
                </div>
              )}
            </div>

            {/* Optional Physical File Allocation Section */}
            {!hasPhysicalFile && (
              <div className="p-3.5 bg-gradient-to-r from-amber-50/90 to-orange-50/80 border border-amber-200 rounded-2xl space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-amber-900">
                    <input
                      type="checkbox"
                      checked={shouldAssignFileNumber}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setShouldAssignFileNumber(checked);
                        if (checked) {
                          const nextVal = suggestedNextFileNumber || '۱';
                          setAssignedFileNumber(nextVal);
                          handleFileNumberChange(nextVal);
                        } else {
                          setFileNumberError('');
                        }
                      }}
                      className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 border-amber-300 cursor-pointer"
                    />
                    <span className="flex items-center gap-1.5">
                      <FolderPlus className="w-4 h-4 text-amber-600" />
                      <span>تخصیص شماره پرونده فیزیکی در {practiceLabel} (اختیاری)</span>
                    </span>
                  </label>
                  <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-lg border border-amber-200 self-start sm:self-auto">
                    آخرین پرونده ثبت‌شده: {toFarsiDigits(maxFileNumber || '۰')}
                  </span>
                </div>

                {shouldAssignFileNumber && (
                  <div className="space-y-2 pt-2 border-t border-amber-200/80 animate-in fade-in duration-150">
                    <p className="text-[11px] text-amber-800">
                      این بیمار در این مطب فاقد پرونده فیزیکی است. شماره پیشنهادی خودکار درج شده اما در صورت نیاز می‌توانید آن را ویرایش کنید:
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={assignedFileNumber}
                        onChange={(e) => handleFileNumberChange(e.target.value)}
                        placeholder="شماره پرونده فیزیکی..."
                        className="flex-1 bg-white border border-amber-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
                      />
                      <button
                        type="button"
                        onClick={() => handleFileNumberChange(suggestedNextFileNumber)}
                        className="px-2.5 py-1.5 bg-amber-200/80 hover:bg-amber-300 text-amber-900 rounded-xl text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        پیشنهادی ({toFarsiDigits(suggestedNextFileNumber)})
                      </button>
                    </div>
                    {fileNumberError && (
                      <p className="text-[11px] font-bold text-rose-600">{fileNumberError}</p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Notes Input */}
            <div>
              <label className="block font-bold text-slate-700 mb-1">یادداشت ثبت خدمت (اختیاری):</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثلاً: هماهنگی با پزشک معالج..."
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500"
              />
            </div>

            {/* Follow-up / Next Visit Checkbox Section */}
            <div className="p-3 bg-indigo-50/60 border border-indigo-100 rounded-2xl space-y-3">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-indigo-900 text-xs">
                <input
                  type="checkbox"
                  checked={isFollowUpVisitEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIsFollowUpVisitEnabled(checked);
                    if (checked) {
                      setNextVisitDoctorId(apt.doctorId);
                      handleNextVisitChange(nextVisitDate, nextVisitTimeSlot);
                    }
                  }}
                  className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 border-slate-300 cursor-pointer"
                />
                <span className="flex items-center gap-1">
                  <CalendarPlus className="w-4 h-4 text-indigo-600" />
                  <span>رزرو همزمان نوبت ویزیت مجدد / چکاپ بعدی بیمار</span>
                </span>
              </label>

              {isFollowUpVisitEnabled && (
                <div className="space-y-3 pt-2 border-t border-indigo-100/80 animate-in fade-in duration-150">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">تاریخ ویزیت مجدد:</label>
                      <JalaliDatePicker
                        value={nextVisitDate}
                        minDate={getTodayJalaliDate()}
                        onChange={(d) => handleNextVisitChange(d || getTodayJalaliDate(), nextVisitTimeSlot)}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">پزشک معالج:</label>
                      <select
                        value={nextVisitDoctorId || apt.doctorId}
                        onChange={(e) => {
                          const docId = e.target.value;
                          setNextVisitDoctorId(docId);
                          handleNextVisitChange(nextVisitDate, nextVisitTimeSlot, undefined, docId);
                        }}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-800 outline-none"
                      >
                        {doctors.filter(d => d.practice === targetPractice).map(d => (
                          <option key={d.id} value={d.id}>{d.name} ({d.specialty})</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      خدمت نوبت بعدی (اختیاری):
                    </label>
                    <SearchableServiceSelect
                      services={validServices}
                      selectedServiceId={nextVisitServiceId}
                      onChange={(srvId) => setNextVisitServiceId(srvId)}
                      placeholder="انتخاب خدمت برای نوبت بعدی (اختیاری)..."
                    />
                  </div>

                  <div>
                    <TimeSlotPicker
                      value={nextVisitTimeSlot}
                      onChange={(slot) => handleNextVisitChange(nextVisitDate, slot)}
                      date={nextVisitDate}
                      doctorId={nextVisitDoctorId || apt.doctorId}
                      appointments={appointments}
                      label="ساعت حضور ویزیت مجدد:"
                    />
                  </div>

                  {nextVisitError && (
                    <p className="text-[11px] font-bold text-rose-600">{nextVisitError}</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Modal Footer (Fixed) */}
          <div className="flex items-center justify-end gap-2 p-4 bg-slate-50 border-t border-slate-100 shrink-0">
            <button
              type="button"
              onClick={() => setIsQuickCheckoutOpen(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              انصراف
            </button>
            <SubmitButton
              isSubmitting={isSubmitting}
              submittingText="در حال ثبت و صدور صورتحساب..."
              disabled={selectedServices.length === 0 || isOverpaid || (isFollowUpVisitEnabled && !!nextVisitError)}
            >
              ثبت ویزیت و صدور صورتحساب
            </SubmitButton>
          </div>

        </form>

      </div>
    </div>
  );
};

