# Production Environment Variables (Vercel + Render + Neon)

> **Security Rule:** Never commit `.env` files or real credentials to GitHub. Configure secrets only in Render and Vercel dashboards.

## Render (Backend ASP.NET Core 8)
| Variable | Required | Value / Notes |
| --- | --- | --- |
| `ASPNETCORE_ENVIRONMENT` | Yes | `Production` |
| `ConnectionStrings__DefaultConnection` | Yes | Neon **pooled** connection string (`SSL Mode=Require`) |
| `Jwt__SecretKey` | Yes | Random secret, minimum 32 characters |
| `Jwt__Issuer` | Yes | `FinTrack.Api` |
| `Jwt__Audience` | Yes | `FinTrack.Web` |
| `Frontend__BaseUrl` | Yes | Exact Vercel production URL (e.g., `https://fintrack.vercel.app`) |
| `Database__AutoMigrate` | Yes | `false` |
| `Database__SeedDevelopmentData` | Yes | `false` |
| `DocumentStorage__LocalRootPath` | Yes | `/var/fintrack/private_uploads` (use S3/R2 for persistent docs across deploys) |
| `BootstrapAdmin__Email` | First boot only | Remove after first Super Admin login |
| `BootstrapAdmin__Username` | First boot only | Remove after first Super Admin login |
| `BootstrapAdmin__Password` | First boot only | Strong unique password; remove after first login |

## Vercel (Frontend React + Vite)
| Variable | Required | Value / Notes |
| --- | --- | --- |
| `VITE_USE_MOCK_API` | Yes | `false` |
| `VITE_API_BASE_URL` | Yes | `https://<your-render-service>.onrender.com/api` |
