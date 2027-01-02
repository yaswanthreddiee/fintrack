import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { query, withTransaction } from '../db.js';
import { getActor, getClientIp, hashToken, requireAuth, requireRoles } from '../auth.js';
import { sendPasswordResetEmail } from '../email.js';
import { AppError, NotFoundError } from '../errors.js';
import { addAuditLog, isUuid } from '../helpers.js';

const RESET_TOKEN_EXPIRY_MINUTES = 15;

const initiateSchema = z.object({
  staffId: z.string().uuid('Valid staffId is required.'),
});

const rejectSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

function mapResetRequest(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    staffId: String(r.staff_id),
    staffCode: String(r.StaffCode || ''),
    staffName: String(r.FullName || ''),
    username: String(r.username),
    email: String(r.Email || ''),
    requestStatus: String(r.request_status),
    requestedByAdminId: r.requested_by_admin_id ? String(r.requested_by_admin_id) : undefined,
    reviewedBy: r.reviewed_by ? String(r.reviewed_by) : undefined,
    reviewedByName: r.ReviewedByName ? String(r.ReviewedByName) : undefined,
    reviewedAt: r.reviewed_at ? new Date(String(r.reviewed_at)).toISOString() : undefined,
    rejectionReason: r.rejection_reason ? String(r.rejection_reason) : undefined,
    createdAt: new Date(String(r.created_at)).toISOString(),
  };
}

function getBaseAppUrl(c: { req: { header: (name: string) => string | undefined; url: string } }): string {
  const configured = process.env.FRONTEND_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const origin = c.req.header('origin');
  if (origin) return origin.replace(/\/+$/, '');
  const host = c.req.header('host');
  if (host) return `https://${host}`;
  return 'https://fintrack-phi-fawn.vercel.app';
}

export const passwordResetRoutes = new Hono();
passwordResetRoutes.use('*', requireAuth);
passwordResetRoutes.use('*', requireRoles('Super Admin', 'Admin'));

passwordResetRoutes.get('/', async (c) => {
  const { rows } = await query(
    `SELECT pr.*, s."StaffCode", s."FullName", s."Email", rev."FullName" AS "ReviewedByName"
     FROM password_reset_requests pr
     JOIN staff s ON s."Id" = pr.staff_id
     LEFT JOIN staff rev ON rev."Id" = pr.reviewed_by
     ORDER BY pr.created_at DESC
     LIMIT 200`
  );
  return c.json(rows.map(mapResetRequest));
});

passwordResetRoutes.post('/initiate', async (c) => {
  const req = initiateSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows: existing } = await query(
    `SELECT s.*, r."Name" AS "RoleName"
     FROM staff s
     JOIN roles r ON r."Id" = s."RoleId"
     WHERE s."Id" = $1
     LIMIT 1`,
    [req.staffId]
  );
  const member = existing[0];
  if (!member) throw new NotFoundError('Staff member not found.');
  if (member.Status !== 'Active' || String(member.approval_status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
    throw new AppError('Password resets can only be initiated for active staff accounts.', 400, 'INACTIVE_STAFF');
  }

  const reqId = crypto.randomUUID();
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO password_reset_requests (id, staff_id, username, request_status, requested_by_admin_id)
       VALUES ($1, $2, $3, 'PENDING_APPROVAL', $4)`,
      [reqId, member.Id, String(member.Username), actor.staffId]
    );

    await addAuditLog(
      {
        actor,
        action: 'Password Reset Initiated',
        module: 'Auth',
        recordReference: String(member.StaffCode),
        description: `Admin ${actor.username} initiated a password reset request for ${member.Username} — awaiting approval.`,
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT pr.*, s."StaffCode", s."FullName", s."Email", rev."FullName" AS "ReviewedByName"
     FROM password_reset_requests pr
     JOIN staff s ON s."Id" = pr.staff_id
     LEFT JOIN staff rev ON rev."Id" = pr.reviewed_by
     WHERE pr.id = $1`,
    [reqId]
  );
  return c.json(mapResetRequest(rows[0]), 201);
});

