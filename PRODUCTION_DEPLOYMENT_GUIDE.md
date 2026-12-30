# Production Deployment Guide — FinTrack

## Option A: Containerized Full-Stack (`docker-compose.yml`)
1. Copy `.env.production.example` to `.env` and fill in strong, unique values.
2. Start PostgreSQL, ASP.NET Core 8 API, and Nginx frontend:
   ```bash
   docker compose up -d --build
   ```
3. Verify health check:
   ```bash
   curl https://<API_HOST>/health
   # Expected: { "status": "healthy", "database": "connected", ... }
   ```
4. Sign in with the bootstrapped Super Admin account, create real staff accounts, then **remove `BOOTSTRAP_ADMIN_*` environment variables**.

## Option B: Split Cloud Deployment (Recommended)
1. **Database**: Provision managed PostgreSQL 16, create restricted app user, apply `backend/sql/001_initial_schema.sql` (or EF Core migrations).
2. **Backend**: Deploy `backend/Dockerfile` to your .NET host with secrets configured via platform environment variables (`ASPNETCORE_ENVIRONMENT=Production`, `ConnectionStrings__DefaultConnection`, `Jwt__SecretKey`, `Cors__AllowedOrigins__0`, `DocumentStorage__LocalRootPath`).
3. **Frontend**: Deploy repository root to Vercel/Cloudflare Pages (`vercel.json` handles SPA rewrites) with:
   - `VITE_USE_MOCK_API=false`
   - `VITE_API_BASE_URL=https://<API_DOMAIN>/api`
4. **Verify**: Check login, customer lookup, card rate history, transaction recording, KYC, documents, reports (CSV/PDF), and audit logs.
