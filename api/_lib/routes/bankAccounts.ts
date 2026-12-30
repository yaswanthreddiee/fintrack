import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { query, withTransaction } from '../db.js';
import { getActor, getClientIp, requireAuth, requireRoles } from '../auth.js';
import { NotFoundError } from '../errors.js';
import { addAuditLog, isUuid, maskAccountLastFour } from '../helpers.js';

const createBankSchema = z.object({
  customerId: z.string().min(1),
  bankName: z.string().trim().min(1).max(120),
  accountHolderName: z.string().trim().min(1).max(150),
  lastFourDigits: z.string().regex(/^\d{4}$/, 'Only masked last 4 digits are accepted.'),
  accountType: z.enum(['Savings', 'Current']),
  ifscCode: z.string().trim().regex(/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/, 'Enter a valid 11-character IFSC code (e.g., HDFC0001234).'),
  branch: z.string().trim().min(1).max(150),
  status: z.string().optional().default('Active'),
  isPrimary: z.boolean().optional().default(false),
});

const updateBankSchema = z.object({
  bankName: z.string().optional(),
  accountHolderName: z.string().optional(),
  accountType: z.string().optional(),
  ifscCode: z.string().optional(),
  branch: z.string().optional(),
  status: z.string().optional(),
  isPrimary: z.boolean().optional(),
});

const updateBankStatusSchema = z.object({
  status: z.enum(['Active', 'Inactive', 'Closed']),
});

function mapBank(b: Record<string, unknown>) {
  return {
    id: String(b.Id),
    accountId: String(b.AccountCode),
    customerId: String(b.CustomerId),
    customerCode: String(b.CustomerCode),
    customerName: String(b.CustomerName),
    bankName: String(b.BankName),
    accountHolderName: String(b.AccountHolderName),
    maskedAccountNumber: String(b.MaskedAccountNumber),
    accountType: String(b.AccountType),
    ifscCode: String(b.IfscCode),
    branch: String(b.Branch),
    status: String(b.Status),
    isPrimary: Boolean(b.IsPrimary),
    createdAt: new Date(String(b.CreatedAt)).toISOString(),
  };
}

export const bankAccountRoutes = new Hono();
bankAccountRoutes.use('*', requireAuth);

bankAccountRoutes.get('/', async (c) => {
  const customerId = c.req.query('customerId');
  const status = c.req.query('status');
  const search = c.req.query('search')?.trim().toLowerCase() || '';

  const where: string[] = [];
  const params: unknown[] = [];

  if (customerId && isUuid(customerId)) {
    params.push(customerId);
    where.push(`b."CustomerId" = $${params.length}`);
  }
  if (status && status !== 'All') {
    params.push(status);
    where.push(`b."Status" = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const p = `$${params.length}`;
    where.push(
      `(LOWER(cu."FullName") LIKE ${p} OR LOWER(cu."CustomerCode") LIKE ${p} OR LOWER(b."BankName") LIKE ${p} OR LOWER(b."IfscCode") LIKE ${p} OR LOWER(b."MaskedAccountNumber") LIKE ${p})`
    );
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT b.*, cu."CustomerCode", cu."FullName" AS "CustomerName"
     FROM bank_accounts b
     JOIN customers cu ON cu."Id" = b."CustomerId"
     ${whereSql}
     ORDER BY b."CreatedAt" DESC`,
    params
  );

  return c.json(rows.map(mapBank));
});

bankAccountRoutes.post('/', requireRoles('Super Admin', 'Admin', 'Staff'), async (c) => {
  const req = createBankSchema.parse(await c.req.json());
  if (!isUuid(req.customerId)) throw new NotFoundError('Invalid customer ID.');
  const actor = getActor(c);
  const ip = getClientIp(c);
  const masked = maskAccountLastFour(req.lastFourDigits);
  const ifsc = req.ifscCode.toUpperCase();

  const bankId = await withTransaction(async (client) => {
    const custRes = await client.query(`SELECT "Id", "FullName" FROM customers WHERE "Id" = $1`, [req.customerId]);
    const customer = custRes.rows[0];
    if (!customer) throw new NotFoundError('Customer not found.');

    const cntRes = await client.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM bank_accounts`);
    const seq = Number(cntRes.rows[0]?.count ?? 0) + 3001;
    const accountCode = `BNK-${seq}`;
    const id = crypto.randomUUID();

    await client.query(
      `INSERT INTO bank_accounts (
        "Id", "AccountCode", "CustomerId", "BankName", "AccountHolderName",
        "MaskedAccountNumber", "AccountType", "IfscCode", "Branch", "Status", "IsPrimary", "CreatedByStaffId"
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        id,
        accountCode,
        customer.Id,
        req.bankName,
        req.accountHolderName,
        masked,
        req.accountType,
        ifsc,
        req.branch,
        req.status || 'Active',
        req.isPrimary,
        actor.staffId,
      ]
    );

    await addAuditLog(
      {
        actor,
        action: 'Created',
        module: 'Bank Accounts',
        recordReference: accountCode,
        description: `Added ${req.bankName} ${req.accountType} (${masked}) for ${customer.FullName}`,
        customerId: String(customer.Id),
        newValue: { accountCode, bankName: req.bankName, maskedAccountNumber: masked },
        ipAddress: ip,
      },
      client
    );

    return id;
  });

  const { rows } = await query(
    `SELECT b.*, cu."CustomerCode", cu."FullName" AS "CustomerName"
     FROM bank_accounts b
     JOIN customers cu ON cu."Id" = b."CustomerId"
     WHERE b."Id" = $1`,
    [bankId]
  );
  return c.json(mapBank(rows[0]));
});

