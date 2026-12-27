import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import moment from 'jalali-moment';
import { db, sqlite } from '../../config/database.js';
import { walkInVisits } from '../../db/schema/walkInVisits.js';
import { doctors } from '../../db/schema/doctors.js';
import { paymentAccounts } from '../../db/schema/paymentAccounts.js';
import { patients } from '../../db/schema/patients.js';
import { financialObligations, paymentReceipts } from '../../db/schema/finance.js';
import { desc, eq } from 'drizzle-orm';
import { toStandardJalaliDbDate, toEnglishDigits } from '../../utils/dateUtils.js';
import { sanitizeFreeText, validateIranianMobile, validatePersianName } from '../../utils/validation.js';
import { logActivity } from '../audit/audit.service.js';

const createWalkInSchema = z.object({
  patientName: z.string().min(1, 'نام بیمار الزامی است').transform(val => validatePersianName(val).normalized),
  mobile: z.string().min(1, 'شماره تماس الزامی است').transform(val => validateIranianMobile(val).normalized),
  practice: z.enum(['aesthetic', 'dental']),
  doctorId: z.string().optional().nullable(),
  serviceId: z.string().optional().nullable(),
  serviceName: z.string().optional().nullable().default('ویزیت / مشاوره (مراجع بار اول)'),
  amount: z.number().min(1, 'مبلغ ویزیت باید بیشتر از صفر باشد'),
  paymentMethod: z.enum(['cash', 'pos_aesthetic', 'pos_dental', 'pos_laser', 'card_transfer']).optional().default('cash'),
  paymentAccountId: z.string().optional().nullable(),
  posAccount: z.string().optional().nullable(),
  notes: z.string().optional().nullable().transform(val => sanitizeFreeText(val, 1000))
});

const convertWalkInSchema = z.object({
  patientId: z.string().min(1, 'شناسه بیمار اصلی الزامی است')
});

export function getWalkInVisitsData(options?: {
  practice?: string;
  status?: string;
  searchQuery?: string;
}) {
  const practice = options?.practice;
  const status = options?.status;
  const searchQuery = options?.searchQuery;

  let query = db.select().from(walkInVisits);
  let records = query.all();

  if (practice && (practice === 'aesthetic' || practice === 'dental')) {
    records = records.filter(r => r.practice === practice);
  }

  if (status && (status === 'independent' || status === 'converted')) {
    records = records.filter(r => r.status === status);
  }

  if (searchQuery && searchQuery.trim()) {
    const q = searchQuery.toLowerCase().trim();
    records = records.filter(r =>
      r.patientName.toLowerCase().includes(q) ||
      r.mobile.includes(q) ||
      (r.serviceName && r.serviceName.toLowerCase().includes(q))
    );
  }

  // Sort by newest first
  records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return records;
}

