# Complete API Documentation — FinTrack

Base URL: `https://localhost:7001/api` (Development Swagger: `/swagger`, Health: `GET /health`)

## Endpoints Summary
- **Auth**: `POST /api/auth/login` (rate-limited), `POST /api/auth/refresh` (rate-limited), `POST /api/auth/logout`, `GET /api/auth/me`
- **Dashboard**: `GET /api/dashboard/metrics`
- **Customers**: `GET /api/customers` (paginated/filtered/sorted), `GET /api/customers/all`, `GET /api/customers/check-mobile`, `GET /api/customers/{id}`, `POST /api/customers`, `PUT /api/customers/{id}`
- **Cards & Lookup**: `GET /api/cards`, `GET /api/cards/lookup?q=`, `POST /api/cards`, `PUT /api/cards/{id}`, `POST /api/cards/{id}/charge-rate` (immutable history + overlap guard), `PATCH /api/cards/{id}/status`
- **Bank Accounts**: `GET /api/bank-accounts`, `POST /api/bank-accounts`, `PUT /api/bank-accounts/{id}`, `PATCH /api/bank-accounts/{id}/status`
- **Transactions**: `GET /api/transactions`, `POST /api/transactions` (idempotency + unique `ExternalReference` + decimal charge snapshot), `PATCH /api/transactions/{id}/status`
- **KYC**: `GET /api/kyc`, `PUT /api/kyc/{id}`
- **Dues & Payments**: `GET /api/dues`, `POST /api/dues`, `PUT /api/dues/{id}`, `POST /api/dues/{id}/payments` (DB transaction)
- **Documents**: `GET /api/customers/{customerId}/documents`, `POST /api/customers/{customerId}/documents`, `GET /api/documents/{id}/download`, `PATCH /api/documents/{id}/archive`
- **Reports**: `GET /api/reports/export/csv?type=&dateFrom=&dateTo=`, `GET /api/reports/export/pdf?type=&dateFrom=&dateTo=`
- **Admin**: `GET /api/staff`, `POST /api/staff`, `PATCH /api/staff/{id}/status`, `PATCH /api/staff/{id}/role`, `GET /api/audit-logs`
