# Performance Report — FinTrack

## Measured Frontend Bundle Optimization (Vite Production Build)
- **Before (Master Prompt 01/02)**: Single monolithic JS bundle `index.js` = **981.63 kB** (`261.10 kB` gzip) with Vite chunk size warning.
- **After (Master Prompt 03)**: Implemented `React.lazy` + `Suspense` route-level code splitting in `src/App.tsx` and vendor chunking (`react-vendor`, `query-vendor`, `charts-vendor`) in `vite.config.ts`:
  - Main entry `index.js`: **110.80 kB** (`26.81 kB` gzip) — **88.7% reduction** in initial JS payload.
  - `charts-vendor.js` (`395.85 kB` / `108.86 kB` gzip) loads only when visiting Dashboard.
  - Individual pages (`LoginPage` 8.05 kB, `CardChargeLookupPage` 11.13 kB, `TransactionsPage` 12.58 kB, etc.) load on demand with **0 Vite chunk warnings**.

## Backend Query & Scalability Optimizations
- Server-side search, filtering, sorting, and pagination on `GET /api/customers`.
- Targeted PostgreSQL indexes on `CustomerCode`, `MobileNumber`, `FullName`, `CardCode`, `LastFourDigits`, `TransactionDate`, `ExternalReference`, and `AuditLogs.Timestamp DESC`.
- Asynchronous EF Core operations (`ToListAsync`, `FirstOrDefaultAsync`, `CountAsync`) throughout all controllers.
