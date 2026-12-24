import { logActivity } from '../audit/audit.service.js';
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db, sqlite } from '../../config/database';
import { financialObligations, paymentReceipts } from '../../db/schema/finance';
import { appointments } from '../../db/schema/appointments';
import { expenses } from '../../db/schema/expenses';
import { patients, patientPracticeMemberships } from '../../db/schema/patients';
import { services } from '../../db/schema/services';
import { paymentAccounts } from '../../db/schema/paymentAccounts';
import { deposits } from '../../db/schema/deposits';
import { eq, and } from 'drizzle-orm';
import { toStandardJalaliDbDate, isValidJalaliDate } from '../../utils/dateUtils';
import { inventoryTransactions } from '../../db/schema/inventory';
import { sanitizeFreeText } from '../../utils/validation';
import moment from 'jalali-moment';

function getTodayJalaliStr(): string {
  return moment().locale('fa').format('YYYY-MM-DD');
}

const createObligationSchema = z.object({
  id: z.string().optional(),
  patientId: z.string().min(1, 'شناسه بیمار الزامی است'),
  appointmentId: z.string().optional().nullable(),
  serviceId: z.string().optional().nullable(),
  practice: z.enum(['aesthetic', 'dental', 'laser']),
  serviceDate: z.string().optional(),
  recordDate: z.string().optional(),
  serviceName: z.string().min(1, 'نام خدمت الزامی است'),
  totalCost: z.number().min(0, 'مبلغ خدمت نباید منفی باشد'),
  discount: z.number().min(0).optional().default(0),
  dueDate: z.string().optional().nullable(),
  notes: z.string().optional().nullable().transform(val => sanitizeFreeText(val, 1000)),
  // Initial Payment at checkout
  paidAmount: z.number().min(0).optional().default(0),
  paymentMethod: z.enum(['cash', 'pos_aesthetic', 'pos_dental', 'pos_laser', 'card_transfer']).optional(),
  paymentAccountId: z.string().optional().nullable(),
  posAccount: z.string().optional().nullable(),
  timestamp: z.string().optional().nullable(),
  depositId: z.string().optional().nullable()
});

const checkoutPaymentItemSchema = z.object({
  method: z.string().optional(),
  amount: z.number().min(0),
  paymentAccountId: z.string().optional().nullable(),
  posAccount: z.string().optional().nullable()
});

const checkoutServiceItemSchema = z.object({
  serviceId: z.string().optional().nullable(),
  serviceName: z.string().optional().nullable(),
  cost: z.number().min(0, 'مبلغ خدمت نمی‌تواند منفی باشد').optional(),
  agreedCost: z.number().min(0, 'مبلغ توافق‌شده نمی‌تواند منفی باشد').optional(),
  defaultPaymentTermDays: z.number().optional().nullable()
}).transform(s => ({
  serviceId: s.serviceId || null,
  serviceName: s.serviceName || null,
  cost: Math.round(s.cost !== undefined ? s.cost : (s.agreedCost !== undefined ? s.agreedCost : 0)),
  defaultPaymentTermDays: s.defaultPaymentTermDays || null
}));

const checkoutSchema = z.object({
  patientId: z.string().min(1, 'شناسه بیمار الزامی است'),
  appointmentId: z.string().optional().nullable(),
  doctorId: z.string().optional().nullable(),
  practice: z.enum(['aesthetic', 'dental', 'laser']),
  services: z.array(checkoutServiceItemSchema).min(1, 'حداقل یک خدمت باید انتخاب شود'),
  paidAmount: z.number().min(0).optional(),
  paymentMethod: z.string().optional(),
  paymentAccountId: z.string().optional().nullable(),
  posAccount: z.string().optional().nullable(),
  payments: z.array(checkoutPaymentItemSchema).optional(),
  depositId: z.string().optional().nullable(),
  depositDeduction: z.number().min(0).optional(),
  debtDueDate: z.string().optional().nullable(),
  notes: z.string().optional().nullable().transform(val => sanitizeFreeText(val, 1000)),
  timestamp: z.string().optional().nullable(),
  serviceDate: z.string().optional(),
  recordDate: z.string().optional()
});

const createPaymentSchema = z.object({
  id: z.string().optional(),
  obligationId: z.string().optional().nullable(),
  patientId: z.string().min(1, 'شناسه بیمار الزامی است'),
  appointmentId: z.string().optional().nullable(),
  practice: z.enum(['aesthetic', 'dental', 'laser']),
  recordDate: z.string().optional(),
  serviceDate: z.string().optional().nullable(),
  paidAmount: z.number().min(0, 'مبلغ دریافت نباید منفی باشد'),
  paymentMethod: z.enum(['cash', 'pos_aesthetic', 'pos_dental', 'pos_laser', 'card_transfer']).optional(),
  paymentAccountId: z.string().optional().nullable(),
  posAccount: z.string().optional().nullable(),
  timestamp: z.string().optional().nullable(),
  debtDueDate: z.string().optional().nullable(),
  notes: z.string().optional().nullable().transform(val => sanitizeFreeText(val, 1000))
});

const createExpenseSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1, 'عنوان هزینه الزامی است'),
  category: z.enum(['consumables', 'rent', 'salaries', 'equipment', 'utilities', 'other']),
  amount: z.number().min(1, 'مبلغ هزینه باید بزرگتر از صفر باشد'),
  date: z.string().min(1, 'تاریخ هزینه الزامی است'),
  practice: z.enum(['aesthetic', 'dental', 'laser', 'unified']),
  recordedBy: z.string().min(1, 'ثبت‌کننده الزامی است'),
  description: z.string().optional().nullable(),
  receiptNumber: z.string().optional().nullable()
});

const updateExpenseSchema = z.object({
  id: z.undefined({ invalid_type_error: 'شناسه هزینه قابل تغییر نیست' }).optional(),
  title: z.string().trim().min(1, 'عنوان هزینه نمی‌تواند خالی باشد').optional(),
  category: z.enum(['consumables', 'rent', 'salaries', 'equipment', 'utilities', 'other'], {
    errorMap: () => ({ message: 'دسته‌بندی هزینه معتبر نیست' })
  }).optional(),
  amount: z.number({ invalid_type_error: 'مبلغ هزینه باید عدد باشد' })
    .int('مبلغ هزینه باید عدد صحیح باشد')
    .min(1, 'مبلغ هزینه باید بزرگتر از صفر باشد')
    .optional(),
  date: z.string().refine(val => isValidJalaliDate(val), {
    message: 'تاریخ شمسی وارد شده معتبر نیست'
  }).optional(),
  practice: z.enum(['aesthetic', 'dental', 'laser', 'unified'], {
    errorMap: () => ({ message: 'مطب انتخابی معتبر نیست' })
  }).optional(),
  recordedBy: z.undefined({ invalid_type_error: 'ثبت‌کننده اولیه قابل تغییر نیست' }).optional(),
  description: z.string().trim().nullable().optional(),
  receiptNumber: z.string().trim().nullable().optional()
});

function determineExpenseOrigin(exp: typeof expenses.$inferSelect): 'manual' | 'inventory' | 'commitment' | 'unknown' {
  if (exp.id.startsWith('exp-inv-')) return 'inventory';
  const inv = db.select().from(inventoryTransactions).where(eq(inventoryTransactions.expenseId, exp.id)).get();
  if (inv) return 'inventory';

  if (exp.id.startsWith('exp-cmt-') || (exp.description && exp.description.includes('سند تسویه تعهد'))) {
    return 'commitment';
  }

  if (/^exp-\d+$/.test(exp.id)) {
    return 'manual';
  }

  return 'unknown';
}

