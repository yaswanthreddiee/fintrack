import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { query, withTransaction } from '../db.js';
import { getActor, getClientIp, requireAuth, requireRoles } from '../auth.js';
import { ConflictError, NotFoundError } from '../errors.js';
import { addAuditLog, extractLastFour, isUuid, maskCardLastFour } from '../helpers.js';

const createCardSchema = z.object({
  customerId: z.string().min(1),
  cardType: z.enum(['Debit', 'Credit']),
  cardNetwork: z.string().trim().min(1).max(30),
  bankName: z.string().trim().min(1).max(120),
  cardLabel: z.string().optional().default(''),
  lastFourDigits: z.string().regex(/^\d{4}$/, 'Only last 4 digits are allowed.'),
  chargePercentage: z.number().min(0).max(25),
  effectiveDate: z.string().min(1),
  status: z.string().optional().default('Active'),
  notes: z.string().optional().nullable(),
});

const updateChargeSchema = z.object({
  newPercentage: z.number().min(0).max(25),
  effectiveDate: z.string().min(1),
  reason: z.string().trim().min(1).max(300),
});

const updateCardSchema = z.object({
  cardLabel: z.string().optional(),
  bankName: z.string().optional(),
  cardNetwork: z.string().optional(),
  notes: z.string().optional().nullable(),
});

const updateStatusSchema = z.object({
  status: z.enum(['Active', 'Inactive', 'Blocked']),
});

function formatDate(d: unknown): string {
  if (!d) return '';
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  return String(d).slice(0, 10);
}

async function attachChargeHistory(cardRows: Record<string, unknown>[]) {
  if (cardRows.length === 0) return [];
  const cardIds = cardRows.map((c) => String(c.Id));
  const { rows: histRows } = await query(
    `SELECT h.*, s."FullName" AS "ChangedByStaffName"
     FROM card_charge_history h
     JOIN staff s ON s."Id" = h."ChangedByStaffId"
     WHERE h."CardId" = ANY($1::uuid[])
     ORDER BY h."CreatedAt" ASC`,
    [cardIds]
  );

  const histByCard = new Map<string, Array<Record<string, unknown>>>();
  for (const h of histRows) {
    const k = String(h.CardId);
    const list = histByCard.get(k) || [];
    list.push({
      id: String(h.Id),
      cardId: k,
      previousPercentage: h.PreviousPercentage !== null ? Number(h.PreviousPercentage) : null,
      newPercentage: Number(h.NewPercentage),
      effectiveDate: formatDate(h.EffectiveDate),
      changedByStaffId: String(h.ChangedByStaffId),
      changedByStaffName: String(h.ChangedByStaffName),
      reason: String(h.Reason),
      createdAt: new Date(String(h.CreatedAt)).toISOString(),
    });
    histByCard.set(k, list);
  }

  return cardRows.map((c) => ({
    id: String(c.Id),
    cardId: String(c.CardCode),
    customerId: String(c.CustomerId),
    customerCode: String(c.CustomerCode),
    customerName: String(c.CustomerName),
    cardType: String(c.CardType),
    cardNetwork: String(c.CardNetwork),
    bankName: String(c.BankName),
    cardLabel: String(c.CardLabel),
    maskedCardNumber: String(c.MaskedCardNumber),
    lastFourDigits: String(c.LastFourDigits),
    chargePercentage: Number(c.ChargePercentage),
    effectiveDate: formatDate(c.EffectiveDate),
    status: String(c.Status),
    addedByStaffId: String(c.AddedByStaffId),
    addedByStaffName: String(c.AddedByStaffName),
    notes: c.Notes ? String(c.Notes) : undefined,
    createdAt: new Date(String(c.CreatedAt)).toISOString(),
    chargeHistory: histByCard.get(String(c.Id)) || [],
  }));
}

export const cardRoutes = new Hono();
cardRoutes.use('*', requireAuth);

