import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { query, withTransaction } from '../db.js';
import { getActor, getClientIp, requireAuth, requireRoles } from '../auth.js';
import { AppError, NotFoundError } from '../errors.js';
import { addAuditLog, isUuid } from '../helpers.js';

const createDueSchema = z.object({
  customerId: z.string().min(1),
  chargeDescription: z.string().trim().min(1).max(300),
  relatedTransactionRef: z.string().optional().nullable(),
  totalPayable: z.number().positive(),
  dueDate: z.string().min(1),
});

const updateDueSchema = z.object({
  chargeDescription: z.string().optional(),
  dueDate: z.string().optional(),
  status: z.string().optional(),
});

const recordPaymentSchema = z.object({
  amount: z.number().positive(),
  paymentDate: z.string().min(1),
  method: z.string().trim().min(1).max(60),
  reference: z.string().trim().min(1).max(120),
  notes: z.string().optional().nullable(),
});

function formatDate(d: unknown): string {
  if (!d) return '';
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  return String(d).slice(0, 10);
}

async function attachPayments(dueRows: Record<string, unknown>[]) {
  if (dueRows.length === 0) return [];
  const ids = dueRows.map((d) => String(d.Id));
  const { rows: payRows } = await query(
    `SELECT p.*, st."FullName" AS "RecordedByStaffName"
     FROM payments p
     JOIN staff st ON st."Id" = p."RecordedByStaffId"
     WHERE p."DueId" = ANY($1::uuid[])
     ORDER BY p."PaymentDate" ASC`,
    [ids]
  );

  const byDue = new Map<string, Array<Record<string, unknown>>>();
  for (const p of payRows) {
    const k = String(p.DueId);
    const arr = byDue.get(k) || [];
    arr.push({
      id: String(p.Id),
      paymentDate: formatDate(p.PaymentDate),
      amount: Number(p.Amount),
      method: String(p.Method),
      reference: String(p.Reference),
      recordedByStaffName: String(p.RecordedByStaffName),
      notes: p.Notes ? String(p.Notes) : undefined,
    });
    byDue.set(k, arr);
  }

  return dueRows.map((d) => ({
    id: String(d.Id),
    dueId: String(d.DueCode),
    customerId: String(d.CustomerId),
    customerCode: String(d.CustomerCode),
    customerName: String(d.CustomerName),
    chargeDescription: String(d.ChargeDescription),
    relatedTransactionRef: d.RelatedTransactionRef ? String(d.RelatedTransactionRef) : undefined,
    totalPayable: Number(d.TotalPayable),
    paidAmount: Number(d.PaidAmount),
    outstandingBalance: Number(d.OutstandingBalance),
    dueDate: formatDate(d.DueDate),
    status: String(d.Status),
    paymentHistory: byDue.get(String(d.Id)) || [],
    createdAt: new Date(String(d.CreatedAt)).toISOString(),
    updatedAt: new Date(String(d.UpdatedAt)).toISOString(),
  }));
}

export const duesRoutes = new Hono();
duesRoutes.use('*', requireAuth);

