-- FinTrack PostgreSQL Initial Schema (mirrors FinTrackDbContext 1:1)
-- Decimal/numeric precision strictly used for all monetary and percentage fields.
-- No CVV, PIN, OTP, or full card/account numbers are stored.

CREATE TABLE IF NOT EXISTS roles (
    "Id" uuid PRIMARY KEY,
    "Name" varchar(60) NOT NULL UNIQUE,
    "Description" varchar(250) NOT NULL DEFAULT '',
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS permissions (
    "Id" uuid PRIMARY KEY,
    "Code" varchar(80) NOT NULL UNIQUE,
    "Module" varchar(60) NOT NULL,
    "Description" varchar(250) NOT NULL DEFAULT '',
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS role_permissions (
    "RoleId" uuid NOT NULL REFERENCES roles("Id") ON DELETE CASCADE,
    "PermissionId" uuid NOT NULL REFERENCES permissions("Id") ON DELETE CASCADE,
    PRIMARY KEY ("RoleId", "PermissionId")
);

CREATE TABLE IF NOT EXISTS staff (
    "Id" uuid PRIMARY KEY,
    "StaffCode" varchar(20) NOT NULL UNIQUE,
    "FullName" varchar(150) NOT NULL,
    "Email" varchar(180) NOT NULL UNIQUE,
    "Username" varchar(80) NOT NULL UNIQUE,
    "MobileNumber" varchar(20) NOT NULL,
    "PasswordHash" varchar(500) NOT NULL,
    "RoleId" uuid NOT NULL REFERENCES roles("Id") ON DELETE RESTRICT,
    "Department" varchar(100) NOT NULL DEFAULT '',
    "Status" varchar(20) NOT NULL DEFAULT 'Active',
    "LastLoginAt" timestamptz,
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
    "Id" uuid PRIMARY KEY,
    "StaffId" uuid NOT NULL REFERENCES staff("Id") ON DELETE CASCADE,
    "TokenHash" varchar(128) NOT NULL UNIQUE,
    "ExpiresAt" timestamptz NOT NULL,
    "RevokedAt" timestamptz,
    "ReplacedByTokenHash" varchar(128),
    "CreatedByIp" varchar(64),
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_refresh_tokens_staff ON refresh_tokens("StaffId");

CREATE TABLE IF NOT EXISTS customers (
    "Id" uuid PRIMARY KEY,
    "CustomerCode" varchar(20) NOT NULL UNIQUE,
    "FullName" varchar(150) NOT NULL,
    "MobileNumber" varchar(20) NOT NULL UNIQUE,
    "AlternateMobileNumber" varchar(20),
    "Email" varchar(180),
    "Address" varchar(300) NOT NULL,
    "City" varchar(100) NOT NULL,
    "State" varchar(100) NOT NULL,
    "Pincode" varchar(12) NOT NULL,
    "AadhaarRef" varchar(60) NOT NULL,
    "PanRef" varchar(60) NOT NULL,
    "AadhaarStatus" varchar(30) NOT NULL DEFAULT 'Pending',
    "PanStatus" varchar(30) NOT NULL DEFAULT 'Pending',
    "Status" varchar(30) NOT NULL DEFAULT 'Active',
    "AssignedStaffId" uuid REFERENCES staff("Id") ON DELETE SET NULL,
    "Notes" text,
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_customers_name ON customers("FullName");
CREATE INDEX IF NOT EXISTS ix_customers_status ON customers("Status");

CREATE TABLE IF NOT EXISTS customer_kyc (
    "Id" uuid PRIMARY KEY,
    "KycCode" varchar(30) NOT NULL UNIQUE,
    "CustomerId" uuid NOT NULL REFERENCES customers("Id") ON DELETE RESTRICT,
    "DocumentType" varchar(20) NOT NULL,
    "MaskedReference" varchar(60) NOT NULL,
    "EncryptedReference" varchar(500),
    "Status" varchar(30) NOT NULL DEFAULT 'Pending',
    "VerificationMethod" varchar(60) NOT NULL DEFAULT 'Not Verified',
    "VerificationReference" varchar(100),
    "VerificationDate" date,
    "ExpiryDate" date,
    "VerifiedByStaffId" uuid REFERENCES staff("Id") ON DELETE SET NULL,
    "Remarks" text,
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now(),
    UNIQUE ("CustomerId", "DocumentType")
);
CREATE INDEX IF NOT EXISTS ix_customer_kyc_status ON customer_kyc("Status");

CREATE TABLE IF NOT EXISTS cards (
    "Id" uuid PRIMARY KEY,
    "CardCode" varchar(20) NOT NULL UNIQUE,
    "CustomerId" uuid NOT NULL REFERENCES customers("Id") ON DELETE RESTRICT,
    "CardType" varchar(20) NOT NULL,
    "CardNetwork" varchar(30) NOT NULL,
    "BankName" varchar(120) NOT NULL,
    "CardLabel" varchar(150) NOT NULL,
    "MaskedCardNumber" varchar(32) NOT NULL,
    "LastFourDigits" varchar(4) NOT NULL,
    "ChargePercentage" numeric(5,2) NOT NULL CHECK ("ChargePercentage" >= 0 AND "ChargePercentage" <= 25),
    "EffectiveDate" date NOT NULL,
    "Status" varchar(20) NOT NULL DEFAULT 'Active',
    "AddedByStaffId" uuid NOT NULL REFERENCES staff("Id") ON DELETE RESTRICT,
    "Notes" text,
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_cards_customer ON cards("CustomerId");
CREATE INDEX IF NOT EXISTS ix_cards_last4 ON cards("LastFourDigits");

CREATE TABLE IF NOT EXISTS card_charge_history (
    "Id" uuid PRIMARY KEY,
    "CardId" uuid NOT NULL REFERENCES cards("Id") ON DELETE RESTRICT,
    "PreviousPercentage" numeric(5,2),
    "NewPercentage" numeric(5,2) NOT NULL,
    "EffectiveDate" date NOT NULL,
    "ChangedByStaffId" uuid NOT NULL REFERENCES staff("Id") ON DELETE RESTRICT,
    "Reason" varchar(300) NOT NULL,
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_card_charge_history_card_eff ON card_charge_history("CardId", "EffectiveDate");

CREATE TABLE IF NOT EXISTS bank_accounts (
    "Id" uuid PRIMARY KEY,
    "AccountCode" varchar(20) NOT NULL UNIQUE,
    "CustomerId" uuid NOT NULL REFERENCES customers("Id") ON DELETE RESTRICT,
    "BankName" varchar(120) NOT NULL,
    "AccountHolderName" varchar(150) NOT NULL,
    "MaskedAccountNumber" varchar(32) NOT NULL,
    "AccountType" varchar(20) NOT NULL,
    "IfscCode" varchar(20) NOT NULL,
    "Branch" varchar(150) NOT NULL,
    "Status" varchar(20) NOT NULL DEFAULT 'Active',
    "IsPrimary" boolean NOT NULL DEFAULT false,
    "CreatedByStaffId" uuid NOT NULL REFERENCES staff("Id") ON DELETE RESTRICT,
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_bank_accounts_customer ON bank_accounts("CustomerId");
CREATE INDEX IF NOT EXISTS ix_bank_accounts_ifsc ON bank_accounts("IfscCode");

CREATE TABLE IF NOT EXISTS transactions (
    "Id" uuid PRIMARY KEY,
    "TransactionCode" varchar(30) NOT NULL UNIQUE,
    "CustomerId" uuid NOT NULL REFERENCES customers("Id") ON DELETE RESTRICT,
    "CardId" uuid NOT NULL REFERENCES cards("Id") ON DELETE RESTRICT,
    "BankAccountId" uuid REFERENCES bank_accounts("Id") ON DELETE SET NULL,
    "OriginalAmount" numeric(18,2) NOT NULL CHECK ("OriginalAmount" > 0),
    "AppliedPercentage" numeric(5,2) NOT NULL CHECK ("AppliedPercentage" >= 0),
    "CalculatedCharges" numeric(18,2) NOT NULL CHECK ("CalculatedCharges" >= 0),
    "ActualTransferredAmount" numeric(18,2) NOT NULL CHECK ("ActualTransferredAmount" >= 0),
    "TransactionDate" date NOT NULL,
    "TransactionTime" time NOT NULL,
    "ExternalReference" varchar(120) NOT NULL UNIQUE,
    "IdempotencyKey" varchar(120),
    "Status" varchar(25) NOT NULL DEFAULT 'Recorded',
    "Remarks" text,
    "RecordedByStaffId" uuid NOT NULL REFERENCES staff("Id") ON DELETE RESTRICT,
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ix_transactions_idempotency ON transactions("IdempotencyKey") WHERE "IdempotencyKey" IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_transactions_customer ON transactions("CustomerId");
CREATE INDEX IF NOT EXISTS ix_transactions_card ON transactions("CardId");
CREATE INDEX IF NOT EXISTS ix_transactions_date ON transactions("TransactionDate");

CREATE TABLE IF NOT EXISTS customer_dues (
    "Id" uuid PRIMARY KEY,
    "DueCode" varchar(20) NOT NULL UNIQUE,
    "CustomerId" uuid NOT NULL REFERENCES customers("Id") ON DELETE RESTRICT,
    "ChargeDescription" varchar(300) NOT NULL,
    "RelatedTransactionRef" varchar(40),
    "TotalPayable" numeric(18,2) NOT NULL CHECK ("TotalPayable" > 0),
    "PaidAmount" numeric(18,2) NOT NULL DEFAULT 0 CHECK ("PaidAmount" >= 0),
    "OutstandingBalance" numeric(18,2) NOT NULL CHECK ("OutstandingBalance" >= 0),
    "DueDate" date NOT NULL,
    "Status" varchar(25) NOT NULL DEFAULT 'Pending',
    "CreatedByStaffId" uuid NOT NULL REFERENCES staff("Id") ON DELETE RESTRICT,
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_customer_dues_customer ON customer_dues("CustomerId");
CREATE INDEX IF NOT EXISTS ix_customer_dues_date ON customer_dues("DueDate");

CREATE TABLE IF NOT EXISTS payments (
    "Id" uuid PRIMARY KEY,
    "DueId" uuid NOT NULL REFERENCES customer_dues("Id") ON DELETE RESTRICT,
    "PaymentDate" date NOT NULL,
    "Amount" numeric(18,2) NOT NULL CHECK ("Amount" > 0),
    "Method" varchar(60) NOT NULL,
    "Reference" varchar(120) NOT NULL,
    "Notes" text,
    "RecordedByStaffId" uuid NOT NULL REFERENCES staff("Id") ON DELETE RESTRICT,
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_payments_due ON payments("DueId");

CREATE TABLE IF NOT EXISTS documents (
    "Id" uuid PRIMARY KEY,
    "CustomerId" uuid NOT NULL REFERENCES customers("Id") ON DELETE RESTRICT,
    "Title" varchar(200) NOT NULL,
    "Category" varchar(40) NOT NULL,
    "OriginalFileName" varchar(255) NOT NULL,
    "StoredFileName" varchar(120) NOT NULL UNIQUE,
    "ContentType" varchar(120) NOT NULL,
    "FileSizeBytes" bigint NOT NULL CHECK ("FileSizeBytes" > 0),
    "ReferenceNumber" varchar(80) NOT NULL,
    "IsArchived" boolean NOT NULL DEFAULT false,
    "UploadedByStaffId" uuid NOT NULL REFERENCES staff("Id") ON DELETE RESTRICT,
    "CreatedAt" timestamptz NOT NULL DEFAULT now(),
    "UpdatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_documents_customer ON documents("CustomerId");

CREATE TABLE IF NOT EXISTS audit_logs (
    "Id" uuid PRIMARY KEY,
    "StaffId" uuid,
    "StaffName" varchar(150) NOT NULL,
    "StaffRole" varchar(60) NOT NULL,
    "Action" varchar(50) NOT NULL,
    "Module" varchar(60) NOT NULL,
    "RecordReference" varchar(80) NOT NULL,
    "CustomerId" uuid,
    "PreviousValueJson" jsonb,
    "NewValueJson" jsonb,
    "Description" varchar(1000) NOT NULL,
    "IpAddress" varchar(64),
    "Timestamp" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_audit_logs_timestamp ON audit_logs("Timestamp" DESC);
CREATE INDEX IF NOT EXISTS ix_audit_logs_module ON audit_logs("Module");
CREATE INDEX IF NOT EXISTS ix_audit_logs_customer ON audit_logs("CustomerId");
