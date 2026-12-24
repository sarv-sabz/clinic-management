import { useState, useEffect, useCallback } from 'react';

export type PanelType = 'doctor' | 'secretary' | 'patient_profile' | 'auth' | 'unknown';

export interface DoctorRouteInfo {
  category?: 'finance' | 'patients' | 'commitments' | 'examinations';
  subOption?: string;
  categoryTitle?: string;
  subOptionTitle?: string;
}

export interface SecretaryRouteInfo {
  category?: 'dashboard' | 'appointments' | 'patients' | 'finance' | 'services' | 'settings' | 'import' | 'reminders' | 'overdue_hub' | 'test_lab';
  subOption?: string;
  categoryTitle?: string;
  subOptionTitle?: string;
}

export interface ParsedRoute {
  raw: string;
  panel: PanelType;
  isHome: boolean;
  isCategory: boolean;
  isDetail: boolean;
  isValid: boolean;
  patientId?: string;
  doctor?: DoctorRouteInfo;
  secretary?: SecretaryRouteInfo;
}

// Doctor definitions and mappings
export const DOCTOR_CATEGORIES: Record<string, {
  id: 'finance' | 'patients' | 'commitments' | 'examinations';
  title: string;
  subOptions: Record<string, { id: string; label: string }>;
}> = {
  finance: {
    id: 'finance',
    title: 'مدیریت امور مالی جامع',
    subOptions: {
      comprehensive: { id: 'comprehensive_report', label: 'گزارش مالی جامع (تفکیک مطب و شخصی)' },
      clinic: { id: 'clinic_finance', label: 'درآمد و هزینه‌های جاری مطب' },
      personal: { id: 'personal_finance', label: 'درآمدها و هزینه‌های شخصی پزشک' },
      accounts: { id: 'bank_accounts', label: 'حساب‌های بانکی شخصی پزشک' },
      cash_flow: { id: 'cash_flow', label: 'گزارش جریان نقدی و ماتریس سالانه' }
    }
  },
  patients: {
    id: 'patients',
    title: 'مدیریت و سوابق پرونده بیماران',
    subOptions: {
      search: { id: 'patient_search', label: 'جستجو و مشاهده پرونده بیماران' },
      history: { id: 'patient_history', label: 'سوابق مراجعات و خدمات بیماران' },
      clinical: { id: 'patient_clinical', label: 'ثبت و تکمیل پرونده بالینی' }
    }
  },
  commitments: {
    id: 'commitments',
    title: 'تعهدات، چک‌ها و اقساط شخصی',
    subOptions: {
      list: { id: 'commitments_list', label: 'مدیریت اقساط، بدهی‌ها و چک‌های شخصی' },
      new: { id: 'new_commitment', label: 'ثبت بدهی، وام یا چک جدید' },
      alerts: { id: 'commitments_alerts', label: 'اقساط معوق و هشدارهای سررسید نزدیک' },
      schedule: { id: 'installment_schedule', label: 'جدول زمان‌بندی و پرداخت اقساط' }
    }
  },
  examinations: {
    id: 'examinations',
    title: 'معاینه، مشاوره اولیه و تبدیل به رزرو',
    subOptions: {
      initial: { id: 'initial_exam', label: 'ثبت معاینه اولیه (مخصوص بیمار جدید)' },
      regular: { id: 'regular_exam', label: 'ثبت معاینه معمولی (بیمار قدیمی)' },
      consultation: { id: 'consultation', label: 'ثبت مشاوره تخصصی' },
      unconverted: { id: 'unconverted_consultations', label: 'پیگیری مشاوره‌های تبدیل‌نشده به رزرو' },
      stats: { id: 'conversion_stats', label: 'آمار و تحلیل نرخ تبدیل مشاوره به رزرو' }
    }
  }
};

