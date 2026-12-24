import { request } from './httpClient';
import type { InventoryItem, InventoryTransaction } from '../../types';

export interface CreateInventoryItemDto {
  name: string;
  category: string;
  currentStock?: number;
  unit?: string;
  minStockAlert?: number;
  practice?: 'aesthetic' | 'dental' | 'unified';
  unitCost?: number;
  active?: boolean;
}

export interface RecordInventoryTransactionDto {
  itemId: string;
  type: 'in_purchase' | 'out_consumption' | 'adjustment';
  quantity: number;
  unitPrice?: number;
  date?: string;
  recordedBy: string;
  recordAsExpense?: boolean;
  expenseCategory?: string;
  notes?: string | null;
}

export interface InventorySummary {
  totalItemsCount: number;
  totalStockUnits: number;
  totalStockValue: number;
  lowStockCount: number;
  lowStockItems: Array<{
    id: string;
    name: string;
    category: string;
    currentStock: number;
    minStockAlert: number;
    unit: string;
    practice: string;
  }>;
}

export const inventoryApi = {
  getItems: async (params?: {
    category?: string;
    practice?: string;
    search?: string;
    lowStockOnly?: boolean;
  }): Promise<InventoryItem[]> => {
    const query = new URLSearchParams();
    if (params?.category && params.category !== 'all') query.append('category', params.category);
    if (params?.practice && params.practice !== 'unified') query.append('practice', params.practice);
    if (params?.search) query.append('search', params.search);
    if (params?.lowStockOnly) query.append('lowStockOnly', 'true');

    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<InventoryItem[]>(`/api/inventory/items${qs}`);
  },

  getSummary: async (params?: { practice?: string }): Promise<InventorySummary> => {
    const query = new URLSearchParams();
    if (params?.practice && params.practice !== 'unified') query.append('practice', params.practice);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<InventorySummary>(`/api/inventory/summary${qs}`);
  },

  createItem: async (data: CreateInventoryItemDto): Promise<InventoryItem> => {
    return request<InventoryItem>('/api/inventory/items', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  updateItem: async (id: string, data: Partial<CreateInventoryItemDto>): Promise<InventoryItem> => {
    return request<InventoryItem>(`/api/inventory/items/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  getTransactions: async (params?: {
    itemId?: string;
    type?: string;
    practice?: string;
  }): Promise<InventoryTransaction[]> => {
    const query = new URLSearchParams();
    if (params?.itemId) query.append('itemId', params.itemId);
    if (params?.type && params.type !== 'all') query.append('type', params.type);
    if (params?.practice && params.practice !== 'unified') query.append('practice', params.practice);

    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<InventoryTransaction[]>(`/api/inventory/transactions${qs}`);
  },

  recordTransaction: async (data: RecordInventoryTransactionDto): Promise<{
    transactionId: string;
    item: InventoryItem;
    newStock: number;
    expenseId?: string | null;
  }> => {
    return request('/api/inventory/transactions', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }
};
