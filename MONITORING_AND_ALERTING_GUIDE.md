# Monitoring and Alerting Guide

## Health Endpoint
- `GET /health` checks live API status **and** PostgreSQL connectivity (`CanConnectAsync`).
- Expected healthy response: `{ "status": "healthy", "database": "connected", "service": "FinTrack.Api" }`.

## Logging
- Structured console logging via Serilog (`UseSerilogRequestLogging()`).
- Sensitive customer numbers, passwords, JWTs, CVV/PIN/OTP are never logged.

## Recommended Alerts
1. `/health` non-200 or `database: "unreachable"` for > 2 minutes.
2. HTTP `5xx` error rate > 1% over 5 minutes.
3. Repeated HTTP `401` / `429` spikes on `/api/auth/login` (brute-force signal).
4. Backup job failure or disk usage > 80% on `/var/fintrack/private_uploads`.
