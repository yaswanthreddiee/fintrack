import crypto from 'node:crypto';
import type { PoolClient } from '@neondatabase/serverless';
import { query } from './db.js';
import type { AuthActor } from './auth.js';

export function calculateCharge(amount: number, percentage: number): number {
  return Math.round(((amount * percentage) / 100) * 100) / 100;
}

export function extractLastFour(input: string): string {
  const digits = (input || '').replace(/\D/g, '');
  if (digits.length < 4) throw new Error('At least 4 digits are required.');
  return digits.slice(-4);
}

export function maskCardLastFour(lastFour: string): string {
  const clean = extractLastFour(lastFour);
  return `•••• •••• •••• ${clean}`;
}

export function maskAccountLastFour(lastFour: string): string {
  const clean = extractLastFour(lastFour);
  return `XXXXXXXX${clean}`;
}

export function isUuid(val: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

export async function addAuditLog(
  opts: {
    actor: AuthActor;
    action: string;
    module: string;
    recordReference: string;
    description: string;
    customerId?: string | null;
    previousValue?: unknown;
    newValue?: unknown;
    ipAddress?: string;
  },
  client?: PoolClient
) {
  const sql = `
    INSERT INTO audit_logs (
      "Id", "StaffId", "StaffName", "StaffRole", "Action", "Module",
      "RecordReference", "CustomerId", "PreviousValueJson", "NewValueJson",
      "Description", "IpAddress"
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
  `;
  const params = [
    crypto.randomUUID(),
    opts.actor.staffId || null,
    opts.actor.fullName,
    opts.actor.role,
    opts.action,
    opts.module,
    opts.recordReference,
    opts.customerId ?? null,
    opts.previousValue !== undefined ? JSON.stringify(opts.previousValue) : null,
    opts.newValue !== undefined ? JSON.stringify(opts.newValue) : null,
    opts.description,
    opts.ipAddress || 'unknown',
  ];
  if (client) {
    await client.query(sql, params);
  } else {
    await query(sql, params);
  }
}

// Per-instance sliding window rate limiter for auth brute-force protection
const rateWindows = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxRequests = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = rateWindows.get(key);
  if (!entry || entry.resetAt <= now) {
    rateWindows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

export function buildTextReportPdf(title: string, subtitle: string, lines: string[]): Uint8Array {
  const escapePdf = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const streamLines = [
    'BT',
    '/F1 12 Tf',
    '40 760 Td',
    `(${escapePdf(title)}) Tj`,
    '/F1 9 Tf',
    '0 -16 Td',
    `(${escapePdf(subtitle)}) Tj`,
    '0 -18 Td',
    ...lines.slice(0, 52).flatMap((l) => [`(${escapePdf(l)}) Tj`, '0 -13 Td']),
    'ET',
  ];
  const contentStream = streamLines.join('\n');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream, 'utf8')} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}
