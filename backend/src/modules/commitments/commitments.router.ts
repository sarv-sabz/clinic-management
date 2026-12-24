import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db, sqlite } from '../../config/database';
import { clinicCommitments } from '../../db/schema/commitments';
import { doctors } from '../../db/schema/doctors';
import { paymentAccounts } from '../../db/schema/paymentAccounts';
import { expenses } from '../../db/schema/expenses';
import { eq, and, desc } from 'drizzle-orm';
import { toStandardJalaliDbDate } from '../../utils/dateUtils';
import { sanitizeFreeText } from '../../utils/validation';
import moment from 'jalali-moment';

function getTodayJalaliStr(): string {
  return moment().locale('fa').format('YYYY-MM-DD');
}

const createCommitmentSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1, 'عنوان تعهد الزامی است'),
  type: z.enum(['check_payable', 'check_receivable', 'installment', 'debt']),
  amount: z.number().min(1, 'مبلغ تعهد باید بیشتر از صفر باشد'),
  counterparty: z.string().min(1, 'طرف حساب الزامی است'),
  practice: z.enum(['aesthetic', 'dental', 'unified']),
  doctorId: z.string().optional().nullable(),
  dueDate: z.string().min(1, 'تاریخ سررسید الزامی است'),
  notes: z.string().optional().nullable().transform(val => sanitizeFreeText(val, 1000))
});

const payCommitmentSchema = z.object({
  paidDate: z.string().optional(),
  paymentAccountId: z.string().optional().nullable(),
  posAccount: z.string().optional().nullable(),
  recordAsExpense: z.boolean().optional().default(false),
  expenseCategory: z.string().optional().default('other'),
  notes: z.string().optional().nullable()
});

