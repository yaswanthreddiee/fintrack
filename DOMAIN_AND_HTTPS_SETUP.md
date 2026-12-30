# Domain and HTTPS Setup

## Placeholder Subdomain Architecture
- Frontend: `app.example.com`
- Backend API: `api.example.com`

## DNS Records
- `app` → CNAME to frontend hosting provider target
- `api` → CNAME or A record to backend hosting provider target

## HTTPS & CORS Checklist
1. Enable automatic TLS certificate provisioning & renewal (Let's Encrypt / platform managed TLS).
2. Enforce HTTP → HTTPS redirect at the reverse proxy / CDN.
3. Set `Cors__AllowedOrigins__0=https://app.example.com` on the backend.
4. Set `VITE_API_BASE_URL=https://api.example.com/api` on the frontend and trigger a fresh build.
5. If no custom domain is owned yet, use the provider-assigned `https://` URLs and update both env variables later.
