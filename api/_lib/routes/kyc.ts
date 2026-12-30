import { Hono } from 'hono';
import { z } from 'zod';
import { query, withTransaction } from '../db.js';
import { getActor, getClientIp, requireAuth, requireRoles } from '../auth.js';
import { NotFoundError } from '../errors.js';
import { addAuditLog, isUuid } from '../helpers.js';

const updateKycSchema = z.object({
  status: z.enum(['Not Submitted', 'Pending', 'Verified', 'Rejected', 'Expired']),
  verificationMethod: z.string().min(1),
  verificationReference: z.string().optional().nullable(),
  remarks: z.string().optional().nullable(),
});

function formatDate(d: unknown): string | undefined {
  if (!d) return undefined;
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  return String(d).slice(0, 10);
}

function mapKyc(k: Record<string, unknown>) {
  return {
    id: String(k.Id),
    kycId: String(k.KycCode),
    customerId: String(k.CustomerId),
    customerCode: String(k.CustomerCode),
    customerName: String(k.CustomerName),
    documentType: String(k.DocumentType),
    maskedReference: String(k.MaskedReference),
    status: String(k.Status),
    verificationMethod: String(k.VerificationMethod),
    verificationReference: k.VerificationReference ? String(k.VerificationReference) : undefined,
    verificationDate: formatDate(k.VerificationDate),
    expiryDate: formatDate(k.ExpiryDate),
    verifiedByStaffId: k.VerifiedByStaffId ? String(k.VerifiedByStaffId) : undefined,
    verifiedByStaffName: k.VerifiedByStaffName ? String(k.VerifiedByStaffName) : undefined,
    remarks: k.Remarks ? String(k.Remarks) : undefined,
    updatedAt: new Date(String(k.UpdatedAt)).toISOString(),
  };
}

const KYC_SELECT = `
  SELECT k.*, cu."CustomerCode", cu."FullName" AS "CustomerName", st."FullName" AS "VerifiedByStaffName"
  FROM customer_kyc k
  JOIN customers cu ON cu."Id" = k."CustomerId"
  LEFT JOIN staff st ON st."Id" = k."VerifiedByStaffId"
`;

export const kycRoutes = new Hono();
kycRoutes.use('*', requireAuth);

kycRoutes.get('/', async (c) => {
  const customerId = c.req.query('customerId');
  const status = c.req.query('status');
  const documentType = c.req.query('documentType');
  const search = c.req.query('search')?.trim().toLowerCase() || '';

  const where: string[] = [];
  const params: unknown[] = [];

  if (customerId && isUuid(customerId)) {
    params.push(customerId);
    where.push(`k."CustomerId" = $${params.length}`);
  }
  if (status && status !== 'All') {
    params.push(status);
    where.push(`k."Status" = $${params.length}`);
  }
  if (documentType && documentType !== 'All') {
    params.push(documentType);
    where.push(`k."DocumentType" = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const p = `$${params.length}`;
    where.push(
      `(LOWER(cu."FullName") LIKE ${p} OR LOWER(cu."CustomerCode") LIKE ${p} OR LOWER(k."MaskedReference") LIKE ${p} OR LOWER(k."KycCode") LIKE ${p})`
    );
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows } = await query(`${KYC_SELECT} ${whereSql} ORDER BY cu."CustomerCode" ASC, k."DocumentType" ASC`, params);
  return c.json(rows.map(mapKyc));
});

kycRoutes.put('/:id', requireRoles('Super Admin', 'Admin', 'Staff'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('KYC record not found.');
  const req = updateKycSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows: existingRows } = await query(
    `SELECT k.*, cu."FullName" AS "CustomerName" FROM customer_kyc k JOIN customers cu ON cu."Id" = k."CustomerId" WHERE k."Id" = $1 LIMIT 1`,
    [id]
  );
  const kyc = existingRows[0];
  if (!kyc) throw new NotFoundError('KYC record not found.');

  const prevStatus = String(kyc.Status);
  const isVerified = req.status === 'Verified';
  const verDate = isVerified ? new Date().toISOString().slice(0, 10) : formatDate(kyc.VerificationDate) ?? null;
  const verStaff = isVerified ? actor.staffId : kyc.VerifiedByStaffId ?? null;

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE customer_kyc
       SET "Status"=$1, "VerificationMethod"=$2, "VerificationReference"=$3, "Remarks"=$4,
           "VerificationDate"=$5::date, "VerifiedByStaffId"=$6, "UpdatedAt"=now()
       WHERE "Id"=$7`,
      [
        req.status,
        req.verificationMethod,
        req.verificationReference?.trim() || kyc.VerificationReference || null,
        req.remarks !== undefined ? req.remarks?.trim() || null : kyc.Remarks,
        verDate,
        verStaff,
        id,
      ]
    );

    const custCol = kyc.DocumentType === 'Aadhaar' ? '"AadhaarStatus"' : '"PanStatus"';
    await client.query(
      `UPDATE customers SET ${custCol} = $1, "UpdatedAt" = now() WHERE "Id" = $2`,
      [req.status, kyc.CustomerId]
    );

    await addAuditLog(
      {
        actor,
        action: isVerified ? 'Verified' : 'Status Changed',
        module: 'KYC',
        recordReference: String(kyc.KycCode),
        description: `Updated ${kyc.DocumentType} KYC for ${kyc.CustomerName} from ${prevStatus} to ${req.status} (internal manual review)`,
        customerId: String(kyc.CustomerId),
        previousValue: { status: prevStatus },
        newValue: { status: req.status, verificationMethod: req.verificationMethod },
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(`${KYC_SELECT} WHERE k."Id" = $1`, [id]);
  return c.json(mapKyc(rows[0]));
});
