import { getActivityLogs, buildSecretaryReportExcelBuffer } from '../audit/audit.service.js';
import { buildFinancialMasterExcelBuffer } from './financialMasterExcel.service.js';
import { FastifyInstance } from 'fastify';
import { db, sqlite } from '../../config/database.js';
import { financialObligations, paymentReceipts } from '../../db/schema/finance.js';
import { expenses } from '../../db/schema/expenses.js';
import { appointments } from '../../db/schema/appointments.js';
import { patients, patientPracticeMemberships } from '../../db/schema/patients.js';
import { services } from '../../db/schema/services.js';
import { paymentAccounts } from '../../db/schema/paymentAccounts.js';
import { clinicCommitments } from '../../db/schema/commitments.js';
import { inventoryItems } from '../../db/schema/inventory.js';
import { doctors } from '../../db/schema/doctors.js';
import { toStandardJalaliDbDate, addDaysToJalaliDbDate } from '../../utils/dateUtils.js';
import moment from 'jalali-moment';
import crypto from 'crypto';

function getTodayJalaliStr(): string {
  return moment().locale('fa').format('YYYY-MM-DD');
}

function getDateRangeForPeriod(period: string, customStart?: string, customEnd?: string): { startDate: string; endDate: string } {
  const today = moment().locale('fa');
  const todayStr = today.format('YYYY-MM-DD');

  if (period === 'today') {
    return { startDate: todayStr, endDate: todayStr };
  }
  if (period === 'this_week') {
    const m = moment().locale('fa');
    const startOfWeek = m.clone().startOf('week').format('YYYY-MM-DD');
    const endOfWeek = m.clone().endOf('week').format('YYYY-MM-DD');
    return { startDate: startOfWeek, endDate: endOfWeek };
  }
  if (period === 'this_month') {
    const m = moment().locale('fa');
    const startOfMonth = m.clone().startOf('jMonth').format('YYYY-MM-DD');
    const endOfMonth = m.clone().endOf('jMonth').format('YYYY-MM-DD');
    return { startDate: startOfMonth, endDate: endOfMonth };
  }
  if (period === 'last_month') {
    const m = moment().locale('fa').subtract(1, 'jMonth');
    const startOfMonth = m.clone().startOf('jMonth').format('YYYY-MM-DD');
    const endOfMonth = m.clone().endOf('jMonth').format('YYYY-MM-DD');
    return { startDate: startOfMonth, endDate: endOfMonth };
  }
  if (period === 'current_year') {
    const m = moment().locale('fa');
    const jYear = m.jYear();
    return {
      startDate: `${jYear}-01-01`,
      endDate: `${jYear}-12-29`
    };
  }
  if (period === 'custom' && customStart && customEnd) {
    return {
      startDate: toStandardJalaliDbDate(customStart),
      endDate: toStandardJalaliDbDate(customEnd)
    };
  }
  const m = moment().locale('fa');
  return {
    startDate: m.clone().startOf('jMonth').format('YYYY-MM-DD'),
    endDate: m.clone().endOf('jMonth').format('YYYY-MM-DD')
  };
}

