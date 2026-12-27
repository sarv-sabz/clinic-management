import { sqlite } from '../../config/database.js';
import crypto from 'crypto';
import moment from 'jalali-moment';
import ExcelJS from 'exceljs';

export interface LogActivityParams {
  userId?: string | null;
  username?: string | null;
  userName?: string | null;
  userRole?: string | null;
  actionType: string;
  actionCategory: 'auth' | 'appointment' | 'finance' | 'patient' | 'import' | 'system';
  entityType?: string | null;
  entityId?: string | null;
  patientId?: string | null;
  patientName?: string | null;
  practice?: string | null;
  amount?: number | null;
  description: string;
  details?: any;
}

export interface ActivityFilterParams {
  userId?: string;
  date?: string;
  startDate?: string;
  endDate?: string;
  category?: string;
  actionType?: string;
  limit?: number;
  offset?: number;
}

/**
 * Standardize any date string to English YYYY-MM-DD
 */
function toEnglishDigits(str: string): string {
  return str.replace(/[۰-۹]/g, (w) => (w.charCodeAt(0) - 1776).toString());
}

function cleanJalaliDate(d?: string): string | undefined {
  if (!d) return undefined;
  return toEnglishDigits(d).trim().replace(/\//g, '-');
}

/**
 * Convert any Date to Iran Standard Time (Asia/Tehran, UTC+03:30) Jalali date and HH:mm:ss time.
 * Independent of the Linux server's OS timezone.
 */
export function formatTehranJalaliDateTime(date: Date): { jalaliDate: string; timeStr: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);

  const get = (t: string) => parts.find(p => p.type === t)?.value || '00';
  const gy = get('year');
  const gm = get('month');
  const gd = get('day');
  const hh = get('hour') === '24' ? '00' : get('hour');
  const mm = get('minute');
  const ss = get('second');

  const jalaliDate = toEnglishDigits(moment(`${gy}-${gm}-${gd}`, 'YYYY-MM-DD').locale('fa').format('YYYY-MM-DD'));
  const timeStr = `${hh}:${mm}:${ss}`;
  return { jalaliDate, timeStr };
}

/**
 * Core activity logging function. Safely inserts log record without breaking main request.
 */
export function logActivity(params: LogActivityParams): void {
  try {
    const id = `act-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date();
    const { jalaliDate, timeStr } = formatTehranJalaliDateTime(now);
    const createdAt = now.toISOString();

    const stmt = sqlite.prepare(`
      INSERT INTO user_activity_logs (
        id, user_id, username, user_name, user_role,
        action_type, action_category, entity_type, entity_id,
        patient_id, patient_name, practice, amount,
        description, details_json, jalali_date, time_str, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      params.userId || 'system',
      params.username || 'سیستم',
      params.userName || params.username || 'سیستم',
      params.userRole || 'receptionist',
      params.actionType,
      params.actionCategory,
      params.entityType || null,
      params.entityId || null,
      params.patientId || null,
      params.patientName || null,
      params.practice || null,
      Math.round(params.amount || 0),
      params.description,
      params.details ? JSON.stringify(params.details) : null,
      jalaliDate,
      timeStr,
      createdAt
    );
  } catch (err) {
    console.error('[AuditService] Failed to record activity log:', err);
  }
}

/**
 * Retrieve activity logs and secretary KPI summaries for Doctor Panel.
 */
