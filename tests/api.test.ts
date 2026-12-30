import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = 'test-secret-key-minimum-32-characters-long-12345';
process.env.JWT_ISSUER = 'FinTrack.Api';
process.env.JWT_AUDIENCE = 'FinTrack.Web';

import { app } from '../api/_lib/app';
import { hashPassword, verifyPassword, signAccessToken, verifyAccessToken } from '../api/_lib/auth';
import { calculateCharge, maskCardLastFour, maskAccountLastFour, buildTextReportPdf } from '../api/_lib/helpers';

test('password hashing & verification (bcrypt)', async () => {
  const hash = await hashPassword('StrongPass!2026');
  assert.ok(hash.startsWith('$2'));
  assert.equal(await verifyPassword('StrongPass!2026', hash), true);
  assert.equal(await verifyPassword('WrongPassword', hash), false);
});

test('JWT signing, verification, and expiry', async () => {
  const actor = {
    staffId: '11111111-1111-1111-1111-111111111111',
    staffCode: 'STF-001',
    fullName: 'Test Admin',
    username: 'test.admin',
    role: 'Super Admin',
    permissions: ['customers.read', 'staff.manage'],
  };
  const { token, expiresAt } = await signAccessToken(actor);
  assert.ok(token.split('.').length === 3);
  assert.ok(new Date(expiresAt).getTime() > Date.now());

  const decoded = await verifyAccessToken(token);
  assert.equal(decoded.staffId, actor.staffId);
  assert.equal(decoded.role, 'Super Admin');

  await assert.rejects(() => verifyAccessToken(`${token}tampered`), /Invalid or expired/);
});

test('financial math, masking, and PDF generator', () => {
  assert.equal(calculateCharge(95000, 1.95), 1852.5);
  assert.equal(maskCardLastFour('4582'), '•••• •••• •••• 4582');
  assert.equal(maskAccountLastFour('4821'), 'XXXXXXXX4821');
  const pdf = buildTextReportPdf('Test Report', 'Subtitle', ['Line 1', 'Line 2']);
  assert.ok(Buffer.from(pdf).toString('utf8').startsWith('%PDF-1.4'));
});

test('unauthenticated requests to protected routes return 401', async () => {
  for (const path of ['/api/customers', '/api/cards', '/api/transactions', '/api/dues', '/api/staff', '/api/audit-logs']) {
    const res = await app.request(path);
    assert.equal(res.status, 401, `Expected 401 for ${path}, got ${res.status}`);
  }
});

test('RBAC blocks unauthorized staff roles with 403', async () => {
  const { token: auditorToken } = await signAccessToken({
    staffId: '22222222-2222-2222-2222-222222222222',
    staffCode: 'STF-005',
    fullName: 'Auditor User',
    username: 'auditor.user',
    role: 'Auditor',
    permissions: ['customers.read', 'audit_logs.read'],
  });

  // Auditor cannot create customers
  const createCustRes = await app.request('/api/customers', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auditorToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });
  assert.equal(createCustRes.status, 403);

  // Auditor cannot create staff
  const createStaffRes = await app.request('/api/staff', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auditorToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });
  assert.equal(createStaffRes.status, 403);

  // Staff cannot access audit logs
  const { token: staffToken } = await signAccessToken({
    staffId: '33333333-3333-3333-3333-333333333333',
    staffCode: 'STF-003',
    fullName: 'Desk Staff',
    username: 'desk.staff',
    role: 'Staff',
    permissions: ['customers.read'],
  });

  const auditRes = await app.request('/api/audit-logs', {
    headers: { Authorization: `Bearer ${staffToken}` },
  });
  assert.equal(auditRes.status, 403);
});

test('validation rejects malformed payloads with 400', async () => {
  const { token } = await signAccessToken({
    staffId: '11111111-1111-1111-1111-111111111111',
    staffCode: 'STF-001',
    fullName: 'Super Admin',
    username: 'super.admin',
    role: 'Super Admin',
    permissions: ['customers.write', 'cards.write'],
  });

  const badCustomer = await app.request('/api/customers', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'A',
      mobileNumber: '123', // invalid
      address: 'Short',
      city: 'Hyd',
      state: 'TS',
      pincode: '12',
      aadhaarRef: 'XXXX',
      panRef: 'XXXX',
    }),
  });
  assert.equal(badCustomer.status, 400);

  const badCard = await app.request('/api/cards', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customerId: '11111111-1111-1111-1111-111111111111',
      cardType: 'Credit',
      cardNetwork: 'Visa',
      bankName: 'HDFC',
      lastFourDigits: '4582',
      chargePercentage: 50, // > 25 max
      effectiveDate: '2026-12-30',
    }),
  });
  assert.equal(badCard.status, 400);
});
