import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { query, withTransaction } from '../db.js';
import { getActor, getClientIp, requireAuth, requireRoles } from '../auth.js';
import { ConflictError, NotFoundError } from '../errors.js';
import { addAuditLog, isUuid } from '../helpers.js';

const createCustomerSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  mobileNumber: z.string().regex(/^\d{10}$/, 'Mobile number must be 10 digits.'),
  alternateMobileNumber: z.string().regex(/^\d{10}$/).optional().or(z.literal('')).nullable(),
  email: z.string().email().optional().or(z.literal('')).nullable(),
  address: z.string().trim().min(5).max(300),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  pincode: z.string().regex(/^\d{6}$/, 'Pincode must be 6 digits.'),
  aadhaarRef: z.string().trim().min(4).max(60),
  panRef: z.string().trim().min(4).max(60),
  aadhaarStatus: z.string().default('Pending'),
  panStatus: z.string().default('Pending'),
  assignedStaffId: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

const updateCustomerSchema = z.object({
  fullName: z.string().trim().min(2).max(150).optional(),
  mobileNumber: z.string().optional(),
  alternateMobileNumber: z.string().optional().nullable(),
  email: z.string().optional().nullable(),
  address: z.string().trim().min(5).max(300).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pincode: z.string().regex(/^\d{6}$/).optional(),
  status: z.string().optional(),
  assignedStaffId: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

function mapCustomer(r: Record<string, unknown>) {
  return {
    id: String(r.Id),
    customerId: String(r.CustomerCode),
    fullName: String(r.FullName),
    mobileNumber: String(r.MobileNumber),
    alternateMobileNumber: r.AlternateMobileNumber ? String(r.AlternateMobileNumber) : undefined,
    email: r.Email ? String(r.Email) : undefined,
    address: String(r.Address),
    city: String(r.City),
    state: String(r.State),
    pincode: String(r.Pincode),
    aadhaarRef: String(r.AadhaarRef),
    panRef: String(r.PanRef),
    aadhaarStatus: String(r.AadhaarStatus),
    panStatus: String(r.PanStatus),
    status: String(r.Status),
    assignedStaffId: r.AssignedStaffId ? String(r.AssignedStaffId) : '',
    assignedStaffName: r.AssignedStaffName ? String(r.AssignedStaffName) : 'Unassigned',
    notes: r.Notes ? String(r.Notes) : undefined,
    createdAt: new Date(String(r.CreatedAt)).toISOString(),
    updatedAt: new Date(String(r.UpdatedAt)).toISOString(),
  };
}

export const customerRoutes = new Hono();
customerRoutes.use('*', requireAuth);

customerRoutes.get('/', async (c) => {
  const search = c.req.query('search')?.trim().toLowerCase() || '';
  const kycStatus = c.req.query('kycStatus') || '';
  const status = c.req.query('status') || '';
  const sortBy = (c.req.query('sortBy') || 'createdAt').toLowerCase();
  const sortDir = (c.req.query('sortDir') || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  const pageRaw = Number(c.req.query('page') || 1);
  const pageSizeRaw = Number(c.req.query('pageSize') || 10);
  const pageSize = Math.min(100, Math.max(1, Number.isFinite(pageSizeRaw) ? pageSizeRaw : 10));

  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    params.push(`%${search}%`);
    const p = `$${params.length}`;
    where.push(
      `(LOWER(c."CustomerCode") LIKE ${p} OR LOWER(c."FullName") LIKE ${p} OR c."MobileNumber" LIKE ${p} OR COALESCE(c."AlternateMobileNumber", '') LIKE ${p} OR LOWER(c."City") LIKE ${p})`
    );
  }
  if (status && status !== 'All') {
    params.push(status);
    where.push(`c."Status" = $${params.length}`);
  }
  if (kycStatus && kycStatus !== 'All') {
    if (kycStatus === 'Fully Verified') {
      where.push(`(c."AadhaarStatus" = 'Verified' AND c."PanStatus" = 'Verified')`);
    } else {
      params.push(kycStatus);
      const p = `$${params.length}`;
      where.push(`(c."AadhaarStatus" = ${p} OR c."PanStatus" = ${p})`);
    }
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const orderCol =
    sortBy === 'name' ? `c."FullName"` : sortBy === 'customerid' ? `c."CustomerCode"` : `c."CreatedAt"`;

  const countRes = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM customers c ${whereSql}`,
    params
  );
  const total = Number(countRes.rows[0]?.count ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, Number.isFinite(pageRaw) ? pageRaw : 1));
  const offset = (page - 1) * pageSize;

  const listParams = [...params, pageSize, offset];
  const { rows } = await query(
    `SELECT c.*,
            s."FullName" AS "AssignedStaffName",
            (SELECT COUNT(*)::int FROM cards cd WHERE cd."CustomerId" = c."Id") AS "CardCount",
            (SELECT COUNT(*)::int FROM bank_accounts ba WHERE ba."CustomerId" = c."Id") AS "BankAccountCount"
     FROM customers c
     LEFT JOIN staff s ON s."Id" = c."AssignedStaffId"
     ${whereSql}
     ORDER BY ${orderCol} ${sortDir}
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  const items = rows.map((r) => ({
    ...mapCustomer(r),
    cardCount: Number(r.CardCount ?? 0),
    bankAccountCount: Number(r.BankAccountCount ?? 0),
  }));

  return c.json({ items, total, page, pageSize, totalPages });
});

customerRoutes.get('/all', async (c) => {
  const { rows } = await query(
    `SELECT c.*, s."FullName" AS "AssignedStaffName"
     FROM customers c
     LEFT JOIN staff s ON s."Id" = c."AssignedStaffId"
     ORDER BY c."FullName" ASC`
  );
  return c.json(rows.map(mapCustomer));
});

customerRoutes.get('/check-mobile', async (c) => {
  const mobile = (c.req.query('mobile') || '').replace(/\D/g, '');
  const excludeId = c.req.query('excludeId');
  if (mobile.length < 10) return c.json(null);

  const params: unknown[] = [mobile];
  let excludeSql = '';
  if (excludeId && isUuid(excludeId)) {
    params.push(excludeId);
    excludeSql = `AND c."Id" <> $2`;
  }

  const { rows } = await query(
    `SELECT c.*, s."FullName" AS "AssignedStaffName"
     FROM customers c
     LEFT JOIN staff s ON s."Id" = c."AssignedStaffId"
     WHERE c."MobileNumber" = $1 ${excludeSql}
     LIMIT 1`,
    params
  );

  return c.json(rows[0] ? mapCustomer(rows[0]) : null);
});

customerRoutes.get('/:id', async (c) => {
  const id = c.req.param('id') ?? '';
  const col = isUuid(id) ? `c."Id"` : `c."CustomerCode"`;
  const { rows } = await query(
    `SELECT c.*, s."FullName" AS "AssignedStaffName"
     FROM customers c
     LEFT JOIN staff s ON s."Id" = c."AssignedStaffId"
     WHERE ${col} = $1
     LIMIT 1`,
    [id]
  );
  if (!rows[0]) throw new NotFoundError('Customer not found.');
  return c.json(mapCustomer(rows[0]));
});

customerRoutes.post('/', requireRoles('Super Admin', 'Admin', 'Staff'), async (c) => {
  const req = createCustomerSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);
  const mobile = req.mobileNumber.replace(/\D/g, '');

  const createdId = await withTransaction(async (client) => {
    const dup = await client.query(
      `SELECT "FullName", "CustomerCode" FROM customers WHERE "MobileNumber" = $1 LIMIT 1`,
      [mobile]
    );
    if (dup.rows[0]) {
      throw new ConflictError(
        `Duplicate mobile number detected: already assigned to ${dup.rows[0].FullName} (${dup.rows[0].CustomerCode}).`,
        'DUPLICATE_MOBILE'
      );
    }

    const cntRes = await client.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM customers`);
    let seq = Number(cntRes.rows[0]?.count ?? 0) + 1001;
    let code = `FT-${seq}`;
    while ((await client.query(`SELECT 1 FROM customers WHERE "CustomerCode" = $1`, [code])).rows.length > 0) {
      seq++;
      code = `FT-${seq}`;
    }

    const customerId = crypto.randomUUID();
    const assignedId = req.assignedStaffId && isUuid(req.assignedStaffId) ? req.assignedStaffId : actor.staffId;

    await client.query(
      `INSERT INTO customers (
        "Id", "CustomerCode", "FullName", "MobileNumber", "AlternateMobileNumber", "Email",
        "Address", "City", "State", "Pincode", "AadhaarRef", "PanRef",
        "AadhaarStatus", "PanStatus", "Status", "AssignedStaffId", "Notes"
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'Active',$15,$16)`,
      [
        customerId,
        code,
        req.fullName,
        mobile,
        req.alternateMobileNumber?.trim() || null,
        req.email?.trim() || null,
        req.address,
        req.city,
        req.state,
        req.pincode,
        req.aadhaarRef,
        req.panRef,
        req.aadhaarStatus,
        req.panStatus,
        assignedId,
        req.notes?.trim() || null,
      ]
    );

    const today = new Date().toISOString().slice(0, 10);
    for (const [docType, prefix, ref, st] of [
      ['Aadhaar', 'A', req.aadhaarRef, req.aadhaarStatus],
      ['PAN', 'P', req.panRef, req.panStatus],
    ] as const) {
      const verified = st === 'Verified';
      await client.query(
        `INSERT INTO customer_kyc (
          "Id", "KycCode", "CustomerId", "DocumentType", "MaskedReference",
          "Status", "VerificationMethod", "VerificationDate", "VerifiedByStaffId"
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          crypto.randomUUID(),
          `KYC-${prefix}-${seq}`,
          customerId,
          docType,
          ref,
          st,
          verified ? 'Manual Document Check' : 'Not Verified',
          verified ? today : null,
          verified ? actor.staffId : null,
        ]
      );
    }

    await addAuditLog(
      {
        actor,
        action: 'Created',
        module: 'Customers',
        recordReference: code,
        description: `Registered customer ${req.fullName} (${code})`,
        customerId,
        newValue: { customerCode: code, fullName: req.fullName, mobileNumber: mobile },
        ipAddress: ip,
      },
      client
    );

    return customerId;
  });

  const { rows } = await query(
    `SELECT c.*, s."FullName" AS "AssignedStaffName"
     FROM customers c
     LEFT JOIN staff s ON s."Id" = c."AssignedStaffId"
     WHERE c."Id" = $1`,
    [createdId]
  );
  return c.json(mapCustomer(rows[0]), 201);
});

