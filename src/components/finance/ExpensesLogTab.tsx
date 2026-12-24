import React, { useState, useEffect } from 'react';
import { useClinic } from '../../context/ClinicContext';
import { formatCurrency, toFarsiDigits, formatJalaliDateDisplay } from '../../utils/persianUtils';
import { Plus, Sparkles, Stethoscope, Building2, Edit2, X, AlertTriangle, Zap } from 'lucide-react';
import { MoneyInput } from '../common/MoneyInput';
import type { ClinicExpense, ClinicScope } from '../../types';

interface EditExpenseModalProps {
 expense: ClinicExpense;
 onClose: () => void;
 onSave: (id: string, data: Partial<ClinicExpense>) => Promise<any>;
 categories: { id: string; name: string }[];
}

const EditExpenseModal: React.FC<EditExpenseModalProps> = ({
 expense,
 onClose,
 onSave,
 categories
}) => {
 const isAutomated = expense.id.startsWith('exp-inv-') ||
 expense.id.startsWith('exp-cmt-') ||
 Boolean(expense.description && expense.description.includes('سند تسویه تعهد'));
 const isManual = /^exp-\d+$/.test(expense.id) && !isAutomated;
 const isLocked = !isManual;

 const [title, setTitle] = useState(expense.title || '');
 const [category, setCategory] = useState(expense.category || 'consumables');
 const [amount, setAmount] = useState<number>(expense.amount || 0);
 const [date, setDate] = useState(expense.date || '');
 const [practice, setPractice] = useState<ClinicScope>(expense.practice || 'unified');
 const [receiptNumber, setReceiptNumber] = useState(expense.receiptNumber || '');
 const [description, setDescription] = useState(expense.description || '');
 const [error, setError] = useState<string | null>(null);
 const [isSubmitting, setIsSubmitting] = useState(false);

 useEffect(() => {
 setTitle(expense.title || '');
 setCategory(expense.category || 'consumables');
 setAmount(expense.amount || 0);
 setDate(expense.date || '');
 setPractice(expense.practice || 'unified');
 setReceiptNumber(expense.receiptNumber || '');
 setDescription(expense.description || '');
 setError(null);
 }, [expense]);

 const handleSubmit = async (e: React.FormEvent) => {
 e.preventDefault();
 setError(null);

 if (!title.trim()) {
 setError('عنوان هزینه نمی‌تواند خالی باشد.');
 return;
 }

 if (isManual) {
 if (!amount || amount <= 0) {
 setError('مبلغ هزینه باید یک عدد صحیح بزرگتر از صفر باشد.');
 return;
 }
 if (!date.trim()) {
 setError('تاریخ هزینه الزامی است.');
 return;
 }
 }

 setIsSubmitting(true);
 try {
 const payload: Partial<ClinicExpense> = {
 title: title.trim(),
 receiptNumber: receiptNumber.trim() || undefined,
 description: description.trim() || undefined
 };

 if (isManual) {
 payload.amount = typeof amount === 'number' ? Math.round(amount) : parseInt(amount, 10);
 payload.category = category;
 payload.practice = practice;
 payload.date = date.trim();
 }

 await onSave(expense.id, payload);
 onClose();
 } catch (err: any) {
 setError(err.message || 'خطا در ویرایش هزینه');
 } finally {
 setIsSubmitting(false);
 }
 };

 return (
 <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
 <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-150">
 
 <div className="flex items-center justify-between border-b border-slate-100 pb-3">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
 <Edit2 className="w-4 h-4" />
 </div>
 <div>
 <h3 className="text-sm font-bold text-slate-800">ویرایش هزینه عملیاتی</h3>
 <p className="text-[11px] text-slate-400 font-medium">دفتر هزینه‌های کلینیک</p>
 </div>
 </div>
 <button
 type="button"
 onClick={onClose}
 className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
 >
 <X className="w-5 h-5" />
 </button>
 </div>

 {isLocked && (
 <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 text-xs leading-relaxed flex items-start gap-2.5">
 <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
 <div>
 <span className="font-bold">هزینه خودکار / دارای اتصال مبدأ:</span>
 <p className="text-[11px] text-amber-800 mt-0.5">
 {expense.id.startsWith('exp-inv-')
 ? 'این هزینه متصل به فاکتور خرید انبار است.'
 : expense.id.startsWith('exp-cmt-')
 ? 'این هزینه متصل به سند تسویه تعهدات کلینیک است.'
 : 'این هزینه دارای منشأ سیستمی یا نامشخص است.'}{' '}
 فیلدهای مالی (مبلغ، دسته‌بندی، مطب و تاریخ) قفل هستند و فقط عنوان، شماره رسید و توضیحات قابل ویرایش می‌باشند.
 </p>
 </div>
 </div>
 )}

 {/* Audit info: ID & RecordedBy */}
 <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-[11px]">
 <div>
 <span className="text-slate-500 font-medium">شناسه: </span>
 <span className=" font-bold text-slate-700">{expense.id}</span>
 </div>
 <div>
 <span className="text-slate-500 font-medium">ثبت‌کننده اولیه: </span>
 <span className="font-bold text-slate-700">{expense.recordedBy}</span>
 </div>
 </div>

 {error && (
 <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold">
 {error}
 </div>
 )}

 <form onSubmit={handleSubmit} className="space-y-3 text-xs">
 
 <div>
 <label className="block font-bold text-slate-700 mb-1">عنوان هزینه:</label>
 <input
 type="text"
 required
 value={title}
 onChange={(e) => setTitle(e.target.value)}
 className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white transition-colors"
 />
 </div>

 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="block font-bold text-slate-700 mb-1">
 دسته‌بندی هزینه:
 {isLocked && <span className="text-[10px] text-amber-600 mr-1">(قفل)</span>}
 </label>
 <select
 disabled={isLocked}
 value={category}
 onChange={(e) => setCategory(e.target.value)}
 className={`w-full border rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none ${
 isLocked ? 'bg-slate-100 border-slate-200 cursor-not-allowed opacity-75' : 'bg-slate-50 border-slate-300'
 }`}
 >
 {categories.map(cat => (
 <option key={cat.id} value={cat.id}>{cat.name}</option>
 ))}
 </select>
 </div>

 <div>
 <label className="block font-bold text-slate-700 mb-1">
 مبلغ (تومان):
 {isLocked && <span className="text-[10px] text-amber-600 mr-1">(قفل)</span>}
 </label>
 {isLocked ? (
 <input
 type="text"
 disabled
 value={formatCurrency(amount)}
 className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-rose-700 cursor-not-allowed opacity-75"
 />
 ) : (
 <MoneyInput
 value={amount}
 onChange={(val) => setAmount(val)}
 unit="تومان"
 className="text-xs font-bold text-rose-700 bg-slate-50"
 />
 )}
 </div>
 </div>

 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="block font-bold text-slate-700 mb-1">
 مطب مربوطه:
 {isLocked && <span className="text-[10px] text-amber-600 mr-1">(قفل)</span>}
 </label>
 <select
 disabled={isLocked}
 value={practice}
 onChange={(e) => setPractice(e.target.value as any)}
 className={`w-full border rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none ${
 isLocked ? 'bg-slate-100 border-slate-200 cursor-not-allowed opacity-75' : 'bg-slate-50 border-slate-300'
 }`}
 >
 <option value="aesthetic">مطب ۱ (زیبایی)</option>
 <option value="dental">مطب ۲ (دندانپزشکی)</option>
                <option value="laser">اپراتور لیزر</option>
 <option value="unified">مشاع (کل کلینیک)</option>
 </select>
 </div>

 <div>
 <label className="block font-bold text-slate-700 mb-1">
 تاریخ (شمسی):
 {isLocked && <span className="text-[10px] text-amber-600 mr-1">(قفل)</span>}
 </label>
 <input
 type="text"
 disabled={isLocked}
 value={date}
 onChange={(e) => setDate(e.target.value)}
 placeholder="مثلا: 1405-08-01"
 className={`w-full border rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none ${
 isLocked ? 'bg-slate-100 border-slate-200 cursor-not-allowed opacity-75' : 'bg-slate-50 border-slate-300'
 }`}
 />
 </div>
 </div>

 <div>
 <label className="block font-bold text-slate-700 mb-1">شماره فاکتور / رسید خرید:</label>
 <input
 type="text"
 value={receiptNumber}
 onChange={(e) => setReceiptNumber(e.target.value)}
 placeholder="مثلا: REC-9921"
 className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none"
 />
 </div>

 <div>
 <label className="block font-bold text-slate-700 mb-1">توضیحات و یادداشت:</label>
 <textarea
 rows={2}
 value={description}
 onChange={(e) => setDescription(e.target.value)}
 placeholder="توضیحات اختیاری..."
 className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none resize-none"
 />
 </div>

 <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
 <button
 type="button"
 onClick={onClose}
 disabled={isSubmitting}
 className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors"
 >
 انصراف
 </button>
 <button
 type="submit"
 disabled={isSubmitting}
 className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
 >
 {isSubmitting ? 'در حال ذخیره...' : 'ذخیره تغییرات'}
 </button>
 </div>

 </form>

 </div>
 </div>
 );
};

