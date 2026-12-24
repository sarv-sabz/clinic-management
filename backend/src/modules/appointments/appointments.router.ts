import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db, sqlite } from '../../config/database';
import { appointments } from '../../db/schema/appointments';
import { patients, patientPracticeMemberships } from '../../db/schema/patients';
import { doctors } from '../../db/schema/doctors';
import { services } from '../../db/schema/services';
import { eq, and, inArray } from 'drizzle-orm';
import { toStandardJalaliDbDate, toEnglishDigits } from '../../utils/dateUtils';
import { sanitizeFreeText } from '../../utils/validation';
import { logActivity } from '../audit/audit.service.js';

const appointmentStatusEnum = z.enum(['pending', 'checked_in', 'completed', 'canceled', 'rescheduled', 'unsettled']);
const presenceStatusEnum = z.enum(['present', 'absent', 'pending']);
const cancellationTypeEnum = z.enum(['rescheduled', 'no_replacement']);

const createAppointmentSchema = z.object({
  id: z.string().optional(),
  patientId: z.string().min(1, 'شناسه بیمار الزامی است'),
  doctorId: z.string().min(1, 'شناسه پزشک الزامی است'),
  serviceId: z.string().optional().nullable(),
  practice: z.enum(['aesthetic', 'dental', 'laser']),
  date: z.string().min(1, 'تاریخ نوبت الزامی است'),
  timeSlot: z.string().min(1, 'ساعت نوبت الزامی است'),
  duration: z.number().optional().default(30),
  status: appointmentStatusEnum.optional().default('pending'),
  presenceStatus: presenceStatusEnum.optional().nullable(),
  notes: z.string().optional().nullable().transform(val => sanitizeFreeText(val, 1000)),
  cabinetNumber: z.string().optional().nullable(),
  cancellationReason: z.string().optional().nullable().transform(val => sanitizeFreeText(val, 500)),
  cancellationType: cancellationTypeEnum.optional().nullable(),
  canceledAt: z.string().optional().nullable(),
  previousAppointmentId: z.string().optional().nullable(),
  replacementAppointmentId: z.string().optional().nullable()
});

const updateAppointmentSchema = createAppointmentSchema.partial();

import { getNextPhysicalFileNumber } from '../patients/patientNumberService';

function formatAppointmentData(
  apt: typeof appointments.$inferSelect,
  patientMap: Map<string, typeof patients.$inferSelect>,
  doctorMap: Map<string, typeof doctors.$inferSelect>,
  serviceMap: Map<string, typeof services.$inferSelect>,
  membershipMap: Map<string, string | null>
) {
  const patient = patientMap.get(apt.patientId);
  const doctor = doctorMap.get(apt.doctorId);
  const service = apt.serviceId ? serviceMap.get(apt.serviceId) : undefined;
  
  // Key for membership: `${patientId}_${practice}`
  const memKey = `${apt.patientId}_${apt.practice}`;
  const fileNum = membershipMap.get(memKey) || 'ثبت نشده';

  return {
    id: apt.id,
    patientId: apt.patientId,
    patientName: patient?.name || 'بیمار نامشخص',
    patientMobile: patient?.mobile || '',
    fileNumber: fileNum,
    doctorId: apt.doctorId,
    doctorName: doctor?.name || 'پزشک نامشخص',
    practice: apt.practice as 'aesthetic' | 'dental' | 'laser',
    date: apt.date,
    timeSlot: apt.timeSlot,
    duration: apt.duration,
    status: apt.status as any,
    presenceStatus: apt.presenceStatus as any || undefined,
    notes: apt.notes || undefined,
    serviceId: apt.serviceId || undefined,
    serviceName: service?.name || undefined,
    cabinetNumber: apt.cabinetNumber || undefined,
    cancellationReason: apt.cancellationReason || undefined,
    cancellationType: apt.cancellationType as any || undefined,
    canceledAt: apt.canceledAt || undefined,
    previousAppointmentId: apt.previousAppointmentId || undefined,
    replacementAppointmentId: apt.replacementAppointmentId || undefined
  };
}

