import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { ensureInitialized, query, withTransaction } from '../db.js';
import {
  REFRESH_TOKEN_DAYS,
  generateRefreshToken,
  getActor,
  getClientIp,
  hashToken,
  requireAuth,
  signAccessToken,
  verifyPassword,
} from '../auth.js';
import { ForbiddenError, UnauthorizedError } from '../errors.js';
import { addAuditLog, checkRateLimit } from '../helpers.js';

const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(180),
  password: z.string().min(1).max(200),
  rememberMe: z.boolean().optional(),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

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
  if (staff.Status !== 'Active') {
    throw new ForbiddenError('This staff account is deactivated. Contact a Super Admin.');
  }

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
    row.Status !== 'Active'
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
