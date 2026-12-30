# Neon PostgreSQL Setup — FinTrack

1. Sign in at [https://neon.com/](https://neon.com/).
2. Create a project:
   - **Project name:** `FinTrack-Production`
   - **Database name:** `fintrack`
   - **PostgreSQL version:** `16` (compatible with EF Core 8 / `Npgsql.EntityFrameworkCore.PostgreSQL` 8.0.11)
   - **Region:** Choose the region closest to your Render service (e.g., `US East` or `Singapore`).
3. Obtain both connection strings from the Neon Console (keep private):
   - **Pooled connection string** (hostname includes `-pooler`): Use for `ConnectionStrings__DefaultConnection` in Render.
   - **Direct connection string**: Use for schema initialization and `pg_dump` backups.
4. Ensure Npgsql SSL parameters are included:
   `Host=<endpoint>;Port=5432;Database=fintrack;Username=<user>;Password=<password>;SSL Mode=Require`
5. Apply the production schema (zero demo customer records):
   ```powershell
   psql "<NEON_DIRECT_CONNECTION_STRING>" -f backend/sql/001_initial_schema.sql
   ```
6. Verify all 15 tables exist (`\dt` in `psql`).
