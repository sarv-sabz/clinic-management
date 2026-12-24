import React from 'react';
import { AlertCircle, ArrowRight, Home } from 'lucide-react';
import { navigate } from '../../router/hashRouter';

interface RouteNotFoundViewProps {
 theme?: 'dark' | 'light';
 attemptedPath?: string;
 fallbackPath?: string;
 fallbackLabel?: string;
}

export const RouteNotFoundView: React.FC<RouteNotFoundViewProps> = ({
 theme = 'dark',
 attemptedPath = window?.location?.hash || '',
 fallbackPath = '#/doctor',
 fallbackLabel = 'بازگشت به صفحه اصلی'
}) => {
 const isDark = theme === 'dark';

 return (
 <div className={`w-full max-w-xl mx-auto my-12 p-8 rounded-3xl border transition-all text-center ${
 isDark
 ? 'bg-slate-900/90 border-slate-800 text-slate-100 shadow-2xl shadow-black/50'
 : 'bg-white border-slate-200 text-slate-800 shadow-xl'
 }`}>
 <div className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center mb-5 ${
 isDark ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-rose-50 text-rose-600 border border-rose-200'
 }`}>
 <AlertCircle className="w-8 h-8" />
 </div>

 <h2 className="text-xl font-black mb-2">مسیر مورد نظر یافت نشد</h2>
 <p className={`text-xs mb-6 max-w-md mx-auto leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
 آدرس درخواستی شما در سامانه وجود ندارد یا ممکن است تغییر کرده باشد.
 </p>

 {attemptedPath && (
 <div className={`text-[11px] px-3 py-2 rounded-xl mb-6 inline-block dir-ltr ${
 isDark ? 'bg-slate-950 text-slate-400 border border-slate-800' : 'bg-slate-100 text-slate-600 border border-slate-200'
 }`}>
 {attemptedPath}
 </div>
 )}

 <div className="flex items-center justify-center gap-3">
 <button
 onClick={() => navigate(fallbackPath)}
 className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-indigo-600 hover:from-teal-600 hover:to-indigo-700 text-white font-bold text-xs shadow-md hover:shadow-lg transition-all flex items-center gap-2 cursor-pointer"
 >
 <Home className="w-4 h-4" />
 <span>{fallbackLabel}</span>
 </button>

 <button
 onClick={() => window.history.back()}
 className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
 isDark
 ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
 : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
 }`}
 >
 <ArrowRight className="w-4 h-4" />
 <span>صفحه قبلی</span>
 </button>
 </div>
 </div>
 );
};
