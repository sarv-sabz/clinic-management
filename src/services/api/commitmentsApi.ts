import { request } from './httpClient';
import type { Commitment } from '../../types';

export interface CreateCommitmentDto {
  title: string;
  type: 'check_payable' | 'check_receivable' | 'installment' | 'debt';
  amount: number;
  counterparty: string;
  practice: 'aesthetic' | 'dental' | 'unified';
  doctorId?: string | null;
  dueDate: string;
  notes?: string | null;
}

export interface PayCommitmentDto {
  paidDate?: string;
  paymentAccountId?: string | null;
  posAccount?: string | null;
  recordAsExpense?: boolean;
  expenseCategory?: string;
  notes?: string | null;
}

export interface CommitmentsSummary {
  totalPayablePending: number;
  totalReceivablePending: number;
  totalOverdue: number;
  dueSoonCount: number;
  overdueCount: number;
  totalPaid: number;
  netPendingObligations: number;
}

export const commitmentsApi = {
  getCommitments: async (params?: {
    practice?: string;
    doctorId?: string;
    status?: string;
    type?: string;
    dueBefore?: string;
    dueAfter?: string;
  }): Promise<Commitment[]> => {
    const query = new URLSearchParams();
    if (params?.practice && params.practice !== 'unified') query.append('practice', params.practice);
    if (params?.doctorId && params.doctorId !== 'unified') query.append('doctorId', params.doctorId);
    if (params?.status && params.status !== 'all') query.append('status', params.status);
    if (params?.type && params.type !== 'all') query.append('type', params.type);
    if (params?.dueBefore) query.append('dueBefore', params.dueBefore);
    if (params?.dueAfter) query.append('dueAfter', params.dueAfter);

    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<Commitment[]>(`/api/commitments${qs}`);
  },

  getSummary: async (params?: { practice?: string; doctorId?: string }): Promise<CommitmentsSummary> => {
    const query = new URLSearchParams();
    if (params?.practice && params.practice !== 'unified') query.append('practice', params.practice);
    if (params?.doctorId && params.doctorId !== 'unified') query.append('doctorId', params.doctorId);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<CommitmentsSummary>(`/api/commitments/summary${qs}`);
  },

  getCommitment: async (id: string): Promise<Commitment> => {
    return request<Commitment>(`/api/commitments/${id}`);
  },

  createCommitment: async (data: CreateCommitmentDto): Promise<Commitment> => {
    return request<Commitment>('/api/commitments', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  payCommitment: async (id: string, data: PayCommitmentDto): Promise<Commitment> => {
    return request<Commitment>(`/api/commitments/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  deleteCommitment: async (id: string): Promise<{ success: boolean }> => {
    return request<{ success: boolean }>(`/api/commitments/${id}`, {
      method: 'DELETE'
    });
  }
};
