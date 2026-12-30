# Render Backend Deployment — FinTrack (ASP.NET Core 8)

## Option 1: Render Blueprint (`render.yaml`)
1. Go to [https://dashboard.render.com/](https://dashboard.render.com/) → **New** → **Blueprint**.
2. Connect GitHub repository `yaswanthreddiee/fintrack` (`main` branch).
3. Render reads [render.yaml](./render.yaml) (`rootDir: backend`, `dockerfilePath: ./Dockerfile`, `healthCheckPath: /health`).
4. Enter the prompted secret values (`ConnectionStrings__DefaultConnection`, `Frontend__BaseUrl`, `BootstrapAdmin__*`).

## Option 2: Manual Docker Web Service
- **Runtime:** Docker
- **Branch:** `main`
- **Root Directory:** `backend`
- **Dockerfile Path:** `./Dockerfile`
- **Health Check Path:** `/health`
- **Port:** Render sets `PORT` automatically; `Program.cs` and `Dockerfile` bind `http://0.0.0.0:${PORT:-8080}`.

## Important Note on File Storage & Free Tier
- **Render Free Tier:** Spins down after 15 minutes of inactivity (cold start ~30–60s) and has an **ephemeral filesystem**.
- **Document Storage:** Uploaded files in `/var/fintrack/private_uploads` do not persist across Render free-tier redeploys/restarts. For persistent production documents, attach a Render Persistent Disk (paid) or implement an S3/Cloudflare R2 `IDocumentStorageService` provider before storing production KYC files.