bankAccountRoutes.put('/:id', requireRoles('Super Admin', 'Admin', 'Staff'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Bank account not found.');
  const req = updateBankSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows: existingRows } = await query(`SELECT * FROM bank_accounts WHERE "Id" = $1 LIMIT 1`, [id]);
  const acc = existingRows[0];
  if (!acc) throw new NotFoundError('Bank account not found.');

  const nextBank = req.bankName?.trim() || String(acc.BankName);
  const nextHolder = req.accountHolderName?.trim() || String(acc.AccountHolderName);
  const nextType = req.accountType?.trim() || String(acc.AccountType);
  const nextIfsc = req.ifscCode?.trim().toUpperCase() || String(acc.IfscCode);
  const nextBranch = req.branch?.trim() || String(acc.Branch);
  const nextStatus = req.status?.trim() || String(acc.Status);
  const nextPrimary = req.isPrimary !== undefined ? req.isPrimary : Boolean(acc.IsPrimary);

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE bank_accounts
       SET "BankName"=$1, "AccountHolderName"=$2, "AccountType"=$3, "IfscCode"=$4,
           "Branch"=$5, "Status"=$6, "IsPrimary"=$7, "UpdatedAt"=now()
       WHERE "Id"=$8`,
      [nextBank, nextHolder, nextType, nextIfsc, nextBranch, nextStatus, nextPrimary, id]
    );
    await addAuditLog(
      {
        actor,
        action: 'Updated',
        module: 'Bank Accounts',
        recordReference: String(acc.AccountCode),
        description: `Updated bank account ${acc.AccountCode} (${acc.MaskedAccountNumber})`,
        customerId: String(acc.CustomerId),
        previousValue: { bankName: acc.BankName, accountHolderName: acc.AccountHolderName, ifscCode: acc.IfscCode, status: acc.Status },
        newValue: { bankName: nextBank, accountHolderName: nextHolder, ifscCode: nextIfsc, status: nextStatus },
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT b.*, cu."CustomerCode", cu."FullName" AS "CustomerName"
     FROM bank_accounts b
     JOIN customers cu ON cu."Id" = b."CustomerId"
     WHERE b."Id" = $1`,
    [id]
  );
  return c.json(mapBank(rows[0]));
});

bankAccountRoutes.patch('/:id/status', requireRoles('Super Admin', 'Admin', 'Staff'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Bank account not found.');
  const req = updateBankStatusSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows } = await query(`SELECT * FROM bank_accounts WHERE "Id" = $1 LIMIT 1`, [id]);
  const acc = rows[0];
  if (!acc) throw new NotFoundError('Bank account not found.');

  await withTransaction(async (client) => {
    await client.query(`UPDATE bank_accounts SET "Status"=$1, "UpdatedAt"=now() WHERE "Id"=$2`, [req.status, id]);
    await addAuditLog(
      {
        actor,
        action: 'Status Changed',
        module: 'Bank Accounts',
        recordReference: String(acc.AccountCode),
        description: `Changed bank account status from ${acc.Status} to ${req.status}`,
        customerId: String(acc.CustomerId),
        ipAddress: ip,
      },
      client
    );
  });

  return c.body(null, 204);
});
