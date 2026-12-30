# Database Migrations

## Option 1: EF Core Migrations (Recommended)

Once .NET 8 SDK and PostgreSQL are installed:

```powershell
cd backend\src\FinTrack.Api

# Generate initial migration from FinTrackDbContext
dotnet ef migrations add InitialCreate --project ..\FinTrack.Infrastructure --startup-project .

# Apply migration to PostgreSQL
dotnet ef database update --project ..\FinTrack.Infrastructure --startup-project .
```

## Option 2: Direct PostgreSQL DDL Script

A standalone SQL schema mirroring `FinTrackDbContext` 1:1 is provided at:

- [backend/sql/001_initial_schema.sql](./backend/sql/001_initial_schema.sql)

```powershell
psql -U postgres -d fintrack_dev -f backend/sql/001_initial_schema.sql
```

## Seeding

On startup, `DbInitializer.InitializeAsync()` runs automatically:
1. Seeds all 5 roles and 20 permission codes idempotently.
2. Creates the initial Super Admin account **only** if `staff` is empty and `BootstrapAdmin:Email` + `BootstrapAdmin:Password` are supplied via environment variables or user-secrets.
3. In `Development` when `Database:SeedDevelopmentData=true` and `customers` is empty, seeds a minimal fictional dev dataset (including `FT-1001` Ravi Kumar with Debit `4582` @ `1.5%`, Credit `9012` @ `2.0%`, and Debit `7831` @ `1.8%`).