cardRoutes.get('/', async (c) => {
  const customerId = c.req.query('customerId');
  const cardType = c.req.query('cardType');
  const status = c.req.query('status');
  const search = c.req.query('search')?.trim().toLowerCase() || '';

  const where: string[] = [];
  const params: unknown[] = [];

  if (customerId && isUuid(customerId)) {
    params.push(customerId);
    where.push(`cd."CustomerId" = $${params.length}`);
  }
  if (cardType && cardType !== 'All') {
    params.push(cardType);
    where.push(`cd."CardType" = $${params.length}`);
  }
  if (status && status !== 'All') {
    params.push(status);
    where.push(`cd."Status" = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const p = `$${params.length}`;
    where.push(
      `(LOWER(cd."CardCode") LIKE ${p} OR LOWER(cu."FullName") LIKE ${p} OR LOWER(cu."CustomerCode") LIKE ${p} OR LOWER(cd."BankName") LIKE ${p} OR cd."LastFourDigits" LIKE ${p})`
    );
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT cd.*, cu."CustomerCode", cu."FullName" AS "CustomerName", st."FullName" AS "AddedByStaffName"
     FROM cards cd
     JOIN customers cu ON cu."Id" = cd."CustomerId"
     JOIN staff st ON st."Id" = cd."AddedByStaffId"
     ${whereSql}
     ORDER BY cd."CreatedAt" DESC`,
    params
  );

  return c.json(await attachChargeHistory(rows));
});

cardRoutes.get('/lookup', async (c) => {
  const q = (c.req.query('q') || '').trim().toLowerCase();
  if (!q) return c.json([]);

  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows: custRows } = await query(
    `SELECT "Id", "CustomerCode", "FullName"
     FROM customers
     WHERE LOWER("CustomerCode") = $1 OR "MobileNumber" = $1 OR LOWER("FullName") LIKE $2
     LIMIT 1`,
    [q, `%${q}%`]
  );
  const customer = custRows[0];
  if (!customer) return c.json([]);

  const { rows: cardRows } = await query(
    `SELECT cd.*, cu."CustomerCode", cu."FullName" AS "CustomerName", st."FullName" AS "AddedByStaffName"
     FROM cards cd
     JOIN customers cu ON cu."Id" = cd."CustomerId"
     JOIN staff st ON st."Id" = cd."AddedByStaffId"
     WHERE cd."CustomerId" = $1
     ORDER BY (CASE WHEN cd."Status" = 'Active' THEN 0 ELSE 1 END), cd."CardCode" ASC`,
    [customer.Id]
  );

  await addAuditLog({
    actor,
    action: 'Viewed',
    module: 'Card Charge Lookup',
    recordReference: String(customer.CustomerCode),
    description: `Looked up applicable card charge percentages for ${customer.FullName} (${customer.CustomerCode})`,
    customerId: String(customer.Id),
    ipAddress: ip,
  });

  return c.json(await attachChargeHistory(cardRows));
});

