import { sqliteTable, text, integer, primaryKey, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const patients = sqliteTable('patients', {
  id: text('id').primaryKey(),
  fileNumber: text('file_number'), // Global Patient File/System Number
  nationalId: text('national_id'),
  name: text('name').notNull(),
  mobile: text('mobile').notNull(),
  gender: text('gender'), // 'female' | 'male'
  birthDate: text('birth_date'), // Jalali YYYY-MM-DD
  primaryPractice: text('primary_practice'), // 'aesthetic' | 'dental'
  allergies: text('allergies'), // JSON string array
  medicalNotes: text('medical_notes'),
  emergencyContact: text('emergency_contact'), // JSON string object
  profileStatus: text('profile_status').notNull().default('completed'), // 'incomplete' | 'completed'
  username: text('username'),
  password: text('password'),
  isDeleted: integer('is_deleted', { mode: 'boolean' }).notNull().default(false),
  deletedAt: text('deleted_at'), // Jalali YYYY-MM-DD HH:mm
  deleteReason: text('delete_reason'), // Reason selected by secretary
  deleteNotes: text('delete_notes'), // Secretary note/explanation
  createdAt: text('created_at').notNull() // Jalali YYYY-MM-DD
});

export const patientPracticeMemberships = sqliteTable('patient_practice_memberships', {
  patientId: text('patient_id').notNull().references(() => patients.id, { onDelete: 'cascade' }),
  practice: text('practice').notNull(), // 'aesthetic' | 'dental'
  physicalFileNumber: text('physical_file_number'), // Nullable so number can be released while preserving membership
  joinedAt: text('joined_at').notNull(), // Jalali YYYY-MM-DD
  phone: text('phone'), // Optional practice-specific phone if different from patient.mobile
  fileNumberReleasedAt: text('file_number_released_at') // Jalali YYYY-MM-DD HH:mm when file number was released
}, (table) => [
  primaryKey({ columns: [table.patientId, table.practice] }),
  uniqueIndex('idx_practice_physical_file').on(table.practice, table.physicalFileNumber)
]);
