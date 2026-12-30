# Frontend–Backend Integration

The existing React 18 UI was preserved without redesign. All API integration lives in the centralized service layer:

- [src/services/apiClient.ts](./src/services/apiClient.ts) — Base URL, `Bearer` JWT header injection, single-flight refresh token rotation on `401`, automatic redirect to `/login` when refresh fails, `apiDownload()` helper for authenticated file/CSV downloads.
- [src/services/authService.ts](./src/services/authService.ts) — Calls `POST /api/auth/login` and `POST /api/auth/logout` when `VITE_USE_MOCK_API=false`. Stores access and refresh tokens cleanly.
- [src/services/fintrackService.ts](./src/services/fintrackService.ts) — Calls all live ASP.NET Core endpoints while preserving existing method signatures and TypeScript interfaces so zero UI pages require rewrites.
- [.env.example](./.env.example) — Documents `VITE_API_BASE_URL` and `VITE_USE_MOCK_API`.

## Switching Between Mock Mode and Live Backend

| Mode | `.env` setting | Behavior |
| --- | --- | --- |
| Live ASP.NET Core + PostgreSQL | `VITE_USE_MOCK_API=false` | All operations execute against `VITE_API_BASE_URL` with JWT auth |
| Offline UI Demo | `VITE_USE_MOCK_API=true` | In-memory seed dataset from `src/mock/seedData.ts` |

## Idempotency & Historical Integrity

- `fintrackService.createTransaction()` automatically attaches an `Idempotency-Key` header on `POST /api/transactions` to protect against accidental double submissions.
- Card charge percentage lookups call `GET /api/cards/lookup?q=...`, which logs a read audit event on the server.
