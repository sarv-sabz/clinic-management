import { request } from './httpClient';
import type { WalkInVisit } from '../../types';

export interface CreateWalkInDto {
  patientName: string;
  mobile: string;
  practice: 'aesthetic' | 'dental';
  doctorId?: string | null;
  serviceId?: string | null;
  serviceName?: string;
  amount: number;
  paymentMethod?: 'cash' | 'pos_aesthetic' | 'pos_dental' | 'pos_laser' | 'card_transfer';
  paymentAccountId?: string | null;
  posAccount?: string | null;
  notes?: string;
}

export const walkInVisitsApi = {
  getWalkInVisits: async (params?: { practice?: string; status?: string; searchQuery?: string }): Promise<WalkInVisit[]> => {
    const searchParams = new URLSearchParams();
    if (params?.practice && params.practice !== 'unified') searchParams.append('practice', params.practice);
    if (params?.status) searchParams.append('status', params.status);
    if (params?.searchQuery) searchParams.append('searchQuery', params.searchQuery);

    const qs = searchParams.toString();
    return request<WalkInVisit[]>(`/api/walk-in-visits${qs ? `?${qs}` : ''}`);
  },

  createWalkInVisit: async (data: CreateWalkInDto): Promise<WalkInVisit> => {
    return request<WalkInVisit>('/api/walk-in-visits', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  convertWalkInVisit: async (id: string, patientId: string): Promise<WalkInVisit> => {
    return request<WalkInVisit>(`/api/walk-in-visits/${id}/convert`, {
      method: 'POST',
      body: JSON.stringify({ patientId })
    });
  }
};