cardRoutes.post('/', requireRoles('Super Admin', 'Admin', 'Staff'), async (c) => {
  const req = createCardSchema.parse(await c.req.json());
  if (!isUuid(req.customerId)) throw new NotFoundError('Invalid customer ID.');
  const actor = getActor(c);
  const ip = getClientIp(c);

  const last4 = extractLastFour(req.lastFourDigits);
  const masked = maskCardLastFour(last4);
  const pct = Math.round(req.chargePercentage * 100) / 100;
  const label = req.cardLabel?.trim() || `${req.bankName.trim()} ${req.cardType}`;

  const cardId = await withTransaction(async (client) => {
    const custRes = await client.query(`SELECT "Id", "FullName" FROM customers WHERE "Id" = $1`, [req.customerId]);
    const customer = custRes.rows[0];
    if (!customer) throw new NotFoundError('Customer not found.');

    const cntRes = await client.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM cards`);
    const seq = Number(cntRes.rows[0]?.count ?? 0) + 2001;
    const cardCode = `CRD-${seq}`;
    const newId = crypto.randomUUID();

    await client.query(
      `INSERT INTO cards (
        "Id", "CardCode", "CustomerId", "CardType", "CardNetwork", "BankName",
        "CardLabel", "MaskedCardNumber", "LastFourDigits", "ChargePercentage",
        "EffectiveDate", "Status", "AddedByStaffId", "Notes"
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::date,$12,$13,$14)`,
      [
        newId,
        cardCode,
        customer.Id,
        req.cardType,
        req.cardNetwork,
        req.bankName.trim(),
        label,
        masked,
        last4,
        pct,
        req.effectiveDate,
        req.status || 'Active',
        actor.staffId,
        req.notes?.trim() || null,
      ]
    );

    await client.query(
      `INSERT INTO card_charge_history (
        "Id", "CardId", "PreviousPercentage", "NewPercentage", "EffectiveDate", "ChangedByStaffId", "Reason"
      ) VALUES ($1, $2, NULL, $3, $4::date, $5, 'Initial card charge percentage setup')`,
      [crypto.randomUUID(), newId, pct, req.effectiveDate, actor.staffId]
    );

    await addAuditLog(
      {
        actor,
        action: 'Created',
        module: 'Cards',
        recordReference: cardCode,
        description: `Added ${req.cardType} •••• ${last4} at ${pct}% for ${customer.FullName}`,
        customerId: String(customer.Id),
        newValue: { cardCode, lastFourDigits: last4, chargePercentage: pct },
        ipAddress: ip,
      },
      client
    );

    return newId;
  });

  const { rows } = await query(
    `SELECT cd.*, cu."CustomerCode", cu."FullName" AS "CustomerName", st."FullName" AS "AddedByStaffName"
     FROM cards cd
     JOIN customers cu ON cu."Id" = cd."CustomerId"
     JOIN staff st ON st."Id" = cd."AddedByStaffId"
     WHERE cd."Id" = $1`,
    [cardId]
  );
  const [mapped] = await attachChargeHistory(rows);
  return c.json(mapped, 201);
});

cardRoutes.post('/:id/charge-rate', requireRoles('Super Admin', 'Admin'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Card not found.');
  const req = updateChargeSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);
  const nextRate = Math.round(req.newPercentage * 100) / 100;

  await withTransaction(async (client) => {
    const { rows: cardRows } = await client.query(`SELECT * FROM cards WHERE "Id" = $1 LIMIT 1`, [id]);
    const card = cardRows[0];
    if (!card) throw new NotFoundError('Card not found.');

    const { rows: newerHist } = await client.query(
      `SELECT 1 FROM card_charge_history WHERE "CardId" = $1 AND "EffectiveDate" > $2::date LIMIT 1`,
      [id, req.effectiveDate]
    );
    if (newerHist.length > 0) {
      throw new ConflictError(
        'Effective date cannot precede an existing rate history entry.',
        'OVERLAPPING_EFFECTIVE_DATE'
      );
    }

    const prevRate = Number(card.ChargePercentage);
    await client.query(
      `INSERT INTO card_charge_history (
        "Id", "CardId", "PreviousPercentage", "NewPercentage", "EffectiveDate", "ChangedByStaffId", "Reason"
      ) VALUES ($1, $2, $3, $4, $5::date, $6, $7)`,
      [crypto.randomUUID(), id, prevRate, nextRate, req.effectiveDate, actor.staffId, req.reason]
    );

    await client.query(
      `UPDATE cards SET "ChargePercentage" = $1, "EffectiveDate" = $2::date, "UpdatedAt" = now() WHERE "Id" = $3`,
      [nextRate, req.effectiveDate, id]
    );

    await addAuditLog(
      {
        actor,
        action: 'Rate Updated',
        module: 'Cards',
        recordReference: String(card.CardCode),
        description: `Updated charge percentage on ${card.CardType} •••• ${card.LastFourDigits} from ${prevRate}% to ${nextRate}% (effective ${req.effectiveDate})`,
        customerId: String(card.CustomerId),
        previousValue: { chargePercentage: prevRate },
        newValue: { chargePercentage: nextRate, effectiveDate: req.effectiveDate, reason: req.reason },
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT cd.*, cu."CustomerCode", cu."FullName" AS "CustomerName", st."FullName" AS "AddedByStaffName"
     FROM cards cd
     JOIN customers cu ON cu."Id" = cd."CustomerId"
     JOIN staff st ON st."Id" = cd."AddedByStaffId"
     WHERE cd."Id" = $1`,
    [id]
  );
  const [mapped] = await attachChargeHistory(rows);
  return c.json(mapped);
});

cardRoutes.put('/:id', requireRoles('Super Admin', 'Admin', 'Staff'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Card not found.');
  const req = updateCardSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows: cardRows } = await query(`SELECT * FROM cards WHERE "Id" = $1 LIMIT 1`, [id]);
  const card = cardRows[0];
  if (!card) throw new NotFoundError('Card not found.');

  const nextLabel = req.cardLabel?.trim() || String(card.CardLabel);
  const nextBank = req.bankName?.trim() || String(card.BankName);
  const nextNet = req.cardNetwork?.trim() || String(card.CardNetwork);
  const nextNotes = req.notes !== undefined ? req.notes?.trim() || null : card.Notes;

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE cards SET "CardLabel"=$1, "BankName"=$2, "CardNetwork"=$3, "Notes"=$4, "UpdatedAt"=now() WHERE "Id"=$5`,
      [nextLabel, nextBank, nextNet, nextNotes, id]
    );
    await addAuditLog(
      {
        actor,
        action: 'Updated',
        module: 'Cards',
        recordReference: String(card.CardCode),
        description: `Updated card metadata for ${card.CardCode}`,
        customerId: String(card.CustomerId),
        previousValue: { cardLabel: card.CardLabel, bankName: card.BankName, cardNetwork: card.CardNetwork, notes: card.Notes },
        newValue: { cardLabel: nextLabel, bankName: nextBank, cardNetwork: nextNet, notes: nextNotes },
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT cd.*, cu."CustomerCode", cu."FullName" AS "CustomerName", st."FullName" AS "AddedByStaffName"
     FROM cards cd
     JOIN customers cu ON cu."Id" = cd."CustomerId"
     JOIN staff st ON st."Id" = cd."AddedByStaffId"
     WHERE cd."Id" = $1`,
    [id]
  );
  const [mapped] = await attachChargeHistory(rows);
  return c.json(mapped);
});

