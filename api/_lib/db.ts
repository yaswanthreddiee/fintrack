import { Pool, type PoolClient, type QueryResultRow } from '@neondatabase/serverless';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

let pool: Pool | null = null;
let initPromise: Promise<void> | null = null;

export function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL environment variable is required.');
    }
    pool = new Pool({ connectionString });
  }
  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
) {
  const p = getPool();
  return p.query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

const PERMISSION_DEFS: Array<[string, string, string]> = [
  ['customers.read', 'Customers', 'View customer directory and profiles'],
  ['customers.write', 'Customers', 'Create and edit customer records'],
  ['cards.read', 'Cards', 'View cards and perform charge percentage lookup'],
  ['cards.write', 'Cards', 'Add and toggle customer cards'],
  ['cards.rate.update', 'Cards', 'Update card charge percentages (preserves history)'],
  ['bank_accounts.read', 'Bank Accounts', 'View masked bank accounts'],
  ['bank_accounts.write', 'Bank Accounts', 'Add/update bank account references'],
  ['transactions.read', 'Transactions', 'View recorded external transactions'],
  ['transactions.create', 'Transactions', 'Record externally executed transactions'],
  ['transactions.verify', 'Transactions', 'Verify or correct transaction record status'],
  ['kyc.read', 'KYC', 'View masked KYC records'],
  ['kyc.update', 'KYC', 'Update internal manual KYC status'],
  ['dues.read', 'Dues & Payments', 'View dues and payment history'],
  ['dues.manage', 'Dues & Payments', 'Create dues and record external payments'],
  ['documents.read', 'Documents', 'List and download authorized documents'],
  ['documents.manage', 'Documents', 'Upload and archive customer documents'],
  ['reports.read', 'Reports', 'View operational reports'],
  ['reports.export', 'Reports', 'Export CSV/PDF reports'],
  ['staff.manage', 'Staff', 'Manage staff accounts and roles'],
  ['audit_logs.read', 'Audit Logs', 'View immutable audit logs'],
];

const ROLE_DEFS: Record<string, { desc: string; perms: string[] }> = {
  'Super Admin': {
    desc: 'Full system administration',
    perms: PERMISSION_DEFS.map(([c]) => c),
  },
  Admin: {
    desc: 'Operations administration',
    perms: PERMISSION_DEFS.map(([c]) => c).filter((c) => c !== 'staff.manage'),
  },
  Staff: {
    desc: 'Customer desk operations',
    perms: [
      'customers.read', 'customers.write',
      'cards.read', 'cards.write',
      'bank_accounts.read', 'bank_accounts.write',
      'transactions.read', 'transactions.create',
      'kyc.read', 'kyc.update',
      'dues.read', 'dues.manage',
      'documents.read', 'documents.manage',
    ],
  },
  'Accounts Staff': {
    desc: 'Accounts & reconciliation',
    perms: [
      'customers.read', 'cards.read', 'bank_accounts.read',
      'transactions.read', 'transactions.create', 'transactions.verify',
      'kyc.read', 'dues.read', 'dues.manage', 'documents.read',
      'reports.read', 'reports.export',
    ],
  },
  Auditor: {
    desc: 'Read-only compliance & audit',
    perms: [
      'customers.read', 'cards.read', 'bank_accounts.read',
      'transactions.read', 'kyc.read', 'dues.read',
      'documents.read', 'reports.read', 'audit_logs.read',
    ],
  },
};

/**
 * Ensures RBAC roles/permissions exist and optionally bootstraps the initial
 * Super Admin if BOOTSTRAP_ADMIN_* env vars are set and no staff exist yet.
 */
export async function ensureInitialized(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const { rows: roleRows } = await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM roles');
      if (Number(roleRows[0]?.count ?? 0) < Object.keys(ROLE_DEFS).length) {
        for (const [code, mod, desc] of PERMISSION_DEFS) {
          await query(
            `INSERT INTO permissions ("Id", "Code", "Module", "Description")
             VALUES ($1, $2, $3, $4)
             ON CONFLICT ("Code") DO NOTHING`,
            [crypto.randomUUID(), code, mod, desc]
          );
        }
        for (const [name, def] of Object.entries(ROLE_DEFS)) {
          await query(
            `INSERT INTO roles ("Id", "Name", "Description")
             VALUES ($1, $2, $3)
             ON CONFLICT ("Name") DO NOTHING`,
            [crypto.randomUUID(), name, def.desc]
          );
        }
        const { rows: allRoles } = await query<{ Id: string; Name: string }>('SELECT "Id", "Name" FROM roles');
        const { rows: allPerms } = await query<{ Id: string; Code: string }>('SELECT "Id", "Code" FROM permissions');
        const permMap = new Map(allPerms.map((p) => [p.Code, p.Id]));
        for (const role of allRoles) {
          const perms = ROLE_DEFS[role.Name]?.perms ?? [];
          for (const code of perms) {
            const pId = permMap.get(code);
            if (pId) {
              await query(
                `INSERT INTO role_permissions ("RoleId", "PermissionId")
                 VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                [role.Id, pId]
              );
            }
          }
        }
      }

      const bEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
      const bUser = process.env.BOOTSTRAP_ADMIN_USERNAME?.trim().toLowerCase();
      const bPass = process.env.BOOTSTRAP_ADMIN_PASSWORD;
      if (bEmail && bUser && bPass) {
        const { rows: staffCount } = await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM staff');
        if (Number(staffCount[0]?.count ?? 0) === 0) {
          const { rows: saRole } = await query<{ Id: string }>('SELECT "Id" FROM roles WHERE "Name" = $1', ['Super Admin']);
          if (saRole[0]) {
            const hash = await bcrypt.hash(bPass, 12);
            await query(
              `INSERT INTO staff ("Id", "StaffCode", "FullName", "Email", "Username", "MobileNumber", "PasswordHash", "RoleId", "Department", "Status")
               VALUES ($1, 'STF-001', $2, $3, $4, '9000000001', $5, $6, 'Executive', 'Active')`,
              [
                crypto.randomUUID(),
                process.env.BOOTSTRAP_ADMIN_FULL_NAME?.trim() || 'Super Administrator',
                bEmail,
                bUser,
                hash,
                saRole[0].Id,
              ]
            );
          }
        }
      }
    } catch (err) {
      initPromise = null;
      throw err;
    }
  })();
  return initPromise;
}
