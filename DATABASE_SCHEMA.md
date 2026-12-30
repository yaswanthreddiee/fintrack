# Database Schema (PostgreSQL)

The schema is defined in both EF Core (`FinTrackDbContext.cs`) and explicit DDL (`backend/sql/001_initial_schema.sql`).

## Core Tables

| Table | Purpose | Key Constraints & Precision |
| --- | --- | --- |
| `roles` | Staff RBAC roles | `Name` UNIQUE |
| `permissions` | Fine-grained permission codes | `Code` UNIQUE |
| `role_permissions` | Role-to-permission join table | Composite PK (`RoleId`, `PermissionId`) |
| `staff` | Internal staff accounts | `StaffCode`, `Email`, `Username` UNIQUE; FK `RoleId` |
| `refresh_tokens` | Hashed refresh tokens (rotation/revocation) | `TokenHash` UNIQUE; FK `StaffId` CASCADE |
| `customers` | Customer directory | `CustomerCode`, `MobileNumber` UNIQUE; indexes on `FullName`, `Status` |
| `customer_kyc` | Separate Aadhaar & PAN records | UNIQUE (`CustomerId`, `DocumentType`); `KycCode` UNIQUE |
| `cards` | Customer card refs & current % | `CardCode` UNIQUE; `ChargePercentage numeric(5,2)`; **no CVV/PIN/OTP** |
| `card_charge_history` | Immutable rate revision trail | `PreviousPercentage`/`NewPercentage numeric(5,2)` |
| `bank_accounts` | Masked bank references | `AccountCode` UNIQUE; index on `IfscCode` |
| `transactions` | Externally executed transaction records | `TransactionCode`, `ExternalReference`, `IdempotencyKey` UNIQUE; `OriginalAmount`/`CalculatedCharges`/`ActualTransferredAmount numeric(18,2)`; `AppliedPercentage numeric(5,2)` |
| `customer_dues` | Customer due records | `DueCode` UNIQUE; `TotalPayable`/`PaidAmount`/`OutstandingBalance numeric(18,2)` |
| `payments` | Manual external payment records | `Amount numeric(18,2)`; FK `DueId` RESTRICT |
| `documents` | Document metadata (binaries stored privately) | `StoredFileName` UNIQUE; FK `CustomerId` RESTRICT |
| `audit_logs` | Immutable staff audit trail | Indexes on `Timestamp DESC`, `Module`, `CustomerId`; `jsonb` prev/new values |

All financial foreign keys use `ON DELETE RESTRICT` to prevent accidental deletion of historical records.
