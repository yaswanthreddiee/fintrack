# API Integration Plan (ASP.NET Core Web API + EF Core + PostgreSQL)

Phase 1 implements the complete frontend against an in-memory mock service layer. When the ASP.NET Core Web API is implemented in the next phase, only `src/services/authService.ts` and `src/services/fintrackService.ts` need to switch from in-memory operations to `apiRequest()` in `src/services/apiClient.ts`.

## Environment Configuration

Create a `.env` file when connecting to the backend:

```env
VITE_API_BASE_URL=https://localhost:7001/api
VITE_USE_MOCK_API=false
```

## Planned REST Endpoints Mapping

| Module | Method | Endpoint | Frontend Service Method |
| --- | --- | --- | --- |
| Auth | POST | `/api/auth/login` | `authService.login()` |
| Auth | POST | `/api/auth/logout` | `authService.logout()` |
| Dashboard | GET | `/api/dashboard/metrics` | `fintrackService.getDashboardMetrics()` |
| Customers | GET | `/api/customers?search=&kycStatus=&status=&sortBy=&sortDir=&page=&pageSize=` | `fintrackService.getCustomers()` |
| Customers | GET | `/api/customers/{id}` | `fintrackService.getCustomerById()` |
| Customers | GET | `/api/customers/check-mobile?mobile=` | `fintrackService.checkDuplicateMobile()` |
| Customers | POST | `/api/customers` | `fintrackService.createCustomer()` |
| Customers | PUT | `/api/customers/{id}` | `fintrackService.updateCustomer()` |
| Cards | GET | `/api/cards?customerId=&search=&cardType=&status=` | `fintrackService.getCards()` |
| Cards | POST | `/api/cards` | `fintrackService.createCard()` |
| Cards | POST | `/api/cards/{id}/charge-rate` | `fintrackService.updateCardCharge()` |
| Cards | PATCH | `/api/cards/{id}/status` | `fintrackService.toggleCardStatus()` |
| Bank Accounts | GET | `/api/bank-accounts?customerId=&search=&status=` | `fintrackService.getBankAccounts()` |
| Bank Accounts | POST | `/api/bank-accounts` | `fintrackService.createBankAccount()` |
| Transactions | GET | `/api/transactions?customerId=&search=&status=&dateFrom=&dateTo=` | `fintrackService.getTransactions()` |
| Transactions | POST | `/api/transactions` | `fintrackService.createTransaction()` |
| Transactions | PATCH | `/api/transactions/{id}/status` | `fintrackService.updateTransactionStatus()` |
| KYC | GET | `/api/kyc?customerId=&status=&documentType=&search=` | `fintrackService.getKycRecords()` |
| KYC | PUT | `/api/kyc/{id}` | `fintrackService.updateKycStatus()` |
| Dues | GET | `/api/dues?customerId=&status=&search=` | `fintrackService.getDues()` |
| Dues | POST | `/api/dues` | `fintrackService.createDue()` |
| Dues | POST | `/api/dues/{id}/payments` | `fintrackService.recordDuePayment()` |
| Documents | GET | `/api/customers/{id}/documents` | `fintrackService.getCustomerDocuments()` |
| Staff | GET | `/api/staff` | `fintrackService.getStaff()` |
| Staff | POST | `/api/staff` | `fintrackService.createStaff()` |
| Staff | PATCH | `/api/staff/{id}/status` | `fintrackService.updateStaffStatus()` |
| Staff | PATCH | `/api/staff/{id}/role` | `fintrackService.updateStaffRole()` |
| Audit Logs | GET | `/api/audit-logs?customerId=&module=&action=&search=` | `fintrackService.getAuditLogs()` |