function formatSingleAppointment(apt: typeof appointments.$inferSelect) {
  const patient = db.select().from(patients).where(eq(patients.id, apt.patientId)).get();
  const doctor = db.select().from(doctors).where(eq(doctors.id, apt.doctorId)).get();
  const service = apt.serviceId
    ? db.select().from(services).where(eq(services.id, apt.serviceId)).get()
    : undefined;
  const mem = db
    .select()
    .from(patientPracticeMemberships)
    .where(and(
      eq(patientPracticeMemberships.patientId, apt.patientId),
      eq(patientPracticeMemberships.practice, apt.practice)
    ))
    .get();

  const patientMap = new Map(patient ? [[patient.id, patient]] : []);
  const doctorMap = new Map(doctor ? [[doctor.id, doctor]] : []);
  const serviceMap = new Map(service ? [[service.id, service]] : []);
  const membershipMap = new Map<string, string | null>(
    mem ? [[`${apt.patientId}_${apt.practice}`, mem.physicalFileNumber]] : []
  );

  return formatAppointmentData(apt, patientMap, doctorMap, serviceMap, membershipMap);
}

export function getAppointmentsData(query?: {
  date?: string;
  practice?: string;
  doctorId?: string;
  patientId?: string;
  status?: string;
}, shared?: {
  allAppointments?: (typeof appointments.$inferSelect)[];
  patientMap?: Map<string, typeof patients.$inferSelect>;
  doctorMap?: Map<string, typeof doctors.$inferSelect>;
  serviceMap?: Map<string, typeof services.$inferSelect>;
  membershipMap?: Map<string, string | null>;
}) {
  let allApts = shared?.allAppointments
    ? [...shared.allAppointments]
    : db.select().from(appointments).all();

  // Apply Filters
  if (query?.date) {
    const stdDate = toStandardJalaliDbDate(query.date);
    allApts = allApts.filter(a => a.date === stdDate || toStandardJalaliDbDate(a.date) === stdDate);
  }
  if (query?.practice && query.practice !== 'unified') {
    allApts = allApts.filter(a => a.practice === query.practice);
  }
  if (query?.doctorId) {
    allApts = allApts.filter(a => a.doctorId === query.doctorId);
  }
  if (query?.patientId) {
    allApts = allApts.filter(a => a.patientId === query.patientId);
  }
  if (query?.status) {
    allApts = allApts.filter(a => a.status === query.status);
  }

  // Sort by date ASC, then timeSlot ASC
  allApts.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const slotA = toEnglishDigits(a.timeSlot);
    const slotB = toEnglishDigits(b.timeSlot);
    return slotA.localeCompare(slotB);
  });

  if (allApts.length === 0) return [];

  // Build maps for fast lookups (reuse shared maps from bootstrap if provided)
  const patientMap = shared?.patientMap
    || new Map(db.select().from(patients).all().map(p => [p.id, p]));

  const doctorMap = shared?.doctorMap
    || new Map(db.select().from(doctors).all().map(d => [d.id, d]));

  const serviceMap = shared?.serviceMap
    || new Map(db.select().from(services).all().map(s => [s.id, s]));

  const membershipMap = shared?.membershipMap
    || new Map(db.select().from(patientPracticeMemberships).all().map(m => [`${m.patientId}_${m.practice}`, m.physicalFileNumber]));

  return allApts.map(apt => formatAppointmentData(apt, patientMap, doctorMap, serviceMap, membershipMap));
}

