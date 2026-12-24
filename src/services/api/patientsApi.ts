import { request } from './httpClient';
import type { Patient, PracticeType } from '../../types';

export interface PatientQueryParams {
  practice?: PracticeType;
  searchQuery?: string;
  profileStatus?: 'completed' | 'incomplete';
  includeDeleted?: boolean | 'deleted_only';
}

export const patientsApi = {
  getPatients: async (params?: PatientQueryParams): Promise<Patient[]> => {
    const searchParams = new URLSearchParams();
    if (params?.practice) searchParams.append('practice', params.practice);
    if (params?.searchQuery) searchParams.append('searchQuery', params.searchQuery);
    if (params?.profileStatus) searchParams.append('profileStatus', params.profileStatus);
    if (params?.includeDeleted) searchParams.append('includeDeleted', String(params.includeDeleted));

    const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
    return request<Patient[]>(`/api/patients${query}`, {
      method: 'GET'
    });
  },

  getPatientById: async (id: string): Promise<Patient> => {
    return request<Patient>(`/api/patients/${id}`, {
      method: 'GET'
    });
  },

  getNextFileNumber: async (practice: PracticeType): Promise<{ nextFileNumber: string; maxFileNumber: string }> => {
    const res = await request<{ success: boolean; nextFileNumber: string; maxFileNumber?: string }>(`/api/patients/next-file-number?practice=${practice}`, {
      method: 'GET'
    });
    return {
      nextFileNumber: res.nextFileNumber,
      maxFileNumber: res.maxFileNumber || (parseInt(res.nextFileNumber, 10) > 1 ? String(parseInt(res.nextFileNumber, 10) - 1) : '۰')
    };
  },

  createPatient: async (patientData: Omit<Patient, 'id' | 'fileNumber' | 'createdAt' | 'balance'> & { customFileNumber?: string }): Promise<Patient> => {
    return request<Patient>('/api/patients', {
      method: 'POST',
      body: JSON.stringify(patientData)
    });
  },

  updatePatient: async (id: string, updatedData: Partial<Patient>): Promise<Patient> => {
    return request<Patient>(`/api/patients/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updatedData)
    });
  },

  addPatientMembership: async (patientId: string, practice: PracticeType, customFileNumber?: string): Promise<Patient> => {
    return request<Patient>(`/api/patients/${patientId}/memberships`, {
      method: 'POST',
      body: JSON.stringify({ practice, customFileNumber })
    });
  },

  updatePhysicalFileNumber: async (patientId: string, practice: PracticeType, newFileNumber: string): Promise<Patient> => {
    return request<Patient>(`/api/patients/${patientId}/memberships/${practice}`, {
      method: 'PATCH',
      body: JSON.stringify({ physicalFileNumber: newFileNumber })
    });
  },

  releasePhysicalFileNumber: async (patientId: string, practice: PracticeType): Promise<Patient> => {
    return request<Patient>(`/api/patients/${patientId}/memberships/${practice}/release-file-number`, {
      method: 'POST'
    });
  },

  softDeletePatient: async (patientId: string, reason: string, notes?: string): Promise<Patient> => {
    return request<Patient>(`/api/patients/${patientId}/soft-delete`, {
      method: 'POST',
      body: JSON.stringify({ reason, notes })
    });
  },

  restorePatient: async (patientId: string): Promise<Patient> => {
    return request<Patient>(`/api/patients/${patientId}/restore`, {
      method: 'POST'
    });
  },

  mergePatients: async (params: {
    patientAId: string;
    patientBId: string;
    primaryPatientId: string;
  }): Promise<Patient> => {
    return request<Patient>('/api/patients/merge', {
      method: 'POST',
      body: JSON.stringify(params)
    });
  }
};
