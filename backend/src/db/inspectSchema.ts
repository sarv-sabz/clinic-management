import { sqlite } from '../config/database.js';

const rows = sqlite.prepare("SELECT id, name, practice, price FROM services WHERE name LIKE '%مشاوره%' OR name LIKE '%معاینه%'").all();
console.log('CONSULT / EXAM SERVICES:', JSON.stringify(rows, null, 2));

const docRows = sqlite.prepare("SELECT id, name, specialty, practice FROM doctors").all();
console.log('DOCTORS:', JSON.stringify(docRows, null, 2));

sqlite.close();
