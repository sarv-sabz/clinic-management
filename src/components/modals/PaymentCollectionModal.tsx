import React, { useState, useEffect, useMemo } from 'react';
import type { PracticeType } from '../../types';
import { useClinic, PRACTICE_PAYMENT_ACCOUNTS, getPatientFileNumberDisplay, getPhysicalFileNumber, getSuggestedNextFileNumber, getPracticeMaxFileNumber } from '../../context/ClinicContext';
import { patientsApi } from '../../services/api';
import { formatCurrency, getTodayJalaliDate, getJalaliDateOffset, formatJalaliDateDisplay, toEnglishDigits, toFarsiDigits } from '../../utils/persianUtils';
import { X, CheckCircle2, Sparkles, Stethoscope, CreditCard, Calendar, Zap, FolderPlus, AlertCircle } from 'lucide-react';
import { MoneyInput } from '../common/MoneyInput';
import { SubmitButton } from '../common/SubmitButton';
import { JalaliDatePicker } from '../common/JalaliDatePicker';

export const PaymentCollectionModal: React.FC = () => {
  const { 
    isPaymentCollectionOpen, 
    setIsPaymentCollectionOpen, 
    selectedPatientForPayment, 
    selectedTransactionForPayment,
    selectedPracticeForPayment,
    patients,
    transactions,
    getPracticePaymentAccounts,
    collectPayment,
    ensurePatientMembership,
    updatePhysicalFileNumber
  } = useClinic();

  const pat = selectedPatientForPayment;
  const initialTrx = selectedTransactionForPayment;

  // 1. Calculate live debt breakdown per practice for this patient
  const practiceDebts = useMemo(() => {
    if (!pat) return { aesthetic: 0, dental: 0, laser: 0 };
    const calcPracticeDebt = (pr: PracticeType) => {
      const prTrxs = transactions.filter(t => t.patientId === pat.id && t.practice === pr);
      const spent = prTrxs.reduce((sum, t) => sum + (t.trxType !== 'payment' ? t.netCost : 0), 0);
      const paid = prTrxs.reduce((sum, t) => sum + (t.trxType === 'payment' ? t.paidAmount : (t.paidAmount || 0)), 0);
      return Math.max(0, spent - paid);
    };
    return {
      aesthetic: calcPracticeDebt('aesthetic'),
      dental: calcPracticeDebt('dental'),
      laser: calcPracticeDebt('laser')
    };
  }, [pat, transactions]);

  // 2. Intelligent Default Practice Detection
  const defaultPractice: PracticeType = useMemo(() => {
    if (initialTrx?.practice) return initialTrx.practice as PracticeType;
    if (selectedPracticeForPayment) return selectedPracticeForPayment;
    if (!pat) return 'aesthetic';

    // Auto-select the practice where the patient actually has debt!
    if (practiceDebts.dental > 0 && practiceDebts.aesthetic === 0 && practiceDebts.laser === 0) return 'dental';
    if (practiceDebts.aesthetic > 0 && practiceDebts.dental === 0 && practiceDebts.laser === 0) return 'aesthetic';
    if (practiceDebts.laser > 0 && practiceDebts.aesthetic === 0 && practiceDebts.dental === 0) return 'laser';

    if (practiceDebts.dental > 0) return 'dental';
    if (practiceDebts.aesthetic > 0) return 'aesthetic';
    if (practiceDebts.laser > 0) return 'laser';

    return (pat.primaryPractice || 'aesthetic') as PracticeType;
  }, [initialTrx, selectedPracticeForPayment, pat, practiceDebts]);

  const [practice, setPractice] = useState<PracticeType>(defaultPractice);

  useEffect(() => {
    if (isPaymentCollectionOpen) {
      setPractice(defaultPractice);
    }
  }, [isPaymentCollectionOpen, defaultPractice]);

  const availableAccounts = getPracticePaymentAccounts(practice);

  // Filter service records strictly for this patient in the active practice
  const patientServiceTransactions = useMemo(() => {
    return pat
      ? transactions.filter(t => t.patientId === pat.id && t.practice === practice && t.trxType !== 'payment')
      : [];
  }, [pat, transactions, practice]);

  const [selectedTrxId, setSelectedTrxId] = useState<string>('debt_payment');

  const activeTrx = patientServiceTransactions.find(t => t.id === selectedTrxId);
  const currentPracticeDebt = practiceDebts[practice] || 0;

  // Precise live debt calculation
  const currentDebt = useMemo(() => {
    if (activeTrx) {
      // If service is 0 tomans (like touch-up / ترمیم بوتاکس or free service), its debt is ZERO!
      if (activeTrx.netCost === 0) return 0;

      const trxRem = (activeTrx.currentRemainingDebt !== undefined ? activeTrx.currentRemainingDebt : activeTrx.remainingDebt) || 0;
      // Cannot exceed what patient actually owes in this practice
      const cappedRem = currentPracticeDebt > 0 ? Math.min(trxRem, currentPracticeDebt) : trxRem;
      return Math.max(0, cappedRem);
    }
    // "debt_payment" (General Debt Payment for this practice)
    return currentPracticeDebt;
  }, [activeTrx, currentPracticeDebt]);

  const previousPaid = activeTrx ? (activeTrx.currentPaidAmount !== undefined ? activeTrx.currentPaidAmount : activeTrx.paidAmount) : 0;

  const [amount, setAmount] = useState<number>(currentDebt);
  const [posAccount, setPosAccount] = useState<string>('');
  const [debtDueDate, setDebtDueDate] = useState<string>(getJalaliDateOffset(getTodayJalaliDate(), 30));
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Physical File Allocation States (Optional)
  const existingPhysicalFileNumber = getPhysicalFileNumber(pat, practice);
  const hasPhysicalFile = Boolean(existingPhysicalFileNumber && existingPhysicalFileNumber.trim());

  const [shouldAssignFileNumber, setShouldAssignFileNumber] = useState<boolean>(false);
  const [assignedFileNumber, setAssignedFileNumber] = useState<string>('');
  const [maxFileNumber, setMaxFileNumber] = useState<string>('');
  const [suggestedNextFileNumber, setSuggestedNextFileNumber] = useState<string>('');
  const [fileNumberError, setFileNumberError] = useState<string>('');

  const practiceLabel = practice === 'dental'
    ? 'مطب دندانپزشکی'
    : practice === 'laser'
    ? 'بخش لیزر'
    : 'مطب زیبایی';

  useEffect(() => {
    if (availableAccounts.length > 0) {
      setPosAccount(availableAccounts[0]);
    }
  }, [practice]);

  const [isCustomRecordDate, setIsCustomRecordDate] = useState<boolean>(false);
  const [customRecordDate, setCustomRecordDate] = useState<string>(getTodayJalaliDate());

  // Helper to re-init modal data when modal opens or practice changes
  const initModalDataForPractice = (newPractice: PracticeType) => {
    const prDebt = practiceDebts[newPractice] || 0;
    const prServices = pat
      ? transactions.filter(t => t.patientId === pat.id && t.practice === newPractice && t.trxType !== 'payment')
      : [];

    // Find first service with actual unpaid debt in this practice
    const firstDebtService = prServices.find(t => {
      const rem = (t.currentRemainingDebt !== undefined ? t.currentRemainingDebt : t.remainingDebt) || 0;
      return t.netCost > 0 && rem > 0;
    });

    let targetTrxId = 'debt_payment';
    let targetDebt = prDebt;

    if (initialTrx && initialTrx.practice === newPractice) {
      targetTrxId = initialTrx.id;
      const initialRem = (initialTrx.currentRemainingDebt !== undefined ? initialTrx.currentRemainingDebt : initialTrx.remainingDebt) || 0;
      targetDebt = initialTrx.netCost === 0 ? 0 : (prDebt > 0 ? Math.min(initialRem, prDebt) : initialRem);
    } else if (firstDebtService) {
      targetTrxId = firstDebtService.id;
      const fRem = (firstDebtService.currentRemainingDebt !== undefined ? firstDebtService.currentRemainingDebt : firstDebtService.remainingDebt) || 0;
      targetDebt = prDebt > 0 ? Math.min(fRem, prDebt) : fRem;
    }

    setSelectedTrxId(targetTrxId);
    setAmount(targetDebt);

    const accounts = PRACTICE_PAYMENT_ACCOUNTS[newPractice] || PRACTICE_PAYMENT_ACCOUNTS.aesthetic;
    setPosAccount(accounts[0] || 'کارتخوان');

    const selectedService = prServices.find(t => t.id === targetTrxId);
    setDebtDueDate(selectedService?.debtDueDate || getJalaliDateOffset(getTodayJalaliDate(), 10));
    setNotes(selectedService ? `وصول قسط بابت ${selectedService.serviceName}` : `وصول قسط / بدهی بیمار (${newPractice === 'dental' ? 'دندانپزشکی' : newPractice === 'laser' ? 'لیزر' : 'زیبایی'})`);

    // Reset physical file number states
    setShouldAssignFileNumber(false);
    setAssignedFileNumber('');
    setFileNumberError('');

    const localMax = getPracticeMaxFileNumber(patients, newPractice);
    const localNext = getSuggestedNextFileNumber(patients, newPractice);
    setMaxFileNumber(localMax);
    setSuggestedNextFileNumber(localNext);

    patientsApi.getNextFileNumber(newPractice).then(res => {
      if (res?.maxFileNumber) setMaxFileNumber(res.maxFileNumber);
      if (res?.nextFileNumber) setSuggestedNextFileNumber(res.nextFileNumber);
    }).catch(err => {
      console.warn('Failed to fetch next file number from server:', err);
    });
  };

  useEffect(() => {
    if (isPaymentCollectionOpen && pat) {
      initModalDataForPractice(practice);
      setIsCustomRecordDate(false);
      setCustomRecordDate(getTodayJalaliDate());
    }
  }, [isPaymentCollectionOpen, pat, practice]);

  const handlePracticeChange = (newPractice: PracticeType) => {
    if (newPractice === practice) return;
    setPractice(newPractice);
    initModalDataForPractice(newPractice);
  };

  const handleTrxSelectChange = (newTrxId: string) => {
    setSelectedTrxId(newTrxId);
    const targetTrx = patientServiceTransactions.find(t => t.id === newTrxId);

    let debtVal = 0;
    if (targetTrx) {
      if (targetTrx.netCost === 0) {
        debtVal = 0;
      } else {
        const targetLiveRemaining = (targetTrx.currentRemainingDebt !== undefined ? targetTrx.currentRemainingDebt : targetTrx.remainingDebt) || 0;
        debtVal = currentPracticeDebt > 0 ? Math.min(targetLiveRemaining, currentPracticeDebt) : targetLiveRemaining;
      }
    } else {
      debtVal = currentPracticeDebt;
    }

    setAmount(debtVal);
    setDebtDueDate(targetTrx?.debtDueDate || getJalaliDateOffset(getTodayJalaliDate(), 10));
    setNotes(targetTrx ? `وصول قسط بابت ${targetTrx.serviceName}` : `وصول قسط / بدهی بیمار (${practiceLabel})`);
  };

  const handleFileNumberChange = (val: string) => {
    setAssignedFileNumber(val);
    const trimmed = toEnglishDigits(val).trim();
    if (!trimmed) {
      setFileNumberError('لطفاً شماره پرونده را وارد کنید یا گزینه تخصیص را غیرفعال کنید.');
      return;
    }
    const isConflict = patients.some(p => {
      if (p.id === pat?.id) return false;
      const mem = p.memberships?.find(m => m.practice === practice);
      return mem?.physicalFileNumber && toEnglishDigits(mem.physicalFileNumber).trim() === trimmed;
    });
    if (isConflict) {
      setFileNumberError(`⚠️ شماره پرونده ${toFarsiDigits(trimmed)} قبلاً در این مطب به بیمار دیگری اختصاص یافته است.`);
    } else {
      setFileNumberError('');
    }
  };

  if (!isPaymentCollectionOpen || !pat) return null;

  // Real-time calculations
  const clampedPayment = Math.max(0, isNaN(amount) ? 0 : amount);
  const remainingAfterPayment = Math.max(0, currentDebt - clampedPayment);
  const isOverpaying = currentDebt > 0 && clampedPayment > currentDebt;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (isOverpaying) {
      alert(`⚠️ مبلغ پرداختی نمی‌تواند بیشتر از مانده بدهی (${formatCurrency(currentDebt)}) باشد.`);
      return;
    }

    if (currentDebt === 0 && selectedTrxId !== 'debt_payment' && activeTrx?.netCost === 0) {
      alert('⚠️ این خدمت رایگان / بدون بدهی است و نیازی به دریافت وجه ندارد.');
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

    if (remainingAfterPayment > 0 && (!debtDueDate || !debtDueDate.trim())) {
      alert('⚠️ با توجه به باقی ماندن بدهی بیمار، ثبت تاریخ سررسید / پیگیری بعدی الزامی است.');
      return;
    }

    const todayStr = getTodayJalaliDate();
    const normToday = toEnglishDigits(todayStr).trim().replace(/\//g, '-');
    const selectedRecordDate = isCustomRecordDate ? customRecordDate : todayStr;
    const normRecordDate = toEnglishDigits(selectedRecordDate).trim().replace(/\//g, '-');

    if (normRecordDate > normToday) {
      alert('⚠️ تاریخ ثبت دریافت نمی‌تواند در آینده قرار داشته باشد.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (shouldAssignFileNumber && assignedFileNumber.trim()) {
        const fileNumToSet = assignedFileNumber.trim();
        await ensurePatientMembership(pat.id, practice, fileNumToSet);
        await updatePhysicalFileNumber(pat.id, practice, fileNumToSet);
      }

      const success = await collectPayment(
        pat.id,
        clampedPayment,
        posAccount,
        practice,
        activeTrx?.id,
        remainingAfterPayment > 0 ? debtDueDate : undefined,
        notes,
        isCustomRecordDate ? customRecordDate : undefined
      );
      if (success) {
        setIsPaymentCollectionOpen(false);
      }
    } catch (err) {
      console.error('Failed to submit payment:', err);
      alert(`خطای سیستم در ثبت پرداختی: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-150 overflow-hidden">
        
        {/* Header with Patient Name & Close Button */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 shrink-0">
          <div>
            <h3 className="text-sm font-bold text-slate-800">ثبت دریافت وجه / وصول بدهی</h3>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              {pat.name} (شماره پرونده در {practiceLabel}: <span className="font-bold text-indigo-700">{getPatientFileNumberDisplay(pat, practice)}</span>)
            </p>
          </div>
          <button 
            type="button"
            onClick={() => setIsPaymentCollectionOpen(false)} 
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Interactive Practice Selector with Live Debt Badges */}
        <div className="p-3 bg-slate-50/80 border-b border-slate-200/80 shrink-0">
          <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
            انتخاب حوزه مطب برای وصول بدهی:
          </label>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/70 rounded-2xl">
            {/* Aesthetic Tab */}
            <button
              type="button"
              onClick={() => handlePracticeChange('aesthetic')}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                practice === 'aesthetic'
                  ? 'bg-white text-purple-900 shadow-sm border border-purple-200'
                  : 'text-slate-600 hover:text-purple-900 hover:bg-white/50'
              }`}
            >
              <div className="flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                <span>مطب زیبایی</span>
              </div>
              <span className={`text-[10px] font-extrabold ${practiceDebts.aesthetic > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                {practiceDebts.aesthetic > 0 ? `بدهی: ${formatCurrency(practiceDebts.aesthetic)}` : 'تسویه'}
              </span>
            </button>

            {/* Dental Tab */}
            <button
              type="button"
              onClick={() => handlePracticeChange('dental')}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                practice === 'dental'
                  ? 'bg-white text-teal-900 shadow-sm border border-teal-200'
                  : 'text-slate-600 hover:text-teal-900 hover:bg-white/50'
              }`}
            >
              <div className="flex items-center gap-1">
                <Stethoscope className="w-3.5 h-3.5 text-teal-600" />
                <span>دندانپزشکی</span>
              </div>
              <span className={`text-[10px] font-extrabold ${practiceDebts.dental > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                {practiceDebts.dental > 0 ? `بدهی: ${formatCurrency(practiceDebts.dental)}` : 'تسویه'}
              </span>
            </button>

            {/* Laser Tab */}
            <button
              type="button"
              onClick={() => handlePracticeChange('laser')}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                practice === 'laser'
                  ? 'bg-white text-rose-900 shadow-sm border border-rose-200'
                  : 'text-slate-600 hover:text-rose-900 hover:bg-white/50'
              }`}
            >
              <div className="flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-rose-600" />
                <span>بخش لیزر</span>
              </div>
              <span className={`text-[10px] font-extrabold ${practiceDebts.laser > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                {practiceDebts.laser > 0 ? `بدهی: ${formatCurrency(practiceDebts.laser)}` : 'تسویه'}
              </span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden text-xs">
          
          {/* Scrollable Form Body */}
          <div className="p-5 overflow-y-auto flex-1 space-y-4">
            {/* Target Service / Payment Reason Select Dropdown */}
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                موضوع دریافت / انتخاب خدمت در {practiceLabel}:
              </label>
              <select
                value={selectedTrxId}
                onChange={(e) => handleTrxSelectChange(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                <option value="debt_payment">
                  «پرداخت بدهی کلی {practiceLabel}» {currentPracticeDebt > 0 ? `(${formatCurrency(currentPracticeDebt)})` : '(تسویه شده)'}
                </option>
                {patientServiceTransactions.map((t) => {
                  const trxRem = (t.currentRemainingDebt !== undefined ? t.currentRemainingDebt : t.remainingDebt) || 0;
                  const isFree = t.netCost === 0;
                  const cappedRem = currentPracticeDebt > 0 ? Math.min(trxRem, currentPracticeDebt) : trxRem;
                  return (
                    <option key={t.id} value={t.id}>
                      خدمت: {t.serviceName} {t.serviceDate || t.date ? `(${formatJalaliDateDisplay(t.serviceDate || t.date)})` : ''} 
                      {isFree ? ' — (رایگان / بدون بدهی)' : trxRem > 0 ? ` — (مانده بدهی: ${formatCurrency(cappedRem)})` : ' — (تسویه شده)'}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Real-Time Financial Summary Card */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-600 font-medium">
                <span>مانده بدهی فعلی:</span>
                <span className={`font-bold text-xs ${currentDebt > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {formatCurrency(currentDebt)}
                </span>
              </div>

              {previousPaid > 0 && activeTrx && (
                <div className="flex items-center justify-between text-slate-500 font-medium">
                  <span>پرداخت‌های قبلی بابت این خدمت:</span>
                  <span className="font-bold text-slate-700">{formatCurrency(previousPaid)}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-slate-600 font-medium pt-1.5 border-t border-slate-200/80">
                <span>مبلغ پرداختی جدید:</span>
                <span className="font-extrabold text-emerald-700 text-xs">{formatCurrency(clampedPayment)}</span>
              </div>

              <div className="flex items-center justify-between text-slate-900 font-black text-sm pt-2 border-t border-slate-200">
                <span>مانده پس از پرداخت:</span>
                <span className={remainingAfterPayment === 0 ? "text-emerald-600 font-black" : "text-rose-600 font-black"}>
                  {formatCurrency(remainingAfterPayment)}
                </span>
              </div>
            </div>

            {/* Payment Amount Input */}
            <div>
              <label className="block font-bold text-slate-700 mb-1">مبلغ دریافتی (تومان):</label>
              <MoneyInput
                value={amount}
                onChange={(val) => setAmount(val)}
                unit="تومان"
                className={`text-xs font-bold bg-slate-50 border-slate-300 ${isOverpaying ? 'border-rose-500 text-rose-700 focus:border-rose-500' : 'text-emerald-700 focus:border-emerald-500'}`}
              />
              {isOverpaying && (
                <p className="text-[11px] text-rose-600 font-bold mt-1.5 flex items-center gap-1 animate-in fade-in duration-150">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>مبلغ واردشده بیشتر از مانده بدهی فعلی ({formatCurrency(currentDebt)}) است و امکان ثبت مازاد بدهی وجود ندارد.</span>
                </p>
              )}
              {currentDebt === 0 && (
                <p className="text-[10px] text-emerald-600 font-semibold mt-1">
                  ✓ در این بخش بدهی برای پرداخت وجود ندارد.
                </p>
              )}
            </div>

            {/* Record Date Selection Control */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
              <div className="flex items-center justify-between font-bold text-slate-700">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                  <span>تاریخ ثبت دریافت:</span>
                </span>
                <span className="text-indigo-700 font-extrabold dir-ltr">
                  {isCustomRecordDate ? formatJalaliDateDisplay(customRecordDate) : `امروز (${formatJalaliDateDisplay(getTodayJalaliDate())})`}
                </span>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1 text-slate-700 text-[11px] font-semibold">
                <input
                  type="checkbox"
                  checked={isCustomRecordDate}
                  onChange={(e) => {
                    setIsCustomRecordDate(e.target.checked);
                    if (!e.target.checked) {
                      setCustomRecordDate(getTodayJalaliDate());
                    }
                  }}
                  className="w-3.5 h-3.5 text-indigo-600 rounded focus:ring-indigo-500 border-slate-300 cursor-pointer"
                />
                <span>ثبت دریافت با تاریخ متفاوت</span>
              </label>

              {isCustomRecordDate && (
                <div className="pt-1.5 border-t border-slate-200/80 space-y-1">
                  <label className="block text-[10px] font-bold text-slate-600">انتخاب تاریخ ثبت دریافت:</label>
                  <JalaliDatePicker
                    value={customRecordDate}
                    maxDate={getTodayJalaliDate()}
                    onChange={(d) => setCustomRecordDate(d)}
                  />
                </div>
              )}
            </div>

            {/* Practice-Filtered Account Dropdown */}
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                روش دریافت و حساب مقصد ({practiceLabel}):
              </label>
              <select
                value={posAccount}
                onChange={(e) => setPosAccount(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                {availableAccounts.map((accountName) => (
                  <option key={accountName} value={accountName}>
                    {accountName}
                  </option>
                ))}
              </select>
            </div>

            {/* Conditional Next Due Date or Settlement Notice */}
            {remainingAfterPayment > 0 ? (
              <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between text-amber-900 font-bold text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-amber-700" />
                    <span>تاریخ سررسید / پیگیری پرداخت بعدی:</span>
                  </div>
                </div>
                <JalaliDatePicker
                  value={debtDueDate}
                  onChange={(date) => setDebtDueDate(date)}
                />
              </div>
            ) : (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>با این پرداخت، بدهی بیمار در این بخش به صورت کامل تسویه خواهد شد.</span>
              </div>
            )}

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
              <label className="block font-bold text-slate-700 mb-1">توضیحات رسید (اختیاری):</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثلاً: قسط دوم خدمات"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Action Buttons (Fixed Footer) */}
          <div className="flex items-center justify-end gap-2 p-4 bg-slate-50 border-t border-slate-100 shrink-0">
            <button
              type="button"
              onClick={() => setIsPaymentCollectionOpen(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              انصراف
            </button>
            <SubmitButton
              type="submit"
              isSubmitting={isSubmitting}
              submittingText="در حال ثبت دریافت..."
              variant="emerald"
              disabled={clampedPayment <= 0 || isOverpaying}
            >
              <CreditCard className="w-4 h-4" />
              <span>ثبت دریافت وجه</span>
            </SubmitButton>
          </div>

        </form>

      </div>
    </div>
  );
};
