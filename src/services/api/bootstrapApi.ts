import { request } from './httpClient';
import type { 
  Appointment, 
  Doctor, 
  ExpenseCategory, 
  FinancialTransaction, 
  FollowUpTask, 
  GlobalShiftsConfig, 
  OnlineRequest, 
  Patient, 
  PaymentAccount, 
  ServiceItem, 
  ClinicExpense,
  Deposit,
  WalkInVisit
} from '../../types';

export interface BootstrapData {
  shifts: GlobalShiftsConfig;
  expenseCategories: ExpenseCategory[];
  doctors: Doctor[];
  services: ServiceItem[];
  paymentAccounts: PaymentAccount[];
  patients: Patient[];
  appointments: Appointment[];
  transactions: FinancialTransaction[];
  expenses: ClinicExpense[];
  tasks: FollowUpTask[];
  onlineRequests: OnlineRequest[];
  deposits: Deposit[];
  walkInVisits: WalkInVisit[];
}

export const bootstrapApi = {
  getBootstrapData: () => request<BootstrapData>('/api/bootstrap')
};