export async function commitmentsRouter(fastify: FastifyInstance) {
  // GET /api/commitments (List commitments with filters)
  fastify.get('/', async (request, reply) => {
    try {
      const { practice, doctorId, status, type, dueBefore, dueAfter } = request.query as {
        practice?: string;
        doctorId?: string;
        status?: string;
        type?: string;
        dueBefore?: string;
        dueAfter?: string;
      };

      let list = db.select().from(clinicCommitments).all();

      if (practice && practice !== 'unified') {
        list = list.filter(c => c.practice === practice || c.practice === 'unified');
      }
      if (doctorId) {
        list = list.filter(c => c.doctorId === doctorId);
      }
      if (type) {
        list = list.filter(c => c.type === type);
      }
      if (dueBefore) {
        const stdBefore = toStandardJalaliDbDate(dueBefore);
        list = list.filter(c => c.dueDate <= stdBefore);
      }
      if (dueAfter) {
        const stdAfter = toStandardJalaliDbDate(dueAfter);
        list = list.filter(c => c.dueDate >= stdAfter);
      }

      const todayStr = getTodayJalaliStr();

      // Dynamically calculate overdue status for pending items
      const enriched = list.map(c => {
        let effectiveStatus = c.status;
        if (c.status === 'pending' && c.dueDate < todayStr) {
          effectiveStatus = 'overdue';
        }
        return {
          ...c,
          status: effectiveStatus
        };
      });

      let finalList = enriched;
      if (status) {
        finalList = enriched.filter(c => c.status === status);
      }

      // Sort by due_date ASC for upcoming, then created_at DESC
      finalList.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.createdAt.localeCompare(a.createdAt));

      return reply.send({
        success: true,
        data: finalList
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در دریافت لیست تعهدات مالی'
      });
    }
  });

  // GET /api/commitments/summary (Key stats & alerts)
  fastify.get('/summary', async (request, reply) => {
    try {
      const { practice, doctorId } = request.query as { practice?: string; doctorId?: string };
      let list = db.select().from(clinicCommitments).all();

      if (practice && practice !== 'unified') {
        list = list.filter(c => c.practice === practice || c.practice === 'unified');
      }
      if (doctorId) {
        list = list.filter(c => c.doctorId === doctorId);
      }

      const todayStr = getTodayJalaliStr();
      const in7DaysStr = moment(todayStr, 'YYYY-MM-DD').add(7, 'days').format('YYYY-MM-DD');
      const in30DaysStr = moment(todayStr, 'YYYY-MM-DD').add(30, 'days').format('YYYY-MM-DD');

      let totalPayablePending = 0;
      let totalReceivablePending = 0;
      let totalOverdue = 0;
      let dueSoonCount = 0;
      let overdueCount = 0;
      let totalPaid = 0;

      for (const c of list) {
        const isOverdue = c.status === 'pending' && c.dueDate < todayStr;
        const isDueSoon = c.status === 'pending' && c.dueDate >= todayStr && c.dueDate <= in7DaysStr;

        if (c.status === 'paid') {
          totalPaid += c.amount;
        } else {
          if (c.type === 'check_receivable') {
            totalReceivablePending += c.amount;
          } else {
            totalPayablePending += c.amount;
          }

          if (isOverdue || c.status === 'overdue') {
            totalOverdue += c.amount;
            overdueCount++;
          }
          if (isDueSoon) {
            dueSoonCount++;
          }
        }
      }

      return reply.send({
        success: true,
        data: {
          totalPayablePending,
          totalReceivablePending,
          totalOverdue,
          dueSoonCount,
          overdueCount,
          totalPaid,
          netPendingObligations: totalPayablePending - totalReceivablePending
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در محاسبه خلاصه تعهدات'
      });
    }
  });

  // GET /api/commitments/:id
  fastify.get('/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const item = db.select().from(clinicCommitments).where(eq(clinicCommitments.id, id)).get();
      if (!item) {
        return reply.status(404).send({
          success: false,
          error: 'تعهد مورد نظر یافت نشد'
        });
      }

      const todayStr = getTodayJalaliStr();
      let status = item.status;
      if (item.status === 'pending' && item.dueDate < todayStr) {
        status = 'overdue';
      }

      return reply.send({
        success: true,
        data: {
          ...item,
          status
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در دریافت اطلاعات تعهد'
      });
    }
  });

  // POST /api/commitments (Create commitment)
  fastify.post('/', async (request, reply) => {
    try {
      const result = createCommitmentSchema.safeParse(request.body);
      if (!result.success) {
        return reply.status(400).send({
          success: false,
          error: 'اطلاعات تعهد معتبر نیست',
          details: result.error.format()
        });
      }

      const data = result.data;
      const id = data.id || `cmt-${Date.now()}`;
      const todayStr = getTodayJalaliStr();
      const stdDue = toStandardJalaliDbDate(data.dueDate);

      db.insert(clinicCommitments).values({
        id,
        title: data.title,
        type: data.type,
        amount: data.amount,
        counterparty: data.counterparty,
        practice: data.practice,
        doctorId: data.doctorId || null,
        dueDate: stdDue,
        status: stdDue < todayStr ? 'overdue' : 'pending',
        notes: data.notes || null,
        createdAt: todayStr
      }).run();

      const created = db.select().from(clinicCommitments).where(eq(clinicCommitments.id, id)).get();

      return reply.status(201).send({
        success: true,
        data: created
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در ثبت تعهد جدید'
      });
    }
  });

  // POST /api/commitments/:id/pay (Settle commitment)
  fastify.post('/:id/pay', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const item = db.select().from(clinicCommitments).where(eq(clinicCommitments.id, id)).get();

      if (!item) {
        return reply.status(404).send({
          success: false,
          error: 'تعهد مورد نظر یافت نشد'
        });
      }

      if (item.status === 'paid') {
        return reply.status(400).send({
          success: false,
          error: 'این تعهد قبلاً تسویه شده است'
        });
      }

      const parseRes = payCommitmentSchema.safeParse(request.body);
      const payData = parseRes.success ? parseRes.data : {
        paidDate: undefined,
        paymentAccountId: null,
        posAccount: null,
        recordAsExpense: false,
        expenseCategory: 'other',
        notes: null
      };

      const todayStr = getTodayJalaliStr();
      const paidDate = payData.paidDate ? toStandardJalaliDbDate(payData.paidDate) : todayStr;

      let history: any[] = [];
      try {
        history = JSON.parse(item.paymentHistory || '[]');
      } catch {
        history = [];
      }

      history.push({
        action: 'paid',
        date: paidDate,
        amount: item.amount,
        account: payData.posAccount || 'صندوق',
        notes: payData.notes || 'تسویه تعهد مالی'
      });

      sqlite.transaction(() => {
        // Update commitment
        db.update(clinicCommitments).set({
          status: 'paid',
          paidDate,
          paymentAccountId: payData.paymentAccountId || null,
          posAccount: payData.posAccount || null,
          paymentHistory: JSON.stringify(history),
          notes: payData.notes ? `${item.notes ? item.notes + ' - ' : ''}${payData.notes}` : item.notes
        }).where(eq(clinicCommitments.id, id)).run();

        // Optionally record as expense if requested and it's a payable item, without duplicate counting
        if (payData.recordAsExpense && (item.type === 'check_payable' || item.type === 'installment' || item.type === 'debt')) {
          const expId = `exp-cmt-${Date.now()}`;
          db.insert(expenses).values({
            id: expId,
            title: `پرداخت تعهد: ${item.title} (${item.counterparty})`,
            category: payData.expenseCategory || 'other',
            amount: item.amount,
            date: paidDate,
            practice: item.practice,
            recordedBy: 'پزشک مدیر',
            description: `سند تسویه تعهد ${item.id} - ${payData.notes || ''}`,
            receiptNumber: item.title
          }).run();
        }
      })();

      const updated = db.select().from(clinicCommitments).where(eq(clinicCommitments.id, id)).get();

      return reply.send({
        success: true,
        data: updated
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در ثبت تسویه تعهد'
      });
    }
  });

  // DELETE /api/commitments/:id
  fastify.delete('/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const item = db.select().from(clinicCommitments).where(eq(clinicCommitments.id, id)).get();

      if (!item) {
        return reply.status(404).send({
          success: false,
          error: 'تعهد مورد نظر یافت نشد'
        });
      }

      db.delete(clinicCommitments).where(eq(clinicCommitments.id, id)).run();

      return reply.send({
        success: true,
        message: 'تعهد با موفقیت حذف گردید'
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در حذف تعهد'
      });
    }
  });
}