cardRoutes.patch('/:id/status', requireRoles('Super Admin', 'Admin', 'Staff'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Card not found.');
  const req = updateStatusSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows: cardRows } = await query(`SELECT * FROM cards WHERE "Id" = $1 LIMIT 1`, [id]);
  const card = cardRows[0];
  if (!card) throw new NotFoundError('Card not found.');

  await withTransaction(async (client) => {
    await client.query(`UPDATE cards SET "Status"=$1, "UpdatedAt"=now() WHERE "Id"=$2`, [req.status, id]);
    await addAuditLog(
      {
        actor,
        action: 'Status Changed',
        module: 'Cards',
        recordReference: String(card.CardCode),
        description: `Changed card •••• ${card.LastFourDigits} status from ${card.Status} to ${req.status}`,
        customerId: String(card.CustomerId),
        previousValue: { status: card.Status },
        newValue: { status: req.status },
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT cd.*, cu."CustomerCode", cu."FullName" AS "CustomerName", st."FullName" AS "AddedByStaffName"
     FROM cards cd
     JOIN customers cu ON cu."Id" = cd."CustomerId"
     JOIN staff st ON st."Id" = cd."AddedByStaffId"
     WHERE cd."Id" = $1`,
    [id]
  );
  const [mapped] = await attachChargeHistory(rows);
  return c.json(mapped);
});
