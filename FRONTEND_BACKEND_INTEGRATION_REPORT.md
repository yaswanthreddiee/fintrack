# Frontend–Backend Integration Report

- **Service Abstraction**: All 15 UI pages communicate exclusively through `src/services/authService.ts`, `src/services/fintrackService.ts`, and `src/services/apiClient.ts`.
- **Token Management**: `apiClient.ts` injects `Authorization: Bearer <token>`, performs single-flight refresh token rotation via `POST /api/auth/refresh` on `401`, and redirects to `/login` when refresh fails.
- **Production Auth Guard**: `LoginPage.tsx` and `TopNavbar.tsx` dynamically inspect `API_CONFIG.useMockApi`. When `VITE_USE_MOCK_API=false`, demo autofill credentials and demo banners are hidden.
- **Completed Integrations**:
  - Customers (paginated directory, duplicate mobile check, create/edit)
  - Card Charge Lookup & Card Rate History
  - Bank Accounts (create, list, activate/deactivate)
  - External Transaction Recording (`Idempotency-Key` header)
  - KYC Management, Dues & Payments
  - Documents (upload multipart `FormData`, authorized blob download, archive)
  - Reports (CSV & PDF backend download endpoints)
