# Security

- **Zero sensitive card data**: CVV, PIN, OTP, and full card numbers are rejected by validators (`LastFourDigits` regex `^\d{4}$`) and have no database columns.
- **Data masking**: Card numbers (`•••• •••• •••• 4582`) and bank accounts (`XXXXXXXX4821`) are masked across DB, API, and UI.
- **No hardcoded secrets**: `Jwt:SecretKey`, PostgreSQL connection strings, and bootstrap admin credentials must come from environment variables or `dotnet user-secrets`.
- **Private file storage**: Uploaded documents are stored under UUID filenames outside `wwwroot` and served exclusively via authenticated `/api/documents/{id}/download` with path-traversal protection and audit logging.
- **Financial integrity**:
  - `decimal` / PostgreSQL `numeric` everywhere — never `float`/`double`.
  - Duplicate transaction prevention via unique `ExternalReference` and optional `Idempotency-Key`.
  - Atomic DB transactions when recording due payments.
  - `ON DELETE RESTRICT` on all financial relations.
  - Append-only `audit_logs` with no edit/delete endpoints.
- **Manual KYC honesty**: Manual internal KYC review statuses are explicitly labeled and never presented as official government verification.
