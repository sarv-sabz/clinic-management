import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { paymentAccounts } from './paymentAccounts';
import { services } from './services';
import { doctors } from './doctors';

export const walkInVisits = sqliteTable('walk_in_visits', {
  id: text('id').primaryKey(),
  patientName: text('patient_name').notNull(),
  mobile: text('mobile').notNull(),
  practice: text('practice').notNull(), // 'aesthetic' | 'dental'
  doctorId: text('doctor_id').references(() => doctors.id),
  serviceId: text('service_id').references(() => services.id),
  serviceName: text('service_name').notNull().default('ویزیت / معاینه'),
  amount: integer('amount').notNull(), // Tomans (Paid in full)
  paymentMethod: text('payment_method').notNull(), // 'cash' | 'pos_aesthetic' | 'pos_dental' | 'card_transfer'
  paymentAccountId: text('payment_account_id').references(() => paymentAccounts.id),
  posAccount: text('pos_account'),
  visitDate: text('visit_date').notNull(), // Jalali YYYY-MM-DD
  visitTime: text('visit_time').notNull(), // HH:mm
  notes: text('notes'),
  status: text('status').notNull().default('independent'), // 'independent' | 'converted'
  convertedPatientId: text('converted_patient_id'),
  convertedAt: text('converted_at'), // Jalali YYYY-MM-DD HH:mm
  createdAt: text('created_at').notNull()
});
