import React, { createContext, useContext, useState, useEffect } from 'react';
import type {
  ClinicScope,
  PracticeType,
  UserRole,
  Doctor,
  ServiceItem,
  Patient,
  Appointment,
  AppointmentStatus,
  PresenceStatus,
  OnlineRequest,
  FinancialTransaction,
  FollowUpTask,
  ClinicExpense,
  ExpenseCategory,
  FollowUpStatus,
  DoctorDaySchedule,
  PaymentAccount,
  GlobalShiftsConfig,
  Deposit,
  WalkInVisit
} from '../types';
import { getTodayJalaliDate, toEnglishDigits, toFarsiDigits } from '../utils/persianUtils';
import {
  settingsApi,
  doctorsApi,
  servicesApi,
  paymentAccountsApi,
  patientsApi,
  appointmentsApi,
  financeApi,
  followUpsApi,
  onlineRequestsApi,
  depositsApi,
  walkInVisitsApi,
  bootstrapApi,
  type CreateWalkInDto,
  type CreateDepositDto,
  type UpdateDepositDto,
  type AdjustDepositAmountDto,
  type RefundDepositDto
} from '../services/api';

const DEFAULT_GLOBAL_SHIFTS: GlobalShiftsConfig = {
  morning: { startTime: '09:00', endTime: '14:00' },
  evening: { startTime: '16:00', endTime: '21:00' }
};

const DEFAULT_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  { id: 'consumables', name: 'مواد مصرفی' },
  { id: 'rent', name: 'اجاره و رهن' },
  { id: 'salaries', name: 'حقوق پرسنل' },
  { id: 'equipment', name: 'تجهیزات و تعمیرات' },
  { id: 'utilities', name: 'قبوض و نگهداری' },
  { id: 'other', name: 'متفرقه' }
];

export const PRACTICE_PAYMENT_ACCOUNTS = {
  aesthetic: [
    'بانک ایران زمین',
    'بانک رفاه',
    'کارتخوان',
    'شیخ فضل‌الله (مجتبی)',
    'شیخ فضل‌الله (حسین)',
    'شیخ فضل‌الله (احمد)',
    'بانک سپه',
    'بانک تجارت',
    'بانک ملی',
    'نقد'
  ],
  dental: [
    'کارتخوان',
    'کارت به کارت (بانک ایران زمین)',
    'نقد'
  ],
  laser: [
    'بانک ایران زمین',
    'بانک رفاه',
    'کارتخوان',
    'شیخ فضل‌الله (مجتبی)',
    'شیخ فضل‌الله (حسین)',
    'شیخ فضل‌الله (احمد)',
    'بانک سپه',
    'بانک تجارت',
    'بانک ملی',
    'نقد'
  ]
};

export const hasPracticeMembership = (patient: Patient | null | undefined, targetScope: ClinicScope | PracticeType): boolean => {
  if (!patient) return false;
  if (targetScope === 'unified') return true;
  if (patient.memberships && patient.memberships.length > 0) {
    return patient.memberships.some(m => m.practice === targetScope);
  }
  return patient.primaryPractice === targetScope;
};

