import { request, API_BASE_URL } from './httpClient';
import type { ImportBatch, ImportRecord, PracticeType } from '../../types';

export interface UploadImportPayload {
  practice: PracticeType;
  fileName: string;
  fileBase64: string;
}

export interface BatchDetailsResponse {
  batch: ImportBatch;
  records: ImportRecord[];
}

export interface CommitResponse {
  importedPatientsCount: number;
  updatedMembershipsCount: number;
  message: string;
}

export const importApi = {
  // Get all batches
  getBatches: async (): Promise<ImportBatch[]> => {
    return request<ImportBatch[]>('/api/import/batches');
  },

  // Get batch details & staging records
  getBatchDetails: async (batchId: string): Promise<BatchDetailsResponse> => {
    return request<BatchDetailsResponse>(`/api/import/batches/${batchId}`);
  },

  // Upload Excel file (Base64)
  uploadExcel: async (payload: UploadImportPayload): Promise<{ batch: ImportBatch; summary: any }> => {
    return request<{ batch: ImportBatch; summary: any }>('/api/import/upload', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // Upload Excel File FormData
  uploadExcelFile: async (file: File, practice: PracticeType): Promise<{ batch: ImportBatch; summary: any }> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('practice', practice);

    const res = await fetch(`${API_BASE_URL}/api/import/upload`, {
      method: 'POST',
      body: formData
    });
    const body = await res.json();
    if (!res.ok || !body.success || !body.data) {
      throw new Error(body.error?.message || 'خطا در آپلود فایل اکسل');
    }
    return body.data;
  },

  // Update single staging record
  updateRecord: async (recordId: string, updates: { rawPc?: string; rawName?: string; rawPhone?: string }): Promise<ImportRecord> => {
    return request<ImportRecord>(`/api/import/records/${recordId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  },

  // Resolve duplicate decision
  resolveDuplicate: async (
    recordId: string,
    resolution: 'merged_same_person' | 'separate_different_person' | 'ignored',
    targetPatientId?: string
  ): Promise<ImportRecord> => {
    return request<ImportRecord>(`/api/import/records/${recordId}/resolve-duplicate`, {
      method: 'POST',
      body: JSON.stringify({ resolution, targetPatientId })
    });
  },

  // Commit batch
  commitBatch: async (batchId: string): Promise<CommitResponse> => {
    return request<CommitResponse>(`/api/import/batches/${batchId}/commit`, {
      method: 'POST'
    });
  },

  // Delete/Discard batch
  deleteBatch: async (batchId: string): Promise<{ success: boolean }> => {
    return request<{ success: boolean }>(`/api/import/batches/${batchId}`, {
      method: 'DELETE'
    });
  },

  // Get all uncommitted faulty records across all files
  getFaultyRecords: async (): Promise<ImportRecord[]> => {
    return request<ImportRecord[]>('/api/import/faulty-records');
  },

  // Directly fix, validate and insert into patients table
  fixAndCommitFaultyRecord: async (
    recordId: string,
    payload: { rawPc?: string; rawName?: string; rawPhone?: string; practice?: PracticeType }
  ): Promise<{ patientId: string }> => {
    return request<{ patientId: string }>(`/api/import/faulty-records/${recordId}/fix-and-commit`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // Resolve duplicate and commit directly into patients table
  resolveAndCommitFaultyRecord: async (
    recordId: string,
    payload: { resolution: 'merged_same_person' | 'separate_different_person'; targetPatientId?: string }
  ): Promise<{ success: boolean }> => {
    return request<{ success: boolean }>(`/api/import/faulty-records/${recordId}/resolve-and-commit`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  // Delete a faulty record
  deleteFaultyRecord: async (recordId: string): Promise<{ success: boolean }> => {
    return request<{ success: boolean }>(`/api/import/faulty-records/${recordId}`, {
      method: 'DELETE'
    });
  }
};
