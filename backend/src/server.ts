import Fastify from 'fastify';
import cors from '@fastify/cors';
import compress from '@fastify/compress';
import multipart from '@fastify/multipart';
import dotenv from 'dotenv';
import { checkDbConnection, closeDatabase } from './config/database.js';
import { authRouter, getSessionUser } from './modules/auth/auth.router.js';
import { settingsRouter } from './modules/settings/settings.router.js';
import { doctorsRouter } from './modules/doctors/doctors.router.js';
import { servicesRouter } from './modules/services/services.router.js';
import { paymentAccountsRouter } from './modules/paymentAccounts/paymentAccounts.router.js';
import { patientsRouter } from './modules/patients/patients.router.js';
import { appointmentsRouter } from './modules/appointments/appointments.router.js';
import { financeRouter } from './modules/finance/finance.router.js';
import { followupsRouter } from './modules/followups/followups.router.js';
import { onlineRequestsRouter } from './modules/onlineRequests/onlineRequests.router.js';
import { depositsRouter } from './modules/deposits/deposits.router.js';
import { excelImportRouter } from './modules/import/excelImport.router.js';
import { commitmentsRouter } from './modules/commitments/commitments.router.js';
import { inventoryRouter } from './modules/inventory/inventory.router.js';
import { doctorRouter } from './modules/doctor/doctor.router.js';
import { walkInVisitsRouter } from './modules/walkInVisits/walkInVisits.router.js';
import { bootstrapRouter } from './modules/bootstrap/bootstrap.router.js';

dotenv.config();

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '127.0.0.1';
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

const app = Fastify({
  logger: {
    level: 'info',
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        ignore: 'pid,hostname'
      }
    }
  }
});

// Register CORS for Frontend local development with credentials support for cookies
await app.register(cors, {
  origin: [CORS_ORIGIN, 'http://localhost:5173', 'http://127.0.0.1:5173'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
});

// Register Response Compression
await app.register(compress, {
  global: true,
  threshold: 1024
});

// Register Multipart for File Uploads
await app.register(multipart, {
  limits: {
    fileSize: 10 * 1024 * 1024
  }
});

// GET /api/health endpoint (Public)
app.get('/api/health', async (request, reply) => {
  const isDbConnected = checkDbConnection();
  if (isDbConnected) {
    return reply.status(200).send({
      ok: true,
      database: 'connected',
      timestamp: new Date().toISOString()
    });
  } else {
    return reply.status(500).send({
      ok: false,
      database: 'disconnected',
      timestamp: new Date().toISOString()
    });
  }
});

// Register Authentication Router
await app.register(authRouter, { prefix: '/api/auth' });

// ====================================================================
// SERVER-SIDE SECURITY & ROLE-BASED ACCESS CONTROL (RBAC)
// ====================================================================
app.addHook('preHandler', async (request, reply) => {
  const url = request.url.split('?')[0];

  // Public endpoints bypass authentication
  if (
    url === '/api/health' ||
    url.startsWith('/api/auth/login') ||
    url.startsWith('/api/auth/logout') ||
    request.method === 'OPTIONS'
  ) {
    return;
  }

  // All other /api/* endpoints require a valid session
  if (url.startsWith('/api/')) {
    const user = getSessionUser(request);
    if (!user) {
      return reply.status(401).send({
        success: false,
        error: 'احراز هویت الزامی است. لطفاً وارد سیستم شوید.'
      });
    }

    // Attach authenticated user to request
    (request as any).user = user;

    // Doctor-only endpoints: Doctor panel, Personal commitments, Personal accounts/transactions

    const isDoctorOnlyEndpoint =
      url.startsWith('/api/doctor/') ||
      url === '/api/doctor' ||
      url.startsWith('/api/commitments') ||
      url.startsWith('/api/inventory');


    if (isDoctorOnlyEndpoint && user.role !== 'doctor') {
      return reply.status(403).send({
        success: false,
        error: 'دسترسی غیرمجاز: اطلاعات و پنل پزشک برای منشی مجاز نمی‌باشد.'
      });
    }
  }
});

// Register Business Routers
await app.register(settingsRouter, { prefix: '/api/settings' });
await app.register(doctorsRouter, { prefix: '/api/doctors' });
await app.register(servicesRouter, { prefix: '/api/services' });
await app.register(paymentAccountsRouter, { prefix: '/api/payment-accounts' });
await app.register(patientsRouter, { prefix: '/api/patients' });
await app.register(appointmentsRouter, { prefix: '/api/appointments' });
await app.register(financeRouter, { prefix: '/api/finance' });
await app.register(followupsRouter, { prefix: '/api/tasks' });
await app.register(onlineRequestsRouter, { prefix: '/api/online-requests' });
await app.register(excelImportRouter, { prefix: '/api/import' });
await app.register(depositsRouter, { prefix: '/api/deposits' });
await app.register(walkInVisitsRouter, { prefix: '/api/walk-in-visits' });
await app.register(bootstrapRouter, { prefix: '/api/bootstrap' });

// Register Doctor Management Panel Routers
await app.register(commitmentsRouter, { prefix: '/api/commitments' });
await app.register(inventoryRouter, { prefix: '/api/inventory' });
await app.register(doctorRouter, { prefix: '/api/doctor' });

// Clean Fastify close hook
app.addHook('onClose', async () => {
  closeDatabase();
});

// Start Server
const start = async () => {
  try {
    await app.listen({ port: PORT, host: HOST });
    console.log(`[Backend Server] Server running at http://${HOST}:${PORT}`);
  } catch (err) {
    app.log.error(err);
    closeDatabase();
    process.exit(1);
  }
};

// Graceful signal termination handlers for Node.js v24 clean cleanup
const handleShutdown = async (signal: string) => {
  console.log(`[Backend Server] Received ${signal}, closing server gracefully...`);
  try {
    await app.close();
  } catch (err) {
    console.error('[Backend Server] Error during shutdown:', err);
  } finally {
    closeDatabase();
    process.exit(0);
  }
};

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));

start();
