# Database Backup and Recovery — FinTrack

## Scripts Provided
- Backup: `backend/scripts/backup_postgres.ps1` (`pg_dump -F c` compressed custom format)
- Restore: `backend/scripts/restore_postgres.ps1` (`pg_restore --clean --if-exists`)

## Recommended Schedule & Retention
- **Daily automated backups** at 02:00 UTC via Windows Task Scheduler / cron.
- **Retention**: 7 daily, 4 weekly, 12 monthly encrypted archives.
- **Encryption & Storage**: Encrypt `.dump` files at rest (BitLocker / GPG / KMS) and replicate off-site outside web-accessible directories.
- **Verification**: Restore monthly into a separate `fintrack_staging` database and verify row counts on `customers`, `cards`, `card_charge_history`, `transactions`, `customer_dues`, and `audit_logs`.
