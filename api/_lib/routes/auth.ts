import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { ensureInitialized, query, withTransaction } from '../db.js';
import {
  REFRESH_TOKEN_DAYS,
  generateRefreshToken,
  getActor,
  getClientIp,
  hashPassword,
  hashToken,
  requireAuth,
  signAccessToken,
  verifyPassword,
} from '../auth.js';
import { AppError, ConflictError, ForbiddenError, UnauthorizedError } from '../errors.js';
import { addAuditLog, checkRateLimit } from '../helpers.js';

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(200)
  .refine((v) => /[A-Z]/.test(v), 'Password must include at least one uppercase letter.')
  .refine((v) => /[a-z]/.test(v), 'Password must include at least one lowercase letter.')
  .refine((v) => /\d/.test(v), 'Password must include at least one number.');

const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(180),
  password: z.string().min(1).max(200),
  rememberMe: z.boolean().optional(),
});

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required.').max(150),
    username: z
      .string()
      .trim()
      .min(3, 'Username must be at least 3 characters.')
      .max(80)
      .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, dots, underscores, and hyphens.'),
    email: z.string().trim().email('Valid official email is required.').max(180),
    mobileNumber: z.string().regex(/^\d{10}$/, 'Mobile number must be 10 digits.'),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or official email is required.').max(180),
});

const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid reset token.'),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

function assertStaffCanAuthenticate(staff: Record<string, unknown>) {
  const approval = String(staff.approval_status || 'ACTIVE').toUpperCase();
  const status = String(staff.Status || '');
  if (approval === 'PENDING_APPROVAL' || status === 'Pending Approval') {
    throw new ForbiddenError('Your staff registration is pending Admin approval.');
  }
  if (approval === 'REJECTED' || status === 'Rejected') {
    throw new ForbiddenError('Your staff registration was rejected. Contact an administrator.');
  }
  if (status !== 'Active' || approval !== 'ACTIVE') {
    throw new ForbiddenError('This staff account is deactivated. Contact a Super Admin.');
  }
}

function mapStaff(r: Record<string, unknown>) {
  return {
    id: String(r.Id),
    staffCode: String(r.StaffCode),
    fullName: String(r.FullName),
    email: String(r.Email),
    username: String(r.Username),
    mobileNumber: String(r.MobileNumber),
    role: String(r.RoleName),
    department: String(r.Department || ''),
    status: String(r.Status),
    approvalStatus: String(r.approval_status || 'ACTIVE'),
    approvedAt: r.approved_at ? new Date(String(r.approved_at)).toISOString() : undefined,
    rejectedAt: r.rejected_at ? new Date(String(r.rejected_at)).toISOString() : undefined,
    rejectionReason: r.rejection_reason ? String(r.rejection_reason) : undefined,
    lastLoginAt: r.LastLoginAt ? new Date(String(r.LastLoginAt)).toISOString() : '',
    createdAt: new Date(String(r.CreatedAt)).toISOString(),
  };
}

export const authRoutes = new Hono();

