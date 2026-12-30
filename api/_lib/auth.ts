import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import type { Context, Next } from 'hono';
import { ForbiddenError, UnauthorizedError } from './errors.js';

export interface AuthActor {
  staffId: string;
  staffCode: string;
  fullName: string;
  username: string;
  role: string;
  permissions: string[];
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET environment variable (min 32 chars) is required.');
  }
  return new TextEncoder().encode(secret);
}

export function getJwtIssuer(): string {
  return process.env.JWT_ISSUER || 'FinTrack.Api';
}

export function getJwtAudience(): string {
  return process.env.JWT_AUDIENCE || 'FinTrack.Web';
}

export const ACCESS_TOKEN_MINUTES = Number(process.env.JWT_ACCESS_MINUTES || '30');
export const REFRESH_TOKEN_DAYS = Number(process.env.JWT_REFRESH_DAYS || '7');

export async function signAccessToken(actor: AuthActor): Promise<{ token: string; expiresAt: string }> {
  const now = new Date();
  const exp = new Date(now.getTime() + ACCESS_TOKEN_MINUTES * 60_000);
  const token = await new SignJWT({
    sub: actor.staffId,
    staff_code: actor.staffCode,
    name: actor.fullName,
    unique_name: actor.username,
    role: actor.role,
    permissions: actor.permissions,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer(getJwtIssuer())
    .setAudience(getJwtAudience())
    .setExpirationTime(exp)
    .sign(getJwtSecret());

  return { token, expiresAt: exp.toISOString() };
}

export async function verifyAccessToken(token: string): Promise<AuthActor> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      issuer: getJwtIssuer(),
      audience: getJwtAudience(),
    });
    return {
      staffId: String(payload.sub || ''),
      staffCode: String(payload.staff_code || ''),
      fullName: String(payload.name || 'System'),
      username: String(payload.unique_name || ''),
      role: String(payload.role || ''),
      permissions: Array.isArray(payload.permissions) ? payload.permissions.map(String) : [],
    };
  } catch {
    throw new UnauthorizedError('Invalid or expired access token.');
  }
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

/**
 * Verifies bcrypt hashes ($2a$/$2b$/$2y$) and also supports ASP.NET Core Identity v3
 * PBKDF2 hashes (AQAAAA...) for seamless migration compatibility.
 */
export async function verifyPassword(plain: string, storedHash: string): Promise<boolean> {
  if (!storedHash) return false;
  if (storedHash.startsWith('$2')) {
    return bcrypt.compare(plain, storedHash);
  }
  // ASP.NET Identity v3 PBKDF2 fallback
  try {
    const decoded = Buffer.from(storedHash, 'base64');
    if (decoded.length < 13 || decoded[0] !== 0x01) return false;
    const prf = decoded.readUInt32BE(1);
    const iterCount = decoded.readUInt32BE(5);
    const saltLen = decoded.readUInt32BE(9);
    if (saltLen < 8 || decoded.length < 13 + saltLen) return false;
    const salt = decoded.subarray(13, 13 + saltLen);
    const expected = decoded.subarray(13 + saltLen);
    const digest = prf === 2 ? 'sha512' : prf === 1 ? 'sha256' : 'sha1';
    const derived = crypto.pbkdf2Sync(plain, salt, iterCount, expected.length, digest);
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export async function requireAuth(c: Context, next: Next) {
  const header = c.req.header('authorization') || '';
  if (!header.startsWith('Bearer ')) {
    throw new UnauthorizedError('Missing Bearer authorization header.');
  }
  const token = header.slice(7).trim();
  const actor = await verifyAccessToken(token);
  c.set('actor', actor);
  await next();
}

export function requireRoles(...allowedRoles: string[]) {
  return async (c: Context, next: Next) => {
    const actor = c.get('actor') as AuthActor | undefined;
    if (!actor) throw new UnauthorizedError();
    if (!allowedRoles.includes(actor.role)) {
      throw new ForbiddenError('Your role does not permit this operation.');
    }
    await next();
  };
}

export function getActor(c: Context): AuthActor {
  const actor = c.get('actor') as AuthActor | undefined;
  if (!actor) throw new UnauthorizedError();
  return actor;
}

export function getClientIp(c: Context): string {
  const fwd = c.req.header('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return c.req.header('x-real-ip') || 'unknown';
}
