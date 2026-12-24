import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import * as schema from '../db/schema/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '../..');

// Ensure backend/.env is loaded before resolving environment variables
dotenv.config({ path: path.join(backendDir, '.env') });

const configuredDbPath = process.env.DATABASE_PATH || 'data/clinic-live-backup.db';

function resolveDbPath(inputPath: string): string {
  if (path.isAbsolute(inputPath)) {
    return inputPath;
  }
  if (inputPath.startsWith('backend/') || inputPath.startsWith('backend\\')) {
    return path.resolve(backendDir, inputPath.replace(/^backend[/\\]/, ''));
  }
  return path.resolve(backendDir, inputPath);
}

const fullDbPath = resolveDbPath(configuredDbPath);

// Ensure database directory exists
const dbDir = path.dirname(fullDbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Create better-sqlite3 connection
export const sqlite = new Database(fullDbPath);
console.log(`[Database] Active database initialized: ${fullDbPath}`);

// Enable SQLite Foreign Keys and WAL Mode for local persistence and performance
sqlite.pragma('foreign_keys = ON');
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('busy_timeout = 10000');
sqlite.pragma('synchronous = NORMAL');

// Ensure database indexes for high performance querying
export function ensurePerformanceIndexes() {
  try {
    sqlite.exec(`
      CREATE INDEX IF NOT EXISTS idx_obligations_patient_id ON financial_obligations(patient_id);
      CREATE INDEX IF NOT EXISTS idx_receipts_patient_id ON payment_receipts(patient_id);
      CREATE INDEX IF NOT EXISTS idx_memberships_patient_id ON patient_practice_memberships(patient_id);
      CREATE INDEX IF NOT EXISTS idx_appointments_patient_id ON appointments(patient_id);
      CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(date);
      CREATE INDEX IF NOT EXISTS idx_deposits_patient_id ON deposits(patient_id);
      CREATE INDEX IF NOT EXISTS idx_commitments_due_date ON clinic_commitments(due_date);
      CREATE INDEX IF NOT EXISTS idx_commitments_status ON clinic_commitments(status);
      CREATE INDEX IF NOT EXISTS idx_commitments_practice ON clinic_commitments(practice);
      CREATE INDEX IF NOT EXISTS idx_inventory_category ON inventory_items(category);
      CREATE INDEX IF NOT EXISTS idx_inventory_practice ON inventory_items(practice);
      CREATE INDEX IF NOT EXISTS idx_inv_tx_item_id ON inventory_transactions(item_id);
      CREATE INDEX IF NOT EXISTS idx_inv_tx_date ON inventory_transactions(date);
    `);
  } catch (_) {
    // Suppress if tables not created yet (e.g. before migration in fresh test db)
  }
}

// Ensure optional phone column exists in patient_practice_memberships for practice-specific secondary mobile numbers
try {
  sqlite.exec('ALTER TABLE patient_practice_memberships ADD COLUMN phone TEXT;');
} catch (_) {
  // column already exists
}

// Ensure is_active column exists in payment_accounts
try {
  sqlite.exec('ALTER TABLE payment_accounts ADD COLUMN is_active INTEGER DEFAULT 1;');
} catch (_) {}

// Ensure deposits table exists
try {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS deposits (
      id TEXT PRIMARY KEY NOT NULL,
      patient_id TEXT NOT NULL REFERENCES patients(id),
      practice TEXT NOT NULL,
      service_id TEXT REFERENCES services(id),
      appointment_id TEXT REFERENCES appointments(id),
      initial_amount INTEGER NOT NULL,
      remaining_amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      payment_receipt_id TEXT,
      service_obligation_id TEXT,
      payment_method TEXT NOT NULL,
      payment_account_id TEXT REFERENCES payment_accounts(id),
      pos_account TEXT,
      payment_date TEXT NOT NULL,
      notes TEXT,
      history TEXT,
      created_at TEXT NOT NULL
    );
  `);
} catch (e) {
  console.error('Error ensuring deposits table:', e);
}

// Ensure deposit_id and receipt_type columns in payment_receipts
try {
  sqlite.exec('ALTER TABLE payment_receipts ADD COLUMN deposit_id TEXT;');
} catch (_) {}

try {
  sqlite.exec("ALTER TABLE payment_receipts ADD COLUMN receipt_type TEXT DEFAULT 'normal';");
} catch (_) {}

// Ensure optional doctor_id column on financial_obligations
try {
  sqlite.exec('ALTER TABLE financial_obligations ADD COLUMN doctor_id TEXT REFERENCES doctors(id);');
} catch (_) {}

// Ensure clinic_commitments table exists
try {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS clinic_commitments (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      amount INTEGER NOT NULL,
      counterparty TEXT NOT NULL,
      practice TEXT NOT NULL,
      doctor_id TEXT REFERENCES doctors(id),
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      paid_date TEXT,
      payment_account_id TEXT REFERENCES payment_accounts(id),
      pos_account TEXT,
      payment_history TEXT,
      notes TEXT,
      created_at TEXT NOT NULL
    );
  `);
} catch (e) {
  console.error('Error ensuring clinic_commitments table:', e);
}

