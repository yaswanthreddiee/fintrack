# Production Security Checklist

- [ ] `VITE_USE_MOCK_API=false` in production build (hides demo login autofill & banner).
- [ ] `ASPNETCORE_ENVIRONMENT=Production` (disables Swagger & dev auto-seed).
- [ ] `Jwt__SecretKey` >= 32 random bytes stored in secret manager / env vars.
- [ ] `BOOTSTRAP_ADMIN_*` variables removed after initial Super Admin login.
- [ ] Dedicated PostgreSQL app user (`fintrack_app`) with no `DELETE` on financial tables.
- [ ] HTTPS enforced everywhere; `Cors__AllowedOrigins__0` set to exact frontend origin.
- [ ] Auth rate limiter active (`10 req/min` on `/api/auth/login` & `/refresh`).
- [ ] `SecurityHeadersMiddleware` & Nginx security headers enabled.
- [ ] Private document storage outside public web root; no unrestricted URLs.
- [ ] Zero CVV, PIN, OTP, or unmasked card/account numbers anywhere.
- [ ] Automated encrypted backups configured and restore-tested on staging.