customerRoutes.put('/:id', requireRoles('Super Admin', 'Admin', 'Staff'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Customer not found.');
  const req = updateCustomerSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows: existingRows } = await query(`SELECT * FROM customers WHERE "Id" = $1 LIMIT 1`, [id]);
  const existing = existingRows[0];
  if (!existing) throw new NotFoundError('Customer not found.');

  let nextMobile = String(existing.MobileNumber);
  if (req.mobileNumber && req.mobileNumber.trim()) {
    const digits = req.mobileNumber.replace(/\D/g, '');
    const dup = await query(
      `SELECT "FullName", "CustomerCode" FROM customers WHERE "Id" <> $1 AND "MobileNumber" = $2 LIMIT 1`,
      [id, digits]
    );
    if (dup.rows[0]) {
      throw new ConflictError(
        `Mobile number already belongs to ${dup.rows[0].FullName} (${dup.rows[0].CustomerCode}).`,
        'DUPLICATE_MOBILE'
      );
    }
    nextMobile = digits;
  }

  const nextFullName = req.fullName?.trim() || String(existing.FullName);
  const nextAlt = req.alternateMobileNumber !== undefined ? req.alternateMobileNumber?.trim() || null : existing.AlternateMobileNumber;
  const nextEmail = req.email !== undefined ? req.email?.trim() || null : existing.Email;
  const nextAddress = req.address?.trim() || String(existing.Address);
  const nextCity = req.city?.trim() || String(existing.City);
  const nextState = req.state?.trim() || String(existing.State);
  const nextPincode = req.pincode?.trim() || String(existing.Pincode);
  const nextStatus = req.status?.trim() || String(existing.Status);
  const nextNotes = req.notes !== undefined ? req.notes?.trim() || null : existing.Notes;

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE customers
       SET "FullName"=$1, "MobileNumber"=$2, "AlternateMobileNumber"=$3, "Email"=$4,
           "Address"=$5, "City"=$6, "State"=$7, "Pincode"=$8, "Status"=$9, "Notes"=$10, "UpdatedAt"=now()
       WHERE "Id" = $11`,
      [nextFullName, nextMobile, nextAlt, nextEmail, nextAddress, nextCity, nextState, nextPincode, nextStatus, nextNotes, id]
    );

    await addAuditLog(
      {
        actor,
        action: 'Updated',
        module: 'Customers',
        recordReference: String(existing.CustomerCode),
        description: `Updated customer profile for ${nextFullName}`,
        customerId: id,
        previousValue: {
          fullName: existing.FullName,
          mobileNumber: existing.MobileNumber,
          city: existing.City,
          status: existing.Status,
        },
        newValue: { fullName: nextFullName, mobileNumber: nextMobile, city: nextCity, status: nextStatus },
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT c.*, s."FullName" AS "AssignedStaffName"
     FROM customers c
     LEFT JOIN staff s ON s."Id" = c."AssignedStaffId"
     WHERE c."Id" = $1`,
    [id]
  );
  return c.json(mapCustomer(rows[0]));
});
