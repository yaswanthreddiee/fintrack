import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { query, withTransaction } from '../db.js';
import { getActor, getClientIp, requireAuth, requireRoles } from '../auth.js';
import { ConflictError, NotFoundError } from '../errors.js';
import { addAuditLog, calculateCharge, isUuid } from '../helpers.js';

const createTxnSchema = z.object({
  customerId: z.string().min(1),
  cardId: z.string().min(1),
  bankAccountId: z.string().optional().nullable(),
  originalAmount: z.number().positive(),
  appliedPercentage: z.number().min(0).max(25),
  actualTransferredAmount: z.number().min(0),
  transactionDate: z.string().min(1),
  transactionTime: z.string().min(1),
  externalReference: z.string().trim().min(1).max(120),
  status: z.string().optional().default('Recorded'),
  remarks: z.string().optional().nullable(),
  idempotencyKey: z.string().optional().nullable(),
});

const updateStatusSchema = z.object({
  status: z.enum(['Recorded', 'Verified', 'Disputed', 'Cancelled']),
  remarks: z.string().optional().nullable(),
});

function formatDate(d: unknown): string {
  if (!d) return '';
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  return String(d).slice(0, 10);
}

function mapTxn(t: Record<string, unknown>) {
  return {
    id: String(t.Id),
    transactionId: String(t.TransactionCode),
    customerId: String(t.CustomerId),
    customerCode: String(t.CustomerCode),
    customerName: String(t.CustomerName),
    cardId: String(t.CardId),
    cardCode: String(t.CardCode),
    cardType: String(t.CardType),
    maskedCardNumber: String(t.MaskedCardNumber),
    bankAccountId: t.BankAccountId ? String(t.BankAccountId) : undefined,
    originalAmount: Number(t.OriginalAmount),
    appliedPercentage: Number(t.AppliedPercentage),
    calculatedCharges: Number(t.CalculatedCharges),
    actualTransferredAmount: Number(t.ActualTransferredAmount),
    transactionDate: formatDate(t.TransactionDate),
    transactionTime: String(t.TransactionTime).slice(0, 5),
    externalReference: String(t.ExternalReference),
    status: String(t.Status),
    remarks: t.Remarks ? String(t.Remarks) : undefined,
    recordedByStaffId: String(t.RecordedByStaffId),
    recordedByStaffName: String(t.RecordedByStaffName),
    createdAt: new Date(String(t.CreatedAt)).toISOString(),
  };
}

const TXN_SELECT = `
  SELECT t.*, cu."CustomerCode", cu."FullName" AS "CustomerName",
         cd."CardCode", cd."CardType", cd."MaskedCardNumber",
         st."FullName" AS "RecordedByStaffName"
  FROM transactions t
  JOIN customers cu ON cu."Id" = t."CustomerId"
  JOIN cards cd ON cd."Id" = t."CardId"
  JOIN staff st ON st."Id" = t."RecordedByStaffId"
`;

export const transactionRoutes = new Hono();
transactionRoutes.use('*', requireAuth);

transactionRoutes.get('/', async (c) => {
  const customerId = c.req.query('customerId');
  const cardId = c.req.query('cardId');
  const status = c.req.query('status');
  const dateFrom = c.req.query('dateFrom');
  const dateTo = c.req.query('dateTo');
  const search = c.req.query('search')?.trim().toLowerCase() || '';

  const where: string[] = [];
  const params: unknown[] = [];

  if (customerId && isUuid(customerId)) {
    params.push(customerId);
    where.push(`t."CustomerId" = $${params.length}`);
  }
  if (cardId && isUuid(cardId)) {
    params.push(cardId);
    where.push(`t."CardId" = $${params.length}`);
  }
  if (status && status !== 'All') {
    params.push(status);
    where.push(`t."Status" = $${params.length}`);
  }
  if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
    params.push(dateFrom);
    where.push(`t."TransactionDate" >= $${params.length}::date`);
  }
  if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
    params.push(dateTo);
    where.push(`t."TransactionDate" <= $${params.length}::date`);
  }
  if (search) {
    params.push(`%${search}%`);
    const p = `$${params.length}`;
    where.push(
      `(LOWER(t."TransactionCode") LIKE ${p} OR LOWER(cu."FullName") LIKE ${p} OR LOWER(cu."CustomerCode") LIKE ${p} OR LOWER(t."ExternalReference") LIKE ${p} OR cd."LastFourDigits" LIKE ${p})`
    );
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows } = await query(`${TXN_SELECT} ${whereSql} ORDER BY t."CreatedAt" DESC`, params);
  return c.json(rows.map(mapTxn));
});