authRoutes.post('/login', async (c) => {
  await ensureInitialized();
  const ip = getClientIp(c);
  if (!checkRateLimit(`login:${ip}`, 10, 60_000)) {
    return c.json({ message: 'Too many login attempts. Please wait a minute.', code: 'RATE_LIMITED' }, 429);
  }

  const body = loginSchema.parse(await c.req.json());
  const identifier = body.identifier.toLowerCase();

  const { rows } = await query(
    `SELECT s.*, r."Name" AS "RoleName"
     FROM staff s
     JOIN roles r ON r."Id" = s."RoleId"
     WHERE LOWER(s."Email") = $1 OR LOWER(s."Username") = $1
     LIMIT 1`,
    [identifier]
  );

  const staff = rows[0];
  if (!staff) {
    throw new UnauthorizedError('Invalid staff credentials.');
  }
  assertStaffCanAuthenticate(staff);

  const valid = await verifyPassword(body.password, String(staff.PasswordHash));
  if (!valid) {
    throw new UnauthorizedError('Invalid staff credentials.');
  }

  const { rows: permRows } = await query<{ Code: string }>(
    `SELECT p."Code"
     FROM role_permissions rp
     JOIN permissions p ON p."Id" = rp."PermissionId"
     WHERE rp."RoleId" = $1`,
    [staff.RoleId]
  );
  const permissions = permRows.map((p) => p.Code);

  const actor = {
    staffId: String(staff.Id),
    staffCode: String(staff.StaffCode),
    fullName: String(staff.FullName),
    username: String(staff.Username),
    role: String(staff.RoleName),
    permissions,
  };

  const { token, expiresAt } = await signAccessToken(actor);
  const rawRefresh = generateRefreshToken();
  const refreshHash = hashToken(rawRefresh);
  const refreshExp = new Date(Date.now() + REFRESH_TOKEN_DAYS * 86_400_000);

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO refresh_tokens ("Id", "StaffId", "TokenHash", "ExpiresAt", "CreatedByIp")
       VALUES ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), staff.Id, refreshHash, refreshExp.toISOString(), ip]
    );
    await client.query(
      `UPDATE staff SET "LastLoginAt" = now(), "UpdatedAt" = now() WHERE "Id" = $1`,
      [staff.Id]
    );
    await addAuditLog(
      {
        actor,
        action: 'Logged In',
        module: 'Auth',
        recordReference: actor.staffCode,
        description: `Staff ${actor.username} signed in successfully.`,
        ipAddress: ip,
      },
      client
    );
  });

  const updatedStaff = { ...staff, LastLoginAt: new Date().toISOString() };
  return c.json({
    staff: mapStaff(updatedStaff),
    token,
    refreshToken: rawRefresh,
    expiresAt,
  });
});

authRoutes.post('/refresh', async (c) => {
  const ip = getClientIp(c);
  if (!checkRateLimit(`refresh:${ip}`, 20, 60_000)) {
    return c.json({ message: 'Too many refresh attempts.', code: 'RATE_LIMITED' }, 429);
  }

  const body = refreshSchema.parse(await c.req.json());
  const tokenHash = hashToken(body.refreshToken);

  const { rows } = await query(
    `SELECT rt."Id" AS "RtId", rt."ExpiresAt", rt."RevokedAt",
            s.*, r."Name" AS "RoleName"
     FROM refresh_tokens rt
     JOIN staff s ON s."Id" = rt."StaffId"
     JOIN roles r ON r."Id" = s."RoleId"
     WHERE rt."TokenHash" = $1
     LIMIT 1`,
    [tokenHash]
  );

  const row = rows[0];
  if (
    !row ||
    row.RevokedAt !== null ||
    new Date(String(row.ExpiresAt)).getTime() <= Date.now() ||
    row.Status !== 'Active' ||
    String(row.approval_status || 'ACTIVE').toUpperCase() !== 'ACTIVE'
  ) {
    throw new UnauthorizedError('Refresh token is invalid or expired.');
  }

  const { rows: permRows } = await query<{ Code: string }>(
    `SELECT p."Code"
     FROM role_permissions rp
     JOIN permissions p ON p."Id" = rp."PermissionId"
     WHERE rp."RoleId" = $1`,
    [row.RoleId]
  );

  const actor = {
    staffId: String(row.Id),
    staffCode: String(row.StaffCode),
    fullName: String(row.FullName),
    username: String(row.Username),
    role: String(row.RoleName),
    permissions: permRows.map((p) => p.Code),
  };

  const { token, expiresAt } = await signAccessToken(actor);
  const newRawRefresh = generateRefreshToken();
  const newHash = hashToken(newRawRefresh);
  const refreshExp = new Date(Date.now() + REFRESH_TOKEN_DAYS * 86_400_000);

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE refresh_tokens SET "RevokedAt" = now(), "ReplacedByTokenHash" = $1, "UpdatedAt" = now() WHERE "Id" = $2`,
      [newHash, row.RtId]
    );
    await client.query(
      `INSERT INTO refresh_tokens ("Id", "StaffId", "TokenHash", "ExpiresAt", "CreatedByIp")
       VALUES ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), row.Id, newHash, refreshExp.toISOString(), ip]
    );
  });

  return c.json({
    staff: mapStaff(row),
    token,
    refreshToken: newRawRefresh,
    expiresAt,
  });
});

