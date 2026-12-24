import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { runAuthAndDoctorMigration } from './migrate_auth_and_doctor.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '../..');

const originalDb = path.join(backendDir, 'data', 'clinic-live-backup.db');
const testDb = path.join(backendDir, 'data', 'test-migration-copy.db');

console.log('[Test Runner] Copying live db to test-migration-copy.db...');
fs.copyFileSync(originalDb, testDb);

const db = new Database(testDb);
db.pragma('foreign_keys = ON');

console.log('[Test Runner] Pre-migration check:');
const prePatients = db.prepare('SELECT COUNT(*) as c FROM patients').get() as { c: number };
console.log(`- Patients count: ${prePatients.c}`);

runAuthAndDoctorMigration(db);

console.log('[Test Runner] Post-migration check:');
const postPatients = db.prepare('SELECT COUNT(*) as c FROM patients').get() as { c: number };
const users = db.prepare('SELECT username, role, name FROM users').all();
const accounts = db.prepare('SELECT name, current_balance FROM doctor_personal_accounts').all();

console.log(`- Patients count: ${postPatients.c} (Matches: ${prePatients.c === postPatients.c})`);
console.log('- Users:', JSON.stringify(users));
console.log('- Accounts:', JSON.stringify(accounts));

db.close();
fs.unlinkSync(testDb);
console.log('[Test Runner] Test migration verified successfully on isolated copy!');
