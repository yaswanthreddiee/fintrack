# Backup and Recovery Guide

## Targets
- **RPO (Recovery Point Objective)**: 24 hours (or 5–15 min with managed PostgreSQL PITR).
- **RTO (Recovery Time Objective)**: 1 hour.

## Automated Scripts
- Backup: `backend/scripts/backup_postgres.ps1` (`pg_dump -F c`)
- Restore: `backend/scripts/restore_postgres.ps1` (`pg_restore --clean --if-exists`)

## Schedule & Retention
- Daily backups at 02:00 UTC; retain 7 daily, 4 weekly, 12 monthly encrypted archives off-site.
- Always test restoration on a **separate staging/test database** — never run destructive restores against live production data.
- Status note: Automated backups are **documented and scripted**, not yet active until PostgreSQL hosting is provisioned.
