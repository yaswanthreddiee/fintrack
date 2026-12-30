import { Hono } from 'hono';
import { query } from '../db.js';
import { requireAuth } from '../auth.js';

export const dashboardRoutes = new Hono();
dashboardRoutes.use('*', requireAuth);

dashboardRoutes.get('/metrics', async (c) => {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;

  const [cust, cards, banks, txToday, txMonth, kyc, dues] = await Promise.all([
    query<{ total: string; active: string }>(
      `SELECT COUNT(*)::text AS total,
              COUNT(*) FILTER (WHERE "Status" = 'Active')::text AS active
       FROM customers`
    ),
    query<{ total: string; active: string }>(
      `SELECT COUNT(*)::text AS total,
              COUNT(*) FILTER (WHERE "Status" = 'Active')::text AS active
       FROM cards`
    ),
    query<{ total: string }>(`SELECT COUNT(*)::text AS total FROM bank_accounts`),
    query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM transactions WHERE "TransactionDate" = $1::date`,
      [today]
    ),
    query<{ total: string; vol: string; charges: string }>(
      `SELECT COUNT(*)::text AS total,
              COALESCE(SUM("OriginalAmount"), 0)::text AS vol,
              COALESCE(SUM("CalculatedCharges"), 0)::text AS charges
       FROM transactions
       WHERE "TransactionDate" >= $1::date AND "TransactionDate" <= $2::date`,
      [monthStart, today]
    ),
    query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
       FROM customer_kyc
       WHERE "Status" IN ('Pending', 'Not Submitted')`
    ),
    query<{ total: string; amount: string }>(
      `SELECT COUNT(*)::text AS total,
              COALESCE(SUM("OutstandingBalance"), 0)::text AS amount
       FROM customer_dues
       WHERE "OutstandingBalance" > 0 AND "Status" <> 'Waived'`
    ),
  ]);

  return c.json({
    totalCustomers: Number(cust.rows[0]?.total ?? 0),
    activeCustomers: Number(cust.rows[0]?.active ?? 0),
    totalCards: Number(cards.rows[0]?.total ?? 0),
    activeCards: Number(cards.rows[0]?.active ?? 0),
    totalBankAccounts: Number(banks.rows[0]?.total ?? 0),
    transactionsToday: Number(txToday.rows[0]?.total ?? 0),
    monthlyTransactions: Number(txMonth.rows[0]?.total ?? 0),
    pendingKycRecords: Number(kyc.rows[0]?.total ?? 0),
    outstandingDuesAmount: Number(dues.rows[0]?.amount ?? 0),
    outstandingDuesCount: Number(dues.rows[0]?.total ?? 0),
    monthlyRecordedVolume: Number(txMonth.rows[0]?.vol ?? 0),
    monthlyCalculatedCharges: Number(txMonth.rows[0]?.charges ?? 0),
  });
});
