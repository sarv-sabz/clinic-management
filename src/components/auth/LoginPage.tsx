import React, { useState } from 'react';
import {
  Stethoscope,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowLeft,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Building2,
  AlertTriangle
} from 'lucide-react';
import { authApi, type AuthUser } from '../../services/api';

interface LoginPageProps {
  onLoginSuccess: (user: AuthUser, token: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [canForceLogout, setCanForceLogout] = useState(false);

  const toEnglishDigits = (str: string): string => {
    if (!str) return '';
    const farsiDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    let res = str;
    for (let i = 0; i < 10; i++) {
      res = res.replaceAll(farsiDigits[i], String(i)).replaceAll(arabicDigits[i], String(i));
    }
    return res;
  };

  const handleSubmit = async (e?: React.FormEvent, force: boolean = false) => {
    if (e) e.preventDefault();
    const cleanUser = toEnglishDigits(username).trim();
    const cleanPass = toEnglishDigits(password).trim();
    if (!cleanUser || !cleanPass) {
      setErrorMessage('لطفاً نام کاربری و کلمه عبور را وارد نمایید.');
      return;
    }

    try {
      setIsLoading(true);
      setErrorMessage(null);
      if (!force) setCanForceLogout(false);

      const res = await authApi.login(cleanUser, cleanPass, force);
      if (res.success && res.user) {
        localStorage.setItem('clinic_auth_token', res.token);
        localStorage.setItem('clinic_auth_user', JSON.stringify(res.user));
        onLoginSuccess(res.user, res.token);
      } else {
        setErrorMessage('اطلاعات ورود نامعتبر است.');
      }
    } catch (err: any) {
      const msg = err.message || 'خطا در ارتباط با سرور. لطفاً اتصال شبکه را بررسی نمایید.';
      setErrorMessage(msg);
      if (err.status === 409 || err.body?.canForce || msg.includes('سیستم دیگری')) {
        setCanForceLogout(true);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickFill = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setErrorMessage(null);
    setCanForceLogout(false);
  };

  return (
    <div className="min-h-screen w-full bg-slate-950 flex items-center justify-center p-4 sm:p-6 font-vazirmatn relative overflow-hidden select-none">
      {/* Background medical glowing blobs */}
      <div className="absolute -top-32 -right-32 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-3xl h-96 bg-slate-900/40 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-tr from-teal-500 to-indigo-600 shadow-xl shadow-teal-500/20 text-white mb-4">
            <Stethoscope className="w-8 h-8" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            سامانه جامع مدیریت کلینیک
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-2 font-medium">
            ورود پرسنل پذیرش و کادر درمان
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-black/50">
          <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-5">
            {/* Error Message Box */}
            {errorMessage && (
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs sm:text-sm leading-relaxed animate-in fade-in duration-200">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <span className="flex-1">{errorMessage}</span>
                </div>
                {canForceLogout && (
                  <div className="mt-3 pt-2.5 border-t border-rose-500/20">
                    <p className="text-[11px] text-rose-200/80 mb-2">
                      اگر سیستم قبلی بدون خروج بسته شده یا فراموش کرده‌اید خارج شوید، می‌توانید نشست قبلی را غیرفعال کرده و وارد شوید:
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSubmit(undefined, true)}
                      disabled={isLoading}
                      className="w-full py-2 px-3 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50"
                    >
                      <AlertTriangle className="w-4 h-4" />
                      <span>خروج اضطراری از سیستم قبلی و ورود به حساب</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Username Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-300 mr-1">
                نام کاربری
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                  <User className="w-5 h-5" />
                </div>
                <input
                  type="text"
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="نام کاربری (مثلاً doctor یا shojaii)"
                  disabled={isLoading}
                  autoComplete="username"
                  className="w-full pr-11 pl-4 py-3 bg-slate-950/70 border border-slate-700/80 rounded-2xl text-white placeholder-slate-500 text-sm focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all"
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-300 mr-1">
                کلمه عبور
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-5 h-5" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  disabled={isLoading}
                  autoComplete="current-password"
                  className="w-full pr-11 pl-11 py-3 bg-slate-950/70 border border-slate-700/80 rounded-2xl text-white placeholder-slate-500 text-sm focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                  title={showPassword ? 'مخفی کردن کلمه عبور' : 'نمایش کلمه عبور'}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 py-3.5 px-4 rounded-2xl bg-gradient-to-r from-teal-500 to-indigo-600 hover:from-teal-400 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-teal-500/20 hover:shadow-teal-500/30 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>در حال بررسی اطلاعات...</span>
                </>
              ) : (
                <>
                  <span>ورود به سامانه</span>
                  <ArrowLeft className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Quick Secretary Access Bar - 4 Secretaries ONLY */}
          <div className="mt-6 pt-5 border-t border-slate-800/80">
            <span className="text-[11px] font-bold text-slate-400 block mb-2.5 text-center">
              ورود سریع پرسنل پذیرش (انتخاب حساب منشی):
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleQuickFill('shojaii', '123shoja')}
                className="p-2.5 rounded-xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-purple-500/40 text-right transition-all group cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-purple-400">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>خانم شجاعی</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 font-mono">shojaii</div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickFill('rajabi', '123rajab')}
                className="p-2.5 rounded-xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-sky-500/40 text-right transition-all group cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>خانم رجبی</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 font-mono">rajabi</div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickFill('mirzaii', '123mir')}
                className="p-2.5 rounded-xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/40 text-right transition-all group cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>خانم میرزائی</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 font-mono">mirzaii</div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickFill('attar', '123atta')}
                className="p-2.5 rounded-xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/40 text-right transition-all group cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>خانم عطار</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 font-mono">attar</div>
              </button>
            </div>

            {/* Doctor Login Note */}
            
          </div>
        </div>

        {/* Security Footer Note */}
        <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-slate-400">
          <ShieldCheck className="w-4 h-4 text-teal-400/80" />
          <span>اتصال امن رمزنگاری‌شده • کلیه دسترسی‌ها در سطح سرور کنترل می‌شوند</span>
        </div>
      </div>
    </div>
  );
};
