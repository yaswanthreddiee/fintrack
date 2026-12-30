# Complete Database Documentation — FinTrack (PostgreSQL)

## Schema Sources
- EF Core DbContext: `backend/src/FinTrack.Infrastructure/Persistence/FinTrackDbContext.cs`
- Standalone SQL DDL: `backend/sql/001_initial_schema.sql`

## Tables (15 Relational Tables)
1. `roles` — 5 RBAC roles (`Name` UNIQUE)
2. `permissions` — 20 granular permission codes (`Code` UNIQUE)
3. `role_permissions` — Role-to-permission mapping (`PK(RoleId, PermissionId)`)
4. `staff` — Staff accounts (`StaffCode`, `Email`, `Username` UNIQUE)
5. `refresh_tokens` — Hashed refresh tokens (`TokenHash` UNIQUE, `CASCADE` on staff delete)
6. `customers` — Customer profiles (`CustomerCode`, `MobileNumber` UNIQUE; indexes on `FullName`, `Status`)
7. `customer_kyc` — Separate Aadhaar & PAN records (`UNIQUE(CustomerId, DocumentType)`, `KycCode` UNIQUE)
8. `cards` — Masked cards & current `ChargePercentage numeric(5,2)` (`CardCode` UNIQUE; **zero CVV/PIN/OTP columns**)
9. `card_charge_history` — Immutable rate change history (`PreviousPercentage`, `NewPercentage numeric(5,2)`)
10. `bank_accounts` — Masked bank references (`AccountCode` UNIQUE; index on `IfscCode`)
11. `transactions` — Externally executed transaction records (`TransactionCode`, `ExternalReference`, `IdempotencyKey` UNIQUE; `numeric(18,2)` amounts; `numeric(5,2)` immutable `AppliedPercentage` snapshot)
12. `customer_dues` — Customer dues (`DueCode` UNIQUE; `numeric(18,2)` `TotalPayable`, `PaidAmount`, `OutstandingBalance`)
13. `payments` — Manual external payment entries (`numeric(18,2)` `Amount`)
14. `documents` — Document metadata (`StoredFileName` UNIQUE)
15. `audit_logs` — Append-only audit trail (`jsonb` `PreviousValueJson`, `NewValueJson`; indexed on `Timestamp DESC`, `Module`, `CustomerId`)

## Referential Integrity
All financial and customer foreign keys use `ON DELETE RESTRICT` to prevent accidental deletion of historical records.
