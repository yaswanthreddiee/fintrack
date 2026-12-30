# Security Audit Report — FinTrack

## Controls Implemented
1. **Password Hashing**: PBKDF2 via `IPasswordHasher<Staff>` — zero plaintext passwords.
2. **JWT & Refresh Tokens**: HMAC-SHA256 JWTs + 64-byte random refresh tokens stored as SHA-256 hashes with rotation and revocation.
3. **Brute-Force Rate Limiting**: ASP.NET Core Fixed Window Rate Limiter (`10 req/min`) on `/api/auth/login` and `/api/auth/refresh`.
4. **Security Headers**: `SecurityHeadersMiddleware` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy`.
5. **RBAC & Self-Escalation Guard**: Server-side `[Authorize(Roles = ...)]` on all mutating/sensitive endpoints; Super Admins cannot demote or deactivate their own active account.
6. **Card & Bank Masking**: Validators reject full card numbers (`^\d{4}$` only); zero CVV/PIN/OTP fields anywhere.
7. **Private Document Storage**: UUID filenames outside `wwwroot`, 10 MB limit, allowlisted extensions (`.pdf`, `.jpg`, `.jpeg`, `.png`, `.webp`), path-traversal protection, authenticated download with audit logging.
8. **Secrets Management**: Zero hardcoded production passwords or JWT keys; configured via `dotnet user-secrets` or environment variables.
