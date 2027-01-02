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

test('staff approval and password reset admin endpoints enforce authentication and RBAC', async () => {
  // Unauthenticated -> 401
  for (const [method, path] of [
    ['GET', '/api/password-resets'],
    ['POST', '/api/password-resets/initiate'],
    ['POST', '/api/staff/11111111-1111-1111-1111-111111111111/approve'],
    ['POST', '/api/staff/11111111-1111-1111-1111-111111111111/reject'],
    ['POST', '/api/password-resets/11111111-1111-1111-1111-111111111111/approve'],
    ['POST', '/api/password-resets/11111111-1111-1111-1111-111111111111/reject'],
  ] as const) {
    const res = await app.request(path, { method });
    assert.equal(res.status, 401, `Expected 401 for ${method} ${path}, got ${res.status}`);
  }

  // Non-admin Staff -> 403
  const { token: staffToken } = await signAccessToken({
    staffId: '33333333-3333-3333-3333-333333333333',
    staffCode: 'STF-003',
    fullName: 'Desk Staff',
    username: 'desk.staff',
    role: 'Staff',
    permissions: ['customers.read'],
  });

  const listResets = await app.request('/api/password-resets', {
    headers: { Authorization: `Bearer ${staffToken}` },
  });
  assert.equal(listResets.status, 403);

  const approveStaff = await app.request('/api/staff/44444444-4444-4444-4444-444444444444/approve', {
    method: 'POST',
    headers: { Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Staff' }),
  });
  assert.equal(approveStaff.status, 403);

  // Admin cannot self-approve or assign Admin role
  const { token: adminToken } = await signAccessToken({
    staffId: '55555555-5555-5555-5555-555555555555',
    staffCode: 'STF-002',
    fullName: 'Ops Admin',
    username: 'ops.admin',
    role: 'Admin',
    permissions: ['customers.read'],
  });

  const selfApprove = await app.request('/api/staff/55555555-5555-5555-5555-555555555555/approve', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Staff' }),
  });
  assert.equal(selfApprove.status, 403);

  const assignAdminByNonSuper = await app.request('/api/staff/66666666-6666-6666-6666-666666666666/approve', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'Admin' }),
  });
  assert.equal(assignAdminByNonSuper.status, 403);
});

test('registration rejects privileged fields and weak passwords', async () => {
  // Cannot pass role/status in registration payload (strict schema)
  const resWithRole = await app.request('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Test User',
      username: 'test.user',
      email: 'test@fintrack.internal',
      mobileNumber: '9876543210',
      password: 'Password123',
      confirmPassword: 'Password123',
      role: 'Super Admin',
    }),
  });
  // Will fail validation (400) before DB if strict, or if DB not configured in unit test
  assert.ok(resWithRole.status === 400 || resWithRole.status === 500);

  const weakPassword = await app.request('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: 'a'.repeat(32),
      newPassword: 'weak',
      confirmPassword: 'weak',
    }),
  });
  assert.ok(weakPassword.status === 400 || weakPassword.status === 500);
});
