import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { hashPassword } from '../utils/authUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '../..');
dotenv.config({ path: path.join(backendDir, '.env') });

export function runAuthAndDoctorMigration(dbInstance: Database.Database) {
  console.log('[Migration] Applying Auth & Doctor Personal Finance tables...');

  dbInstance.exec(`
    -- 1. Users Table
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY NOT NULL,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      role TEXT NOT NULL, -- 'receptionist' | 'doctor'
      name TEXT NOT NULL,
      doctor_id TEXT REFERENCES doctors(id),
      created_at TEXT NOT NULL
    );

    -- 2. User Sessions Table
    CREATE TABLE IF NOT EXISTS user_sessions (
      token TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_active_at TEXT,
      ip TEXT,
      user_agent TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_token ON user_sessions(token);
    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON user_sessions(user_id);

    -- 3. Doctor Personal Bank Accounts
    CREATE TABLE IF NOT EXISTS doctor_personal_accounts (
      id TEXT PRIMARY KEY NOT NULL,
      doctor_id TEXT NOT NULL,
      name TEXT NOT NULL,
      bank_name TEXT,
      account_number TEXT,
      card_number TEXT,
      initial_balance INTEGER NOT NULL DEFAULT 0,
      current_balance INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_doctor_accounts_doc_id ON doctor_personal_accounts(doctor_id);

    -- 4. Doctor Personal Transactions (Separate from Clinic Finance)
    CREATE TABLE IF NOT EXISTS doctor_personal_transactions (
      id TEXT PRIMARY KEY NOT NULL,
      doctor_id TEXT NOT NULL,
      type TEXT NOT NULL, -- 'income' | 'expense' | 'transfer' | 'clinic_settlement'
      category TEXT NOT NULL,
      amount INTEGER NOT NULL,
      date TEXT NOT NULL, -- Jalali YYYY-MM-DD
      account_id TEXT REFERENCES doctor_personal_accounts(id),
      to_account_id TEXT REFERENCES doctor_personal_accounts(id),
      title TEXT NOT NULL,
      description TEXT,
      reference_number TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_doc_tx_date ON doctor_personal_transactions(date);
    CREATE INDEX IF NOT EXISTS idx_doc_tx_doc_id ON doctor_personal_transactions(doctor_id);
    CREATE INDEX IF NOT EXISTS idx_doc_tx_type ON doctor_personal_transactions(type);

    -- 5. Doctor Personal Commitments, Debts, Checks & Installments
    CREATE TABLE IF NOT EXISTS doctor_commitments (
      id TEXT PRIMARY KEY NOT NULL,
      doctor_id TEXT NOT NULL,
      title TEXT NOT NULL,
      type TEXT NOT NULL, -- 'debt' | 'installment' | 'check_payable' | 'check_receivable' | 'commitment'
      counterparty TEXT NOT NULL,
      total_amount INTEGER NOT NULL,
      paid_amount INTEGER NOT NULL DEFAULT 0,
      remaining_amount INTEGER NOT NULL DEFAULT 0,
      start_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      total_installments INTEGER NOT NULL DEFAULT 1,
      installment_amount INTEGER NOT NULL DEFAULT 0,
      frequency TEXT NOT NULL DEFAULT 'monthly',
      status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'in_progress' | 'paid' | 'overdue'
      check_number TEXT,
      account_id TEXT REFERENCES doctor_personal_accounts(id),
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_doc_commit_due_date ON doctor_commitments(due_date);
    CREATE INDEX IF NOT EXISTS idx_doc_commit_status ON doctor_commitments(status);
    CREATE INDEX IF NOT EXISTS idx_doc_commit_doc_id ON doctor_commitments(doctor_id);

    -- 6. Doctor Commitment Installments Breakdown
    CREATE TABLE IF NOT EXISTS doctor_commitment_installments (
      id TEXT PRIMARY KEY NOT NULL,
      commitment_id TEXT NOT NULL REFERENCES doctor_commitments(id) ON DELETE CASCADE,
      installment_number INTEGER NOT NULL,
      amount INTEGER NOT NULL,
      due_date TEXT NOT NULL,
      paid_amount INTEGER NOT NULL DEFAULT 0,
      paid_date TEXT,
      payment_account_id TEXT REFERENCES doctor_personal_accounts(id),
      status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'paid' | 'overdue'
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_doc_inst_commit_id ON doctor_commitment_installments(commitment_id);
    CREATE INDEX IF NOT EXISTS idx_doc_inst_due_date ON doctor_commitment_installments(due_date);

    -- 7. Clinical Examinations & Consultations
    CREATE TABLE IF NOT EXISTS clinical_examinations (
      id TEXT PRIMARY KEY NOT NULL,
      patient_id TEXT NOT NULL REFERENCES patients(id),
      doctor_id TEXT NOT NULL REFERENCES doctors(id),
      exam_type TEXT NOT NULL, -- 'initial' (معاینه اولیه) | 'regular' (معاینه معمولی) | 'consultation' (مشاوره)
      date TEXT NOT NULL,
      chief_complaint TEXT,
      findings TEXT,
      diagnosis TEXT,
      treatment_plan TEXT,
      recommended_service_id TEXT REFERENCES services(id),
      converted_appointment_id TEXT REFERENCES appointments(id),
      status TEXT NOT NULL DEFAULT 'completed', -- 'completed' | 'converted' | 'pending'
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_clin_exam_patient ON clinical_examinations(patient_id);
    CREATE INDEX IF NOT EXISTS idx_clin_exam_date ON clinical_examinations(date);
    CREATE INDEX IF NOT EXISTS idx_clin_exam_type ON clinical_examinations(exam_type);

    -- 8. User Activity Logs (Secretary Audit by Doctor)
    CREATE TABLE IF NOT EXISTS user_activity_logs (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL DEFAULT 'receptionist',
      action_type TEXT NOT NULL,
      action_category TEXT NOT NULL,
      entity_type TEXT,
      entity_id TEXT,
      patient_id TEXT,
      patient_name TEXT,
      practice TEXT,
      amount INTEGER DEFAULT 0,
      description TEXT NOT NULL,
      details_json TEXT,
      jalali_date TEXT NOT NULL,
      time_str TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON user_activity_logs(user_id);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_date ON user_activity_logs(jalali_date);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_cat ON user_activity_logs(action_category);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON user_activity_logs(created_at);
  `);

  // Ensure user_sessions columns exist if table already existed
  try { dbInstance.exec("ALTER TABLE user_sessions ADD COLUMN last_active_at TEXT;"); } catch (_) {}
  try { dbInstance.exec("ALTER TABLE user_sessions ADD COLUMN ip TEXT;"); } catch (_) {}
  try { dbInstance.exec("ALTER TABLE user_sessions ADD COLUMN user_agent TEXT;"); } catch (_) {}

  // Check if base doctors table exists before attempting any inserts into users table
  const hasDoctorsTable = !!dbInstance.prepare(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='doctors'"
  ).get();

  if (!hasDoctorsTable) {
    console.log('[Migration] Base doctors table not yet migrated. User and account seeding deferred.');
    console.log('[Migration] Completed successfully.');
    return;
  }

  const hasDoc1 = !!dbInstance.prepare(
    "SELECT 1 FROM doctors WHERE id = 'doc-1'"
  ).get();

  // Seed the 4 Secretaries for reception and doctor monitoring
  const defaultSecretaries = [
    { id: 'usr-shojaii', username: 'shojaii', pass: '123shoja', name: 'خانم شجاعی' },
    { id: 'usr-rajabi', username: 'rajabi', pass: '123rajab', name: 'خانم رجبی' },
    { id: 'usr-mirzaii', username: 'mirzaii', pass: '123mir', name: 'خانم میرزائی' },
    { id: 'usr-attar', username: 'attar', pass: '123atta', name: 'خانم عطار' },
    { id: 'usr-secretary', username: 'sec1', pass: '1234@Al', name: 'منشی کلینیک' }
  ];

  const now = new Date().toISOString();
  for (const sec of defaultSecretaries) {
    const secExists = !!dbInstance.prepare(
      "SELECT 1 FROM users WHERE id = ? OR username = ?"
    ).get(sec.id, sec.username);

    if (!secExists) {
      console.log(`[Migration] Seeding secretary user: ${sec.username} (${sec.name})...`);
      const secHash = hashPassword(sec.pass);
      dbInstance.prepare(`
        INSERT INTO users (id, username, password_hash, salt, role, name, doctor_id, created_at)
        VALUES (?, ?, ?, ?, 'receptionist', ?, NULL, ?)
      `).run(sec.id, sec.username, secHash.hash, secHash.salt, sec.name, now);
      console.log(`[Migration] Created secretary user: ${sec.username} (role: receptionist)`);
    } else {
      // Ensure password hash matches current standard
      const secHash = hashPassword(sec.pass);
      dbInstance.prepare(`
        UPDATE users SET password_hash = ?, salt = ?, name = ? WHERE username = ?
      `).run(secHash.hash, secHash.salt, sec.name, sec.username);
    }
  }

  // Seed default doctor user and personal accounts only if 'doc-1' exists in doctors table
  if (hasDoc1) {
    const docUser = process.env.INITIAL_DOCTOR_USERNAME || 'doctor';
    const docExists = !!dbInstance.prepare(
      "SELECT 1 FROM users WHERE id = 'usr-doctor' OR username = ?"
    ).get(docUser);

    if (!docExists) {
      console.log('[Migration] Seeding initial doctor user...');
      const docPass = process.env.INITIAL_DOCTOR_PASSWORD || 'Doc@Clinic2026';
      const docHash = hashPassword(docPass);
      const now = new Date().toISOString();

      dbInstance.prepare(`
        INSERT INTO users (id, username, password_hash, salt, role, name, doctor_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run('usr-doctor', docUser, docHash.hash, docHash.salt, 'doctor', 'پزشک کلینیک', 'doc-1', now);
      console.log(`[Migration] Created default doctor user: ${docUser} (role: doctor)`);
    } else {
      const docPass = process.env.INITIAL_DOCTOR_PASSWORD || 'Doc@Clinic2026';
      const docHash = hashPassword(docPass);
      dbInstance.prepare(`
        UPDATE users SET password_hash = ?, salt = ?, name = 'پزشک کلینیک' WHERE username = ?
      `).run(docHash.hash, docHash.salt, docUser);
    }

    // Seed default doctor personal accounts if empty
    const accCount = dbInstance.prepare('SELECT COUNT(*) as count FROM doctor_personal_accounts').get() as { count: number };
    if (accCount.count === 0) {
      const now = new Date().toISOString();
      dbInstance.prepare(`
        INSERT INTO doctor_personal_accounts (id, doctor_id, name, bank_name, account_number, card_number, initial_balance, current_balance, created_at)
        VALUES 
          ('doc-acc-1', 'doc-1', 'حساب شخصی بانک سامان', 'سامان', '849-800-1234567-1', '6219-8610-1234-5678', 50000000, 50000000, ?),
          ('doc-acc-2', 'doc-1', 'حساب شخصی بانک ملت', 'ملت', '5421098765', '6104-3378-9012-3456', 20000000, 20000000, ?)
      `).run(now, now);
      console.log('[Migration] Created initial doctor personal accounts.');
    }
  } else {
    console.log('[Migration] Doctors table or doc-1 not yet seeded. Doctor user and personal accounts seeding deferred.');
  }

  // 7. Check if services table has is_first_time column
  const hasServicesTable = !!dbInstance.prepare(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='services'"
  ).get();

  if (hasServicesTable) {
    const serviceColumns = dbInstance.prepare("PRAGMA table_info(services)").all().map((c: any) => c.name);
    if (!serviceColumns.includes('is_first_time')) {
      console.log('[Migration] Adding is_first_time column to services table...');
      dbInstance.exec("ALTER TABLE services ADD COLUMN is_first_time INTEGER NOT NULL DEFAULT 0;");
    }

    const firstTimeCount = dbInstance.prepare("SELECT COUNT(*) as count FROM services WHERE is_first_time = 1").get() as any;
    if (!firstTimeCount || firstTimeCount.count === 0) {
      console.log('[Migration] Enabling default first-time services for aesthetic and dental...');
      dbInstance.prepare("UPDATE services SET is_first_time = 1 WHERE id IN (SELECT id FROM services WHERE practice = 'aesthetic' AND active = 1 LIMIT 2)").run();
      dbInstance.prepare("UPDATE services SET is_first_time = 1 WHERE id IN (SELECT id FROM services WHERE practice = 'dental' AND active = 1 LIMIT 2)").run();
    }
  }

  // 8. Seed initial sample activity logs for the 4 secretaries if table is empty
  try {
    const logCount = dbInstance.prepare("SELECT COUNT(*) as c FROM user_activity_logs").get() as { c: number };
    if (!logCount || logCount.c === 0) {
      console.log('[Migration] Seeding initial activity logs for secretaries...');
      const sampleLogs = [
        { id: 'act-1', uid: 'usr-shojaii', u: 'shojaii', un: 'خانم شجاعی', t: 'create_appointment', cat: 'appointment', pName: 'زهرا کاظمی', d: 'ثبت نوبت معاینه دندانپزشکی برای زهرا کاظمی', amt: 0, time: '۰۹:۱۵:۰۰' },
        { id: 'act-2', uid: 'usr-shojaii', u: 'shojaii', un: 'خانم شجاعی', t: 'payment_collection', cat: 'finance', pName: 'زهرا کاظمی', d: 'دریافت هزینه خدمات ترمیمی و پرکردن دندان', amt: 1200000, time: '۰۹:۴۵:۰۰' },
        { id: 'act-3', uid: 'usr-rajabi', u: 'rajabi', un: 'خانم رجبی', t: 'create_patient', cat: 'patient', pName: 'مریم حسینی', d: 'تشکیل پرونده جدید و ثبت مشخصات بیمار مریم حسینی', amt: 0, time: '۱۰:۱۰:۰۰' },
        { id: 'act-4', uid: 'usr-rajabi', u: 'rajabi', un: 'خانم رجبی', t: 'create_appointment', cat: 'appointment', pName: 'مریم حسینی', d: 'ثبت نوبت خدمت بوتاکس پیشانی', amt: 0, time: '۱۰:۱۵:۰۰' },
        { id: 'act-5', uid: 'usr-rajabi', u: 'rajabi', un: 'خانم رجبی', t: 'payment_collection', cat: 'finance', pName: 'مریم حسینی', d: 'وصول بیعانه نوبت خدمات پوستی', amt: 500000, time: '۱۰:۲۰:۰۰' },
        { id: 'act-6', uid: 'usr-mirzaii', u: 'mirzaii', un: 'خانم میرزائی', t: 'create_appointment', cat: 'appointment', pName: 'امیررضا علوی', d: 'ثبت نوبت لیزر فول بادی آقایان', amt: 0, time: '۱۱:۰۰:۰۰' },
        { id: 'act-7', uid: 'usr-mirzaii', u: 'mirzaii', un: 'خانم میرزائی', t: 'payment_collection', cat: 'finance', pName: 'امیررضا علوی', d: 'دریافت وجه خدمت لیزر دستگاه الکس', amt: 2800000, time: '۱۱:۴۰:۰۰' },
        { id: 'act-8', uid: 'usr-attar', u: 'attar', un: 'خانم عطار', t: 'create_appointment', cat: 'appointment', pName: 'فاطمه موسوی', d: 'ثبت نوبت معاینه و چکاپ پوست و زیبایی', amt: 0, time: '۱۲:۰۵:۰۰' },
        { id: 'act-9', uid: 'usr-attar', u: 'attar', un: 'خانم عطار', t: 'payment_collection', cat: 'finance', pName: 'فاطمه موسوی', d: 'دریافت هزینه ویزیت و مشاوره تخصصی', amt: 400000, time: '۱۲:۳۰:۰۰' },
        { id: 'act-10', uid: 'usr-shojaii', u: 'shojaii', un: 'خانم شجاعی', t: 'create_appointment', cat: 'appointment', pName: 'سارا رضایی', d: 'ثبت نوبت جرم‌گیری و بلیچینگ دندان', amt: 0, time: '۱۳:۱۰:۰۰' },
        { id: 'act-11', uid: 'usr-shojaii', u: 'shojaii', un: 'خانم شجاعی', t: 'payment_collection', cat: 'finance', pName: 'سارا رضایی', d: 'دریافت حق‌الزحمه خدمات دندانپزشکی', amt: 1800000, time: '۱۳:۴۵:۰۰' }
      ];

      const insertLog = dbInstance.prepare(`
        INSERT INTO user_activity_logs (
          id, user_id, username, user_name, user_role,
          action_type, action_category, patient_name,
          amount, description, jalali_date, time_str, created_at
        ) VALUES (?, ?, ?, ?, 'receptionist', ?, ?, ?, ?, ?, '1405-08-25', ?, ?)
      `);

      const logCreatedAt = new Date().toISOString();
      for (const l of sampleLogs) {
        insertLog.run(l.id, l.uid, l.u, l.un, l.t, l.cat, l.pName, l.amt, l.d, l.time, logCreatedAt);
      }
      console.log('[Migration] Seeded initial activity logs.');
    }
  } catch (e) {
    console.error('[Migration] Note: activity logs seeding skipped or failed:', e);
  }

  console.log('[Migration] Completed successfully.');
}
