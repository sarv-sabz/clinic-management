import { request, API_BASE_URL } from './httpClient';
import type {
  DoctorDashboardData,
  MonthlyFinancialReportData
} from '../../types';

export interface DoctorPersonalAccount {
  id: string;
  doctor_id: string;
  name: string;
  bank_name?: string | null;
  account_number?: string | null;
  card_number?: string | null;
  initial_balance: number;
  current_balance: number;
  created_at: string;
}

export interface DoctorPersonalTransaction {
  id: string;
  doctor_id: string;
  type: 'income' | 'expense' | 'transfer' | 'clinic_settlement';
  category: string;
  amount: number;
  date: string;
  account_id?: string | null;
  to_account_id?: string | null;
  account_name?: string | null;
  to_account_name?: string | null;
  title: string;
  description?: string | null;
  reference_number?: string | null;
  created_at: string;
}

export interface DoctorPersonalCommitment {
  id: string;
  doctor_id: string;
  title: string;
  type: 'debt' | 'installment' | 'check_payable' | 'check_receivable' | 'commitment';
  counterparty: string;
  total_amount: number;
  paid_amount: number;
  remaining_amount: number;
  start_date: string;
  due_date: string;
  total_installments: number;
  installment_amount: number;
  frequency: string;
  status: 'pending' | 'in_progress' | 'paid' | 'overdue';
  check_number?: string | null;
  account_id?: string | null;
  account_name?: string | null;
  notes?: string | null;
  installments?: DoctorCommitmentInstallment[];
  paidInstallmentsCount?: number;
  nextDueInstallment?: DoctorCommitmentInstallment;
  isOverdue?: boolean;
}

export interface DoctorCommitmentInstallment {
  id: string;
  commitment_id: string;
  installment_number: number;
  amount: number;
  due_date: string;
  paid_amount: number;
  paid_date?: string | null;
  payment_account_id?: string | null;
  payment_account_name?: string | null;
  status: 'pending' | 'paid' | 'overdue';
  notes?: string | null;
}

export interface ClinicalExamination {
  id: string;
  patient_id: string;
  patient_name?: string;
  patient_mobile?: string;
  file_number?: string;
  doctor_id: string;
  doctor_name?: string;
  exam_type: 'initial' | 'regular' | 'consultation';
  date: string;
  chief_complaint?: string;
  findings?: string;
  diagnosis?: string;
  treatment_plan?: string;
  recommended_service_id?: string;
  recommended_service_name?: string;
  converted_appointment_id?: string;
  converted_appointment_date?: string;
  converted_appointment_time?: string;
  status: 'completed' | 'converted' | 'pending';
  notes?: string;
}

export interface ComprehensiveFinanceReportData {
  period: string;
  startDate: string;
  endDate: string;
  source: string;
  doctorId: string;
  clinic: {
    income: number;
    expenses: number;
    netBalance: number;
    receiptsCount: number;
    expensesCount: number;
  };
  personal: {
    income: number;
    expenses: number;
    netBalance: number;
    clinicSettlement: number;
    internalTransfers: number;
    txCount: number;
  };
  commitments: {
    unpaidDebtsRemaining: number;
    totalPaidHistorical: number;
  };
  consolidated: {
    totalIncome: number;
    totalExpenses: number;
    netBalance: number;
  };
}

export interface ConversionReportData {
  summary: {
    totalConsultations: number;
    convertedCount: number;
    pendingCount: number;
    expiredCount: number;
    conversionRate: number;
  };
  topServices: { serviceName: string; count: number }[];
  detailedList: {
    id: string;
    patientName: string;
    mobile: string;
    fileNumber: string;
    examType: string;
    examDate: string;
    isConverted: boolean;
    bookingDate: string | null;
    bookedService: string;
    maxFollowUpDate: string;
    status: string;
  }[];
}

