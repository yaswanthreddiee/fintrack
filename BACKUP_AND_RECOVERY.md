# Backup and Recovery — FinTrack (Neon PostgreSQL)

## Neon Built-In Recovery
- **Free Plan:** Point-in-time recovery / branch history (limited retention window per Neon's current free tier, typically 24 hours / 7 days depending on plan).
- **Paid Plans:** Extended PITR history and higher compute/storage quotas.

## Manual & Scheduled Logical Backups
Use the provided PowerShell scripts with Neon's **direct** (non-pooled) connection string:
- Backup: `backend/scripts/backup_postgres.ps1` (`pg_dump -F c`)
- Restore (test/staging only): `backend/scripts/restore_postgres.ps1` (`pg_restore --clean --if-exists`)

```powershell
pg_dump "<NEON_DIRECT_CONNECTION_STRING>" -F c -b -v -f fintrack_backup.dump
```
Never run destructive restore commands against the live production database without stopping writes and taking a fresh snapshot first.