export async function appointmentsRouter(fastify: FastifyInstance) {
  // GET /api/appointments
  fastify.get('/', async (request, reply) => {
    try {
      const query = request.query as {
        date?: string;
        practice?: string;
        doctorId?: string;
        patientId?: string;
        status?: string;
      };

      const formatted = getAppointmentsData(query);

      return reply.send({
        success: true,
        data: formatted
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در دریافت لیست نوبت‌ها'
      });
    }
  });

  // GET /api/appointments/:id
  fastify.get('/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const apt = db.select().from(appointments).where(eq(appointments.id, id)).get();

      if (!apt) {
        return reply.status(404).send({
          success: false,
          error: 'نوبت مورد نظر یافت نشد'
        });
      }

      const formatted = formatSingleAppointment(apt);

      return reply.send({
        success: true,
        data: formatted
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در دریافت اطلاعات نوبت'
      });
    }
  });

  // POST /api/appointments
  fastify.post('/', async (request, reply) => {
    try {
      const result = createAppointmentSchema.safeParse(request.body);
      if (!result.success) {
        return reply.status(400).send({
          success: false,
          error: 'اطلاعات نوبت کامل یا معتبر نیست.',
          details: result.error.format()
        });
      }

      const data = result.data;
      const stdDate = toStandardJalaliDbDate(data.date);
      const stdTimeSlot = toEnglishDigits(data.timeSlot).trim();

      // Verify Patient exists
      const patient = db.select().from(patients).where(eq(patients.id, data.patientId)).get();
      if (!patient) {
        return reply.status(400).send({
          success: false,
          error: 'بیمار انتخاب‌شده یافت نشد.'
        });
      }

      // Verify Doctor exists
      const doctor = db.select().from(doctors).where(eq(doctors.id, data.doctorId)).get();
      if (!doctor) {
        return reply.status(400).send({
          success: false,
          error: 'پزشک انتخاب‌شده یافت نشد.'
        });
      }

      // Transaction for safe conflict check & creation
      let createdAptId = data.id || `apt-${Date.now()}`;

      try {
        sqlite.transaction(() => {
          // Capacity Check: Maximum 3 active appointments for (practice + date + timeSlot) using indexed date query
          const slashDate = stdDate.replace(/-/g, '/');
          const existing = db.select().from(appointments).where(inArray(appointments.date, [stdDate, slashDate])).all();
          const activeInSlot = existing.filter(a => {
            if (data.previousAppointmentId && a.id === data.previousAppointmentId) return false;
            if (a.status === 'canceled' || a.status === 'rescheduled') return false;
            if (a.practice !== data.practice) return false;
            const aDate = toStandardJalaliDbDate(a.date);
            const aSlot = toEnglishDigits(a.timeSlot).trim();
            return aDate === stdDate && aSlot === stdTimeSlot;
          });

          if (activeInSlot.length >= 3) {
            throw new Error('CONFLICT:ظرفیت این بازه زمانی در این مطب تکمیل شده است.');
          }

          // Prevent duplicate appointment for the same patient in the same slot
          const alreadyBookedForPatient = activeInSlot.some(a => a.patientId === data.patientId);
          if (alreadyBookedForPatient) {
            throw new Error('DUPLICATE_PATIENT:این بیمار در حال حاضر در این بازه زمانی نوبت ثبت‌شده دارد.');
          }

          // Ensure practice membership exists
          const mem = db.select().from(patientPracticeMemberships)
            .where(and(
              eq(patientPracticeMemberships.patientId, data.patientId),
              eq(patientPracticeMemberships.practice, data.practice)
            )).get();

          if (!mem) {
            const nextFileNum = getNextPhysicalFileNumber(data.practice);
            db.insert(patientPracticeMemberships).values({
              patientId: data.patientId,
              practice: data.practice,
              physicalFileNumber: nextFileNum,
              joinedAt: stdDate
            }).run();
          }

          // Insert appointment
          db.insert(appointments).values({
            id: createdAptId,
            patientId: data.patientId,
            doctorId: data.doctorId,
            serviceId: data.serviceId || null,
            practice: data.practice,
            date: stdDate,
            timeSlot: stdTimeSlot,
            duration: data.duration,
            status: data.status,
            presenceStatus: data.presenceStatus || null,
            notes: data.notes || null,
            cabinetNumber: data.cabinetNumber || null,
            cancellationReason: data.cancellationReason || null,
            cancellationType: data.cancellationType || null,
            canceledAt: data.canceledAt ? toStandardJalaliDbDate(data.canceledAt) : null,
            previousAppointmentId: data.previousAppointmentId || null,
            replacementAppointmentId: data.replacementAppointmentId || null
          }).run();

          // Link previous appointment if rescheduling
          if (data.previousAppointmentId) {
            db.update(appointments)
              .set({
                status: 'rescheduled',
                cancellationType: 'rescheduled',
                cancellationReason: 'تغییر نوبت و تعیین زمان جدید',
                canceledAt: stdDate,
                replacementAppointmentId: createdAptId
              })
              .where(eq(appointments.id, data.previousAppointmentId))
              .run();
          }
        })();
      } catch (txnErr: any) {
        if (txnErr.message?.startsWith('CONFLICT:')) {
          return reply.status(409).send({
            success: false,
            error: txnErr.message.replace('CONFLICT:', '')
          });
        }
        if (txnErr.message?.startsWith('DUPLICATE_PATIENT:')) {
          return reply.status(400).send({
            success: false,
            error: txnErr.message.replace('DUPLICATE_PATIENT:', '')
          });
        }
        throw txnErr;
      }

      // Fetch formatted created appointment
      const newApt = db.select().from(appointments).where(eq(appointments.id, createdAptId)).get();
      if (!newApt) {
        throw new Error('Failed to retrieve inserted appointment');
      }

      const formatted = formatSingleAppointment(newApt);

      const currentUser = (request as any).user;
      logActivity({
        userId: currentUser?.id,
        username: currentUser?.username,
        userName: currentUser?.name,
        userRole: currentUser?.role,
        actionType: data.previousAppointmentId ? 'reschedule_appointment' : 'create_appointment',
        actionCategory: 'appointment',
        entityType: 'appointment',
        entityId: createdAptId,
        patientId: data.patientId,
        patientName: patient?.name,
        practice: data.practice,
        description: data.previousAppointmentId
          ? `جابجایی و ثبت زمان جدید نوبت برای ${patient?.name || 'بیمار'} (${stdDate} ساعت ${stdTimeSlot})`
          : `ثبت نوبت جدید برای ${patient?.name || 'بیمار'} در ${data.practice === 'laser' ? 'اپراتور لیزر' : data.practice === 'dental' ? 'مطب دندانپزشکی' : 'مطب زیبایی'} (${stdDate} ساعت ${stdTimeSlot})`,
        details: { doctorId: data.doctorId, date: stdDate, timeSlot: stdTimeSlot, serviceId: data.serviceId }
      });

      return reply.status(201).send({
        success: true,
        data: formatted
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در ثبت نوبت جدید'
      });
    }
  });

  // PATCH / PUT /api/appointments/:id
  fastify.route({ method: ['PATCH', 'PUT'], url: '/:id', handler: async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const targetApt = db.select().from(appointments).where(eq(appointments.id, id)).get();

      if (!targetApt) {
        return reply.status(404).send({
          success: false,
          error: 'نوبت مورد نظر یافت نشد'
        });
      }

      const result = updateAppointmentSchema.safeParse(request.body);
      if (!result.success) {
        return reply.status(400).send({
          success: false,
          error: 'اطلاعات نوبت معتبر نیست.',
          details: result.error.format()
        });
      }

      const data = result.data;
      const newDocId = data.doctorId || targetApt.doctorId;
      const newDate = data.date ? toStandardJalaliDbDate(data.date) : targetApt.date;
      const newTimeSlot = data.timeSlot ? toEnglishDigits(data.timeSlot).trim() : targetApt.timeSlot;

      // Check slot capacity if practice, doctor, date, timeSlot, or status changed
      const newPractice = data.practice || targetApt.practice;
      const newStatus = data.status || targetApt.status;
      const isTargetActive = newStatus !== 'canceled' && newStatus !== 'rescheduled';
      const isScheduleOrStatusChanged = data.practice || data.doctorId || data.date || data.timeSlot || data.status;

      if (isTargetActive && isScheduleOrStatusChanged) {
        const slashNewDate = newDate.replace(/-/g, '/');
        const existing = db.select().from(appointments).where(inArray(appointments.date, [newDate, slashNewDate])).all();
        const activeInSlot = existing.filter(a => {
          if (a.id === id) return false;
          if (a.status === 'canceled' || a.status === 'rescheduled') return false;
          if (a.practice !== newPractice) return false;
          const aDate = toStandardJalaliDbDate(a.date);
          const aSlot = toEnglishDigits(a.timeSlot).trim();
          return aDate === newDate && aSlot === newTimeSlot;
        });

        const targetPatientId = data.patientId || targetApt.patientId;
        if (activeInSlot.some(a => a.patientId === targetPatientId)) {
          return reply.status(400).send({
            success: false,
            error: 'این بیمار در حال حاضر در این بازه زمانی نوبت ثبت‌شده دارد.'
          });
        }

        if (activeInSlot.length >= 3) {
          return reply.status(409).send({
            success: false,
            error: 'ظرفیت این بازه زمانی در این مطب تکمیل شده است.'
          });
        }
      }

      // Update fields
      const updatedFields: Partial<typeof appointments.$inferSelect> = {};
      if (data.patientId !== undefined) updatedFields.patientId = data.patientId;
      if (data.doctorId !== undefined) updatedFields.doctorId = data.doctorId;
      if (data.serviceId !== undefined) updatedFields.serviceId = data.serviceId || null;
      if (data.practice !== undefined) updatedFields.practice = data.practice;
      if (data.date !== undefined) updatedFields.date = toStandardJalaliDbDate(data.date);
      if (data.timeSlot !== undefined) updatedFields.timeSlot = toEnglishDigits(data.timeSlot).trim();
      if (data.duration !== undefined) updatedFields.duration = data.duration;
      if (data.status !== undefined) updatedFields.status = data.status;
      if (data.presenceStatus !== undefined) updatedFields.presenceStatus = data.presenceStatus || null;
      if (data.notes !== undefined) updatedFields.notes = data.notes || null;
      if (data.cabinetNumber !== undefined) updatedFields.cabinetNumber = data.cabinetNumber || null;
      if (data.cancellationReason !== undefined) updatedFields.cancellationReason = data.cancellationReason || null;
      if (data.cancellationType !== undefined) updatedFields.cancellationType = data.cancellationType || null;
      if (data.canceledAt !== undefined) updatedFields.canceledAt = data.canceledAt ? toStandardJalaliDbDate(data.canceledAt) : null;
      if (data.previousAppointmentId !== undefined) updatedFields.previousAppointmentId = data.previousAppointmentId || null;
      if (data.replacementAppointmentId !== undefined) updatedFields.replacementAppointmentId = data.replacementAppointmentId || null;

      db.update(appointments).set(updatedFields).where(eq(appointments.id, id)).run();

      const updatedApt = db.select().from(appointments).where(eq(appointments.id, id)).get();
      if (!updatedApt) {
        throw new Error('Failed to retrieve updated appointment');
      }

      const formatted = formatSingleAppointment(updatedApt);

      const currentUser = (request as any).user;
      const targetPtName = formatted.patientName || 'بیمار';
      if (data.status === 'canceled') {
        logActivity({
          userId: currentUser?.id,
          username: currentUser?.username,
          userName: currentUser?.name,
          userRole: currentUser?.role,
          actionType: 'cancel_appointment',
          actionCategory: 'appointment',
          entityType: 'appointment',
          entityId: id,
          patientId: updatedApt.patientId,
          patientName: targetPtName,
          practice: updatedApt.practice,
          description: `لغو نوبت ${targetPtName} (علت: ${data.cancellationReason || 'عدم مراجعه یا تماس'})`,
          details: { reason: data.cancellationReason, type: data.cancellationType }
        });
      } else if (data.date || data.timeSlot) {
        logActivity({
          userId: currentUser?.id,
          username: currentUser?.username,
          userName: currentUser?.name,
          userRole: currentUser?.role,
          actionType: 'reschedule_appointment',
          actionCategory: 'appointment',
          entityType: 'appointment',
          entityId: id,
          patientId: updatedApt.patientId,
          patientName: targetPtName,
          practice: updatedApt.practice,
          description: `تغییر زمان نوبت ${targetPtName} به تاریخ ${newDate} ساعت ${newTimeSlot}`,
          details: { date: newDate, timeSlot: newTimeSlot }
        });
      }

      return reply.send({
        success: true,
        data: formatted
      });
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({
        success: false,
        error: 'خطا در ویرایش نوبت'
      });
    }
  } });
}
