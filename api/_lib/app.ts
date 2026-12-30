import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { ensureInitialized, query } from './db';
import { handleError } from './errors';
import { authRoutes } from './routes/auth';
import { dashboardRoutes } from './routes/dashboard';
import { customerRoutes } from './routes/customers';
import { cardRoutes } from './routes/cards';
import { bankAccountRoutes } from './routes/bankAccounts';
import { transactionRoutes } from './routes/transactions';
import { kycRoutes } from './routes/kyc';
import { duesRoutes } from './routes/dues';
import { documentRoutes } from './routes/documents';
import { reportRoutes } from './routes/reports';
import { auditLogRoutes, staffRoutes } from './routes/staffAndAudit';

export const app = new Hono().basePath('/api');

app.use(
  '*',
  cors({
    origin: (origin) => {
      if (!origin) return '*';
      const allowed = new Set(
        [
          'http://localhost:5173',
          process.env.FRONTEND_BASE_URL,
          process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
        ]
          .filter(Boolean)
          .map((u) => u!.replace(/\/+$/, ''))
      );
      return allowed.has(origin) ? origin : '';
    },
    allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  })
);

app.use('*', async (c, next) => {
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Cache-Control', 'no-store');
  await next();
});

app.get('/health', async (c) => {
  let dbConnected = false;
  try {
    await ensureInitialized();
    await query('SELECT 1');
    dbConnected = true;
  } catch (err) {
    console.error('[Health Check DB Error]', err);
    dbConnected = false;
  }

  const payload = {
    status: dbConnected ? 'healthy' : 'unhealthy',
    database: dbConnected ? 'connected' : 'unreachable',
    service: 'FinTrack.Api',
    utc: new Date().toISOString(),
  };

  return c.json(payload, dbConnected ? 200 : 503);
});

app.route('/auth', authRoutes);
app.route('/dashboard', dashboardRoutes);
app.route('/customers', customerRoutes);
app.route('/cards', cardRoutes);
app.route('/bank-accounts', bankAccountRoutes);
app.route('/transactions', transactionRoutes);
app.route('/kyc', kycRoutes);
app.route('/dues', duesRoutes);
app.route('/', documentRoutes);
app.route('/reports', reportRoutes);
app.route('/staff', staffRoutes);
app.route('/audit-logs', auditLogRoutes);

app.onError(handleError);
app.notFound((c) => c.json({ message: 'API route not found.', code: 'NOT_FOUND' }, 404));
