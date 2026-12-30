# API Documentation

Base URL (Development): `https://localhost:7001/api`  
Interactive Swagger UI (Development only): `https://localhost:7001/swagger`  
Health Check: `GET /health`

All endpoints except `/api/auth/login`, `/api/auth/refresh`, and `/health` require `Authorization: Bearer <JWT>`.

| Method | Endpoint | Roles | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | Anonymous | Staff login returning JWT + refresh token |
| POST | `/api/auth/refresh` | Anonymous | Rotate refresh token and issue new JWT |
| POST | `/api/auth/logout` | Authenticated | Revoke refresh token and log sign-out |
| GET | `/api/auth/me` | Authenticated | Current authenticated staff profile |
| GET | `/api/dashboard/metrics` | Authenticated | Dashboard KPI summary |
| GET | `/api/customers` | Authenticated | Search/filter/sort/paginate customers |
| GET | `/api/customers/all` | Authenticated | Unpaginated customer selector list |
| GET | `/api/customers/check-mobile?mobile=` | Authenticated | Server-side duplicate mobile check |
| GET | `/api/customers/{id}` | Authenticated | Fetch customer by GUID or `FT-XXXX` |
| POST | `/api/customers` | Super Admin, Admin, Staff | Register customer + linked KYC rows |
| PUT | `/api/customers/{id}` | Super Admin, Admin, Staff | Update customer profile |
| GET | `/api/cards` | Authenticated | List cards with charge history |
| GET | `/api/cards/lookup?q=` | Authenticated | Fast Card Charge Lookup (writes audit log) |
| POST | `/api/cards` | Super Admin, Admin, Staff | Add card with initial % |
| POST | `/api/cards/{id}/charge-rate` | Super Admin, Admin | Update % (appends immutable history) |
| PATCH | `/api/cards/{id}/status` | Super Admin, Admin, Staff | Activate/deactivate card |
| GET | `/api/bank-accounts` | Authenticated | List masked bank accounts |
| POST | `/api/bank-accounts` | Super Admin, Admin, Staff | Add masked bank account |
| PATCH | `/api/bank-accounts/{id}/status` | Super Admin, Admin, Staff | Update bank account status |
| GET | `/api/transactions` | Authenticated | List/filter external transaction records |
| POST | `/api/transactions` | Super Admin, Admin, Staff, Accounts Staff | Record external txn (idempotency + unique ref) |
| PATCH | `/api/transactions/{id}/status` | Super Admin, Admin, Accounts Staff | Verify/dispute/cancel status with audit |
| GET | `/api/kyc` | Authenticated | List separate Aadhaar/PAN KYC records |
| PUT | `/api/kyc/{id}` | Super Admin, Admin, Staff | Update internal manual KYC status |
| GET | `/api/dues` | Authenticated | List dues & payment histories |
| POST | `/api/dues` | Super Admin, Admin, Staff, Accounts Staff | Create due record |
| POST | `/api/dues/{id}/payments` | Super Admin, Admin, Staff, Accounts Staff | Record partial/full payment (DB transaction) |
| GET | `/api/customers/{customerId}/documents` | Authenticated | List customer document metadata |
| POST | `/api/customers/{customerId}/documents` | Super Admin, Admin, Staff | Upload document (<=10 MB, PDF/images) |
| GET | `/api/documents/{id}/download` | Authenticated | Authorized stream download (logged) |
| PATCH | `/api/documents/{id}/archive` | Super Admin, Admin | Archive document |
| GET | `/api/reports/export/csv?type=` | Super Admin, Admin, Accounts Staff, Auditor | Export CSV (`customers`, `cards`, `dues`, `transactions`) |
| GET | `/api/staff` | Authenticated | List staff directory |
| POST | `/api/staff` | Super Admin | Create staff account (hashed password) |
| PATCH | `/api/staff/{id}/status` | Super Admin | Activate/deactivate staff |
| PATCH | `/api/staff/{id}/role` | Super Admin | Assign staff role |
| GET | `/api/audit-logs` | Super Admin, Admin, Auditor | Read-only immutable audit logs |