passwordResetRoutes.post('/:id/approve', async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Password reset request not found.');
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows: existing } = await query(
    `SELECT pr.*, s."StaffCode", s."FullName", s."Email", s."Username", s."Status", s.approval_status
     FROM password_reset_requests pr
     JOIN staff s ON s."Id" = pr.staff_id
     WHERE pr.id = $1
     LIMIT 1`,
    [id]
  );
  const reqRow = existing[0];
  if (!reqRow) throw new NotFoundError('Password reset request not found.');
  if (reqRow.request_status !== 'PENDING_APPROVAL') {
    throw new AppError('Only pending password reset requests can be approved.', 400, 'INVALID_RESET_STATE');
  }
  if (reqRow.Status !== 'Active' || String(reqRow.approval_status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
    throw new AppError('Cannot approve password reset for an inactive or unapproved staff account.', 400, 'INACTIVE_STAFF');
  }

  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY_MINUTES * 60_000);

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE password_reset_requests
       SET request_status = 'APPROVED',
           reviewed_by = $1,
           reviewed_at = now(),
           updated_at = now()
       WHERE id = $2`,
      [actor.staffId, id]
    );

    await client.query(
      `INSERT INTO password_reset_tokens (id, request_id, staff_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), id, reqRow.staff_id, tokenHash, expiresAt.toISOString()]
    );

    await addAuditLog(
      {
        actor,
        action: 'Password Reset Approved',
        module: 'Auth',
        recordReference: String(reqRow.StaffCode),
        description: `Admin ${actor.username} approved password reset request for ${reqRow.Username}.`,
        ipAddress: ip,
      },
      client
    );
  });

  const resetUrl = `${getBaseAppUrl(c)}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const emailResult = await sendPasswordResetEmail({
    toEmail: String(reqRow.Email),
    fullName: String(reqRow.FullName),
    username: String(reqRow.Username),
    resetUrl,
    expiresMinutes: RESET_TOKEN_EXPIRY_MINUTES,
  });

  // Never log raw reset token or resetUrl
  await addAuditLog({
    actor,
    action: 'Password Reset Link Issued',
    module: 'Auth',
    recordReference: String(reqRow.StaffCode),
    description: emailResult.delivered
      ? `Single-use 15-minute reset token generated and delivered via ${emailResult.provider} to ${reqRow.Username}.`
      : `Single-use 15-minute reset token generated for ${reqRow.Username}; email delivery pending provider configuration.`,
    ipAddress: ip,
  });

  const { rows } = await query(
    `SELECT pr.*, s."StaffCode", s."FullName", s."Email", rev."FullName" AS "ReviewedByName"
     FROM password_reset_requests pr
     JOIN staff s ON s."Id" = pr.staff_id
     LEFT JOIN staff rev ON rev."Id" = pr.reviewed_by
     WHERE pr.id = $1`,
    [id]
  );

  return c.json({
    request: mapResetRequest(rows[0]),
    emailDelivered: emailResult.delivered,
    emailMessage: emailResult.message,
  });
});

passwordResetRoutes.post('/:id/reject', async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Password reset request not found.');
  const req = rejectSchema.parse(await c.req.json().catch(() => ({})));
  const actor = getActor(c);
  const ip = getClientIp(c);

  const { rows: existing } = await query(
    `SELECT pr.*, s."StaffCode", s."Username"
     FROM password_reset_requests pr
     JOIN staff s ON s."Id" = pr.staff_id
     WHERE pr.id = $1
     LIMIT 1`,
    [id]
  );
  const reqRow = existing[0];
  if (!reqRow) throw new NotFoundError('Password reset request not found.');
  if (reqRow.request_status !== 'PENDING_APPROVAL') {
    throw new AppError('Only pending password reset requests can be rejected.', 400, 'INVALID_RESET_STATE');
  }

  const reason = req.reason?.trim() || null;

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE password_reset_requests
       SET request_status = 'REJECTED',
           reviewed_by = $1,
           reviewed_at = now(),
           rejection_reason = $2,
           updated_at = now()
       WHERE id = $3`,
      [actor.staffId, reason, id]
    );

    await addAuditLog(
      {
        actor,
        action: 'Password Reset Rejected',
        module: 'Auth',
        recordReference: String(reqRow.StaffCode),
        description: `Admin ${actor.username} rejected password reset request for ${reqRow.Username}${reason ? ` (Reason: ${reason})` : ''}.`,
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT pr.*, s."StaffCode", s."FullName", s."Email", rev."FullName" AS "ReviewedByName"
     FROM password_reset_requests pr
     JOIN staff s ON s."Id" = pr.staff_id
     LEFT JOIN staff rev ON rev."Id" = pr.reviewed_by
     WHERE pr.id = $1`,
    [id]
  );

  return c.json({ request: mapResetRequest(rows[0]) });
});