// Helper to format an obligation + linked receipts into FinancialTransaction structure
export function buildFormattedTransactions(
  practice?: string,
  patientId?: string,
  shared?: {
    patientMap?: Map<string, typeof patients.$inferSelect>;
    memMap?: Map<string, string | null>;
  }
) {
  const patientMap = shared?.patientMap
    || new Map(db.select().from(patients).all().map(p => [p.id, p]));

  const memMap = shared?.memMap
    || new Map(db.select().from(patientPracticeMemberships).all().map(m => [`${m.patientId}_${m.practice}`, m.physicalFileNumber]));

  const allObs = db.select().from(financialObligations).all();
  const allReceipts = db.select().from(paymentReceipts).all();

  // Group receipts by obligationId and sort each list chronologically
  const receiptsByOb = new Map<string, (typeof paymentReceipts.$inferSelect)[]>();
  for (const r of allReceipts) {
    if (r.obligationId) {
      const list = receiptsByOb.get(r.obligationId) || [];
      list.push(r);
      receiptsByOb.set(r.obligationId, list);
    }
  }

  for (const [, list] of receiptsByOb) {
    list.sort((a, b) => a.recordDate.localeCompare(b.recordDate) || a.id.localeCompare(b.id));
  }

  const result: any[] = [];
  const initialReceiptIds = new Set<string>();

  // 1. Obligations (Treatment / Service Items - Immutable Historical Event)
  for (const ob of allObs) {
    const pt = patientMap.get(ob.patientId);
    const fileNum = memMap.get(`${ob.patientId}_${ob.practice}`) || 'ثبت نشده';
    const linkedReceipts = receiptsByOb.get(ob.id) || [];

    // Find all initial checkout receipts created alongside this obligation (cash, POS, and deposit allocation)
    const initialReceipts = linkedReceipts.filter(r => 
      r.notes?.includes('پرداخت اولیه') ||
      r.id.startsWith(`pay-${ob.id}`) ||
      r.id.startsWith(`pay-ob-${ob.id.replace(/^ob-/, '')}`) ||
      r.id.startsWith(`alloc-${ob.id}`) ||
      r.id.startsWith(`alloc-ob-${ob.id.replace(/^ob-/, '')}`) ||
      (r.recordDate === ob.recordDate && !r.notes?.includes('وصول قسط'))
    );

    for (const r of initialReceipts) {
      initialReceiptIds.add(r.id);
    }

    const primaryReceipt = initialReceipts.find(r => r.paymentMethod !== 'deposit') || initialReceipts[0];
    const nonDepositReceipts = initialReceipts.filter(r => r.receiptType !== 'deposit_allocation');

    let displayPosAccount: string;
    if (nonDepositReceipts.length === 0) {
      displayPosAccount = initialReceipts.length > 0 ? 'کسر از بیعانه' : 'نقد';
    } else if (nonDepositReceipts.length === 1) {
      displayPosAccount = nonDepositReceipts[0].posAccount || nonDepositReceipts[0].paymentMethod || 'کارتخوان';
    } else {
      displayPosAccount = nonDepositReceipts.map(r => `${r.posAccount || r.paymentMethod} (${r.paidAmount.toLocaleString('fa-IR')} تومان)`).join(' + ');
    }

    const displayPaymentMethod = nonDepositReceipts.length > 1 ? 'multiple' : ((primaryReceipt?.paymentMethod as any) || (initialReceipts.length > 0 ? 'deposit' : 'cash'));

    const netCost = ob.totalCost - ob.discount;
    const priorDepositPaid = linkedReceipts
      .filter(r => !initialReceiptIds.has(r.id) && r.receiptType === 'deposit' && r.recordDate <= ob.recordDate)
      .reduce((sum, r) => sum + r.paidAmount, 0);
    const initialPaid = initialReceipts.reduce((sum, r) => sum + r.paidAmount, 0);
    const initialRemaining = Math.max(0, netCost - initialPaid - priorDepositPaid);

    const totalPaidLive = linkedReceipts.reduce((sum, r) => sum + r.paidAmount, 0);
    const liveRemainingDebt = Math.max(0, netCost - totalPaidLive);

    result.push({
      id: ob.id,
      patientId: ob.patientId,
      patientName: pt?.name || 'بیمار نامشخص',
      fileNumber: fileNum,
      appointmentId: ob.appointmentId || undefined,
      practice: ob.practice as 'aesthetic' | 'dental' | 'laser',
      date: ob.recordDate,
      serviceDate: ob.serviceDate,
      timestamp: primaryReceipt?.timestamp || '12:00',
      serviceName: ob.serviceName,
      totalCost: ob.totalCost,
      discount: ob.discount,
      netCost: netCost,
      paidAmount: initialPaid,            // Historical payment at checkout (including deposit allocation)
      remainingDebt: initialRemaining,    // Historical remaining debt at checkout
      currentPaidAmount: totalPaidLive,   // Live current total paid
      currentRemainingDebt: liveRemainingDebt, // Live current remaining debt
      paymentMethod: displayPaymentMethod,
      posAccount: displayPosAccount,
      debtDueDate: ob.dueDate || primaryReceipt?.debtDueDate || undefined,
      lastActionDate: ob.recordDate,
      notes: ob.notes || undefined,
      trxType: 'service',
      obligationId: ob.id,
      payments: nonDepositReceipts.map(r => ({
        id: r.id,
        amount: r.paidAmount,
        method: r.paymentMethod,
        posAccount: r.posAccount || r.paymentMethod,
        timestamp: r.timestamp || '12:00'
      }))
    });
  }

  // 2. Payment Receipts (Independent / Subsequent Receipts)
  for (const r of allReceipts) {
    // Skip initial checkout receipt since it is already represented in the service item
    if (initialReceiptIds.has(r.id)) {
      continue;
    }

    const pt = patientMap.get(r.patientId);
    const fileNum = memMap.get(`${r.patientId}_${r.practice}`) || 'ثبت نشده';
    
    // Calculate running remaining debt for obligation after this receipt
    let remaining = 0;
    if (r.obligationId && r.receiptType !== 'deposit') {
      const ob = allObs.find(o => o.id === r.obligationId);
      if (ob) {
        const linked = receiptsByOb.get(ob.id) || [];
        const totalPaidSoFar = linked
          .filter(l => l.recordDate < r.recordDate || (l.recordDate === r.recordDate && (l.id <= r.id || initialReceiptIds.has(l.id))))
          .reduce((sum, l) => sum + l.paidAmount, 0);
        remaining = Math.max(0, (ob.totalCost - ob.discount) - totalPaidSoFar);
      }
    }

    let displayServiceName = r.paidAmount > 0 ? 'دریافت / وصول قسط بیمار' : 'تعیین سررسید بدهی بیمار';
    if (r.receiptType === 'deposit') {
      displayServiceName = r.notes || 'دریافت بیعانه بیمار';
    } else if (r.receiptType === 'refund') {
      displayServiceName = r.notes || 'استرداد بیعانه به بیمار';
    } else if (r.receiptType === 'deposit_allocation') {
      displayServiceName = r.notes || 'تخصیص بیعانه به خدمت';
    }

    result.push({
      id: r.id,
      patientId: r.patientId,
      patientName: pt?.name || 'بیمار نامشخص',
      fileNumber: fileNum,
      appointmentId: r.appointmentId || undefined,
      practice: r.practice as 'aesthetic' | 'dental' | 'laser',
      date: r.recordDate,
      serviceDate: r.serviceDate || r.recordDate,
      timestamp: r.timestamp || '12:00',
      serviceName: displayServiceName,
      totalCost: 0,
      discount: 0,
      netCost: 0,
      paidAmount: r.paidAmount,
      remainingDebt: remaining,
      paymentMethod: (r.paymentMethod as any) || 'cash',
      posAccount: r.posAccount || 'نقد',
      debtDueDate: r.debtDueDate || undefined,
      lastActionDate: r.recordDate,
      notes: r.notes || undefined,
      trxType: 'payment',
      obligationId: r.obligationId || undefined,
      depositId: r.depositId || undefined,
      receiptType: r.receiptType || 'normal'
    });
  }

  // Sort by date DESC, then id DESC
  result.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  let finalResult = result;
  if (practice && practice !== 'unified') {
    finalResult = finalResult.filter(t => t.practice === practice);
  }
  if (patientId) {
    finalResult = finalResult.filter(t => t.patientId === patientId);
  }

  return finalResult;
}

export function getExpensesData(practice?: string) {
  let allExps = db.select().from(expenses).all();

  if (practice && practice !== 'unified') {
    allExps = allExps.filter(e => e.practice === practice || e.practice === 'unified');
  }

  allExps.sort((a, b) => b.date.localeCompare(a.date));
  return allExps;
}

