import React, { useState, useEffect, useRef } from 'react';
import {
 Palette,
 Monitor,
 CheckCircle2,
 XCircle,
 AlertTriangle,
 Copy,
 Check,
 UserCheck,
 Eye,
 Layers,
 Sparkles,
 Info,
 RefreshCw,
 Download,
 FileText,
 ChevronDown,
 ChevronUp,
 Zap,
 Activity,
 Flame,
 MousePointer,
 Radio,
 Sliders,
 Grid3X3,
 Stethoscope
} from 'lucide-react';

interface DiagnosticResult {
 timestamp: string;
 browserName: string;
 browserVersion: string;
 osName: string;
 userAgent: string;
 supportsOklch: boolean;
 supportsColorMix: boolean;
 supportsLinearGradient: boolean;
 supportsCssVariables: boolean;
 supportsBackdropFilter: boolean;
 supportsShadow2xs: boolean;
 supportsDisplayGrid: boolean;
 devicePixelRatio: number;
 screenResolution: string;
 colorDepth: number;
 forcedColors: boolean;
 gpuRenderer: string;
}

// -------------------------------------------------------------
// Component: Animated Thinking Grid ("A board that looks like it is thinking")
// -------------------------------------------------------------
const AnimatedThinkingGrid: React.FC = () => {
 const [hoveredCell, setHoveredCell] = useState<{ col: number; row: number } | null>(null);
 const [activeThinkingNodes, setActiveThinkingNodes] = useState<number[]>([]);
 const [gridMode, setGridMode] = useState<'thinking' | 'intense' | 'waves'>('thinking');

 const COLS = 16;
 const ROWS = 8;
 const TOTAL_CELLS = COLS * ROWS;

 useEffect(() => {
 const intervalMs = gridMode === 'intense' ? 700 : 1300;
 const interval = setInterval(() => {
 const count = gridMode === 'intense' ? 12 : 6;
 const nodes: number[] = [];
 for (let i = 0; i < count; i++) {
 nodes.push(Math.floor(Math.random() * TOTAL_CELLS));
 }
 setActiveThinkingNodes(nodes);
 }, intervalMs);

 return () => clearInterval(interval);
 }, [gridMode, TOTAL_CELLS]);

 const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
 const rect = e.currentTarget.getBoundingClientRect();
 const x = e.clientX - rect.left;
 const y = e.clientY - rect.top;
 const col = Math.floor((x / rect.width) * COLS);
 const row = Math.floor((y / rect.height) * ROWS);
 if (col >= 0 && col < COLS && row >= 0 && row < ROWS) {
 setHoveredCell({ col, row });
 }
 };

 const handleMouseLeave = () => {
 setHoveredCell(null);
 };

 return (
 <div className="space-y-3">
 {/* Grid Controller Bar */}
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 p-3.5 rounded-2xl border border-slate-800 text-xs">
 <div className="flex items-center gap-2">
 <Activity className="w-4 h-4 text-emerald-400 animate-pulse" />
 <span className="font-bold text-white">Animated Thinking Grid</span>
 <span className="text-[10px] text-slate-400 hidden md:inline">
 A board that looks like it is thinking: behind status pages & dashboards.
 </span>
 </div>

 <div className="flex items-center gap-1.5 self-end sm:self-auto">
 <button
 type="button"
 onClick={() => setGridMode('thinking')}
 className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
 gridMode === 'thinking' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'
 }`}
 >
 تفکر نرمال
 </button>
 <button
 type="button"
 onClick={() => setGridMode('intense')}
 className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
 gridMode === 'intense' ? 'bg-purple-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'
 }`}
 >
 پردازش سنگین
 </button>
 </div>
 </div>

 {/* The Interactive Grid Area */}
 <div
 onMouseMove={handleMouseMove}
 onMouseLeave={handleMouseLeave}
 className="relative w-full h-72 sm:h-80 bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 p-2 shadow-2xl select-none flex flex-col justify-between"
 >
 {/* Ambient background glow */}
 <div className="absolute inset-0 bg-radial from-indigo-950/30 via-slate-950/80 to-slate-950 pointer-events-none" />

 {/* The Grid of Cells */}
 <div
 className="relative w-full h-full grid gap-1.5 z-10"
 style={{
 gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
 gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))`
 }}
 >
 {Array.from({ length: TOTAL_CELLS }).map((_, index) => {
 const col = index % COLS;
 const row = Math.floor(index / COLS);

 let dist = 999;
 if (hoveredCell) {
 dist = Math.hypot(col - hoveredCell.col, row - hoveredCell.row);
 }

 const isDirectHover = dist < 0.6;
 const isNeighbor1 = dist >= 0.6 && dist < 1.6;
 const isNeighbor2 = dist >= 1.6 && dist < 2.5;
 const isThinking = activeThinkingNodes.includes(index);

 let cellClass = 'bg-slate-900/40 border border-slate-800/40';

 if (isDirectHover) {
 cellClass = 'bg-indigo-500 border-indigo-200 shadow-[0_0_18px_rgba(99,102,241,0.9)] scale-110 z-20 transition-all duration-75';
 } else if (isNeighbor1) {
 cellClass = 'bg-indigo-500/40 border-indigo-400/60 shadow-[0_0_10px_rgba(99,102,241,0.4)] scale-105 z-10 transition-all duration-100';
 } else if (isNeighbor2) {
 cellClass = 'bg-indigo-500/20 border-indigo-500/30 transition-all duration-150';
 } else if (isThinking) {
 cellClass = gridMode === 'intense'
 ? 'bg-purple-500/40 border-purple-400/50 shadow-[0_0_8px_rgba(168,85,247,0.5)] transition-all duration-700'
 : 'bg-teal-500/30 border-teal-400/40 shadow-[0_0_8px_rgba(20,184,166,0.4)] transition-all duration-1000';
 }

 return (
 <div
 key={index}
 className={`rounded-md transition-colors ${cellClass}`}
 />
 );
 })}
 </div>

 {/* Overlay Instruction Label */}
 <div className="relative z-20 flex items-center justify-between px-3 py-1.5 bg-slate-900/90 backdrop-blur-md rounded-xl border border-slate-800 text-[11px] text-slate-300">
 <div className="flex items-center gap-1.5">
 <MousePointer className="w-3.5 h-3.5 text-indigo-400" />
 <span>ماوس را روی این گرید حرکت دهید: <strong>The cell under the pointer answers too!</strong></span>
 </div>
 <span className="text-emerald-400 text-[10px]">Active Thinking Nodes: {activeThinkingNodes.length}</span>
 </div>
 </div>
 </div>
 );
};

// -------------------------------------------------------------
// Component: Spotlight Reveal Card (Cursor-following glow border)
// -------------------------------------------------------------
interface RevealCardProps {
 title: string;
 subtitle: string;
 tag: string;
 Icon: any;
 accentColor: 'indigo' | 'amber' | 'teal';
}

const SpotlightRevealCard: React.FC<RevealCardProps> = ({ title, subtitle, tag, Icon, accentColor }) => {
 const cardRef = useRef<HTMLDivElement>(null);
 const [mousePos, setMousePos] = useState({ x: -1000, y: -1000 });
 const [isHovered, setIsHovered] = useState(false);

 const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
 if (!cardRef.current) return;
 const rect = cardRef.current.getBoundingClientRect();
 setMousePos({
 x: e.clientX - rect.left,
 y: e.clientY - rect.top
 });
 };

 const colorConfig = {
 indigo: {
 spotlight: 'rgba(99, 102, 241, 0.25)',
 borderGlow: 'rgba(129, 140, 248, 0.6)',
 tagBg: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
 iconBg: 'bg-indigo-600/30 text-indigo-300 border-indigo-500/40'
 },
 amber: {
 spotlight: 'rgba(245, 158, 11, 0.25)',
 borderGlow: 'rgba(251, 191, 36, 0.6)',
 tagBg: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
 iconBg: 'bg-amber-600/30 text-amber-300 border-amber-500/40'
 },
 teal: {
 spotlight: 'rgba(20, 184, 166, 0.25)',
 borderGlow: 'rgba(45, 212, 191, 0.6)',
 tagBg: 'bg-teal-500/20 text-teal-300 border-teal-500/30',
 iconBg: 'bg-teal-600/30 text-teal-300 border-teal-500/40'
 }
 };

 const cfg = colorConfig[accentColor];

 return (
 <div
 ref={cardRef}
 onMouseMove={handleMouseMove}
 onMouseEnter={() => setIsHovered(true)}
 onMouseLeave={() => {
 setIsHovered(false);
 setMousePos({ x: -1000, y: -1000 });
 }}
 className="relative p-5 rounded-2xl bg-slate-900 border border-slate-800 text-white overflow-hidden transition-all duration-200 group cursor-pointer shadow-lg hover:shadow-2xl"
 style={{
 boxShadow: isHovered ? `0 10px 30px -10px ${cfg.spotlight}` : undefined
 }}
 >
 {/* Spotlight Radial Background Glow */}
 <div
 className="pointer-events-none absolute -inset-px opacity-0 group-hover:opacity-100 transition-opacity duration-300"
 style={{
 background: `radial-gradient(280px circle at ${mousePos.x}px ${mousePos.y}px, ${cfg.spotlight}, transparent 70%)`
 }}
 />

 {/* Spotlight Border Follower */}
 <div
 className="pointer-events-none absolute -inset-px rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"
 style={{
 border: '1.5px solid transparent',
 background: `radial-gradient(180px circle at ${mousePos.x}px ${mousePos.y}px, ${cfg.borderGlow}, transparent 70%) border-box`,
 WebkitMask: 'linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0)',
 WebkitMaskComposite: 'destination-out',
 maskComposite: 'exclude'
 }}
 />

 {/* Card Content */}
 <div className="relative z-10 space-y-3">
 <div className="flex items-center justify-between">
 <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${cfg.tagBg}`}>
 {tag}
 </span>
 <div className={`w-9 h-9 rounded-xl flex items-center justify-center border ${cfg.iconBg} group-hover:scale-110 transition-transform`}>
 <Icon className="w-4 h-4" />
 </div>
 </div>

 <div>
 <h4 className="text-sm font-black text-white group-hover:text-indigo-200 transition-colors">
 {title}
 </h4>
 <p className="text-xs text-slate-400 mt-1 leading-relaxed">
 {subtitle}
 </p>
 </div>

 <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
 <span>افکت: Mouse Spotlight Reveal</span>
 <span className=" text-[10px] text-slate-400">({mousePos.x >= 0 ? `${mousePos.x}, ${mousePos.y}` : 'خارج'})</span>
 </div>
 </div>
 </div>
 );
};