authRoutes.post('/logout', requireAuth, async (c) => {
  const actor = getActor(c);
  const ip = getClientIp(c);
  let refreshToken = '';
  try {
    const body = (await c.req.json()) as { refreshToken?: string };
    refreshToken = body?.refreshToken || '';
  } catch {
    // Optional body
  }

  if (refreshToken) {
    await query(
      `UPDATE refresh_tokens SET "RevokedAt" = now(), "UpdatedAt" = now()
       WHERE "TokenHash" = $1 AND "StaffId" = $2 AND "RevokedAt" IS NULL`,
      [hashToken(refreshToken), actor.staffId]
    );
  }

  await addAuditLog({
    actor,
    action: 'Logged Out',
    module: 'Auth',
    recordReference: actor.staffId,
    description: 'Staff signed out.',
    ipAddress: ip,
  });

  return c.body(null, 204);
});

authRoutes.get('/me', requireAuth, async (c) => {
  const actor = getActor(c);
  const { rows } = await query(
    `SELECT s.*, r."Name" AS "RoleName"
     FROM staff s
     JOIN roles r ON r."Id" = s."RoleId"
     WHERE s."Id" = $1
     LIMIT 1`,
    [actor.staffId]
  );
  if (!rows[0]) throw new UnauthorizedError('Staff session not found.');
  return c.json(mapStaff(rows[0]));
});

authRoutes.post('/register', async (c) => {
  await ensureInitialized();
  const ip = getClientIp(c);
  if (!checkRateLimit(`register:${ip}`, 10, 60_000)) {
    return c.json({ message: 'Too many registration attempts. Please wait a minute.', code: 'RATE_LIMITED' }, 429);
  }

  const req = registerSchema.parse(await c.req.json());
  const email = req.email.toLowerCase();
  const username = req.username.toLowerCase();
  const pwHash = await hashPassword(req.password);

  await withTransaction(async (client) => {
    const dup = await client.query(
      `SELECT 1 FROM staff WHERE LOWER("Email") = $1 OR LOWER("Username") = $2 LIMIT 1`,
      [email, username]
    );
    if (dup.rows.length > 0) {
      throw new ConflictError('An account with this email or username already exists.');
    }

    const roleRes = await client.query(`SELECT "Id", "Name" FROM roles WHERE "Name" = 'Staff' LIMIT 1`);
    const defaultRole = roleRes.rows[0];
    if (!defaultRole) {
      throw new AppError('Default Staff role is not configured.');
    }

    const cntRes = await client.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM staff`);
    const seq = Number(cntRes.rows[0]?.count ?? 0) + 1;
    const staffCode = `STF-${String(seq).padStart(3, '0')}`;
    const id = crypto.randomUUID();

    await client.query(
      `INSERT INTO staff (
        "Id", "StaffCode", "FullName", "Email", "Username", "MobileNumber",
        "PasswordHash", "RoleId", "Department", "Status", approval_status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Pending Assignment','Pending Approval','PENDING_APPROVAL')`,
      [id, staffCode, req.fullName, email, username, req.mobileNumber, pwHash, defaultRole.Id]
    );

    await addAuditLog(
      {
        actor: {
          staffId: id,
          staffCode,
          fullName: req.fullName,
          username,
          role: 'Pending Staff',
          permissions: [],
        },
        action: 'Registration Requested',
        module: 'Auth',
        recordReference: staffCode,
        description: `New staff registration submitted by ${username} (${email}) — pending Admin approval.`,
        ipAddress: ip,
      },
      client
    );
  });

  return c.json(
    {
      message: 'Your registration has been submitted successfully. Please wait for Admin approval.',
    },
    201
  );
});

