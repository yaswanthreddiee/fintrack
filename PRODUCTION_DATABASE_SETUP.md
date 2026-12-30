# Production Database Setup — PostgreSQL

## 1. Create Database & Least-Privilege App User
Never connect the running API as the `postgres` superuser.

```sql
CREATE DATABASE fintrack_prod;
CREATE USER fintrack_app WITH PASSWORD '<STRONG_PASSWORD>';
GRANT CONNECT ON DATABASE fintrack_prod TO fintrack_app;

\c fintrack_prod
GRANT USAGE ON SCHEMA public TO fintrack_app;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO fintrack_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fintrack_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE ON TABLES TO fintrack_app;
```
Note: `DELETE` is intentionally omitted for financial tables (`ON DELETE RESTRICT` + immutable `audit_logs`).

## 2. Apply Schema Safely
1. Take a pre-migration backup (`backend/scripts/backup_postgres.ps1`).
2. Apply schema via EF Core migrations (`dotnet ef database update`) **or** direct SQL:
   ```bash
   psql -h <DB_HOST> -U <MIGRATION_USER> -d fintrack_prod -f backend/sql/001_initial_schema.sql
   ```
3. Verify `Database:AutoMigrate=false` and `Database:SeedDevelopmentData=false` in `appsettings.Production.json`.
