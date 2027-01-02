import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { query, withTransaction } from '../db.js';
import { getActor, getClientIp, hashPassword, requireAuth, requireRoles } from '../auth.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../errors.js';
import { addAuditLog, isUuid } from '../helpers.js';

const VALID_ROLES = ['Super Admin', 'Admin', 'Staff', 'Accounts Staff', 'Auditor'] as const;
const APPROVAL_ROLES = ['Admin', 'Staff', 'Accounts Staff', 'Auditor'] as const;

const createStaffSchema = z.object({
  fullName: z.string().trim().min(1).max(150),
  email: z.string().trim().email().max(180),
  username: z.string().trim().min(3).max(80),
  mobileNumber: z.string().regex(/^\d{10}$/, 'Mobile number must be 10 digits.'),
  role: z.enum(VALID_ROLES),
  department: z.string().trim().max(100).default(''),
  password: z.string().min(8).max(200),
});

const approveStaffSchema = z.object({
  role: z.enum(APPROVAL_ROLES),
  department: z.string().trim().max(100).optional(),
});

const rejectStaffSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['Active', 'Inactive']),
});

const updateRoleSchema = z.object({
  role: z.enum(VALID_ROLES),
});

function mapStaff(s: Record<string, unknown>) {
  return {
    id: String(s.Id),
    staffCode: String(s.StaffCode),
    fullName: String(s.FullName),
    email: String(s.Email),
    username: String(s.Username),
    mobileNumber: String(s.MobileNumber),
    role: String(s.RoleName),
    department: String(s.Department || ''),
    status: String(s.Status),
    approvalStatus: String(s.approval_status || 'ACTIVE'),
    approvedBy: s.approved_by ? String(s.approved_by) : undefined,
    approvedAt: s.approved_at ? new Date(String(s.approved_at)).toISOString() : undefined,
    rejectedBy: s.rejected_by ? String(s.rejected_by) : undefined,
    rejectedAt: s.rejected_at ? new Date(String(s.rejected_at)).toISOString() : undefined,
    rejectionReason: s.rejection_reason ? String(s.rejection_reason) : undefined,
    lastLoginAt: s.LastLoginAt ? new Date(String(s.LastLoginAt)).toISOString() : '',
    createdAt: new Date(String(s.CreatedAt)).toISOString(),
  };
}

export const staffRoutes = new Hono();
staffRoutes.use('*', requireAuth);

staffRoutes.get('/', async (c) => {
  const { rows } = await query(
    `SELECT s.*, r."Name" AS "RoleName"
     FROM staff s
     JOIN roles r ON r."Id" = s."RoleId"
     ORDER BY s."CreatedAt" DESC, s."StaffCode" ASC`
  );
  return c.json(rows.map(mapStaff));
});

staffRoutes.get('/summary', requireRoles('Super Admin', 'Admin'), async (c) => {
  const { rows } = await query<{ approval_status: string; count: string }>(
    `SELECT approval_status, COUNT(*)::text AS count FROM staff GROUP BY approval_status`
  );
  const counts = new Map(rows.map((r) => [r.approval_status, Number(r.count)]));
  return c.json({
    pendingCount: counts.get('PENDING_APPROVAL') ?? 0,
    approvedCount: counts.get('ACTIVE') ?? 0,
    rejectedCount: counts.get('REJECTED') ?? 0,
    inactiveCount: counts.get('INACTIVE') ?? 0,
  });
});

staffRoutes.post('/:id/approve', requireRoles('Super Admin', 'Admin'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Staff registration request not found.');
  const req = approveStaffSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);

  if (id === actor.staffId) {
    throw new ForbiddenError('You cannot approve your own registration.');
  }
  if (req.role === 'Admin' && actor.role !== 'Super Admin') {
    throw new ForbiddenError('Only a Super Admin can assign the Admin role.');
  }

  const { rows: existing } = await query(
    `SELECT s.*, r."Name" AS "RoleName"
     FROM staff s
     JOIN roles r ON r."Id" = s."RoleId"
     WHERE s."Id" = $1
     LIMIT 1`,
    [id]
  );
  const member = existing[0];
  if (!member) throw new NotFoundError('Staff registration request not found.');
  if (String(member.approval_status || '').toUpperCase() !== 'PENDING_APPROVAL') {
    throw new AppError('Only pending staff registrations can be approved.', 400, 'INVALID_APPROVAL_STATE');
  }

  const { rows: roleRows } = await query(`SELECT "Id", "Name" FROM roles WHERE "Name" = $1 LIMIT 1`, [req.role]);
  const role = roleRows[0];
  if (!role) throw new AppError(`Role '${req.role}' does not exist.`);

  const nextDepartment = req.department?.trim() || (member.Department === 'Pending Assignment' ? 'Operations' : String(member.Department || 'Operations'));

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE staff
       SET "RoleId" = $1,
           "Department" = $2,
           "Status" = 'Active',
           approval_status = 'ACTIVE',
           approved_by = $3,
           approved_at = now(),
           rejected_by = NULL,
           rejected_at = NULL,
           rejection_reason = NULL,
           "UpdatedAt" = now()
       WHERE "Id" = $4`,
      [role.Id, nextDepartment, actor.staffId, id]
    );

    await addAuditLog(
      {
        actor,
        action: 'Registration Approved',
        module: 'Staff',
        recordReference: String(member.StaffCode),
        description: `Approved staff registration for ${member.Username} with role ${role.Name}.`,
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT s.*, r."Name" AS "RoleName" FROM staff s JOIN roles r ON r."Id" = s."RoleId" WHERE s."Id" = $1`,
    [id]
  );
  return c.json(mapStaff(rows[0]));
});

