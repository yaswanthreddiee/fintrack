# Testing Report — Master Prompt 02

## Environment Status

| Tool | Status | Notes |
| --- | --- | --- |
| Node.js / npm | Available | v22.16.0 / 10.9.2 |
| .NET 8 SDK (`dotnet`) | **Not installed** | Backend cannot be compiled or executed in this environment yet |
| PostgreSQL (`psql`) | **Not installed** | Live migrations and PostgreSQL connection cannot be run here yet |
| Docker | **Not installed** | No container runtime available here |

## Automated Tests Written (`backend/tests/FinTrack.Tests/DomainAndIntegrationTests.cs`)

- Exact `decimal` charge calculation tests (`FinancialMath.CalculateCharge`)
- Card and bank account masking tests (last 4 digits only)
- Immutable `CardChargeHistory` preservation + unchanged historical transaction snapshot (`1.50%` stays `1.50%` after card rate changes to `2.00%`)
- Partial and full due payment balance calculation tests
- `PasswordHasher<Staff>` verification (rejects wrong password)
- FluentValidation guards (rejects full 16-digit card numbers and negative transaction amounts)

## Commands to Run After Installing .NET 8 SDK & PostgreSQL

```powershell
# 1. Build backend solution
cd backend
dotnet build

# 2. Run automated xUnit test suite
dotnet test

# 3. Verify frontend production build
cd ..
npm run build
```

## Actual Verification Performed in This Session

- **Frontend build (`npm run build`)**: Executed below after updating `apiClient.ts`, `authService.ts`, and `fintrackService.ts`.
- **Backend build (`dotnet build`) / `dotnet test` / PostgreSQL migrations**: **Not executed** because .NET SDK and PostgreSQL are not installed on this machine. No claim is made that live backend execution has been verified yet.