duesRoutes.get('/', async (c) => {
  const customerId = c.req.query('customerId');
  const status = c.req.query('status');
  const search = c.req.query('search')?.trim().toLowerCase() || '';

  const where: string[] = [];
  const params: unknown[] = [];

  if (customerId && isUuid(customerId)) {
    params.push(customerId);
    where.push(`d."CustomerId" = $${params.length}`);
  }
  if (status && status !== 'All') {
    params.push(status);
    where.push(`d."Status" = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const p = `$${params.length}`;
    where.push(
      `(LOWER(d."DueCode") LIKE ${p} OR LOWER(cu."FullName") LIKE ${p} OR LOWER(cu."CustomerCode") LIKE ${p} OR LOWER(d."ChargeDescription") LIKE ${p})`
    );
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT d.*, cu."CustomerCode", cu."FullName" AS "CustomerName"
     FROM customer_dues d
     JOIN customers cu ON cu."Id" = d."CustomerId"
     ${whereSql}
     ORDER BY d."CreatedAt" DESC`,
    params
  );

  return c.json(await attachPayments(rows));
});

duesRoutes.post('/', requireRoles('Super Admin', 'Admin', 'Staff', 'Accounts Staff'), async (c) => {
  const req = createDueSchema.parse(await c.req.json());
  if (!isUuid(req.customerId)) throw new NotFoundError('Invalid customer ID.');
  const actor = getActor(c);
  const ip = getClientIp(c);
  const payable = Math.round(req.totalPayable * 100) / 100;

  const dueId = await withTransaction(async (client) => {
    const custRes = await client.query(`SELECT "Id", "FullName" FROM customers WHERE "Id" = $1`, [req.customerId]);
    const customer = custRes.rows[0];
    if (!customer) throw new NotFoundError('Customer not found.');

    const cntRes = await client.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM customer_dues`);
    const seq = Number(cntRes.rows[0]?.count ?? 0) + 4001;
    const dueCode = `DUE-${seq}`;
    const newId = crypto.randomUUID();

    await client.query(
      `INSERT INTO customer_dues (
        "Id", "DueCode", "CustomerId", "ChargeDescription", "RelatedTransactionRef",
        "TotalPayable", "PaidAmount", "OutstandingBalance", "DueDate", "Status", "CreatedByStaffId"
      ) VALUES ($1,$2,$3,$4,$5,$6,0,$6,$7::date,'Pending',$8)`,
      [newId, dueCode, customer.Id, req.chargeDescription, req.relatedTransactionRef?.trim() || null, payable, req.dueDate, actor.staffId]
    );

    await addAuditLog(
      {
        actor,
        action: 'Created',
        module: 'Dues & Payments',
        recordReference: dueCode,
        description: `Created due record of ₹${payable.toFixed(2)} for ${customer.FullName}`,
        customerId: String(customer.Id),
        ipAddress: ip,
      },
      client
    );

    return newId;
  });

  const { rows } = await query(
    `SELECT d.*, cu."CustomerCode", cu."FullName" AS "CustomerName"
     FROM customer_dues d JOIN customers cu ON cu."Id" = d."CustomerId" WHERE d."Id" = $1`,
    [dueId]
  );
  const [mapped] = await attachPayments(rows);
  return c.json(mapped);
});

duesRoutes.put('/:id', requireRoles('Super Admin', 'Admin', 'Accounts Staff'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Due record not found.');
  const req = updateDueSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows: existingRows } = await query(`SELECT * FROM customer_dues WHERE "Id" = $1 LIMIT 1`, [id]);
  const due = existingRows[0];
  if (!due) throw new NotFoundError('Due record not found.');

  const nextDesc = req.chargeDescription?.trim() || String(due.ChargeDescription);
  const nextDate = req.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(req.dueDate) ? req.dueDate : formatDate(due.DueDate);
  const isWaived = req.status === 'Waived';
  const nextStatus = isWaived ? 'Waived' : String(due.Status);
  const nextBalance = isWaived ? 0 : Number(due.OutstandingBalance);

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE customer_dues
       SET "ChargeDescription"=$1, "DueDate"=$2::date, "Status"=$3, "OutstandingBalance"=$4, "UpdatedAt"=now()
       WHERE "Id"=$5`,
      [nextDesc, nextDate, nextStatus, nextBalance, id]
    );
    await addAuditLog(
      {
        actor,
        action: 'Updated',
        module: 'Dues & Payments',
        recordReference: String(due.DueCode),
        description: `Updated due record ${due.DueCode}`,
        customerId: String(due.CustomerId),
        previousValue: { chargeDescription: due.ChargeDescription, dueDate: formatDate(due.DueDate), status: due.Status },
        newValue: { chargeDescription: nextDesc, dueDate: nextDate, status: nextStatus },
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT d.*, cu."CustomerCode", cu."FullName" AS "CustomerName"
     FROM customer_dues d JOIN customers cu ON cu."Id" = d."CustomerId" WHERE d."Id" = $1`,
    [id]
  );
  const [mapped] = await attachPayments(rows);
  return c.json(mapped);
});

duesRoutes.post('/:id/payments', requireRoles('Super Admin', 'Admin', 'Staff', 'Accounts Staff'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Due record not found.');
  const req = recordPaymentSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);
  const amount = Math.round(req.amount * 100) / 100;

  await withTransaction(async (client) => {
    const { rows: dueRows } = await client.query(
      `SELECT * FROM customer_dues WHERE "Id" = $1 FOR UPDATE`,
      [id]
    );
    const due = dueRows[0];
    if (!due) throw new NotFoundError('Due record not found.');

    const outstanding = Number(due.OutstandingBalance);
    if (amount > outstanding) {
      throw new AppError('Payment amount cannot exceed the outstanding balance.');
    }

    await client.query(
      `INSERT INTO payments ("Id", "DueId", "PaymentDate", "Amount", "Method", "Reference", "Notes", "RecordedByStaffId")
       VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8)`,
      [crypto.randomUUID(), id, req.paymentDate, amount, req.method, req.reference, req.notes?.trim() || null, actor.staffId]
    );

    const prevPaid = Number(due.PaidAmount);
    const totalPayable = Number(due.TotalPayable);
    const newPaid = Math.round((prevPaid + amount) * 100) / 100;
    const newOutstanding = Math.max(0, Math.round((totalPayable - newPaid) * 100) / 100);
    const newStatus = newOutstanding === 0 ? 'Paid' : 'Partially Paid';

    await client.query(
      `UPDATE customer_dues
       SET "PaidAmount"=$1, "OutstandingBalance"=$2, "Status"=$3, "UpdatedAt"=now()
       WHERE "Id"=$4`,
      [newPaid, newOutstanding, newStatus, id]
    );

    await addAuditLog(
      {
        actor,
        action: 'Payment Recorded',
        module: 'Dues & Payments',
        recordReference: String(due.DueCode),
        description: `Recorded external payment of ₹${amount.toFixed(2)} (${req.method}) against ${due.DueCode} — remaining ₹${newOutstanding.toFixed(2)}`,
        customerId: String(due.CustomerId),
        previousValue: { paidAmount: prevPaid },
        newValue: { paidAmount: newPaid, outstandingBalance: newOutstanding, status: newStatus, reference: req.reference },
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT d.*, cu."CustomerCode", cu."FullName" AS "CustomerName"
     FROM customer_dues d JOIN customers cu ON cu."Id" = d."CustomerId" WHERE d."Id" = $1`,
    [id]
  );
  const [mapped] = await attachPayments(rows);
  return c.json(mapped);
});