// Ensure inventory_items and inventory_transactions tables exist
try {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS inventory_items (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      current_stock INTEGER NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'عدد',
      min_stock_alert INTEGER NOT NULL DEFAULT 5,
      practice TEXT NOT NULL DEFAULT 'unified',
      unit_cost INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS inventory_transactions (
      id TEXT PRIMARY KEY NOT NULL,
      item_id TEXT NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price INTEGER NOT NULL DEFAULT 0,
      total_price INTEGER NOT NULL DEFAULT 0,
      date TEXT NOT NULL,
      recorded_by TEXT NOT NULL,
      expense_id TEXT REFERENCES expenses(id),
      notes TEXT,
      created_at TEXT NOT NULL
    );
  `);
} catch (e) {
  console.error('Error ensuring inventory tables:', e);
}

// Ensure soft-delete columns in patients table
try { sqlite.exec("ALTER TABLE patients ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0;"); } catch (_) { }
try { sqlite.exec("ALTER TABLE patients ADD COLUMN deleted_at TEXT;"); } catch (_) { }
try { sqlite.exec("ALTER TABLE patients ADD COLUMN delete_reason TEXT;"); } catch (_) { }
try { sqlite.exec("ALTER TABLE patients ADD COLUMN delete_notes TEXT;"); } catch (_) { }

// Ensure file_number_released_at in patient_practice_memberships
try { sqlite.exec("ALTER TABLE patient_practice_memberships ADD COLUMN file_number_released_at TEXT;"); } catch (_) { }

// Ensure patient_practice_memberships allows NULL for physical_file_number
try {
  const tableInfo = sqlite.prepare('PRAGMA table_info(patient_practice_memberships)').all() as any[];
  const col = tableInfo.find(c => c.name === 'physical_file_number');
  if (col && col.notnull === 1) {
    sqlite.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE patient_practice_memberships_migration (
        patient_id TEXT NOT NULL,
        practice TEXT NOT NULL,
        physical_file_number TEXT,
        joined_at TEXT NOT NULL,
        phone TEXT,
        file_number_released_at TEXT,
        PRIMARY KEY(patient_id, practice),
        FOREIGN KEY (patient_id) REFERENCES patients(id) ON UPDATE NO ACTION ON DELETE CASCADE
      );
      INSERT INTO patient_practice_memberships_migration (patient_id, practice, physical_file_number, joined_at, phone, file_number_released_at)
      SELECT patient_id, practice, physical_file_number, joined_at, phone, file_number_released_at FROM patient_practice_memberships;
      DROP TABLE patient_practice_memberships;
      ALTER TABLE patient_practice_memberships_migration RENAME TO patient_practice_memberships;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_practice_physical_file ON patient_practice_memberships (practice, physical_file_number);
      CREATE INDEX IF NOT EXISTS idx_memberships_patient_id ON patient_practice_memberships (patient_id);
      PRAGMA foreign_keys = ON;
    `);
    console.log('[Database] Migrated patient_practice_memberships to allow NULL physical_file_number');
  }
} catch (e) {
  console.error('Error migrating patient_practice_memberships table:', e);
}

