import { FastifyInstance } from 'fastify';
import { db } from '../../config/database.js';
import { patients as patientsTable, patientPracticeMemberships } from '../../db/schema/patients.js';
import { doctors as doctorsTable } from '../../db/schema/doctors.js';
import { services as servicesTable } from '../../db/schema/services.js';
import { appointments as appointmentsTable } from '../../db/schema/appointments.js';
import { getGlobalShiftsData, getExpenseCategoriesData } from '../settings/settings.router.js';
import { getDoctorsData } from '../doctors/doctors.router.js';
import { getServicesData } from '../services/services.router.js';
import { getPaymentAccountsData } from '../paymentAccounts/paymentAccounts.router.js';
import { getPatientsData } from '../patients/patients.router.js';
import { getAppointmentsData } from '../appointments/appointments.router.js';
import { buildFormattedTransactions, getExpensesData } from '../finance/finance.router.js';
import { getTasksData } from '../followups/followups.router.js';
import { getOnlineRequestsData } from '../onlineRequests/onlineRequests.router.js';
import { getDepositsData } from '../deposits/deposits.router.js';
import { getWalkInVisitsData } from '../walkInVisits/walkInVisits.router.js';

export async function bootstrapRouter(fastify: FastifyInstance) {
  // GET /api/bootstrap
  fastify.get('/', async (request, reply) => {
    try {
      const startTime = Date.now();

      // Load shared lookup tables ONCE instead of 5+ redundant full-table scans
      const allPatientsRaw = db.select().from(patientsTable).all();
      const allMembershipsRaw = db.select().from(patientPracticeMemberships).all();
      const allDoctorsRaw = db.select().from(doctorsTable).all();
      const allServicesRaw = db.select().from(servicesTable).all();
      const allAppointmentsRaw = db.select().from(appointmentsTable).all();

      const patientMap = new Map(allPatientsRaw.map(p => [p.id, p]));
      const doctorMap = new Map(allDoctorsRaw.map(d => [d.id, d]));
      const serviceMap = new Map(allServicesRaw.map(s => [s.id, s]));
      const appointmentMap = new Map(allAppointmentsRaw.map(a => [a.id, a]));
      const membershipKeyMap = new Map<string, string | null>();
      const membershipsByPatientId = new Map<string, (typeof patientPracticeMemberships.$inferSelect)[]>();

      for (const m of allMembershipsRaw) {
        membershipKeyMap.set(`${m.patientId}_${m.practice}`, m.physicalFileNumber);
        let list = membershipsByPatientId.get(m.patientId);
        if (!list) {
          list = [];
          membershipsByPatientId.set(m.patientId, list);
        }
        list.push(m);
      }

      const shifts = getGlobalShiftsData();
      const expenseCategories = getExpenseCategoriesData();
      const doctors = getDoctorsData();
      const services = getServicesData();
      const paymentAccounts = getPaymentAccountsData();
      const patients = getPatientsData({
        shared: {
          allPatients: allPatientsRaw,
          allMemberships: allMembershipsRaw,
          membershipsByPatientId
        }
      });
      const appointments = getAppointmentsData(undefined, {
        allAppointments: allAppointmentsRaw,
        patientMap,
        doctorMap,
        serviceMap,
        membershipMap: membershipKeyMap
      });
      const transactions = buildFormattedTransactions(undefined, undefined, {
        patientMap,
        memMap: membershipKeyMap
      });
      const expenses = getExpensesData();
      const tasks = getTasksData(undefined, {
        patientMap,
        doctorMap,
        membershipMap: membershipKeyMap
      });
      const onlineRequests = getOnlineRequestsData();
      const deposits = getDepositsData(undefined, undefined, undefined, {
        patientMap,
        membershipsByPatient: membershipsByPatientId,
        serviceMap,
        appointmentMap
      });
      const walkInVisits = getWalkInVisitsData();

      const elapsed = Date.now() - startTime;
      fastify.log.info(`[Bootstrap] Consolidated initial data assembled in ${elapsed}ms`);

      return reply.send({
        success: true,
        data: {
          shifts,
          expenseCategories,
          doctors,
          services,
          paymentAccounts,
          patients,
          appointments,
          transactions,
          expenses,
          tasks,
          onlineRequests,
          deposits,
          walkInVisits
        }
      });
    } catch (error: any) {
      fastify.log.error(error);
      return reply.status(500).send({
        success: false,
        error: { code: 'BOOTSTRAP_ERROR', message: 'خطا در بارگذاری متمرکز اطلاعات سامانه' }
      });
    }
  });
}
