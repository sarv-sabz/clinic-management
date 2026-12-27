import ExcelJS from 'exceljs';
import moment from 'jalali-moment';
import { sqlite } from '../../config/database.js';
import { formatTehranJalaliDateTime } from '../audit/audit.service.js';

export interface FinancialMasterExcelFilters {
  startDate?: string;
  endDate?: string;
  date?: string;
}

interface CashBasisRow {
  date: string;         // YYYY/MM/DD
  sortDate: string;     // YYYY-MM-DD
  sortTs: number;
  patientName: string;
  fileNumber: string;
  practiceKey: string;
  practice: string;
  serviceName: string;
  serviceCost: number;
  paidAmount: number;
  account: string;
  recordedBy: string;
  rowType: 'service' | 'installment' | 'deposit' | 'walkin' | 'refund';
  refId: string;
}

interface LiveDebtorRow {
  patientId: string;
  patientName: string;
  mobile: string;
  fileNumber: string;
  practiceKey: string;
  practice: string;
  lastServiceDate: string;
  totalNet: number;
  totalPaid: number;
  debt: number;
  latestDueDate: string;
}

interface DayBucket {
  jalaliDbDate: string;     // YYYY-MM-DD
  jalaliDisplay: string;    // YYYY/MM/DD
  jYear: number;
  jMonth: number;
  jDay: number;
}

interface WeekGroup {
  name: string;
  range: string;
  days: DayBucket[];
}

const PRACTICE_FA: Record<string, string> = {
  aesthetic: 'زیبایی',
  dental: 'دندانپزشکی',
  laser: 'لیزر',
  unified: 'کلینیک مشترک'
};

const PERSIAN_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
];

const WEEK_ORDINALS = [
  'هفته اول',
  'هفته دوم',
  'هفته سوم',
  'هفته چهارم',
  'هفته پنجم',
  'هفته ششم'
];

function toEnglishDigits(str: string): string {
  return String(str || '').replace(/[۰-۹]/g, (w) => (w.charCodeAt(0) - 1776).toString());
}

function toFarsiDigits(val: string | number): string {
  const digits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(val).replace(/\d/g, (d) => digits[Number(d)]);
}

