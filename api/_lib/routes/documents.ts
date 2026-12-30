import crypto from 'node:crypto';
import path from 'node:path';
import { Hono } from 'hono';
import { query, withTransaction } from '../db.js';
import { getActor, getClientIp, requireAuth, requireRoles } from '../auth.js';
import { AppError, NotFoundError } from '../errors.js';
import { addAuditLog, isUuid } from '../helpers.js';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function mapDoc(d: Record<string, unknown>) {
  return {
    id: String(d.Id),
    customerId: String(d.CustomerId),
    title: String(d.Title),
    category: String(d.Category),
    fileName: String(d.OriginalFileName),
    fileSize: formatSize(Number(d.FileSizeBytes)),
    referenceNumber: String(d.ReferenceNumber),
    isArchived: Boolean(d.IsArchived),
    uploadedByStaffName: String(d.UploadedByStaffName),
    uploadedAt: new Date(String(d.CreatedAt)).toISOString(),
  };
}

export const documentRoutes = new Hono();
documentRoutes.use('*', requireAuth);

documentRoutes.get('/customers/:customerId/documents', async (c) => {
  const customerId = c.req.param('customerId') ?? '';
  if (!isUuid(customerId)) throw new NotFoundError('Customer not found.');

  const { rows } = await query(
    `SELECT d.*, st."FullName" AS "UploadedByStaffName"
     FROM documents d
     JOIN staff st ON st."Id" = d."UploadedByStaffId"
     WHERE d."CustomerId" = $1 AND d."IsArchived" = false
     ORDER BY d."CreatedAt" DESC`,
    [customerId]
  );
  return c.json(rows.map(mapDoc));
});

documentRoutes.post(
  '/customers/:customerId/documents',
  requireRoles('Super Admin', 'Admin', 'Staff'),
  async (c) => {
    const customerId = c.req.param('customerId') ?? '';
    if (!isUuid(customerId)) throw new NotFoundError('Customer not found.');
    const actor = getActor(c);
    const ip = getClientIp(c);

    const form = await c.req.formData();
    const title = String(form.get('title') || '').trim();
    const category = String(form.get('category') || 'Other').trim() || 'Other';
    const referenceNumber =
      String(form.get('referenceNumber') || '').trim() || `DOC-${Date.now()}`;
    const file = form.get('file');

    if (!(file instanceof File) || file.size === 0) {
      throw new AppError('Please attach a valid file.');
    }
    if (file.size > MAX_FILE_BYTES) {
      throw new AppError('File exceeds maximum allowed size of 10 MB.');
    }
    if (!title) {
      throw new AppError('Document title is required.');
    }

    const { rows: custRows } = await query(`SELECT "Id", "FullName" FROM customers WHERE "Id" = $1`, [customerId]);
    const customer = custRows[0];
    if (!customer) throw new NotFoundError('Customer not found.');

    const originalName = path.basename(file.name || 'document');
    const ext = path.extname(originalName).toLowerCase();
    const storedName = `${crypto.randomUUID()}${ext}`;
    const docId = crypto.randomUUID();

    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO documents (
          "Id", "CustomerId", "Title", "Category", "OriginalFileName",
          "StoredFileName", "ContentType", "FileSizeBytes", "ReferenceNumber", "UploadedByStaffId"
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          docId,
          customerId,
          title,
          category,
          originalName,
          storedName,
          file.type || 'application/octet-stream',
          file.size,
          referenceNumber,
          actor.staffId,
        ]
      );

      await addAuditLog(
        {
          actor,
          action: 'Created',
          module: 'Documents',
          recordReference: referenceNumber,
          description: `Uploaded document '${title}' metadata for ${customer.FullName}`,
          customerId,
          ipAddress: ip,
        },
        client
      );
    });

    const { rows } = await query(
      `SELECT d.*, st."FullName" AS "UploadedByStaffName"
       FROM documents d JOIN staff st ON st."Id" = d."UploadedByStaffId"
       WHERE d."Id" = $1`,
      [docId]
    );
    return c.json(mapDoc(rows[0]));
  }
);

documentRoutes.get('/documents/:id/download', async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Document not found.');
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows } = await query(
    `SELECT * FROM documents WHERE "Id" = $1 AND "IsArchived" = false LIMIT 1`,
    [id]
  );
  const doc = rows[0];
  if (!doc) throw new NotFoundError('Document not found.');

  await addAuditLog({
    actor,
    action: 'Viewed',
    module: 'Documents',
    recordReference: String(doc.ReferenceNumber),
    description: `Requested download of document '${doc.Title}'`,
    customerId: String(doc.CustomerId),
    ipAddress: ip,
  });

  return c.json(
    {
      message:
        'Document metadata is stored in Neon PostgreSQL, but permanent binary object storage (e.g., Vercel Blob) is not yet enabled. Approve Vercel Blob setup to enable binary file downloads.',
      code: 'OBJECT_STORAGE_NOT_CONFIGURED',
    },
    501
  );
});

documentRoutes.patch('/documents/:id/archive', requireRoles('Super Admin', 'Admin'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Document not found.');
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows } = await query(`SELECT * FROM documents WHERE "Id" = $1 LIMIT 1`, [id]);
  const doc = rows[0];
  if (!doc) throw new NotFoundError('Document not found.');

  await withTransaction(async (client) => {
    await client.query(`UPDATE documents SET "IsArchived" = true, "UpdatedAt" = now() WHERE "Id" = $1`, [id]);
    await addAuditLog(
      {
        actor,
        action: 'Status Changed',
        module: 'Documents',
        recordReference: String(doc.ReferenceNumber),
        description: `Archived document '${doc.Title}'`,
        customerId: String(doc.CustomerId),
        ipAddress: ip,
      },
      client
    );
  });

  return c.body(null, 204);
});