// Secretary definitions and mappings
export const SECRETARY_CATEGORIES: Record<string, {
  id: 'dashboard' | 'appointments' | 'patients' | 'finance' | 'services' | 'settings' | 'import' | 'reminders' | 'overdue_hub' | 'test_lab';
  title: string;
  defaultSubOption?: string;
  subOptions?: Record<string, { id: string; label: string }>;
}> = {
  dashboard: {
    id: 'dashboard',
    title: 'صفحه اصلی'
  },
  overdue_hub: {
    id: 'overdue_hub',
    title: 'پیگیری‌های معوقه',
    defaultSubOption: 'appointments',
    subOptions: {
      appointments: { id: 'appointments', label: 'نوبت‌های معوق' },
      debts: { id: 'debts', label: 'مطالبات و بدهی‌ها' }
    }
  },
  appointments: {
    id: 'appointments',
    title: 'نوبت‌دهی',
    defaultSubOption: 'schedule',
    subOptions: {
      schedule: { id: 'schedule', label: 'تقویم زمانی' },
      online_requests: { id: 'online_requests', label: 'درخواست‌های آنلاین' },
      requests: { id: 'online_requests', label: 'درخواست‌های آنلاین' },
      canceled: { id: 'canceled', label: 'نوبت‌های لغوشده' },
      canceled_no_replacement: { id: 'canceled', label: 'نوبت‌های لغوشده' }
    }
  },
  patients: {
    id: 'patients',
    title: 'پرونده بیماران',
    defaultSubOption: 'directory',
    subOptions: {
      directory: { id: 'directory', label: 'پرونده‌ها' },
      faulty_records: { id: 'faulty_records', label: 'پرونده‌های دارای خطا' },
      deposits: { id: 'deposits', label: 'بیعانه‌ها' },
      walk_in_visits: { id: 'walk_in_visits', label: 'مراجعین بار اول' },
      deleted_patients: { id: 'deleted_patients', label: 'بیماران حذفی' }
    }
  },
  finance: {
    id: 'finance',
    title: 'مدیریت مالی',
    defaultSubOption: 'payments',
    subOptions: {
      payments: { id: 'payments', label: 'دفتر پرداختی‌ها' },
      transactions: { id: 'payments', label: 'دفتر پرداختی‌ها' },
      debts: { id: 'debts', label: 'لیست بدهی‌ها' },
      manual_payment: { id: 'manual_payment', label: 'ثبت مبالغ گذشته' },
      expenses: { id: 'expenses', label: 'هزینه‌های جاری' }
    }
  },
  services: {
    id: 'services',
    title: 'مدیریت خدمات',
    defaultSubOption: 'dental',
    subOptions: {
      dental: { id: 'dental', label: 'خدمات دندانپزشکی' },
      aesthetic: { id: 'aesthetic', label: 'خدمات زیبایی' },
      laser: { id: 'laser', label: 'خدمات لیزر' }
    }
  },
  settings: {
    id: 'settings',
    title: 'تنظیمات کلینیک',
    defaultSubOption: 'shifts',
    subOptions: {
      shifts: { id: 'shifts', label: 'ساعات کاری و شیفت‌ها' },
      payment_accounts: { id: 'payment_accounts', label: 'حساب‌ها و کارتخوان‌ها' },
      expense_categories: { id: 'expense_categories', label: 'دسته‌بندی هزینه‌ها' }
    }
  },
  import: {
    id: 'import',
    title: 'ورود بیماران از Excel'
  },
  reminders: {
    id: 'reminders',
    title: 'یادآوری‌ها و پیگیری‌ها'
  },
  test_lab: {
    id: 'test_lab',
    title: 'آزمایشگاه و تست‌ها',
    defaultSubOption: 'compatibility',
    subOptions: {
      compatibility: { id: 'compatibility', label: 'سازگاری و کدهای رنگ (HEX)' },
      animations: { id: 'animations', label: 'انیمیشن‌ها و ترنزیشن‌ها' }
    }
  }
};

/**
 * Extracts and cleans the hash from the current window location or input string
 */
export const getCleanHash = (input?: string): string => {
  let h = input !== undefined ? input : (typeof window !== 'undefined' ? window.location.hash : '');
  if (h.startsWith('#')) {
    h = h.slice(1);
  }
  if (!h.startsWith('/')) {
    h = '/' + h;
  }
  // Trim trailing slash if more than one slash
  if (h.length > 1 && h.endsWith('/')) {
    h = h.slice(0, -1);
  }
  return h;
};

/**
 * Parses any hash URL into structured route information
 */