// -------------------------------------------------------------
// Main Component: ColorTestLab
// -------------------------------------------------------------
export const ColorTestLab: React.FC = () => {
 const [activeTab, setActiveTab] = useState<'all' | 'colors' | 'pure_anim' | 'color_anim' | 'reveal_grid'>('all');
 const [copied, setCopied] = useState(false);
 const [downloaded, setDownloaded] = useState(false);
 const [showRawReport, setShowRawReport] = useState(false);
 const [diag, setDiag] = useState<DiagnosticResult | null>(null);

 const runDiagnostics = () => {
 const ua = navigator.userAgent;
 let browserName = 'نامشخص';
 let browserVersion = 'نامشخص';

 if (ua.includes('Edg/')) {
 browserName = 'Microsoft Edge';
 browserVersion = ua.split('Edg/')[1]?.split(' ')[0] || '';
 } else if (ua.includes('Chrome/')) {
 browserName = 'Google Chrome / Chromium';
 browserVersion = ua.split('Chrome/')[1]?.split(' ')[0] || '';
 } else if (ua.includes('Firefox/')) {
 browserName = 'Mozilla Firefox';
 browserVersion = ua.split('Firefox/')[1]?.split(' ')[0] || '';
 } else if (ua.includes('Safari/') && !ua.includes('Chrome/')) {
 browserName = 'Apple Safari';
 browserVersion = ua.split('Version/')[1]?.split(' ')[0] || '';
 }

 let osName = 'نامشخص';
 if (ua.includes('Windows NT 10.0')) osName = 'Windows 10 / 11';
 else if (ua.includes('Windows NT 6.3')) osName = 'Windows 8.1';
 else if (ua.includes('Windows NT 6.2')) osName = 'Windows 8';
 else if (ua.includes('Windows NT 6.1')) osName = 'Windows 7 (کروم به نسخه ۱۰۹ محدود است)';
 else if (ua.includes('Mac OS X')) osName = 'macOS';
 else if (ua.includes('Linux')) osName = 'Linux';
 else if (ua.includes('Android')) osName = 'Android';

 const supportsCss = (prop: string, val: string) => {
 if (typeof window !== 'undefined' && window.CSS && typeof window.CSS.supports === 'function') {
 try {
 return window.CSS.supports(prop, val);
 } catch {
 return false;
 }
 }
 return false;
 };

 const supportsOklch = supportsCss('color', 'oklch(0.5 0.2 180)');
 const supportsColorMix = supportsCss('color', 'color-mix(in srgb, red, blue)');
 const supportsLinearGradient = supportsCss('background-image', 'linear-gradient(to right, red, blue)');
 const supportsCssVariables = supportsCss('--test-var', '0');
 const supportsBackdropFilter = supportsCss('backdrop-filter', 'blur(10px)') || supportsCss('-webkit-backdrop-filter', 'blur(10px)');
 const supportsShadow2xs = supportsCss('box-shadow', '0 1px 2px 0 rgb(0 0 0 / 0.05)');
 const supportsDisplayGrid = supportsCss('display', 'grid');

 let forcedColors = false;
 if (typeof window !== 'undefined' && window.matchMedia) {
 try {
 forcedColors = window.matchMedia('(forced-colors: active)').matches;
 } catch {
 forcedColors = false;
 }
 }

 let gpuRenderer = 'نامشخص (شتاب سخت‌افزاری نامشخص یا غیرفعال)';
 try {
 const canvas = document.createElement('canvas');
 const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
 if (gl && 'getExtension' in gl) {
 const debugInfo = (gl as any).getExtension('WEBGL_debug_renderer_info');
 if (debugInfo) {
 gpuRenderer = (gl as any).getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || gpuRenderer;
 }
 }
 } catch {
 gpuRenderer = 'خطا در خواندن کارت گرافیک';
 }

 setDiag({
 timestamp: new Date().toLocaleString('fa-IR'),
 browserName,
 browserVersion,
 osName,
 userAgent: ua,
 supportsOklch,
 supportsColorMix,
 supportsLinearGradient,
 supportsCssVariables,
 supportsBackdropFilter,
 supportsShadow2xs,
 supportsDisplayGrid,
 devicePixelRatio: window.devicePixelRatio || 1,
 screenResolution: `${window.screen.width} × ${window.screen.height}`,
 colorDepth: window.screen.colorDepth || 24,
 forcedColors,
 gpuRenderer
 });
 };

 useEffect(() => {
 runDiagnostics();
 }, []);

 const generateReportText = () => {
 if (!diag) return '';
 return `======================================================================
گزارش جامع عیب‌یابی سازگاری مرورگر و سیستم منشی (بدون نیاز به دیتابیس)
تاریخ ثبت گزارش: ${diag.timestamp}
======================================================================

۱. مشخصات کلی سیستم:
--------------------------------------------------
- نام مرورگر: ${diag.browserName}
- نسخه مرورگر: ${diag.browserVersion}
- سیستم‌عامل: ${diag.osName}
- پردازنده گرافیکی / WebGL: ${diag.gpuRenderer}
- وضوح صفحه‌نمایش: ${diag.screenResolution} (Color Depth: ${diag.colorDepth}-bit)
- مقیاس پیکسلی ویندوز (DPR): ${diag.devicePixelRatio}
- حالت High Contrast ویندوز: ${diag.forcedColors ? 'فعال (ممکن است استایل‌های رنگی را پاک کند)' : 'غیرفعال (عادی)'}

۲. پشتیبانی امکانات CSS مدرن:
--------------------------------------------------
- رنگ‌های OKLCH (رنگ پیش‌فرض تیلویند نسخه ۴): ${diag.supportsOklch ? 'پشتیبانی می‌شود [OK]' : 'عدم پشتیبانی! [FAIL] -> علت نامرئی شدن گرادینت‌ها'}
- تابع color-mix() (شفافیت و سایه‌ها): ${diag.supportsColorMix ? 'پشتیبانی می‌شود [OK]' : 'عدم پشتیبانی! [FAIL]'}
- گرادینت خطی (Linear Gradient): ${diag.supportsLinearGradient ? 'پشتیبانی می‌شود [OK]' : 'عدم پشتیبانی! [FAIL]'}
- متغیرهای CSS (Variables): ${diag.supportsCssVariables ? 'پشتیبانی می‌شود [OK]' : 'عدم پشتیبانی! [FAIL]'}
- افکت شیشه‌ای (Backdrop Filter): ${diag.supportsBackdropFilter ? 'پشتیبانی می‌شود [OK]' : 'عدم پشتیبانی! [FAIL]'}
- استایل سایه‌ها (Box Shadow): ${diag.supportsShadow2xs ? 'پشتیبانی می‌شود [OK]' : 'عدم پشتیبانی! [FAIL]'}
- چینش گرید (CSS Grid): ${diag.supportsDisplayGrid ? 'پشتیبانی می‌شود [OK]' : 'عدم پشتیبانی! [FAIL]'}

۳. نتیجه‌گیری تشخیصی اولیه:
--------------------------------------------------
${
 !diag.supportsOklch
 ? '⚠️ نتیجه قطعی: موتور رندر این مرورگر قدیمی است و متغیرهای oklch را نادیده می‌گیرد. در نتیجه المان‌های گرادینت دار بی‌رنگ شده و نوشته سفید آن‌ها نامرئی می‌شود.'
 : '✅ نتیجه: مرورگر این سیستم از رنگ‌های مدرن OKLCH پشتیبانی می‌کند. اگر المانی دیده نمی‌شود احتمالاً به تنظیمات افزونه‌ها، شتاب گرافیکی یا کش مرورگر مربوط است.'
}

۴. User Agent کامل مرورگر:
--------------------------------------------------
${diag.userAgent}

======================================================================
پایان گزارش فنی
======================================================================`;
 };

 const handleCopyReport = () => {
 const report = generateReportText();
 navigator.clipboard.writeText(report).then(() => {
 setCopied(true);
 setTimeout(() => setCopied(false), 2500);
 });
 };

 const handleDownloadReport = () => {
 const report = generateReportText();
 const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
 const url = URL.createObjectURL(blob);
 const link = document.createElement('a');
 link.href = url;
 const dateStr = new Date().toISOString().slice(0, 10);
 link.download = `clinic-system-report-${dateStr}.txt`;
 document.body.appendChild(link);
 link.click();
 document.body.removeChild(link);
 URL.revokeObjectURL(url);

 setDownloaded(true);
 setTimeout(() => setDownloaded(false), 2500);
 };

 const colorFamilies = [
 { name: 'کهربایی (Amber)', base: 'amber', shades: ['500', '600', '700', '800'], hex: { '500': '#f59e0b', '600': '#d97706', '700': '#b45309', '800': '#92400e' } },
 { name: 'آبی (Blue)', base: 'blue', shades: ['500', '600', '700', '800'], hex: { '500': '#3b82f6', '600': '#2563eb', '700': '#1d4ed8', '800': '#1e40af' } },
 { name: 'نیلی (Indigo)', base: 'indigo', shades: ['500', '600', '700', '800'], hex: { '500': '#6366f1', '600': '#4f46e5', '700': '#4338ca', '800': '#3730a3' } },
 { name: 'فیروزه‌ای (Teal)', base: 'teal', shades: ['500', '600', '700', '800'], hex: { '500': '#14b8a6', '600': '#0d9488', '700': '#0f766e', '800': '#115e59' } },
 { name: 'زمردی (Emerald)', base: 'emerald', shades: ['500', '600', '700', '800'], hex: { '500': '#10b981', '600': '#059669', '700': '#047857', '800': '#065f46' } },
 { name: 'رز / قرمز (Rose)', base: 'rose', shades: ['500', '600', '700', '800'], hex: { '500': '#f43f5e', '600': '#e11d48', '700': '#be123c', '800': '#9f1239' } },
 { name: 'بنفش (Purple)', base: 'purple', shades: ['500', '600', '700', '800'], hex: { '500': '#a855f7', '600': '#9333ea', '700': '#7e22ce', '800': '#6b21a8' } },
 { name: 'آسمانی (Sky)', base: 'sky', shades: ['500', '600', '700', '800'], hex: { '500': '#0ea5e9', '600': '#0284c7', '700': '#0369a1', '800': '#075985' } },
 { name: 'نارنجی (Orange)', base: 'orange', shades: ['500', '600', '700', '800'], hex: { '500': '#f97316', '600': '#ea580c', '700': '#c2410c', '800': '#9a3412' } },
 { name: 'خاکستری تیره (Slate)', base: 'slate', shades: ['500', '600', '700', '800'], hex: { '500': '#64748b', '600': '#475569', '700': '#334155', '800': '#1e293b' } },
 ];

 return (
 <div className="space-y-6 pb-20 font-vazirmatn text-slate-800">

 {/* Internal Custom Keyframes Style Block */}
 <style>{`
 @keyframes flowingGradient {
 0% { background-position: 0% 50%; }
 50% { background-position: 100% 50%; }
 100% { background-position: 0% 50%; }
 }
 .animate-flowing-gradient {
 background-size: 250% 250%;
 animation: flowingGradient 6s ease infinite;
 }

 @keyframes borderSpin {
 0% { transform: rotate(0deg); }
 100% { transform: rotate(360deg); }
 }
 .animate-border-spin {
 animation: borderSpin 4s linear infinite;
 }

 @keyframes floatingUp {
 0%, 100% { transform: translateY(0); }
 50% { transform: translateY(-10px); }
 }
 .animate-floating {
 animation: floatingUp 3s ease-in-out infinite;
 }

 @keyframes shimmerWave {
 0% { transform: translateX(100%); }
 100% { transform: translateX(-100%); }
 }
 .animate-shimmer-wave {
 animation: shimmerWave 2s infinite;
 }

 @keyframes neonPulse {
 0%, 100% { opacity: 0.4; filter: blur(12px); }
 50% { opacity: 0.9; filter: blur(20px); }
 }
 .animate-neon-pulse {
 animation: neonPulse 3s ease-in-out infinite;
 }
 `}</style>

 {/* Top Banner & Quick Intro */}
 <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-3xl shadow-lg border border-slate-700/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
 <div className="space-y-2">
 <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-bold border border-indigo-500/30">
 <Palette className="w-3.5 h-3.5" />
 <span>آزمایشگاه جامع رنگ‌ها، انیمیشن‌ها، ریویل‌کارت‌ها و گرید متحرک</span>
 </div>
 <h2 className="text-xl font-black">ابزار تست سازگاری سیستم منشی (بدون نیاز به دیتابیس)</h2>
 <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
 این صفحه کلیه حالت‌ها را تفکیک کرده است: رنگ‌ها جدا، انیمیشن‌ها جدا، رنگ‌ها با انیمیشن‌ها جدا، و گرید فکور با ریویل‌کارت‌ها.
 </p>
 </div>

 {/* Action Buttons: Download File, Copy, Preview, Refresh */}
 <div className="flex items-center gap-2 shrink-0 flex-wrap">
 <button
 type="button"
 onClick={runDiagnostics}
 className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
 title="بررسی مجدد مرورگر"
 >
 <RefreshCw className="w-3.5 h-3.5" />
 <span>بررسی مجدد</span>
 </button>

 <button
 type="button"
 onClick={handleDownloadReport}
 className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-emerald-600/30 transition-all cursor-pointer"
 title="دانلود گزارش در قالب یک فایل متنی txt"
 >
 {downloaded ? <Check className="w-4 h-4 text-white" /> : <Download className="w-4 h-4" />}
 <span>{downloaded ? 'فایل دانلود شد!' : 'دانلود فایل گزارش (txt)'}</span>
 </button>

 <button
 type="button"
 onClick={handleCopyReport}
 className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-indigo-600/30 transition-all cursor-pointer"
 title="کپی متن گزارش در حافظه کلیپ‌بورد"
 >
 {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
 <span>{copied ? 'متن کپی شد!' : 'کپی گزارش متنی'}</span>
 </button>

 <button
 type="button"
 onClick={() => setShowRawReport(!showRawReport)}
 className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
 >
 <FileText className="w-3.5 h-3.5 text-amber-400" />
 <span>{showRawReport ? 'بستن پیش‌نمایش' : 'مشاهده متن گزارش'}</span>
 {showRawReport ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
 </button>
 </div>
 </div>

 {/* Live Textarea Preview Box */}
 {showRawReport && diag && (
 <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2 shadow-md">
 <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800 pb-2">
 <span className="font-bold flex items-center gap-1.5 text-slate-300">
 <FileText className="w-4 h-4 text-emerald-400" />
 <span>پیش‌نمایش زنده فایل گزارش (clinic-system-report.txt):</span>
 </span>
 <span className="text-[11px] text-slate-500 ">بدون دیتابیس (Client-Side)</span>
 </div>
 <pre
 dir="ltr"
 className="bg-black/40 text-emerald-400 p-4 rounded-xl text-xs leading-relaxed overflow-x-auto max-h-96 overflow-y-auto select-all whitespace-pre-wrap border border-slate-800/80"
 >
 {generateReportText()}
 </pre>
 </div>
 )}

 {/* Category Navigation Sub-Tabs */}
 <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200">
 <button
 type="button"
 onClick={() => setActiveTab('all')}
 className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
 activeTab === 'all'
 ? 'bg-slate-800 text-white shadow-xs'
 : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
 }`}
 >
 📋 همه بخش‌ها (نمای کامل یکجا)
 </button>

 <button
 type="button"
 onClick={() => setActiveTab('reveal_grid')}
 className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
 activeTab === 'reveal_grid'
 ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
 : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
 }`}
 >
 <Grid3X3 className="w-3.5 h-3.5" />
 <span>✨ گرید متحرک فکور & ریویل‌کارت‌ها</span>
 </button>

 <button
 type="button"
 onClick={() => setActiveTab('pure_anim')}
 className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
 activeTab === 'pure_anim'
 ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-xs'
 : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
 }`}
 >
 <Zap className="w-3.5 h-3.5" />
 <span>⚡ انیمیشن‌ها جدا (بدون تغییر رنگ)</span>
 </button>

 <button
 type="button"
 onClick={() => setActiveTab('color_anim')}
 className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
 activeTab === 'color_anim'
 ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-xs'
 : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
 }`}
 >
 <Flame className="w-3.5 h-3.5" />
 <span>🌈 رنگ‌ها با انیمیشن‌ها جدا (گرادینت متحرک و نئون)</span>
 </button>

 <button
 type="button"
 onClick={() => setActiveTab('colors')}
 className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
 activeTab === 'colors'
 ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-xs'
 : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
 }`}
 >
 <Palette className="w-3.5 h-3.5" />
 <span>🎨 رنگ‌ها جدا (پالت و عیب‌یابی OKLCH)</span>
 </button>
 </div>

 {/* ========================================================================= */}
 {/* SECTION: ANIMATED GRID & REVEAL CARDS */}
 {/* ========================================================================= */}
 {(activeTab === 'all' || activeTab === 'reveal_grid') && (
 <div className="space-y-6">
 <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-2xs space-y-4">
 <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
 <div>
 <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
 <Grid3X3 className="w-5 h-5 text-teal-600" />
 <span>بخش اول: Animated Grid (گرید متحرک فکور با پاسخ به اشاره‌گر ماوس)</span>
 </h3>
 <p className="text-xs text-slate-400 mt-1">
 «A board that looks like it is thinking: behind status pages, dashboards and product heroes. The cell under the pointer answers too.»
 </p>
 </div>
 </div>

 {/* The Thinking Grid */}
 <AnimatedThinkingGrid />
 </div>

 {/* Reveal Cards Section */}
 <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-2xs space-y-4">
 <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
 <div>
 <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
 <MousePointer className="w-5 h-5 text-indigo-600" />
 <span>بخش دوم: Spotlight Reveal Cards (کارت‌های ریویل با نور موضعی نشانگر ماوس)</span>
 </h3>
 <p className="text-xs text-slate-400 mt-1">
 با بردن ماوس روی هر کارت، کادر و هالهٔ نوری دقیقاً زیر مکان ماوس آشکار (Reveal) می‌شود.
 </p>
 </div>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
 <SpotlightRevealCard
 title="پرونده بیماران و مدارک"
 subtitle="جست‌وجو و مدیریت اطلاعات بالینی و سوابق با فیلتر هوشمند حوزه مطب."
 tag="پوست و زیبایی"
 Icon={Sparkles}
 accentColor="indigo"
 />
 <SpotlightRevealCard
 title="گردش مالی و بیعانه‌ها"
 subtitle="تسویه حساب چندخدمتی، ثبت پیش‌پرداخت و مدیریت حساب‌های مطب با دقت بالا."
 tag="امور مالی کلینیک"
 Icon={Flame}
 accentColor="amber"
 />
 <SpotlightRevealCard
 title="مراجعات آزاد و بدون نوبت"
 subtitle="ثبت سریع مراجعین فوری با صدور رسید و امکان اتصال سوابق در آینده."
 tag="دندانپزشکی & زیبایی"
 Icon={Stethoscope}
 accentColor="teal"
 />
 </div>
 </div>
 </div>
 )}

 {/* ========================================================================= */}
 {/* SECTION: PURE MOTION ANIMATIONS (انیمیشن‌ها جدا - بدون وابستگی به رنگ) */}
 {/* ========================================================================= */}
 {(activeTab === 'all' || activeTab === 'pure_anim') && (
 <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-2xs space-y-4">
 <div className="border-b border-slate-100 pb-3">
 <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
 <Zap className="w-5 h-5 text-blue-600" />
 <span>انیمیشن‌ها جدا (انیمیشن‌های حرکتی استاندارد، بدون وابستگی به رنگ‌های مدرن)</span>
 </h3>
 <p className="text-xs text-slate-400 mt-1">
 این انیمیشن‌ها تنها با حرکت هندسی، تغییر مکان و شفافیت کار می‌کنند و روی هر مرورگری باید روان و سالم اجرا شوند.
 </p>
 </div>

 <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
 {/* 1. Pulse */}
 <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col items-center justify-center text-center gap-2">
 <div className="w-10 h-10 rounded-xl bg-slate-800 text-white flex items-center justify-center animate-pulse">
 <Activity className="w-5 h-5 text-cyan-400" />
 </div>
 <span className="text-xs font-bold text-slate-700">نبض (Pulse)</span>
 <span className="text-[10px] text-slate-400">animate-pulse</span>
 </div>

 {/* 2. Spin */}
 <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col items-center justify-center text-center gap-2">
 <div className="w-10 h-10 rounded-xl bg-slate-800 text-white flex items-center justify-center">
 <RefreshCw className="w-5 h-5 text-amber-400 animate-spin" />
 </div>
 <span className="text-xs font-bold text-slate-700">چرخش (Spin)</span>
 <span className="text-[10px] text-slate-400">animate-spin</span>
 </div>

 {/* 3. Bounce */}
 <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col items-center justify-center text-center gap-2">
 <div className="w-10 h-10 rounded-xl bg-slate-800 text-white flex items-center justify-center animate-bounce">
 <ChevronUp className="w-5 h-5 text-emerald-400" />
 </div>
 <span className="text-xs font-bold text-slate-700">جهش (Bounce)</span>
 <span className="text-[10px] text-slate-400">animate-bounce</span>
 </div>

 {/* 4. Floating */}
 <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col items-center justify-center text-center gap-2">
 <div className="w-10 h-10 rounded-xl bg-slate-800 text-white flex items-center justify-center animate-floating">
 <Sparkles className="w-5 h-5 text-purple-400" />
 </div>
 <span className="text-xs font-bold text-slate-700">شناور نرم (Float)</span>
 <span className="text-[10px] text-slate-400">translate-y wave</span>
 </div>

 {/* 5. Ping Alert */}
 <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col items-center justify-center text-center gap-2">
 <div className="relative w-10 h-10 flex items-center justify-center">
 <span className="absolute w-8 h-8 rounded-full bg-rose-400 opacity-75 animate-ping" />
 <span className="relative w-6 h-6 rounded-full bg-rose-600 flex items-center justify-center text-white">
 <Radio className="w-3.5 h-3.5" />
 </span>
 </div>
 <span className="text-xs font-bold text-slate-700">رادار (Ping)</span>
 <span className="text-[10px] text-slate-400">animate-ping</span>
 </div>

 {/* 6. 3D Spring Zoom */}
 <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col items-center justify-center text-center gap-2 group cursor-pointer hover:bg-slate-100 transition-all">
 <div className="w-10 h-10 rounded-xl bg-slate-800 text-white flex items-center justify-center transition-transform duration-300 group-hover:scale-125 group-hover:rotate-6">
 <Sliders className="w-5 h-5 text-indigo-400" />
 </div>
 <span className="text-xs font-bold text-slate-700">زوم فنری ۳D</span>
 <span className="text-[10px] text-slate-400">hover:scale-125</span>
 </div>
 </div>

 {/* Shimmer / Skeleton Loader Test */}
 <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
 <span className="text-xs font-bold text-slate-700 block">افکت شیمر و بارگذاری اسکلتون (Shimmer Wave):</span>
 <div className="relative w-full h-8 bg-slate-200 rounded-xl overflow-hidden">
 <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/70 to-transparent animate-shimmer-wave" />
 </div>
 </div>
 </div>
 )}

 {/* ========================================================================= */}
 {/* SECTION: ANIMATED COLORS & GRADIENTS (رنگ‌ها با انیمیشن‌ها جدا) */}
 {/* ========================================================================= */}
 {(activeTab === 'all' || activeTab === 'color_anim') && (
 <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-2xs space-y-4">
 <div className="border-b border-slate-100 pb-3">
 <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
 <Flame className="w-5 h-5 text-purple-600" />
 <span>رنگ‌ها با انیمیشن‌ها جدا (گرادینت‌های متحرک، تنفس نئونی و پرتو چرخشی)</span>
 </h3>
 <p className="text-xs text-slate-400 mt-1">
 در این بخش، رنگ‌ها و گرادینت‌ها با انیمیشن ترکیب شده‌اند. بررسی کنید آیا رنگ‌ها به طور پیوسته حرکت می‌کنند یا ثابت/نامرئی هستند.
 </p>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

 {/* 1. Animated Flowing Mesh Gradient */}
 <div className="h-28 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-teal-500 animate-flowing-gradient text-white p-4 flex flex-col justify-between shadow-md">
 <div className="flex items-center justify-between">
 <span className="px-2 py-0.5 rounded-md bg-white/20 text-[10px] font-bold backdrop-blur-xs">گرادینت مذاب متحرک</span>
 <Sparkles className="w-4 h-4 text-white" />
 </div>
 <div>
 <p className="text-xs font-black text-white">Flowing Gradient Mesh</p>
 <p className="text-[10px] text-white/80">جابجایی پیوسته زاویه و طیف سه رنگ</p>
 </div>
 </div>

 {/* 2. Rotating Border Beam */}
 <div className="relative h-28 rounded-2xl bg-slate-900 p-[2px] overflow-hidden flex items-center justify-center shadow-md">
 <div className="absolute inset-[-100%] bg-[conic-gradient(from_0deg,#2563eb,#4f46e5,#0d9488,#d97706,#2563eb)] animate-border-spin" />
 <div className="relative w-full h-full bg-slate-950 rounded-2xl p-4 flex flex-col justify-between z-10 text-white">
 <div className="flex items-center justify-between">
 <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 text-[10px] font-bold border border-indigo-500/30">
 Border Beam
 </span>
 <Zap className="w-4 h-4 text-amber-400" />
 </div>
 <div>
 <p className="text-xs font-black text-white">پرتو نورانی چرخان دور کادر</p>
 <p className="text-[10px] text-slate-400">Conic Gradient 360° Spin</p>
 </div>
 </div>
 </div>

 {/* 3. Neon Breathing Glow */}
 <div className="relative h-28 rounded-2xl bg-slate-900 p-4 flex flex-col justify-between text-white overflow-hidden shadow-md">
 <div className="absolute -inset-4 bg-gradient-to-r from-teal-500 via-indigo-500 to-purple-500 opacity-50 blur-xl animate-neon-pulse" />
 <div className="relative z-10 flex items-center justify-between">
 <span className="px-2 py-0.5 rounded-md bg-white/10 text-white text-[10px] font-bold backdrop-blur-md">
 Neon Breathing
 </span>
 <Flame className="w-4 h-4 text-teal-300" />
 </div>
 <div className="relative z-10">
 <p className="text-xs font-black text-white">تنفس نئونی پس‌زمینه</p>
 <p className="text-[10px] text-slate-300">ضربان روشنایی هاله نوری</p>
 </div>
 </div>

 {/* 4. Warm Amber Flowing Gradient */}
 <div className="h-28 rounded-2xl bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 animate-flowing-gradient text-white p-4 flex flex-col justify-between shadow-md">
 <div className="flex items-center justify-between">
 <span className="px-2 py-0.5 rounded-md bg-white/20 text-[10px] font-bold backdrop-blur-xs">کهربایی متحرک</span>
 <Activity className="w-4 h-4 text-white" />
 </div>
 <div>
 <p className="text-xs font-black text-white">Amber / Orange Flow</p>
 <p className="text-[10px] text-white/80">برای دکمه‌های پرانرژی و اکشن‌ها</p>
 </div>
 </div>

 {/* 5. Shimmer Gradient Text */}
 <div className="h-28 rounded-2xl bg-slate-950 p-4 border border-slate-800 flex flex-col justify-between shadow-md">
 <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[10px] font-bold w-fit">
 Shimmering Text
 </span>
 <div className="text-center py-1">
 <h4 className="text-base font-black bg-gradient-to-r from-teal-400 via-indigo-300 to-purple-400 bg-clip-text text-transparent animate-flowing-gradient">
 متن با درخشش متحرک رنگی
 </h4>
 <p className="text-[10px] text-slate-500">bg-clip-text + Flowing Gradient</p>
 </div>
 </div>

 {/* 6. Striped Animated Progress Bar */}
 <div className="h-28 rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col justify-between shadow-md">
 <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[10px] font-bold w-fit">
 Striped Moving Bar
 </span>
 <div className="space-y-1.5">
 <div className="w-full h-4 rounded-full bg-slate-800 overflow-hidden relative">
 <div
 className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-teal-400 animate-flowing-gradient"
 style={{ width: '80%' }}
 />
 </div>
 <div className="flex justify-between text-[10px] text-slate-400 ">
 <span>Progress Indicator</span>
 <span>80%</span>
 </div>
 </div>
 </div>

 </div>
 </div>
 )}

 {/* ========================================================================= */}
 {/* SECTION: COLORS ONLY (رنگ‌ها جدا - پالت، گرادینت‌ها و عیب‌یابی OKLCH) */}
 {/* ========================================================================= */}
 {(activeTab === 'all' || activeTab === 'colors') && (
 <div className="space-y-6">

 {/* Automatic Diagnostics Engine */}
 {diag && (
 <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-2xs space-y-4">
 <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
 <div className="flex items-center gap-2.5">
 <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
 <Monitor className="w-4 h-4" />
 </div>
 <div>
 <h3 className="text-sm font-bold text-slate-800">مشخصات فنی مرورگر و موتور رندر سیستم فعلی</h3>
 <p className="text-[11px] text-slate-400">شناسایی خودکار موتور CSS و قابلیت‌های فعال مرورگر</p>
 </div>
 </div>

 {!diag.supportsOklch ? (
 <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-extrabold flex items-center gap-2">
 <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
 <span>دلیل قطعی کشف شد: مرورگر از OKLCH پشتیبانی نمی‌کند!</span>
 </div>
 ) : (
 <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-extrabold flex items-center gap-2">
 <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
 <span>موتور رندر این مرورگر از فضای رنگی مدرن پشتیبانی می‌کند</span>
 </div>
 )}
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
 <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
 <span className="text-[11px] text-slate-400 block mb-1">مرورگر و نسخه:</span>
 <p className="text-xs font-bold text-slate-800 dir-ltr text-right">{diag.browserName} {diag.browserVersion}</p>
 </div>
 <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
 <span className="text-[11px] text-slate-400 block mb-1">سیستم عامل:</span>
 <p className="text-xs font-bold text-slate-800">{diag.osName}</p>
 </div>
 <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
 <span className="text-[11px] text-slate-400 block mb-1">رزولوشن و نسبت پیکسلی (DPR):</span>
 <p className="text-xs font-bold text-slate-800 dir-ltr text-right">{diag.screenResolution} (DPR: {diag.devicePixelRatio})</p>
 </div>
 <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
 <span className="text-[11px] text-slate-400 block mb-1">پردازنده گرافیکی (GPU):</span>
 <p className="text-[11px] font-bold text-slate-700 dir-ltr text-right truncate" title={diag.gpuRenderer}>
 {diag.gpuRenderer}
 </p>
 </div>
 </div>

 <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2">
 <div className={`p-2.5 rounded-xl border flex flex-col items-center justify-center text-center gap-1 ${diag.supportsOklch ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-300 text-rose-800'}`}>
 <div className="flex items-center gap-1 font-bold text-xs">
 {diag.supportsOklch ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <XCircle className="w-3.5 h-3.5 text-rose-600" />}
 <span>رنگ‌های OKLCH</span>
 </div>
 <span className="text-[10px] text-slate-500">پایه Tailwind v4</span>
 </div>

 <div className={`p-2.5 rounded-xl border flex flex-col items-center justify-center text-center gap-1 ${diag.supportsColorMix ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-300 text-rose-800'}`}>
 <div className="flex items-center gap-1 font-bold text-xs">
 {diag.supportsColorMix ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <XCircle className="w-3.5 h-3.5 text-rose-600" />}
 <span>color-mix()</span>
 </div>
 <span className="text-[10px] text-slate-500">سایه‌ها و ترنسپرنسی</span>
 </div>

 <div className={`p-2.5 rounded-xl border flex flex-col items-center justify-center text-center gap-1 ${diag.supportsLinearGradient ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-300 text-rose-800'}`}>
 <div className="flex items-center gap-1 font-bold text-xs">
 {diag.supportsLinearGradient ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <XCircle className="w-3.5 h-3.5 text-rose-600" />}
 <span>Linear Gradient</span>
 </div>
 <span className="text-[10px] text-slate-500">گرادینت‌های استاندارد</span>
 </div>

 <div className={`p-2.5 rounded-xl border flex flex-col items-center justify-center text-center gap-1 ${diag.supportsCssVariables ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-300 text-rose-800'}`}>
 <div className="flex items-center gap-1 font-bold text-xs">
 {diag.supportsCssVariables ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <XCircle className="w-3.5 h-3.5 text-rose-600" />}
 <span>CSS Variables</span>
 </div>
 <span className="text-[10px] text-slate-500">متغیرهای سراسری</span>
 </div>

 <div className={`p-2.5 rounded-xl border flex flex-col items-center justify-center text-center gap-1 ${diag.supportsBackdropFilter ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-300 text-rose-800'}`}>
 <div className="flex items-center gap-1 font-bold text-xs">
 {diag.supportsBackdropFilter ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <XCircle className="w-3.5 h-3.5 text-rose-600" />}
 <span>Backdrop Filter</span>
 </div>
 <span className="text-[10px] text-slate-500">افکت شیشه‌ای مودال‌ها</span>
 </div>

 <div className={`p-2.5 rounded-xl border flex flex-col items-center justify-center text-center gap-1 ${diag.supportsShadow2xs ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-300 text-rose-800'}`}>
 <div className="flex items-center gap-1 font-bold text-xs">
 {diag.supportsShadow2xs ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <XCircle className="w-3.5 h-3.5 text-rose-600" />}
 <span>Box Shadow</span>
 </div>
 <span className="text-[10px] text-slate-500">سایه المان‌ها</span>
 </div>
 </div>
 </div>
 )}

 {/* Direct Comparison of the 2 Failing Secretary Elements */}
 <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-2xs space-y-4">
 <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
 <div>
 <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
 <Eye className="w-5 h-5 text-amber-600" />
 <span>تست اختصاصی ۲ المانی که روی سیستم منشی غیب می‌شوند</span>
 </h3>
 <p className="text-xs text-slate-400 mt-0.5">
 مقایسه ۴ روش مختلف پیاده‌سازی این دو المان کنار هم
 </p>
 </div>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
 {/* Method 1 */}
 <div className="p-4 rounded-2xl border-2 border-rose-200 bg-rose-50/30 space-y-3">
 <div className="flex items-center justify-between">
 <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-bold">روش ۱: کد فعلی</span>
 <span className="text-[10px] text-slate-500 font-bold">Tailwind v4 (OKLCH)</span>
 </div>
 <p className="text-[11px] text-slate-600 font-medium">اگر سیستم منشی قدیمی باشد، این باکس‌ها سفید دیده می‌شوند:</p>
 <div className="pt-2 flex flex-col items-center gap-4 py-4 bg-white rounded-xl border border-slate-200">
 <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-teal-500 text-white flex items-center justify-center font-bold text-lg shadow-md shadow-indigo-500/20">
 م‌ک
 </div>
 <button
 type="button"
 className="flex items-center justify-center gap-1.5 px-3 py-2 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white rounded-lg text-[11px] font-bold shadow-2xs transition-all cursor-pointer"
 >
 <UserCheck className="w-3.5 h-3.5" />
 <span>مراجعه آزاد</span>
 </button>
 </div>
 <p className="text-[10px] text-slate-400 dir-ltr text-center">bg-gradient-to-r from-amber-600 ...</p>
 </div>

 {/* Method 2 */}
 <div className="p-4 rounded-2xl border-2 border-emerald-300 bg-emerald-50/30 space-y-3">
 <div className="flex items-center justify-between">
 <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">روش ۲: گرادینت HEX</span>
 <span className="text-[10px] text-emerald-700 font-bold">۱۰۰٪ امن</span>
 </div>
 <p className="text-[11px] text-slate-600 font-medium">با استفاده از استایل گرادینت استاندارد هگز:</p>
 <div className="pt-2 flex flex-col items-center gap-4 py-4 bg-white rounded-xl border border-slate-200">
 <div
 style={{
 background: 'linear-gradient(135deg, #2563eb, #4f46e5, #0d9488)',
 boxShadow: '0 4px 6px -1px rgba(79, 70, 229, 0.2)'
 }}
 className="w-10 h-10 rounded-xl text-white flex items-center justify-center font-bold text-lg"
 >
 م‌ک
 </div>
 <button
 type="button"
 style={{
 background: 'linear-gradient(90deg, #d97706, #b45309)',
 boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)'
 }}
 className="flex items-center justify-center gap-1.5 px-3 py-2 text-white rounded-lg text-[11px] font-bold cursor-pointer"
 >
 <UserCheck className="w-3.5 h-3.5" />
 <span>مراجعه آزاد</span>
 </button>
 </div>
 <p className="text-[10px] text-slate-400 dir-ltr text-center">linear-gradient(90deg, #d97706, #b45309)</p>
 </div>

 {/* Method 3 */}
 <div className="p-4 rounded-2xl border-2 border-blue-200 bg-blue-50/30 space-y-3">
 <div className="flex items-center justify-between">
 <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-bold">روش ۳: تک‌رنگ HEX</span>
 <span className="text-[10px] text-blue-700 font-bold">بدون گرادینت</span>
 </div>
 <p className="text-[11px] text-slate-600 font-medium">آیا تک‌رنگ هگز بدون گرادینت دیده می‌شود؟</p>
 <div className="pt-2 flex flex-col items-center gap-4 py-4 bg-white rounded-xl border border-slate-200">
 <div
 style={{ backgroundColor: '#4f46e5' }}
 className="w-10 h-10 rounded-xl text-white flex items-center justify-center font-bold text-lg"
 >
 م‌ک
 </div>
 <button
 type="button"
 style={{ backgroundColor: '#d97706' }}
 className="flex items-center justify-center gap-1.5 px-3 py-2 text-white rounded-lg text-[11px] font-bold cursor-pointer"
 >
 <UserCheck className="w-3.5 h-3.5" />
 <span>مراجعه آزاد</span>
 </button>
 </div>
 <p className="text-[10px] text-slate-400 dir-ltr text-center">backgroundColor: #d97706</p>
 </div>

 {/* Method 4 */}
 <div className="p-4 rounded-2xl border-2 border-purple-200 bg-purple-50/30 space-y-3">
 <div className="flex items-center justify-between">
 <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-bold">روش ۴: تک‌رنگ کلاسی</span>
 <span className="text-[10px] text-purple-700 font-bold">bg-amber-600</span>
 </div>
 <p className="text-[11px] text-slate-600 font-medium">بررسی اینکه آیا کلاس تک‌رنگ کار می‌کند:</p>
 <div className="pt-2 flex flex-col items-center gap-4 py-4 bg-white rounded-xl border border-slate-200">
 <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-lg">
 م‌ک
 </div>
 <button
 type="button"
 className="flex items-center justify-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
 >
 <UserCheck className="w-3.5 h-3.5" />
 <span>مراجعه آزاد</span>
 </button>
 </div>
 <p className="text-[10px] text-slate-400 dir-ltr text-center">className="bg-amber-600"</p>
 </div>
 </div>
 </div>

 {/* Wide Color Spectrum Test */}
 <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-2xs space-y-5">
 <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
 <div>
 <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
 <Layers className="w-5 h-5 text-indigo-600" />
 <span>طیف گسترده رنگ‌های اصلی (کلاس Tailwind v4 در برابر کد HEX مستقیم)</span>
 </h3>
 <p className="text-xs text-slate-400 mt-0.5">
 نام هر رنگ با فونت سفید داخل باکس‌ها نوشته شده است.
 </p>
 </div>
 </div>

 <div className="space-y-4">
 {colorFamilies.map((fam) => (
 <div key={fam.base} className="p-3.5 rounded-2xl border border-slate-100 bg-slate-50/50 space-y-2">
 <div className="flex items-center justify-between">
 <span className="text-xs font-bold text-slate-700">{fam.name}</span>
 <span className="text-[10px] text-slate-400 dir-ltr ">{fam.base}-*</span>
 </div>

 <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
 {fam.shades.map((shade) => {
 const hexCode = fam.hex[shade as keyof typeof fam.hex];
 const twClass = `bg-${fam.base}-${shade}`;

 return (
 <div key={shade} className="space-y-1.5">
 <div
 className={`h-14 rounded-xl ${twClass} text-white flex flex-col items-center justify-center shadow-xs p-1 text-center transition-all`}
 title={`کلاس: ${twClass}`}
 >
 <span className="text-[11px] font-black text-white drop-shadow-xs">{fam.base}-{shade}</span>
 <span className="text-[9px] text-white/90 font-medium">کلاس Tailwind</span>
 </div>

 <div
 style={{ backgroundColor: hexCode }}
 className="h-10 rounded-lg text-white flex flex-col items-center justify-center shadow-2xs p-1 text-center"
 title={`هگز مستقیم: ${hexCode}`}
 >
 <span className="text-[10px] font-bold text-white dir-ltr">{hexCode}</span>
 <span className="text-[8px] text-white/90">هگز مستقیم</span>
 </div>
 </div>
 );
 })}
 </div>
 </div>
 ))}
 </div>
 </div>

 {/* Gradients Spectrum Test */}
 <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-2xs space-y-4">
 <div className="border-b border-slate-100 pb-3">
 <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
 <Sparkles className="w-5 h-5 text-purple-600" />
 <span>طیف گرادینت‌های دو رنگ و سه‌رنگ ترکیبی</span>
 </h3>
 <p className="text-xs text-slate-400 mt-0.5">
 بررسی انواع گرادینت‌های چندرنگه با نوشتهٔ سفید در داخل باکس‌ها
 </p>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
 <div className="h-16 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex flex-col items-center justify-center shadow-xs p-2 text-center">
 <span className="text-xs font-black text-white">آبی به نیلی (Blue ➔ Indigo)</span>
 <span className="text-[10px] text-white/90 dir-ltr">from-blue-600 to-indigo-600</span>
 </div>
 <div className="h-16 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 text-white flex flex-col items-center justify-center shadow-xs p-2 text-center">
 <span className="text-xs font-black text-white">کهربایی به عسلی (Amber ➔ Dark Amber)</span>
 <span className="text-[10px] text-white/90 dir-ltr">from-amber-600 to-amber-700</span>
 </div>
 <div className="h-16 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex flex-col items-center justify-center shadow-xs p-2 text-center">
 <span className="text-xs font-black text-white">زمردی به فیروزه‌ای (Emerald ➔ Teal)</span>
 <span className="text-[10px] text-white/90 dir-ltr">from-emerald-600 to-teal-600</span>
 </div>
 <div className="h-16 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-white flex flex-col items-center justify-center shadow-xs p-2 text-center">
 <span className="text-xs font-black text-white">بنفش به صورتی (Purple ➔ Pink)</span>
 <span className="text-[10px] text-white/90 dir-ltr">from-purple-600 to-pink-600</span>
 </div>
 <div className="h-16 rounded-xl bg-gradient-to-r from-rose-600 to-red-700 text-white flex flex-col items-center justify-center shadow-xs p-2 text-center">
 <span className="text-xs font-black text-white">رز به قرمز (Rose ➔ Red)</span>
 <span className="text-[10px] text-white/90 dir-ltr">from-rose-600 to-red-700</span>
 </div>
 <div className="h-16 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-teal-500 text-white flex flex-col items-center justify-center shadow-xs p-2 text-center">
 <span className="text-xs font-black text-white">سه‌رنگه: آبی - نیلی - فیروزه‌ای</span>
 <span className="text-[10px] text-white/90 dir-ltr">from-blue-600 via-indigo-600 to-teal-500</span>
 </div>
 </div>
 </div>

 </div>
 )}

 {/* Instructions Box */}
 <div className="bg-slate-900 text-slate-200 p-5 rounded-3xl border border-slate-700 space-y-3">
 <h3 className="text-sm font-bold text-white flex items-center gap-2">
 <Info className="w-4 h-4 text-indigo-400" />
 <span>چک‌لیست راهنمای بررسی سیستم منشی</span>
 </h3>
 <ul className="text-xs space-y-2 text-slate-300 list-disc list-inside leading-relaxed">
 <li>
 <strong className="text-white">تست گرید متحرک فکور:</strong> در تب «✨ گرید متحرک فکور»، ماوس را حرکت دهید؛ بررسی کنید آیا سلول‌ها به ماوس پاسخ می‌دهند و پالس تفکر دارند یا نه.
 </li>
 <li>
 <strong className="text-white">تست ریویل‌کارت‌ها:</strong> روی کارت‌های ریویل حرکت کنید و ببینید آیا هالهٔ نور و حاشیه زیر ماوس نمایان (Reveal) می‌شود یا نه.
 </li>
 <li>
 <strong className="text-white">دانلود فایل گزارش:</strong> دکمه سبز رنگ «دانلود فایل گزارش (txt)» را بزنید و فایل خروجی را برای من ارسال کنید.
 </li>
 </ul>
 </div>

 </div>
 );
};