export async function financeRouter(fastify: FastifyInstance) {
  // GET /api/finance/summary
  fastify.get('/summary', async (request, reply) => {
    try {
      const { practice, date, patientId } = request.query as { practice?: string; date?: string; patientId?: string };

      let obs = db.select().from(financialObligations).all();
      let receipts = db.select().from(paymentReceipts).all();
      let exps = db.select().from(expenses).all();

      if (practice && practice !== 'unified') {
        obs = obs.filter(o => o.practice === practice);
        receipts = receipts.filter(r => r.practice === practice);
        exps = exps.filter(e => e.practice === practice || e.practice === 'unified');
      }

      if (patientId) {
        obs = obs.filter(o => o.patientId === patientId);
        receipts = receipts.filter(r => r.patientId === patientId);
      }

      if (date) {
        const stdDate = toStandardJalaliDbDate(date);
        receipts = receipts.filter(r => r.recordDate === stdDate);
        exps = exps.filter(e => e.date === stdDate);
      }

      const totalIncome = receipts.reduce((sum, r) => sum + r.paidAmount, 0);
      const totalExpenses = exps.reduce((sum, e) => sum + e.amount, 0);

      // Total Outstanding Debt Calculation
      const allReceiptsMap = new Map<string, number>();
      const allReceipts = db.select().from(paymentReceipts).all();
      for (const r of allReceipts) {
        if (r.obligationId) {
          const current = allReceiptsMap.get(r.obligationId) || 0;
          allReceiptsMap.set(r.obligationId, current + r.paidAmount);
        }
      }

      let totalOutstanding = 0;
      for (const ob of obs) {
        const paid = allReceiptsMap.get(ob.id) || 0;
        const net = ob.totalCost - ob.discount;
        const rem = Math.max(0, net - paid);
        totalOutstanding += rem;
      }

      return reply.send({
        success: true,
        data: {
          totalIncome,
          totalExpenses,
          totalOutstanding,
          netBalance: totalIncome - totalExpenses
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در دریافت خلاصه مالی'
      });
    }
  });

  // GET /api/finance/transactions (All financial history items)
  fastify.get('/transactions', async (request, reply) => {
    try {
      const { practice, patientId } = request.query as { practice?: string; patientId?: string };
      const trxs = buildFormattedTransactions(practice, patientId);

      return reply.send({
        success: true,
        data: trxs
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در دریافت تراکنش‌های مالی'
      });
    }
  });

  // GET /api/finance/obligations
  fastify.get('/obligations', async (request, reply) => {
    try {
      const { practice, patientId, status, dueDate, date } = request.query as {
        practice?: string;
        patientId?: string;
        status?: string;
        dueDate?: string;
        date?: string;
      };

      let obs = db.select().from(financialObligations).all();

      if (practice && practice !== 'unified') {
        obs = obs.filter(o => o.practice === practice);
      }
      if (patientId) {
        obs = obs.filter(o => o.patientId === patientId);
      }
      if (dueDate) {
        const stdDue = toStandardJalaliDbDate(dueDate);
        obs = obs.filter(o => o.dueDate === stdDue);
      }
      if (date) {
        const stdDate = toStandardJalaliDbDate(date);
        obs = obs.filter(o => o.serviceDate === stdDate || o.recordDate === stdDate);
      }

      const allReceipts = db.select().from(paymentReceipts).all();
      const receiptsByOb = new Map<string, number>();
      for (const r of allReceipts) {
        if (r.obligationId) {
          const curr = receiptsByOb.get(r.obligationId) || 0;
          receiptsByOb.set(r.obligationId, curr + r.paidAmount);
        }
      }

      const allPatients = db.select().from(patients).all();
      const patientMap = new Map(allPatients.map(p => [p.id, p]));

      const todayStr = getTodayJalaliStr();

      const result = obs.map(ob => {
        const pt = patientMap.get(ob.patientId);
        const paid = receiptsByOb.get(ob.id) || 0;
        const net = ob.totalCost - ob.discount;
        const remainingDebt = Math.max(0, net - paid);
        let obStatus = 'pending';
        if (remainingDebt === 0) obStatus = 'paid';
        else if (ob.dueDate && ob.dueDate < todayStr) obStatus = 'overdue';

        return {
          id: ob.id,
          patientId: ob.patientId,
          patientName: pt?.name || 'بیمار نامشخص',
          appointmentId: ob.appointmentId || undefined,
          serviceId: ob.serviceId || undefined,
          practice: ob.practice,
          serviceDate: ob.serviceDate,
          recordDate: ob.recordDate,
          serviceName: ob.serviceName,
          totalCost: ob.totalCost,
          discount: ob.discount,
          netCost: net,
          totalPaid: paid,
          remainingDebt: remainingDebt,
          dueDate: ob.dueDate || undefined,
          status: obStatus,
          notes: ob.notes || undefined
        };
      });

      let finalResult = result;
      if (status) {
        finalResult = result.filter(r => r.status === status);
      }

      return reply.send({
        success: true,
        data: finalResult
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در دریافت لیست تعهدات مالی'
      });
    }
  });

  // GET /api/finance/obligations/:id
  fastify.get('/obligations/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const ob = db.select().from(financialObligations).where(eq(financialObligations.id, id)).get();

      if (!ob) {
        return reply.status(404).send({
          success: false,
          error: 'تعهد مالی مورد نظر یافت نشد'
        });
      }

      const receipts = db.select().from(paymentReceipts).where(eq(paymentReceipts.obligationId, id)).all();
      const totalPaid = receipts.reduce((sum, r) => sum + r.paidAmount, 0);
      const net = ob.totalCost - ob.discount;
      const remainingDebt = Math.max(0, net - totalPaid);

      return reply.send({
        success: true,
        data: {
          ...ob,
          netCost: net,
          totalPaid,
          remainingDebt,
          receipts
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در دریافت تعهد مالی'
      });
    }
  });

  // POST /api/finance/obligations (Create Obligation + Optional Initial Payment)
  fastify.post('/obligations', async (request, reply) => {
    try {
      const result = createObligationSchema.safeParse(request.body);
      if (!result.success) {
        return reply.status(400).send({
          success: false,
          error: 'اطلاعات تعهد مالی معتبر نیست.',
          details: result.error.format()
        });
      }

      const data = result.data;
      const todayStr = getTodayJalaliStr();
      const srvDate = data.serviceDate ? toStandardJalaliDbDate(data.serviceDate) : todayStr;
      const recDate = data.recordDate ? toStandardJalaliDbDate(data.recordDate) : srvDate;

      // Validate Patient
      const pt = db.select().from(patients).where(eq(patients.id, data.patientId)).get();
      if (!pt) {
        return reply.status(400).send({
          success: false,
          error: 'بیمار انتخاب‌شده یافت نشد.'
        });
      }

      // Check if an obligation already exists for this appointmentId
      if (data.appointmentId) {
        const existingOb = db.select().from(financialObligations)
          .where(eq(financialObligations.appointmentId, data.appointmentId))
          .get();
        if (existingOb) {
          return reply.status(400).send({
            success: false,
            error: 'برای این نوبت قبلاً تسویه مالی ثبت شده است.'
          });
        }
      }

      // Determine Due Date (Default payment terms if serviceId exists)
      let effectiveDueDate = data.dueDate ? toStandardJalaliDbDate(data.dueDate) : null;
      const netCost = data.totalCost - data.discount;

      if (!effectiveDueDate && data.serviceId) {
        const srv = db.select().from(services).where(eq(services.id, data.serviceId)).get();
        if (srv?.defaultPaymentTermDays && srv.defaultPaymentTermDays > 0) {
          effectiveDueDate = moment(srvDate, 'YYYY-MM-DD').add(srv.defaultPaymentTermDays, 'days').format('YYYY-MM-DD');
        }
      }

      // Check if a deposit is applied at checkout
      let appliedDepositAmount = 0;
      let matchedDeposit: typeof deposits.$inferSelect | null = null;
      if (data.depositId) {
        matchedDeposit = db.select().from(deposits).where(eq(deposits.id, data.depositId)).get() || null;
        if (matchedDeposit) {
          if (matchedDeposit.patientId !== data.patientId || matchedDeposit.practice !== data.practice) {
            return reply.status(400).send({
              success: false,
              error: 'بیعانه انتخاب‌شده متعلق به این بیمار و مطب نیست.'
            });
          }
          if (matchedDeposit.remainingAmount <= 0 || matchedDeposit.status === 'applied' || matchedDeposit.status === 'refunded') {
            return reply.status(400).send({
              success: false,
              error: 'این بیعانه مانده قابل تخصیص ندارد.'
            });
          }
          appliedDepositAmount = Math.min(matchedDeposit.remainingAmount, netCost);
        }
      }

      // Initial Payment Overpayment check
      const remainingPayable = Math.max(0, netCost - appliedDepositAmount);
      const initialPaid = data.paidAmount || 0;
      if (initialPaid > remainingPayable) {
        return reply.status(400).send({
          success: false,
          error: `مبلغ دریافت‌شده نمی‌تواند بیشتر از باقیمانده قابل تسویه (${remainingPayable.toLocaleString('fa-IR')} تومان) باشد.`
        });
      }

      // If initial payment > 0, validate payment account
      if (initialPaid > 0) {
        if (data.paymentAccountId) {
          const acc = db.select().from(paymentAccounts).where(eq(paymentAccounts.id, data.paymentAccountId)).get();
          if (acc && acc.practice !== data.practice && !(data.practice === 'laser' && acc.practice === 'aesthetic')) {
            return reply.status(400).send({
              success: false,
              error: 'حساب انتخاب‌شده متعلق به این مطب نیست.'
            });
          }
        }
      }

      const obId = data.id || `ob-${Date.now()}`;

      try {
        sqlite.transaction(() => {
          // Insert Obligation
          db.insert(financialObligations).values({
            id: obId,
            patientId: data.patientId,
            appointmentId: data.appointmentId || null,
            serviceId: data.serviceId || null,
            practice: data.practice,
            serviceDate: srvDate,
            recordDate: recDate,
            serviceName: data.serviceName,
            totalCost: data.totalCost,
            discount: data.discount,
            netCost: netCost,
            dueDate: effectiveDueDate,
            notes: data.notes || null
          }).run();

          // Apply Deposit to this obligation if selected
          if (matchedDeposit && appliedDepositAmount > 0) {
            const timeStr = data.timestamp || '12:00';
            let depHistory: any[] = [];
            try { depHistory = JSON.parse(matchedDeposit.history || '[]'); } catch { depHistory = []; }

            const initReceipt = db.select().from(paymentReceipts).where(eq(paymentReceipts.id, matchedDeposit.paymentReceiptId || '')).get();

            if (initReceipt && !initReceipt.obligationId && appliedDepositAmount === matchedDeposit.initialAmount) {
              // 100% of initial receipt applied
              db.update(paymentReceipts).set({
                obligationId: obId,
                serviceDate: srvDate
              }).where(eq(paymentReceipts.id, initReceipt.id)).run();
            } else {
              // Allocation tracking receipt
              const allocReceiptId = `alloc-${matchedDeposit.id}-${Date.now()}`;
              db.insert(paymentReceipts).values({
                id: allocReceiptId,
                obligationId: obId,
                patientId: data.patientId,
                appointmentId: data.appointmentId || matchedDeposit.appointmentId || null,
                practice: data.practice,
                recordDate: recDate,
                serviceDate: srvDate,
                paidAmount: appliedDepositAmount,
                paymentMethod: matchedDeposit.paymentMethod,
                paymentAccountId: matchedDeposit.paymentAccountId || null,
                posAccount: `تخصیص بیعانه (${matchedDeposit.posAccount || 'صندوق'})`,
                timestamp: timeStr,
                notes: `اعمال مبلغ ${appliedDepositAmount.toLocaleString('fa-IR')} تومان بیعانه روی خدمت ${data.serviceName}`,
                depositId: matchedDeposit.id,
                receiptType: 'deposit_allocation'
              }).run();

              if (initReceipt && !initReceipt.obligationId) {
                db.update(paymentReceipts).set({
                  paidAmount: Math.max(0, initReceipt.paidAmount - appliedDepositAmount)
                }).where(eq(paymentReceipts.id, initReceipt.id)).run();
              }
            }

            const newRemaining = matchedDeposit.remainingAmount - appliedDepositAmount;
            const newStatus = newRemaining === 0 ? 'applied' : 'partially_applied';

            depHistory.push({
              action: 'applied_at_checkout',
              timestamp: timeStr,
              date: recDate,
              amount: appliedDepositAmount,
              details: `اعمال مبلغ ${appliedDepositAmount.toLocaleString('fa-IR')} تومان بیعانه در زمان ثبت خدمت ${data.serviceName}`
            });

            db.update(deposits).set({
              remainingAmount: newRemaining,
              status: newStatus,
              serviceObligationId: obId,
              history: JSON.stringify(depHistory)
            }).where(eq(deposits.id, matchedDeposit.id)).run();
          }

          const finalRemainingDebt = Math.max(0, netCost - appliedDepositAmount - initialPaid);

          // Create Initial Payment Receipt if paidAmount > 0
          if (initialPaid > 0) {
            const receiptId = `pay-${obId}-${Date.now()}`;
            let method = data.paymentMethod;
            if (data.posAccount && data.posAccount.includes('نقد')) {
              method = 'cash';
            } else if (data.posAccount && data.posAccount.includes('کارت به کارت')) {
              method = 'card_transfer';
            } else if (!method) {
              method = data.practice === 'aesthetic' ? 'pos_aesthetic' : data.practice === 'laser' ? 'pos_laser' : 'pos_dental';
            }
            db.insert(paymentReceipts).values({
              id: receiptId,
              obligationId: obId,
              patientId: data.patientId,
              appointmentId: data.appointmentId || null,
              practice: data.practice,
              recordDate: recDate,
              serviceDate: srvDate,
              paidAmount: initialPaid,
              paymentMethod: method,
              paymentAccountId: data.paymentAccountId || null,
              posAccount: data.posAccount || (method === 'cash' ? 'نقد' : 'کارتخوان'),
              timestamp: data.timestamp || '12:00',
              debtDueDate: finalRemainingDebt > 0 ? effectiveDueDate : null,
              notes: data.notes || 'پرداخت اولیه هنگام ثبت خدمت'
            }).run();
          }

          // Ensure practice membership
          const existingMem = db.select().from(patientPracticeMemberships)
            .where(and(eq(patientPracticeMemberships.patientId, data.patientId), eq(patientPracticeMemberships.practice, data.practice)))
            .get();
          if (!existingMem) {
            db.insert(patientPracticeMemberships).values({
              patientId: data.patientId,
              practice: data.practice,
              physicalFileNumber: null,
              joinedAt: recDate
            }).run();
          }

          // If linked to an appointment, mark it completed and presence as present upon settlement
          if (data.appointmentId) {
            db.update(appointments).set({
              status: 'completed',
              presenceStatus: 'present'
            }).where(eq(appointments.id, data.appointmentId)).run();
          }
        })();
      } catch (txnErr: any) {
        throw txnErr;
      }

      const currentUser = (request as any).user;
      const obPatient = db.select().from(patients).where(eq(patients.id, data.patientId)).get();
      logActivity({
        userId: currentUser?.id,
        username: currentUser?.username,
        userName: currentUser?.name,
        userRole: currentUser?.role,
        actionType: 'checkout',
        actionCategory: 'finance',
        entityType: 'obligation',
        entityId: obId,
        patientId: data.patientId,
        patientName: obPatient?.name || null,
        practice: data.practice,
        amount: initialPaid,
        description: `ثبت خدمت «${data.serviceName}» برای ${obPatient?.name || 'بیمار'} — مبلغ کل: ${netCost.toLocaleString('fa-IR')} تومان | پرداختی: ${initialPaid.toLocaleString('fa-IR')} تومان${appliedDepositAmount > 0 ? ` | کسر بیعانه: ${appliedDepositAmount.toLocaleString('fa-IR')} تومان` : ''}`,
        details: {
          obligationId: obId,
          appointmentId: data.appointmentId || null,
          serviceName: data.serviceName,
          totalCost: netCost,
          paidAmount: initialPaid,
          appliedDepositAmount,
          remainingDebt: Math.max(0, netCost - appliedDepositAmount - initialPaid),
          posAccount: data.posAccount || null,
          dueDate: effectiveDueDate
        }
      });

      return reply.status(201).send({
        success: true,
        data: {
          id: obId,
          patientId: data.patientId,
          practice: data.practice,
          netCost,
          appliedDepositAmount,
          paidAmount: initialPaid,
          remainingDebt: Math.max(0, netCost - appliedDepositAmount - initialPaid),
          dueDate: effectiveDueDate
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در ثبت تعهد مالی'
      });
    }
  });

  // POST /api/finance/checkout (Multi-service checkout in atomic transaction)
  fastify.post('/checkout', async (request, reply) => {
    try {
      const result = checkoutSchema.safeParse(request.body);
      if (!result.success) {
        return reply.status(400).send({
          success: false,
          error: 'اطلاعات تسویه حساب معتبر نیست.',
          details: result.error.format()
        });
      }

      const data = result.data;
      const todayStr = getTodayJalaliStr();
      const srvDate = data.serviceDate ? toStandardJalaliDbDate(data.serviceDate) : todayStr;
      const recDate = data.recordDate ? toStandardJalaliDbDate(data.recordDate) : srvDate;

      // Validate Patient
      const pt = db.select().from(patients).where(eq(patients.id, data.patientId)).get();
      if (!pt) {
        return reply.status(400).send({
          success: false,
          error: 'بیمار انتخاب‌شده یافت نشد.'
        });
      }

      // Validate appointment if appointmentId provided
      let aptRecord: typeof appointments.$inferSelect | null = null;
      if (data.appointmentId) {
        aptRecord = db.select().from(appointments).where(eq(appointments.id, data.appointmentId)).get() || null;
        if (!aptRecord) {
          return reply.status(404).send({
            success: false,
            error: 'نوبت مورد نظر یافت نشد.'
          });
        }
        if (aptRecord.status === 'completed') {
          return reply.status(400).send({
            success: false,
            error: 'این نوبت قبلاً تسویه شده است.'
          });
        }
        const existingOb = db.select().from(financialObligations)
          .where(eq(financialObligations.appointmentId, data.appointmentId))
          .get();
        if (existingOb) {
          return reply.status(400).send({
            success: false,
            error: 'برای این نوبت قبلاً تسویه مالی ثبت شده است.'
          });
        }
      }

      // Resolve Service Names from DB if not provided
      const resolvedServices: Array<{ serviceId: string | null; serviceName: string; cost: number; defaultPaymentTermDays: number | null }> = [];
      for (const s of data.services) {
        let name = s.serviceName;
        let termDays = s.defaultPaymentTermDays;
        if (s.serviceId) {
          const srvDb = db.select().from(services).where(eq(services.id, s.serviceId)).get();
          if (!srvDb) {
            return reply.status(400).send({
              success: false,
              error: `خدمت با شناسه ${s.serviceId} یافت نشد.`
            });
          }
          if (!name) name = srvDb.name;
          if (termDays === null || termDays === undefined) termDays = srvDb.defaultPaymentTermDays;
        }
        resolvedServices.push({
          serviceId: s.serviceId || null,
          serviceName: name || 'خدمت درمانی',
          cost: s.cost,
          defaultPaymentTermDays: termDays || null
        });
      }

      const totalCost = resolvedServices.reduce((sum, s) => sum + s.cost, 0);

      // Resolve deposit
      let appliedDepositAmount = 0;
      let matchedDeposit: typeof deposits.$inferSelect | null = null;
      if (data.depositId) {
        matchedDeposit = db.select().from(deposits).where(eq(deposits.id, data.depositId)).get() || null;
      } else if (data.depositDeduction && data.depositDeduction > 0) {
        const patientDeposits = db.select().from(deposits)
          .where(and(eq(deposits.patientId, data.patientId), eq(deposits.practice, data.practice)))
          .all();
        matchedDeposit = patientDeposits.find(d => (d.status === 'active' || d.status === 'partially_applied' || d.status === 'partially_allocated') && d.remainingAmount > 0) || null;
      }

      if (matchedDeposit) {
        if (matchedDeposit.patientId !== data.patientId || matchedDeposit.practice !== data.practice) {
          return reply.status(400).send({
            success: false,
            error: 'بیعانه انتخاب‌شده متعلق به این بیمار و مطب نیست.'
          });
        }
        if (matchedDeposit.remainingAmount <= 0 || matchedDeposit.status === 'applied' || matchedDeposit.status === 'refunded') {
          return reply.status(400).send({
            success: false,
            error: 'این بیعانه مانده قابل تخصیص ندارد.'
          });
        }
        const maxApplicable = Math.min(matchedDeposit.remainingAmount, totalCost);
        appliedDepositAmount = data.depositDeduction !== undefined ? Math.min(data.depositDeduction, maxApplicable) : maxApplicable;
      }

      // Resolve initial payment amount and account
      let initialPaid = 0;
      let payAccountId = data.paymentAccountId || null;
      let payPosLabel = data.posAccount || null;
      let rawMethod = data.paymentMethod || null;

      if (data.payments && data.payments.length > 0) {
        initialPaid = data.payments.reduce((sum, p) => sum + p.amount, 0);
        if (!payAccountId && data.payments[0]?.paymentAccountId) payAccountId = data.payments[0].paymentAccountId;
        if (!payPosLabel && data.payments[0]?.posAccount) payPosLabel = data.payments[0].posAccount;
        if (!rawMethod && data.payments[0]?.method) rawMethod = data.payments[0].method;
      } else if (data.paidAmount !== undefined) {
        initialPaid = data.paidAmount;
      }

      let payMethod = 'cash';
      if (payPosLabel && payPosLabel.includes('نقد')) {
        payMethod = 'cash';
      } else if (payPosLabel && payPosLabel.includes('کارت به کارت')) {
        payMethod = 'card_transfer';
      } else if (rawMethod === 'pos') {
        payMethod = data.practice === 'aesthetic' ? 'pos_aesthetic' : data.practice === 'laser' ? 'pos_laser' : 'pos_dental';
      } else if (rawMethod === 'pos_aesthetic' || rawMethod === 'pos_dental' || rawMethod === 'pos_laser' || rawMethod === 'card_transfer' || rawMethod === 'cash') {
        payMethod = rawMethod;
      } else if (data.practice === 'aesthetic') {
        payMethod = 'pos_aesthetic';
      } else if (data.practice === 'laser') {
        payMethod = 'pos_laser';
      } else {
        payMethod = 'pos_dental';
      }

      // Initial Payment Overpayment check
      const remainingPayable = Math.max(0, totalCost - appliedDepositAmount);
      if (initialPaid > remainingPayable) {
        return reply.status(400).send({
          success: false,
          error: `مبلغ دریافت‌شده نمی‌تواند بیشتر از باقیمانده قابل تسویه (${remainingPayable.toLocaleString('fa-IR')} تومان) باشد.`
        });
      }

      // Validate payment account if initialPaid > 0
      if (initialPaid > 0 && payAccountId) {
        const acc = db.select().from(paymentAccounts).where(eq(paymentAccounts.id, payAccountId)).get();
        if (acc && acc.practice !== data.practice && !(data.practice === 'laser' && acc.practice === 'aesthetic')) {
          return reply.status(400).send({
            success: false,
            error: 'حساب انتخاب‌شده متعلق به این مطب نیست.'
          });
        }
      }

      const timestampStr = data.timestamp || '12:00';
      const createdObligations: any[] = [];
      const createdReceipts: any[] = [];
      const baseNow = Date.now();

      try {
        sqlite.transaction(() => {
          let depositRemainingToAllocate = appliedDepositAmount;

          // Prepare payment queue to allocate across services and accounts
          const paymentQueue: Array<{
            method: string;
            posAccount: string;
            paymentAccountId: string | null;
            remaining: number;
          }> = [];

          if (data.payments && data.payments.length > 0) {
            for (const p of data.payments) {
              if (p.amount > 0) {
                const pLabel = p.posAccount || 'کارتخوان';
                let pMethod = p.method;
                if (!pMethod) {
                  if (pLabel.includes('نقد')) pMethod = 'cash';
                  else if (pLabel.includes('کارت به کارت')) pMethod = 'card_transfer';
                  else pMethod = data.practice === 'aesthetic' ? 'pos_aesthetic' : data.practice === 'laser' ? 'pos_laser' : 'pos_dental';
                }
                paymentQueue.push({
                  method: pMethod,
                  posAccount: pLabel,
                  paymentAccountId: p.paymentAccountId || null,
                  remaining: p.amount
                });
              }
            }
          } else if (initialPaid > 0) {
            paymentQueue.push({
              method: payMethod,
              posAccount: payPosLabel || (payMethod === 'cash' ? 'نقد' : 'کارتخوان'),
              paymentAccountId: payAccountId || null,
              remaining: initialPaid
            });
          }

          for (let i = 0; i < resolvedServices.length; i++) {
            const srvItem = resolvedServices[i];
            const srvCost = srvItem.cost;

            // 1. Allocate deposit to this service
            const srvDeposit = Math.min(depositRemainingToAllocate, srvCost);
            depositRemainingToAllocate -= srvDeposit;

            // 2. Payable on this service after deposit
            const srvPayableAfterDeposit = srvCost - srvDeposit;

            // 3. Allocate payments from paymentQueue to this service
            let srvPayableLeft = srvPayableAfterDeposit;
            let srvPaid = 0;
            const allocatedPayments: Array<{
              method: string;
              posAccount: string;
              paymentAccountId: string | null;
              amount: number;
            }> = [];

            for (const pItem of paymentQueue) {
              if (srvPayableLeft <= 0) break;
              if (pItem.remaining <= 0) continue;

              const take = Math.min(pItem.remaining, srvPayableLeft);
              pItem.remaining -= take;
              srvPayableLeft -= take;
              srvPaid += take;

              allocatedPayments.push({
                method: pItem.method,
                posAccount: pItem.posAccount,
                paymentAccountId: pItem.paymentAccountId,
                amount: take
              });
            }

            // 4. Remaining debt on this service
            const srvDebt = srvCost - srvDeposit - srvPaid;

            // 5. Due date for this service if debt exists
            let srvDueDate: string | null = null;
            if (srvDebt > 0) {
              if (data.debtDueDate) {
                srvDueDate = toStandardJalaliDbDate(data.debtDueDate);
              } else if (srvItem.defaultPaymentTermDays && srvItem.defaultPaymentTermDays > 0) {
                srvDueDate = moment(srvDate, 'YYYY-MM-DD').add(srvItem.defaultPaymentTermDays, 'days').format('YYYY-MM-DD');
              } else {
                srvDueDate = moment(srvDate, 'YYYY-MM-DD').add(10, 'days').format('YYYY-MM-DD');
              }
            }

            const obId = `ob-${baseNow}-${i + 1}`;

            // Insert Obligation
            db.insert(financialObligations).values({
              id: obId,
              patientId: data.patientId,
              appointmentId: data.appointmentId || null,
              serviceId: srvItem.serviceId || null,
              practice: data.practice,
              serviceDate: srvDate,
              recordDate: recDate,
              serviceName: srvItem.serviceName,
              totalCost: srvCost,
              discount: 0,
              netCost: srvCost,
              dueDate: srvDueDate,
              notes: data.notes || null
            }).run();

            // Insert Deposit Allocation Receipt if srvDeposit > 0
            if (matchedDeposit && srvDeposit > 0) {
              const allocReceiptId = `alloc-${matchedDeposit.id}-${baseNow}-${i + 1}`;
              const allocReceipt = {
                id: allocReceiptId,
                obligationId: obId,
                patientId: data.patientId,
                appointmentId: data.appointmentId || matchedDeposit.appointmentId || null,
                practice: data.practice,
                recordDate: recDate,
                serviceDate: srvDate,
                paidAmount: srvDeposit,
                amount: srvDeposit,
                paymentMethod: matchedDeposit.paymentMethod,
                paymentAccountId: matchedDeposit.paymentAccountId || null,
                posAccount: `تخصیص بیعانه (${matchedDeposit.posAccount || 'صندوق'})`,
                timestamp: timestampStr,
                notes: `اعمال مبلغ ${srvDeposit.toLocaleString('fa-IR')} تومان بیعانه روی خدمت ${srvItem.serviceName}`,
                depositId: matchedDeposit.id,
                receiptType: 'deposit_allocation'
              };
              db.insert(paymentReceipts).values(allocReceipt).run();
              createdReceipts.push(allocReceipt);
            }

            // Insert Initial Payment Receipts for each allocated payment method/account
            for (let pIdx = 0; pIdx < allocatedPayments.length; pIdx++) {
              const pAlloc = allocatedPayments[pIdx];
              const receiptId = `pay-${obId}-${pIdx + 1}-${baseNow}`;
              const payReceipt = {
                id: receiptId,
                obligationId: obId,
                patientId: data.patientId,
                appointmentId: data.appointmentId || null,
                practice: data.practice,
                recordDate: recDate,
                serviceDate: srvDate,
                paidAmount: pAlloc.amount,
                amount: pAlloc.amount,
                paymentMethod: pAlloc.method,
                paymentAccountId: pAlloc.paymentAccountId,
                posAccount: pAlloc.posAccount,
                timestamp: timestampStr,
                debtDueDate: srvDebt > 0 ? srvDueDate : null,
                notes: data.notes || `پرداخت تسویه خدمت ${srvItem.serviceName} (${pAlloc.posAccount})`,
                receiptType: 'normal'
              };
              db.insert(paymentReceipts).values(payReceipt).run();
              createdReceipts.push(payReceipt);
            }

            createdObligations.push({
              id: obId,
              serviceId: srvItem.serviceId,
              serviceName: srvItem.serviceName,
              amount: srvCost,
              totalCost: srvCost,
              netCost: srvCost,
              paidAmount: srvPaid + srvDeposit,
              remainingDebt: srvDebt,
              dueDate: srvDueDate
            });
          }

          // Update Deposit Record if applied
          if (matchedDeposit && appliedDepositAmount > 0) {
            const initReceipt = db.select().from(paymentReceipts).where(eq(paymentReceipts.id, matchedDeposit.paymentReceiptId || '')).get();
            if (initReceipt && !initReceipt.obligationId) {
              db.update(paymentReceipts).set({
                paidAmount: Math.max(0, initReceipt.paidAmount - appliedDepositAmount)
              }).where(eq(paymentReceipts.id, initReceipt.id)).run();
            }

            const newRemaining = matchedDeposit.remainingAmount - appliedDepositAmount;
            const newStatus = newRemaining === 0 ? 'applied' : 'partially_applied';

            let depHistory: any[] = [];
            try { depHistory = JSON.parse(matchedDeposit.history || '[]'); } catch { depHistory = []; }

            depHistory.push({
              action: 'applied_at_checkout',
              timestamp: timestampStr,
              date: recDate,
              amount: appliedDepositAmount,
              details: `اعمال مبلغ ${appliedDepositAmount.toLocaleString('fa-IR')} تومان بیعانه در زمان ثبت تسویه چند خدمت (${resolvedServices.map(s => s.serviceName).join('، ')})`
            });

            db.update(deposits).set({
              remainingAmount: newRemaining,
              status: newStatus,
              serviceObligationId: createdObligations[0]?.id || null,
              history: JSON.stringify(depHistory)
            }).where(eq(deposits.id, matchedDeposit.id)).run();
          }

          // If linked to an appointment, mark it completed and presence as present
          if (data.appointmentId) {
            db.update(appointments).set({
              status: 'completed',
              presenceStatus: 'present'
            }).where(eq(appointments.id, data.appointmentId)).run();
          }

          // Ensure practice membership
          const existingMem = db.select().from(patientPracticeMemberships)
            .where(and(eq(patientPracticeMemberships.patientId, data.patientId), eq(patientPracticeMemberships.practice, data.practice)))
            .get();
          if (!existingMem) {
            db.insert(patientPracticeMemberships).values({
              patientId: data.patientId,
              practice: data.practice,
              physicalFileNumber: null,
              joinedAt: recDate
            }).run();
          }
        })();
      } catch (txnErr: any) {
        throw txnErr;
      }

      const updatedApt = data.appointmentId
        ? db.select().from(appointments).where(eq(appointments.id, data.appointmentId)).get()
        : null;

      const currentUser = (request as any).user;
      const checkoutPatient = db.select().from(patients).where(eq(patients.id, data.patientId)).get();
      const serviceNamesStr = createdObligations.map(o => o.serviceName).join('، ');
      const posAccountsList = Array.from(new Set(
        createdReceipts
          .filter(r => r.receiptType !== 'deposit_allocation' && r.paidAmount > 0)
          .map(r => r.posAccount || r.paymentMethod)
          .filter(Boolean)
      ));
      const posAccountsStr = posAccountsList.join(' + ');
      const finalRemaining = Math.max(0, totalCost - appliedDepositAmount - initialPaid);

      logActivity({
        userId: currentUser?.id,
        username: currentUser?.username,
        userName: currentUser?.name,
        userRole: currentUser?.role,
        actionType: 'checkout',
        actionCategory: 'finance',
        entityType: 'checkout',
        entityId: data.appointmentId || createdObligations[0]?.id || null,
        patientId: data.patientId,
        patientName: checkoutPatient?.name || null,
        practice: data.practice,
        amount: initialPaid,
        description: `تسویه و پذیرش ${checkoutPatient?.name || 'بیمار'} (${serviceNamesStr}) — مبلغ کل: ${totalCost.toLocaleString('fa-IR')} تومان | پرداختی: ${initialPaid.toLocaleString('fa-IR')} تومان${appliedDepositAmount > 0 ? ` | کسر بیعانه: ${appliedDepositAmount.toLocaleString('fa-IR')} تومان` : ''}${posAccountsStr ? ` (${posAccountsStr})` : ''}`,
        details: {
          appointmentId: data.appointmentId || null,
          obligationIds: createdObligations.map(o => o.id),
          services: createdObligations.map(o => ({ id: o.id, name: o.serviceName, cost: o.totalCost })),
          totalCost,
          paidAmount: initialPaid,
          appliedDepositAmount,
          remainingDebt: finalRemaining,
          posAccount: posAccountsStr || null,
          dueDate: data.debtDueDate || null
        }
      });

      return reply.status(201).send({
        success: true,
        data: {
          obligations: createdObligations,
          receipts: createdReceipts,
          appointment: updatedApt,
          totalCost,
          appliedDepositAmount,
          paidAmount: initialPaid,
          remainingDebt: finalRemaining
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در ثبت تسویه خدمات'
      });
    }
  });

  // POST /api/finance/payments (Create Independent Payment Receipt)
  fastify.post('/payments', async (request, reply) => {
    try {
      const result = createPaymentSchema.safeParse(request.body);
      if (!result.success) {
        return reply.status(400).send({
          success: false,
          error: 'اطلاعات دریافت وجه معتبر نیست.',
          details: result.error.format()
        });
      }

      const data = result.data;
      const todayStr = getTodayJalaliStr();
      const recDate = data.recordDate ? toStandardJalaliDbDate(data.recordDate) : todayStr;

      // Backdated / Future Date Rule: recordDate CANNOT be in the future!
      if (recDate > todayStr) {
        return reply.status(400).send({
          success: false,
          error: 'تاریخ ثبت دریافت نمی‌تواند در آینده باشد.'
        });
      }

      // Validate Patient
      const pt = db.select().from(patients).where(eq(patients.id, data.patientId)).get();
      if (!pt) {
        return reply.status(400).send({
          success: false,
          error: 'بیمار انتخاب‌شده یافت نشد.'
        });
      }

      const paymentAmt = data.paidAmount;

      // For Payment Amount > 0: Payment Account is REQUIRED
      if (paymentAmt > 0) {
        if (!data.posAccount && !data.paymentAccountId) {
          return reply.status(400).send({
            success: false,
            error: 'حساب دریافت وجه معتبر نیست.'
          });
        }
        if (data.paymentAccountId) {
          const acc = db.select().from(paymentAccounts).where(eq(paymentAccounts.id, data.paymentAccountId)).get();
          if (acc && acc.practice !== data.practice && !(data.practice === 'laser' && acc.practice === 'aesthetic')) {
            return reply.status(400).send({
              success: false,
              error: 'حساب انتخاب‌شده متعلق به این مطب نیست.'
            });
          }
        }
      }

      let receiptId = data.id || `pay-${Date.now()}`;
      let targetObId = data.obligationId || null;
      let remainingAfter = 0;

      try {
        sqlite.transaction(() => {
          // Find matching active obligation
          let ob = targetObId ? db.select().from(financialObligations).where(eq(financialObligations.id, targetObId)).get() : null;

          if (!ob) {
            // Find active obligation for patient in practice with remaining debt > 0
            const patientObs = db.select().from(financialObligations)
              .where(and(
                eq(financialObligations.patientId, data.patientId),
                eq(financialObligations.practice, data.practice)
              )).all();

            for (const candidate of patientObs) {
              const receipts = db.select().from(paymentReceipts).where(eq(paymentReceipts.obligationId, candidate.id)).all();
              const paid = receipts.reduce((sum, r) => sum + r.paidAmount, 0);
              const rem = (candidate.totalCost - candidate.discount) - paid;
              if (rem > 0) {
                ob = candidate;
                targetObId = candidate.id;
                break;
              }
            }
          }

          if (ob) {
            // Calculate current live remaining debt for obligation BEFORE this payment
            const existingReceipts = db.select().from(paymentReceipts).where(eq(paymentReceipts.obligationId, ob.id)).all();
            const totalPaidSoFar = existingReceipts.reduce((sum, r) => sum + r.paidAmount, 0);
            const net = ob.totalCost - ob.discount;
            const currentRemaining = Math.max(0, net - totalPaidSoFar);

            // If payment exceeds this specific obligation's remaining debt, the obligation is fully settled
            // and the excess amount naturally remains as general credit in the patient's unified account balance.
            remainingAfter = Math.max(0, currentRemaining - paymentAmt);

            // If debtDueDate is provided and obligation still has remaining debt, update obligation.dueDate
            if (data.debtDueDate && remainingAfter > 0) {
              const newDue = toStandardJalaliDbDate(data.debtDueDate);
              db.update(financialObligations).set({ dueDate: newDue }).where(eq(financialObligations.id, ob.id)).run();
            }
          } else {
            // No obligation exists (or general prepayment/credit)
            remainingAfter = 0;
          }

          // Determine method
          let method = data.paymentMethod || 'cash';
          if (data.posAccount) {
            if (data.posAccount.includes('نقد')) method = 'cash';
            else if (data.posAccount.includes('کارت به کارت')) method = 'card_transfer';
            else if (data.practice === 'aesthetic') method = 'pos_aesthetic';
            else if (data.practice === 'laser') method = 'pos_laser';
            else method = 'pos_dental';
          }

          // Insert Payment Receipt
          db.insert(paymentReceipts).values({
            id: receiptId,
            obligationId: targetObId,
            patientId: data.patientId,
            appointmentId: data.appointmentId || ob?.appointmentId || null,
            practice: data.practice,
            recordDate: recDate,
            serviceDate: data.serviceDate ? toStandardJalaliDbDate(data.serviceDate) : (ob?.serviceDate || recDate),
            paidAmount: paymentAmt,
            paymentMethod: method,
            paymentAccountId: data.paymentAccountId || null,
            posAccount: data.posAccount || (paymentAmt === 0 ? 'تعیین سررسید بدهی' : (method === 'cash' ? 'نقد' : 'صندوق نقدی مطب')),
            timestamp: data.timestamp || '12:00',
            debtDueDate: remainingAfter > 0 ? (data.debtDueDate ? toStandardJalaliDbDate(data.debtDueDate) : ob?.dueDate || null) : null,
            notes: data.notes || (paymentAmt > 0 ? 'ثبت دریافت وجه' : 'تعیین سررسید بدهی بدون دریافت وجه')
          }).run();

          // Ensure practice membership
          const existingMem = db.select().from(patientPracticeMemberships)
            .where(and(eq(patientPracticeMemberships.patientId, data.patientId), eq(patientPracticeMemberships.practice, data.practice)))
            .get();
          if (!existingMem) {
            db.insert(patientPracticeMemberships).values({
              patientId: data.patientId,
              practice: data.practice,
              physicalFileNumber: null,
              joinedAt: recDate
            }).run();
          }
        })();
      } catch (txnErr: any) {
        if (txnErr.message?.startsWith('OVERPAYMENT:')) {
          return reply.status(400).send({
            success: false,
            error: txnErr.message.replace('OVERPAYMENT:', '')
          });
        }
        throw txnErr;
      }

      const currentUser = (request as any).user;
      const payPatient = db.select().from(patients).where(eq(patients.id, data.patientId)).get();
      logActivity({
        userId: currentUser?.id,
        username: currentUser?.username,
        userName: currentUser?.name,
        userRole: currentUser?.role,
        actionType: 'payment_received',
        actionCategory: 'finance',
        entityType: 'payment_receipt',
        entityId: receiptId,
        patientId: data.patientId,
        patientName: payPatient?.name || null,
        practice: data.practice,
        amount: paymentAmt,
        description: paymentAmt > 0
          ? `دریافت وجه / وصول بدهی از ${payPatient?.name || 'بیمار'} به مبلغ ${paymentAmt.toLocaleString('fa-IR')} تومان${data.posAccount ? ` (${data.posAccount})` : ''}`
          : `تعیین سررسید بدهی برای ${payPatient?.name || 'بیمار'}${data.debtDueDate ? ` (سررسید: ${data.debtDueDate})` : ''}`,
        details: {
          receiptId,
          obligationId: targetObId,
          paidAmount: paymentAmt,
          remainingDebt: remainingAfter,
          posAccount: data.posAccount || null,
          debtDueDate: data.debtDueDate || null,
          notes: data.notes || null
        }
      });

      return reply.status(201).send({
        success: true,
        data: {
          id: receiptId,
          obligationId: targetObId,
          patientId: data.patientId,
          practice: data.practice,
          paidAmount: paymentAmt,
          remainingDebt: remainingAfter
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در ثبت دریافت وجه'
      });
    }
  });

  // GET /api/finance/expenses
  fastify.get('/expenses', async (request, reply) => {
    try {
      const { practice } = request.query as { practice?: string };
      const allExps = getExpensesData(practice);

      return reply.send({
        success: true,
        data: allExps
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در دریافت لیست هزینه‌ها'
      });
    }
  });

  // POST /api/finance/expenses
  fastify.post('/expenses', async (request, reply) => {
    try {
      const result = createExpenseSchema.safeParse(request.body);
      if (!result.success) {
        return reply.status(400).send({
          success: false,
          error: 'اطلاعات ثبت هزینه معتبر نیست.',
          details: result.error.format()
        });
      }

      const data = result.data;
      const expId = data.id || `exp-${Date.now()}`;
      const stdDate = toStandardJalaliDbDate(data.date);

      db.insert(expenses).values({
        id: expId,
        title: data.title,
        category: data.category,
        amount: data.amount,
        date: stdDate,
        practice: data.practice,
        recordedBy: data.recordedBy,
        description: data.description || null,
        receiptNumber: data.receiptNumber || null
      }).run();

      const created = db.select().from(expenses).where(eq(expenses.id, expId)).get();

      const currentUser = (request as any).user;
      logActivity({
        userId: currentUser?.id,
        username: currentUser?.username,
        userName: currentUser?.name,
        userRole: currentUser?.role,
        actionType: 'expense_created',
        actionCategory: 'finance',
        entityType: 'expense',
        entityId: expId,
        practice: data.practice,
        amount: data.amount,
        description: `ثبت هزینه جاری: ${data.title} به مبلغ ${data.amount.toLocaleString('fa-IR')} تومان`,
        details: {
          expenseId: expId,
          title: data.title,
          category: data.category,
          amount: data.amount,
          date: stdDate
        }
      });

      return reply.status(201).send({
        success: true,
        data: created
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در ثبت هزینه جدید'
      });
    }
  });

  // PATCH /api/finance/expenses/:id
  fastify.patch('/expenses/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const existing = db.select().from(expenses).where(eq(expenses.id, id)).get();

      if (!existing) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'هزینه مورد نظر یافت نشد' }
        });
      }

      const rawBody = request.body as any;
      if (!rawBody || typeof rawBody !== 'object' || Object.keys(rawBody).length === 0) {
        return reply.status(400).send({
          success: false,
          error: { code: 'EMPTY_REQUEST', message: 'هیچ اطلاعاتی برای ویرایش ارسال نشده است' }
        });
      }

      // Check immutable fields
      if (rawBody.id !== undefined && rawBody.id !== existing.id) {
        return reply.status(400).send({
          success: false,
          error: { code: 'IMMUTABLE_FIELD', message: 'شناسه هزینه قابل تغییر نیست' }
        });
      }
      if (rawBody.recordedBy !== undefined && rawBody.recordedBy !== existing.recordedBy) {
        return reply.status(400).send({
          success: false,
          error: { code: 'IMMUTABLE_FIELD', message: 'ثبت‌کننده اولیه قابل تغییر نیست' }
        });
      }

      const parseResult = updateExpenseSchema.safeParse(rawBody);
      if (!parseResult.success) {
        const issue = parseResult.error.issues[0];
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: issue?.message || 'اطلاعات ارسالی نامعتبر است' }
        });
      }

      const body = parseResult.data;
      const origin = determineExpenseOrigin(existing);

      if (origin !== 'manual') {
        const hasFinancialChanges =
          (body.amount !== undefined && body.amount !== existing.amount) ||
          (body.category !== undefined && body.category !== existing.category) ||
          (body.practice !== undefined && body.practice !== existing.practice) ||
          (body.date !== undefined && toStandardJalaliDbDate(body.date) !== existing.date);

        if (hasFinancialChanges) {
          return reply.status(400).send({
            success: false,
            error: {
              code: 'FINANCIAL_FIELDS_LOCKED',
              message: 'فیلدهای مالی، تاریخ و مطب این هزینه به دلیل ماهیت خودکار یا نامشخص آن قابل ویرایش نیستند.'
            }
          });
        }
      }

      const updatedValues: Partial<typeof existing> = {};
      if (body.title !== undefined) updatedValues.title = body.title.trim();
      if (body.receiptNumber !== undefined) updatedValues.receiptNumber = body.receiptNumber ? body.receiptNumber.trim() : null;
      if (body.description !== undefined) updatedValues.description = body.description ? body.description.trim() : null;

      if (origin === 'manual') {
        if (body.amount !== undefined) updatedValues.amount = body.amount;
        if (body.category !== undefined) updatedValues.category = body.category;
        if (body.practice !== undefined) updatedValues.practice = body.practice;
        if (body.date !== undefined) updatedValues.date = toStandardJalaliDbDate(body.date);
      }

      if (Object.keys(updatedValues).length > 0) {
        db.update(expenses)
          .set(updatedValues)
          .where(eq(expenses.id, id))
          .run();
      }

      const updated = db.select().from(expenses).where(eq(expenses.id, id)).get();

      return reply.status(200).send({
        success: true,
        data: updated
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در ویرایش هزینه' }
      });
    }
  });

  // POST /api/finance/manual-debt - Register a manual debt obligation for a patient
  fastify.post('/manual-debt', async (request, reply) => {
    try {
      const body = request.body as {
        patientId: string;
        practice: 'aesthetic' | 'dental' | 'laser';
        amount: number;
        serviceName?: string;
        notes?: string;
        dueDate?: string;
      };

      if (!body.patientId || !body.amount || body.amount <= 0 || !body.practice) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_INPUT', message: 'اطلاعات بیمار، مطب و مبلغ بدهی الزامی است.' }
        });
      }

      const patient = db.select().from(patients).where(eq(patients.id, body.patientId)).get();
      if (!patient) {
        return reply.status(404).send({
          success: false,
          error: { code: 'PATIENT_NOT_FOUND', message: 'بیمار مورد نظر یافت نشد.' }
        });
      }

      const todayStr = getTodayJalaliStr();
      const obId = `ob-debt-${Date.now()}`;
      const serviceName = (body.serviceName || 'بدهی').trim();

      sqlite.transaction(() => {
        db.insert(financialObligations).values({
          id: obId,
          patientId: body.patientId,
          practice: body.practice,
          serviceDate: todayStr,
          recordDate: todayStr,
          serviceName: serviceName,
          totalCost: body.amount,
          discount: 0,
          netCost: body.amount,
          dueDate: body.dueDate || null,
          notes: body.notes || 'ثبت دستی بدهی'
        }).run();
      })();

      const currentUser = (request as any).user;
      logActivity({
        userId: currentUser?.id,
        username: currentUser?.username,
        userName: currentUser?.name,
        userRole: currentUser?.role,
        actionType: 'manual_debt',
        actionCategory: 'finance',
        entityType: 'obligation',
        entityId: obId,
        patientId: body.patientId,
        patientName: patient.name,
        practice: body.practice,
        amount: body.amount,
        description: `ثبت دستی بدهی برای ${patient.name} (${serviceName}) به مبلغ ${body.amount.toLocaleString('fa-IR')} تومان`,
        details: {
          obligationId: obId,
          serviceName,
          amount: body.amount,
          dueDate: body.dueDate || null
        }
      });

      return reply.send({
        success: true,
        data: {
          obligationId: obId,
          patientId: body.patientId,
          amount: body.amount,
          serviceName: serviceName
        },
        message: 'بدهی با موفقیت برای بیمار ثبت شد.'
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'خطا در ثبت بدهی بیمار' }
      });
    }
  });
}
