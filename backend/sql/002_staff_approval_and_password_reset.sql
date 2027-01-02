-- FinTrack PostgreSQL Migration 002:
-- Staff Registration Approval Workflow & Admin-Approved Password Reset System

ALTER TABLE staff
    ADD COLUMN IF NOT EXISTS approval_status varchar(30) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES staff("Id") ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS approved_at timestamptz,
    ADD COLUMN IF NOT EXISTS rejected_by uuid REFERENCES staff("Id") ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS rejected_at timestamptz,
    ADD COLUMN IF NOT EXISTS rejection_reason text;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_staff_approval_status'
    ) THEN
        ALTER TABLE staff
            ADD CONSTRAINT chk_staff_approval_status
            CHECK (approval_status IN ('PENDING_APPROVAL', 'ACTIVE', 'REJECTED', 'INACTIVE'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS ix_staff_approval_status ON staff(approval_status);

CREATE TABLE IF NOT EXISTS password_reset_requests (
    id uuid PRIMARY KEY,
    staff_id uuid NOT NULL REFERENCES staff("Id") ON DELETE CASCADE,
    username varchar(80) NOT NULL,
    request_status varchar(30) NOT NULL DEFAULT 'PENDING_APPROVAL'
        CHECK (request_status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'COMPLETED', 'EXPIRED')),
    requested_by_admin_id uuid REFERENCES staff("Id") ON DELETE SET NULL,
    reviewed_by uuid REFERENCES staff("Id") ON DELETE SET NULL,
    reviewed_at timestamptz,
    rejection_reason text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_password_reset_requests_staff ON password_reset_requests(staff_id);
CREATE INDEX IF NOT EXISTS ix_password_reset_requests_status ON password_reset_requests(request_status);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id uuid PRIMARY KEY,
    request_id uuid NOT NULL REFERENCES password_reset_requests(id) ON DELETE CASCADE,
    staff_id uuid NOT NULL REFERENCES staff("Id") ON DELETE CASCADE,
    token_hash varchar(128) NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_password_reset_tokens_staff ON password_reset_tokens(staff_id);
CREATE INDEX IF NOT EXISTS ix_password_reset_tokens_request ON password_reset_tokens(request_id);