staffRoutes.post('/:id/reject', requireRoles('Super Admin', 'Admin'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Staff registration request not found.');
  const req = rejectStaffSchema.parse(await c.req.json().catch(() => ({})));
  const actor = getActor(c);
  const ip = getClientIp(c);

  if (id === actor.staffId) {
    throw new ForbiddenError('You cannot reject your own registration.');
  }

  const { rows: existing } = await query(`SELECT * FROM staff WHERE "Id" = $1 LIMIT 1`, [id]);
  const member = existing[0];
  if (!member) throw new NotFoundError('Staff registration request not found.');
  if (String(member.approval_status || '').toUpperCase() !== 'PENDING_APPROVAL') {
    throw new AppError('Only pending staff registrations can be rejected.', 400, 'INVALID_REJECTION_STATE');
  }

  const reason = req.reason?.trim() || null;

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE staff
       SET "Status" = 'Rejected',
           approval_status = 'REJECTED',
           rejected_by = $1,
           rejected_at = now(),
           rejection_reason = $2,
           "UpdatedAt" = now()
       WHERE "Id" = $3`,
      [actor.staffId, reason, id]
    );

    await addAuditLog(
      {
        actor,
        action: 'Registration Rejected',
        module: 'Staff',
        recordReference: String(member.StaffCode),
        description: `Rejected staff registration for ${member.Username}${reason ? ` (Reason: ${reason})` : ''}.`,
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT s.*, r."Name" AS "RoleName" FROM staff s JOIN roles r ON r."Id" = s."RoleId" WHERE s."Id" = $1`,
    [id]
  );
  return c.json(mapStaff(rows[0]));
});

staffRoutes.post('/', requireRoles('Super Admin'), async (c) => {
  const req = createStaffSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);
  const email = req.email.toLowerCase();
  const username = req.username.toLowerCase();
  const pwHash = await hashPassword(req.password);

  const staffId = await withTransaction(async (client) => {
    const dup = await client.query(
      `SELECT 1 FROM staff WHERE LOWER("Email") = $1 OR LOWER("Username") = $2 LIMIT 1`,
      [email, username]
    );
    if (dup.rows.length > 0) {
      throw new ConflictError('Staff email or username already exists.');
    }

    const roleRes = await client.query(`SELECT "Id", "Name" FROM roles WHERE "Name" = $1 LIMIT 1`, [req.role]);
    const role = roleRes.rows[0];
    if (!role) throw new AppError(`Role '${req.role}' does not exist.`);

    const cntRes = await client.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM staff`);
    const seq = Number(cntRes.rows[0]?.count ?? 0) + 1;
    const staffCode = `STF-${String(seq).padStart(3, '0')}`;
    const id = crypto.randomUUID();

    await client.query(
      `INSERT INTO staff (
        "Id", "StaffCode", "FullName", "Email", "Username", "MobileNumber",
        "PasswordHash", "RoleId", "Department", "Status"
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Active')`,
      [id, staffCode, req.fullName, email, username, req.mobileNumber, pwHash, role.Id, req.department]
    );

    await addAuditLog(
      {
        actor,
        action: 'Created',
        module: 'Staff',
        recordReference: staffCode,
        description: `Created staff account ${username} (${role.Name})`,
        ipAddress: ip,
      },
      client
    );

    return id;
  });

  const { rows } = await query(
    `SELECT s.*, r."Name" AS "RoleName" FROM staff s JOIN roles r ON r."Id" = s."RoleId" WHERE s."Id" = $1`,
    [staffId]
  );
  return c.json(mapStaff(rows[0]));
});