export const ExpensesLogTab: React.FC = () => {
 const { scope, expenses, expenseCategories, setIsNewExpenseOpen, updateExpense } = useClinic();
 const [editingExpense, setEditingExpense] = useState<ClinicExpense | null>(null);

 const filteredExpenses = expenses.filter(e => scope === 'unified' || e.practice === scope || e.practice === 'unified');
 const totalExpensesAmount = filteredExpenses.reduce((sum, e) => sum + e.amount, 0);

 const fallbackCategoryLabels: Record<string, string> = {
 consumables: 'مواد مصرفی مطب',
 rent: 'اجاره و رهن',
 salaries: 'حقوق و پرسنل',
 equipment: 'تجهیزات و تعمیرات',
 utilities: 'قبوض و نگهداری',
 other: 'متفرقه'
 };

 const getCategoryName = (catId: string) => {
 const matched = expenseCategories.find(c => c.id === catId);
 if (matched) return matched.name;
 return fallbackCategoryLabels[catId] || catId;
 };

 return (
 <div className="space-y-4">

 {/* Top Banner */}
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
 <div>
 <h3 className="text-sm font-bold text-slate-800">دفتر هزینه‌های جاری و عملیاتی کلینیک</h3>
 <p className="text-xs text-slate-500 font-medium mt-0.5">
 مجموع هزینه‌های ثبت‌شده: <strong className="text-rose-600 font-black">{formatCurrency(totalExpensesAmount)}</strong>
 </p>
 </div>

 <button
 onClick={() => setIsNewExpenseOpen(true)}
 className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
 >
 <Plus className="w-4 h-4" />
 <span>+ ثبت هزینه جدید</span>
 </button>
 </div>

 {/* Expenses Table */}
 <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
 <div className="overflow-x-auto">
 <table className="w-full text-xs text-right">
 <thead>
 <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
 <th className="py-3 px-4">تاریخ ثبت</th>
 <th className="py-3 px-4">عنوان هزینه</th>
 <th className="py-3 px-4">دسته‌بندی</th>
 <th className="py-3 px-4">مطب مربوطه</th>
 <th className="py-3 px-4 text-rose-600">مبلغ (تومان)</th>
 <th className="py-3 px-4">ثبت‌کننده</th>
 <th className="py-3 px-4">شماره فاکتور / رسید</th>
 <th className="py-3 px-4 text-center">عملیات</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
 {filteredExpenses.map((exp) => (
 <tr key={exp.id} className="hover:bg-slate-50 transition-colors">
 <td className="py-3.5 px-4 font-bold text-slate-800 dir-ltr">{formatJalaliDateDisplay(exp.date)}</td>
 <td className="py-3.5 px-4 font-bold text-slate-900">{exp.title}</td>
 <td className="py-3.5 px-4">
 <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg font-semibold text-[11px]">
 {getCategoryName(exp.category)}
 </span>
 </td>
 <td className="py-3.5 px-4">
 {exp.practice === 'aesthetic' && (
 <span className="text-indigo-600 font-semibold flex items-center gap-1">
 <Sparkles className="w-3 h-3" /> زیبایی
 </span>
 )}
 {exp.practice === 'dental' && (
 <span className="text-teal-600 font-semibold flex items-center gap-1">
 <Stethoscope className="w-3 h-3" /> دندانپزشکی
 </span>
 )}
 {exp.practice === 'laser' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200">
                          <Zap className="w-3 h-3 text-fuchsia-500" /> لیزر
                        </span>
                      )}
                      {exp.practice === 'unified' && (
 <span className="text-blue-600 font-semibold flex items-center gap-1">
 <Building2 className="w-3 h-3" /> مشاع (کل کلینیک)
 </span>
 )}
 </td>
 <td className="py-3.5 px-4 font-black text-rose-600 text-sm">
 {formatCurrency(exp.amount)}
 </td>
 <td className="py-3.5 px-4 text-slate-500">{exp.recordedBy}</td>
 <td className="py-3.5 px-4 text-slate-500">{exp.receiptNumber ? toFarsiDigits(exp.receiptNumber) : '-'}</td>
 <td className="py-3.5 px-4 text-center">
 <button
 type="button"
 onClick={() => setEditingExpense(exp)}
 className="p-1.5 text-indigo-600 hover:text-indigo-900 hover:bg-indigo-50 rounded-lg transition-colors"
 title="ویرایش هزینه"
 >
 <Edit2 className="w-4 h-4" />
 </button>
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>

 {/* Edit Modal */}
 {editingExpense && (
 <EditExpenseModal
 expense={editingExpense}
 onClose={() => setEditingExpense(null)}
 onSave={updateExpense}
 categories={expenseCategories}
 />
 )}

 </div>
 );
};
