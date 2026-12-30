# Environment Variables Guide

Use `.env.production.example` as the placeholder template. **Never commit `.env` files containing real secrets.**

## Backend Secrets (Server-Side Only)
| Variable | Required | Description |
| --- | --- | --- |
| `ASPNETCORE_ENVIRONMENT` | Yes | `Production` |
| `ConnectionStrings__DefaultConnection` | Yes | PostgreSQL URI with `SSL Mode=Require` |
| `Jwt__SecretKey` | Yes | Random secret, minimum 32 characters |
| `Jwt__Issuer` / `Jwt__Audience` | Yes | e.g., `FinTrack.Api` / `FinTrack.Web` |
| `Jwt__AccessTokenMinutes` | No | Default `15` in Production |
| `Cors__AllowedOrigins__0` | Yes | Exact frontend HTTPS origin (no trailing slash) |
| `DocumentStorage__LocalRootPath` | Yes | Private directory outside `wwwroot` |
| `BootstrapAdmin__*` | First boot only | Remove immediately after initial Super Admin login |

## Frontend Variables (Public — Bundled at Build Time)
| Variable | Required | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Yes | Public HTTPS API base URL (e.g., `https://api.example.com/api`) |
| `VITE_USE_MOCK_API` | Yes | Must be `false` in Production |
