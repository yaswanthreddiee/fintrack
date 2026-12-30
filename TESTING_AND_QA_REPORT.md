# Testing and QA Report — FinTrack

## Executed Verification (Observed Results)
1. **Frontend TypeScript + Production Build (`npm run build`)**:
   - **Result**: **PASSED** (`tsc -b && vite build`, 2088 modules transformed, 0 errors, built in 6.30s).
2. **Frontend Unit & Service Integration Tests (`npm run test:frontend`)**:
   - **Result**: **PASSED** — **6 / 6 tests passed** (0 failed) via `esbuild` + `node --test`:
     - Exact 2-decimal `calculateCharge` tests (`10000 @ 1.5% = 150`, `95000 @ 1.95% = 1852.5`).
     - Card & bank account masking (`•••• •••• •••• 4582`, `XXXXXXXX4821`).
     - `authService` login, unknown user rejection, inactive staff rejection, logout.
     - Customer creation (`FT-XXXX`) + duplicate mobile rejection.
     - Card charge percentage update preserving history & leaving historical transaction `appliedPercentage` snapshot unchanged.
     - Dues partial & full payment exact balance calculation.

## Not Executed in This Environment (Blocked by Missing Local Runtimes)
- `dotnet build` / `dotnet test` (`backend/tests/FinTrack.Tests/DomainAndIntegrationTests.cs`): **.NET 8 SDK** is not installed on this machine.
- EF Core PostgreSQL migrations & live E2E Playwright/API tests: **PostgreSQL** and **.NET 8 SDK** are not installed on this machine.
