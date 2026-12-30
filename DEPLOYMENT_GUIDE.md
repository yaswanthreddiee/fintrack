# FinTrack Production Deployment Guide (Vercel + Render + Neon PostgreSQL)

## Architecture
- **Frontend:** React 18 + TypeScript + Vite 6 on **Vercel**
- **Backend:** ASP.NET Core 8 Web API (Docker) on **Render**
- **Database:** **Neon PostgreSQL** (`FinTrack-Production` / `fintrack`)
- **Source Control:** GitHub (`https://github.com/yaswanthreddiee/fintrack.git`, `main` branch)

## Deployment Sequence
1. **Neon PostgreSQL** (`NEON_DATABASE_SETUP.md`):
   - Create project `FinTrack-Production` and database `fintrack`.
   - Apply `backend/sql/001_initial_schema.sql` using the **direct** connection string.
2. **Render Backend** (`RENDER_BACKEND_DEPLOYMENT.md`):
   - Connect `yaswanthreddiee/fintrack` (`main`) using `render.yaml` or Docker Web Service (`rootDir: backend`, `dockerfilePath: ./Dockerfile`).
   - Set environment variables (`ConnectionStrings__DefaultConnection` with Neon **pooled** string, `Jwt__SecretKey`, `BootstrapAdmin__*`).
   - Verify `https://<your-render-app>.onrender.com/health` returns `200 OK` with `"database": "connected"`.
3. **Vercel Frontend** (`VERCEL_DEPLOYMENT.md`):
   - Connect `yaswanthreddiee/fintrack` (`main`, root directory `.`, build command `npm run build`, output `dist`).
   - Set `VITE_USE_MOCK_API=false` and `VITE_API_BASE_URL=https://<your-render-app>.onrender.com/api`.
4. **CORS & Initial Admin**:
   - Set `Frontend__BaseUrl=https://<your-vercel-app>.vercel.app` in Render.
   - Sign in as the bootstrapped Super Admin, verify permissions, and remove `BootstrapAdmin__*` env vars from Render.