export const getSuggestedNextFileNumber = (patientsList: Patient[], targetPractice: PracticeType): string => {
  let maxNum = 0;
  for (const p of patientsList) {
    if (p.isDeleted) continue;
    const mem = p.memberships?.find(m => m.practice === targetPractice);
    const numStr = mem?.physicalFileNumber || null;
    if (numStr) {
      const parsed = parseInt(toEnglishDigits(numStr).replace(/\D/g, ''), 10);
      if (Number.isSafeInteger(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return String(maxNum + 1);
};

export const getPracticeMaxFileNumber = (patientsList: Patient[], targetPractice: PracticeType): string => {
  let maxNum = 0;
  for (const p of patientsList) {
    if (p.isDeleted) continue;
    const mem = p.memberships?.find(m => m.practice === targetPractice);
    const numStr = mem?.physicalFileNumber || null;
    if (numStr) {
      const parsed = parseInt(toEnglishDigits(numStr).replace(/\D/g, ''), 10);
      if (Number.isSafeInteger(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return String(maxNum);
};

export const getPhysicalFileNumber = (patient: Patient | null | undefined, practice?: PracticeType | ClinicScope | null): string => {
  if (!patient) return '';
  const targetPractice = (practice && practice !== 'unified') ? practice : null;
  if (targetPractice) {
    if (patient.memberships && patient.memberships.length > 0) {
      const found = patient.memberships.find(m => m.practice === targetPractice);
      if (found && found.physicalFileNumber) return found.physicalFileNumber;
    }
    return '';
  }

  // Fallback when no specific practice is requested
  if (patient.memberships && patient.memberships.length > 0) {
    const primary = patient.memberships.find(m => m.practice === patient.primaryPractice) || patient.memberships[0];
    if (primary && primary.physicalFileNumber) return primary.physicalFileNumber;
  }
  return '';
};

export const getPatientFileNumberDisplay = (patient: Patient | null | undefined, targetScope?: ClinicScope | PracticeType | null): string => {
  if (!patient) return '-';
  const dentalNum = getPhysicalFileNumber(patient, 'dental');
  const aestheticNum = getPhysicalFileNumber(patient, 'aesthetic');
  const laserNum = getPhysicalFileNumber(patient, 'laser');

  if (targetScope === 'dental') {
    return dentalNum ? toFarsiDigits(dentalNum) : '-';
  }
  if (targetScope === 'aesthetic') {
    return aestheticNum ? toFarsiDigits(aestheticNum) : '-';
  }
  if (targetScope === 'laser') {
    return laserNum ? toFarsiDigits(laserNum) : '-';
  }

  // Scope === 'unified' (All practices)
  const parts: string[] = [];
  if (hasPracticeMembership(patient, 'aesthetic')) {
    parts.push(`زیبایی: ${aestheticNum ? toFarsiDigits(aestheticNum) : '-'}`);
  }
  if (hasPracticeMembership(patient, 'dental')) {
    parts.push(`دندان: ${dentalNum ? toFarsiDigits(dentalNum) : '-'}`);
  }
  if (hasPracticeMembership(patient, 'laser')) {
    parts.push(`لیزر: ${laserNum ? toFarsiDigits(laserNum) : '-'}`);
  }

  if (parts.length > 0) {
    return parts.join(' | ');
  }
  return '-';
};

export interface NewAppointmentPrefillData {
  doctorId?: string;
  date?: string;
  timeSlot?: string;
  patient?: Patient | null;
  newPatientName?: string;
  newPatientMobile?: string;
  serviceId?: string;
  notes?: string;
  isSlotBooking?: boolean;
  previousAppointmentId?: string;
}

export interface CheckoutServiceInput {
  serviceId?: string;
  serviceName: string;
  cost: number;
  defaultPaymentTermDays?: number;
}

export interface CheckoutPaymentInput {
  method?: 'cash' | 'pos_aesthetic' | 'pos_dental' | 'pos_laser' | 'card_transfer' | string;
  posAccount: string;
  amount: number;
  paymentAccountId?: string;
}

export interface CheckoutRecordData {
  patientId: string;
  patientName: string;
  fileNumber: string;
  appointmentId?: string;
  practice: PracticeType;
  date: string;
  timestamp?: string;
  services?: CheckoutServiceInput[];
  serviceName?: string;
  serviceId?: string;
  totalCost: number;
  discount?: number;
  netCost?: number;
  paidAmount: number;
  remainingDebt: number;
  paymentMethod: 'cash' | 'pos_aesthetic' | 'pos_dental' | 'pos_laser' | 'card_transfer' | 'multiple';
  posAccount: string;
  payments?: CheckoutPaymentInput[];
  debtDueDate?: string;
  notes?: string;
  depositId?: string;
  customFileNumber?: string;
}

interface ClinicContextType {
  scope: ClinicScope;
  setScope: (scope: ClinicScope) => void;
  activeView: string;
  setActiveView: (view: string) => void;
  remindersTab: 'today_visits' | 'overdue_debts' | 'unsettled_visits' | 'secretary_calls';
  setRemindersTab: (tab: 'today_visits' | 'overdue_debts' | 'unsettled_visits' | 'secretary_calls') => void;
  appointmentsTab: 'schedule' | 'online_requests' | 'canceled_no_replacement';
  setAppointmentsTab: (tab: 'schedule' | 'online_requests' | 'canceled_no_replacement') => void;
  userRole: UserRole;
  setUserRole: (role: UserRole) => void;
  isDoctorPanel: boolean;
  setIsDoctorPanel: (val: boolean) => void;

  doctors: Doctor[];
  services: ServiceItem[];
  patients: Patient[];
  appointments: Appointment[];
  onlineRequests: OnlineRequest[];
  transactions: FinancialTransaction[];
  followUps: FollowUpTask[];
  expenses: ClinicExpense[];

  selectedPatient: Patient | null;
  setSelectedPatient: (patient: Patient | null) => void;
  openPatientProfile: (patientOrId: Patient | string) => void;

  // Layout state
  isSidebarOpen: boolean;
  setIsSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toggleSidebar: () => void;
  isTopBarOpen: boolean;
  setIsTopBarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toggleTopBar: () => void;

  // Modals state
  isGlobalSearchOpen: boolean;
  setIsGlobalSearchOpen: (open: boolean) => void;

  isNewAppointmentOpen: boolean;
  setIsNewAppointmentOpen: (open: boolean) => void;
  newAppointmentPrefill: NewAppointmentPrefillData | null;
  setNewAppointmentPrefill: (prefill: NewAppointmentPrefillData | null) => void;
  openNewAppointment: (prefill?: NewAppointmentPrefillData) => void;

  isQuickCheckoutOpen: boolean;
  setIsQuickCheckoutOpen: (open: boolean) => void;
  selectedAppointmentForCheckout: Appointment | null;
  openQuickCheckout: (appointment: Appointment) => void;

  isPaymentCollectionOpen: boolean;
  setIsPaymentCollectionOpen: (open: boolean) => void;
  selectedPatientForPayment: Patient | null;
  selectedTransactionForPayment: FinancialTransaction | null;
  selectedPracticeForPayment: PracticeType | null;
  openPaymentCollection: (patient: Patient, transaction?: FinancialTransaction | null, practice?: PracticeType) => void;

  isFollowUpResultOpen: boolean;
  setIsFollowUpResultOpen: (open: boolean) => void;
  selectedFollowUpTask: FollowUpTask | null;
  openFollowUpModal: (task: FollowUpTask) => void;

  isNewPatientOpen: boolean;
  setIsNewPatientOpen: (open: boolean) => void;

  isNewExpenseOpen: boolean;
  setIsNewExpenseOpen: (open: boolean) => void;

  isCancelAppointmentOpen: boolean;
  setIsCancelAppointmentOpen: (open: boolean) => void;
  selectedAppointmentForCancel: Appointment | null;
  openCancelAppointment: (apt: Appointment) => void;

  // Dashboard Specific Date State
  dashboardDate: string;
  setDashboardDate: (date: string) => void;

  // Membership & File Number Helpers
  ensurePatientMembership: (patientId: string, practice: PracticeType, customFileNumber?: string) => void;
  updatePhysicalFileNumber: (patientId: string, practice: PracticeType, newFileNumber: string) => void;
  releasePhysicalFileNumber: (patientId: string, practice: PracticeType) => Promise<void>;
  softDeletePatient: (patientId: string, reason: string, notes?: string) => Promise<void>;
  restorePatient: (patientId: string) => Promise<void>;
  walkInVisits: WalkInVisit[];
  addWalkInVisit: (data: CreateWalkInDto) => Promise<WalkInVisit>;
  convertWalkInVisit: (id: string, patientId: string) => Promise<void>;
  isNewWalkInOpen: boolean;
  setIsNewWalkInOpen: (open: boolean) => void;
  openNewWalkIn: () => void;
  isConvertWalkInOpen: boolean;
  setIsConvertWalkInOpen: (open: boolean) => void;
  selectedWalkInForConvert: WalkInVisit | null;
  setSelectedWalkInForConvert: (walkIn: WalkInVisit | null) => void;
  openConvertWalkIn: (walkIn: WalkInVisit) => void;
  closeConvertWalkIn: () => void;
  pendingUnattendedTab: 'appointments' | 'debts';
  setPendingUnattendedTab: (tab: 'appointments' | 'debts') => void;

  // Action methods
  addAppointment: (apt: Omit<Appointment, 'id'>) => void;
  cancelAppointment: (id: string, type: 'rescheduled' | 'no_replacement', reason?: string) => void;
  updateAppointmentStatus: (id: string, status: AppointmentStatus) => void;
  updateAppointmentPresenceStatus: (id: string, presenceStatus: PresenceStatus) => void;
  checkAppointmentConflict: (date: string, timeSlot: string, doctorIdOrPractice: string, excludeApptId?: string) => boolean;
  getSlotActiveCount: (date: string, timeSlot: string, doctorIdOrPractice: string, excludeApptId?: string) => number;
  approveOnlineRequest: (id: string, confirmedDate?: string, timeSlot?: string, doctorId?: string, customMessage?: string) => boolean | Promise<boolean>;
  rejectOnlineRequest: (id: string, reason: string) => void | Promise<void>;
  recordCheckout: (trxData: CheckoutRecordData) => Promise<void>;
  collectPayment: (patientId: string, amount: number, posAccount: string, practice: PracticeType, transactionId?: string, debtDueDate?: string, notes?: string, customRecordDate?: string) => boolean | Promise<boolean>;
  updateFollowUp: (id: string, status: FollowUpStatus, resultNote: string) => void | Promise<void>;
  createTask: (taskData: Omit<FollowUpTask, 'id'> & { title?: string }) => void | Promise<void>;
  paymentAccounts: PaymentAccount[];
  globalShifts: GlobalShiftsConfig;
  updateGlobalShifts: (shifts: GlobalShiftsConfig) => void;
  expenseCategories: ExpenseCategory[];
  updateExpenseCategories: (categories: ExpenseCategory[]) => Promise<void>;
  updateDoctorSchedule: (doctorId: string, schedule: DoctorDaySchedule[]) => void;
  addPaymentAccount: (account: Omit<PaymentAccount, 'id'>) => void;
  updatePaymentAccount: (id: string, account: Omit<PaymentAccount, 'id'>) => void;
  togglePaymentAccountActive: (id: string) => Promise<void>;
  getPracticePaymentAccounts: (practice: PracticeType) => string[];
  addPatient: (patientData: Omit<Patient, 'id' | 'fileNumber' | 'createdAt' | 'balance'> & { customFileNumber?: string }) => Promise<Patient>;
  addExpense: (expenseData: Omit<ClinicExpense, 'id'>) => void;
  updateExpense: (id: string, expenseData: Partial<ClinicExpense>) => Promise<ClinicExpense>;
  addService: (serviceData: Omit<ServiceItem, 'id'>) => void;
  updateService: (id: string, serviceData: Partial<ServiceItem>) => void;
  toggleServiceActive: (id: string) => void;
  toggleServiceFirstTime: (id: string) => void;
  markPatientProfileCompleted: (patientId: string) => void;
  refreshPatients: () => Promise<void>;
  refreshFinance: () => Promise<void>;
  mergePatients: (patientAId: string, patientBId: string, primaryPatientId: string) => Promise<Patient>;

  // Deposits State & Methods
  deposits: Deposit[];
  isNewDepositOpen: boolean;
  setIsNewDepositOpen: (open: boolean) => void;
  newDepositPrefill: NewDepositPrefillData | null;
  setNewDepositPrefill: (prefill: NewDepositPrefillData | null) => void;
  openNewDeposit: (prefill?: NewDepositPrefillData) => void;
  selectedDepositForDetail: Deposit | null;
  setSelectedDepositForDetail: (deposit: Deposit | null) => void;
  openDepositDetail: (depositOrId: Deposit | string) => void;
  refreshDeposits: () => Promise<void>;
  addDeposit: (depositData: CreateDepositDto) => Promise<Deposit>;
  updateDeposit: (id: string, data: UpdateDepositDto) => Promise<Deposit>;
  adjustDepositAmount: (id: string, data: AdjustDepositAmountDto) => Promise<Deposit>;
  refundDeposit: (id: string, data: RefundDepositDto) => Promise<Deposit>;
  applyDepositToService: (depositId: string, obligationId: string, amount?: number) => Promise<Deposit>;
}

export interface NewDepositPrefillData {
  patient?: Patient | null;
  practice?: PracticeType;
}


const ClinicContext = createContext<ClinicContextType | undefined>(undefined);

export const ClinicProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [scope, setScope] = useState<ClinicScope>('unified');
  const [activeViewState, setActiveViewState] = useState<string>('dashboard');

  const setActiveView = (view: string) => {
    setActiveViewState(view);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };

  const [remindersTab, setRemindersTab] = useState<'today_visits' | 'overdue_debts' | 'unsettled_visits' | 'secretary_calls'>('overdue_debts');
  const [appointmentsTab, setAppointmentsTab] = useState<'schedule' | 'online_requests' | 'canceled_no_replacement'>('schedule');
  const [userRole, setUserRole] = useState<UserRole>('receptionist');

  const [isDoctorPanel, setIsDoctorPanelState] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.location.pathname.startsWith('/doctor') || window.location.hash.startsWith('#/doctor');
    }
    return false;
  });

  const setIsDoctorPanel = (val: boolean) => {
    setIsDoctorPanelState(val);
    if (typeof window !== 'undefined') {
      if (val) {
        window.history.pushState(null, '', '/doctor');
      } else {
        window.history.pushState(null, '', '/');
      }
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const isDoc = window.location.pathname.startsWith('/doctor') || window.location.hash.startsWith('#/doctor');
      setIsDoctorPanelState(isDoc);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [globalShifts, setGlobalShifts] = useState<GlobalShiftsConfig>(DEFAULT_GLOBAL_SHIFTS);
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategory[]>(DEFAULT_EXPENSE_CATEGORIES);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccount[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [onlineRequests, setOnlineRequests] = useState<OnlineRequest[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpTask[]>([]);
  const [expenses, setExpenses] = useState<ClinicExpense[]>([]);

  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

  // Layout state
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 768;
    }
    return true;
  });

  const [isTopBarOpen, setIsTopBarOpen] = useState<boolean>(true);

  // Toggle Sidebar: if opening, auto-close TopBar (Option 1 mutual exclusion)
  const toggleSidebar = () => {
    setIsSidebarOpen(prev => {
      const willOpen = !prev;
      if (willOpen) {
        setIsTopBarOpen(false);
      }
      return willOpen;
    });
  };

  // Toggle TopBar: if opening, auto-close Sidebar (Option 1 mutual exclusion)
  const toggleTopBar = () => {
    setIsTopBarOpen(prev => {
      const willOpen = !prev;
      if (willOpen) {
        setIsSidebarOpen(false);
      }
      return willOpen;
    });
  };

  // Auto-open both bars when crossing from mobile to desktop viewport
  useEffect(() => {
    let prevWidth = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const handleResize = () => {
      const currentWidth = window.innerWidth;
      if (prevWidth < 768 && currentWidth >= 768) {
        setIsSidebarOpen(true);
        setIsTopBarOpen(true);
      }
      prevWidth = currentWidth;
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Modals state
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState<boolean>(false);
  const [isNewAppointmentOpen, setIsNewAppointmentOpen] = useState<boolean>(false);
  const [newAppointmentPrefill, setNewAppointmentPrefill] = useState<NewAppointmentPrefillData | null>(null);

  const [isQuickCheckoutOpen, setIsQuickCheckoutOpen] = useState<boolean>(false);
  const [selectedAppointmentForCheckout, setSelectedAppointmentForCheckout] = useState<Appointment | null>(null);

  const [isPaymentCollectionOpen, setIsPaymentCollectionOpen] = useState<boolean>(false);
  const [selectedPatientForPayment, setSelectedPatientForPayment] = useState<Patient | null>(null);
  const [selectedTransactionForPayment, setSelectedTransactionForPayment] = useState<FinancialTransaction | null>(null);
  const [selectedPracticeForPayment, setSelectedPracticeForPayment] = useState<PracticeType | null>(null);

  const [isFollowUpResultOpen, setIsFollowUpResultOpen] = useState<boolean>(false);
  const [selectedFollowUpTask, setSelectedFollowUpTask] = useState<FollowUpTask | null>(null);

  const [isNewPatientOpen, setIsNewPatientOpen] = useState<boolean>(false);
  const [isNewExpenseOpen, setIsNewExpenseOpen] = useState<boolean>(false);

  const [isCancelAppointmentOpen, setIsCancelAppointmentOpen] = useState<boolean>(false);
  const [selectedAppointmentForCancel, setSelectedAppointmentForCancel] = useState<Appointment | null>(null);

  // Deposits state
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [isNewDepositOpen, setIsNewDepositOpen] = useState<boolean>(false);
  const [newDepositPrefill, setNewDepositPrefill] = useState<NewDepositPrefillData | null>(null);
  const [selectedDepositForDetail, setSelectedDepositForDetail] = useState<Deposit | null>(null);

  // Dashboard specific date state
  const [dashboardDate, setDashboardDate] = useState<string>(getTodayJalaliDate());
  // WalkInVisits state
  const [walkInVisits, setWalkInVisits] = useState<WalkInVisit[]>([]);
  const [isNewWalkInOpen, setIsNewWalkInOpen] = useState<boolean>(false);
  const openNewWalkIn = () => setIsNewWalkInOpen(true);
  const [isConvertWalkInOpen, setIsConvertWalkInOpen] = useState<boolean>(false);
  const [selectedWalkInForConvert, setSelectedWalkInForConvert] = useState<WalkInVisit | null>(null);

  const openConvertWalkIn = (walkIn: WalkInVisit) => {
    setSelectedWalkInForConvert(walkIn);
    setIsConvertWalkInOpen(true);
  };

  const closeConvertWalkIn = () => {
    setIsConvertWalkInOpen(false);
    setSelectedWalkInForConvert(null);
  };

  // Pending unattended tab state for Overdue Hub
  const [pendingUnattendedTab, setPendingUnattendedTab] = useState<'appointments' | 'debts'>('appointments');

  // Phase 2-7: Initial Fetch for Persistent Backend Domain Data
  useEffect(() => {
    let isMounted = true;

    const loadBackendData = async () => {
      try {
        // High-Performance Consolidated Initial Load (1 single HTTP round-trip)
        const bootstrap = await bootstrapApi.getBootstrapData().catch(err => {
          console.warn('Consolidated bootstrap load failed, falling back to parallel fetch:', err);
          return null;
        });

        if (bootstrap && isMounted) {
          if (bootstrap.shifts) setGlobalShifts(bootstrap.shifts);
          if (Array.isArray(bootstrap.expenseCategories) && bootstrap.expenseCategories.length > 0) setExpenseCategories(bootstrap.expenseCategories);
          if (Array.isArray(bootstrap.doctors)) setDoctors(bootstrap.doctors);
          if (Array.isArray(bootstrap.services)) setServices(bootstrap.services);
          if (Array.isArray(bootstrap.paymentAccounts)) setPaymentAccounts(bootstrap.paymentAccounts);
          if (Array.isArray(bootstrap.patients)) setPatients(bootstrap.patients);
          if (Array.isArray(bootstrap.appointments)) setAppointments(bootstrap.appointments);
          if (Array.isArray(bootstrap.transactions)) setTransactions(bootstrap.transactions);
          if (Array.isArray(bootstrap.expenses)) setExpenses(bootstrap.expenses);
          if (Array.isArray(bootstrap.tasks)) setFollowUps(bootstrap.tasks);
          if (Array.isArray(bootstrap.onlineRequests)) setOnlineRequests(bootstrap.onlineRequests);
          if (Array.isArray(bootstrap.deposits)) setDeposits(bootstrap.deposits);
          if (Array.isArray(bootstrap.walkInVisits)) setWalkInVisits(bootstrap.walkInVisits);
          return;
        }

        // Resilient Fallback to individual requests if bootstrap failed
        const [shiftsData, catsData, docsData, srvsData, accsData, patsData, aptsData, trxsData, expsData, tasksData, reqsData, depsData, walkInsData] = await Promise.all([
          settingsApi.getGlobalShifts().catch(() => null),
          settingsApi.getExpenseCategories().catch(() => null),
          doctorsApi.getDoctors().catch(() => null),
          servicesApi.getServices().catch(() => null),
          paymentAccountsApi.getPaymentAccounts().catch(() => null),
          patientsApi.getPatients().catch(() => null),
          appointmentsApi.getAppointments().catch(() => null),
          financeApi.getTransactions().catch(() => null),
          financeApi.getExpenses().catch(() => null),
          followUpsApi.getTasks().catch(() => null),
          onlineRequestsApi.getRequests().catch(() => null),
          depositsApi.getDeposits().catch(() => null),
          walkInVisitsApi.getWalkInVisits().catch(() => null)
        ]);

        if (!isMounted) return;

        if (shiftsData) setGlobalShifts(shiftsData);
        if (Array.isArray(catsData) && catsData.length > 0) setExpenseCategories(catsData);
        if (Array.isArray(docsData)) setDoctors(docsData);
        if (Array.isArray(srvsData)) setServices(srvsData);
        if (Array.isArray(accsData)) setPaymentAccounts(accsData);
        if (Array.isArray(patsData)) setPatients(patsData);
        if (Array.isArray(aptsData)) setAppointments(aptsData);
        if (Array.isArray(trxsData)) setTransactions(trxsData);
        if (Array.isArray(expsData)) setExpenses(expsData);
        if (Array.isArray(tasksData)) setFollowUps(tasksData);
        if (Array.isArray(reqsData)) setOnlineRequests(reqsData);
        if (Array.isArray(depsData)) setDeposits(depsData);
        if (Array.isArray(walkInsData)) setWalkInVisits(walkInsData);
      } catch (err) {
        console.error('Failed to load initial Phase 6 backend data:', err);
      }
    };

    loadBackendData();

    return () => {
      isMounted = false;
    };
  }, []);

  const openNewAppointment = (prefill?: NewAppointmentPrefillData) => {
    setNewAppointmentPrefill(prefill || null);
    setIsNewAppointmentOpen(true);
  };

  const openQuickCheckout = (appointment: Appointment) => {
    if (appointment.id && transactions.some(t => t.appointmentId === appointment.id && t.trxType === 'service')) {
      alert('برای این نوبت قبلاً تسویه مالی انجام شده است.');
      return;
    }
    setSelectedAppointmentForCheckout(appointment);
    setIsQuickCheckoutOpen(true);
  };

  const openPaymentCollection = (
    patient: Patient,
    transaction?: FinancialTransaction | null,
    practice?: PracticeType
  ) => {
    const freshPatient = patients.find(p => p.id === patient.id) || patient;
    setSelectedPatientForPayment(freshPatient);
    setSelectedTransactionForPayment(transaction || null);
    setSelectedPracticeForPayment(practice || transaction?.practice || null);
    setIsPaymentCollectionOpen(true);
  };

  const openFollowUpModal = (task: FollowUpTask) => {
    setSelectedFollowUpTask(task);
    setIsFollowUpResultOpen(true);
  };

  const openCancelAppointment = (apt: Appointment) => {
    setSelectedAppointmentForCancel(apt);
    setIsCancelAppointmentOpen(true);
  };

  const openPatientProfile = (patientOrId: Patient | string) => {
    if (typeof patientOrId === 'string') {
      const found = patients.find(p => p.id === patientOrId);
      if (found) setSelectedPatient(found);
    } else {
      setSelectedPatient(patientOrId);
    }
  };

  const getSlotActiveCount = (date: string, timeSlot: string, doctorIdOrPractice: string, excludeApptId?: string): number => {
    const normDate = toEnglishDigits(date).trim().replace(/\//g, '-');
    const normSlot = toEnglishDigits(timeSlot).trim();

    let targetPractice: PracticeType | undefined;
    if (doctorIdOrPractice === 'aesthetic' || doctorIdOrPractice === 'dental' || doctorIdOrPractice === 'laser') {
      targetPractice = doctorIdOrPractice;
    } else {
      const doc = doctors.find(d => d.id === doctorIdOrPractice);
      targetPractice = doc?.practice;
    }

    return appointments.filter(apt => {
      if (excludeApptId && apt.id === excludeApptId) return false;
      if (apt.status === 'canceled' || apt.status === 'rescheduled') return false;
      if (targetPractice && apt.practice !== targetPractice) return false;
      const aptDate = toEnglishDigits(apt.date).trim().replace(/\//g, '-');
      const aptSlot = toEnglishDigits(apt.timeSlot).trim();
      return aptDate === normDate && aptSlot === normSlot;
    }).length;
  };

  const checkAppointmentConflict = (date: string, timeSlot: string, doctorIdOrPractice: string, excludeApptId?: string): boolean => {
    return getSlotActiveCount(date, timeSlot, doctorIdOrPractice, excludeApptId) >= 3;
  };

  const ensurePatientMembership = async (patientId: string, practice: PracticeType, customFileNumber?: string) => {
    // Check if patient already has membership for this practice in current state
    const existingPatient = patients.find(p => p.id === patientId);
    if (existingPatient?.memberships?.some(m => m.practice === practice)) {
      return;
    }

    try {
      const updated = await patientsApi.addPatientMembership(patientId, practice, customFileNumber);
      setPatients(prev => prev.map(p => p.id === patientId ? updated : p));
      if (selectedPatient?.id === patientId) {
        setSelectedPatient(updated);
      }
    } catch (err: any) {
      if (err.message && (err.message.includes('از قبل در این مطب دارای پرونده') || err.message.includes('عضویت فعال در این مطب'))) {
        console.info('Patient already has membership for practice:', practice);
        return;
      }
      console.error('Failed to ensure patient membership:', err);
      alert(err.message || 'خطا در ثبت عضویت مطب بیمار');
    }
  };

  const updatePhysicalFileNumber = async (patientId: string, practice: PracticeType, newFileNumber: string) => {
    try {
      const updated = await patientsApi.updatePhysicalFileNumber(patientId, practice, newFileNumber);
      setPatients(prev => prev.map(p => p.id === patientId ? updated : p));
      if (selectedPatient?.id === patientId) {
        setSelectedPatient(updated);
      }
    } catch (err: any) {
      console.error('Failed to update physical file number:', err);
      alert(err.message || 'خطا در تغییر شماره پرونده فیزیکی');
    }
  };

  const releasePhysicalFileNumber = async (patientId: string, practice: PracticeType) => {
    try {
      const updated = await patientsApi.releasePhysicalFileNumber(patientId, practice);
      setPatients(prev => prev.map(p => p.id === patientId ? updated : p));
      if (selectedPatient?.id === patientId) {
        setSelectedPatient(updated);
      }
    } catch (err: any) {
      console.error('Failed to release physical file number:', err);
      alert(err.message || 'خطا در آزادسازی شماره پرونده فیزیکی');
      throw err;
    }
  };

  const softDeletePatient = async (patientId: string, reason: string, notes?: string) => {
    try {
      const updated = await patientsApi.softDeletePatient(patientId, reason, notes);
      setPatients(prev => prev.map(p => p.id === patientId ? updated : p));
      if (selectedPatient?.id === patientId) {
        setSelectedPatient(updated);
      }
    } catch (err: any) {
      console.error('Failed to soft delete patient:', err);
      alert(err.message || 'خطا در حذف منطقی بیمار');
      throw err;
    }
  };

  const restorePatient = async (patientId: string) => {
    try {
      const updated = await patientsApi.restorePatient(patientId);
      setPatients(prev => prev.map(p => p.id === patientId ? updated : p));
      if (selectedPatient?.id === patientId) {
        setSelectedPatient(updated);
      }
    } catch (err: any) {
      console.error('Failed to restore patient:', err);
      alert(err.message || 'خطا در بازیابی بیمار');
      throw err;
    }
  };

  const addWalkInVisit = async (data: CreateWalkInDto): Promise<WalkInVisit> => {
    try {
      const newRec = await walkInVisitsApi.createWalkInVisit(data);
      setWalkInVisits(prev => [newRec, ...prev]);
      return newRec;
    } catch (err: any) {
      console.error('Failed to add walk-in visit:', err);
      throw err;
    }
  };

  const convertWalkInVisit = async (id: string, patientId: string) => {
    try {
      const updated = await walkInVisitsApi.convertWalkInVisit(id, patientId);
      setWalkInVisits(prev => prev.map(w => w.id === id ? updated : w));
      // Refresh transactions and patient balance
      const [freshTrxs, freshPats] = await Promise.all([
        financeApi.getTransactions(),
        patientsApi.getPatients()
      ]);
      setTransactions(freshTrxs);
      setPatients(freshPats);
    } catch (err: any) {
      console.error('Failed to convert walk-in visit:', err);
      alert(err.message || 'خطا در اتصال مراجعه آزاد به پرونده');
      throw err;
    }
  };

  const addAppointment = async (aptData: Omit<Appointment, 'id'>) => {
    try {
      const existingPatientBefore = aptData.patientId
        ? patients.find(p => p.id === aptData.patientId)
        : undefined;
      const hadMembershipBefore = Boolean(
        existingPatientBefore?.memberships?.some(m => m.practice === aptData.practice)
      );

      if (aptData.patientId && !hadMembershipBefore) {
        await ensurePatientMembership(aptData.patientId, aptData.practice);
      }

      const created = await appointmentsApi.createAppointment(aptData);

      setAppointments(prev => {
        const updatedPrev = aptData.previousAppointmentId
          ? prev.map(a =>
              a.id === aptData.previousAppointmentId
                ? {
                    ...a,
                    status: 'rescheduled' as AppointmentStatus,
                    cancellationType: 'rescheduled' as const,
                    cancellationReason: 'تغییر نوبت و تعیین زمان جدید',
                    replacementAppointmentId: created.id
                  }
                : a
            )
          : prev;
        const next = [...updatedPrev.filter(a => a.id !== created.id), created];
        next.sort((a, b) => {
          if (a.date !== b.date) return a.date.localeCompare(b.date);
          return toEnglishDigits(a.timeSlot).localeCompare(toEnglishDigits(b.timeSlot));
        });
        return next;
      });

      // Only refresh the single affected patient if membership was newly created or missing in local cache
      if (aptData.patientId && (!existingPatientBefore || !hadMembershipBefore)) {
        try {
          const freshPat = await patientsApi.getPatientById(aptData.patientId);
          setPatients(prev => {
            const exists = prev.some(p => p.id === freshPat.id);
            return exists ? prev.map(p => p.id === freshPat.id ? freshPat : p) : [freshPat, ...prev];
          });
          if (selectedPatient?.id === freshPat.id) {
            setSelectedPatient(freshPat);
          }
        } catch {
          // Fallback silently — ensurePatientMembership already synced patient
        }
      }
    } catch (err: any) {
      console.error('Failed to add appointment:', err);
      alert(err.message || 'خطا در ثبت نوبت جدید');
      throw err;
    }
  };

  const cancelAppointment = async (id: string, type: 'rescheduled' | 'no_replacement', reason?: string) => {
    try {
      const updated = await appointmentsApi.cancelAppointment(id, type, reason);
      setAppointments(prev => prev.map(a => a.id === id ? updated : a));
    } catch (err: any) {
      console.error('Failed to cancel appointment:', err);
      alert(err.message || 'خطا در لغو نوبت');
    }
  };

  const updateAppointmentStatus = async (id: string, status: AppointmentStatus) => {
    try {
      const updated = await appointmentsApi.updateAppointmentStatus(id, status);
      setAppointments(prev => prev.map(a => a.id === id ? updated : a));
    } catch (err: any) {
      console.error('Failed to update appointment status:', err);
      alert(err.message || 'خطا در تغییر وضعیت نوبت');
    }
  };

  const updateAppointmentPresenceStatus = async (id: string, presenceStatus: PresenceStatus) => {
    try {
      const targetApt = appointments.find(a => a.id === id);
      const updated = await appointmentsApi.updateAppointmentPresenceStatus(id, presenceStatus, targetApt?.status);
      setAppointments(prev => prev.map(a => a.id === id ? updated : a));
    } catch (err: any) {
      console.error('Failed to update presence status:', err);
      alert(err.message || 'خطا در تغییر وضعیت حضور بیمار');
    }
  };

  const approveOnlineRequest = async (
    id: string,
    confirmedDate?: string,
    timeSlot?: string,
    doctorId?: string,
    customMessage?: string
  ): Promise<boolean> => {
    try {
      await onlineRequestsApi.approveRequest(id, {
        confirmedDate,
        timeSlot,
        doctorId,
        customMessage
      });

      const [freshReqs, freshApts, freshPats] = await Promise.all([
        onlineRequestsApi.getRequests(),
        appointmentsApi.getAppointments(),
        patientsApi.getPatients()
      ]);

      setOnlineRequests(freshReqs);
      setAppointments(freshApts);
      setPatients(freshPats);
      return true;
    } catch (err: any) {
      console.error('Failed to approve online request:', err);
      alert(err.message || 'خطا در تأیید درخواست آنلاین');
      return false;
    }
  };

  const rejectOnlineRequest = async (id: string, reason: string) => {
    try {
      await onlineRequestsApi.rejectRequest(id, reason);
      const freshReqs = await onlineRequestsApi.getRequests();
      setOnlineRequests(freshReqs);
    } catch (err: any) {
      console.error('Failed to reject online request:', err);
      alert(err.message || 'خطا در رد درخواست آنلاین');
    }
  };

  const recordCheckout = async (trxData: CheckoutRecordData) => {
    try {
      if (trxData.appointmentId && transactions.some(t => t.appointmentId === trxData.appointmentId && t.trxType === 'service')) {
        alert('برای این نوبت قبلاً تسویه مالی ثبت شده است.');
        return;
      }
      let finalPatientId = trxData.patientId;
      const existingPatient = patients.find(p => p.id === trxData.patientId || (p.mobile && p.mobile === trxData.patientName));

      const isUnprofiled = !existingPatient || !existingPatient.memberships || existingPatient.memberships.length === 0 || !existingPatient.memberships.some(m => !!m.physicalFileNumber);

      if (isUnprofiled) {
        const targetAppt = appointments.find(a => a.id === trxData.appointmentId);
        const mobileToUse = targetAppt?.patientMobile || (existingPatient ? existingPatient.mobile : '۰۹۱۲۰۰۰۰۰۰۰');

        let createdPt: Patient;
        if (existingPatient) {
          createdPt = await patientsApi.updatePatient(existingPatient.id, {
            profileStatus: 'completed'
          });
          await ensurePatientMembership(existingPatient.id, trxData.practice || 'aesthetic', trxData.customFileNumber);
          if (trxData.customFileNumber) {
            await updatePhysicalFileNumber(existingPatient.id, trxData.practice || 'aesthetic', trxData.customFileNumber);
          }
        } else {
          createdPt = await patientsApi.createPatient({
            name: trxData.patientName,
            mobile: mobileToUse,
            primaryPractice: trxData.practice || 'aesthetic',
            profileStatus: 'completed',
            memberships: [{ practice: trxData.practice || 'aesthetic', physicalFileNumber: trxData.customFileNumber || '' }]
          });
        }
        finalPatientId = createdPt.id;
      } else if (existingPatient) {
        finalPatientId = existingPatient.id;
        await ensurePatientMembership(existingPatient.id, trxData.practice || 'aesthetic', trxData.customFileNumber);
        if (trxData.customFileNumber) {
          await updatePhysicalFileNumber(existingPatient.id, trxData.practice || 'aesthetic', trxData.customFileNumber);
        }
      }

      // Prepare services list
      const servicesToRecord: CheckoutServiceInput[] = (trxData.services && trxData.services.length > 0)
        ? trxData.services
        : [{
            serviceId: trxData.serviceId,
            serviceName: trxData.serviceName || 'خدمت درمانی',
            cost: trxData.totalCost || 0
          }];

      await financeApi.checkout({
        patientId: finalPatientId,
        appointmentId: trxData.appointmentId,
        practice: trxData.practice || 'aesthetic',
        services: servicesToRecord,
        paidAmount: trxData.paidAmount || 0,
        paymentMethod: trxData.paymentMethod,
        posAccount: trxData.posAccount,
        payments: trxData.payments,
        debtDueDate: trxData.debtDueDate,
        notes: trxData.notes,
        depositId: trxData.depositId,
        timestamp: trxData.timestamp,
        serviceDate: trxData.date || getTodayJalaliDate(),
        recordDate: trxData.date || getTodayJalaliDate()
      });

      const [freshTrxs, freshPats, freshApts, freshDeps] = await Promise.all([
        financeApi.getTransactions(),
        patientsApi.getPatients(),
        appointmentsApi.getAppointments(),
        depositsApi.getDeposits()
      ]);

      setTransactions(freshTrxs);
      setPatients(freshPats);
      setAppointments(freshApts);
      setDeposits(freshDeps);
    } catch (err: any) {
      console.error('Failed to record checkout:', err);
      alert(err.message || 'خطا در ثبت تسویه مالی');
      throw err;
    }
  };

  const collectPayment = async (
    patientId: string,
    amount: number,
    posAccount: string,
    practice: PracticeType,
    transactionId?: string,
    debtDueDate?: string,
    notes?: string,
    customRecordDate?: string
  ): Promise<boolean> => {
    try {
      const patient = patients.find(p => p.id === patientId);
      if (!patient || amount < 0) return false;

      const safePosAccount = posAccount || '';
      let method: 'cash' | 'pos_aesthetic' | 'pos_dental' | 'pos_laser' | 'card_transfer' = 'cash';
      if (safePosAccount.includes('نقد')) {
        method = 'cash';
      } else if (safePosAccount.includes('کارت به کارت')) {
        method = 'card_transfer';
      } else if (practice === 'dental') {
        method = 'pos_dental';
      } else if (practice === 'laser') {
        method = 'pos_laser';
      } else {
        method = 'pos_aesthetic';
      }

      const todayStr = getTodayJalaliDate();
      const recordDateToUse = (customRecordDate && customRecordDate.trim()) ? customRecordDate.trim() : todayStr;

      const targetTrx = transactionId
        ? transactions.find(t => t.id === transactionId)
        : transactions.find(t => t.patientId === patientId && t.practice === practice && t.trxType !== 'payment' && ((t.currentRemainingDebt !== undefined ? t.currentRemainingDebt : t.remainingDebt) > 0 || t.lastActionDate === todayStr));

      await financeApi.recordPayment({
        obligationId: targetTrx?.obligationId || targetTrx?.id,
        patientId,
        practice,
        recordDate: recordDateToUse,
        serviceDate: targetTrx?.serviceDate || targetTrx?.date,
        paidAmount: amount,
        paymentMethod: method,
        posAccount: safePosAccount,
        debtDueDate,
        notes
      });

      const [freshTrxs, freshPats] = await Promise.all([
        financeApi.getTransactions(),
        patientsApi.getPatients()
      ]);

      setTransactions(freshTrxs);
      setPatients(freshPats);
      if (selectedPatient?.id === patientId) {
        const freshSelected = freshPats.find(p => p.id === patientId);
        if (freshSelected) setSelectedPatient(freshSelected);
      }
      return true;
    } catch (err: any) {
      console.error('Failed to collect payment:', err);
      alert(err.message || 'خطا در ثبت دریافت وجه');
      return false;
    }
  };

  const updateFollowUp = async (id: string, status: FollowUpStatus, resultNote: string) => {
    try {
      await followUpsApi.updateTaskStatus(id, status, resultNote);
      const freshTasks = await followUpsApi.getTasks();
      setFollowUps(freshTasks);
    } catch (err: any) {
      console.error('Failed to update follow-up task:', err);
      alert(err.message || 'خطا در تغییر وضعیت یادآوری');
    }
  };

  const createTask = async (taskData: Omit<FollowUpTask, 'id'> & { title?: string }) => {
    try {
      await followUpsApi.createTask(taskData);
      const freshTasks = await followUpsApi.getTasks();
      setFollowUps(freshTasks);
    } catch (err: any) {
      console.error('Failed to create task:', err);
      alert(err.message || 'خطا در ثبت یادآوری');
    }
  };

  const markPatientProfileCompleted = async (patientId: string) => {
    try {
      const updated = await patientsApi.updatePatient(patientId, { profileStatus: 'completed' });
      setPatients(prev => prev.map(p => p.id === patientId ? updated : p));
      if (selectedPatient?.id === patientId) {
        setSelectedPatient(updated);
      }
    } catch (err: any) {
      console.error('Failed to mark patient profile completed:', err);
      setPatients(prev => prev.map(p => p.id === patientId ? { ...p, profileStatus: 'completed' } : p));
    }
  };

  const addPatient = async (patientData: Omit<Patient, 'id' | 'fileNumber' | 'createdAt' | 'balance'> & { customFileNumber?: string }): Promise<Patient> => {
    try {
      const targetPractice = patientData.primaryPractice || 'aesthetic';
      const customNum = patientData.customFileNumber?.trim() || undefined;

      const created = await patientsApi.createPatient({
        ...patientData,
        primaryPractice: targetPractice,
        customFileNumber: customNum
      });

      setPatients(prev => [created, ...prev.filter(p => p.id !== created.id)]);
      return created;
    } catch (err: any) {
      console.error('Failed to add patient:', err);
      alert(err.message || 'خطا در تشکیل پرونده الکترونیک بیمار');
      throw err;
    }
  };

  const addExpense = async (expenseData: Omit<ClinicExpense, 'id'>) => {
    try {
      await financeApi.createExpense(expenseData);
      const freshExps = await financeApi.getExpenses();
      setExpenses(freshExps);
    } catch (err: any) {
      console.error('Failed to add expense:', err);
      alert(err.message || 'خطا در ثبت هزینه');
    }
  };

  const updateExpense = async (id: string, expenseData: Partial<ClinicExpense>): Promise<ClinicExpense> => {
    try {
      const updated = await financeApi.updateExpense(id, expenseData);
      setExpenses(prev => prev.map(e => e.id === id ? updated : e));
      return updated;
    } catch (err: any) {
      console.error('Failed to update expense:', err);
      throw err;
    }
  };

  const updateGlobalShifts = async (shifts: GlobalShiftsConfig) => {
    try {
      const updated = await settingsApi.updateGlobalShifts(shifts);
      setGlobalShifts(updated);
    } catch (err: any) {
      console.error('Failed to update global shifts:', err);
      alert(err.message || 'خطا در ذخیره ساعات شیفت‌ها');
    }
  };

  const updateExpenseCategories = async (categories: ExpenseCategory[]) => {
    try {
      const updated = await settingsApi.updateExpenseCategories(categories);
      setExpenseCategories(updated);
    } catch (err: any) {
      console.error('Failed to update expense categories:', err);
      alert(err.message || 'خطا در ذخیره دسته‌بندی‌های هزینه');
    }
  };

  const addService = async (serviceData: Omit<ServiceItem, 'id'>) => {
    try {
      const created = await servicesApi.createService(serviceData);
      setServices(prev => [...prev, created]);
    } catch (err: any) {
      console.error('Failed to add service:', err);
      alert(err.message || 'خطا در تعریف خدمت جدید');
    }
  };

  const updateService = async (id: string, updatedData: Partial<ServiceItem>) => {
    try {
      const updated = await servicesApi.updateService(id, updatedData);
      setServices(prev => prev.map(s => s.id === id ? {
        ...s,
        ...updated,
        description: updated.description !== undefined ? updated.description : (updatedData.description !== undefined ? updatedData.description : '')
      } : s));
    } catch (err: any) {
      console.error('Failed to update service:', err);
      alert(err.message || 'خطا در ویرایش خدمت');
    }
  };

  const toggleServiceActive = async (id: string) => {
    const target = services.find(s => s.id === id);
    if (!target) return;
    try {
      const updated = await servicesApi.updateService(id, { active: !target.active });
      setServices(prev => prev.map(s => s.id === id ? { ...s, active: updated.active } : s));
    } catch (err: any) {
      console.error('Failed to toggle service active status:', err);
      alert(err.message || 'خطا در تغییر وضعیت خدمت');
    }
  };

  const toggleServiceFirstTime = async (id: string) => {
    const target = services.find(s => s.id === id);
    if (!target) return;
    try {
      const updated = await servicesApi.updateService(id, { isFirstTime: !target.isFirstTime });
      setServices(prev => prev.map(s => s.id === id ? { ...s, isFirstTime: Boolean(updated.isFirstTime) } : s));
    } catch (err: any) {
      console.error('Failed to toggle service first-time status:', err);
      alert(err.message || 'خطا در تغییر وضعیت خدمت مراجع بار اول');
    }
  };


  const updateDoctorSchedule = async (doctorId: string, schedule: DoctorDaySchedule[]) => {
    try {
      const updatedSched = await doctorsApi.updateDoctorSchedule(doctorId, schedule);
      setDoctors(prev => prev.map(d => d.id === doctorId ? { ...d, weeklySchedule: updatedSched } : d));
    } catch (err: any) {
      console.error('Failed to update doctor schedule:', err);
      alert(err.message || 'خطا در ذخیره برنامه کاری پزشک');
    }
  };

  const addPaymentAccount = async (accountData: Omit<PaymentAccount, 'id'>) => {
    try {
      const created = await paymentAccountsApi.createPaymentAccount(accountData);
      setPaymentAccounts(prev => [...prev, created]);
    } catch (err: any) {
      console.error('Failed to add payment account:', err);
      alert(err.message || 'خطا در افزودن حساب بانکی');
    }
  };

  const updatePaymentAccount = async (id: string, accountData: Omit<PaymentAccount, 'id'>) => {
    try {
      const updated = await paymentAccountsApi.updatePaymentAccount(id, accountData);
      setPaymentAccounts(prev => prev.map(acc => acc.id === id ? { ...acc, ...updated } : acc));
    } catch (err: any) {
      console.error('Failed to update payment account:', err);
      alert(err.message || 'خطا در ویرایش حساب بانکی');
    }
  };

  const togglePaymentAccountActive = async (id: string) => {
    const acc = paymentAccounts.find(a => a.id === id);
    if (!acc) return;
    const newActive = acc.active === false ? true : false;
    try {
      await paymentAccountsApi.updatePaymentAccount(id, { ...acc, active: newActive });
      setPaymentAccounts(prev => prev.map(a => a.id === id ? { ...a, active: newActive } : a));
    } catch (err: any) {
      console.error('Failed to toggle payment account active status:', err);
      setPaymentAccounts(prev => prev.map(a => a.id === id ? { ...a, active: newActive } : a));
    }
  };

  const getPracticePaymentAccounts = (practice: PracticeType): string[] => {
    const targetPrac = practice === 'laser' ? 'aesthetic' : practice;
    const matched = paymentAccounts.filter(acc => (acc.practice === targetPrac || (practice === 'laser' && acc.practice === 'aesthetic')) && acc.active !== false).map(acc => acc.name);
    if (matched.length > 0) return matched;
    return PRACTICE_PAYMENT_ACCOUNTS[practice] || [];
  };

  const refreshPatients = async () => {
    try {
      const patsData = await patientsApi.getPatients();
      if (Array.isArray(patsData)) {
        setPatients(patsData);
        if (selectedPatient) {
          const freshSelected = patsData.find(p => p.id === selectedPatient.id);
          if (freshSelected) {
            setSelectedPatient(freshSelected);
          }
        }
      }
    } catch (err) {
      console.error('Failed to refresh patients:', err);
    }
  };

  const refreshFinance = async () => {
    try {
      const [freshTrxs, freshPats] = await Promise.all([
        financeApi.getTransactions().catch(() => null),
        patientsApi.getPatients().catch(() => null)
      ]);
      if (Array.isArray(freshTrxs)) setTransactions(freshTrxs);
      if (Array.isArray(freshPats)) setPatients(freshPats);
    } catch (err) {
      console.error('Failed to refresh finance:', err);
    }
  };

  const mergePatients = async (patientAId: string, patientBId: string, primaryPatientId: string): Promise<Patient> => {
    try {
      const mergedPatient = await patientsApi.mergePatients({
        patientAId,
        patientBId,
        primaryPatientId
      });

      const [patsData, aptsData, trxsData, tasksData] = await Promise.all([
        patientsApi.getPatients().catch(() => null),
        appointmentsApi.getAppointments().catch(() => null),
        financeApi.getTransactions().catch(() => null),
        followUpsApi.getTasks().catch(() => null)
      ]);

      if (Array.isArray(patsData)) setPatients(patsData);
      if (Array.isArray(aptsData)) setAppointments(aptsData);
      if (Array.isArray(trxsData)) setTransactions(trxsData);
      if (Array.isArray(tasksData)) setFollowUps(tasksData);

      setSelectedPatient(mergedPatient);
      return mergedPatient;
    } catch (err: any) {
      console.error('Failed to merge patients:', err);
      alert(err.message || 'خطا در ادغام پرونده‌های بیمار');
      throw err;
    }
  };

  const openNewDeposit = (prefill?: NewDepositPrefillData) => {
    setNewDepositPrefill(prefill || null);
    setIsNewDepositOpen(true);
  };

  const openDepositDetail = async (depositOrId: Deposit | string) => {
    if (typeof depositOrId === 'string') {
      const found = deposits.find(d => d.id === depositOrId);
      if (found) {
        setSelectedDepositForDetail(found);
      } else {
        try {
          const fetched = await depositsApi.getDeposit(depositOrId);
          setSelectedDepositForDetail(fetched);
        } catch {
          // fallback
        }
      }
    } else {
      setSelectedDepositForDetail(depositOrId);
    }
  };

  const refreshDeposits = async () => {
    try {
      const fresh = await depositsApi.getDeposits();
      setDeposits(fresh);
      if (selectedDepositForDetail) {
        const updated = fresh.find(d => d.id === selectedDepositForDetail.id);
        if (updated) setSelectedDepositForDetail(updated);
      }
    } catch (err) {
      console.error('Failed to refresh deposits:', err);
    }
  };

  const addDeposit = async (depositData: CreateDepositDto): Promise<Deposit> => {
    const created = await depositsApi.createDeposit(depositData);
    const [freshDeps, freshTrxs, freshApts, freshPats] = await Promise.all([
      depositsApi.getDeposits(),
      financeApi.getTransactions(),
      appointmentsApi.getAppointments(),
      patientsApi.getPatients()
    ]);
    setDeposits(freshDeps);
    setTransactions(freshTrxs);
    setAppointments(freshApts);
    setPatients(freshPats);
    return created;
  };

  const updateDeposit = async (id: string, data: UpdateDepositDto): Promise<Deposit> => {
    const updated = await depositsApi.updateDeposit(id, data);
    const [freshDeps, freshApts] = await Promise.all([
      depositsApi.getDeposits(),
      appointmentsApi.getAppointments()
    ]);
    setDeposits(freshDeps);
    setAppointments(freshApts);
    if (selectedDepositForDetail?.id === id) {
      const freshSelected = freshDeps.find(d => d.id === id);
      if (freshSelected) setSelectedDepositForDetail(freshSelected);
    }
    return updated;
  };

  const adjustDepositAmount = async (id: string, data: AdjustDepositAmountDto): Promise<Deposit> => {
    const updated = await depositsApi.adjustAmount(id, data);
    const [freshDeps, freshTrxs, freshPats] = await Promise.all([
      depositsApi.getDeposits(),
      financeApi.getTransactions(),
      patientsApi.getPatients()
    ]);
    setDeposits(freshDeps);
    setTransactions(freshTrxs);
    setPatients(freshPats);
    if (selectedDepositForDetail?.id === id) {
      const freshSelected = freshDeps.find(d => d.id === id);
      if (freshSelected) setSelectedDepositForDetail(freshSelected);
    }
    return updated;
  };

  const refundDeposit = async (id: string, data: RefundDepositDto): Promise<Deposit> => {
    const updated = await depositsApi.refundDeposit(id, data);
    const [freshDeps, freshTrxs, freshPats] = await Promise.all([
      depositsApi.getDeposits(),
      financeApi.getTransactions(),
      patientsApi.getPatients()
    ]);
    setDeposits(freshDeps);
    setTransactions(freshTrxs);
    setPatients(freshPats);
    if (selectedDepositForDetail?.id === id) {
      const freshSelected = freshDeps.find(d => d.id === id);
      if (freshSelected) setSelectedDepositForDetail(freshSelected);
    }
    return updated;
  };

  const applyDepositToService = async (depositId: string, obligationId: string, amount?: number): Promise<Deposit> => {
    const updated = await depositsApi.applyDeposit(depositId, { obligationId, amount });
    const [freshDeps, freshTrxs, freshPats] = await Promise.all([
      depositsApi.getDeposits(),
      financeApi.getTransactions(),
      patientsApi.getPatients()
    ]);
    setDeposits(freshDeps);
    setTransactions(freshTrxs);
    setPatients(freshPats);
    if (selectedDepositForDetail?.id === depositId) {
      const freshSelected = freshDeps.find(d => d.id === depositId);
      if (freshSelected) setSelectedDepositForDetail(freshSelected);
    }
    return updated;
  };

  return (
    <ClinicContext.Provider
      value={{
        scope,
        setScope,
        activeView: activeViewState,
        setActiveView,
        remindersTab,
        setRemindersTab,
        appointmentsTab,
        setAppointmentsTab,
        userRole,
        setUserRole,
        isDoctorPanel,
        setIsDoctorPanel,

        doctors,
        services,
        patients,
        appointments,
        onlineRequests,
        transactions,
        followUps,
        expenses,
        paymentAccounts,

        globalShifts,
        updateGlobalShifts,
        expenseCategories,
        updateExpenseCategories,

        updateDoctorSchedule,
        addPaymentAccount,
        updatePaymentAccount,
        togglePaymentAccountActive,
        getPracticePaymentAccounts,

        selectedPatient,
        setSelectedPatient,

        ensurePatientMembership,
        updatePhysicalFileNumber,
        releasePhysicalFileNumber,
        softDeletePatient,
        restorePatient,
        walkInVisits,
        addWalkInVisit,
        convertWalkInVisit,
        isNewWalkInOpen,
        setIsNewWalkInOpen,
        openNewWalkIn,
        isConvertWalkInOpen,
        setIsConvertWalkInOpen,
        selectedWalkInForConvert,
        setSelectedWalkInForConvert,
        openConvertWalkIn,
        closeConvertWalkIn,
        pendingUnattendedTab,
        setPendingUnattendedTab,

        // Layout state
        isSidebarOpen,
        setIsSidebarOpen,
        toggleSidebar,
        isTopBarOpen,
        setIsTopBarOpen,
        toggleTopBar,

        isGlobalSearchOpen,
        setIsGlobalSearchOpen,

        isNewAppointmentOpen,
        setIsNewAppointmentOpen,
        newAppointmentPrefill,
        setNewAppointmentPrefill,
        openNewAppointment,

        isQuickCheckoutOpen,
        setIsQuickCheckoutOpen,
        selectedAppointmentForCheckout,
        openQuickCheckout,

        isPaymentCollectionOpen,
        setIsPaymentCollectionOpen,
        selectedPatientForPayment,
        selectedTransactionForPayment,
        selectedPracticeForPayment,
        openPaymentCollection,

        isFollowUpResultOpen,
        setIsFollowUpResultOpen,
        selectedFollowUpTask,
        openFollowUpModal,

        isNewPatientOpen,
        setIsNewPatientOpen,

        isNewExpenseOpen,
        setIsNewExpenseOpen,

        isCancelAppointmentOpen,
        setIsCancelAppointmentOpen,
        selectedAppointmentForCancel,
        openCancelAppointment,

        dashboardDate,
        setDashboardDate,

        openPatientProfile,

        addAppointment,
        cancelAppointment,
        updateAppointmentStatus,
        updateAppointmentPresenceStatus,
        checkAppointmentConflict,
        getSlotActiveCount,
        approveOnlineRequest,
        rejectOnlineRequest,
        recordCheckout,
        collectPayment,
        updateFollowUp,
        createTask,
        addPatient,
        addExpense,
        updateExpense,
        addService,
        updateService,
        toggleServiceActive,
        toggleServiceFirstTime,
        markPatientProfileCompleted,
        refreshPatients,
        refreshFinance,
        mergePatients,

        // Deposits State & Methods
        deposits,
        isNewDepositOpen,
        setIsNewDepositOpen,
        newDepositPrefill,
        setNewDepositPrefill,
        openNewDeposit,
        selectedDepositForDetail,
        setSelectedDepositForDetail,
        openDepositDetail,
        refreshDeposits,
        addDeposit,
        updateDeposit,
        adjustDepositAmount,
        refundDeposit,
        applyDepositToService
      }}
    >
      {children}
    </ClinicContext.Provider>
  );
};

export const useClinic = () => {
  const context = useContext(ClinicContext);
  if (!context) throw new Error('useClinic must be used within a ClinicProvider');
  return context;
};