staffRoutes.patch('/:id/status', requireRoles('Super Admin', 'Admin'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Staff member not found.');
  const req = updateStatusSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);

  if (id === actor.staffId && req.status !== 'Active') {
    throw new ForbiddenError('You cannot deactivate your own active account.');
  }

  const { rows: existing } = await query(
    `SELECT s.*, r."Name" AS "RoleName" FROM staff s JOIN roles r ON r."Id" = s."RoleId" WHERE s."Id" = $1 LIMIT 1`,
    [id]
  );
  const member = existing[0];
  if (!member) throw new NotFoundError('Staff member not found.');
  if ((member.RoleName === 'Super Admin' || member.RoleName === 'Admin') && actor.role !== 'Super Admin') {
    throw new ForbiddenError('Only a Super Admin can modify Admin or Super Admin accounts.');
  }

  const nextApprovalStatus = req.status === 'Active' ? 'ACTIVE' : 'INACTIVE';

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE staff SET "Status"=$1, approval_status=$2, "UpdatedAt"=now() WHERE "Id"=$3`,
      [req.status, nextApprovalStatus, id]
    );
    if (req.status !== 'Active') {
      await client.query(
        `UPDATE refresh_tokens SET "RevokedAt" = now(), "UpdatedAt" = now() WHERE "StaffId" = $1 AND "RevokedAt" IS NULL`,
        [id]
      );
    }
    await addAuditLog(
      {
        actor,
        action: 'Status Changed',
        module: 'Staff',
        recordReference: String(member.StaffCode),
        description: `Changed staff ${member.Username} status from ${member.Status} to ${req.status}`,
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT s.*, r."Name" AS "RoleName" FROM staff s JOIN roles r ON r."Id" = s."RoleId" WHERE s."Id" = $1`,
    [id]
  );
  return c.json(mapStaff(rows[0]));
});

staffRoutes.patch('/:id/role', requireRoles('Super Admin', 'Admin'), async (c) => {
  const id = c.req.param('id') ?? '';
  if (!isUuid(id)) throw new NotFoundError('Staff member not found.');
  const req = updateRoleSchema.parse(await c.req.json());
  const actor = getActor(c);
  const ip = getClientIp(c);

  if (id === actor.staffId) {
    throw new ForbiddenError('You cannot modify your own role.');
  }

  const { rows: existing } = await query(
    `SELECT s.*, r."Name" AS "RoleName" FROM staff s JOIN roles r ON r."Id" = s."RoleId" WHERE s."Id" = $1 LIMIT 1`,
    [id]
  );
  const member = existing[0];
  if (!member) throw new NotFoundError('Staff member not found.');

  if ((req.role === 'Super Admin' || req.role === 'Admin' || member.RoleName === 'Super Admin') && actor.role !== 'Super Admin') {
    throw new ForbiddenError('Only a Super Admin can assign or modify Admin / Super Admin roles.');
  }

  const { rows: roleRows } = await query(`SELECT "Id", "Name" FROM roles WHERE "Name" = $1 LIMIT 1`, [req.role]);
  const role = roleRows[0];
  if (!role) throw new AppError(`Role '${req.role}' does not exist.`);

  await withTransaction(async (client) => {
    await client.query(`UPDATE staff SET "RoleId"=$1, "UpdatedAt"=now() WHERE "Id"=$2`, [role.Id, id]);
    await addAuditLog(
      {
        actor,
        action: 'Updated',
        module: 'Staff',
        recordReference: String(member.StaffCode),
        description: `Changed staff ${member.Username} role from ${member.RoleName} to ${role.Name}`,
        ipAddress: ip,
      },
      client
    );
  });

  const { rows } = await query(
    `SELECT s.*, r."Name" AS "RoleName" FROM staff s JOIN roles r ON r."Id" = s."RoleId" WHERE s."Id" = $1`,
    [id]
  );
  return c.json(mapStaff(rows[0]));
});

// Read-only immutable Audit Logs
export const auditLogRoutes = new Hono();
auditLogRoutes.use('*', requireAuth);
auditLogRoutes.use('*', requireRoles('Super Admin', 'Admin', 'Auditor'));

auditLogRoutes.get('/', async (c) => {
  const customerId = c.req.query('customerId');
  const mod = c.req.query('module');
  const action = c.req.query('action');
  const search = c.req.query('search')?.trim().toLowerCase() || '';
  const limitRaw = Number(c.req.query('limit') || 200);
  const limit = Math.min(500, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 200));

  const where: string[] = [];
  const params: unknown[] = [];

  if (customerId && isUuid(customerId)) {
    params.push(customerId);
    where.push(`"CustomerId" = $${params.length}`);
  }
  if (mod && mod !== 'All') {
    params.push(mod);
    where.push(`"Module" = $${params.length}`);
  }
  if (action && action !== 'All') {
    params.push(action);
    where.push(`"Action" = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const p = `$${params.length}`;
    where.push(
      `(LOWER("StaffName") LIKE ${p} OR LOWER("RecordReference") LIKE ${p} OR LOWER("Description") LIKE ${p} OR LOWER("Module") LIKE ${p})`
    );
  }

  params.push(limit);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT * FROM audit_logs ${whereSql} ORDER BY "Timestamp" DESC LIMIT $${params.length}`,
    params
  );

  return c.json(
    rows.map((a) => ({
      id: String(a.Id),
      staffId: a.StaffId ? String(a.StaffId) : '',
      staffName: String(a.StaffName),
      staffRole: String(a.StaffRole),
      action: String(a.Action),
      module: String(a.Module),
      recordReference: String(a.RecordReference),
      customerId: a.CustomerId ? String(a.CustomerId) : undefined,
      description: String(a.Description),
      ipAddress: a.IpAddress ? String(a.IpAddress) : 'unknown',
      timestamp: new Date(String(a.Timestamp)).toISOString(),
    }))
  );
});