export const parseRoute = (rawHash?: string): ParsedRoute => {
  const clean = getCleanHash(rawHash);
  const segments = clean.split('/').filter(Boolean);

  // Default empty or root
  if (segments.length === 0) {
    return {
      raw: '#/',
      panel: 'unknown',
      isHome: true,
      isCategory: false,
      isDetail: false,
      isValid: true
    };
  }

  const primary = segments[0].toLowerCase();

  // 0. STANDALONE PATIENT PROFILE (Opened in new browser tab)
  if (primary === 'patient' && segments.length >= 2) {
    return {
      raw: `#${clean}`,
      panel: 'patient_profile',
      isHome: false,
      isCategory: false,
      isDetail: true,
      isValid: true,
      patientId: segments[1]
    };
  }

  // 1. DOCTOR PANEL
  if (primary === 'doctor') {
    return {
      raw: rawHash || '#/' + clean,
      panel: 'unknown',
      isHome: false,
      isCategory: false,
      isDetail: false,
      isValid: false
    };
  }

  // 2. SECRETARY PANEL
  if (primary === 'secretary') {
    if (segments.length === 1) {
      // #/secretary -> Secretary Dashboard
      return {
        raw: '#/secretary',
        panel: 'secretary',
        isHome: true,
        isCategory: false,
        isDetail: false,
        isValid: true,
        secretary: {
          category: 'dashboard',
          categoryTitle: SECRETARY_CATEGORIES.dashboard.title
        }
      };
    }

    const catKey = segments[1].toLowerCase();
    const catConfig = SECRETARY_CATEGORIES[catKey];

    if (!catConfig) {
      // Unknown category under secretary
      return {
        raw: `#${clean}`,
        panel: 'secretary',
        isHome: false,
        isCategory: false,
        isDetail: false,
        isValid: false,
        secretary: {}
      };
    }

    if (segments.length === 2) {
      // #/secretary/:category
      return {
        raw: `#/secretary/${catKey}`,
        panel: 'secretary',
        isHome: catKey === 'dashboard',
        isCategory: true,
        isDetail: false,
        isValid: true,
        secretary: {
          category: catConfig.id,
          categoryTitle: catConfig.title,
          subOption: catConfig.defaultSubOption,
          subOptionTitle: catConfig.subOptions && catConfig.defaultSubOption
            ? catConfig.subOptions[catConfig.defaultSubOption]?.label
            : undefined
        }
      };
    }

    if (segments.length === 3) {
      const subKey = segments[2].toLowerCase();
      const subConfig = catConfig.subOptions ? catConfig.subOptions[subKey] : undefined;

      if (!subConfig) {
        return {
          raw: `#${clean}`,
          panel: 'secretary',
          isHome: false,
          isCategory: false,
          isDetail: false,
          isValid: false,
          secretary: {
            category: catConfig.id,
            categoryTitle: catConfig.title
          }
        };
      }

      return {
        raw: `#/secretary/${catKey}/${subKey}`,
        panel: 'secretary',
        isHome: false,
        isCategory: false,
        isDetail: true,
        isValid: true,
        secretary: {
          category: catConfig.id,
          categoryTitle: catConfig.title,
          subOption: subConfig.id,
          subOptionTitle: subConfig.label
        }
      };
    }

    return {
      raw: `#${clean}`,
      panel: 'secretary',
      isHome: false,
      isCategory: false,
      isDetail: false,
      isValid: false
    };
  }

  // Any other path is unknown
  return {
    raw: `#${clean}`,
    panel: 'unknown',
    isHome: false,
    isCategory: false,
    isDetail: false,
    isValid: false
  };
};

/**
 * Programmatic navigation helper
 */
export const navigate = (to: string, options?: { replace?: boolean }) => {
  if (typeof window === 'undefined') return;

  let targetHash = to.startsWith('#') ? to : `#${to}`;
  if (!targetHash.startsWith('#/')) {
    targetHash = `#/${targetHash.slice(1)}`;
  }

  if (options?.replace) {
    const url = new URL(window.location.href);
    url.hash = targetHash;
    window.location.replace(url.toString());
  } else {
    window.location.hash = targetHash;
  }
};

/**
 * React hook to subscribe to hash location changes
 */
export const useHashRoute = (): [ParsedRoute, (to: string, options?: { replace?: boolean }) => void] => {
  const [route, setRoute] = useState<ParsedRoute>(() => {
    return parseRoute(typeof window !== 'undefined' ? window.location.hash : '');
  });

  const handleHashChange = useCallback(() => {
    const newRoute = parseRoute(window.location.hash);
    setRoute(newRoute);
  }, []);

  useEffect(() => {
    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('popstate', handleHashChange);

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('popstate', handleHashChange);
    };
  }, [handleHashChange]);

  return [route, navigate];
};