// Ensure walk_in_visits table exists
try {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS walk_in_visits (
      id TEXT PRIMARY KEY NOT NULL,
      patient_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      practice TEXT NOT NULL,
      doctor_id TEXT REFERENCES doctors(id),
      service_id TEXT REFERENCES services(id),
      service_name TEXT NOT NULL DEFAULT 'ویزیت / معاینه',
      amount INTEGER NOT NULL,
      payment_method TEXT NOT NULL,
      payment_account_id TEXT REFERENCES payment_accounts(id),
      pos_account TEXT,
      visit_date TEXT NOT NULL,
      visit_time TEXT NOT NULL,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'independent',
      converted_patient_id TEXT,
      converted_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_walk_in_visits_practice ON walk_in_visits(practice);
    CREATE INDEX IF NOT EXISTS idx_walk_in_visits_date ON walk_in_visits(visit_date);
    CREATE INDEX IF NOT EXISTS idx_walk_in_visits_status ON walk_in_visits(status);
  `);
} catch (e) {
  console.error("Error ensuring walk_in_visits table:", e);
}

ensurePerformanceIndexes();

// Ensure Doctor 3 (Laser Operator) and laser services exist
try {
  const existingDoc3 = sqlite.prepare("SELECT id FROM doctors WHERE id = 'doc-3' OR practice = 'laser'").get();
  if (!existingDoc3) {
    sqlite.prepare(`
      INSERT INTO doctors (id, name, specialty, practice, phone, color, working_hours)
      VALUES ('doc-3', 'اپراتور لیزر', 'خدمات تخصصی لیزر موهای زائد و پوست', 'laser', '۰۹۱۵۰۰۰۰۰۰۰', 'purple', 'شنبه تا چهارشنبه - شیفت صبح و عصر')
    `).run();
    console.log('[Database] Seeded Doctor 3 (Laser Operator)');
  }

  const existingLaserService = sqlite.prepare("SELECT id FROM services WHERE practice = 'laser'").get();
  if (!existingLaserService) {
    const laserServices = [
      { id: 'srv-lsr-1', name: 'لیزر فول بادی بانوان (دستگاه الکساندرایت)', code: 'LSR-301', price: 1800000, duration: 60, desc: 'فول بادی کامل کاربردی با شات نامحدود' },
      { id: 'srv-lsr-2', name: 'لیزر توتال بادی (سر تا پا)', code: 'LSR-302', price: 2300000, duration: 75, desc: 'شامل تمام نواحی به همراه صورت و خط رویش' },
      { id: 'srv-lsr-3', name: 'لیزر نواحی کاربردی (دست و پا و بیکینی)', code: 'LSR-303', price: 1400000, duration: 45, desc: 'مناطق پرطرفدار با سیستم خنک‌کننده هوشمند' },
      { id: 'srv-lsr-4', name: 'لیزر صورت و زیربغل', code: 'LSR-304', price: 650000, duration: 25, desc: 'لیزر متمرکز صورت و ناحیه زیربغل' },
      { id: 'srv-lsr-5', name: 'لیزر فول بادی آقایان', code: 'LSR-305', price: 2800000, duration: 60, desc: 'نواحی پشت، قفسه سینه، دست و خط ریش' }
    ];
    for (const s of laserServices) {
      sqlite.prepare(`
        INSERT OR IGNORE INTO services (id, name, code, practice, price, duration, description, active)
        VALUES (?, ?, ?, 'laser', ?, ?, ?, 1)
      `).run(s.id, s.name, s.code, s.price, s.duration, s.desc);
    }
    console.log('[Database] Seeded initial Laser services');
  }
} catch (e) {
  console.error('[Database] Error ensuring laser initial data:', e);
}

// Run Auth & Doctor Personal Finance schema migration safely
import { runAuthAndDoctorMigration } from '../db/migrate_auth_and_doctor.js';
try {
  runAuthAndDoctorMigration(sqlite);
} catch (e) {
  console.error('[Database] Error executing auth and doctor migration:', e);
}

// Drizzle ORM Instance
export const db = drizzle(sqlite, { schema });

export function checkDbConnection(): boolean {
  try {
    if (!sqlite.open) return false;
    const result = sqlite.prepare('SELECT 1 as connected').get() as { connected: number };
    return result?.connected === 1;
  } catch (error) {
    console.error('Database connection check failed:', error);
    return false;
  }
}

let isClosing = false;
export function closeDatabase(): void {
  if (isClosing) return;
  isClosing = true;
  try {
    if (sqlite && sqlite.open) {
      console.log('[Database] Closing SQLite database cleanly...');
      sqlite.close();
      console.log('[Database] SQLite closed cleanly.');
    }
  } catch (err) {
    console.error('[Database] Error while closing SQLite:', err);
  }
}

// Register process exit and termination handlers to prevent Node v24 RemoveEnvironmentCleanupHook assertion crash
process.once('beforeExit', () => {
  closeDatabase();
});