export const doctorApi = {
  // Legacy Dashboard & Matrix
  getDashboardAnalytics: async (params?: {
    period?: string;
    startDate?: string;
    endDate?: string;
    doctorId?: string;
  }): Promise<DoctorDashboardData> => {
    const query = new URLSearchParams();
    if (params?.period) query.append('period', params.period);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.doctorId) query.append('doctorId', params.doctorId);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<DoctorDashboardData>(`/api/doctor/analytics/dashboard${qs}`);
  },

  getFinancialReport: async (params?: {
    year?: number;
    doctorId?: string;
  }): Promise<MonthlyFinancialReportData> => {
    const query = new URLSearchParams();
    if (params?.year) query.append('year', params.year.toString());
    if (params?.doctorId && params.doctorId !== 'unified') query.append('doctorId', params.doctorId);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<MonthlyFinancialReportData>(`/api/doctor/financial-report${qs}`);
  },

  // Legacy Conversion alias for backwards compatibility
  getConsultationConversion: async (params?: {
    period?: string;
    startDate?: string;
    endDate?: string;
    followUpDays?: number;
    practice?: string;
  }): Promise<any> => {
    return doctorApi.getConversionReport({
      followUpDays: params?.followUpDays,
      doctorId: params?.practice
    });
  },

  // 1. Personal Accounts
  getPersonalAccounts: async (doctorId = 'doc-1'): Promise<DoctorPersonalAccount[]> => {
    return request<DoctorPersonalAccount[]>(`/api/doctor/personal-accounts?doctorId=${doctorId}`);
  },

  createPersonalAccount: async (data: {
    doctorId?: string;
    name: string;
    bankName?: string;
    accountNumber?: string;
    cardNumber?: string;
    initialBalance?: number;
  }): Promise<DoctorPersonalAccount> => {
    return request<DoctorPersonalAccount>('/api/doctor/personal-accounts', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  updatePersonalAccount: async (id: string, data: Partial<DoctorPersonalAccount>): Promise<DoctorPersonalAccount> => {
    return request<DoctorPersonalAccount>(`/api/doctor/personal-accounts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    });
  },

  deletePersonalAccount: async (id: string): Promise<void> => {
    return request<void>(`/api/doctor/personal-accounts/${id}`, {
      method: 'DELETE'
    });
  },

  // 2. Personal Transactions
  getPersonalTransactions: async (params?: {
    doctorId?: string;
    type?: string;
    startDate?: string;
    endDate?: string;
    accountId?: string;
  }): Promise<DoctorPersonalTransaction[]> => {
    const query = new URLSearchParams();
    if (params?.doctorId) query.append('doctorId', params.doctorId);
    if (params?.type && params.type !== 'all') query.append('type', params.type);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.accountId && params.accountId !== 'all') query.append('accountId', params.accountId);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<DoctorPersonalTransaction[]>(`/api/doctor/personal-transactions${qs}`);
  },

  createPersonalTransaction: async (data: {
    doctorId?: string;
    type: 'income' | 'expense' | 'transfer' | 'clinic_settlement';
    category: string;
    amount: number;
    date: string;
    accountId?: string;
    toAccountId?: string;
    title: string;
    description?: string;
    referenceNumber?: string;
  }): Promise<DoctorPersonalTransaction> => {
    return request<DoctorPersonalTransaction>('/api/doctor/personal-transactions', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  deletePersonalTransaction: async (id: string): Promise<void> => {
    return request<void>(`/api/doctor/personal-transactions/${id}`, {
      method: 'DELETE'
    });
  },

  // 3. Personal Commitments, Debts & Checks
  getPersonalCommitments: async (params?: {
    doctorId?: string;
    type?: string;
    status?: string;
  }): Promise<DoctorPersonalCommitment[]> => {
    const query = new URLSearchParams();
    if (params?.doctorId) query.append('doctorId', params.doctorId);
    if (params?.type && params.type !== 'all') query.append('type', params.type);
    if (params?.status && params.status !== 'all') query.append('status', params.status);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<DoctorPersonalCommitment[]>(`/api/doctor/personal-commitments${qs}`);
  },

  createPersonalCommitment: async (data: {
    doctorId?: string;
    title: string;
    type: 'debt' | 'installment' | 'check_payable' | 'check_receivable' | 'commitment';
    counterparty: string;
    totalAmount: number;
    startDate: string;
    dueDate: string;
    totalInstallments?: number;
    installmentAmount?: number;
    frequency?: string;
    checkNumber?: string;
    accountId?: string;
    notes?: string;
  }): Promise<DoctorPersonalCommitment> => {
    return request<DoctorPersonalCommitment>('/api/doctor/personal-commitments', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  getInstallments: async (commitmentId: string): Promise<DoctorCommitmentInstallment[]> => {
    return request<DoctorCommitmentInstallment[]>(`/api/doctor/personal-commitments/${commitmentId}/installments`);
  },

  payInstallment: async (commitmentId: string, data: {
    installmentId: string;
    paidAmount?: number;
    paidDate?: string;
    paymentAccountId?: string;
    notes?: string;
  }): Promise<DoctorPersonalCommitment> => {
    return request<DoctorPersonalCommitment>(`/api/doctor/personal-commitments/${commitmentId}/pay-installment`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  deletePersonalCommitment: async (id: string): Promise<void> => {
    return request<void>(`/api/doctor/personal-commitments/${id}`, {
      method: 'DELETE'
    });
  },

  getCommitmentAlerts: async (doctorId = 'doc-1'): Promise<{
    overdueCount: number;
    dueSoonCount: number;
    overdueItems: DoctorPersonalCommitment[];
    dueSoonItems: DoctorPersonalCommitment[];
    dueSoonInstallments: any[];
  }> => {
    return request<any>(`/api/doctor/personal-commitments/alerts?doctorId=${doctorId}`);
  },

  // 4. Patient Directory
  getPatients: async (search = '', limit = 50, offset = 0): Promise<any[]> => {
    const query = new URLSearchParams();
    if (search) query.append('search', search);
    query.append('limit', limit.toString());
    query.append('offset', offset.toString());
    return request<any[]>(`/api/doctor/patients?${query.toString()}`);
  },

  getPatientDetail: async (id: string): Promise<any> => {
    return request<any>(`/api/doctor/patients/${id}`);
  },

  // 5. Examinations & Consultations
  getExaminations: async (params?: {
    examType?: string;
    doctorId?: string;
    patientId?: string;
    status?: string;
  }): Promise<ClinicalExamination[]> => {
    const query = new URLSearchParams();
    if (params?.examType && params.examType !== 'all') query.append('examType', params.examType);
    if (params?.doctorId && params.doctorId !== 'unified') query.append('doctorId', params.doctorId);
    if (params?.patientId) query.append('patientId', params.patientId);
    if (params?.status && params.status !== 'all') query.append('status', params.status);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<ClinicalExamination[]>(`/api/doctor/examinations${qs}`);
  },

  createExamination: async (data: {
    patientId?: string;
    newPatient?: {
      name: string;
      mobile: string;
      nationalId?: string;
      primaryPractice?: string;
    };
    doctorId?: string;
    examType: 'initial' | 'regular' | 'consultation';
    date?: string;
    chiefComplaint?: string;
    findings?: string;
    diagnosis?: string;
    treatmentPlan?: string;
    recommendedServiceId?: string;
    notes?: string;
  }): Promise<ClinicalExamination> => {
    return request<ClinicalExamination>('/api/doctor/examinations', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  convertExaminationToBooking: async (id: string, data: {
    serviceId: string;
    date: string;
    timeSlot: string;
    duration?: number;
    cabinetNumber?: string;
    notes?: string;
  }): Promise<{ success: boolean; appointmentId: string }> => {
    return request<{ success: boolean; appointmentId: string }>(`/api/doctor/examinations/${id}/convert-to-booking`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  // 6. Comprehensive Financial Report
  getComprehensiveFinancialReport: async (params?: {
    period?: string;
    startDate?: string;
    endDate?: string;
    doctorId?: string;
    source?: string;
  }): Promise<ComprehensiveFinanceReportData> => {
    const query = new URLSearchParams();
    if (params?.period) query.append('period', params.period);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.doctorId) query.append('doctorId', params.doctorId);
    if (params?.source) query.append('source', params.source);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<ComprehensiveFinanceReportData>(`/api/doctor/comprehensive-financial-report${qs}`);
  },

  // 7. Conversion Funnel Report
  getConversionReport: async (params?: {
    followUpDays?: number;
    doctorId?: string;
  }): Promise<ConversionReportData> => {
    const query = new URLSearchParams();
    if (params?.followUpDays) query.append('followUpDays', params.followUpDays.toString());
    if (params?.doctorId && params.doctorId !== 'unified') query.append('doctorId', params.doctorId);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<ConversionReportData>(`/api/doctor/conversion-report${qs}`);
  },

  // 8. Secretary Activity Monitoring & KPIs
  getActivityLogs: async (params?: {
    userId?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
    category?: string;
    actionType?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    logs: Array<{
      id: string;
      userId: string;
      username: string;
      userName: string;
      userRole: string;
      actionType: string;
      actionCategory: 'auth' | 'appointment' | 'finance' | 'patient' | 'import' | 'system';
      entityType?: string | null;
      entityId?: string | null;
      patientId?: string | null;
      patientName?: string | null;
      practice?: string | null;
      amount: number;
      description: string;
      details?: any;
      jalaliDate: string;
      timeStr: string;
      createdAt: string;
    }>;
    totalCount: number;
    summary: {
      totalActions: number;
      totalCollected: number;
      totalAppointments: number;
      totalNewPatients: number;
    };
    secretaries: Array<{
      id: string;
      username: string;
      name: string;
      role: string;
      actionCount: number;
      collectedAmount: number;
      appointmentCount: number;
      newPatientCount: number;
      lastActiveTime?: string | null;
      lastActiveDate?: string | null;
    }>;
  }> => {
    const query = new URLSearchParams();
    if (params?.userId) query.append('userId', params.userId);
    if (params?.date) query.append('date', params.date);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.category) query.append('category', params.category);
    if (params?.actionType) query.append('actionType', params.actionType);
    if (params?.limit) query.append('limit', params.limit.toString());
    if (params?.offset) query.append('offset', params.offset.toString());
    const qs = query.toString() ? `?${query.toString()}` : '';
    const res = await request<any>(`/api/doctor/activity-logs${qs}`);
    return (res && res.data !== undefined ? res.data : res) as any;
  },

  exportActivityLogsExcel: async (params?: {
    userId?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
    category?: string;
  }): Promise<void> => {
    const query = new URLSearchParams();
    if (params?.userId) query.append('userId', params.userId);
    if (params?.date) query.append('date', params.date);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.category) query.append('category', params.category);
    const qs = query.toString() ? `?${query.toString()}` : '';

    const headers: Record<string, string> = {};
    const token = typeof window !== 'undefined' ? localStorage.getItem('clinic_auth_token') : null;
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-session-token'] = token;
    }

    const response = await fetch(`${API_BASE_URL}/api/doctor/activity-logs/export-excel${qs}`, {
      method: 'GET',
      credentials: 'include',
      headers
    });

    if (!response.ok) {
      let msg = `خطا در دریافت فایل اکسل (${response.status})`;
      try {
        const body = await response.json();
        if (body?.error) msg = typeof body.error === 'string' ? body.error : body.error.message || msg;
      } catch (_) {}
      throw new Error(msg);
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateTag = params?.startDate && params?.endDate
      ? `${params.startDate}_${params.endDate}`
      : (params?.date || 'report');
    link.href = url;
    link.download = `clinic-report-${dateTag}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  exportFinancialMasterExcel: async (params?: {
    date?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<void> => {
    const query = new URLSearchParams();
    if (params?.date) query.append('date', params.date);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    const qs = query.toString() ? `?${query.toString()}` : '';

    const headers: Record<string, string> = {};
    const token = typeof window !== 'undefined' ? localStorage.getItem('clinic_auth_token') : null;
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-session-token'] = token;
    }

    const response = await fetch(`${API_BASE_URL}/api/doctor/financial-master-excel${qs}`, {
      method: 'GET',
      credentials: 'include',
      headers
    });

    if (!response.ok) {
      let msg = `خطا در دریافت گزارش مالی جامع (${response.status})`;
      try {
        const body = await response.json();
        if (body?.error) msg = typeof body.error === 'string' ? body.error : body.error.message || msg;
      } catch (_) {}
      throw new Error(msg);
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateTag = params?.startDate && params?.endDate
      ? `${params.startDate}_to_${params.endDate}`
      : (params?.date || 'report');
    link.href = url;
    link.download = `financial-report-${dateTag}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }
};