authRoutes.post('/forgot-password', async (c) => {
  await ensureInitialized();
  const ip = getClientIp(c);
  if (!checkRateLimit(`forgot-pwd:${ip}`, 5, 60_000)) {
    return c.json({ message: 'Too many requests. Please wait a minute before trying again.', code: 'RATE_LIMITED' }, 429);
  }

  const req = forgotPasswordSchema.parse(await c.req.json());
  const identifier = req.identifier.toLowerCase();

  // Always return identical public response regardless of whether the account exists
  const genericResponse = {
    message: 'Your password reset request has been submitted. Please wait for Admin approval.',
  };

  const { rows } = await query(
    `SELECT s.*, r."Name" AS "RoleName"
     FROM staff s
     JOIN roles r ON r."Id" = s."RoleId"
     WHERE LOWER(s."Email") = $1 OR LOWER(s."Username") = $1
     LIMIT 1`,
    [identifier]
  );

  const staff = rows[0];
  if (!staff || staff.Status !== 'Active' || String(staff.approval_status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
    return c.json(genericResponse, 200);
  }

  // Prevent duplicate pending requests within 15 minutes
  const { rows: recentPending } = await query(
    `SELECT id FROM password_reset_requests
     WHERE staff_id = $1
       AND request_status = 'PENDING_APPROVAL'
       AND created_at > now() - interval '15 minutes'
     LIMIT 1`,
    [staff.Id]
  );

  if (recentPending.length > 0) {
    return c.json(genericResponse, 200);
  }

  await withTransaction(async (client) => {
    const reqId = crypto.randomUUID();
    await client.query(
      `INSERT INTO password_reset_requests (id, staff_id, username, request_status)
       VALUES ($1, $2, $3, 'PENDING_APPROVAL')`,
      [reqId, staff.Id, String(staff.Username)]
    );

    await addAuditLog(
      {
        actor: {
          staffId: String(staff.Id),
          staffCode: String(staff.StaffCode),
          fullName: String(staff.FullName),
          username: String(staff.Username),
          role: String(staff.RoleName),
          permissions: [],
        },
        action: 'Password Reset Requested',
        module: 'Auth',
        recordReference: String(staff.StaffCode),
        description: `Password reset request submitted for ${staff.Username} — awaiting Admin approval.`,
        ipAddress: ip,
      },
      client
    );
  });

  return c.json(genericResponse, 200);
});

authRoutes.get('/reset-password/validate', async (c) => {
  await ensureInitialized();
  const ip = getClientIp(c);
  if (!checkRateLimit(`reset-validate:${ip}`, 20, 60_000)) {
    return c.json({ message: 'Too many requests. Please wait a minute.', code: 'RATE_LIMITED' }, 429);
  }

  const rawToken = c.req.query('token')?.trim() || '';
  if (!rawToken || rawToken.length < 16) {
    return c.json({ valid: false, message: 'Invalid, expired, or already used password reset link.' }, 400);
  }

  const tokenHash = hashToken(rawToken);
  const { rows } = await query(
    `SELECT t.id, t.expires_at, t.used_at, r.request_status, s."Username", s."Status", s.approval_status
     FROM password_reset_tokens t
     JOIN password_reset_requests r ON r.id = t.request_id
     JOIN staff s ON s."Id" = t.staff_id
     WHERE t.token_hash = $1
     LIMIT 1`,
    [tokenHash]
  );

  const row = rows[0];
  if (
    !row ||
    row.used_at !== null ||
    new Date(String(row.expires_at)).getTime() <= Date.now() ||
    row.request_status !== 'APPROVED' ||
    row.Status !== 'Active' ||
    String(row.approval_status || 'ACTIVE').toUpperCase() !== 'ACTIVE'
  ) {
    return c.json({ valid: false, message: 'Invalid, expired, or already used password reset link.' }, 400);
  }

  return c.json({ valid: true, username: String(row.Username) });
});

authRoutes.post('/reset-password', async (c) => {
  await ensureInitialized();
  const ip = getClientIp(c);
  if (!checkRateLimit(`reset-pwd:${ip}`, 10, 60_000)) {
    return c.json({ message: 'Too many reset attempts. Please wait a minute.', code: 'RATE_LIMITED' }, 429);
  }

  const req = resetPasswordSchema.parse(await c.req.json());
  const tokenHash = hashToken(req.token);
  const newPwHash = await hashPassword(req.newPassword);

  await withTransaction(async (client) => {
    // Atomic single-use token consumption prevents replay attacks
    const consumed = await client.query<{ id: string; request_id: string; staff_id: string }>(
      `UPDATE password_reset_tokens
       SET used_at = now()
       WHERE token_hash = $1
         AND used_at IS NULL
         AND expires_at > now()
       RETURNING id, request_id, staff_id`,
      [tokenHash]
    );

    const tokenRow = consumed.rows[0];
    if (!tokenRow) {
      throw new AppError('Invalid, expired, or already used password reset link.', 400, 'INVALID_RESET_TOKEN');
    }

    const reqRes = await client.query(
      `SELECT r.request_status, s."Id", s."StaffCode", s."FullName", s."Username", s."Status", s.approval_status, ro."Name" AS "RoleName"
       FROM password_reset_requests r
       JOIN staff s ON s."Id" = r.staff_id
       JOIN roles ro ON ro."Id" = s."RoleId"
       WHERE r.id = $1
       LIMIT 1`,
      [tokenRow.request_id]
    );

    const target = reqRes.rows[0];
    if (
      !target ||
      target.request_status !== 'APPROVED' ||
      target.Status !== 'Active' ||
      String(target.approval_status || 'ACTIVE').toUpperCase() !== 'ACTIVE'
    ) {
      throw new AppError('This password reset request is no longer active or eligible.', 400, 'INVALID_RESET_REQUEST');
    }

    await client.query(
      `UPDATE staff SET "PasswordHash" = $1, "UpdatedAt" = now() WHERE "Id" = $2`,
      [newPwHash, target.Id]
    );

    await client.query(
      `UPDATE password_reset_requests
       SET request_status = 'COMPLETED', updated_at = now()
       WHERE id = $1`,
      [tokenRow.request_id]
    );

    // Revoke all existing refresh tokens for this staff account
    await client.query(
      `UPDATE refresh_tokens
       SET "RevokedAt" = now(), "UpdatedAt" = now()
       WHERE "StaffId" = $1 AND "RevokedAt" IS NULL`,
      [target.Id]
    );

    await addAuditLog(
      {
        actor: {
          staffId: String(target.Id),
          staffCode: String(target.StaffCode),
          fullName: String(target.FullName),
          username: String(target.Username),
          role: String(target.RoleName),
          permissions: [],
        },
        action: 'Password Reset Completed',
        module: 'Auth',
        recordReference: String(target.StaffCode),
        description: `Password was successfully reset via approved single-use reset link for ${target.Username}; active sessions revoked.`,
        ipAddress: ip,
      },
      client
    );
  });

  return c.json({
    message: 'Your password has been reset successfully. You can now sign in with your new password.',
  });
});

authRoutes.post('/change-password', requireAuth, async (c) => {
  await ensureInitialized();
  const actor = getActor(c);
  const ip = getClientIp(c);
  const req = changePasswordSchema.parse(await c.req.json());

  const { rows } = await query(`SELECT * FROM staff WHERE "Id" = $1 LIMIT 1`, [actor.staffId]);
  const staff = rows[0];
  if (!staff) {
    throw new UnauthorizedError('Staff account not found.');
  }
  assertStaffCanAuthenticate(staff);

  const validCurrent = await verifyPassword(req.currentPassword, String(staff.PasswordHash));
  if (!validCurrent) {
    throw new UnauthorizedError('Current password is incorrect.');
  }

  const newHash = await hashPassword(req.newPassword);
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE staff SET "PasswordHash" = $1, "UpdatedAt" = now() WHERE "Id" = $2`,
      [newHash, actor.staffId]
    );
    await client.query(
      `UPDATE refresh_tokens
       SET "RevokedAt" = now(), "UpdatedAt" = now()
       WHERE "StaffId" = $1 AND "RevokedAt" IS NULL`,
      [actor.staffId]
    );
    await addAuditLog(
      {
        actor,
        action: 'Password Changed',
        module: 'Auth',
        recordReference: actor.staffCode,
        description: `Staff ${actor.username} changed their account password.`,
        ipAddress: ip,
      },
      client
    );
  });

  return c.json({ message: 'Password updated successfully.' });
});