function cleanJalaliDate(d?: string): string | undefined {
  if (!d) return undefined;
  const cleaned = toEnglishDigits(d).trim().replace(/\//g, '-');
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(cleaned);
  if (!m) return undefined;
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

function fmtSlashDate(d?: string | null): string {
  if (!d) return '';
  return toEnglishDigits(d).trim().replace(/-/g, '/');
}

function extractTs(id?: string | null): number {
  const m = id ? id.match(/\d{13}/g) : null;
  return m && m.length ? Number(m[m.length - 1]) : 0;
}

function parseJalaliParts(dbDate: string): { year: number; month: number; day: number } {
  const [y, m, d] = dbDate.split('-').map(Number);
  return { year: y || 1405, month: m || 1, day: d || 1 };
}

function formatMillionShort(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    const str = Number.isInteger(m) ? String(m) : m.toFixed(1).replace(/\.0$/, '');
    return `${toFarsiDigits(str)}M`;
  }
  return toFarsiDigits(abs.toLocaleString('en-US'));
}

type DentalAccountBucket = 'pos' | 'iz' | 'refah' | 'melli' | 'cash' | 'other';

function classifyDentalAcc(acc?: string | null): DentalAccountBucket {
  if (!acc) return 'other';
  if (acc.includes('کارتخوان')) return 'pos';
  if (acc.includes('ایران زمین') || acc.includes('ایران‌زمین')) return 'iz';
  if (acc.includes('رفاه')) return 'refah';
  if (acc.includes('ملی')) return 'melli';
  if (acc.includes('نقد')) return 'cash';
  return 'other';
}

function addAccountSplit(map: Record<string, number>, row: CashBasisRow): void {
  if (row.paidAmount === 0) return;
  if (row.account && row.account.includes(' + ')) {
    let matchedAny = false;
    for (const part of row.account.split(' + ')) {
      const m = part.match(/^(.+)\s+\((-?[\d,]+)\)$/);
      if (m) {
        matchedAny = true;
        const name = m[1].trim();
        const amt = Number(m[2].replace(/,/g, ''));
        map[name] = (map[name] || 0) + amt;
      }
    }
    if (matchedAny) return;
  }
  const key = row.account || 'نامشخص';
  map[key] = (map[key] || 0) + row.paidAmount;
}

function colNumberToLetter(col: number): string {
  let n = col;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/*?:[\]]/g, '').trim();
  return cleaned.length <= 31 ? cleaned : cleaned.slice(0, 31).trim();
}

function buildDynamicWeeks(startDate: string, endDate: string, datesWithTx: Set<string>): WeekGroup[] {
  const startM = moment.from(startDate, 'fa', 'YYYY-MM-DD');
  const endM = moment.from(endDate, 'fa', 'YYYY-MM-DD');

  if (!startM.isValid() || !endM.isValid()) {
    const p = parseJalaliParts(startDate);
    return [{
      name: 'هفته اول',
      range: `${toFarsiDigits(p.day)} ${PERSIAN_MONTHS[p.month - 1] || ''}`.trim(),
      days: [{ jalaliDbDate: startDate, jalaliDisplay: fmtSlashDate(startDate), jYear: p.year, jMonth: p.month, jDay: p.day }]
    }];
  }

  const allRangeDays: Array<{ m: moment.Moment; dbDate: string; dow: number }> = [];
  const cur = startM.clone();
  let safety = 0;
  while (cur.isSameOrBefore(endM, 'day') && safety < 400) {
    const dbDate = toEnglishDigits(cur.locale('fa').format('YYYY-MM-DD'));
    allRangeDays.push({ m: cur.clone(), dbDate, dow: cur.day() });
    cur.add(1, 'day');
    safety++;
  }

  const singleDayRange = allRangeDays.length <= 1;
  const rawWeeks: DayBucket[][] = [];
  let currentWeek: DayBucket[] = [];

  for (const item of allRangeDays) {
    // Saturday (dow === 6) starts a new Iranian week
    if (item.dow === 6 && currentWeek.length > 0) {
      rawWeeks.push(currentWeek);
      currentWeek = [];
    }
    // Skip Fridays if no transactions occurred on that Friday (unless it's the only day in range)
    if (item.dow === 5 && !datesWithTx.has(item.dbDate) && !singleDayRange) {
      continue;
    }
    const p = parseJalaliParts(item.dbDate);
    currentWeek.push({
      jalaliDbDate: item.dbDate,
      jalaliDisplay: fmtSlashDate(item.dbDate),
      jYear: p.year,
      jMonth: p.month,
      jDay: p.day
    });
  }

  if (currentWeek.length > 0) {
    rawWeeks.push(currentWeek);
  }

  // Fallback if every day in range was an empty Friday
  if (rawWeeks.length === 0 && allRangeDays.length > 0) {
    const fallbackDays = allRangeDays.map(item => {
      const p = parseJalaliParts(item.dbDate);
      return {
        jalaliDbDate: item.dbDate,
        jalaliDisplay: fmtSlashDate(item.dbDate),
        jYear: p.year,
        jMonth: p.month,
        jDay: p.day
      };
    });
    rawWeeks.push(fallbackDays);
  }

  return rawWeeks.map((days, idx) => {
    const first = days[0];
    const last = days[days.length - 1];
    const name = WEEK_ORDINALS[idx] || `هفته ${toFarsiDigits(idx + 1)}`;
    let range: string;
    if (first.jalaliDbDate === last.jalaliDbDate) {
      range = `${toFarsiDigits(first.jDay)} ${PERSIAN_MONTHS[first.jMonth - 1] || ''}`.trim();
    } else if (first.jYear === last.jYear && first.jMonth === last.jMonth) {
      range = `${toFarsiDigits(first.jDay)} تا ${toFarsiDigits(last.jDay)} ${PERSIAN_MONTHS[first.jMonth - 1] || ''}`.trim();
    } else {
      range = `${toFarsiDigits(first.jDay)} ${PERSIAN_MONTHS[first.jMonth - 1] || ''} تا ${toFarsiDigits(last.jDay)} ${PERSIAN_MONTHS[last.jMonth - 1] || ''}`.trim();
    }
    return { name, range, days };
  });
}

export async function buildFinancialMasterExcelBuffer(filters: FinancialMasterExcelFilters): Promise<{
  buffer: Buffer;
  filename: string;
  meta: {
    startDate: string;
    endDate: string;
    rowCount: number;
    totalServiceCost: number;
    totalPaidAmount: number;
    liveDebtorCount: number;
    liveTotalUniqueDebt: number;
  };
}> {
  const todayJalali = formatTehranJalaliDateTime(new Date()).jalaliDate;

  const singleDate = cleanJalaliDate(filters.date);
  let start = cleanJalaliDate(filters.startDate) || singleDate;
  let end = cleanJalaliDate(filters.endDate) || singleDate;

  if (!start && !end) {
    // Default to current Jalali month
    const m = moment.from(todayJalali, 'fa', 'YYYY-MM-DD');
    start = toEnglishDigits(m.clone().startOf('jMonth').locale('fa').format('YYYY-MM-DD'));
    end = toEnglishDigits(m.clone().endOf('jMonth').locale('fa').format('YYYY-MM-DD'));
  } else if (start && !end) {
    end = start;
  } else if (!start && end) {
    start = end;
  }

  let START = start!;
  let END = end!;
  if (START > END) {
    const tmp = START;
    START = END;
    END = tmp;
  }

  // Determine period titles (single month vs custom range)
  const sp = parseJalaliParts(START);
  const ep = parseJalaliParts(END);
  const isSingleMonth = sp.year === ep.year && sp.month === ep.month;
  const monthNameFa = PERSIAN_MONTHS[sp.month - 1] || '';
  const periodTitleShort = isSingleMonth
    ? `${monthNameFa} ${toFarsiDigits(sp.year)}`
    : `${fmtSlashDate(START)} تا ${fmtSlashDate(END)}`;
  const periodRangeShortFa = isSingleMonth
    ? (sp.day === ep.day
      ? `${toFarsiDigits(sp.day)} ${monthNameFa}`
      : `${toFarsiDigits(sp.day)} تا ${toFarsiDigits(ep.day)} ${monthNameFa}`)
    : `${toFarsiDigits(fmtSlashDate(START))} تا ${toFarsiDigits(fmtSlashDate(END))}`;
  const sheet1Name = sanitizeSheetName(isSingleMonth ? `گزارش مالی ${monthNameFa} ${sp.year}` : 'گزارش مالی بازه انتخابی');
  const sheet3Name = sanitizeSheetName(isSingleMonth ? `خلاصه گزارش ${monthNameFa}` : 'خلاصه گزارش مالی');

  // =========================================================================
  // LOAD BASE TABLES
  // =========================================================================
  const patientMap = new Map<string, { id: string; name: string; mobile: string }>(
    (sqlite.prepare('SELECT id, name, mobile FROM patients').all() as any[]).map(p => [p.id, p])
  );

  const fileNumMap = new Map<string, string>();
  for (const m of sqlite.prepare('SELECT patient_id, practice, physical_file_number FROM patient_practice_memberships').all() as any[]) {
    fileNumMap.set(
      `${m.patient_id}|${m.practice}`,
      m.physical_file_number && String(m.physical_file_number).trim() ? String(m.physical_file_number).trim() : ''
    );
  }

  const accMap = new Map<string, string>(
    (sqlite.prepare('SELECT id, name FROM payment_accounts').all() as any[]).map(a => [a.id, a.name])
  );

  // 3-tier user lookup from user_activity_logs:
  // 1. Direct finance logs (checkout, manual_debt, payment_received/payment_collection, deposit_received/deposit_refunded)
  // 2. create_appointment
  // 3. reschedule_appointment
  const obUserMap = new Map<string, string>();
  const recUserMap = new Map<string, string>();
  const depUserMap = new Map<string, string>();
  const depRefundUserMap = new Map<string, string>();
  const walkInUserMap = new Map<string, string>();
  const aptCheckoutUserMap = new Map<string, string>();
  const aptCreateUserMap = new Map<string, string>();
  const aptRescheduleUserMap = new Map<string, string>();

  const allActivityLogs = sqlite.prepare(
    'SELECT user_id, username, user_name, user_role, action_category, action_type, entity_type, entity_id, details_json, created_at FROM user_activity_logs ORDER BY created_at ASC'
  ).all() as any[];

  // Index non-Rajabi receptionist activity timestamps to fill empty users in 1405-09-01..1405-09-10
  const deskLogsByUser = new Map<string, Array<{ ms: number; actionType: string }>>();
  for (const l of allActivityLogs) {
    if (l.user_role === 'receptionist' && l.username !== 'rajabi' && l.user_name && l.created_at) {
      const ms = Date.parse(l.created_at);
      if (!isNaN(ms)) {
        const list = deskLogsByUser.get(l.user_name) || [];
        list.push({ ms, actionType: l.action_type });
        deskLogsByUser.set(l.user_name, list);
      }
    }
  }

  const inferHistoricalDeskUser = (recordDate: string, refId: string): string => {
    if (recordDate < '1405-09-01' || recordDate > '1405-09-10') return '';
    const targetMs = extractTs(refId);
    if (!targetMs || targetMs < 1700000000000) return '';

    const candidates: Array<{ name: string; loggedIn: boolean; loginAge: number; nearest: number }> = [];
    for (const [name, list] of deskLogsByUser.entries()) {
      let lastAuth: { ms: number; actionType: string } | null = null;
      let lastSigMs = -Infinity;
      let nextSigMs = Infinity;
      for (const item of list) {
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
      candidates.push({ name, loggedIn, loginAge, nearest });
    }

    const active = candidates.filter(c => c.loggedIn && c.loginAge < 24 * 3600 * 1000);
    if (active.length === 1) return active[0].name;
    if (active.length > 1) {
      active.sort((a, b) => a.nearest - b.nearest || a.loginAge - b.loginAge);
      return active[0].name;
    }
    candidates.sort((a, b) => a.nearest - b.nearest);
    if (candidates.length > 0 && candidates[0].nearest < 6 * 3600 * 1000) {
      return candidates[0].name;
    }
    return '';
  };

  for (const l of allActivityLogs) {
    if (!l.user_name) continue;
    let dj: any = null;
    if (l.details_json) {
      try { dj = JSON.parse(l.details_json); } catch (_) {}
    }

    if (l.action_type === 'checkout') {
      if (l.entity_type === 'obligation' && l.entity_id && !obUserMap.has(l.entity_id)) {
        obUserMap.set(l.entity_id, l.user_name);
      }
      if (l.entity_type === 'checkout' && l.entity_id && !aptCheckoutUserMap.has(l.entity_id)) {
        aptCheckoutUserMap.set(l.entity_id, l.user_name);
      }
      if (!l.entity_type && l.entity_id && !aptCheckoutUserMap.has(l.entity_id)) {
        aptCheckoutUserMap.set(l.entity_id, l.user_name);
      }
      if (dj) {
        if (dj.obligationId && !obUserMap.has(dj.obligationId)) {
          obUserMap.set(dj.obligationId, l.user_name);
        }
        if (Array.isArray(dj.obligationIds)) {
          for (const oid of dj.obligationIds) {
            if (!obUserMap.has(oid)) obUserMap.set(oid, l.user_name);
          }
        }
        if (dj.appointmentId && !aptCheckoutUserMap.has(dj.appointmentId)) {
          aptCheckoutUserMap.set(dj.appointmentId, l.user_name);
        }
      }
    } else if (l.action_type === 'manual_debt' && l.entity_id) {
      if (!obUserMap.has(l.entity_id)) obUserMap.set(l.entity_id, l.user_name);
    } else if (l.action_type === 'walkin_visit') {
      if (l.entity_id && !walkInUserMap.has(l.entity_id)) walkInUserMap.set(l.entity_id, l.user_name);
      if (dj?.visitId && !walkInUserMap.has(dj.visitId)) walkInUserMap.set(dj.visitId, l.user_name);
    } else if (l.action_type === 'convert_walkin') {
      if (l.entity_id && !obUserMap.has(l.entity_id)) obUserMap.set(l.entity_id, l.user_name);
      if (dj?.obligationId && !obUserMap.has(dj.obligationId)) obUserMap.set(dj.obligationId, l.user_name);
      if (dj?.visitId && !walkInUserMap.has(dj.visitId)) walkInUserMap.set(dj.visitId, l.user_name);
    } else if (l.action_type === 'payment_received' || l.action_type === 'payment_collection') {
      if (l.entity_id && !recUserMap.has(l.entity_id)) recUserMap.set(l.entity_id, l.user_name);
      if (dj?.receiptId && !recUserMap.has(dj.receiptId)) recUserMap.set(dj.receiptId, l.user_name);
    } else if (l.action_type === 'deposit_received') {
      if (l.entity_id && !depUserMap.has(l.entity_id)) depUserMap.set(l.entity_id, l.user_name);
      if (dj?.receiptId && !recUserMap.has(dj.receiptId)) recUserMap.set(dj.receiptId, l.user_name);
    } else if (l.action_type === 'deposit_refunded') {
      if (l.entity_id && !depRefundUserMap.has(l.entity_id)) depRefundUserMap.set(l.entity_id, l.user_name);
      if (dj?.receiptId && !recUserMap.has(dj.receiptId)) recUserMap.set(dj.receiptId, l.user_name);
    } else if (l.entity_type === 'appointment' && l.action_type === 'create_appointment' && l.entity_id) {
      if (!aptCreateUserMap.has(l.entity_id)) aptCreateUserMap.set(l.entity_id, l.user_name);
    } else if (l.entity_type === 'appointment' && l.action_type === 'reschedule_appointment' && l.entity_id) {
      if (!aptRescheduleUserMap.has(l.entity_id)) aptRescheduleUserMap.set(l.entity_id, l.user_name);
    }
  }

  const obsAll = sqlite.prepare('SELECT * FROM financial_obligations ORDER BY record_date ASC, id ASC').all() as any[];
  const recsAll = sqlite.prepare('SELECT * FROM payment_receipts ORDER BY record_date ASC, id ASC').all() as any[];
  const depositsAll = sqlite.prepare('SELECT * FROM deposits ORDER BY payment_date ASC, id ASC').all() as any[];
  const depositMap = new Map<string, any>(depositsAll.map(d => [d.id, d]));

  const maxDateInDb = [
    ...obsAll.map(o => cleanJalaliDate(o.record_date)),
    ...recsAll.map(r => cleanJalaliDate(r.record_date)),
    ...depositsAll.map(d => cleanJalaliDate(d.payment_date))
  ].filter(Boolean).sort().pop() || todayJalali;

  const recsByObAll = new Map<string, any[]>();
  for (const r of recsAll) {
    if (r.obligation_id) {
      const list = recsByObAll.get(r.obligation_id) || [];
      list.push(r);
      recsByObAll.set(r.obligation_id, list);
    }
  }

  // =========================================================================
  // 1. ALL-TIME UNSETTLED DEBTORS (FROM BEGINNING OF SYSTEM UP TO TODAY)
  // =========================================================================
  const obsByPP = new Map<string, any[]>();
  for (const o of obsAll) {
    const k = `${o.patient_id}|${o.practice}`;
    const list = obsByPP.get(k) || [];
    list.push(o);
    obsByPP.set(k, list);
  }

  const debtRecsByPP = new Map<string, any[]>();
  for (const r of recsAll) {
    // Exclude standalone deposits & standalone deposit refunds not linked to an obligation
    if ((r.receipt_type === 'deposit' || r.receipt_type === 'refund') && !r.obligation_id) continue;
    const k = `${r.patient_id}|${r.practice}`;
    const list = debtRecsByPP.get(k) || [];
    list.push(r);
    debtRecsByPP.set(k, list);
  }

  const liveDebtors: LiveDebtorRow[] = [];
  for (const k of new Set([...obsByPP.keys(), ...debtRecsByPP.keys()])) {
    const [pid, prac] = k.split('|');
    const pObs = obsByPP.get(k) || [];
    const pRecs = debtRecsByPP.get(k) || [];
    const totalNet = pObs.reduce((s, o) => s + Number(o.net_cost || 0), 0);
    const totalPaid = pRecs.reduce((s, r) => s + Number(r.paid_amount || 0), 0);
    const debt = Math.max(0, totalNet - totalPaid);
    if (debt > 0) {
      const cands: string[] = [];
      const unpaidDates: string[] = [];
      for (const o of pObs) {
        const obRecs = recsByObAll.get(o.id) || [];
        const obPaid = obRecs.reduce((s, r) => s + Number(r.paid_amount || 0), 0);
        if (Number(o.net_cost || 0) > obPaid) {
          const rd = cleanJalaliDate(o.record_date);
          if (rd) unpaidDates.push(rd);
          const dd = cleanJalaliDate(o.due_date);
          if (dd) cands.push(dd);
          for (const r of obRecs) {
            const rdd = cleanJalaliDate(r.debt_due_date);
            if (rdd) cands.push(rdd);
          }
        }
        if (Number(o.net_cost || 0) === 0) {
          for (const r of obRecs) {
            const rdd = cleanJalaliDate(r.debt_due_date);
            if (rdd) cands.push(rdd);
          }
        }
      }
      for (const r of pRecs) {
        if (!r.obligation_id) {
          const rdd = cleanJalaliDate(r.debt_due_date);
          if (rdd) cands.push(rdd);
        }
      }
      cands.sort();
      unpaidDates.sort();
      const latestDueDate = cands.length ? cands[cands.length - 1] : '';
      const lastServiceDate = unpaidDates.length
        ? unpaidDates[unpaidDates.length - 1]
        : (pObs.length ? (cleanJalaliDate(pObs[pObs.length - 1].record_date) || '') : '');

      liveDebtors.push({
        patientId: pid,
        patientName: patientMap.get(pid)?.name || 'نامشخص',
        mobile: patientMap.get(pid)?.mobile || '',
        fileNumber: fileNumMap.get(k) || '',
        practiceKey: prac,
        practice: PRACTICE_FA[prac] || prac,
        lastServiceDate: fmtSlashDate(lastServiceDate),
        totalNet,
        totalPaid,
        debt,
        latestDueDate: fmtSlashDate(latestDueDate)
      });
    }
  }
  liveDebtors.sort((a, b) => b.debt - a.debt || a.patientName.localeCompare(b.patientName, 'fa'));

  // =========================================================================
  // 2. CASH-BASIS TRANSACTIONS IN [START .. END]
  // =========================================================================
  const getReceiptAccount = (r: any): string =>
    (r.pos_account && String(r.pos_account).trim()) ||
    (r.payment_account_id && accMap.get(r.payment_account_id)) ||
    r.payment_method ||
    '';

  const periodObs = obsAll.filter(o => {
    const rd = cleanJalaliDate(o.record_date);
    return Boolean(rd && rd >= START && rd <= END);
  });

  const initialReceiptIds = new Set<string>();
  const rows: CashBasisRow[] = [];
  const accountBreakdown: Record<string, number> = {};
  const addAcc = (acc: string, amt: number) => {
    if (!amt) return;
    const k = acc || 'نامشخص';
    accountBreakdown[k] = (accountBreakdown[k] || 0) + amt;
  };

  // 2a. Services/Obligations in range
  for (const ob of periodObs) {
    const obDate = cleanJalaliDate(ob.record_date) || ob.record_date;
    const obBareId = String(ob.id).replace(/^ob-/, '');
    const linked = (recsByObAll.get(ob.id) || [])
      .slice()
      .sort((a, b) => (cleanJalaliDate(a.record_date) || '').localeCompare(cleanJalaliDate(b.record_date) || '') || String(a.id).localeCompare(String(b.id)));

    const initialReceipts = linked.filter(r => {
      const rDate = cleanJalaliDate(r.record_date) || r.record_date;
      const notes = String(r.notes || '');
      const rid = String(r.id || '');
      return (
        notes.includes('پرداخت اولیه') ||
        rid.startsWith(`pay-${ob.id}`) ||
        rid.startsWith(`pay-ob-${obBareId}`) ||
        rid.startsWith(`alloc-${ob.id}`) ||
        rid.startsWith(`alloc-ob-${obBareId}`) ||
        (rDate === obDate && !notes.includes('وصول قسط'))
      );
    });
    for (const r of initialReceipts) initialReceiptIds.add(r.id);

    const directLinkedDeposits = linked.filter(r => r.receipt_type === 'deposit');
    const allocReceipts = [
      ...initialReceipts.filter(r => r.receipt_type === 'deposit_allocation'),
      ...directLinkedDeposits
    ];
    const cashReceipts = initialReceipts.filter(
      r => r.receipt_type !== 'deposit_allocation' && r.receipt_type !== 'deposit' && r.receipt_type !== 'refund'
    );

    for (const r of cashReceipts) addAcc(getReceiptAccount(r), Number(r.paid_amount || 0));
    const cashPaidToday = cashReceipts.reduce((s, r) => s + Number(r.paid_amount || 0), 0);

    let accountStr = '';
    if (cashPaidToday !== 0) {
      if (cashReceipts.length === 1) {
        accountStr = getReceiptAccount(cashReceipts[0]);
      } else {
        const uniq = [...new Set(cashReceipts.map(getReceiptAccount).filter(Boolean))];
        accountStr = uniq.length === 1
          ? uniq[0]
          : cashReceipts
              .filter(r => Number(r.paid_amount || 0) !== 0)
              .map(r => `${getReceiptAccount(r)} (${Number(r.paid_amount || 0).toLocaleString('en-US')})`)
              .join(' + ');
      }
    }

    let srvName = String(ob.service_name || '');
    if (allocReceipts.length > 0) {
      const allocInfo = allocReceipts
        .map(a => {
          const dep = a.deposit_id ? depositMap.get(a.deposit_id) : null;
          const dDate = dep ? fmtSlashDate(dep.payment_date) : fmtSlashDate(a.record_date);
          return `${Number(a.paid_amount || 0).toLocaleString('en-US')} از بیعانه ${dDate}`;
        })
        .join('، ');
      srvName = `${srvName} (کسر ${allocInfo})`;
      if (!accountStr) accountStr = 'تسویه از بیعانه قبلی';
    }

    const isConvertedWalkIn = String(ob.id).startsWith('ob-wiv-');
    const convertedWalkInId = isConvertedWalkIn ? String(ob.id).replace(/^ob-wiv-/, '') : '';
    const k = `${ob.patient_id}|${ob.practice}`;
    const user =
      obUserMap.get(ob.id) ||
      (convertedWalkInId ? walkInUserMap.get(convertedWalkInId) : undefined) ||
      (ob.appointment_id ? aptCheckoutUserMap.get(ob.appointment_id) : undefined) ||
      (ob.appointment_id ? aptCreateUserMap.get(ob.appointment_id) : undefined) ||
      (ob.appointment_id ? aptRescheduleUserMap.get(ob.appointment_id) : undefined) ||
      (isConvertedWalkIn ? 'مراجعه آزاد' : '') ||
      inferHistoricalDeskUser(obDate, ob.id);

    rows.push({
      date: fmtSlashDate(obDate),
      sortDate: obDate,
      sortTs: extractTs(ob.id),
      patientName: patientMap.get(ob.patient_id)?.name || 'نامشخص',
      fileNumber: fileNumMap.get(k) || '',
      practiceKey: ob.practice,
      practice: PRACTICE_FA[ob.practice] || ob.practice,
      serviceName: srvName,
      serviceCost: Number(ob.net_cost || 0),
      paidAmount: cashPaidToday,
      account: accountStr,
      recordedBy: user,
      rowType: 'service',
      refId: ob.id
    });
  }

  // 2b. Subsequent payment receipts & deposit refunds in range
  for (const r of recsAll) {
    const rDate = cleanJalaliDate(r.record_date);
    if (!rDate || rDate < START || rDate > END) continue;
    if (initialReceiptIds.has(r.id)) continue;
    if (r.receipt_type === 'deposit' || r.receipt_type === 'deposit_allocation') continue;

    const k = `${r.patient_id}|${r.practice}`;
    const acc = getReceiptAccount(r);
    const amt = Number(r.paid_amount || 0);
    addAcc(acc, amt);

    const isRefund = r.receipt_type === 'refund';
    const user =
      recUserMap.get(r.id) ||
      (isRefund && r.deposit_id ? depRefundUserMap.get(r.deposit_id) : undefined) ||
      inferHistoricalDeskUser(rDate, r.id);

    rows.push({
      date: fmtSlashDate(rDate),
      sortDate: rDate,
      sortTs: extractTs(r.id),
      patientName: patientMap.get(r.patient_id)?.name || 'نامشخص',
      fileNumber: fileNumMap.get(k) || '',
      practiceKey: r.practice,
      practice: PRACTICE_FA[r.practice] || r.practice,
      serviceName:
        r.notes && String(r.notes).trim()
          ? String(r.notes).trim()
          : (isRefund ? 'استرداد بیعانه' : 'دریافت / وصول قسط بیمار'),
      serviceCost: 0,
      paidAmount: amt,
      account: acc,
      recordedBy: user,
      rowType: isRefund ? 'refund' : 'installment',
      refId: r.id
    });
  }

  // 2c. Deposits received in range (full initial_amount counted ON payment_date)
  const periodDeposits = depositsAll.filter(d => {
    const pd = cleanJalaliDate(d.payment_date);
    return Boolean(pd && pd >= START && pd <= END);
  });
  const receiptById = new Map<string, any>(recsAll.map(r => [r.id, r]));

  for (const d of periodDeposits) {
    const pDate = cleanJalaliDate(d.payment_date) || d.payment_date;
    const k = `${d.patient_id}|${d.practice}`;
    const payRec = d.payment_receipt_id ? receiptById.get(d.payment_receipt_id) : null;
    const acc =
      (d.pos_account && String(d.pos_account).trim()) ||
      (d.payment_account_id && accMap.get(d.payment_account_id)) ||
      (payRec ? getReceiptAccount(payRec) : '') ||
      '';
    const amt = Number(d.initial_amount || 0);
    addAcc(acc, amt);

    rows.push({
      date: fmtSlashDate(pDate),
      sortDate: pDate,
      sortTs: extractTs(d.id),
      patientName: patientMap.get(d.patient_id)?.name || 'نامشخص',
      fileNumber: fileNumMap.get(k) || '',
      practiceKey: d.practice,
      practice: PRACTICE_FA[d.practice] || d.practice,
      serviceName:
        payRec && payRec.notes && String(payRec.notes).trim()
          ? String(payRec.notes).trim()
          : 'دریافت بیعانه',
      serviceCost: 0,
      paidAmount: amt,
      account: acc,
      recordedBy:
        depUserMap.get(d.id) ||
        (d.payment_receipt_id ? recUserMap.get(d.payment_receipt_id) : undefined) ||
        inferHistoricalDeskUser(pDate, d.id),
      rowType: 'deposit',
      refId: d.id
    });
  }

  // 2d. Independent Walk-In Visits in range
  const walkIns = sqlite.prepare(
    "SELECT * FROM walk_in_visits WHERE status = 'independent' ORDER BY visit_date ASC, id ASC"
  ).all() as any[];

  for (const w of walkIns) {
    const vDate = cleanJalaliDate(w.visit_date);
    if (!vDate || vDate < START || vDate > END) continue;
    const acc =
      (w.pos_account && String(w.pos_account).trim()) ||
      (w.payment_account_id && accMap.get(w.payment_account_id)) ||
      w.payment_method ||
      '';
    const amt = Number(w.amount || 0);
    addAcc(acc, amt);

    const walkInRecordedBy = walkInUserMap.get(w.id) || 'مراجعه آزاد';

    rows.push({
      date: fmtSlashDate(vDate),
      sortDate: vDate,
      sortTs: extractTs(w.id),
      patientName: w.patient_name || 'نامشخص',
      fileNumber: '',
      practiceKey: w.practice,
      practice: PRACTICE_FA[w.practice] || w.practice,
      serviceName: w.service_name === 'مراجعه آزاد' ? 'مراجعه آزاد' : `${w.service_name} (مراجعه آزاد)`,
      serviceCost: amt,
      paidAmount: amt,
      account: acc,
      recordedBy: walkInRecordedBy,
      rowType: 'walkin',
      refId: w.id
    });
  }

  rows.sort((a, b) => a.sortDate.localeCompare(b.sortDate) || (a.sortTs - b.sortTs) || a.refId.localeCompare(b.refId));

  const totalServiceCost = rows.reduce((s, r) => s + r.serviceCost, 0);
  const totalPaidAmount = rows.reduce((s, r) => s + r.paidAmount, 0);
  const accountBreakdownSum = Object.values(accountBreakdown).reduce((s, v) => s + v, 0);
  const rowsWithUser = rows.filter(r => r.recordedBy).length;
  const liveTotalUniqueDebt = liveDebtors.reduce((s, d) => s + d.debt, 0);

  // Build dynamic Jalali weeks for Sheets 4 & 5
  const datesWithTx = new Set(rows.filter(r => r.paidAmount !== 0).map(r => r.sortDate));
  const weeks = buildDynamicWeeks(START, END, datesWithTx);
  const allWorkingDays = weeks.flatMap(w => w.days);

  // =========================================================================
  // BUILD 5-SHEET EXCEL WORKBOOK (EXACT DESIGN & LIVE FORMULAS)
  // =========================================================================
  const wb = new ExcelJS.Workbook();
  wb.creator = 'سامانه مدیریت کلینیک — پنل پزشک';
  wb.created = new Date();

  const FONT = 'Tahoma';
  const HDR_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
  const SUB_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF335C85' } };
  const ZEBRA_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  const WALKIN_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  const DEBT_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7ED' } };
  const INPUT_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEFCE8' } };
  const INPUT_HDR_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF08A' } };
  const TOT_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  const BORDER: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    right: { style: 'thin', color: { argb: 'FFD1D5DB' } }
  };
  const BORDER_TOT: Partial<ExcelJS.Borders> = {
    top: { style: 'medium', color: { argb: 'FF1E3A5F' } },
    left: { style: 'thin', color: { argb: 'FF94A3B8' } },
    bottom: { style: 'double', color: { argb: 'FF1E3A5F' } },
    right: { style: 'thin', color: { argb: 'FF94A3B8' } }
  };

  function secTitle(ws: ExcelJS.Worksheet, rowNum: number, title: string, lastColLetter: string): number {
    ws.mergeCells(`A${rowNum}:${lastColLetter}${rowNum}`);
    const c = ws.getCell(`A${rowNum}`);
    c.value = title;
    c.font = { name: FONT, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = HDR_FILL;
    c.alignment = { horizontal: 'right', vertical: 'middle' };
    ws.getRow(rowNum).height = 27;
    return rowNum + 1;
  }

  function tblHdr(ws: ExcelJS.Worksheet, rowNum: number, headers: string[], inputColIndices: number[] = []): number {
    const row = ws.getRow(rowNum);
    row.height = 30;
    headers.forEach((h, i) => {
      const c = row.getCell(i + 1);
      c.value = h;
      const isInp = inputColIndices.includes(i + 1);
      c.font = { name: FONT, size: 9, bold: true, color: { argb: isInp ? 'FF713F12' : 'FFFFFFFF' } };
      c.fill = isInp ? INPUT_HDR_FILL : SUB_FILL;
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = BORDER;
    });
    return rowNum + 1;
  }

  // =========================================================================
  // SHEET 1: گزارش مالی [ماه/بازه] (9 columns, Cash-Basis, NO debt/due-date)
  // =========================================================================
  const ws1 = wb.addWorksheet(sheet1Name, {
    views: [{ state: 'frozen', ySplit: 1, rightToLeft: true }]
  });
  ws1.columns = [
    { header: 'تاریخ', key: 'date', width: 14 },
    { header: 'نام مریض', key: 'patientName', width: 24 },
    { header: 'شماره پرونده فیزیکی', key: 'fileNumber', width: 18 },
    { header: 'مطب', key: 'practice', width: 15 },
    { header: 'خدمت انجام شده', key: 'serviceName', width: 46 },
    { header: 'هزینه خدمت', key: 'serviceCost', width: 18 },
    { header: 'هزینه پرداخت شده', key: 'paidAmount', width: 18 },
    { header: 'حساب انتخاب شده', key: 'account', width: 32 },
    { header: 'یوزر ثبت کننده', key: 'recordedBy', width: 18 }
  ];
  ws1.getRow(1).height = 32;
  ws1.getRow(1).eachCell(c => {
    c.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = HDR_FILL;
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = BORDER;
  });

  rows.forEach((r, idx) => {
    const row = ws1.addRow({
      date: r.date,
      patientName: r.patientName,
      fileNumber: r.fileNumber || null,
      practice: r.practice,
      serviceName: r.serviceName,
      serviceCost: r.serviceCost,
      paidAmount: r.paidAmount,
      account: r.account || null,
      recordedBy: r.recordedBy || null
    });
    row.height = 22;
    const isZebra = idx % 2 === 1;
    const isWalkInRow = r.rowType === 'walkin' || String(r.refId).startsWith('ob-wiv-');
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      cell.font = {
        name: FONT,
        size: 9.5,
        bold: isWalkInRow && col === 9,
        color: { argb: isWalkInRow && col === 9 ? 'FF1D4ED8' : 'FF0F172A' }
      };
      cell.border = BORDER;
      if (isWalkInRow) cell.fill = WALKIN_FILL;
      else if (isZebra) cell.fill = ZEBRA_FILL;
      if ([1, 3, 4, 9].includes(col)) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else if ([6, 7].includes(col)) {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };
      }
    });
  });

  const lastDataRow = rows.length + 1;
  if (rows.length > 0) {
    ws1.autoFilter = { from: 'A1', to: `I${lastDataRow}` };
  }

  const tot1 = ws1.getRow(lastDataRow + 1);
  tot1.height = 28;
  tot1.getCell(1).value = 'جمع کل';
  tot1.getCell(2).value = `${rows.length} رکورد`;
  tot1.getCell(6).value = rows.length > 0
    ? { formula: `SUM(F2:F${lastDataRow})`, result: totalServiceCost }
    : 0;
  tot1.getCell(7).value = rows.length > 0
    ? { formula: `SUM(G2:G${lastDataRow})`, result: totalPaidAmount }
    : 0;
  for (let c = 1; c <= 9; c++) {
    const cell = tot1.getCell(c);
    cell.fill = TOT_FILL;
    cell.border = BORDER_TOT;
    cell.font = { name: FONT, size: 10, bold: true, color: { argb: 'FF0F172A' } };
    if (c === 6 || c === 7) {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    } else {
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    }
  }

  // =========================================================================
  // SHEET 2: عدم تسویه‌ها (از ابتدا)
  // =========================================================================
  const ws2 = wb.addWorksheet('عدم تسویه‌ها (از ابتدا)', {
    views: [{ state: 'frozen', ySplit: 1, rightToLeft: true }]
  });
  ws2.columns = [
    { header: 'ردیف', key: 'idx', width: 8 },
    { header: 'نام مریض', key: 'patientName', width: 25 },
    { header: 'شماره تماس', key: 'mobile', width: 16 },
    { header: 'شماره پرونده فیزیکی', key: 'fileNumber', width: 18 },
    { header: 'مطب', key: 'practice', width: 15 },
    { header: 'تاریخ آخرین خدمت بدهکار', key: 'lastServiceDate', width: 19 },
    { header: 'جمع کل خدمات (از ابتدا)', key: 'totalNet', width: 21 },
    { header: 'جمع کل پرداختی (از ابتدا)', key: 'totalPaid', width: 21 },
    { header: `مبلغ بدهی مانده تا امروز (${fmtSlashDate(todayJalali)})`, key: 'debt', width: 24 },
    { header: 'آخرین تاریخ سررسید شده', key: 'latestDueDate', width: 19 }
  ];
  ws2.getRow(1).height = 32;
  ws2.getRow(1).eachCell(c => {
    c.font = { name: FONT, size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = HDR_FILL;
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = BORDER;
  });

  liveDebtors.forEach((d, idx) => {
    const row = ws2.addRow({
      idx: idx + 1,
      patientName: d.patientName,
      mobile: d.mobile || null,
      fileNumber: d.fileNumber || null,
      practice: d.practice,
      lastServiceDate: d.lastServiceDate || null,
      totalNet: d.totalNet,
      totalPaid: d.totalPaid,
      debt: d.debt,
      latestDueDate: d.latestDueDate || null
    });
    row.height = 22;
    const isZebra = idx % 2 === 1;
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      cell.font = { name: FONT, size: 9.5, color: { argb: 'FF0F172A' } };
      cell.border = BORDER;
      if (col === 9) {
        cell.fill = DEBT_FILL;
        cell.font = { name: FONT, size: 9.5, bold: true, color: { argb: 'FFB91C1C' } };
      } else if (isZebra) {
        cell.fill = ZEBRA_FILL;
      }

      if ([1, 3, 4, 5, 6, 10].includes(col)) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else if ([7, 8, 9].includes(col)) {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      }
    });
  });

  const lastDebtRow = liveDebtors.length + 1;
  if (liveDebtors.length > 0) {
    ws2.autoFilter = { from: 'A1', to: `J${lastDebtRow}` };
  }

  const dTot = ws2.getRow(lastDebtRow + 1);
  dTot.height = 26;
  dTot.getCell(1).value = 'جمع';
  dTot.getCell(2).value = `${liveDebtors.length} پرونده بدهکار`;
  dTot.getCell(7).value = liveDebtors.length > 0
    ? { formula: `SUM(G2:G${lastDebtRow})`, result: liveDebtors.reduce((s, d) => s + d.totalNet, 0) }
    : 0;
  dTot.getCell(8).value = liveDebtors.length > 0
    ? { formula: `SUM(H2:H${lastDebtRow})`, result: liveDebtors.reduce((s, d) => s + d.totalPaid, 0) }
    : 0;
  dTot.getCell(9).value = liveDebtors.length > 0
    ? { formula: `SUM(I2:I${lastDebtRow})`, result: liveTotalUniqueDebt }
    : 0;
  for (let c = 1; c <= 10; c++) {
    const cell = dTot.getCell(c);
    cell.fill = TOT_FILL;
    cell.border = BORDER_TOT;
    cell.font = { name: FONT, size: 10, bold: true, color: { argb: 'FF0F172A' } };
    if ([7, 8, 9].includes(c)) {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    } else {
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    }
  }

  // =========================================================================
  // SHEET 3: خلاصه گزارش
  // =========================================================================
  const ws3 = wb.addWorksheet(sheet3Name, { views: [{ rightToLeft: true }] });
  ws3.columns = [
    { width: 34 }, { width: 15 }, { width: 22 }, { width: 22 }, { width: 18 }, { width: 24 }
  ];

  let r3 = 1;
  r3 = secTitle(
    ws3,
    r3,
    `خلاصه گزارش مالی ${periodTitleShort} (${fmtSlashDate(START)} تا ${fmtSlashDate(END)}) — مبنای درآمد نقدی | آخرین ثبت دیتابیس: ${fmtSlashDate(maxDateInDb)}`,
    'F'
  );
  r3++;

  // Table 1: By Practice
  const periodLabelCol = isSingleMonth ? monthNameFa : 'بازه';
  r3 = secTitle(ws3, r3, `۱. خلاصه ${periodTitleShort} به تفکیک مطب (مبالغ به تومان)`, 'F');
  r3 = tblHdr(ws3, r3, [
    'مطب',
    `تعداد رکورد ${periodLabelCol}`,
    `جمع هزینه خدمات ${periodLabelCol}`,
    `جمع دریافتی نقدی ${periodLabelCol}`,
    'تعداد بدهکاران (از ابتدا)',
    'جمع بدهی مانده (از ابتدا تا امروز)'
  ]);
  const pStart = r3;
  for (const pr of ['زیبایی', 'دندانپزشکی', 'لیزر']) {
    const pRows = rows.filter(r => r.practice === pr);
    const liveD = liveDebtors.filter(d => d.practice === pr);
    const row = ws3.getRow(r3);
    row.height = 23;
    row.getCell(1).value = pr;
    row.getCell(2).value = pRows.length;
    row.getCell(3).value = pRows.reduce((s, r) => s + r.serviceCost, 0);
    row.getCell(4).value = pRows.reduce((s, r) => s + r.paidAmount, 0);
    row.getCell(5).value = liveD.length;
    row.getCell(6).value = liveD.reduce((s, d) => s + d.debt, 0);
    for (let c = 1; c <= 6; c++) {
      const cell = row.getCell(c);
      cell.font = { name: FONT, size: 9.5 };
      cell.border = BORDER;
      if (c === 1) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else if (c === 2 || c === 5) {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    }
    r3++;
  }
  const pEnd = r3 - 1;
  const pTot = ws3.getRow(r3);
  pTot.height = 26;
  pTot.getCell(1).value = 'جمع کل';
  pTot.getCell(2).value = { formula: `SUM(B${pStart}:B${pEnd})`, result: rows.length };
  pTot.getCell(3).value = { formula: `SUM(C${pStart}:C${pEnd})`, result: totalServiceCost };
  pTot.getCell(4).value = { formula: `SUM(D${pStart}:D${pEnd})`, result: totalPaidAmount };
  pTot.getCell(5).value = { formula: `SUM(E${pStart}:E${pEnd})`, result: liveDebtors.length };
  pTot.getCell(6).value = { formula: `SUM(F${pStart}:F${pEnd})`, result: liveTotalUniqueDebt };
  for (let c = 1; c <= 6; c++) {
    const cell = pTot.getCell(c);
    cell.fill = TOT_FILL;
    cell.border = BORDER_TOT;
    cell.font = { name: FONT, size: 9.5, bold: true };
    if (c === 1) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    else if (c === 2 || c === 5) {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    } else {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
  }
  r3 += 2;

  // Table 2: By Record Type
  const hasRefunds = rows.some(r => r.rowType === 'refund');
  const recordTypeDefs: Array<[CashBasisRow['rowType'], string]> = [
    ['service', 'خدمات / تعهدات مالی (پرداختی نقدی روز خدمت)'],
    ['installment', 'وصول قسط / پرداخت بدهی جداگانه'],
    ['deposit', 'دریافت بیعانه (ثبت روی تاریخ دریافت نقدی)'],
    ['walkin', 'مراجعه‌های آزاد مستقل']
  ];
  if (hasRefunds) {
    recordTypeDefs.push(['refund', 'استرداد بیعانه (خروجی نقدی)']);
  }

  r3 = secTitle(ws3, r3, `۲. خلاصه ${periodTitleShort} به تفکیک نوع رکورد`, 'D');
  r3 = tblHdr(ws3, r3, ['نوع رکورد', 'تعداد', 'جمع هزینه خدمات', 'جمع دریافتی نقدی']);
  const tStart = r3;
  for (const [key, label] of recordTypeDefs) {
    const tRows = rows.filter(r => r.rowType === key);
    const row = ws3.getRow(r3);
    row.height = 22;
    row.getCell(1).value = label;
    row.getCell(2).value = tRows.length;
    row.getCell(3).value = tRows.reduce((s, r) => s + r.serviceCost, 0);
    row.getCell(4).value = tRows.reduce((s, r) => s + r.paidAmount, 0);
    for (let c = 1; c <= 4; c++) {
      const cell = row.getCell(c);
      cell.font = { name: FONT, size: 9.5 };
      cell.border = BORDER;
      if (c === 1) cell.alignment = { horizontal: 'right', vertical: 'middle' };
      else if (c === 2) {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    }
    r3++;
  }
  const tEnd = r3 - 1;
  const tTot = ws3.getRow(r3);
  tTot.height = 25;
  tTot.getCell(1).value = 'جمع کل';
  tTot.getCell(2).value = { formula: `SUM(B${tStart}:B${tEnd})`, result: rows.length };
  tTot.getCell(3).value = { formula: `SUM(C${tStart}:C${tEnd})`, result: totalServiceCost };
  tTot.getCell(4).value = { formula: `SUM(D${tStart}:D${tEnd})`, result: totalPaidAmount };
  for (let c = 1; c <= 4; c++) {
    const cell = tTot.getCell(c);
    cell.fill = TOT_FILL;
    cell.border = BORDER_TOT;
    cell.font = { name: FONT, size: 9.5, bold: true };
    if (c === 1) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    else if (c === 2) {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    } else {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
  }
  r3 += 2;

  // Table 3: By Payment Account
  r3 = secTitle(ws3, r3, `۳. جمع دریافتی نقدی ${periodLabelCol} به تفکیک حساب انتخاب‌شده (کل کلینیک)`, 'C');
  r3 = tblHdr(ws3, r3, ['حساب دریافتی', `جمع دریافتی ${periodLabelCol} (تومان)`, 'سهم از کل']);
  const accEntries = Object.entries(accountBreakdown).sort((a, b) => b[1] - a[1]);
  const aStart = r3;
  const aTotRowNum = aStart + Math.max(accEntries.length, 1);

  if (accEntries.length === 0) {
    const row = ws3.getRow(r3);
    row.height = 22;
    row.getCell(1).value = 'بدون دریافتی در این بازه';
    row.getCell(2).value = 0;
    row.getCell(3).value = 0;
    row.getCell(1).font = { name: FONT, size: 9.5 }; row.getCell(1).border = BORDER; row.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
    row.getCell(2).font = { name: FONT, size: 9.5 }; row.getCell(2).border = BORDER; row.getCell(2).numFmt = '#,##0'; row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
    row.getCell(3).font = { name: FONT, size: 9.5 }; row.getCell(3).border = BORDER; row.getCell(3).numFmt = '0.0%'; row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
    r3++;
  } else {
    for (const [accName, amt] of accEntries) {
      const row = ws3.getRow(r3);
      row.height = 22;
      row.getCell(1).value = accName;
      row.getCell(2).value = amt;
      row.getCell(3).value = {
        formula: `IF($B$${aTotRowNum}=0,0,B${r3}/$B$${aTotRowNum})`,
        result: accountBreakdownSum !== 0 ? amt / accountBreakdownSum : 0
      };
      row.getCell(1).font = { name: FONT, size: 9.5 }; row.getCell(1).border = BORDER; row.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell(2).font = { name: FONT, size: 9.5 }; row.getCell(2).border = BORDER; row.getCell(2).numFmt = '#,##0'; row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
      row.getCell(3).font = { name: FONT, size: 9.5 }; row.getCell(3).border = BORDER; row.getCell(3).numFmt = '0.0%'; row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
      r3++;
    }
  }
  const aEnd = r3 - 1;
  const aTot = ws3.getRow(r3);
  aTot.height = 25;
  aTot.getCell(1).value = `جمع کل دریافتی ${periodLabelCol}`;
  aTot.getCell(2).value = { formula: `SUM(B${aStart}:B${aEnd})`, result: accountBreakdownSum };
  aTot.getCell(3).value = { formula: `SUM(C${aStart}:C${aEnd})`, result: accountBreakdownSum !== 0 ? 1 : 0 };
  for (let c = 1; c <= 3; c++) {
    const cell = aTot.getCell(c);
    cell.fill = TOT_FILL;
    cell.border = BORDER_TOT;
    cell.font = { name: FONT, size: 9.5, bold: true };
    if (c === 1) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    else if (c === 2) {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    } else {
      cell.numFmt = '0.0%';
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    }
  }
  r3 += 2;

  // Table 4: Notes
  r3 = secTitle(ws3, r3, '۴. راهنما و نکات فنی', 'F');
  const notes = [
    `• گزارش مالی ${periodTitleShort} (${fmtSlashDate(START)} تا ${fmtSlashDate(END)}) بر مبنای درآمد نقدی (Cash-Basis) تهیه شده است: کل مبلغ بیعانه در روز دریافتش ثبت و در روز انجام خدمت فقط مبلغ پرداختی جدید همان روز درج شده است.`,
    `• شیت «عدم تسویه‌ها (از ابتدا)» شامل کل ${liveDebtors.length} پرونده بدهکارِ تسویه‌نشده از ابتدای راه‌اندازی سامانه تا امروز (${fmtSlashDate(todayJalali)}) است و در شیت گزارش روزبه‌روز ستون بدهی قرار داده نشده است.`,
    '• در شیت‌های «گزارش روزانه دندانپزشکی» و «گزارش روزانه زیبایی و لیزر»، سلول‌های زردرنگ مخصوص وارد کردن اعداد دفتر توسط منشی هستند؛ با وارد کردن هر عدد، تمام اختلاف‌های روزانه، جمع‌های هفتگی و جمع‌های حساب‌به‌حساب به‌صورت خودکار محاسبه می‌شوند.',
    `• برای ستون «یوزر ثبت کننده» در این بازه (${rowsWithUser} مورد از ${rows.length} رکورد)، اولویت با لاگ مالی مستقیم و در صورت نبود، لاگ ثبت یا جابجایی نوبت مرتبط بوده است.`
  ];
  for (const n of notes) {
    ws3.mergeCells(`A${r3}:F${r3}`);
    const cell = ws3.getCell(`A${r3}`);
    cell.value = n;
    cell.font = { name: FONT, size: 9, color: { argb: 'FF334155' } };
    cell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };
    ws3.getRow(r3).height = 26;
    r3++;
  }

  // =========================================================================
  // SHEET 4: گزارش روزانه دندانپزشکی
  // =========================================================================
  const sysDental: Record<string, Record<DentalAccountBucket | 'total', number>> = {};
  for (const day of allWorkingDays) {
    sysDental[day.jalaliDbDate] = { pos: 0, iz: 0, refah: 0, melli: 0, cash: 0, other: 0, total: 0 };
  }

  // Track dental deposits per bucket for dynamic Table 3 notes
  const dentalDepositNotes: Record<DentalAccountBucket, Array<{ amount: number; dayText: string }>> = {
    pos: [],
    iz: [],
    refah: [],
    melli: [],
    cash: [],
    other: []
  };

  for (const r of rows) {
    if (r.practiceKey !== 'dental' || r.paidAmount === 0) continue;
    if (!sysDental[r.sortDate]) {
      sysDental[r.sortDate] = { pos: 0, iz: 0, refah: 0, melli: 0, cash: 0, other: 0, total: 0 };
    }
    sysDental[r.sortDate].total += r.paidAmount;
    if (r.account && r.account.includes(' + ')) {
      let matched = false;
      for (const p of r.account.split(' + ')) {
        const m = p.match(/^(.+)\s+\((-?[\d,]+)\)$/);
        if (m) {
          matched = true;
          const b = classifyDentalAcc(m[1]);
          sysDental[r.sortDate][b] += Number(m[2].replace(/,/g, ''));
        }
      }
      if (!matched) {
        sysDental[r.sortDate][classifyDentalAcc(r.account)] += r.paidAmount;
      }
    } else {
      const b = classifyDentalAcc(r.account);
      sysDental[r.sortDate][b] += r.paidAmount;
      if (r.rowType === 'deposit') {
        const dp = parseJalaliParts(r.sortDate);
        dentalDepositNotes[b].push({
          amount: r.paidAmount,
          dayText: `${toFarsiDigits(dp.day)} ${PERSIAN_MONTHS[dp.month - 1] || ''}`.trim()
        });
      }
    }
  }

  const sumDentalOther = allWorkingDays.reduce((s, d) => s + (sysDental[d.jalaliDbDate]?.other || 0), 0);
  const dentalBuckets: Array<{ key: DentalAccountBucket; shortLabel: string; summaryLabel: string; width: number }> = [
    { key: 'pos', shortLabel: 'کارتخوان', summaryLabel: 'کارتخوان', width: 15 },
    { key: 'iz', shortLabel: 'ایران‌زمین', summaryLabel: 'ایران‌زمین (بانک + کارت‌به‌کارت)', width: 15 },
    { key: 'refah', shortLabel: 'رفاه', summaryLabel: 'رفاه', width: 14 },
    { key: 'melli', shortLabel: 'ملی', summaryLabel: 'ملی', width: 14 },
    { key: 'cash', shortLabel: 'نقد', summaryLabel: 'نقد', width: 13 }
  ];
  if (sumDentalOther !== 0) {
    dentalBuckets.push({ key: 'other', shortLabel: 'سایر', summaryLabel: 'سایر حساب‌ها', width: 14 });
  }

  const totalCols4 = 2 + dentalBuckets.length * 3 + 3;
  const lastCol4Letter = colNumberToLetter(totalCols4);
  const dentInputCols = dentalBuckets.map((_, i) => 3 + i * 3);
  const manSumCol4 = 3 + dentalBuckets.length * 3;
  const sysSumCol4 = manSumCol4 + 1;
  const diffSumCol4 = manSumCol4 + 2;

  const ws4 = wb.addWorksheet('گزارش روزانه دندانپزشکی', {
    views: [{ state: 'frozen', ySplit: 2, rightToLeft: true }]
  });
  ws4.columns = [
    { width: 12 },
    { width: 12 },
    ...dentalBuckets.flatMap(b => [{ width: b.width }, { width: b.width }, { width: Math.max(13, b.width - 1) }]),
    { width: 16 },
    { width: 16 },
    { width: 16 }
  ];

  let r4 = 1;
  r4 = secTitle(
    ws4,
    r4,
    `۱. گزارش روزبه‌روز مطب دندانپزشکی (${periodRangeShortFa}${isSingleMonth ? ` ${toFarsiDigits(sp.year)}` : ''}) — سلول‌های زرد مخصوص ورودی دفتر منشی (مبالغ به تومان)`,
    lastCol4Letter
  );
  r4 = tblHdr(
    ws4,
    r4,
    [
      'هفته',
      'تاریخ',
      ...dentalBuckets.flatMap(b => [
        `${b.shortLabel}\n(دفتر منشی)`,
        `${b.shortLabel}\n(سامانه)`,
        `اختلاف\n${b.shortLabel}`
      ]),
      'جمع روز\n(دفتر منشی)',
      'جمع روز\n(سامانه)',
      'اختلاف کل\n(سامانه − دفتر)'
    ],
    dentInputCols
  );

  const dStart4 = r4;
  const weekRowBounds4: Array<{ name: string; range: string; start: number; end: number; days: DayBucket[] }> = [];

  for (const wk of weeks) {
    const wStart = r4;
    for (const day of wk.days) {
      const s = sysDental[day.jalaliDbDate] || { pos: 0, iz: 0, refah: 0, melli: 0, cash: 0, other: 0, total: 0 };
      const row = ws4.getRow(r4);
      row.height = 23;
      row.getCell(1).value = wk.name;
      row.getCell(2).value = day.jalaliDisplay;

      const manRefs: string[] = [];
      const sysRefs: string[] = [];

      dentalBuckets.forEach((b, bi) => {
        const manCol = 3 + bi * 3;
        const sysCol = manCol + 1;
        const diffCol = manCol + 2;
        const manL = colNumberToLetter(manCol);
        const sysL = colNumberToLetter(sysCol);
        const val = s[b.key] || 0;

        row.getCell(manCol).value = null;
        row.getCell(sysCol).value = val;
        row.getCell(diffCol).value = { formula: `${sysL}${r4}-${manL}${r4}`, result: val };
        manRefs.push(`${manL}${r4}`);
        sysRefs.push(`${sysL}${r4}`);
      });

      const manSumL = colNumberToLetter(manSumCol4);
      const sysSumL = colNumberToLetter(sysSumCol4);
      row.getCell(manSumCol4).value = { formula: manRefs.join('+'), result: 0 };
      row.getCell(sysSumCol4).value = { formula: sysRefs.join('+'), result: s.total };
      row.getCell(diffSumCol4).value = { formula: `${sysSumL}${r4}-${manSumL}${r4}`, result: s.total };

      for (let c = 1; c <= totalCols4; c++) {
        const cell = row.getCell(c);
        cell.font = { name: FONT, size: 9 };
        cell.border = BORDER;
        if (dentInputCols.includes(c)) cell.fill = INPUT_FILL;
        else if (c === sysSumCol4 || c === diffSumCol4) cell.fill = ZEBRA_FILL;

        if (c <= 2) cell.alignment = { horizontal: 'center', vertical: 'middle' };
        else {
          cell.numFmt = '#,##0';
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
        }
        if (c === diffSumCol4) cell.font = { name: FONT, size: 9, bold: true };
      }
      r4++;
    }
    weekRowBounds4.push({ name: wk.name, range: wk.range, start: wStart, end: r4 - 1, days: wk.days });
  }

  const dEnd4 = r4 - 1;
  const dTotRow4 = r4;
  const dTot4 = ws4.getRow(dTotRow4);
  dTot4.height = 27;
  dTot4.getCell(1).value = 'جمع کل';
  dTot4.getCell(2).value = periodRangeShortFa;

  const bucketTotals4: Record<DentalAccountBucket, number> = {
    pos: allWorkingDays.reduce((s, d) => s + (sysDental[d.jalaliDbDate]?.pos || 0), 0),
    iz: allWorkingDays.reduce((s, d) => s + (sysDental[d.jalaliDbDate]?.iz || 0), 0),
    refah: allWorkingDays.reduce((s, d) => s + (sysDental[d.jalaliDbDate]?.refah || 0), 0),
    melli: allWorkingDays.reduce((s, d) => s + (sysDental[d.jalaliDbDate]?.melli || 0), 0),
    cash: allWorkingDays.reduce((s, d) => s + (sysDental[d.jalaliDbDate]?.cash || 0), 0),
    other: sumDentalOther
  };
  const sumSysDentTot = allWorkingDays.reduce((s, d) => s + (sysDental[d.jalaliDbDate]?.total || 0), 0);

  const cachedTot4: number[] = [
    ...dentalBuckets.flatMap(b => [0, bucketTotals4[b.key], bucketTotals4[b.key]]),
    0,
    sumSysDentTot,
    sumSysDentTot
  ];

  for (let idx = 0; idx < totalCols4 - 2; idx++) {
    const colNum = idx + 3;
    const colL = colNumberToLetter(colNum);
    dTot4.getCell(colNum).value = { formula: `SUM(${colL}${dStart4}:${colL}${dEnd4})`, result: cachedTot4[idx] };
  }
  for (let c = 1; c <= totalCols4; c++) {
    const cell = dTot4.getCell(c);
    cell.fill = TOT_FILL;
    cell.border = BORDER_TOT;
    cell.font = { name: FONT, size: 9.5, bold: true };
    if (c <= 2) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    else {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
  }
  r4 += 2;

  // Table 2 on Sheet 4: Weekly Dental Summary
  r4 = secTitle(ws4, r4, '۲. خلاصه هفته‌به‌هفته مطب دندانپزشکی (محاسبه خودکار از جدول بالا)', lastCol4Letter);
  r4 = tblHdr(ws4, r4, [
    'هفته',
    'بازه روزها',
    ...dentalBuckets.flatMap(b => [
      `${b.shortLabel} (دفتر)`,
      `${b.shortLabel} (سامانه)`,
      `اختلاف ${b.shortLabel}`
    ]),
    'جمع هفته (دفتر)',
    'جمع هفته (سامانه)',
    'اختلاف کل هفته'
  ]);
  const wdStart4 = r4;
  for (const wbnd of weekRowBounds4) {
    const row = ws4.getRow(r4);
    row.height = 24;
    row.getCell(1).value = wbnd.name;
    row.getCell(2).value = wbnd.range;

    const wkTot = wbnd.days.reduce((s, d) => s + (sysDental[d.jalaliDbDate]?.total || 0), 0);
    const wkCached: number[] = [
      ...dentalBuckets.flatMap(b => {
        const wv = wbnd.days.reduce((s, d) => s + (sysDental[d.jalaliDbDate]?.[b.key] || 0), 0);
        return [0, wv, wv];
      }),
      0,
      wkTot,
      wkTot
    ];

    for (let idx = 0; idx < totalCols4 - 2; idx++) {
      const colNum = idx + 3;
      const colL = colNumberToLetter(colNum);
      row.getCell(colNum).value = { formula: `SUM(${colL}${wbnd.start}:${colL}${wbnd.end})`, result: wkCached[idx] };
    }
    for (let c = 1; c <= totalCols4; c++) {
      const cell = row.getCell(c);
      cell.font = { name: FONT, size: 9 };
      cell.border = BORDER;
      if (c <= 2) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    }
    r4++;
  }
  const wdEnd4 = r4 - 1;
  const wdTot4 = ws4.getRow(r4);
  wdTot4.height = 26;
  wdTot4.getCell(1).value = 'جمع کل';
  wdTot4.getCell(2).value = periodTitleShort;
  for (let idx = 0; idx < totalCols4 - 2; idx++) {
    const colNum = idx + 3;
    const colL = colNumberToLetter(colNum);
    wdTot4.getCell(colNum).value = { formula: `SUM(${colL}${wdStart4}:${colL}${wdEnd4})`, result: cachedTot4[idx] };
  }
  for (let c = 1; c <= totalCols4; c++) {
    const cell = wdTot4.getCell(c);
    cell.fill = TOT_FILL;
    cell.border = BORDER_TOT;
    cell.font = { name: FONT, size: 9.5, bold: true };
    if (c <= 2) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    else {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
  }
  r4 += 2;

  // Table 3 on Sheet 4: Dental Account-by-Account Summary
  r4 = secTitle(ws4, r4, '۳. خلاصه حساب‌به‌حساب مطب دندانپزشکی (محاسبه خودکار از جدول بالا)', 'E');
  r4 = tblHdr(ws4, r4, ['حساب', 'دفتر منشی (جمع)', 'سامانه (جمع)', 'اختلاف (سامانه − دفتر)', 'توضیح']);
  const daStart4 = r4;

  dentalBuckets.forEach((b, bi) => {
    const manColL = colNumberToLetter(3 + bi * 3);
    const sysColL = colNumberToLetter(4 + bi * 3);
    const sysVal = bucketTotals4[b.key];
    const deps = dentalDepositNotes[b.key];
    let note = '';
    if (deps.length > 0) {
      const depSum = deps.reduce((s, d) => s + d.amount, 0);
      const uniqueDays = [...new Set(deps.map(d => d.dayText))];
      note = `شامل ${formatMillionShort(depSum)} بیعانه (${uniqueDays.join('، ')})`;
    }

    const row = ws4.getRow(r4);
    row.height = 23;
    row.getCell(1).value = b.summaryLabel;
    row.getCell(2).value = { formula: `${manColL}${dTotRow4}`, result: 0 };
    row.getCell(3).value = { formula: `${sysColL}${dTotRow4}`, result: sysVal };
    row.getCell(4).value = { formula: `C${r4}-B${r4}`, result: sysVal };
    row.getCell(5).value = note;
    for (let c = 1; c <= 5; c++) {
      const cell = row.getCell(c);
      cell.font = { name: FONT, size: 9.5 };
      cell.border = BORDER;
      if (c === 1 || c === 5) cell.alignment = { horizontal: 'right', vertical: 'middle' };
      else {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    }
    r4++;
  });

  const daEnd4 = r4 - 1;
  const daTot4 = ws4.getRow(r4);
  daTot4.height = 25;
  daTot4.getCell(1).value = 'جمع کل دندانپزشکی';
  daTot4.getCell(2).value = { formula: `SUM(B${daStart4}:B${daEnd4})`, result: 0 };
  daTot4.getCell(3).value = { formula: `SUM(C${daStart4}:C${daEnd4})`, result: sumSysDentTot };
  daTot4.getCell(4).value = { formula: `C${r4}-B${r4}`, result: sumSysDentTot };
  daTot4.getCell(5).value = '';
  for (let c = 1; c <= 5; c++) {
    const cell = daTot4.getCell(c);
    cell.fill = TOT_FILL;
    cell.border = BORDER_TOT;
    cell.font = { name: FONT, size: 9.5, bold: true };
    if (c === 1 || c === 5) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    else {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
  }

  // =========================================================================
  // SHEET 5: گزارش روزانه زیبایی و لیزر
  // =========================================================================
  const sysAes: Record<string, number> = {};
  const sysLas: Record<string, number> = {};
  for (const day of allWorkingDays) {
    sysAes[day.jalaliDbDate] = 0;
    sysLas[day.jalaliDbDate] = 0;
  }
  for (const r of rows) {
    if (r.paidAmount === 0) continue;
    if (r.practiceKey === 'aesthetic') {
      sysAes[r.sortDate] = (sysAes[r.sortDate] || 0) + r.paidAmount;
    } else if (r.practiceKey === 'laser') {
      sysLas[r.sortDate] = (sysLas[r.sortDate] || 0) + r.paidAmount;
    }
  }

  const ws5 = wb.addWorksheet('گزارش روزانه زیبایی و لیزر', {
    views: [{ state: 'frozen', ySplit: 2, rightToLeft: true }]
  });
  ws5.columns = [
    { width: 14 }, { width: 13 },
    { width: 18 }, { width: 18 }, { width: 17 },
    { width: 18 }, { width: 18 }, { width: 17 },
    { width: 18 }, { width: 18 }, { width: 18 }
  ];
  const aesInputCols = [3, 6];

  let r5 = 1;
  r5 = secTitle(
    ws5,
    r5,
    `۱. گزارش روزبه‌روز درآمد نقدی مطب زیبایی و لیزر (${periodRangeShortFa}${isSingleMonth ? ` ${toFarsiDigits(sp.year)}` : ''}) — سلول‌های زرد مخصوص ورودی دفتر منشی`,
    'K'
  );
  r5 = tblHdr(
    ws5,
    r5,
    [
      'هفته', 'تاریخ',
      'زیبایی\n(دفتر منشی)', 'زیبایی\n(سامانه - درآمد نقدی)', 'اختلاف زیبایی\n(سامانه − دفتر)',
      'لیزر\n(دفتر منشی)', 'لیزر\n(سامانه - درآمد نقدی)', 'اختلاف لیزر\n(سامانه − دفتر)',
      'جمع روز\n(دفتر منشی)', 'جمع روز\n(سامانه)', 'اختلاف کل روز\n(سامانه − دفتر)'
    ],
    aesInputCols
  );

  const dStart5 = r5;
  const weekRowBounds5: Array<{ name: string; range: string; start: number; end: number; days: DayBucket[] }> = [];
  for (const wk of weeks) {
    const wStart = r5;
    for (const day of wk.days) {
      const aV = sysAes[day.jalaliDbDate] || 0;
      const lV = sysLas[day.jalaliDbDate] || 0;
      const row = ws5.getRow(r5);
      row.height = 23;
      row.getCell(1).value = wk.name;
      row.getCell(2).value = day.jalaliDisplay;
      row.getCell(3).value = null;
      row.getCell(4).value = aV;
      row.getCell(5).value = { formula: `D${r5}-C${r5}`, result: aV };
      row.getCell(6).value = null;
      row.getCell(7).value = lV;
      row.getCell(8).value = { formula: `G${r5}-F${r5}`, result: lV };
      row.getCell(9).value = { formula: `C${r5}+F${r5}`, result: 0 };
      row.getCell(10).value = { formula: `D${r5}+G${r5}`, result: aV + lV };
      row.getCell(11).value = { formula: `J${r5}-I${r5}`, result: aV + lV };

      for (let c = 1; c <= 11; c++) {
        const cell = row.getCell(c);
        cell.font = { name: FONT, size: 9.5 };
        cell.border = BORDER;
        if (aesInputCols.includes(c)) cell.fill = INPUT_FILL;
        else if (c === 10 || c === 11) cell.fill = ZEBRA_FILL;
        if (c <= 2) cell.alignment = { horizontal: 'center', vertical: 'middle' };
        else {
          cell.numFmt = '#,##0';
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
        }
        if (c === 11) cell.font = { name: FONT, size: 9.5, bold: true };
      }
      r5++;
    }
    weekRowBounds5.push({ name: wk.name, range: wk.range, start: wStart, end: r5 - 1, days: wk.days });
  }

  const dEnd5 = r5 - 1;
  const sumAesTot = allWorkingDays.reduce((s, d) => s + (sysAes[d.jalaliDbDate] || 0), 0);
  const sumLasTot = allWorkingDays.reduce((s, d) => s + (sysLas[d.jalaliDbDate] || 0), 0);
  const colLetters5 = ['C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
  const cachedTot5 = [0, sumAesTot, sumAesTot, 0, sumLasTot, sumLasTot, 0, sumAesTot + sumLasTot, sumAesTot + sumLasTot];

  const dTot5 = ws5.getRow(r5);
  dTot5.height = 27;
  dTot5.getCell(1).value = 'جمع کل';
  dTot5.getCell(2).value = periodRangeShortFa;
  colLetters5.forEach((colL, idx) => {
    dTot5.getCell(idx + 3).value = { formula: `SUM(${colL}${dStart5}:${colL}${dEnd5})`, result: cachedTot5[idx] };
  });
  for (let c = 1; c <= 11; c++) {
    const cell = dTot5.getCell(c);
    cell.fill = TOT_FILL;
    cell.border = BORDER_TOT;
    cell.font = { name: FONT, size: 9.5, bold: true };
    if (c <= 2) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    else {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
  }
  r5 += 2;

  // Table 2 on Sheet 5: Weekly Aesthetic + Laser Summary
  r5 = secTitle(ws5, r5, '۲. خلاصه هفته‌به‌هفته مطب زیبایی و لیزر (محاسبه خودکار از جدول بالا)', 'K');
  r5 = tblHdr(ws5, r5, [
    'هفته', 'بازه روزها',
    'زیبایی (دفتر)', 'زیبایی (سامانه)', 'اختلاف زیبایی',
    'لیزر (دفتر)', 'لیزر (سامانه)', 'اختلاف لیزر',
    'جمع کل هفته (دفتر)', 'جمع کل هفته (سامانه)', 'اختلاف کل هفته'
  ]);
  const wStart5 = r5;
  for (const wbnd of weekRowBounds5) {
    const row = ws5.getRow(r5);
    row.height = 24;
    row.getCell(1).value = wbnd.name;
    row.getCell(2).value = wbnd.range;
    const wA = wbnd.days.reduce((s, d) => s + (sysAes[d.jalaliDbDate] || 0), 0);
    const wL = wbnd.days.reduce((s, d) => s + (sysLas[d.jalaliDbDate] || 0), 0);
    const wkC = [0, wA, wA, 0, wL, wL, 0, wA + wL, wA + wL];
    colLetters5.forEach((colL, idx) => {
      row.getCell(idx + 3).value = { formula: `SUM(${colL}${wbnd.start}:${colL}${wbnd.end})`, result: wkC[idx] };
    });
    for (let c = 1; c <= 11; c++) {
      const cell = row.getCell(c);
      cell.font = { name: FONT, size: 9.5 };
      cell.border = BORDER;
      if (c <= 2) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    }
    r5++;
  }
  const wEnd5 = r5 - 1;
  const wTot5 = ws5.getRow(r5);
  wTot5.height = 26;
  wTot5.getCell(1).value = 'جمع کل';
  wTot5.getCell(2).value = periodTitleShort;
  colLetters5.forEach((colL, idx) => {
    wTot5.getCell(idx + 3).value = { formula: `SUM(${colL}${wStart5}:${colL}${wEnd5})`, result: cachedTot5[idx] };
  });
  for (let c = 1; c <= 11; c++) {
    const cell = wTot5.getCell(c);
    cell.fill = TOT_FILL;
    cell.border = BORDER_TOT;
    cell.font = { name: FONT, size: 9.5, bold: true };
    if (c <= 2) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    else {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
  }
  r5 += 2;

  // Table 3 on Sheet 5: Account Breakdown of Aesthetic & Laser
  const accAes: Record<string, number> = {};
  const accLas: Record<string, number> = {};
  rows.filter(r => r.practiceKey === 'aesthetic').forEach(r => addAccountSplit(accAes, r));
  rows.filter(r => r.practiceKey === 'laser').forEach(r => addAccountSplit(accLas, r));
  const allAccNames = [...new Set([...Object.keys(accAes), ...Object.keys(accLas)])]
    .sort((a, b) => ((accAes[b] || 0) + (accLas[b] || 0)) - ((accAes[a] || 0) + (accLas[a] || 0)));

  r5 = secTitle(ws5, r5, `۳. تفکیک دریافتی نقدی سامانه به تفکیک حساب (مطب زیبایی و لیزر — ${periodRangeShortFa})`, 'E');
  r5 = tblHdr(ws5, r5, ['حساب دریافتی', 'زیبایی (تومان)', 'لیزر (تومان)', 'جمع کل (تومان)', 'سهم از کل']);
  const alStart5 = r5;
  const alTotRow5 = alStart5 + Math.max(allAccNames.length, 1);
  let sAesAcc = 0;
  let sLasAcc = 0;

  if (allAccNames.length === 0) {
    const row = ws5.getRow(r5);
    row.height = 22;
    row.getCell(1).value = 'بدون دریافتی در این بازه';
    row.getCell(2).value = 0;
    row.getCell(3).value = 0;
    row.getCell(4).value = { formula: `B${r5}+C${r5}`, result: 0 };
    row.getCell(5).value = 0;
    for (let c = 1; c <= 5; c++) {
      const cell = row.getCell(c);
      cell.font = { name: FONT, size: 9.5 };
      cell.border = BORDER;
      if (c === 1) cell.alignment = { horizontal: 'right', vertical: 'middle' };
      else if (c === 5) {
        cell.numFmt = '0.0%';
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.numFmt = '#,##0';
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    }
    r5++;
  } else {
    const aesLasDenom = sumAesTot + sumLasTot;
    for (const name of allAccNames) {
      const aV = accAes[name] || 0;
      const lV = accLas[name] || 0;
      sAesAcc += aV;
      sLasAcc += lV;
      const row = ws5.getRow(r5);
      row.height = 22;
      row.getCell(1).value = name;
      row.getCell(2).value = aV;
      row.getCell(3).value = lV;
      row.getCell(4).value = { formula: `B${r5}+C${r5}`, result: aV + lV };
      row.getCell(5).value = {
        formula: `IF($D$${alTotRow5}=0,0,D${r5}/$D$${alTotRow5})`,
        result: aesLasDenom !== 0 ? (aV + lV) / aesLasDenom : 0
      };
      for (let c = 1; c <= 5; c++) {
        const cell = row.getCell(c);
        cell.font = { name: FONT, size: 9.5 };
        cell.border = BORDER;
        if (c === 1) cell.alignment = { horizontal: 'right', vertical: 'middle' };
        else if (c === 5) {
          cell.numFmt = '0.0%';
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
        } else {
          cell.numFmt = '#,##0';
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
        }
      }
      r5++;
    }
  }
  const alEnd5 = r5 - 1;
  const alTot5 = ws5.getRow(r5);
  alTot5.height = 25;
  alTot5.getCell(1).value = 'جمع کل';
  alTot5.getCell(2).value = { formula: `SUM(B${alStart5}:B${alEnd5})`, result: sAesAcc };
  alTot5.getCell(3).value = { formula: `SUM(C${alStart5}:C${alEnd5})`, result: sLasAcc };
  alTot5.getCell(4).value = { formula: `SUM(D${alStart5}:D${alEnd5})`, result: sAesAcc + sLasAcc };
  alTot5.getCell(5).value = { formula: `SUM(E${alStart5}:E${alEnd5})`, result: (sAesAcc + sLasAcc) !== 0 ? 1 : 0 };
  for (let c = 1; c <= 5; c++) {
    const cell = alTot5.getCell(c);
    cell.fill = TOT_FILL;
    cell.border = BORDER_TOT;
    cell.font = { name: FONT, size: 9.5, bold: true };
    if (c === 1) cell.alignment = { horizontal: 'center', vertical: 'middle' };
    else if (c === 5) {
      cell.numFmt = '0.0%';
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    } else {
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  const safeRangeTag = START === END ? START : `${START}_to_${END}`;
  const filename = `financial-report-${safeRangeTag.replace(/[^0-9a-zA-Z_-]/g, '-')}.xlsx`;

  return {
    buffer: Buffer.from(arrayBuffer),
    filename,
    meta: {
      startDate: START,
      endDate: END,
      rowCount: rows.length,
      totalServiceCost,
      totalPaidAmount,
      liveDebtorCount: liveDebtors.length,
      liveTotalUniqueDebt
    }
  };
}