export async function doctorRouter(fastify: FastifyInstance) {
  // ==========================================
  // 1. DOCTOR PERSONAL BANK ACCOUNTS
  // ==========================================
  fastify.get('/personal-accounts', async (request, reply) => {
    try {
      const { doctorId } = request.query as { doctorId?: string };
      // Shared clinic panel: 'unified' aggregates all clinic personal accounts; a concrete doctorId is only an operational filter.
      const filterByDoctor = Boolean(doctorId) && doctorId !== 'unified';
      const doctorClause = filterByDoctor ? 'WHERE doctor_id = ?' : '';
      const doctorParams: string[] = filterByDoctor && doctorId ? [doctorId] : [];
      const rows = sqlite.prepare(`
        SELECT * FROM doctor_personal_accounts 
        ${doctorClause}
        ORDER BY created_at ASC
      `).all(...doctorParams);
      return reply.send({ success: true, data: rows });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در دریافت حساب‌های شخصی پزشک' });
    }
  });

  fastify.post('/personal-accounts', async (request, reply) => {
    try {
      const body = request.body as {
        doctorId?: string;
        name: string;
        bankName?: string;
        accountNumber?: string;
        cardNumber?: string;
        initialBalance?: number;
      };

      if (!body.name) {
        return reply.status(400).send({ success: false, error: 'نام حساب الزامی است' });
      }

      if (body.initialBalance !== undefined && (isNaN(Number(body.initialBalance)) || Number(body.initialBalance) < 0)) {
        return reply.status(400).send({ success: false, error: 'موجودی اولیه حساب نمی‌تواند منفی باشد' });
      }

      const id = 'doc-acc-' + crypto.randomUUID().substring(0, 8);
      const doctorId = body.doctorId || 'doc-1';
      const initialBalance = Number(body.initialBalance) || 0;
      const now = new Date().toISOString();

      sqlite.prepare(`
        INSERT INTO doctor_personal_accounts (id, doctor_id, name, bank_name, account_number, card_number, initial_balance, current_balance, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, doctorId, body.name, body.bankName || null, body.accountNumber || null, body.cardNumber || null, initialBalance, initialBalance, now);

      const created = sqlite.prepare('SELECT * FROM doctor_personal_accounts WHERE id = ?').get(id);
      return reply.send({ success: true, data: created });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در ثبت حساب شخصی جدید' });
    }
  });

  fastify.patch('/personal-accounts/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const body = request.body as {
        name?: string;
        bankName?: string;
        accountNumber?: string;
        cardNumber?: string;
        currentBalance?: number;
      };

      const existing = sqlite.prepare('SELECT * FROM doctor_personal_accounts WHERE id = ?').get(id);
      if (!existing) {
        return reply.status(404).send({ success: false, error: 'حساب یافت نشد' });
      }

      sqlite.prepare(`
        UPDATE doctor_personal_accounts 
        SET name = COALESCE(?, name),
            bank_name = COALESCE(?, bank_name),
            account_number = COALESCE(?, account_number),
            card_number = COALESCE(?, card_number),
            current_balance = COALESCE(?, current_balance)
        WHERE id = ?
      `).run(body.name || null, body.bankName || null, body.accountNumber || null, body.cardNumber || null, body.currentBalance !== undefined ? body.currentBalance : null, id);

      const updated = sqlite.prepare('SELECT * FROM doctor_personal_accounts WHERE id = ?').get(id);
      return reply.send({ success: true, data: updated });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در ویرایش حساب شخصی' });
    }
  });

  fastify.delete('/personal-accounts/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      sqlite.prepare('DELETE FROM doctor_personal_accounts WHERE id = ?').run(id);
      return reply.send({ success: true });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در حذف حساب شخصی' });
    }
  });

  // ==========================================
  // 2. DOCTOR PERSONAL TRANSACTIONS
  // ==========================================
  fastify.get('/personal-transactions', async (request, reply) => {
    try {
      const { doctorId = 'doc-1', type, startDate, endDate, accountId } = request.query as {
        doctorId?: string;
        type?: string;
        startDate?: string;
        endDate?: string;
        accountId?: string;
      };

      let query = `
        SELECT t.*, a.name as account_name, a2.name as to_account_name 
        FROM doctor_personal_transactions t
        LEFT JOIN doctor_personal_accounts a ON t.account_id = a.id
        LEFT JOIN doctor_personal_accounts a2 ON t.to_account_id = a2.id
        WHERE t.doctor_id = ?
      `;
      const params: any[] = [doctorId];

      if (type && type !== 'all') {
        query += ' AND t.type = ?';
        params.push(type);
      }
      if (startDate) {
        query += ' AND t.date >= ?';
        params.push(startDate);
      }
      if (endDate) {
        query += ' AND t.date <= ?';
        params.push(endDate);
      }
      if (accountId && accountId !== 'all') {
        query += ' AND (t.account_id = ? OR t.to_account_id = ?)';
        params.push(accountId, accountId);
      }

      query += ' ORDER BY t.date DESC, t.created_at DESC';

      const rows = sqlite.prepare(query).all(...params);
      return reply.send({ success: true, data: rows });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در دریافت تراکنش‌های شخصی پزشک' });
    }
  });

  fastify.post('/personal-transactions', async (request, reply) => {
    try {
      const body = request.body as {
        doctorId?: string;
        type: 'income' | 'expense' | 'transfer' | 'clinic_settlement';
        category: string;
        amount: number;
        date: string;
        accountId?: string;
        toAccountId?: string;
        title: string;
        description?: string;
        referenceNumber?: string;
      };

      if (!body.title || body.amount === undefined || body.amount === null || !body.date || !body.type) {
        return reply.status(400).send({ success: false, error: 'عنوان، مبلغ، تاریخ و نوع تراکنش الزامی هستند' });
      }

      const rawAmount = Number(body.amount);
      if (isNaN(rawAmount) || rawAmount === 0) {
        return reply.status(400).send({ success: false, error: 'عنوان، مبلغ، تاریخ و نوع تراکنش الزامی هستند' });
      }

      if (rawAmount < 0) {
        return reply.status(400).send({ success: false, error: 'مبلغ تراکنش نمی‌تواند منفی باشد' });
      }

      const id = 'doc-tx-' + crypto.randomUUID().substring(0, 8);
      const doctorId = body.doctorId || 'doc-1';
      const amount = rawAmount;
      const now = new Date().toISOString();

      // Begin transaction to guarantee balance consistency
      const insertTx = sqlite.transaction(() => {
        sqlite.prepare(`
          INSERT INTO doctor_personal_transactions (
            id, doctor_id, type, category, amount, date, account_id, to_account_id, title, description, reference_number, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id, doctorId, body.type, body.category || 'سایر', amount, body.date,
          body.accountId || null, body.toAccountId || null, body.title,
          body.description || null, body.referenceNumber || null, now
        );

        // Adjust balances
        if (body.accountId) {
          if (body.type === 'income' || body.type === 'clinic_settlement') {
            sqlite.prepare('UPDATE doctor_personal_accounts SET current_balance = current_balance + ? WHERE id = ?').run(amount, body.accountId);
          } else if (body.type === 'expense') {
            sqlite.prepare('UPDATE doctor_personal_accounts SET current_balance = current_balance - ? WHERE id = ?').run(amount, body.accountId);
          } else if (body.type === 'transfer' && body.toAccountId) {
            sqlite.prepare('UPDATE doctor_personal_accounts SET current_balance = current_balance - ? WHERE id = ?').run(amount, body.accountId);
            sqlite.prepare('UPDATE doctor_personal_accounts SET current_balance = current_balance + ? WHERE id = ?').run(amount, body.toAccountId);
          }
        }
      });

      insertTx();

      const created = sqlite.prepare('SELECT * FROM doctor_personal_transactions WHERE id = ?').get(id);
      return reply.send({ success: true, data: created });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در ثبت تراکنش شخصی' });
    }
  });

  fastify.delete('/personal-transactions/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const tx = sqlite.prepare('SELECT * FROM doctor_personal_transactions WHERE id = ?').get(id) as any;
      if (!tx) {
        return reply.status(404).send({ success: false, error: 'تراکنش یافت نشد' });
      }

      const revertTx = sqlite.transaction(() => {
        // Revert balance adjustments
        if (tx.account_id) {
          if (tx.type === 'income' || tx.type === 'clinic_settlement') {
            sqlite.prepare('UPDATE doctor_personal_accounts SET current_balance = current_balance - ? WHERE id = ?').run(tx.amount, tx.account_id);
          } else if (tx.type === 'expense') {
            sqlite.prepare('UPDATE doctor_personal_accounts SET current_balance = current_balance + ? WHERE id = ?').run(tx.amount, tx.account_id);
          } else if (tx.type === 'transfer' && tx.to_account_id) {
            sqlite.prepare('UPDATE doctor_personal_accounts SET current_balance = current_balance + ? WHERE id = ?').run(tx.amount, tx.account_id);
            sqlite.prepare('UPDATE doctor_personal_accounts SET current_balance = current_balance - ? WHERE id = ?').run(tx.amount, tx.to_account_id);
          }
        }
        sqlite.prepare('DELETE FROM doctor_personal_transactions WHERE id = ?').run(id);
      });

      revertTx();
      return reply.send({ success: true });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در حذف تراکنش' });
    }
  });

  // ==========================================
  // 3. DOCTOR PERSONAL COMMITMENTS, CHECKS & INSTALLMENTS
  // ==========================================
  fastify.get('/personal-commitments', async (request, reply) => {
    try {
      const { doctorId, type, status } = request.query as {
        doctorId?: string;
        type?: string;
        status?: string;
      };

      const todayStr = getTodayJalaliStr();

      // Shared clinic panel: 'unified' lists both doctors' commitments; a concrete doctorId is only an operational filter.
      let query = `
        SELECT c.*, a.name as account_name 
        FROM doctor_commitments c
        LEFT JOIN doctor_personal_accounts a ON c.account_id = a.id
        WHERE 1 = 1
      `;
      const params: any[] = [];
      if (doctorId && doctorId !== 'unified') {
        query += ' AND c.doctor_id = ?';
        params.push(doctorId);
      }

      if (type && type !== 'all') {
        query += ' AND c.type = ?';
        params.push(type);
      }
      if (status && status !== 'all') {
        if (status === 'overdue') {
          query += " AND c.status NOT IN ('paid', 'cancelled', 'canceled') AND c.due_date < ?";
          params.push(todayStr);
        } else {
          query += ' AND c.status = ?';
          params.push(status);
        }
      }

      query += ' ORDER BY c.due_date ASC, c.created_at DESC';

      const rows = sqlite.prepare(query).all(...params) as any[];

      // Attach installments count and upcoming installment
      for (const row of rows) {
        const installments = sqlite.prepare(`
          SELECT * FROM doctor_commitment_installments 
          WHERE commitment_id = ? 
          ORDER BY installment_number ASC
        `).all(row.id) as any[];

        row.installments = installments;
        row.paidInstallmentsCount = installments.filter(i => i.status === 'paid').length;
        row.nextDueInstallment = installments.find(i => i.status !== 'paid');

        // Check if overdue (stored dates may contain Persian digits; compare in the standard DB format)
        if (row.status !== 'paid' && toStandardJalaliDbDate(row.due_date) < todayStr) {
          row.isOverdue = true;
        }
      }

      return reply.send({ success: true, data: rows });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در دریافت تعهدات و اقساط شخصی' });
    }
  });

  fastify.post('/personal-commitments', async (request, reply) => {
    try {
      const body = request.body as {
        doctorId?: string;
        title: string;
        type: 'debt' | 'installment' | 'check_payable' | 'check_receivable' | 'commitment';
        counterparty: string;
        totalAmount: number;
        startDate: string;
        dueDate: string;
        totalInstallments?: number;
        installmentAmount?: number;
        frequency?: string;
        checkNumber?: string;
        accountId?: string;
        notes?: string;
      };

      if (!body.title || !body.totalAmount || !body.counterparty || !body.dueDate) {
        return reply.status(400).send({ success: false, error: 'عنوان، طرف حساب، مبلغ کل و تاریخ سررسید الزامی هستند' });
      }

      // Explicit Doctor ID validation: reject missing, unified, or nonexistent doctor IDs
      if (!body.doctorId || body.doctorId === 'unified') {
        return reply.status(400).send({
          success: false,
          error: 'انتخاب پزشک متعهد الزامی است و نمی‌تواند شناسه کلی کلینیک (unified) باشد'
        });
      }

      const doctor = sqlite.prepare('SELECT id FROM doctors WHERE id = ?').get(body.doctorId) as any;
      if (!doctor) {
        return reply.status(400).send({
          success: false,
          error: 'شناسه پزشک انتخاب‌شده نامعتبر است یا در سیستم یافت نشد'
        });
      }
      const doctorId = body.doctorId;

      // Explicit frequency validation: reject unsupported frequencies
      const frequency = body.frequency || 'monthly';
      const validFrequencies = ['monthly', 'quarterly', 'yearly'];
      if (!validFrequencies.includes(frequency)) {
        return reply.status(400).send({
          success: false,
          error: 'دوره اقساط نامعتبر است. مقادیر مجاز: ماهانه (monthly)، سه‌ماهه (quarterly)، سالانه (yearly)'
        });
      }

      const id = 'doc-cmt-' + crypto.randomUUID().substring(0, 8);
      const totalAmount = Math.abs(Number(body.totalAmount));
      const totalInstallments = Math.max(1, Number(body.totalInstallments) || 1);
      const installmentAmount = Number(body.installmentAmount) || Math.round(totalAmount / totalInstallments);
      const now = new Date().toISOString();

      const standardStartDate = toStandardJalaliDbDate(body.startDate || body.dueDate);
      const standardDueDate = toStandardJalaliDbDate(body.dueDate);

      const insertTx = sqlite.transaction(() => {
        sqlite.prepare(`
          INSERT INTO doctor_commitments (
            id, doctor_id, title, type, counterparty, total_amount, paid_amount, remaining_amount,
            start_date, due_date, total_installments, installment_amount, frequency, status,
            check_number, account_id, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)
        `).run(
          id, doctorId, body.title, body.type, body.counterparty, totalAmount, totalAmount,
          standardStartDate || standardDueDate, standardDueDate, totalInstallments, installmentAmount, frequency,
          body.checkNumber || null, body.accountId || null, body.notes || null, now
        );

        // Generate schedule for installments with proper Jalali calendar arithmetic
        let curDue = moment.from(standardStartDate || standardDueDate, 'fa', 'YYYY-MM-DD');
        if (!curDue.isValid()) {
          curDue = moment().locale('fa');
        }
        for (let i = 1; i <= totalInstallments; i++) {
          const instId = 'doc-inst-' + crypto.randomUUID().substring(0, 8);
          const instDueDate = curDue.locale('fa').format('YYYY-MM-DD');
          sqlite.prepare(`
            INSERT INTO doctor_commitment_installments (
              id, commitment_id, installment_number, amount, due_date, paid_amount, status, created_at
            ) VALUES (?, ?, ?, ?, ?, 0, 'pending', ?)
          `).run(instId, id, i, installmentAmount, instDueDate, now);

          // Advance date for next installment based on explicit frequency
          if (frequency === 'monthly') {
            curDue = curDue.clone().add(1, 'jMonth');
          } else if (frequency === 'quarterly') {
            curDue = curDue.clone().add(3, 'jMonth');
          } else if (frequency === 'yearly') {
            curDue = curDue.clone().add(1, 'jYear');
          }
        }
      });

      insertTx();

      const created = sqlite.prepare('SELECT * FROM doctor_commitments WHERE id = ?').get(id);
      return reply.send({ success: true, data: created });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در ثبت تعهد یا قسط جدید' });
    }
  });

  fastify.get('/personal-commitments/:id/installments', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const rows = sqlite.prepare(`
        SELECT i.*, a.name as payment_account_name 
        FROM doctor_commitment_installments i
        LEFT JOIN doctor_personal_accounts a ON i.payment_account_id = a.id
        WHERE i.commitment_id = ?
        ORDER BY i.installment_number ASC
      `).all(id);
      return reply.send({ success: true, data: rows });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در دریافت جدول اقساط' });
    }
  });

  fastify.post('/personal-commitments/:id/pay-installment', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const body = request.body as {
        installmentId: string;
        paidAmount?: number;
        paidDate?: string;
        paymentAccountId?: string;
        notes?: string;
      };

      const commitment = sqlite.prepare('SELECT * FROM doctor_commitments WHERE id = ?').get(id) as any;
      if (!commitment) {
        return reply.status(404).send({ success: false, error: 'تعهد یافت نشد' });
      }

      const installment = sqlite.prepare('SELECT * FROM doctor_commitment_installments WHERE id = ?').get(body.installmentId) as any;
      if (!installment) {
        return reply.status(404).send({ success: false, error: 'قسط مورد نظر یافت نشد' });
      }

      const payAmount = Number(body.paidAmount) || installment.amount;
      const payDate = body.paidDate || getTodayJalaliStr();
      const now = new Date().toISOString();

      const payTx = sqlite.transaction(() => {
        // 1. Update installment
        sqlite.prepare(`
          UPDATE doctor_commitment_installments 
          SET paid_amount = paid_amount + ?,
              paid_date = ?,
              payment_account_id = ?,
              status = 'paid',
              notes = COALESCE(?, notes)
          WHERE id = ?
        `).run(payAmount, payDate, body.paymentAccountId || null, body.notes || null, body.installmentId);

        // 2. Update commitment totals
        const newPaid = commitment.paid_amount + payAmount;
        const newRemaining = Math.max(0, commitment.total_amount - newPaid);
        const newStatus = newRemaining === 0 ? 'paid' : 'in_progress';

        sqlite.prepare(`
          UPDATE doctor_commitments 
          SET paid_amount = ?, remaining_amount = ?, status = ?
          WHERE id = ?
        `).run(newPaid, newRemaining, newStatus, id);

        // 3. Update personal bank account balance and record personal expense
        if (body.paymentAccountId) {
          sqlite.prepare(`
            UPDATE doctor_personal_accounts 
            SET current_balance = current_balance - ? 
            WHERE id = ?
          `).run(payAmount, body.paymentAccountId);

          const txId = 'doc-tx-' + crypto.randomUUID().substring(0, 8);
          sqlite.prepare(`
            INSERT INTO doctor_personal_transactions (
              id, doctor_id, type, category, amount, date, account_id, title, description, created_at
            ) VALUES (?, ?, 'expense', 'پرداخت قسط و تعهدات', ?, ?, ?, ?, ?, ?)
          `).run(
            txId, commitment.doctor_id, payAmount, payDate, body.paymentAccountId,
            `پرداخت قسط: ${commitment.title} (قسط شماره ${installment.installment_number})`,
            body.notes || `تسویه قسط ${commitment.counterparty}`, now
          );
        }
      });

      payTx();

      const updated = sqlite.prepare('SELECT * FROM doctor_commitments WHERE id = ?').get(id);
      return reply.send({ success: true, data: updated });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در ثبت پرداخت قسط' });
    }
  });

  fastify.delete('/personal-commitments/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      sqlite.prepare('DELETE FROM doctor_commitments WHERE id = ?').run(id);
      return reply.send({ success: true });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در حذف تعهد' });
    }
  });

  fastify.get('/personal-commitments/alerts', async (request, reply) => {
    try {
      const { doctorId } = request.query as { doctorId?: string };
      // Shared clinic panel: 'unified' aggregates both doctors; a concrete doctorId is only an operational filter.
      // 'unified' is never bound as a doctor_id in SQL.
      const filterByDoctor = Boolean(doctorId) && doctorId !== 'unified';
      const doctorClause = filterByDoctor ? 'c.doctor_id = ? AND ' : '';
      const doctorParams: string[] = filterByDoctor && doctorId ? [doctorId] : [];

      const todayStr = getTodayJalaliStr();
      // Jalali calendar arithmetic (the Jalali string was previously parsed as a Gregorian date).
      const in10DaysStr = addDaysToJalaliDbDate(todayStr, 10);
      if (!in10DaysStr) {
        throw new Error(`Unable to compute the 10-day alert window from "${todayStr}"`);
      }

      // Stored due dates may contain Persian digits / unpadded parts (date picker output is saved as-is),
      // so dates are normalized before comparison. Stored data is not modified.
      const due = (row: any) => toStandardJalaliDbDate(row.due_date);
      const byDueDate = (a: any, b: any) => (due(a) < due(b) ? -1 : due(a) > due(b) ? 1 : 0);

      // Unpaid commitments (exclude paid, cancelled, canceled)
      const openCommitments = sqlite.prepare(`
        SELECT c.*, a.name as account_name 
        FROM doctor_commitments c
        LEFT JOIN doctor_personal_accounts a ON c.account_id = a.id
        WHERE ${doctorClause}c.status NOT IN ('paid', 'cancelled', 'canceled')
      `).all(...doctorParams) as any[];

      // Overdue commitments
      const overdue = openCommitments.filter(c => due(c) < todayStr).sort(byDueDate);

      // Due soon commitments (today through today + 10 days, inclusive)
      const dueSoon = openCommitments.filter(c => due(c) >= todayStr && due(c) <= in10DaysStr).sort(byDueDate);

      // Due soon installments (unpaid, due on or before today + 10 days)
      const openInstallments = sqlite.prepare(`
        SELECT i.*, c.title as commitment_title, c.counterparty
        FROM doctor_commitment_installments i
        JOIN doctor_commitments c ON i.commitment_id = c.id
        WHERE ${doctorClause}i.status NOT IN ('paid', 'cancelled', 'canceled')
      `).all(...doctorParams) as any[];
      const dueSoonInstallments = openInstallments
        .filter(i => due(i) <= in10DaysStr)
        .sort(byDueDate)
        .slice(0, 10);

      return reply.send({
        success: true,
        data: {
          overdueCount: overdue.length,
          dueSoonCount: dueSoon.length,
          overdueItems: overdue,
          dueSoonItems: dueSoon,
          dueSoonInstallments
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در دریافت هشدارهای سررسید' });
    }
  });

  // ==========================================
  // 4. PATIENT RECORDS (CARD 2)
  // ==========================================
  fastify.get('/patients', async (request, reply) => {
    try {
      const { search = '', limit = 50, offset = 0 } = request.query as {
        search?: string;
        limit?: number;
        offset?: number;
      };

      let query = `
        SELECT p.*, 
          (SELECT COUNT(*) FROM appointments WHERE patient_id = p.id) as appointment_count,
          (SELECT COUNT(*) FROM clinical_examinations WHERE patient_id = p.id) as exam_count
        FROM patients p
      `;
      const params: any[] = [];

      if (search && search.trim()) {
        const s = `%${search.trim()}%`;
        query += ` WHERE p.name LIKE ? OR p.mobile LIKE ? OR p.national_id LIKE ? OR p.file_number LIKE ?`;
        params.push(s, s, s, s);
      }

      query += ` ORDER BY p.created_at DESC LIMIT ? OFFSET ?`;
      params.push(Number(limit) || 50, Number(offset) || 0);

      const rows = sqlite.prepare(query).all(...params);
      return reply.send({ success: true, data: rows });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در جستجوی بیماران' });
    }
  });

  fastify.get('/patients/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const patient = sqlite.prepare('SELECT * FROM patients WHERE id = ?').get(id);
      if (!patient) {
        return reply.status(404).send({ success: false, error: 'بیمار یافت نشد' });
      }

      const appointmentsList = sqlite.prepare(`
        SELECT a.*, s.name as service_name, d.name as doctor_name
        FROM appointments a
        LEFT JOIN services s ON a.service_id = s.id
        LEFT JOIN doctors d ON a.doctor_id = d.id
        WHERE a.patient_id = ?
        ORDER BY a.date DESC
      `).all(id);

      const obligations = sqlite.prepare(`
        SELECT o.*, s.name as service_name
        FROM financial_obligations o
        LEFT JOIN services s ON o.service_id = s.id
        WHERE o.patient_id = ?
        ORDER BY o.service_date DESC, o.record_date DESC
      `).all(id);

      const receipts = sqlite.prepare(`
        SELECT r.* 
        FROM payment_receipts r
        WHERE r.patient_id = ?
        ORDER BY r.record_date DESC
      `).all(id);

      const exams = sqlite.prepare(`
        SELECT e.*, d.name as doctor_name, s.name as recommended_service_name
        FROM clinical_examinations e
        LEFT JOIN doctors d ON e.doctor_id = d.id
        LEFT JOIN services s ON e.recommended_service_id = s.id
        WHERE e.patient_id = ?
        ORDER BY e.date DESC
      `).all(id);

      return reply.send({
        success: true,
        data: {
          patient,
          appointments: appointmentsList,
          obligations,
          receipts,
          examinations: exams
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در دریافت پرونده بیمار' });
    }
  });

  // ==========================================
  // 5. CLINICAL EXAMINATIONS & CONSULTATIONS (CARD 4)
  // ==========================================
  fastify.get('/examinations', async (request, reply) => {
    try {
      const { examType, doctorId, patientId, status } = request.query as {
        examType?: string;
        doctorId?: string;
        patientId?: string;
        status?: string;
      };

      let query = `
        SELECT e.*, p.name as patient_name, p.mobile as patient_mobile, p.file_number,
               d.name as doctor_name, s.name as recommended_service_name,
               a.date as converted_appointment_date, a.time_slot as converted_appointment_time
        FROM clinical_examinations e
        JOIN patients p ON e.patient_id = p.id
        JOIN doctors d ON e.doctor_id = d.id
        LEFT JOIN services s ON e.recommended_service_id = s.id
        LEFT JOIN appointments a ON e.converted_appointment_id = a.id
        WHERE 1=1
      `;
      const params: any[] = [];

      if (examType && examType !== 'all') {
        query += ' AND e.exam_type = ?';
        params.push(examType);
      }
      if (doctorId && doctorId !== 'unified') {
        query += ' AND e.doctor_id = ?';
        params.push(doctorId);
      }
      if (patientId) {
        query += ' AND e.patient_id = ?';
        params.push(patientId);
      }
      if (status && status !== 'all') {
        query += ' AND e.status = ?';
        params.push(status);
      }

      query += ' ORDER BY e.date DESC, e.created_at DESC';

      const rows = sqlite.prepare(query).all(...params);
      return reply.send({ success: true, data: rows });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در دریافت لیست معاینات و مشاوره‌ها' });
    }
  });

  fastify.post('/examinations', async (request, reply) => {
    try {
      const body = request.body as {
        patientId?: string;
        // Or create new patient if initial exam
        newPatient?: {
          name: string;
          mobile: string;
          nationalId?: string;
          primaryPractice?: string;
        };
        doctorId?: string;
        examType: 'initial' | 'regular' | 'consultation';
        date?: string;
        chiefComplaint?: string;
        findings?: string;
        diagnosis?: string;
        treatmentPlan?: string;
        recommendedServiceId?: string;
        notes?: string;
      };

      if (!body.examType) {
        return reply.status(400).send({ success: false, error: 'نوع معاینه الزامی است' });
      }

      let targetPatientId = body.patientId;
      const now = new Date().toISOString();
      const examDate = body.date || getTodayJalaliStr();
      const doctorId = body.doctorId || 'doc-1';

      // Safe patient handling
      if (!targetPatientId && body.newPatient) {
        // Check if patient with this mobile already exists to prevent duplicate files!
        const existing = sqlite.prepare('SELECT id, name FROM patients WHERE mobile = ?').get(body.newPatient.mobile) as any;
        if (existing) {
          targetPatientId = existing.id;
          console.log(`[Exam] Found existing patient by mobile: ${existing.name} (${existing.id})`);
        } else {
          // Create new patient safely
          const newId = 'pat-' + crypto.randomUUID().substring(0, 8);
          const fileNum = 'CL-' + Math.floor(100000 + Math.random() * 900000);
          sqlite.prepare(`
            INSERT INTO patients (id, name, mobile, national_id, file_number, primary_practice, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(
            newId, body.newPatient.name, body.newPatient.mobile,
            body.newPatient.nationalId || null, fileNum,
            body.newPatient.primaryPractice || 'aesthetic', now
          );
          targetPatientId = newId;
        }
      }

      if (!targetPatientId) {
        return reply.status(400).send({ success: false, error: 'بیمار مشخص نشده است' });
      }

      // Check whether this patient has prior visits:
      // If examType is 'initial', verify if patient is genuinely new
      const priorCount = sqlite.prepare('SELECT COUNT(*) as c FROM appointments WHERE patient_id = ?').get(targetPatientId) as { c: number };
      const actualExamType = (body.examType === 'initial' && priorCount.c > 0) ? 'regular' : body.examType;

      const id = 'exam-' + crypto.randomUUID().substring(0, 8);
      sqlite.prepare(`
        INSERT INTO clinical_examinations (
          id, patient_id, doctor_id, exam_type, date, chief_complaint, findings, diagnosis, treatment_plan,
          recommended_service_id, status, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)
      `).run(
        id, targetPatientId, doctorId, actualExamType, examDate,
        body.chiefComplaint || null, body.findings || null, body.diagnosis || null,
        body.treatmentPlan || null, body.recommendedServiceId || null, body.notes || null, now
      );

      const created = sqlite.prepare(`
        SELECT e.*, p.name as patient_name, d.name as doctor_name 
        FROM clinical_examinations e
        JOIN patients p ON e.patient_id = p.id
        JOIN doctors d ON e.doctor_id = d.id
        WHERE e.id = ?
      `).get(id);

      return reply.send({ success: true, data: created });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در ثبت معاینه / مشاوره' });
    }
  });

  fastify.post('/examinations/:id/convert-to-booking', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const body = request.body as {
        serviceId: string;
        date: string;
        timeSlot: string;
        duration?: number;
        cabinetNumber?: string;
        notes?: string;
      };

      const exam = sqlite.prepare('SELECT * FROM clinical_examinations WHERE id = ?').get(id) as any;
      if (!exam) {
        return reply.status(404).send({ success: false, error: 'معاینه / مشاوره یافت نشد' });
      }

      if (!body.serviceId || !body.date || !body.timeSlot) {
        return reply.status(400).send({ success: false, error: 'خدمت، تاریخ و ساعت نوبت الزامی هستند' });
      }

      const service = sqlite.prepare('SELECT * FROM services WHERE id = ?').get(body.serviceId) as any;
      const aptId = 'apt-' + crypto.randomUUID().substring(0, 8);
      const practice = service?.practice || 'aesthetic';

      const convertTx = sqlite.transaction(() => {
        // 1. Create Appointment
        sqlite.prepare(`
          INSERT INTO appointments (
            id, patient_id, doctor_id, service_id, practice, date, time_slot, duration,
            status, presence_status, notes, cabinet_number
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending', ?, ?)
        `).run(
          aptId, exam.patient_id, exam.doctor_id, body.serviceId, practice,
          body.date, body.timeSlot, Number(body.duration) || 30,
          body.notes || `رزرو نوبت تبدیل شده از مشاوره تاریخ ${exam.date}`,
          body.cabinetNumber || null
        );

        // 2. Update Examination status
        sqlite.prepare(`
          UPDATE clinical_examinations 
          SET status = 'converted', converted_appointment_id = ?
          WHERE id = ?
        `).run(aptId, id);
      });

      convertTx();

      return reply.send({ success: true, appointmentId: aptId });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در تبدیل مشاوره به نوبت رزرو' });
    }
  });

  // ==========================================
  // 6. COMPREHENSIVE FINANCIAL REPORT (CARD 1)
  // ==========================================
  fastify.get('/comprehensive-financial-report', async (request, reply) => {
    try {
      const {
        period = 'this_month',
        startDate: qStart,
        endDate: qEnd,
        doctorId = 'unified',
        source = 'all' // 'all' | 'clinic' | 'personal'
      } = request.query as {
        period?: string;
        startDate?: string;
        endDate?: string;
        doctorId?: string;
        source?: string;
      };

      const { startDate, endDate } = getDateRangeForPeriod(period, qStart, qEnd);

      // --- A) Clinic Finances (From Payment Receipts & Clinic Expenses) ---
      let targetPractice: 'aesthetic' | 'dental' | 'unified' = 'unified';
      if (doctorId === 'doc-1') targetPractice = 'aesthetic';
      else if (doctorId === 'doc-2') targetPractice = 'dental';

      const allReceipts = db.select().from(paymentReceipts).all();
      const allExpenses = db.select().from(expenses).all();

      const periodReceipts = allReceipts.filter(r => {
        if (targetPractice !== 'unified' && r.practice !== targetPractice) return false;
        return r.recordDate >= startDate && r.recordDate <= endDate;
      });

      let clinicTotalIncome = 0;
      for (const r of periodReceipts) {
        clinicTotalIncome += r.paidAmount;
      }

      const periodExpenses = allExpenses.filter(e => {
        if (targetPractice !== 'unified' && e.practice !== 'unified' && e.practice !== targetPractice) return false;
        return e.date >= startDate && e.date <= endDate;
      });

      let clinicTotalExpenses = 0;
      for (const e of periodExpenses) {
        if (targetPractice !== 'unified' && e.practice === 'unified') {
          clinicTotalExpenses += Math.round(e.amount / 2);
        } else {
          clinicTotalExpenses += e.amount;
        }
      }

      const clinicNetBalance = clinicTotalIncome - clinicTotalExpenses;

      // --- B) Doctor Personal Finances ---
      const personalQuery = `
        SELECT * FROM doctor_personal_transactions 
        WHERE date >= ? AND date <= ?
      `;
      const personalTx = sqlite.prepare(personalQuery).all(startDate, endDate) as any[];

      let personalIncome = 0;
      let personalExpenses = 0;
      let internalTransfers = 0;
      let clinicSettlementTotal = 0;

      for (const t of personalTx) {
        if (t.type === 'income') {
          personalIncome += t.amount;
        } else if (t.type === 'expense') {
          personalExpenses += t.amount;
        } else if (t.type === 'clinic_settlement') {
          clinicSettlementTotal += t.amount;
          // Clinic settlement is doctor personal income, but tracked distinctly to avoid double counting
          personalIncome += t.amount;
        } else if (t.type === 'transfer') {
          // Transfer between personal accounts is neutral cashflow!
          internalTransfers += t.amount;
        }
      }

      const personalNetBalance = personalIncome - personalExpenses;

      // --- C) Doctor Commitments & Unpaid Obligations (Separate from paid cash) ---
      const commitments = sqlite.prepare(`
        SELECT SUM(remaining_amount) as total_unpaid_commitments,
               SUM(paid_amount) as total_paid_commitments
        FROM doctor_commitments
        WHERE doctor_id = ?
      `).get(doctorId === 'doc-2' ? 'doc-2' : 'doc-1') as { total_unpaid_commitments: number; total_paid_commitments: number };

      const unpaidCommitmentsTotal = commitments?.total_unpaid_commitments || 0;

      // --- D) Consolidated View (Preventing Double Counting) ---
      // When combined:
      // Total Combined Cash Flow = (Clinic Net) + (Doctor Independent Personal Net)
      // If clinic settlement happened, it moved cash from clinic to doctor, so we do not count it twice!
      const consolidatedIncome = source === 'clinic' ? clinicTotalIncome : (source === 'personal' ? personalIncome : (clinicTotalIncome + (personalIncome - clinicSettlementTotal)));
      const consolidatedExpense = source === 'clinic' ? clinicTotalExpenses : (source === 'personal' ? personalExpenses : (clinicTotalExpenses + personalExpenses));
      const consolidatedNet = consolidatedIncome - consolidatedExpense;

      return reply.send({
        success: true,
        data: {
          period,
          startDate,
          endDate,
          source,
          doctorId,
          clinic: {
            income: clinicTotalIncome,
            expenses: clinicTotalExpenses,
            netBalance: clinicNetBalance,
            receiptsCount: periodReceipts.length,
            expensesCount: periodExpenses.length
          },
          personal: {
            income: personalIncome,
            expenses: personalExpenses,
            netBalance: personalNetBalance,
            clinicSettlement: clinicSettlementTotal,
            internalTransfers,
            txCount: personalTx.length
          },
          commitments: {
            unpaidDebtsRemaining: unpaidCommitmentsTotal,
            totalPaidHistorical: commitments?.total_paid_commitments || 0
          },
          consolidated: {
            totalIncome: consolidatedIncome,
            totalExpenses: consolidatedExpense,
            netBalance: consolidatedNet
          }
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در محاسبه گزارش مالی جامع' });
    }
  });

  // ==========================================
  // 7. CONVERSION ANALYTICS (CARD 4)
  // ==========================================
  fastify.get('/conversion-report', async (request, reply) => {
    try {
      const { followUpDays = 30, doctorId = 'unified' } = request.query as {
        followUpDays?: number;
        doctorId?: string;
      };

      const days = Number(followUpDays) || 30;
      const todayStr = getTodayJalaliStr();

      // Get all consultations/examinations
      let query = `
        SELECT e.*, p.name as patient_name, p.mobile as patient_mobile, p.file_number,
               s.name as recommended_service_name
        FROM clinical_examinations e
        JOIN patients p ON e.patient_id = p.id
        LEFT JOIN services s ON e.recommended_service_id = s.id
        WHERE 1=1
      `;
      const params: any[] = [];
      if (doctorId && doctorId !== 'unified') {
        query += ' AND e.doctor_id = ?';
        params.push(doctorId);
      }
      query += ' ORDER BY e.date DESC';

      const exams = sqlite.prepare(query).all(...params) as any[];

      let totalConsultations = exams.length;
      let convertedCount = 0;
      let pendingCount = 0;
      let expiredCount = 0;

      const detailedList: any[] = [];
      const serviceCounts: Record<string, number> = {};

      for (const e of exams) {
        let isConverted = e.status === 'converted' || Boolean(e.converted_appointment_id);
        let bookingDate = null;
        let bookedService = e.recommended_service_name || 'خدمت درمانی';

        if (e.converted_appointment_id) {
          const apt = sqlite.prepare(`
            SELECT a.date, s.name as service_name 
            FROM appointments a 
            LEFT JOIN services s ON a.service_id = s.id 
            WHERE a.id = ?
          `).get(e.converted_appointment_id) as any;
          if (apt) {
            bookingDate = apt.date;
            if (apt.service_name) bookedService = apt.service_name;
          }
        }

        const maxFollowUp = moment(e.date, 'YYYY-MM-DD').add(days, 'days').format('YYYY-MM-DD');

        if (isConverted) {
          convertedCount++;
          serviceCounts[bookedService] = (serviceCounts[bookedService] || 0) + 1;
        } else {
          if (todayStr <= maxFollowUp) {
            pendingCount++;
          } else {
            expiredCount++;
          }
        }

        detailedList.push({
          id: e.id,
          patientName: e.patient_name,
          mobile: e.patient_mobile,
          fileNumber: e.file_number || '-',
          examType: e.exam_type,
          examDate: e.date,
          isConverted,
          bookingDate,
          bookedService: isConverted ? bookedService : '-',
          maxFollowUpDate: maxFollowUp,
          status: isConverted ? 'converted' : (todayStr <= maxFollowUp ? 'pending' : 'expired')
        });
      }

      const conversionRate = totalConsultations > 0 ? Math.round((convertedCount / totalConsultations) * 1000) / 10 : 0;
      const topServices = Object.entries(serviceCounts).map(([name, count]) => ({ serviceName: name, count })).sort((a, b) => b.count - a.count);

      return reply.send({
        success: true,
        data: {
          summary: {
            totalConsultations,
            convertedCount,
            pendingCount,
            expiredCount,
            conversionRate
          },
          topServices,
          detailedList
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: 'خطا در محاسبه آمار تبدیل مشاوره' });
    }
  });

  // ==========================================
  // 8. ANNUAL FINANCIAL MATRIX REPORT (Existing)
  // ==========================================
  fastify.get('/financial-report', async (request, reply) => {
    try {
      const { year = moment().locale('fa').jYear().toString(), doctorId = 'unified' } = request.query as {
        year?: string;
        doctorId?: string;
      };

      const jalaliYear = parseInt(year, 10) || moment().locale('fa').jYear();

      const allReceipts = db.select().from(paymentReceipts).all();
      const allExpenses = db.select().from(expenses).all();

      const monthNames = [
        'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
        'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
      ];

      const monthlyRows: any[] = [];
      let cumulativeBalance = 0;

      let annualTotalIncome = 0;
      let annualTotalExpenses = 0;
      let annualAestheticIncome = 0;
      let annualDentalIncome = 0;

      const categoryAnnualMap = new Map<string, number>();

      for (let m = 1; m <= 12; m++) {
        const mStr = m.toString().padStart(2, '0');
        const startDay = '01';
        const endDay = m <= 6 ? '31' : (m <= 11 ? '30' : '29');

        const mStart = `${jalaliYear}-${mStr}-${startDay}`;
        const mEnd = `${jalaliYear}-${mStr}-${endDay}`;

        const mReceipts = allReceipts.filter(r => r.recordDate >= mStart && r.recordDate <= mEnd);
        let aesIncome = 0;
        let denIncome = 0;
        for (const r of mReceipts) {
          if (r.practice === 'aesthetic') aesIncome += r.paidAmount;
          else if (r.practice === 'dental') denIncome += r.paidAmount;
        }

        const mExpenses = allExpenses.filter(e => e.date >= mStart && e.date <= mEnd);
        let aesExp = 0;
        let denExp = 0;
        let sharedExp = 0;
        const categoryMonthMap: Record<string, number> = {};

        for (const e of mExpenses) {
          if (e.practice === 'aesthetic') aesExp += e.amount;
          else if (e.practice === 'dental') denExp += e.amount;
          else if (e.practice === 'unified') sharedExp += e.amount;

          categoryMonthMap[e.category] = (categoryMonthMap[e.category] || 0) + e.amount;
          categoryAnnualMap.set(e.category, (categoryAnnualMap.get(e.category) || 0) + e.amount);
        }

        let mIncome = aesIncome + denIncome;
        let mExpense = aesExp + denExp + sharedExp;

        if (doctorId === 'doc-1') {
          mIncome = aesIncome;
          mExpense = aesExp + Math.round(sharedExp / 2);
        } else if (doctorId === 'doc-2') {
          mIncome = denIncome;
          mExpense = denExp + Math.round(sharedExp / 2);
        }

        const netMonth = mIncome - mExpense;
        cumulativeBalance += netMonth;

        annualTotalIncome += mIncome;
        annualTotalExpenses += mExpense;
        annualAestheticIncome += aesIncome;
        annualDentalIncome += denIncome;

        monthlyRows.push({
          monthNumber: m,
          monthName: monthNames[m - 1],
          startDate: mStart,
          endDate: mEnd,
          aestheticIncome: aesIncome,
          dentalIncome: denIncome,
          totalIncome: mIncome,
          aestheticExpense: aesExp,
          dentalExpense: denExp,
          sharedExpense: sharedExp,
          totalExpense: mExpense,
          netBalance: netMonth,
          cumulativeBalance,
          categoryBreakdown: categoryMonthMap
        });
      }

      return reply.send({
        success: true,
        data: {
          year: jalaliYear,
          doctorId,
          monthlyRows,
          annualTotals: {
            totalIncome: annualTotalIncome,
            totalExpenses: annualTotalExpenses,
            netBalance: annualTotalIncome - annualTotalExpenses,
            aestheticIncome: annualAestheticIncome,
            dentalIncome: annualDentalIncome,
            categories: Object.fromEntries(categoryAnnualMap.entries())
          }
        }
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در تولید گزارش مالی ماتریسی'
      });
    }
  });

  // GET /api/doctor/activity-logs (Secretary Activity Monitoring & KPIs)
  fastify.get('/activity-logs', async (request, reply) => {
    try {
      const query = request.query as {
        userId?: string;
        date?: string;
        startDate?: string;
        endDate?: string;
        category?: string;
        actionType?: string;
        limit?: string;
        offset?: string;
      };

      const result = getActivityLogs({
        userId: query.userId,
        date: query.date,
        startDate: query.startDate,
        endDate: query.endDate,
        category: query.category,
        actionType: query.actionType,
        limit: query.limit ? parseInt(query.limit, 10) : 100,
        offset: query.offset ? parseInt(query.offset, 10) : 0
      });

      return reply.send({
        success: true,
        data: result
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در دریافت لاگ و عملکرد منشی‌ها'
      });
    }
  });

  // GET /api/doctor/activity-logs/export-excel (Download Excel Report)
  fastify.get('/activity-logs/export-excel', async (request, reply) => {
    try {
      const query = request.query as {
        userId?: string;
        date?: string;
        startDate?: string;
        endDate?: string;
        category?: string;
      };

      const buffer = await buildSecretaryReportExcelBuffer({
        userId: query.userId,
        date: query.date,
        startDate: query.startDate,
        endDate: query.endDate,
        category: query.category
      });

      const fileSuffix = query.startDate && query.endDate
        ? `${query.startDate}_to_${query.endDate}`
        : (query.date || getTodayJalaliStr());
      const safeName = `clinic-report-${fileSuffix.replace(/[^0-9a-zA-Z_-]/g, '-')}.xlsx`;

      reply
        .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .header('Content-Disposition', `attachment; filename="${safeName}"`)
        .header('Cache-Control', 'no-store');

      return reply.send(buffer);
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در تولید فایل اکسل گزارشات'
      });
    }
  });

  // GET /api/doctor/financial-master-excel (Download 5-Sheet Cash-Basis Financial Master Excel)
  fastify.get('/financial-master-excel', async (request, reply) => {
    try {
      const query = request.query as {
        date?: string;
        startDate?: string;
        endDate?: string;
      };

      const { buffer, filename } = await buildFinancialMasterExcelBuffer({
        date: query.date,
        startDate: query.startDate,
        endDate: query.endDate
      });

      reply
        .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .header('Content-Disposition', `attachment; filename="${filename}"`)
        .header('Cache-Control', 'no-store');

      return reply.send(buffer);
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در تولید فایل اکسل گزارش مالی جامع (۵ شیت)'
      });
    }
  });

}