transactionRoutes.post('/', requireRoles('Super Admin', 'Admin', 'Staff', 'Accounts Staff'), async (c) => {
  const req = createTxnSchema.parse(await c.req.json());
  if (!isUuid(req.customerId) || !isUuid(req.cardId)) {
    throw new NotFoundError('Invalid customer or card identifier.');
  }
  const actor = getActor(c);
  const ip = getClientIp(c);
  const idempotencyKey = c.req.header('idempotency-key') || req.idempotencyKey || null;

  if (idempotencyKey) {
    const { rows: existing } = await query(`${TXN_SELECT} WHERE t."IdempotencyKey" = $1 LIMIT 1`, [idempotencyKey]);
    if (existing[0]) return c.json(mapTxn(existing[0]));
  }

  const extRef = req.externalReference.trim();
  const appliedPct = Math.round(req.appliedPercentage * 100) / 100;
  const originalAmt = Math.round(req.originalAmount * 100) / 100;
  const calculatedCharges = calculateCharge(originalAmt, appliedPct);
  const actualTransferred = Math.round(req.actualTransferredAmount * 100) / 100;

  const txnId = await withTransaction(async (client) => {
    const dup = await client.query(`SELECT 1 FROM transactions WHERE "ExternalReference" = $1 LIMIT 1`, [extRef]);
    if (dup.rows.length > 0) {
      throw new ConflictError(
        `A transaction with external reference '${extRef}' is already recorded.`,
        'DUPLICATE_TRANSACTION'
      );
    }

    const custRes = await client.query(`SELECT "Id" FROM customers WHERE "Id" = $1`, [req.customerId]);
    if (!custRes.rows[0]) throw new NotFoundError('Customer not found.');

    const cardRes = await client.query(
      `SELECT "Id", "MaskedCardNumber" FROM cards WHERE "Id" = $1 AND "CustomerId" = $2`,
      [req.cardId, req.customerId]
    );
    const card = cardRes.rows[0];
    if (!card) throw new NotFoundError('Registered card not found for this customer.');

    const cntRes = await client.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM transactions`);
    const seq = Number(cntRes.rows[0]?.count ?? 0) + 1;
    const txnCode = `TXN-${new Date().getUTCFullYear()}-${String(seq).padStart(4, '0')}`;
    const newId = crypto.randomUUID();
    const bankAccountId = req.bankAccountId && isUuid(req.bankAccountId) ? req.bankAccountId : null;

    await client.query(
      `INSERT INTO transactions (
        "Id", "TransactionCode", "CustomerId", "CardId", "BankAccountId",
        "OriginalAmount", "AppliedPercentage", "CalculatedCharges", "ActualTransferredAmount",
        "TransactionDate", "TransactionTime", "ExternalReference", "IdempotencyKey",
        "Status", "Remarks", "RecordedByStaffId"
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::date,$11::time,$12,$13,$14,$15,$16)`,
      [
        newId,
        txnCode,
        req.customerId,
        req.cardId,
        bankAccountId,
        originalAmt,
        appliedPct,
        calculatedCharges,
        actualTransferred,
        req.transactionDate,
        req.transactionTime,
        extRef,
        idempotencyKey,
        req.status || 'Recorded',
        req.remarks?.trim() || null,
        actor.staffId,
      ]
    );

    await addAuditLog(
      {
        actor,
        action: 'Created',
        module: 'Transactions',
        recordReference: txnCode,
        description: `Recorded external transaction ₹${originalAmt.toFixed(2)} (${card.MaskedCardNumber} @ ${appliedPct}%) — ref ${extRef}`,
        customerId: req.customerId,
        newValue: {
          txnCode,
          originalAmount: originalAmt,
          appliedPercentage: appliedPct,
          calculatedCharges,
          actualTransferredAmount: actualTransferred,
          extRef,
        },
        ipAddress: ip,
      },
      client
    );

    return newId;
  });

  const { rows } = await query(`${TXN_SELECT} WHERE t."Id" = $1`, [txnId]);
  return c.json(mapTxn(rows[0]), 201);
});

transactionRoutes.patch('/:id/status', requireRoles('Super Admin', 'Admin', 'Accounts Staff'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Transaction record not found.');
  const req = updateStatusSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows: existingRows } = await query(`SELECT * FROM transactions WHERE "Id" = $1 LIMIT 1`, [id]);
  const txn = existingRows[0];
  if (!txn) throw new NotFoundError('Transaction record not found.');

  const prev = String(txn.Status);
  const nextRemarks = req.remarks?.trim()
    ? txn.Remarks
      ? `${txn.Remarks} | ${req.remarks.trim()}`
      : req.remarks.trim()
    : txn.Remarks;

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE transactions SET "Status"=$1, "Remarks"=$2, "UpdatedAt"=now() WHERE "Id"=$3`,
      [req.status, nextRemarks, id]
    );
    await addAuditLog(
      {
        actor,
        action: 'Status Changed',
        module: 'Transactions',
        recordReference: String(txn.TransactionCode),
        description: `Changed transaction ${txn.TransactionCode} status from ${prev} to ${req.status}`,
        customerId: String(txn.CustomerId),
        previousValue: { status: prev },
        newValue: { status: req.status, remarks: req.remarks },
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(`${TXN_SELECT} WHERE t."Id" = $1`, [id]);
  return c.json(mapTxn(rows[0]));
});