export async function walkInVisitsRouter(fastify: FastifyInstance) {
  // GET /api/walk-in-visits
  fastify.get('/', async (request, reply) => {
    try {
      const { practice, status, searchQuery } = request.query as {
        practice?: string;
        status?: string;
        searchQuery?: string;
      };

      const records = getWalkInVisitsData({ practice, status, searchQuery });

      return reply.send({
        success: true,
        data: records
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در دریافت لیست مراجعات آزاد' }
      });
    }
  });

  // POST /api/walk-in-visits
  // Record new walk-in visit with 100% full payment
  fastify.post('/', async (request, reply) => {
    try {
      const parseResult = createWalkInSchema.safeParse(request.body);
      if (!parseResult.success) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: parseResult.error.errors[0]?.message || 'اطلاعات ورودی نامعتبر است' }
        });
      }

      const data = parseResult.data;
      const now = new Date();
      const todayStr = moment().locale('fa').format('YYYY-MM-DD');
      const timeStr = [String(now.getHours()).padStart(2, '0'), String(now.getMinutes()).padStart(2, '0')].join(':');
      const nowIso = now.toISOString();
      const visitId = `wiv-${Date.now()}`;

      // Automatically pick primary doctor if not explicitly provided
      let finalDocId = data.doctorId;
      if (!finalDocId) {
        const doc = db.select().from(doctors).where(eq(doctors.practice, data.practice)).get();
        finalDocId = doc?.id || (data.practice === 'aesthetic' ? 'doc-1' : 'doc-2');
      }

      // Auto derive paymentMethod and account name from paymentAccountId
      let finalPaymentMethod = data.paymentMethod || 'cash';
      let finalPosAccount = data.posAccount || null;
      if (data.paymentAccountId) {
        const acc = db.select().from(paymentAccounts).where(eq(paymentAccounts.id, data.paymentAccountId)).get();
        if (acc) {
          finalPosAccount = acc.name;
          if (acc.name.includes('نقد')) {
            finalPaymentMethod = 'cash';
          } else if (acc.name.includes('کارت به کارت')) {
            finalPaymentMethod = 'card_transfer';
          } else {
            finalPaymentMethod = data.practice === 'aesthetic' ? 'pos_aesthetic' : 'pos_dental';
          }
        }
      } else if (finalPaymentMethod === 'cash') {
        finalPosAccount = 'صندوق نقدی کلینیک';
      }

      const newRecord = {
        id: visitId,
        patientName: data.patientName,
        mobile: data.mobile,
        practice: data.practice,
        doctorId: finalDocId,
        serviceId: data.serviceId || null,
        serviceName: data.serviceName || 'ویزیت / مشاوره (مراجع بار اول)',
        amount: Math.round(data.amount),
        paymentMethod: finalPaymentMethod,
        paymentAccountId: data.paymentAccountId || null,
        posAccount: finalPosAccount,
        visitDate: todayStr,
        visitTime: timeStr,
        notes: data.notes || null,
        status: 'independent' as const,
        convertedPatientId: null,
        convertedAt: null,
        createdAt: nowIso
      };

      db.insert(walkInVisits).values(newRecord).run();

      const currentUser = (request as any).user;
      logActivity({
        userId: currentUser?.id,
        username: currentUser?.username,
        userName: currentUser?.name,
        userRole: currentUser?.role,
        actionType: 'walkin_visit',
        actionCategory: 'finance',
        entityType: 'walk_in_visit',
        entityId: visitId,
        patientName: newRecord.patientName,
        practice: newRecord.practice,
        amount: newRecord.amount,
        description: `ثبت مراجعه آزاد (${newRecord.serviceName}) برای ${newRecord.patientName} — مبلغ: ${newRecord.amount.toLocaleString('fa-IR')} تومان`,
        details: {
          visitId,
          serviceName: newRecord.serviceName,
          amount: newRecord.amount,
          posAccount: newRecord.posAccount,
          visitDate: newRecord.visitDate
        }
      });

      return reply.status(201).send({
        success: true,
        message: 'مراجع بار اول و تسویه کامل آن با موفقیت ثبت شد.',
        data: newRecord
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در ثبت مراجعه آزاد' }
      });
    }
  });

  // POST /api/walk-in-visits/:id/convert
  // Connect walk-in visit to a regular patient profile without duplicating revenue
  fastify.post('/:id/convert', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const parseResult = convertWalkInSchema.safeParse(request.body);
      if (!parseResult.success) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'شناسه بیمار اصلی الزامی است' }
        });
      }

      const { patientId } = parseResult.data;
      const visit = db.select().from(walkInVisits).where(eq(walkInVisits.id, id)).get();
      if (!visit) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'رکورد مراجعه آزاد یافت نشد' }
        });
      }

      if (visit.status === 'converted') {
        return reply.status(400).send({
          success: false,
          error: { code: 'ALREADY_CONVERTED', message: 'این مراجعه قبلاً به بیمار متصل شده است.' }
        });
      }

      const patient = db.select().from(patients).where(eq(patients.id, patientId)).get();
      if (!patient) {
        return reply.status(404).send({
          success: false,
          error: { code: 'PATIENT_NOT_FOUND', message: 'بیمار اصلی جهت اتصال یافت نشد' }
        });
      }

      const nowStr = toStandardJalaliDbDate(new Date().toLocaleDateString('fa-IR')) + ' ' + new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });

      sqlite.transaction(() => {
        // 1. Mark walk-in as converted
        db.update(walkInVisits)
          .set({
            status: 'converted',
            convertedPatientId: patientId,
            convertedAt: nowStr
          })
          .where(eq(walkInVisits.id, id))
          .run();

        // 2. Link historical service obligation & payment receipt to the regular patient
        // (Cost = Amount, Discount = 0, NetCost = Amount, PaidAmount = Amount -> Patient Balance Delta = 0, Revenue NOT duplicated)
        const obId = `ob-wiv-${visit.id}`;
        const recId = `pay-wiv-${visit.id}`;

        db.insert(financialObligations).values({
          id: obId,
          patientId: patientId,
          practice: visit.practice as 'aesthetic' | 'dental',
          serviceDate: visit.visitDate,
          recordDate: visit.visitDate,
          serviceName: `${visit.serviceName} (سوابق مراجعه آزاد)`,
          totalCost: visit.amount,
          discount: 0,
          netCost: visit.amount,
          notes: `سوابق متصل‌شده از مراجعه آزاد در تاریخ ${visit.visitDate}`
        }).run();

        db.insert(paymentReceipts).values({
          id: recId,
          obligationId: obId,
          patientId: patientId,
          practice: visit.practice as 'aesthetic' | 'dental',
          recordDate: visit.visitDate,
          serviceDate: visit.visitDate,
          paidAmount: visit.amount,
          paymentMethod: visit.paymentMethod,
          paymentAccountId: visit.paymentAccountId,
          posAccount: visit.posAccount,
          receiptType: 'normal',
          notes: `تسویه مراجعه آزاد (شناسه: ${visit.id})`
        }).run();
      }).immediate();

      const updatedVisit = db.select().from(walkInVisits).where(eq(walkInVisits.id, id)).get();

      const currentUser = (request as any).user;
      logActivity({
        userId: currentUser?.id,
        username: currentUser?.username,
        userName: currentUser?.name,
        userRole: currentUser?.role,
        actionType: 'convert_walkin',
        actionCategory: 'patient',
        entityType: 'obligation',
        entityId: `ob-wiv-${visit.id}`,
        patientId,
        patientName: patient.name,
        practice: visit.practice,
        amount: 0,
        description: `اتصال سوابق مراجعه آزاد (${visit.serviceName}) به پرونده ${patient.name}`,
        details: {
          visitId: visit.id,
          obligationId: `ob-wiv-${visit.id}`,
          receiptId: `pay-wiv-${visit.id}`,
          patientId
        }
      });

      return reply.send({
        success: true,
        message: 'سوابق مراجعه آزاد با موفقیت به پرونده بیمار متصل گردید.',
        data: updatedVisit
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در اتصال مراجعه آزاد به پرونده بیمار' }
      });
    }
  });
}
