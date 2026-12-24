import React from 'react';
import { 
  X, 
  AlertTriangle, 
  ArrowLeft, 
  Check, 
  ShieldAlert, 
  FileEdit, 
  FolderKanban, 
  User, 
  HeartPulse 
} from 'lucide-react';
import type { PatientChangeItem } from '../../utils/patientChangeDiff';

export interface PatientEditConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  patientName: string;
  changes: PatientChangeItem[];
  isSubmitting?: boolean;
}

export const PatientEditConfirmationModal: React.FC<PatientEditConfirmationModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  patientName,
  changes,
  isSubmitting = false
}) => {
  if (!isOpen) return null;

  const fileChanges = changes.filter(c => c.category === 'file_number');
  const personalChanges = changes.filter(c => c.category === 'personal');
  const medicalChanges = changes.filter(c => c.category === 'medical');

  const hasFileRemoval = fileChanges.some(c => c.type === 'removed');
  const hasFileChange = fileChanges.some(c => c.type === 'changed');

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-100 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-2xs">
              <FileEdit className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm">تأیید و بازبینی تغییرات مشخصات</h3>
              <p className="text-[11px] text-slate-300 font-medium">
                بیمار: <span className="font-bold text-white">{patientName}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body - Scrollable */}
        <div className="p-6 space-y-4 overflow-y-auto text-xs flex-1">

          {/* Critical Warning if any file number is removed */}
          {hasFileRemoval && (
            <div className="bg-rose-50 border-2 border-rose-300 p-3.5 rounded-2xl flex items-start gap-2.5 text-rose-950 font-semibold shadow-xs">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-black text-rose-900 text-xs">⚠️ هشدار آزادسازی شماره پرونده فیزیکی</p>
                <p className="text-[11px] text-rose-800 leading-relaxed font-normal">
                  شما در حال <strong>حذف</strong> شماره پرونده فیزیکی این بیمار هستید. با این اقدام، شماره پرونده در سیستم آزاد می‌شود و ممکن است به بیمار دیگری اختصاص یابد؛ همچنین پوشه کاغذی در قفسه بایگانی فاقد شماره خواهد شد.
                </p>
              </div>
            </div>
          )}

          {/* Warning if file number changed */}
          {!hasFileRemoval && hasFileChange && (
            <div className="bg-amber-50 border border-amber-300 p-3 rounded-2xl flex items-start gap-2.5 text-amber-950 text-[11px] font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed font-normal">
                شماره پرونده فیزیکی بیمار در حال تغییر است. لطفاً شماره روی جلد پرونده کاغذی را در قفسه بایگانی نیز اصلاح فرمایید.
              </p>
            </div>
          )}

          {/* Group 1: Physical File Numbers */}
          {fileChanges.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-700 text-xs pb-1 border-b border-slate-100">
                <FolderKanban className="w-4 h-4 text-indigo-600" />
                <span>شماره پرونده‌های فیزیکی مطب‌ها</span>
                <span className="text-[10px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded-full mr-auto">
                  {fileChanges.length} مورد
                </span>
              </div>
              <div className="space-y-2">
                {fileChanges.map((change) => (
                  <ChangeRow key={change.key} change={change} />
                ))}
              </div>
            </div>
          )}

          {/* Group 2: Personal & Identity Info */}
          {personalChanges.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-700 text-xs pb-1 border-b border-slate-100">
                <User className="w-4 h-4 text-teal-600" />
                <span>مشخصات فردی و هویتی</span>
                <span className="text-[10px] bg-teal-50 text-teal-700 px-1.5 py-0.5 rounded-full mr-auto">
                  {personalChanges.length} مورد
                </span>
              </div>
              <div className="space-y-2">
                {personalChanges.map((change) => (
                  <ChangeRow key={change.key} change={change} />
                ))}
              </div>
            </div>
          )}

          {/* Group 3: Medical Notes */}
          {medicalChanges.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-700 text-xs pb-1 border-b border-slate-100">
                <HeartPulse className="w-4 h-4 text-rose-600" />
                <span>هشدارهای پزشکی و بالینی</span>
                <span className="text-[10px] bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded-full mr-auto">
                  {medicalChanges.length} مورد
                </span>
              </div>
              <div className="space-y-2">
                {medicalChanges.map((change) => (
                  <ChangeRow key={change.key} change={change} />
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl font-bold text-xs transition-colors cursor-pointer"
          >
            بازگشت و اصلاح
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs text-white transition-all flex items-center gap-2 cursor-pointer shadow-sm ${
              hasFileRemoval 
                ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-200' 
                : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200'
            } disabled:opacity-50`}
          >
            {isSubmitting ? (
              <span>در حال ذخیره...</span>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>تأیید نهایی و ذخیره</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
};

interface ChangeRowProps {
  change: PatientChangeItem;
}

const ChangeRow: React.FC<ChangeRowProps> = ({ change }) => {
  const getBadge = () => {
    switch (change.type) {
      case 'added':
        return (
          <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-md">
            ثبت جدید
          </span>
        );
      case 'changed':
        return (
          <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-md">
            تغییر مقدار
          </span>
        );
      case 'removed':
        return (
          <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded-md">
            حذف شده
          </span>
        );
    }
  };

  const getNewValClass = () => {
    switch (change.type) {
      case 'added':
        return 'bg-emerald-50 text-emerald-800 border-emerald-300';
      case 'changed':
        return 'bg-amber-50 text-amber-900 border-amber-300';
      case 'removed':
        return 'bg-rose-50 text-rose-900 border-rose-300 font-bold';
    }
  };

  return (
    <div className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200 space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="font-bold text-slate-800 text-xs">{change.label}:</span>
        {getBadge()}
      </div>

      <div className="flex items-center gap-2 text-xs pt-0.5">
        {/* Old Value */}
        <div className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-500 line-through truncate text-right">
          {change.oldValue}
        </div>

        {/* Arrow */}
        <ArrowLeft className="w-4 h-4 text-slate-400 shrink-0" />

        {/* New Value */}
        <div className={`flex-1 border rounded-lg px-2.5 py-1.5 font-bold truncate text-right ${getNewValClass()}`}>
          {change.newValue}
        </div>
      </div>
    </div>
  );
};
