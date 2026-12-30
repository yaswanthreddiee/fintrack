# Production Architecture — FinTrack

```text
Browser (HTTPS)
   │
   ▼
Frontend Host (React 18 + Vite dist/ — Vercel / Netlify / Cloudflare Pages / Nginx)
   │  HTTPS REST API + JWT Bearer
   ▼
Backend Host (ASP.NET Core 8 Container — Railway / Render / Azure App Service / Fly.io)
   │  TLS (SSL Mode=Require)
   ├──► Managed PostgreSQL 16 (Neon / Supabase / Render / Azure DB / RDS)
   └──► Private Document Storage (Persistent Volume → S3 / Azure Blob / R2)
```

## Hosting Options Comparison (Approve Before Provisioning)

| Layer | Free / Starter Option | Production Paid Option | Notes |
| --- | --- | --- | --- |
| **Frontend** | Vercel Hobby / Cloudflare Pages / Netlify | Vercel Pro / Cloudflare Pro | SPA fallback configured in `vercel.json` & `nginx.conf` |
| **Backend (.NET 8)** | Render Free (sleeps) / Fly.io starter | Railway / Render Starter / Azure App Service B1 (~$7–$15/mo) | Uses `backend/Dockerfile` (`ASPNETCORE_URLS=http://+:8080`) |
| **PostgreSQL 16** | Neon / Supabase free tier (size/sleep limits) | Managed Postgres w/ automated backups (~$10–$25/mo) | Enable SSL + least-privilege app user |
| **Document Storage** | Local encrypted volume (single instance) | Cloudflare R2 / AWS S3 / Azure Blob (~$1–$5/mo) | Private bucket only — never public URLs |
| **Domain & DNS** | Provider-assigned HTTPS URL | Custom domain (~$10–$15/yr) | e.g., `app.example.com` & `api.example.com` |

*Pricing estimates are indicative; verify current provider pricing before provisioning any paid resources.*
