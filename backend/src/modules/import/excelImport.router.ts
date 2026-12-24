import { FastifyInstance } from 'fastify';
import ExcelJS from 'exceljs';
import { db, sqlite } from '../../config/database';
import { patients, patientPracticeMemberships } from '../../db/schema/patients';
import { excelImportBatches, excelImportRecords } from '../../db/schema/import';
import { eq, and, ne } from 'drizzle-orm';
import { toStandardJalaliDbDate } from '../../utils/dateUtils';
import {
  validatePersianName,
  validateIranianMobile,
  normalizeIranianMobile,
  normalizeDigits,
  normalizePersianChars
} from '../../utils/validation';
import { getNextPhysicalFileNumber } from '../patients/patientNumberService';
import { mergeTwoPatients } from '../patients/patients.router.js';

// Ensure tables exist
function ensureImportTablesExist() {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS excel_import_batches (
      id TEXT PRIMARY KEY,
      file_name TEXT NOT NULL,
      practice TEXT NOT NULL,
      created_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'preview',
      total_records INTEGER NOT NULL DEFAULT 0,
      valid_count INTEGER NOT NULL DEFAULT 0,
      missing_name_count INTEGER NOT NULL DEFAULT 0,
      missing_pc_count INTEGER NOT NULL DEFAULT 0,
      invalid_phone_count INTEGER NOT NULL DEFAULT 0,
      duplicate_count INTEGER NOT NULL DEFAULT 0,
      pc_conflict_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS excel_import_records (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL REFERENCES excel_import_batches(id) ON DELETE CASCADE,
      excel_row_number INTEGER NOT NULL,
      practice TEXT NOT NULL,
      raw_pc TEXT,
      raw_name TEXT,
      raw_phone TEXT,
      normalized_pc TEXT,
      normalized_name TEXT,
      normalized_phone TEXT,
      category TEXT NOT NULL,
      issues TEXT NOT NULL DEFAULT '[]',
      duplicate_target_patient_id TEXT,
      duplicate_target_record_id TEXT,
      duplicate_reason TEXT,
      duplicate_resolution TEXT NOT NULL DEFAULT 'unresolved',
      imported_patient_id TEXT,
      status TEXT NOT NULL DEFAULT 'staged'
    );

    CREATE TABLE IF NOT EXISTS resolved_patient_duplicates (
      patient_id_a TEXT NOT NULL,
      patient_id_b TEXT NOT NULL,
      resolution TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (patient_id_a, patient_id_b)
    );
  `);

  try {
    sqlite.exec(`ALTER TABLE excel_import_batches ADD COLUMN pc_conflict_count INTEGER NOT NULL DEFAULT 0;`);
  } catch {
    // Column already exists, ignore
  }
}

function getNextGlobalFileNumber(): string {
  const allPts = db.select().from(patients).all();
  let maxNum = 1000;
  for (const p of allPts) {
    if (p.fileNumber) {
      const match = p.fileNumber.match(/\d+/);
      if (match) {
        const num = parseInt(match[0], 10);
        if (num > maxNum) maxNum = num;
      }
    }
  }
  return `CL-${maxNum + 1}`;
}

export async function excelImportRouter(fastify: FastifyInstance) {
  ensureImportTablesExist();

  // GET /api/import/batches - List all import batches
  fastify.get('/batches', async (request, reply) => {
    try {
      const batches = db.select().from(excelImportBatches).all();
      return reply.send({ success: true, data: batches });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در دریافت لیست بارگذاری‌ها' }
      });
    }
  });

  // GET /api/import/batches/:id - Get batch details & staging records
  fastify.get('/batches/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const batch = db.select().from(excelImportBatches).where(eq(excelImportBatches.id, id)).get();

      if (!batch) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'اطلاعات بارگذاری یافت نشد' }
        });
      }

      const records = db.select().from(excelImportRecords).where(eq(excelImportRecords.batchId, id)).all();

      // Self-heal any staged records where duplicate was already resolved as merged_same_person
      for (const r of records) {
        if (r.status === 'staged' && r.category === 'duplicate' && r.duplicateResolution === 'merged_same_person') {
          db.update(excelImportRecords)
            .set({ category: 'ready' })
            .where(eq(excelImportRecords.id, r.id))
            .run();
          r.category = 'ready';
        }
      }

      // Format records with parsed issues JSON & matched target patient details if duplicate
      const allPatientsMap = new Map(db.select().from(patients).all().map(p => [p.id, p]));
      const allMemberships = db.select().from(patientPracticeMemberships).all();
      const phoneToPatientMap = new Map();
      for (const pt of allPatientsMap.values()) {
        const normMob = normalizeIranianMobile(pt.mobile);
        if (normMob) phoneToPatientMap.set(normMob, pt);
      }

      const formattedRecords = records.map(r => {
        let parsedIssues: string[] = [];
        try {
          parsedIssues = JSON.parse(r.issues || '[]');
        } catch {
          parsedIssues = [];
        }

        let matchedPatient = null;
        const targetPtId = r.duplicateTargetPatientId || (r.normalizedPhone ? phoneToPatientMap.get(r.normalizedPhone)?.id : null);
        if (targetPtId && allPatientsMap.has(targetPtId)) {
          const pt = allPatientsMap.get(targetPtId)!;
          const pMems = allMemberships.filter(m => m.patientId === pt.id);
          matchedPatient = {
            id: pt.id,
            name: pt.name,
            mobile: pt.mobile,
            fileNumber: pt.fileNumber,
            memberships: pMems
          };
        }

        return {
          ...r,
          issues: parsedIssues,
          matchedPatient
        };
      });

      return reply.send({
        success: true,
        data: {
          batch,
          records: formattedRecords
        }
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در دریافت اطلاعات رکوردهای بارگذاری' }
      });
    }
  });

  // POST /api/import/upload - Parse Excel file and store in staging
  fastify.post('/upload', async (request, reply) => {
    try {
      let fileBuffer: Buffer | null = null;
      let fileName = 'patients_import.xlsx';
      let practice: 'aesthetic' | 'dental' | 'laser' = 'aesthetic';

      // Support multipart file upload or JSON payload with base64 content
      if (request.isMultipart()) {
        const parts = request.parts();
        for await (const part of parts) {
          if (part.type === 'file') {
            fileBuffer = await part.toBuffer();
            if (part.filename) fileName = part.filename;
          } else if (part.type === 'field') {
            if (part.fieldname === 'practice') {
              const val = part.value as string;
              if (val === 'aesthetic' || val === 'dental' || val === 'laser') practice = val;
            }
          }
        }
      } else {
        const body = request.body as { fileName?: string; practice: 'aesthetic' | 'dental'; fileBase64?: string };
        if (body.practice === 'aesthetic' || body.practice === 'dental' || body.practice === 'laser') practice = body.practice;
        if (body.fileName) fileName = body.fileName;
        if (body.fileBase64) {
          fileBuffer = Buffer.from(body.fileBase64, 'base64');
        }
      }

      if (!fileBuffer) {
        return reply.status(400).send({
          success: false,
          error: { code: 'NO_FILE', message: 'فایل Excel ارسال نشده است' }
        });
      }

      // Load workbook with ExcelJS
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(fileBuffer as any);


      const worksheet = workbook.worksheets[0];
      if (!worksheet) {
        return reply.status(400).send({
          success: false,
          error: { code: 'EMPTY_EXCEL', message: 'فایل Excel انتخاب‌شده فاقد Sheet می‌باشد' }
        });
      }

      // Existing DB data for comprehensive duplicate detection
      const existingPatients = db.select().from(patients).all();
      const existingMemberships = db.select().from(patientPracticeMemberships).all();

      // 1. Phone -> Patient Map
      const dbPhoneMap = new Map<string, typeof existingPatients[0]>();
      for (const p of existingPatients) {
        const normMob = normalizeIranianMobile(p.mobile);
        if (normMob) dbPhoneMap.set(normMob, p);
      }

      // 2. PC in SAME practice -> Membership & Patient Map
      const dbPracticePcMap = new Map<string, { mem: typeof existingMemberships[0]; patient: typeof existingPatients[0] }>();
      for (const m of existingMemberships) {
        const normPc = normalizeDigits((m.physicalFileNumber || "").trim()).replace(/\.0+$/, '');
        const pt = existingPatients.find(p => p.id === m.patientId);
        if (normPc && pt) {
          dbPracticePcMap.set(`${m.practice}:${normPc}`, { mem: m, patient: pt });
        }
      }

      // 3. PC in ANY practice -> Memberships & Patients Map (Cross-practice lookup)
      const dbAllPcMap = new Map<string, Array<{ mem: typeof existingMemberships[0]; patient: typeof existingPatients[0] }>>();
      for (const m of existingMemberships) {
        const normPc = normalizeDigits((m.physicalFileNumber || "").trim()).replace(/\.0+$/, '');
        const pt = existingPatients.find(p => p.id === m.patientId);
        if (normPc && pt) {
          const list = dbAllPcMap.get(normPc) || [];
          list.push({ mem: m, patient: pt });
          dbAllPcMap.set(normPc, list);
        }
      }

      // 4. Name -> Patients Map
      const dbNameMap = new Map<string, typeof existingPatients[0][]>();
      for (const p of existingPatients) {
        const normName = normalizePersianChars(normalizeDigits(p.name.trim()));
        if (normName) {
          const list = dbNameMap.get(normName) || [];
          list.push(p);
          dbNameMap.set(normName, list);
        }
      }

      const batchId = `imp-batch-${Date.now()}`;
      const todayStr = toStandardJalaliDbDate(new Date().toLocaleDateString('fa-IR')) || '1405-01-01';

      const stagingRecords: Array<typeof excelImportRecords.$inferInsert> = [];

      let validCount = 0;
      let missingNameCount = 0;
      let missingPcCount = 0;
      let invalidPhoneCount = 0;
      let duplicateCount = 0;
      let pcConflictCount = 0;

      // Temporary maps to track in-file duplicates across rows
      const filePhoneMap = new Map<string, { rowNumber: number; recordId: string; targetPatientId: string | null }>(); // phone -> first row details
      const filePracticePcMap = new Map<string, number>(); // practice:pc -> first row

      let rowIndex = 0;
      worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        rowIndex++;

        // Helper to extract string text from Cell regardless of cell type (text, number, formula object)
        const getCellString = (cellIndex: number): string => {
          const cell = row.getCell(cellIndex);
          if (cell.value === null || cell.value === undefined) return '';
          if (typeof cell.value === 'object') {
            if ('result' in cell.value && cell.value.result !== undefined && cell.value.result !== null) {
              return String(cell.value.result).trim();
            }
            if ('text' in cell.value && cell.value.text) {
              return String(cell.value.text).trim();
            }
          }
          return String(cell.value).trim();
        };

        // Get raw values strictly by cell position: Cell 1 (A) = PC, Cell 2 (B) = Name, Cell 3 (C) = PN
        const rawCellA = getCellString(1);
        const rawCellB = getCellString(2);
        const rawCellC = getCellString(3);

        // Header detection heuristic for Row 1
        if (rowNumber === 1) {
          const lowerB = rawCellB.toLowerCase();
          const lowerA = rawCellA.toLowerCase();
          if (
            lowerB.includes('name') || lowerB.includes('نام') || lowerB.includes('بیمار') ||
            lowerA.includes('pc') || lowerA.includes('پرونده')
          ) {
            // Skip Header row
            return;
          }
        }

        const rawPc = rawCellA;
        const rawName = rawCellB;
        const rawPhone = rawCellC;

        const normalizedPc = normalizeDigits(rawPc).replace(/\.0+$/, '').trim();
        const nameVal = validatePersianName(rawName, 'نام بیمار');
        const normalizedName = nameVal.normalized || normalizePersianChars(normalizeDigits(rawName));
        const phoneVal = validateIranianMobile(rawPhone);
        const normalizedPhone = phoneVal.normalized;

        const issues: string[] = [];
        let category: 'ready' | 'missing_name' | 'missing_pc' | 'invalid_phone' | 'duplicate' | 'pc_conflict' = 'ready';
        let duplicateTargetPatientId: string | null = null;
        let duplicateTargetRecordId: string | null = null;
        let duplicateReason: string | null = null;
        let pcConflictReason: string | null = null;

        // Validation 1: Name validation
        if (!nameVal.isValid) {
          issues.push(nameVal.error || 'نام بیمار وارد نشده یا معتبر نیست');
        }

        // Validation 2: PC validation
        if (!normalizedPc) {
          issues.push('شماره پرونده فیزیکی (PC) وارد نشده است');
        }

        // Validation 3: Phone validation
        if (!phoneVal.isValid) {
          issues.push(phoneVal.error || 'شماره همراه نامعتبر یا ناقص است');
        }

        // --- DUPLICATE & MATCH CHECKS (Database & In-File) ---

        // Check 1: Mobile match against DB Patient (Match level: Important)
        if (phoneVal.isValid && normalizedPhone && dbPhoneMap.has(normalizedPhone)) {
          const matched = dbPhoneMap.get(normalizedPhone)!;
          duplicateTargetPatientId = matched.id;
          duplicateReason = `شماره همراه ${normalizedPhone} قبلاً برای بیمار «${matched.name}» (پرونده ${matched.fileNumber}) در سیستم ثبت شده است.`;
        }

        // Check 4: Combined Name + Mobile match in DB
        if (!duplicateReason && normalizedName && normalizedPhone && phoneVal.isValid) {
          const nameMatchedPts = dbNameMap.get(normalizedName);
          if (nameMatchedPts && nameMatchedPts.length > 0) {
            const fullMatch = nameMatchedPts.find(p => normalizeIranianMobile(p.mobile) === normalizedPhone);
            if (fullMatch) {
              duplicateTargetPatientId = fullMatch.id;
              duplicateReason = `نام «${fullMatch.name}» و شماره همراه ${normalizedPhone} با پرونده موجود در سیستم مطابقت دارد.`;
            }
          }
        }

        const recId = `imp-rec-${Date.now()}-${rowNumber}-${Math.floor(Math.random() * 1000)}`;

        // Check 5: Duplicate Mobile within the SAME Excel file
        if (!duplicateReason && phoneVal.isValid && normalizedPhone && filePhoneMap.has(normalizedPhone)) {
          const prev = filePhoneMap.get(normalizedPhone)!;
          duplicateReason = `شماره همراه ${normalizedPhone} در ردیف ${prev.rowNumber} همین فایل اکسل نیز وجود دارد.`;
          duplicateTargetRecordId = prev.recordId;
          if (!duplicateTargetPatientId && prev.targetPatientId) {
            duplicateTargetPatientId = prev.targetPatientId;
          }
        } else if (phoneVal.isValid && normalizedPhone) {
          filePhoneMap.set(normalizedPhone, { rowNumber, recordId: recId, targetPatientId: duplicateTargetPatientId });
        }

        // --- PC CONFLICT CHECKS (Same practice PC collisions) ---
        if (normalizedPc) {
          const practiceLabel = practice === 'dental' ? 'دندانپزشکی' : practice === 'laser' ? 'اپراتور لیزر' : 'زیبایی';
          // Check DB for PC conflict in SAME practice
          if (dbPracticePcMap.has(`${practice}:${normalizedPc}`)) {
            const matchedObj = dbPracticePcMap.get(`${practice}:${normalizedPc}`)!;
            // If PC belongs to a DIFFERENT patient (or duplicateTargetPatientId not set), mark PC Conflict
            if (!duplicateTargetPatientId || duplicateTargetPatientId !== matchedObj.patient.id) {
              pcConflictReason = `شماره پرونده فیزیکی ${normalizedPc} قبلاً در مطب ${practiceLabel} به یک پرونده دیگر («${matchedObj.patient.name}») اختصاص داده شده است.`;
            }
          }

          // Check duplicate PC within the SAME Excel file
          if (!pcConflictReason && filePracticePcMap.has(`${practice}:${normalizedPc}`)) {
            const firstRow = filePracticePcMap.get(`${practice}:${normalizedPc}`)!;
            pcConflictReason = `شماره پرونده ${normalizedPc} در ردیف ${firstRow} همین فایل اکسل تکرار شده است.`;
          } else if (!pcConflictReason) {
            filePracticePcMap.set(`${practice}:${normalizedPc}`, rowNumber);
          }
        }

        // Determine Primary Category
        if (duplicateReason || duplicateTargetPatientId) {
          category = 'duplicate';
          duplicateCount++;
        } else if (pcConflictReason) {
          category = 'pc_conflict';
          issues.push(pcConflictReason);
          pcConflictCount++;
        } else if (!phoneVal.isValid) {
          category = 'invalid_phone';
          invalidPhoneCount++;
        } else if (!nameVal.isValid) {
          category = 'missing_name';
          missingNameCount++;
        } else if (!normalizedPc) {
          category = 'missing_pc';
          missingPcCount++;
        } else {
          category = 'ready';
          validCount++;
        }

        stagingRecords.push({
          id: recId,
          batchId,
          excelRowNumber: rowNumber,
          practice,
          rawPc: rawPc || null,
          rawName: rawName || null,
          rawPhone: rawPhone || null,
          normalizedPc: normalizedPc || null,
          normalizedName: normalizedName || null,
          normalizedPhone: normalizedPhone || null,
          category,
          issues: JSON.stringify(issues),
          duplicateTargetPatientId,
          duplicateTargetRecordId,
          duplicateReason: duplicateReason || pcConflictReason,
          duplicateResolution: 'unresolved',
          importedPatientId: null,
          status: 'staged'
        });
      });

      const totalRecords = stagingRecords.length;

      // DB Transaction to store batch & records atomically
      sqlite.transaction(() => {
        db.insert(excelImportBatches).values({
          id: batchId,
          fileName,
          practice,
          createdAt: todayStr,
          status: 'preview',
          totalRecords,
          validCount,
          missingNameCount,
          missingPcCount,
          invalidPhoneCount,
          duplicateCount,
          pcConflictCount
        }).run();

        if (stagingRecords.length > 0) {
          for (const rec of stagingRecords) {
            db.insert(excelImportRecords).values(rec).run();
          }
        }
      })();

      const createdBatch = db.select().from(excelImportBatches).where(eq(excelImportBatches.id, batchId)).get();

      return reply.status(201).send({
        success: true,
        data: {
          batch: createdBatch,
          summary: {
            totalRecords,
            validCount,
            missingNameCount,
            missingPcCount,
            invalidPhoneCount,
            duplicateCount,
            pcConflictCount
          }
        }
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در بارگذاری و پردازش فایل Excel' }
      });
    }
  });

  // PATCH /api/import/records/:id - Update staging record fields (manually fix name/phone/PC)
  fastify.patch('/records/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const record = db.select().from(excelImportRecords).where(eq(excelImportRecords.id, id)).get();

      if (!record) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'رکورد مورد نظر یافت نشد' }
        });
      }

      const body = request.body as { rawPc?: string; rawName?: string; rawPhone?: string };

      const newRawPc = body.rawPc !== undefined ? body.rawPc : record.rawPc || '';
      const newRawName = body.rawName !== undefined ? body.rawName : record.rawName || '';
      const newRawPhone = body.rawPhone !== undefined ? body.rawPhone : record.rawPhone || '';

      const normalizedPc = normalizeDigits(newRawPc).replace(/\.0+$/, '').trim();
      const normalizedName = validatePersianName(newRawName).normalized || normalizePersianChars(normalizeDigits(newRawName));
      const normalizedPhone = normalizeDigits(newRawPhone);

      const issues: string[] = [];

      const nameVal = validatePersianName(newRawName, 'نام بیمار');
      if (!nameVal.isValid) issues.push(nameVal.error || 'نام بیمار وارد نشده یا معتبر نیست');

      if (!normalizedPc) issues.push('شماره پرونده فیزیکی (PC) وارد نشده است');

      const phoneVal = validateIranianMobile(newRawPhone);
      if (!phoneVal.isValid) issues.push(phoneVal.error || 'شماره همراه نامعتبر یا ناقص است');

      let category: 'ready' | 'missing_name' | 'missing_pc' | 'invalid_phone' | 'duplicate' | 'pc_conflict' = 'ready';
let duplicateTargetPatientId: string | null = null;
let duplicateTargetRecordId: string | null = null; // unchanged during edit
let duplicateReason: string | null = null;

// Duplicate detection using existing DB records
const existingPatients = db.select().from(patients).all();
const existingMemberships = db.select().from(patientPracticeMemberships).all();

// Build lookup maps
const dbPhoneMap = new Map<string, typeof existingPatients[0]>();
for (const p of existingPatients) {
  const normMob = normalizeIranianMobile(p.mobile);
  if (normMob) dbPhoneMap.set(normMob, p);
}
const dbNameMap = new Map<string, typeof existingPatients[0][]>();
for (const p of existingPatients) {
  const normName = normalizePersianChars(normalizeDigits(p.name.trim()));
  if (normName) {
    const list = dbNameMap.get(normName) || [];
    list.push(p);
    dbNameMap.set(normName, list);
  }
}

// Phone duplicate check
if (phoneVal.isValid && normalizedPhone && dbPhoneMap.has(normalizedPhone)) {
  const matched = dbPhoneMap.get(normalizedPhone)!;
  duplicateTargetPatientId = matched.id;
  duplicateReason = `شماره همراه ${normalizedPhone} قبلاً برای بیمار «${matched.name}» (پرونده ${matched.fileNumber}) در سیستم ثبت شده است.`;
}

// Name + phone duplicate check
if (!duplicateReason && normalizedName && normalizedPhone && phoneVal.isValid) {
  const nameMatched = dbNameMap.get(normalizedName);
  if (nameMatched && nameMatched.length > 0) {
    const fullMatch = nameMatched.find(p => normalizeIranianMobile(p.mobile) === normalizedPhone);
    if (fullMatch) {
      duplicateTargetPatientId = fullMatch.id;
      duplicateReason = `نام «${fullMatch.name}» و شماره همراه ${normalizedPhone} با پرونده موجود در سیستم مطابقت دارد.`;
    }
  }
}

// PC conflict check (same practice)
let pcConflictReason: string | null = null;
if (normalizedPc) {
  const practiceLabel = record.practice === 'dental' ? 'دندانپزشکی' : record.practice === 'laser' ? 'اپراتور لیزر' : 'زیبایی';
  const existingPcMem = existingMemberships.find(m =>
    m.practice === record.practice &&
    normalizeDigits((m.physicalFileNumber || "").trim()).replace(/\\.0+$/, '') === normalizedPc
  );
  if (existingPcMem && (!duplicateTargetPatientId || duplicateTargetPatientId !== existingPcMem.patientId)) {
    pcConflictReason = `شماره پرونده فیزیکی ${normalizedPc} قبلاً در مطب ${practiceLabel} به یک پرونده دیگر اختصاص داده شده است.`;
  }
}

// Determine final category
if (duplicateReason) {
  category = 'duplicate';
} else if (pcConflictReason) {
  category = 'pc_conflict';
  issues.push(pcConflictReason);
} else if (!phoneVal.isValid) {
  category = 'invalid_phone';
} else if (!nameVal.isValid) {
  category = 'missing_name';
} else if (!normalizedPc) {
  category = 'missing_pc';
} else {
  category = 'ready';
}

      db.update(excelImportRecords)
        .set({
          rawPc: newRawPc,
          rawName: newRawName,
          rawPhone: newRawPhone,
          normalizedPc,
          normalizedName,
          normalizedPhone,
          category,
          issues: JSON.stringify(issues),
          duplicateTargetPatientId,
          duplicateTargetRecordId: record.duplicateTargetRecordId,
          duplicateReason: duplicateReason || pcConflictReason,
          duplicateResolution: record.duplicateResolution
        })
        .where(eq(excelImportRecords.id, id))
        .run();

      const updated = db.select().from(excelImportRecords).where(eq(excelImportRecords.id, id)).get();

      return reply.send({
        success: true,
        data: {
          ...updated,
          issues: JSON.parse(updated?.issues || '[]')
        }
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در ویرایش رکورد' }
      });
    }
  });

  // POST /api/import/records/:id/resolve-duplicate - Resolve duplicate decision
  fastify.post('/records/:id/resolve-duplicate', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const { resolution, targetPatientId } = request.body as {
        resolution: 'merged_same_person' | 'separate_different_person' | 'ignored';
        targetPatientId?: string;
      };

      const record = db.select().from(excelImportRecords).where(eq(excelImportRecords.id, id)).get();
      if (!record) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'رکورد مورد نظر یافت نشد' }
        });
      }

      let newCategory = record.category;
      let finalTargetPatientId = targetPatientId || record.duplicateTargetPatientId;
      if (!finalTargetPatientId && record.normalizedPhone) {
        const dbPt = db.select().from(patients).where(eq(patients.mobile, record.normalizedPhone)).get();
        if (dbPt) {
          finalTargetPatientId = dbPt.id;
        }
      }

      if (resolution === 'separate_different_person') {
        // Re-evaluate if valid
        const nameVal = validatePersianName(record.rawName);
        const phoneVal = validateIranianMobile(record.rawPhone);

        const existingPcMem = record.normalizedPc ? db.select()
          .from(patientPracticeMemberships)
          .where(and(
            eq(patientPracticeMemberships.practice, record.practice),
            eq(patientPracticeMemberships.physicalFileNumber, record.normalizedPc)
          ))
          .get() : null;

        if (existingPcMem) {
          newCategory = 'pc_conflict';
        } else if (!phoneVal.isValid) {
          newCategory = 'invalid_phone';
        } else if (!nameVal.isValid) {
          newCategory = 'missing_name';
        } else if (!record.normalizedPc) {
          newCategory = 'missing_pc';
        } else {
          newCategory = 'ready';
        }
      } else if (resolution === 'merged_same_person') {
        // Re-evaluate if valid for merge
        const nameVal = validatePersianName(record.rawName);
        const phoneVal = validateIranianMobile(record.rawPhone);

        const existingPcMem = record.normalizedPc ? db.select()
          .from(patientPracticeMemberships)
          .where(and(
            eq(patientPracticeMemberships.practice, record.practice),
            eq(patientPracticeMemberships.physicalFileNumber, record.normalizedPc)
          ))
          .get() : null;

        // PC conflict ONLY if this PC in this practice belongs to ANOTHER patient (not the merge target)
        if (existingPcMem && finalTargetPatientId && existingPcMem.patientId !== finalTargetPatientId) {
          newCategory = 'pc_conflict';
        } else if (!phoneVal.isValid) {
          newCategory = 'invalid_phone';
        } else if (!nameVal.isValid) {
          newCategory = 'missing_name';
        } else if (!record.normalizedPc) {
          newCategory = 'missing_pc';
        } else {
          newCategory = 'ready';
        }
      }

      db.update(excelImportRecords)
        .set({
          duplicateResolution: resolution,
          duplicateTargetPatientId: finalTargetPatientId || null,
          category: newCategory
        })
        .where(eq(excelImportRecords.id, id))
        .run();

      const updated = db.select().from(excelImportRecords).where(eq(excelImportRecords.id, id)).get();
      return reply.send({
        success: true,
        data: {
          ...updated,
          issues: JSON.parse(updated?.issues || '[]')
        }
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در ثبت تصمیم تکرار' }
      });
    }
  });

  // POST /api/import/batches/:id/commit - Final commit of valid records to patients DB
  fastify.post('/batches/:id/commit', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const batch = db.select().from(excelImportBatches).where(eq(excelImportBatches.id, id)).get();

      if (!batch) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'دسته بارگذاری یافت نشد' }
        });
      }

      if (batch.status === 'committed') {
        return reply.status(400).send({
          success: false,
          error: { code: 'ALREADY_COMMITTED', message: 'این بارگذاری قبلاً تأیید و وارد سیستم شده است' }
        });
      }

      const records = db.select().from(excelImportRecords).where(eq(excelImportRecords.batchId, id)).all();
      const todayStr = toStandardJalaliDbDate(new Date().toLocaleDateString('fa-IR')) || '1405-01-01';

      let importedPatientsCount = 0;
      let updatedMembershipsCount = 0;

      // ATOMIC TRANSACTION FOR MAIN DB COMMIT
      sqlite.transaction(() => {
        const committedRecordPatientMap = new Map<string, string>(); // recordId -> patientId

        for (const r of records) {
          if (r.status === 'committed') {
            if (r.importedPatientId) {
              committedRecordPatientMap.set(r.id, r.importedPatientId);
            }
            continue;
          }

          // Resolve target patient ID for merged records
          let targetPtId = r.duplicateTargetPatientId;
          if (!targetPtId && r.duplicateTargetRecordId && committedRecordPatientMap.has(r.duplicateTargetRecordId)) {
            targetPtId = committedRecordPatientMap.get(r.duplicateTargetRecordId)!;
          }
          if (!targetPtId && r.duplicateResolution === 'merged_same_person' && r.normalizedPhone) {
            const dbPt = db.select().from(patients).where(eq(patients.mobile, r.normalizedPhone)).get();
            if (dbPt) {
              targetPtId = dbPt.id;
            }
          }

          // Commit only valid ready records OR resolved duplicates
          const isReady = r.category === 'ready';
          const isResolvedMerged = r.duplicateResolution === 'merged_same_person' && Boolean(targetPtId);
          const isResolvedSeparate = (r.duplicateResolution === 'separate_different_person' || isReady) && !isResolvedMerged;

          if (isResolvedMerged) {
            // Option 1: Merged Same Person -> Add new Practice Membership to existing Patient ID
            const finalPtId = targetPtId!;
            const physicalNum = r.normalizedPc || getNextPhysicalFileNumber(r.practice as 'aesthetic' | 'dental');

            // Check if (practice + physicalFileNumber) ALREADY exists in DB
            const existingMemForPc = db.select()
              .from(patientPracticeMemberships)
              .where(and(
                eq(patientPracticeMemberships.practice, r.practice),
                eq(patientPracticeMemberships.physicalFileNumber, physicalNum)
              ))
              .get();

            if (existingMemForPc) {
              if (existingMemForPc.patientId === finalPtId) {
                // Same patient already has this practice membership with this PC
                db.update(excelImportRecords)
                  .set({ status: 'committed', importedPatientId: finalPtId })
                  .where(eq(excelImportRecords.id, r.id))
                  .run();
                committedRecordPatientMap.set(r.id, finalPtId);
                updatedMembershipsCount++;
              } else {
                // Conflict! This PC in this practice belongs to ANOTHER patient!
                // Do NOT insert! Flag record as pc_conflict so backend does not crash with 500 error.
                let issuesList: string[] = [];
                try { issuesList = JSON.parse(r.issues || '[]'); } catch { issuesList = []; }
                const practiceLabel = r.practice === 'dental' ? 'دندانپزشکی' : r.practice === 'laser' ? 'اپراتور لیزر' : 'زیبایی';
                issuesList.push(`تعارض شماره پرونده: شماره ${physicalNum} قبلاً در مطب ${practiceLabel} به بیمار دیگری اختصاص یافته است.`);

                db.update(excelImportRecords)
                  .set({
                    category: 'pc_conflict',
                    issues: JSON.stringify(issuesList),
                    duplicateReason: `شماره پرونده فیزیکی ${physicalNum} قبلاً به بیمار دیگری اختصاص یافته است.`
                  })
                  .where(eq(excelImportRecords.id, r.id))
                  .run();
              }
            } else {
              // Check if finalPtId already has a membership in r.practice under a different PC
              const existingMemForPt = db.select()
                .from(patientPracticeMemberships)
                .where(and(
                  eq(patientPracticeMemberships.patientId, finalPtId),
                  eq(patientPracticeMemberships.practice, r.practice)
                ))
                .get();

              if (!existingMemForPt) {
                db.insert(patientPracticeMemberships)
                  .values({
                    patientId: finalPtId,
                    practice: r.practice,
                    physicalFileNumber: physicalNum,
                    joinedAt: todayStr
                  })
                  .run();
                updatedMembershipsCount++;
              } else if (!existingMemForPt.physicalFileNumber && physicalNum) {
                db.update(patientPracticeMemberships)
                  .set({ physicalFileNumber: physicalNum })
                  .where(and(
                    eq(patientPracticeMemberships.patientId, finalPtId),
                    eq(patientPracticeMemberships.practice, r.practice)
                  ))
                  .run();
              }

              db.update(excelImportRecords)
                .set({ status: 'committed', importedPatientId: finalPtId })
                .where(eq(excelImportRecords.id, r.id))
                .run();
              committedRecordPatientMap.set(r.id, finalPtId);
            }

          } else if (isResolvedSeparate) {
            const physicalNum = r.normalizedPc || getNextPhysicalFileNumber(r.practice as 'aesthetic' | 'dental');

            // Check if (practice + physicalFileNumber) ALREADY exists in DB
            const existingMemForPc = db.select()
              .from(patientPracticeMemberships)
              .where(and(
                eq(patientPracticeMemberships.practice, r.practice),
                eq(patientPracticeMemberships.physicalFileNumber, physicalNum)
              ))
              .get();

            if (existingMemForPc) {
              // Conflict! This PC in this practice belongs to ANOTHER patient!
              // Do NOT insert! Flag record as pc_conflict so backend does not crash with 500 error.
              let issuesList: string[] = [];
              try { issuesList = JSON.parse(r.issues || '[]'); } catch { issuesList = []; }
              const practiceLabel = r.practice === 'dental' ? 'دندانپزشکی' : r.practice === 'laser' ? 'اپراتور لیزر' : 'زیبایی';
              issuesList.push(`تعارض شماره پرونده: شماره ${physicalNum} قبلاً در مطب ${practiceLabel} به بیمار دیگری اختصاص یافته است.`);

              db.update(excelImportRecords)
                .set({
                  category: 'pc_conflict',
                  issues: JSON.stringify(issuesList),
                  duplicateReason: `شماره پرونده فیزیکی ${physicalNum} قبلاً به بیمار دیگری اختصاص یافته است.`
                })
                .where(eq(excelImportRecords.id, r.id))
                .run();
            } else {
              // Option 2: Create new Patient record with profileStatus = 'completed'
              const newPatientId = `pat-${Date.now()}-${r.excelRowNumber}`;
              const globalFileNum = getNextGlobalFileNumber();
              const phone = r.normalizedPhone || '09120000000';
              const name = r.normalizedName || r.rawName || 'بیمار جدید';

              // Insert into patients table
              db.insert(patients)
                .values({
                  id: newPatientId,
                  fileNumber: globalFileNum,
                  nationalId: null,
                  name,
                  mobile: phone,
                  gender: null,
                  birthDate: null,
                  primaryPractice: r.practice,
                  allergies: '[]',
                  medicalNotes: null,
                  emergencyContact: null,
                  profileStatus: 'completed',
                  username: phone,
                  password: `cl-${Math.floor(100000 + Math.random() * 900000)}`,
                  createdAt: todayStr
                })
                .run();

              // Insert Practice Membership
              db.insert(patientPracticeMemberships)
                .values({
                  patientId: newPatientId,
                  practice: r.practice,
                  physicalFileNumber: physicalNum,
                  joinedAt: todayStr
                })
                .run();

              db.update(excelImportRecords)
                .set({ status: 'committed', importedPatientId: newPatientId })
                .where(eq(excelImportRecords.id, r.id))
                .run();
              committedRecordPatientMap.set(r.id, newPatientId);

              importedPatientsCount++;
            }
          }
        }

        // Check if all records in batch are committed
        const remainingStaged = db.select().from(excelImportRecords).where(and(eq(excelImportRecords.batchId, id), eq(excelImportRecords.status, 'staged'))).all();
        const batchStatus = remainingStaged.length === 0 ? 'committed' : 'partial';

        // Update batch status
        db.update(excelImportBatches)
          .set({ status: batchStatus })
          .where(eq(excelImportBatches.id, id))
          .run();
      })();

      let message = `${importedPatientsCount} بیمار جدید با موفقیت وارد سیستم شدند.`;
      if (importedPatientsCount > 0 && updatedMembershipsCount > 0) {
        message = `${importedPatientsCount} پرونده جدید و ${updatedMembershipsCount} عضویت مطب ادغام‌شده با موفقیت ثبت شدند.`;
      } else if (updatedMembershipsCount > 0) {
        message = `${updatedMembershipsCount} عضویت مطب برای پرونده‌های موجود با موفقیت ادغام و ثبت شدند.`;
      }

      return reply.send({
        success: true,
        data: {
          importedPatientsCount,
          updatedMembershipsCount,
          message
        }
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در ثبت نهایی رکوردهای Excel' }
      });
    }
  });

  // DELETE /api/import/batches/:id - Discard batch
  fastify.delete('/batches/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      db.delete(excelImportBatches).where(eq(excelImportBatches.id, id)).run();

      return reply.send({
        success: true,
        data: { id },
        message: 'دسته‌بندی اکسل با موفقیت حذف گردید'
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در حذف دسته‌بندی' }
      });
    }
  });

  function formatTargetPatientIssue(
    target: { name: string; fileNumber?: string | null; primaryPractice?: string | null },
    targetMems: { practice: string; physicalFileNumber?: string | null }[]
  ): string {
    const practiceMap: Record<string, string> = {
      aesthetic: 'زیبایی',
      dental: 'دندانپزشکی',
      laser: 'لیزر'
    };

    const memsWithFile = (targetMems || []).filter(m => m.physicalFileNumber);

    if (memsWithFile.length > 0) {
      const memDescs = memsWithFile.map(m => {
        const pName = practiceMap[m.practice] || m.practice;
        return `شماره پرونده ${m.physicalFileNumber} مطب ${pName}`;
      });
      return `مشکوک به تکراری با پرونده ${target.name} (${memDescs.join(' / ')})`;
    }

    if (targetMems && targetMems.length > 0) {
      const memDescs = targetMems.map(m => {
        const pName = practiceMap[m.practice] || m.practice;
        return m.physicalFileNumber ? `شماره پرونده ${m.physicalFileNumber} مطب ${pName}` : `مطب ${pName}`;
      });
      const fallbackNum = target.fileNumber ? `شماره پرونده ${target.fileNumber} ` : '';
      return `مشکوک به تکراری با پرونده ${target.name} (${fallbackNum}${memDescs.join(' / ')})`;
    }

    const pName = target.primaryPractice ? (practiceMap[target.primaryPractice] || target.primaryPractice) : 'عمومی';
    const numStr = target.fileNumber ? `شماره پرونده ${target.fileNumber} ` : '';
    return `مشکوک به تکراری با پرونده ${target.name} (${numStr}مطب ${pName})`;
  }

  // GET /api/import/faulty-records - Get all uncommitted faulty records across all files
  fastify.get('/faulty-records', async (request, reply) => {
    try {
      const records = db.select()
        .from(excelImportRecords)
        .where(and(
          eq(excelImportRecords.status, 'staged'),
          ne(excelImportRecords.category, 'ready')
        ))
        .all();

      const batches = new Map(db.select().from(excelImportBatches).all().map(b => [b.id, b]));
      const allPatients = db.select().from(patients).where(eq(patients.isDeleted, false)).all();
      const allPatientsMap = new Map(allPatients.map(p => [p.id, p]));
      const allMemberships = db.select().from(patientPracticeMemberships).all();
      const membershipsByPatientId = new Map<string, typeof allMemberships>();
      for (const m of allMemberships) {
        if (!membershipsByPatientId.has(m.patientId)) membershipsByPatientId.set(m.patientId, []);
        membershipsByPatientId.get(m.patientId)!.push(m);
      }

      const phoneToPatientMap = new Map<string, typeof allPatients[0]>();
      for (const pt of allPatients) {
        const normMob = normalizeIranianMobile(pt.mobile);
        if (normMob) phoneToPatientMap.set(normMob, pt);
      }

      const formatted = records.map(r => {
        let issuesList: string[] = [];
        try {
          issuesList = JSON.parse(r.issues || '[]');
        } catch {
          issuesList = [];
        }

        const batch = batches.get(r.batchId);
        let matchedPatient = null;
        const targetPtId = r.duplicateTargetPatientId || (r.normalizedPhone ? phoneToPatientMap.get(r.normalizedPhone)?.id : null);
        if (targetPtId && allPatientsMap.has(targetPtId)) {
          const pt = allPatientsMap.get(targetPtId)!;
          const pMems = membershipsByPatientId.get(pt.id) || [];
          matchedPatient = {
            id: pt.id,
            name: pt.name,
            mobile: pt.mobile,
            fileNumber: pt.fileNumber,
            memberships: pMems
          };
          if (r.category === 'duplicate') {
            issuesList = issuesList.filter(iss => !iss.includes('مشکوک به تکراری'));
            issuesList.unshift(formatTargetPatientIssue(pt, pMems));
          }
        }

        return {
          ...r,
          batchFileName: batch?.fileName || 'فایل اکسل',
          issues: issuesList,
          matchedPatient
        };
      });

      // --- DUPLICATE SCAN ACROSS ALL ACTIVE PATIENTS IN DATABASE ---
      const resolvedPairsSet = new Set<string>();
      try {
        const resolvedRows = sqlite.prepare(`SELECT patient_id_a, patient_id_b FROM resolved_patient_duplicates`).all() as { patient_id_a: string; patient_id_b: string }[];
        for (const row of resolvedRows) {
          const key = row.patient_id_a < row.patient_id_b ? `${row.patient_id_a}:::${row.patient_id_b}` : `${row.patient_id_b}:::${row.patient_id_a}`;
          resolvedPairsSet.add(key);
        }
      } catch (err) {
        // Table might not exist yet, handled by ensureImportTablesExist()
      }

      const makePairKey = (id1: string, id2: string) => id1 < id2 ? `${id1}:::${id2}` : `${id2}:::${id1}`;
      const dbPairsMap = new Map<string, {
        target: typeof allPatients[0];
        dup: typeof allPatients[0];
        reason: string;
        priority: number;
      }>();

      // 1. Group active patients by normalized mobile
      const patientsByMobile = new Map<string, typeof allPatients>();
      for (const pt of allPatients) {
        const normMob = normalizeIranianMobile(pt.mobile);
        if (normMob && normMob.length >= 10) {
          if (!patientsByMobile.has(normMob)) patientsByMobile.set(normMob, []);
          patientsByMobile.get(normMob)!.push(pt);
        }
      }

      for (const [phone, list] of patientsByMobile.entries()) {
        if (list.length > 1) {
          list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '') || a.id.localeCompare(b.id));
          const target = list[0];
          for (let i = 1; i < list.length; i++) {
            const dup = list[i];
            const pairKey = makePairKey(target.id, dup.id);
            if (resolvedPairsSet.has(pairKey)) continue;

            const isSameName = normalizePersianChars(target.name).trim() === normalizePersianChars(dup.name).trim();
            dbPairsMap.set(pairKey, {
              target,
              dup,
              priority: isSameName ? 1 : 2,
              reason: isSameName
                ? 'نام و شماره همراه کاملاً یکسان است'
                : `شماره همراه یکسان است اما نام در دو پرونده متفاوت ثبت شده (${target.name} در برابر ${dup.name})`
            });
          }
        }
      }

      // 2. Group active patients by normalized name
      const patientsByName = new Map<string, typeof allPatients>();
      for (const pt of allPatients) {
        const normNm = normalizePersianChars(pt.name).trim();
        if (normNm && normNm.length >= 3) {
          if (!patientsByName.has(normNm)) patientsByName.set(normNm, []);
          patientsByName.get(normNm)!.push(pt);
        }
      }

      for (const [name, list] of patientsByName.entries()) {
        if (list.length > 1) {
          list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '') || a.id.localeCompare(b.id));
          const target = list[0];
          for (let i = 1; i < list.length; i++) {
            const dup = list[i];
            const pairKey = makePairKey(target.id, dup.id);
            if (resolvedPairsSet.has(pairKey) || dbPairsMap.has(pairKey)) continue;

            dbPairsMap.set(pairKey, {
              target,
              dup,
              priority: 3,
              reason: `نام بیمار یکسان است اما شماره همراه متفاوت است (${target.mobile} در برابر ${dup.mobile})`
            });
          }
        }
      }

      // Convert dbPairsMap to ImportRecord formatted objects
      const dbDuplicatesList = Array.from(dbPairsMap.values()).map(pair => {
        const { target, dup, reason } = pair;
        const targetMems = membershipsByPatientId.get(target.id) || [];
        const dupMems = membershipsByPatientId.get(dup.id) || [];
        const dupPhysicalFile = dupMems.find(m => m.physicalFileNumber)?.physicalFileNumber || dup.fileNumber || null;

        return {
          id: `pat-dup-${dup.id}`,
          batchId: 'db-duplicates',
          batchFileName: 'پایگاه داده بیماران',
          excelRowNumber: 0,
          practice: dup.primaryPractice || 'aesthetic',
          rawPc: dupPhysicalFile,
          rawName: dup.name,
          rawPhone: dup.mobile,
          normalizedPc: dupPhysicalFile,
          normalizedName: dup.name,
          normalizedPhone: dup.mobile,
          category: 'duplicate',
          issues: [formatTargetPatientIssue(target, targetMems)],
          duplicateTargetPatientId: target.id,
          duplicateTargetRecordId: null,
          duplicateReason: reason,
          duplicateResolution: 'unresolved',
          importedPatientId: null,
          status: 'staged',
          matchedPatient: {
            id: target.id,
            name: target.name,
            mobile: target.mobile,
            fileNumber: target.fileNumber,
            memberships: targetMems
          }
        };
      });

      return reply.send({
        success: true,
        data: [...formatted, ...dbDuplicatesList]
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در دریافت لیست پرونده‌های دارای خطا' }
      });
    }
  });

  // POST /api/import/faulty-records/:id/fix-and-commit - Directly fix, validate and insert into patients table
  fastify.post('/faulty-records/:id/fix-and-commit', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const body = request.body as {
        rawPc?: string;
        rawName?: string;
        rawPhone?: string;
        practice?: 'aesthetic' | 'dental' | 'laser';
      };

      if (id.startsWith('pat-dup-')) {
        const patientId = id.replace('pat-dup-', '');
        const existingPt = db.select().from(patients).where(eq(patients.id, patientId)).get();
        if (!existingPt) {
          return reply.status(404).send({
            success: false,
            error: { code: 'NOT_FOUND', message: 'پرونده بیمار مورد نظر یافت نشد' }
          });
        }

        const rawName = (body.rawName !== undefined ? body.rawName : existingPt.name).trim();
        const rawPhone = (body.rawPhone !== undefined ? body.rawPhone : existingPt.mobile).trim();
        const rawPc = body.rawPc !== undefined ? body.rawPc.trim() : null;
        const practice = (body.practice || existingPt.primaryPractice || 'aesthetic') as 'aesthetic' | 'dental' | 'laser';

        const nameVal = validatePersianName(rawName);
        if (!nameVal.isValid) {
          return reply.status(400).send({
            success: false,
            error: { code: 'INVALID_NAME', message: nameVal.error || 'نام بیمار الزامی و باید معتبر باشد' }
          });
        }

        const phoneVal = validateIranianMobile(rawPhone);
        if (!phoneVal.isValid) {
          return reply.status(400).send({
            success: false,
            error: { code: 'INVALID_PHONE', message: phoneVal.error || 'شماره موبایل باید ۱۱ رقم و با 09 شروع شود' }
          });
        }

        const normPc = rawPc ? normalizeDigits(rawPc).trim() : null;

        sqlite.transaction(() => {
          db.update(patients)
            .set({
              name: nameVal.normalized,
              mobile: phoneVal.normalized,
              primaryPractice: practice
            })
            .where(eq(patients.id, patientId))
            .run();

          if (normPc !== null) {
            const existingMem = db.select()
              .from(patientPracticeMemberships)
              .where(and(
                eq(patientPracticeMemberships.patientId, patientId),
                eq(patientPracticeMemberships.practice, practice)
              ))
              .get();

            if (existingMem) {
              db.update(patientPracticeMemberships)
                .set({ physicalFileNumber: normPc || null })
                .where(and(
                  eq(patientPracticeMemberships.patientId, patientId),
                  eq(patientPracticeMemberships.practice, practice)
                ))
                .run();
            } else {
              const todayStr = toStandardJalaliDbDate(new Date().toLocaleDateString('fa-IR'));
              db.insert(patientPracticeMemberships).values({
                patientId,
                practice,
                physicalFileNumber: normPc || null,
                joinedAt: todayStr
              }).run();
            }
          }
        })();

        return reply.send({
          success: true,
          data: { patientId },
          message: 'پرونده بیمار با موفقیت ویرایش شد.'
        });
      }

      const record = db.select().from(excelImportRecords).where(eq(excelImportRecords.id, id)).get();
      if (!record) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'رکورد مورد نظر یافت نشد' }
        });
      }

      const rawName = (body.rawName !== undefined ? body.rawName : (record.rawName || '')).trim();
      const rawPhone = (body.rawPhone !== undefined ? body.rawPhone : (record.rawPhone || '')).trim();
      const rawPc = (body.rawPc !== undefined ? body.rawPc : (record.rawPc || '')).trim();
      const practice = (body.practice || record.practice) as 'aesthetic' | 'dental' | 'laser';

      // Validation
      const nameVal = validatePersianName(rawName);
      if (!nameVal.isValid) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_NAME', message: nameVal.error || 'نام بیمار الزامی و باید معتبر باشد' }
        });
      }

      const phoneVal = validateIranianMobile(rawPhone);
      if (!phoneVal.isValid) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_PHONE', message: phoneVal.error || 'شماره موبایل باید ۱۱ رقم و با 09 شروع شود' }
        });
      }

      const normPc = rawPc ? normalizeDigits(rawPc).trim() : null;

      // Check PC uniqueness within the selected practice
      if (normPc) {
        const existingMem = db.select()
          .from(patientPracticeMemberships)
          .where(and(
            eq(patientPracticeMemberships.practice, practice),
            eq(patientPracticeMemberships.physicalFileNumber, normPc)
          ))
          .get();

        if (existingMem) {
          return reply.status(400).send({
            success: false,
            error: { code: 'PC_CONFLICT', message: `شماره پرونده فیزیکی ${normPc} در مطب قبلاً به بیمار دیگری اختصاص یافته است.` }
          });
        }
      }

      // Check if patient with this mobile already exists
      const existingPt = db.select().from(patients).where(eq(patients.mobile, phoneVal.normalized)).get();

      let createdOrUpdatedPatientId = '';
      const todayStr = toStandardJalaliDbDate(new Date().toLocaleDateString('fa-IR'));

      sqlite.transaction(() => {
        if (existingPt) {
          // Add/update practice membership to existing patient
          createdOrUpdatedPatientId = existingPt.id;
          const existingMem = db.select()
            .from(patientPracticeMemberships)
            .where(and(
              eq(patientPracticeMemberships.patientId, existingPt.id),
              eq(patientPracticeMemberships.practice, practice)
            ))
            .get();

          if (existingMem) {
            db.update(patientPracticeMemberships)
              .set({ physicalFileNumber: normPc || existingMem.physicalFileNumber })
              .where(and(
                eq(patientPracticeMemberships.patientId, existingPt.id),
                eq(patientPracticeMemberships.practice, practice)
              ))
              .run();
          } else {
            db.insert(patientPracticeMemberships).values({
              patientId: existingPt.id,
              practice,
              physicalFileNumber: normPc || null,
              joinedAt: todayStr
            }).run();
          }

          // Also update name
          db.update(patients)
            .set({ name: nameVal.normalized })
            .where(eq(patients.id, existingPt.id))
            .run();
        } else {
          // Create new patient
          const newPtId = `pat-${Date.now()}`;
          createdOrUpdatedPatientId = newPtId;
          const globalFileNum = getNextGlobalFileNumber();

          db.insert(patients).values({
            id: newPtId,
            fileNumber: globalFileNum,
            name: nameVal.normalized,
            mobile: phoneVal.normalized,
            gender: 'female',
            primaryPractice: practice,
            profileStatus: 'completed',
            createdAt: todayStr
          }).run();

          db.insert(patientPracticeMemberships).values({
            patientId: newPtId,
            practice,
            physicalFileNumber: normPc || null,
            joinedAt: todayStr
          }).run();
        }

        // Mark import record committed and resolved
        db.update(excelImportRecords)
          .set({
            status: 'committed',
            category: 'ready',
            rawName,
            rawPhone,
            rawPc,
            normalizedName: nameVal.normalized,
            normalizedPhone: phoneVal.normalized,
            normalizedPc: normPc,
            importedPatientId: createdOrUpdatedPatientId
          })
          .where(eq(excelImportRecords.id, id))
          .run();
      })();

      return reply.send({
        success: true,
        data: {
          patientId: createdOrUpdatedPatientId
        },
        message: 'پرونده بیمار با موفقیت اصلاح و مستقیماً در دیتابیس ثبت گردید.'
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در ثبت مستقیم پرونده بیمار' }
      });
    }
  });

  // POST /api/import/faulty-records/:id/resolve-and-commit - Resolve duplicate and commit directly
  fastify.post('/faulty-records/:id/resolve-and-commit', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const { resolution, targetPatientId } = request.body as {
        resolution: 'merged_same_person' | 'separate_different_person';
        targetPatientId?: string;
      };

      if (id.startsWith('pat-dup-')) {
        const secondaryId = id.replace('pat-dup-', '');
        const primaryId = targetPatientId;
        if (!primaryId) {
          return reply.status(400).send({
            success: false,
            error: { code: 'INVALID_REQUEST', message: 'شناسه بیمار اصلی برای ادغام مشخص نیست' }
          });
        }

        if (resolution === 'merged_same_person') {
          mergeTwoPatients(primaryId, secondaryId);
          return reply.send({
            success: true,
            message: 'پرونده با موفقیت با بیمار اصلی ادغام و ثبت گردید.'
          });
        } else {
          // separate_different_person
          const ptA = primaryId < secondaryId ? primaryId : secondaryId;
          const ptB = primaryId < secondaryId ? secondaryId : primaryId;
          const nowIso = new Date().toISOString();
          sqlite.prepare(`
            INSERT OR REPLACE INTO resolved_patient_duplicates (patient_id_a, patient_id_b, resolution, created_at)
            VALUES (?, ?, 'separate_different_person', ?)
          `).run(ptA, ptB, nowIso);

          return reply.send({
            success: true,
            message: 'این دو پرونده به عنوان دو فرد مستقل علامت‌گذاری شدند.'
          });
        }
      }

      const record = db.select().from(excelImportRecords).where(eq(excelImportRecords.id, id)).get();
      if (!record) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'رکورد مورد نظر یافت نشد' }
        });
      }

      const todayStr = toStandardJalaliDbDate(new Date().toLocaleDateString('fa-IR'));
      let finalPtId = targetPatientId || record.duplicateTargetPatientId;
      if (!finalPtId && record.normalizedPhone) {
        const dbPt = db.select().from(patients).where(eq(patients.mobile, record.normalizedPhone)).get();
        if (dbPt) finalPtId = dbPt.id;
      }

      sqlite.transaction(() => {
        if (resolution === 'merged_same_person' && finalPtId) {
          // Merge to existing patient: add practice membership
          const existingMem = db.select()
            .from(patientPracticeMemberships)
            .where(and(
              eq(patientPracticeMemberships.patientId, finalPtId),
              eq(patientPracticeMemberships.practice, record.practice)
            ))
            .get();

          if (existingMem) {
            if (record.normalizedPc && !existingMem.physicalFileNumber) {
              db.update(patientPracticeMemberships)
                .set({ physicalFileNumber: record.normalizedPc })
                .where(and(
                  eq(patientPracticeMemberships.patientId, finalPtId),
                  eq(patientPracticeMemberships.practice, record.practice)
                ))
                .run();
            }
          } else {
            db.insert(patientPracticeMemberships).values({
              patientId: finalPtId,
              practice: record.practice,
              physicalFileNumber: record.normalizedPc || null,
              joinedAt: todayStr
            }).run();
          }

          db.update(excelImportRecords)
            .set({
              status: 'committed',
              duplicateResolution: 'merged_same_person',
              importedPatientId: finalPtId
            })
            .where(eq(excelImportRecords.id, id))
            .run();
        } else {
          // Separate: create brand new patient
          const newPtId = `pat-${Date.now()}`;
          const globalFileNum = getNextGlobalFileNumber();

          db.insert(patients).values({
            id: newPtId,
            fileNumber: globalFileNum,
            name: record.normalizedName || record.rawName || 'بیمار',
            mobile: record.normalizedPhone || record.rawPhone || '09000000000',
            gender: 'female',
            primaryPractice: record.practice,
            profileStatus: 'completed',
            createdAt: todayStr
          }).run();

          db.insert(patientPracticeMemberships).values({
            patientId: newPtId,
            practice: record.practice,
            physicalFileNumber: record.normalizedPc || null,
            joinedAt: todayStr
          }).run();

          db.update(excelImportRecords)
            .set({
              status: 'committed',
              duplicateResolution: 'separate_different_person',
              importedPatientId: newPtId
            })
            .where(eq(excelImportRecords.id, id))
            .run();
        }
      })();

      return reply.send({
        success: true,
        message: 'تکلیف پرونده تکراری مشخص و مستقیماً در دیتابیس ثبت گردید.'
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در تعیین تکلیف پرونده تکراری' }
      });
    }
  });

  // DELETE /api/import/faulty-records/:id - Delete record from staged import records
  fastify.delete('/faulty-records/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };

      if (id.startsWith('pat-dup-')) {
        const patientId = id.replace('pat-dup-', '');
        const nowStr = toStandardJalaliDbDate(new Date().toLocaleDateString('fa-IR'));
        db.update(patients)
          .set({
            isDeleted: true,
            deletedAt: nowStr,
            deleteReason: 'حذف پرونده تکراری از بخش پرونده‌های دارای خطا'
          })
          .where(eq(patients.id, patientId))
          .run();
        return reply.send({
          success: true,
          message: 'پرونده تکراری با موفقیت حذف گردید.'
        });
      }

      db.delete(excelImportRecords).where(eq(excelImportRecords.id, id)).run();
      return reply.send({
        success: true,
        message: 'رکورد خطادار با موفقیت حذف گردید.'
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در حذف رکورد' }
      });
    }
  });
}