export function getActivityLogs(filters: ActivityFilterParams) {
  try {
    const conditions: string[] = [];
    const params: any[] = [];

    if (filters.userId && filters.userId !== 'all') {
      conditions.push('user_id = ?');
      params.push(filters.userId);
    }

    const singleDate = cleanJalaliDate(filters.date);
    const startDate = cleanJalaliDate(filters.startDate);
    const endDate = cleanJalaliDate(filters.endDate);

    if (singleDate) {
      conditions.push('jalali_date = ?');
      params.push(singleDate);
    } else if (startDate && endDate) {
      conditions.push('jalali_date >= ? AND jalali_date <= ?');
      params.push(startDate, endDate);
    } else if (startDate) {
      conditions.push('jalali_date >= ?');
      params.push(startDate);
    } else if (endDate) {
      conditions.push('jalali_date <= ?');
      params.push(endDate);
    }

    if (filters.category && filters.category !== 'all') {
      conditions.push('action_category = ?');
      params.push(filters.category);
    }

    if (filters.actionType && filters.actionType !== 'all') {
      conditions.push('action_type = ?');
      params.push(filters.actionType);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = Math.min(filters.limit || 150, 500);
    const offset = filters.offset || 0;

    // 1. Fetch Paginated Logs
    const logsQuery = `
      SELECT 
        id, user_id, username, user_name, user_role,
        action_type, action_category, entity_type, entity_id,
        patient_id, patient_name, practice, amount,
        description, details_json, jalali_date, time_str, created_at
      FROM user_activity_logs
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `;

    const rawLogs = sqlite.prepare(logsQuery).all(...params, limit, offset) as any[];

    const logs = rawLogs.map(row => {
      let details = null;
      if (row.details_json) {
        try { details = JSON.parse(row.details_json); } catch (_) {}
      }
      return {
        id: row.id,
        userId: row.user_id,
        username: row.username,
        userName: row.user_name,
        userRole: row.user_role,
        actionType: row.action_type,
        actionCategory: row.action_category,
        entityType: row.entity_type,
        entityId: row.entity_id,
        patientId: row.patient_id,
        patientName: row.patient_name,
        practice: row.practice,
        amount: Number(row.amount || 0),
        description: row.description,
        details,
        jalaliDate: row.jalali_date,
        timeStr: row.time_str,
        createdAt: row.created_at
      };
    });

    // 2. Total Count for Pagination
    const countQuery = `SELECT COUNT(*) as total FROM user_activity_logs ${whereClause}`;
    const totalCount = (sqlite.prepare(countQuery).get(...params) as any)?.total || 0;

    // 3. Overall KPI Summary for this Filter
    const summaryQuery = `
      SELECT 
        COUNT(*) as totalActions,
        SUM(CASE WHEN action_category = 'finance' AND action_type NOT IN ('expense_created', 'deposit_refunded', 'manual_debt') AND amount > 0 THEN amount ELSE 0 END) as totalCollected,
        SUM(CASE WHEN action_type = 'create_appointment' THEN 1 ELSE 0 END) as totalAppointments,
        SUM(CASE WHEN action_type = 'create_patient' THEN 1 ELSE 0 END) as totalNewPatients
      FROM user_activity_logs
      ${whereClause}
    `;
    const summaryRow = sqlite.prepare(summaryQuery).get(...params) as any;

    const summary = {
      totalActions: Number(summaryRow?.totalActions || 0),
      totalCollected: Number(summaryRow?.totalCollected || 0),
      totalAppointments: Number(summaryRow?.totalAppointments || 0),
      totalNewPatients: Number(summaryRow?.totalNewPatients || 0)
    };

    // 4. Per-Secretary Metrics (The 4 designated secretaries + any other receptionist)
    // Build date filter clause specifically for secretary KPI aggregation
    const dateConditions: string[] = [];
    const dateParams: any[] = [];
    if (singleDate) {
      dateConditions.push('jalali_date = ?');
      dateParams.push(singleDate);
    } else if (startDate && endDate) {
      dateConditions.push('jalali_date >= ? AND jalali_date <= ?');
      dateParams.push(startDate, endDate);
    } else if (startDate) {
      dateConditions.push('jalali_date >= ?');
      dateParams.push(startDate);
    } else if (endDate) {
      dateConditions.push('jalali_date <= ?');
      dateParams.push(endDate);
    }
    const dateWhere = dateConditions.length > 0 ? `WHERE ${dateConditions.join(' AND ')}` : '';

    const allSecretaries = sqlite.prepare(`
      SELECT id, username, name, role
      FROM users
      WHERE role = 'receptionist' AND username IN ('shojaii', 'rajabi', 'mirzaii', 'attar')
      ORDER BY 
        CASE username
          WHEN 'shojaii' THEN 1
          WHEN 'rajabi' THEN 2
          WHEN 'mirzaii' THEN 3
          WHEN 'attar' THEN 4
          ELSE 5
        END, name ASC
    `).all() as any[];

    const secretaryMetricsQuery = `
      SELECT 
        user_id,
        COUNT(*) as action_count,
        SUM(CASE WHEN action_category = 'finance' AND action_type NOT IN ('expense_created', 'deposit_refunded', 'manual_debt') AND amount > 0 THEN amount ELSE 0 END) as collected_amount,
        SUM(CASE WHEN action_type = 'create_appointment' THEN 1 ELSE 0 END) as appointment_count,
        SUM(CASE WHEN action_type = 'create_patient' THEN 1 ELSE 0 END) as new_patient_count,
        MAX(time_str) as last_active_time,
        MAX(jalali_date) as last_active_date
      FROM user_activity_logs
      ${dateWhere}
      GROUP BY user_id
    `;
    const metricsRows = sqlite.prepare(secretaryMetricsQuery).all(...dateParams) as any[];
    const metricsMap = new Map<string, any>();
    metricsRows.forEach(m => metricsMap.set(m.user_id, m));

    const secretaries = allSecretaries.map(sec => {
      const metric = metricsMap.get(sec.id) || {};
      return {
        id: sec.id,
        username: sec.username,
        name: sec.name,
        role: sec.role,
        actionCount: Number(metric.action_count || 0),
        collectedAmount: Number(metric.collected_amount || 0),
        appointmentCount: Number(metric.appointment_count || 0),
        newPatientCount: Number(metric.new_patient_count || 0),
        lastActiveTime: metric.last_active_time || null,
        lastActiveDate: metric.last_active_date || null
      };
    });

    return {
      logs,
      totalCount,
      summary,
      secretaries
    };
  } catch (err) {
    console.error('[AuditService] Failed to query activity logs:', err);
    throw err;
  }
}

export interface SecretaryExcelReportRow {
  practiceLabel: string;
  physicalFileNumber: string;
  patientName: string;
  visitDate: string;
  servicesLabel: string;
  totalServiceCost: number;
  paidAmount: number;
  accountLabel: string;
  bookingDate: string;
  settlementDate: string;
  nextAppointmentDate: string;
  dueDate: string;
  recordedByName: string;
  recordedByUserId: string | null;
  rowKind: 'checkout' | 'payment' | 'appointment' | 'walkin';
  isWalkIn?: boolean;
  sortDate: string;
}

function getPracticePersianLabel(practice?: string | null): string {
  if (practice === 'aesthetic') return 'پوست و زیبایی';
  if (practice === 'dental') return 'دندانپزشکی';
  if (practice === 'laser') return 'لیزر';
  if (practice === 'unified') return 'کلینیک مشترک';
  return practice || '-';
}

function extractJalaliDateFromAptId(aptId?: string | null): string {
  if (!aptId) return '-';
  const m = /^apt-(\d{13})/.exec(aptId);
  if (m) {
    const ts = Number(m[1]);
    if (ts >= 1700000000000 && ts <= 2100000000000) {
      return formatTehranJalaliDateTime(new Date(ts)).jalaliDate;
    }
  }
  return '-';
}

/**
 * Build comprehensive Excel report buffer for Doctor's Secretary Monitoring Panel.
 */
export async function buildSecretaryReportExcelBuffer(filters: ActivityFilterParams): Promise<Buffer> {
  const singleDate = cleanJalaliDate(filters.date);
  const startDate = cleanJalaliDate(filters.startDate);
  const endDate = cleanJalaliDate(filters.endDate);
  const filterUserId = filters.userId && filters.userId !== 'all' ? filters.userId : null;
  const filterCategory = filters.category && filters.category !== 'all' ? filters.category : 'all';

  const inDateRange = (rawDate?: string | null): boolean => {
    const d = cleanJalaliDate(rawDate || undefined);
    if (!d) return false;
    if (singleDate) return d === singleDate;
    if (startDate && endDate) return d >= startDate && d <= endDate;
    if (startDate) return d >= startDate;
    if (endDate) return d <= endDate;
    return true;
  };

  // Load lookup tables
  const allPatients = sqlite.prepare('SELECT id, file_number, name FROM patients').all() as any[];
  const patientMap = new Map<string, any>(allPatients.map(p => [p.id, p]));

  const allMems = sqlite.prepare('SELECT patient_id, practice, physical_file_number FROM patient_practice_memberships').all() as any[];
  const memMap = new Map<string, string>();
  for (const m of allMems) {
    if (m.physical_file_number) {
      memMap.set(`${m.patient_id}_${m.practice}`, m.physical_file_number);
    }
  }

  const allServices = sqlite.prepare('SELECT id, name FROM services').all() as any[];
  const serviceMap = new Map<string, string>(allServices.map(s => [s.id, s.name]));

  const allAppointments = sqlite.prepare('SELECT id, patient_id, service_id, practice, date, time_slot, status, notes FROM appointments').all() as any[];
  const aptMap = new Map<string, any>(allAppointments.map(a => [a.id, a]));

  // Index non-canceled appointments per patient+practice sorted by date ASC for "تاریخ نوبت بعدی"
  const aptsByPatientPractice = new Map<string, any[]>();
  for (const a of allAppointments) {
    if (a.status === 'canceled') continue;
    const key = `${a.patient_id}_${a.practice}`;
    const list = aptsByPatientPractice.get(key) || [];
    list.push(a);
    aptsByPatientPractice.set(key, list);
  }
  for (const [, list] of aptsByPatientPractice) {
    list.sort((x, y) => (x.date || '').localeCompare(y.date || '') || (x.time_slot || '').localeCompare(y.time_slot || ''));
  }

  const findNextAppointmentDate = (patientId?: string | null, practice?: string | null, visitDate?: string | null, currentAptId?: string | null): string => {
    if (!patientId || !practice || !visitDate) return '-';
    const cleanVisit = cleanJalaliDate(visitDate);
    if (!cleanVisit) return '-';
    const list = aptsByPatientPractice.get(`${patientId}_${practice}`) || [];
    // Prefer a follow-up appointment explicitly booked from this visit date
    const explicitFollowUp = list.find(a =>
      a.id !== currentAptId &&
      a.notes &&
      (a.notes.includes(`قبلی: ${cleanVisit}`) || a.notes.includes(`قبلی: ${cleanVisit.replace(/-/g, '/')}`))
    );
    if (explicitFollowUp) return explicitFollowUp.date;

    const nextApt = list.find(a => a.id !== currentAptId && cleanJalaliDate(a.date)! > cleanVisit);
    return nextApt ? nextApt.date : '-';
  };

  // Load activity logs for user attribution and booking dates
  const allLogs = sqlite.prepare(`
    SELECT id, user_id, username, user_name, user_role, action_type, action_category, entity_type, entity_id,
           patient_id, patient_name, practice, amount, description, details_json, jalali_date, time_str, created_at
    FROM user_activity_logs
    ORDER BY created_at ASC
  `).all() as any[];

  // Index non-Rajabi receptionist activity timestamps to fill empty users in 1405-09-01..1405-09-10
  const deskLogsByUser = new Map<string, { userId: string; userName: string; items: Array<{ ms: number; actionType: string }> }>();
  for (const l of allLogs) {
    if (l.user_role === 'receptionist' && l.username !== 'rajabi' && l.user_name && l.created_at) {
      const ms = Date.parse(l.created_at);
      if (!isNaN(ms)) {
        const entry = deskLogsByUser.get(l.user_name) || { userId: l.user_id, userName: l.user_name, items: [] as Array<{ ms: number; actionType: string }> };
        entry.items.push({ ms, actionType: l.action_type });
        deskLogsByUser.set(l.user_name, entry);
      }
    }
  }

  const inferHistoricalDeskUser = (rawDate?: string | null, refId?: string | null): { user_name: string; user_id: string } | null => {
    const d = cleanJalaliDate(rawDate || undefined);
    if (!d || d < '1405-09-01' || d > '1405-09-10') return null;
    const m = refId ? String(refId).match(/\d{13}/g) : null;
    const targetMs = m && m.length ? Number(m[m.length - 1]) : 0;
    if (!targetMs || targetMs < 1700000000000) return null;

    const candidates: Array<{ userName: string; userId: string; loggedIn: boolean; loginAge: number; nearest: number }> = [];
    for (const entry of deskLogsByUser.values()) {
      let lastAuth: { ms: number; actionType: string } | null = null;
      let lastSigMs = -Infinity;
      let nextSigMs = Infinity;
      for (const item of entry.items) {
        if (item.ms <= targetMs) {
          if (item.actionType === 'login' || item.actionType === 'logout') lastAuth = item;
          lastSigMs = item.ms;
        } else if (nextSigMs === Infinity) {
          nextSigMs = item.ms;
        }
      }
      const loggedIn = lastAuth?.actionType === 'login';
      const loginAge = lastAuth ? targetMs - lastAuth.ms : Infinity;
      const nearest = Math.min(targetMs - lastSigMs, nextSigMs - targetMs);
      candidates.push({ userName: entry.userName, userId: entry.userId, loggedIn, loginAge, nearest });
    }

    const active = candidates.filter(c => c.loggedIn && c.loginAge < 24 * 3600 * 1000);
    if (active.length === 1) return { user_name: active[0].userName, user_id: active[0].userId };
    if (active.length > 1) {
      active.sort((a, b) => a.nearest - b.nearest || a.loginAge - b.loginAge);
      return { user_name: active[0].userName, user_id: active[0].userId };
    }
    candidates.sort((a, b) => a.nearest - b.nearest);
    if (candidates.length > 0 && candidates[0].nearest < 6 * 3600 * 1000) {
      return { user_name: candidates[0].userName, user_id: candidates[0].userId };
    }
    return null;
  };

  const aptCreateLogMap = new Map<string, any>();
  const checkoutLogByAptMap = new Map<string, any>();
  const checkoutLogByObMap = new Map<string, any>();
  const receiptLogMap = new Map<string, any>();
  const depositLogMap = new Map<string, any>();
  const walkInLogMap = new Map<string, any>();

  for (const l of allLogs) {
    let details: any = null;
    if (l.details_json) {
      try { details = JSON.parse(l.details_json); } catch (_) {}
    }

    if ((l.action_type === 'create_appointment' || l.action_type === 'reschedule_appointment') && l.entity_id) {
      if (!aptCreateLogMap.has(l.entity_id)) {
        aptCreateLogMap.set(l.entity_id, l);
      }
    }

    if (l.action_type === 'checkout' || l.action_type === 'manual_debt') {
      if (l.entity_type === 'checkout' && l.entity_id) {
        checkoutLogByAptMap.set(l.entity_id, l);
      }
      if (details?.appointmentId) {
        checkoutLogByAptMap.set(details.appointmentId, l);
      }
      if (l.entity_type === 'obligation' && l.entity_id) {
        checkoutLogByObMap.set(l.entity_id, l);
      }
      if (details?.obligationId) {
        checkoutLogByObMap.set(details.obligationId, l);
      }
      if (Array.isArray(details?.obligationIds)) {
        for (const oid of details.obligationIds) {
          checkoutLogByObMap.set(oid, l);
        }
      }
    }

    if (l.action_type === 'walkin_visit') {
      if (l.entity_id) walkInLogMap.set(l.entity_id, l);
      if (details?.visitId) walkInLogMap.set(details.visitId, l);
    }

    if (l.action_type === 'convert_walkin') {
      if (l.entity_id) checkoutLogByObMap.set(l.entity_id, l);
      if (details?.obligationId) checkoutLogByObMap.set(details.obligationId, l);
      if (details?.visitId) walkInLogMap.set(details.visitId, l);
    }

    if (l.action_type === 'payment_received' || l.action_type === 'payment_collection') {
      if (l.entity_id) receiptLogMap.set(l.entity_id, l);
      if (details?.receiptId) receiptLogMap.set(details.receiptId, l);
    }

    if (l.action_type === 'deposit_received' || l.action_type === 'deposit_refunded') {
      if (details?.receiptId) receiptLogMap.set(details.receiptId, l);
      if (l.entity_id && !depositLogMap.has(`${l.action_type}:${l.entity_id}`)) {
        depositLogMap.set(`${l.action_type}:${l.entity_id}`, l);
      }
    }
  }

  const getPhysicalFile = (patientId?: string | null, practice?: string | null): string => {
    if (!patientId) return 'ثبت نشده';
    if (practice) {
      const pf = memMap.get(`${patientId}_${practice}`);
      if (pf) return pf;
    }
    // Fallback to any practice physical file (never fall back to internal CL- code)
    for (const p of ['aesthetic', 'dental', 'laser']) {
      const pf = memMap.get(`${patientId}_${p}`);
      if (pf) return pf;
    }
    return 'ثبت نشده';
  };

  const getAptBookingDate = (aptId?: string | null): string => {
    if (!aptId) return '-';
    const log = aptCreateLogMap.get(aptId);
    if (log?.jalali_date) return log.jalali_date;
    return extractJalaliDateFromAptId(aptId);
  };

  const allObligations = sqlite.prepare('SELECT * FROM financial_obligations').all() as any[];
  const obMap = new Map<string, any>(allObligations.map(o => [o.id, o]));

  const allReceipts = sqlite.prepare('SELECT * FROM payment_receipts').all() as any[];
  const receiptsByOb = new Map<string, any[]>();
  for (const r of allReceipts) {
    if (r.obligation_id) {
      const list = receiptsByOb.get(r.obligation_id) || [];
      list.push(r);
      receiptsByOb.set(r.obligation_id, list);
    }
  }

  const rows: SecretaryExcelReportRow[] = [];
  const consumedReceiptIds = new Set<string>();
  const coveredAppointmentIds = new Set<string>();

  // --- GROUP A: Financial Obligations (Checkouts / Services) in Date Range ---
  const obGroups = new Map<string, any[]>();
  for (const ob of allObligations) {
    if (!inDateRange(ob.record_date)) continue;
    const groupKey = ob.appointment_id ? `apt:${ob.appointment_id}:${ob.record_date}` : `ob:${ob.id}`;
    const list = obGroups.get(groupKey) || [];
    list.push(ob);
    obGroups.set(groupKey, list);
  }

  for (const [, obs] of obGroups) {
    const first = obs[0];
    const patient = patientMap.get(first.patient_id);
    const apt = first.appointment_id ? aptMap.get(first.appointment_id) : null;
    if (apt) coveredAppointmentIds.add(apt.id);

    const servicesLabel = obs.map(o => o.service_name).filter(Boolean).join('، ') || '-';
    const totalServiceCost = obs.reduce((s, o) => s + Number(o.net_cost ?? o.total_cost ?? 0), 0);

    // Collect receipts associated with this checkout (on the same record_date, plus deposit allocations)
    const groupReceipts: any[] = [];
    for (const ob of obs) {
      const linked = receiptsByOb.get(ob.id) || [];
      for (const r of linked) {
        if (r.record_date === ob.record_date) {
          groupReceipts.push(r);
          consumedReceiptIds.add(r.id);
        }
      }
    }

    const paidAmount = groupReceipts.reduce((s, r) => s + Number(r.paid_amount || 0), 0);
    const accountsSet = new Set<string>();
    for (const r of groupReceipts) {
      if (r.paid_amount !== 0 && r.pos_account) {
        accountsSet.add(r.pos_account);
      }
    }
    // Check if there was also a prior deposit linked to any obligation in this group
    let hasPriorDeposit = false;
    for (const ob of obs) {
      const linked = receiptsByOb.get(ob.id) || [];
      if (linked.some(r => r.receipt_type === 'deposit' && r.record_date < ob.record_date && r.paid_amount > 0)) {
        hasPriorDeposit = true;
      }
    }
    if (hasPriorDeposit && accountsSet.size === 0) {
      accountsSet.add('کسر از بیعانه');
    }

    const accountLabel = accountsSet.size > 0 ? Array.from(accountsSet).join(' + ') : '-';
    const visitDate = apt?.date || first.service_date || first.record_date || '-';
    const bookingDate = getAptBookingDate(apt?.id);
    const settlementDate = first.record_date || '-';
    const nextAppointmentDate = findNextAppointmentDate(first.patient_id, first.practice, visitDate, apt?.id);
    const dueDate = obs.map(o => o.due_date).find(Boolean) || groupReceipts.map(r => r.debt_due_date).find(Boolean) || '-';

    let matchedLog = (apt && checkoutLogByAptMap.get(apt.id)) || null;
    if (!matchedLog) {
      for (const ob of obs) {
        if (checkoutLogByObMap.has(ob.id)) {
          matchedLog = checkoutLogByObMap.get(ob.id);
          break;
        }
      }
    }
    const isConvertedWalkIn = obs.some(ob => String(ob.id).startsWith('ob-wiv-'));
    if (!matchedLog && isConvertedWalkIn) {
      for (const ob of obs) {
        const wivId = String(ob.id).replace(/^ob-wiv-/, '');
        if (walkInLogMap.has(wivId)) {
          matchedLog = walkInLogMap.get(wivId);
          break;
        }
      }
    }
    // Fallback for historical rows (e.g. 1-9 Azar before checkout logging): use appointment creator log
    if (!matchedLog && apt && aptCreateLogMap.has(apt.id)) {
      matchedLog = aptCreateLogMap.get(apt.id);
    }
    // Historical 1-10 Azar empty-user gap fallback: infer active non-Rajabi front-desk receptionist
    if (!matchedLog && !isConvertedWalkIn) {
      matchedLog = inferHistoricalDeskUser(first.record_date, first.id);
    }

    rows.push({
      practiceLabel: getPracticePersianLabel(first.practice),
      physicalFileNumber: getPhysicalFile(first.patient_id, first.practice),
      patientName: patient?.name || 'بیمار نامشخص',
      visitDate,
      servicesLabel,
      totalServiceCost,
      paidAmount,
      accountLabel,
      bookingDate,
      settlementDate,
      nextAppointmentDate,
      dueDate,
      recordedByName: matchedLog?.user_name || (isConvertedWalkIn ? 'مراجعه آزاد' : '-'),
      recordedByUserId: matchedLog?.user_id || null,
      rowKind: 'checkout',
      isWalkIn: isConvertedWalkIn,
      sortDate: settlementDate
    });
  }

  // --- GROUP B: Standalone / Subsequent Payment Receipts (Debt Collections, Deposits, Refunds) ---
  for (const r of allReceipts) {
    if (consumedReceiptIds.has(r.id)) continue;
    if (!inDateRange(r.record_date)) continue;
    if (Number(r.paid_amount || 0) === 0 && !r.debt_due_date) continue;

    const patient = patientMap.get(r.patient_id);
    const ob = r.obligation_id ? obMap.get(r.obligation_id) : null;
    const apt = (r.appointment_id ? aptMap.get(r.appointment_id) : null) || (ob?.appointment_id ? aptMap.get(ob.appointment_id) : null);

    let servicesLabel = r.notes || 'دریافت وجه / وصول بدهی';
    if (r.receipt_type === 'normal' && ob?.service_name && !servicesLabel.includes(ob.service_name)) {
      servicesLabel = `وصول بدهی (${ob.service_name})`;
    }

    const visitDate = r.service_date || apt?.date || ob?.service_date || r.record_date || '-';
    const bookingDate = getAptBookingDate(apt?.id);
    const settlementDate = r.record_date || '-';
    const nextAppointmentDate = findNextAppointmentDate(r.patient_id, r.practice, visitDate, apt?.id);
    const dueDate = r.debt_due_date || ob?.due_date || '-';

    let matchedLog = receiptLogMap.get(r.id) || null;
    if (!matchedLog && r.deposit_id) {
      const logKey = r.receipt_type === 'refund' ? `deposit_refunded:${r.deposit_id}` : `deposit_received:${r.deposit_id}`;
      matchedLog = depositLogMap.get(logKey) || null;
    }
    if (!matchedLog) {
      matchedLog = inferHistoricalDeskUser(r.record_date, r.id);
    }

    rows.push({
      practiceLabel: getPracticePersianLabel(r.practice),
      physicalFileNumber: getPhysicalFile(r.patient_id, r.practice),
      patientName: patient?.name || 'بیمار نامشخص',
      visitDate,
      servicesLabel,
      totalServiceCost: 0,
      paidAmount: Number(r.paid_amount || 0),
      accountLabel: r.pos_account || '-',
      bookingDate,
      settlementDate,
      nextAppointmentDate,
      dueDate,
      recordedByName: matchedLog?.user_name || '-',
      recordedByUserId: matchedLog?.user_id || null,
      rowKind: 'payment',
      sortDate: settlementDate
    });
  }

  // --- GROUP B2: Independent Walk-In Visits in Date Range ---
  const allWalkIns = sqlite.prepare("SELECT * FROM walk_in_visits WHERE status = 'independent'").all() as any[];
  for (const w of allWalkIns) {
    if (!inDateRange(w.visit_date)) continue;
    const matchedLog = walkInLogMap.get(w.id) || null;
    const srvLabel = w.service_name === 'مراجعه آزاد' ? 'مراجعه آزاد' : `${w.service_name} (مراجعه آزاد)`;
    rows.push({
      practiceLabel: getPracticePersianLabel(w.practice),
      physicalFileNumber: 'ثبت نشده',
      patientName: w.patient_name || 'بیمار نامشخص',
      visitDate: w.visit_date || '-',
      servicesLabel: srvLabel,
      totalServiceCost: Number(w.amount || 0),
      paidAmount: Number(w.amount || 0),
      accountLabel: w.pos_account || '-',
      bookingDate: w.visit_date || '-',
      settlementDate: w.visit_date || '-',
      nextAppointmentDate: '-',
      dueDate: '-',
      recordedByName: matchedLog?.user_name || 'مراجعه آزاد',
      recordedByUserId: matchedLog?.user_id || null,
      rowKind: 'walkin',
      isWalkIn: true,
      sortDate: w.visit_date || '-'
    });
  }

  // --- GROUP C: Appointments Logged in Date Range (not already covered by a Checkout row) ---
  const seenAptIdsInGroupC = new Set<string>();
  for (let i = allLogs.length - 1; i >= 0; i--) {
    const l = allLogs[i];
    if (!['create_appointment', 'reschedule_appointment', 'cancel_appointment'].includes(l.action_type)) continue;
    if (!inDateRange(l.jalali_date)) continue;
    if (l.entity_id && (coveredAppointmentIds.has(l.entity_id) || seenAptIdsInGroupC.has(l.entity_id))) continue;
    if (l.entity_id) seenAptIdsInGroupC.add(l.entity_id);

    let details: any = null;
    if (l.details_json) {
      try { details = JSON.parse(l.details_json); } catch (_) {}
    }

    const apt = l.entity_id ? aptMap.get(l.entity_id) : null;
    const patientId = l.patient_id || apt?.patient_id;
    const practice = l.practice || apt?.practice;
    const patient = patientId ? patientMap.get(patientId) : null;
    const srvName = apt?.service_id ? serviceMap.get(apt.service_id) : (details?.serviceId ? serviceMap.get(details.serviceId) : null);
    const actionLabel = l.action_type === 'cancel_appointment' ? 'لغو نوبت' : l.action_type === 'reschedule_appointment' ? 'جابجایی نوبت' : 'ثبت نوبت';
    const servicesLabel = srvName ? `${srvName} (${actionLabel})` : actionLabel;

    const visitDate = apt?.date || details?.date || l.jalali_date || '-';
    const bookingDate = l.jalali_date || '-';
    const nextAppointmentDate = findNextAppointmentDate(patientId, practice, visitDate, apt?.id);

    rows.push({
      practiceLabel: getPracticePersianLabel(practice),
      physicalFileNumber: getPhysicalFile(patientId, practice),
      patientName: l.patient_name || patient?.name || 'بیمار نامشخص',
      visitDate,
      servicesLabel,
      totalServiceCost: 0,
      paidAmount: 0,
      accountLabel: '-',
      bookingDate,
      settlementDate: '-',
      nextAppointmentDate,
      dueDate: '-',
      recordedByName: l.user_name || '-',
      recordedByUserId: l.user_id || null,
      rowKind: 'appointment',
      sortDate: bookingDate
    });
  }

  // Apply category and userId filters
  const filteredRows = rows.filter(r => {
    if (filterCategory === 'finance' && r.rowKind === 'appointment') return false;
    if (filterCategory === 'appointment' && r.rowKind === 'payment') return false;
    if (filterUserId && r.recordedByUserId !== filterUserId) return false;
    return true;
  });

  // Sort DESC by sortDate then visitDate
  filteredRows.sort((a, b) => (b.sortDate || '').localeCompare(a.sortDate || '') || (b.visitDate || '').localeCompare(a.visitDate || ''));

  // Build Excel workbook with ExcelJS
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'سامانه مدیریت کلینیک';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('گزارش عملکرد و مراجعات', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }]
  });

  sheet.columns = [
    { header: 'مطب', key: 'practiceLabel', width: 18 },
    { header: 'شماره پرونده فیزیکی مریض', key: 'physicalFileNumber', width: 22 },
    { header: 'اسم مریض', key: 'patientName', width: 24 },
    { header: 'تاریخ مراجعه', key: 'visitDate', width: 15 },
    { header: 'خدمت/خدمتهای ثبت شده', key: 'servicesLabel', width: 34 },
    { header: 'مبلغ کل خدمت', key: 'totalServiceCost', width: 18 },
    { header: 'مبلغ پرداخت شده', key: 'paidAmount', width: 18 },
    { header: 'حساب انتخاب شده', key: 'accountLabel', width: 22 },
    { header: 'تاریخ ثبت نوبت', key: 'bookingDate', width: 15 },
    { header: 'تاریخ تسویه نوبت', key: 'settlementDate', width: 15 },
    { header: 'تاریخ نوبت بعدی', key: 'nextAppointmentDate', width: 15 },
    { header: 'تاریخ سر رسید', key: 'dueDate', width: 15 },
    { header: 'یوزر ثبت کننده', key: 'recordedByName', width: 20 }
  ];

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.height = 30;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Tahoma', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF0D9488' } },
      bottom: { style: 'medium', color: { argb: 'FF115E59' } },
      left: { style: 'thin', color: { argb: 'FF0D9488' } },
      right: { style: 'thin', color: { argb: 'FF0D9488' } }
    };
  });

  let sumTotalServiceCost = 0;
  let sumPaidAmount = 0;

  filteredRows.forEach((row, idx) => {
    sumTotalServiceCost += row.totalServiceCost;
    sumPaidAmount += row.paidAmount;

    const excelRow = sheet.addRow({
      practiceLabel: row.practiceLabel,
      physicalFileNumber: row.physicalFileNumber,
      patientName: row.patientName,
      visitDate: row.visitDate,
      servicesLabel: row.servicesLabel,
      totalServiceCost: row.totalServiceCost,
      paidAmount: row.paidAmount,
      accountLabel: row.accountLabel,
      bookingDate: row.bookingDate,
      settlementDate: row.settlementDate,
      nextAppointmentDate: row.nextAppointmentDate,
      dueDate: row.dueDate,
      recordedByName: row.recordedByName
    });

    excelRow.height = 24;
    const isEven = idx % 2 === 1;
    const isWalkInRow = Boolean(row.isWalkIn || row.rowKind === 'walkin');
    excelRow.eachCell((cell, colNumber) => {
      cell.font = {
        name: 'Tahoma',
        size: 10,
        bold: isWalkInRow && colNumber === 13,
        color: { argb: isWalkInRow && colNumber === 13 ? 'FF1D4ED8' : 'FF1E293B' }
      };
      if (isWalkInRow) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
      } else if (isEven) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      cell.alignment = { vertical: 'middle', horizontal: colNumber === 5 ? 'right' : 'center', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };
      if (colNumber === 6 || colNumber === 7) {
        cell.numFmt = '#,##0';
        if (colNumber === 7 && Number(cell.value) > 0) {
          cell.font = { name: 'Tahoma', size: 10, bold: true, color: { argb: 'FF047857' } };
        }
      }
    });
  });

  // Add Totals Row
  const totalRow = sheet.addRow({
    practiceLabel: 'جمع کل',
    physicalFileNumber: `${filteredRows.length} ردیف`,
    patientName: '',
    visitDate: '',
    servicesLabel: '',
    totalServiceCost: sumTotalServiceCost,
    paidAmount: sumPaidAmount,
    accountLabel: '',
    bookingDate: '',
    settlementDate: '',
    nextAppointmentDate: '',
    dueDate: '',
    recordedByName: ''
  });
  totalRow.height = 28;
  totalRow.eachCell((cell, colNumber) => {
    cell.font = { name: 'Tahoma', size: 11, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF94A3B8' } },
      bottom: { style: 'medium', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
    };
    if (colNumber === 6 || colNumber === 7) {
      cell.numFmt = '#,##0';
    }
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
