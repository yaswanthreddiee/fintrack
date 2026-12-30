# Authentication and Roles (RBAC)

- **Staff-Only Identity**: Customers have zero login accounts or endpoints.
- **Password Hashing**: Uses `Microsoft.AspNetCore.Identity.PasswordHasher<Staff>` (PBKDF2 with per-user salt). No demo bypass exists in the backend.
- **JWT Access Tokens**: Signed with HMAC-SHA256 using `Jwt:SecretKey` (minimum 32 chars, injected via user-secrets or environment variables).
- **Refresh Token Rotation**: Refresh tokens are randomly generated (64 bytes), stored only as SHA-256 hashes in `refresh_tokens`, rotated on every refresh, and revoked on logout.
- **Server-Side Enforcement**: Roles are read exclusively from verified JWT claims — never trusted from request payloads.

## Initial Super Admin Bootstrap

Configure these environment variables before first startup (never commit production passwords):

```env
BootstrapAdmin__Email=arvind.menon@fintrack.internal
BootstrapAdmin__Username=arvind.admin
BootstrapAdmin__Password=<STRONG_PASSWORD>
BootstrapAdmin__FullName=Arvind Menon
```

## Roles

1. **Super Admin** — Full access including staff management and rate updates.
2. **Admin** — Operations administration, card rate updates, KYC, reports, audit logs.
3. **Staff** — Customer desk operations (customers, cards, banks, record transactions, KYC, dues, documents).
4. **Accounts Staff** — Transaction recording/verification, dues/payments, reports & CSV export.
5. **Auditor** — Strictly read-only access including immutable audit logs.
