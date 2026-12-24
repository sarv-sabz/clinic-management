import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { doctors } from './doctors';
import { paymentAccounts } from './paymentAccounts';

export const clinicCommitments = sqliteTable('clinic_commitments', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  type: text('type').notNull(), // 'check_payable' | 'check_receivable' | 'installment' | 'debt'
  amount: integer('amount').notNull(), // In Tomans
  counterparty: text('counterparty').notNull(), // شرکت، شخص یا پزشک طرف حساب
  practice: text('practice').notNull(), // 'aesthetic' | 'dental' | 'unified'
  doctorId: text('doctor_id').references(() => doctors.id),
  dueDate: text('due_date').notNull(), // Jalali YYYY-MM-DD
  status: text('status').notNull().default('pending'), // 'pending' | 'paid' | 'overdue' | 'bounced'
  paidDate: text('paid_date'), // Jalali YYYY-MM-DD
  paymentAccountId: text('payment_account_id').references(() => paymentAccounts.id),
  posAccount: text('pos_account'),
  paymentHistory: text('payment_history'), // JSON array of payment records
  notes: text('notes'),
  createdAt: text('created_at').notNull() // Jalali YYYY-MM-DD
});
