import React, { useState, useMemo } from 'react';
import { useClinic, getPhysicalFileNumber } from '../../context/ClinicContext';
import { financeApi } from '../../services/api/financeApi';
import type { PracticeType, Patient } from '../../types';
import { toFarsiDigits, toEnglishDigits, formatCurrency } from '../../utils/persianUtils';
import {
  X,
  Search,
  User,
  Sparkles,
  Stethoscope,
  Zap,
  Check,
  AlertCircle,
  RefreshCw,
  PlusCircle,
  FileText
} from 'lucide-react';

interface NewManualDebtModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (message?: string) => void;
  defaultPractice?: PracticeType;
}

export const NewManualDebtModal: React.FC<NewManualDebtModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  defaultPractice = 'aesthetic'
}) => {
  const { patients, refreshFinance, refreshPatients } = useClinic();

  const [practice, setPractice] = useState<PracticeType>(defaultPractice);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [amountStr, setAmountStr] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const getPracticeLabel = (pType: PracticeType) => {
    switch (pType) {
      case 'aesthetic': return 'زیبایی';
      case 'dental': return 'دندانپزشکی';
      case 'laser': return 'لیزر';
    }
  };

  // Ultra-Fast In-Memory Search (max 10 results rendered for 60fps instant response)
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || selectedPatient) return [];
    const qEng = toEnglishDigits(q);
    const results: Patient[] = [];
    for (let i = 0; i < patients.length; i++) {
      const p = patients[i];
      const matchPhysNum = p.memberships?.some(
        m => m.physicalFileNumber && toEnglishDigits(m.physicalFileNumber).includes(qEng)
      );
      if (
        p.name.toLowerCase().includes(q) ||
        p.mobile.includes(qEng) ||
        matchPhysNum ||
        (p.nationalId && p.nationalId.includes(qEng))
      ) {
        results.push(p);
        if (results.length >= 10) break; // Limit to 10 for instant DOM rendering
      }
    }
    return results;
  }, [searchQuery, patients, selectedPatient]);

  const rawAmount = useMemo(() => {
    const cleaned = toEnglishDigits(amountStr).replace(/\D/g, '');
    return cleaned ? parseInt(cleaned, 10) : 0;
  }, [amountStr]);

  if (!isOpen) return null;

  const handleSelectPatient = (p: Patient) => {
    setSelectedPatient(p);
    setSearchQuery('');
    setErrorMsg(null);
  };

  const handleAddPreset = (val: number) => {
    setAmountStr(String(rawAmount + val));
  };

  const renderPatientFileBadges = (p: Patient) => {
    const targetPhysNum = getPhysicalFileNumber(p, practice);
    const otherMemberships = (p.memberships || []).filter(
      m => m.practice !== practice && m.physicalFileNumber
    );

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {targetPhysNum ? (
          <span className="text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-200 font-extrabold px-2 py-0.5 rounded-lg">
            پرونده {getPracticeLabel(practice)}: {toFarsiDigits(targetPhysNum)}
          </span>
        ) : (
          <span className="text-[10px] bg-slate-100 text-slate-500 font-medium px-1.5 py-0.5 rounded-md">
            فاقد پرونده در {getPracticeLabel(practice)}
          </span>
        )}

        {otherMemberships.map(m => (
          <span
            key={m.practice}
            className="text-[10px] bg-slate-50 text-slate-600 border border-slate-200 font-semibold px-1.5 py-0.5 rounded-md"
            title={`پرونده فیزیکی در مطب ${getPracticeLabel(m.practice)}`}
          >
            {getPracticeLabel(m.practice)}: {toFarsiDigits(m.physicalFileNumber!)}
          </span>
        ))}
      </div>
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) {
      setErrorMsg('لطفاً بیمار مورد نظر را جستجو و انتخاب کنید.');
      return;
    }
    if (rawAmount <= 0) {
      setErrorMsg('مبلغ بدهی باید بزرگتر از صفر باشد.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await financeApi.createManualDebt({
        patientId: selectedPatient.id,
        practice,
        amount: rawAmount,
        serviceName: 'بدهی',
        notes: notes.trim() || undefined
      });

      await refreshFinance();
      await refreshPatients();

      if (onSuccess) {
        onSuccess(`بدهی به مبلغ ${formatCurrency(rawAmount)} تومان با موفقیت برای «${selectedPatient.name}» ثبت شد.`);
      }
      onClose();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'خطا در ثبت بدهی بیمار');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-150 my-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-rose-50 rounded-xl text-rose-600 border border-rose-200">
              <PlusCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">ثبت بدهی جدید برای بیمار</h3>
              <p className="text-[11px] text-slate-500 font-medium">ایجاد مستقیم بدهی و نمایش آن در لیست بدهی‌ها و پرونده</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Step 1: Practice Selection */}
          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">۱. انتخاب مطب:</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPractice('aesthetic')}
                className={`py-2 px-3 rounded-xl border font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  practice === 'aesthetic'
                    ? 'bg-purple-600 text-white border-purple-700 shadow-2xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>پوست و زیبایی</span>
              </button>

              <button
                type="button"
                onClick={() => setPractice('dental')}
                className={`py-2 px-3 rounded-xl border font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  practice === 'dental'
                    ? 'bg-teal-600 text-white border-teal-700 shadow-2xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>دندانپزشکی</span>
              </button>

              <button
                type="button"
                onClick={() => setPractice('laser')}
                className={`py-2 px-3 rounded-xl border font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  practice === 'laser'
                    ? 'bg-fuchsia-600 text-white border-fuchsia-700 shadow-2xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>لیزر</span>
              </button>
            </div>
          </div>

          {/* Step 2: Patient Search & Selection */}
          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">۲. جستجو و انتخاب بیمار:</label>

            {selectedPatient ? (
              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-2xl flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-slate-900 text-xs">{selectedPatient.name}</span>
                      <span className="text-[11px] text-slate-500 font-medium dir-ltr inline-block">
                        {toFarsiDigits(selectedPatient.mobile)}
                      </span>
                    </div>
                    {renderPatientFileBadges(selectedPatient)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPatient(null)}
                  className="px-2.5 py-1 bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                >
                  تغییر بیمار
                </button>
              </div>
            ) : (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="تایپ سریع نام، موبایل، یا شماره پرونده فیزیکی بیمار..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-9 pl-4 py-2 font-bold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white transition-all text-xs"
                  autoFocus
                />

                {/* Instant Search Dropdown Results */}
                {searchResults.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl z-20 max-h-60 overflow-y-auto divide-y divide-slate-100 p-1">
                    {searchResults.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectPatient(p)}
                        className="w-full p-2.5 hover:bg-indigo-50/70 rounded-xl flex items-center justify-between text-right transition-colors cursor-pointer gap-2"
                      >
                        <div className="space-y-0.5">
                          <span className="font-extrabold text-slate-900 block text-xs">{p.name}</span>
                          <span className="text-[11px] text-slate-500 dir-ltr inline-block">
                            {toFarsiDigits(p.mobile)}
                          </span>
                        </div>
                        <div className="shrink-0 text-left">
                          {renderPatientFileBadges(p)}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {searchQuery.trim().length > 1 && searchResults.length === 0 && !selectedPatient && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-2xl shadow-md p-3 text-center text-slate-400 text-xs z-20">
                    بیماری با مشخصات واردشده یافت نشد.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Step 3: Debt Amount Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-700">۳. مبلغ بدهی (تومان):</label>
              {rawAmount > 0 && (
                <span className="text-[11px] font-black text-rose-600">
                  {formatCurrency(rawAmount)} تومان
                </span>
              )}
            </div>

            <div className="relative">
              <input
                type="text"
                value={amountStr ? toFarsiDigits(rawAmount.toLocaleString('en-US')) : ''}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="مثال: ۲,۵۰۰,۰۰۰"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-3.5 pl-12 py-2.5 font-black text-base text-rose-600 outline-none focus:border-rose-500 focus:bg-white transition-all text-left dir-ltr"
              />
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs pointer-events-none">
                تومان
              </span>
            </div>

            {/* Quick Add Preset Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] text-slate-400 font-bold">افزودن سریع:</span>
              {[500000, 1000000, 2000000, 5000000, 10000000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleAddPreset(val)}
                  className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-[10px] font-bold transition-colors cursor-pointer"
                >
                  +{toFarsiDigits((val / 1000).toLocaleString('en-US'))} ه.ت
                </button>
              ))}
              {rawAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setAmountStr('')}
                  className="px-2 py-0.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-md text-[10px] font-bold transition-colors cursor-pointer mr-auto"
                >
                  پاک کردن
                </button>
              )}
            </div>
          </div>

          {/* Step 4: Title & Optional Notes */}
          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">۴. عنوان و توضیحات:</label>
            <div className="flex items-center gap-2 p-2.5 bg-slate-100/70 border border-slate-200 rounded-xl text-slate-700 font-bold text-xs">
              <FileText className="w-4 h-4 text-slate-500" />
              <span>عنوان در جدول و سوابق تراکنش‌ها:</span>
              <span className="px-2 py-0.5 bg-rose-100 text-rose-800 rounded font-black text-xs">بدهی</span>
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="توضیحات اختیاری (مثلاً: مانده حساب از قبل، انتقال بدهی و...)"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white text-xs"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              انصراف
            </button>

            <button
              type="submit"
              disabled={isSubmitting || !selectedPatient || rawAmount <= 0}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer ${
                isSubmitting || !selectedPatient || rawAmount <= 0
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                  : 'bg-rose-600 hover:bg-rose-700 text-white'
              }`}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>در حال ثبت بدهی...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>ثبت بدهی در حساب بیمار</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
