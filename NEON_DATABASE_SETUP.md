# Neon PostgreSQL Setup — FinTrack

1. Go to [https://neon.com/](https://neon.com/) and sign up / sign in.
2. Create a new project:
   - **Project name:** `FinTrack`
   - **Database name:** `fintrack`
   - **Region:** Closest to your AWS ECS region (e.g., `AWS ap-southeast-1` / Mumbai when available).
   - **PostgreSQL version:** `16` (compatible with EF Core 8 / Npgsql 8).
3. Copy **both** connection strings from the Neon dashboard (keep private — never commit to GitHub):
   - **Pooled connection string** (contains `-pooler`): use for `ConnectionStrings__DefaultConnection` in AWS ECS.
   - **Direct connection string**: use for schema migrations (`psql` or `dotnet ef database update`).
4. Ensure `SSL Mode=Require` is present on both strings (Npgsql format):
   `Host=<endpoint>;Port=5432;Database=fintrack;Username=<role>;Password=<password>;SSL Mode=Require;Trust Server Certificate=true`
5. Apply the clean production schema (zero demo customer records):
   ```powershell
   psql "<DIRECT_CONNECTION_STRING>" -f backend/sql/001_initial_schema.sql
   ```
6. Verify tables created: `\dt` should list all 15 FinTrack tables (`roles`, `permissions`, `staff`, `customers`, `cards`, `card_charge_history`, `transactions`, `customer_dues`, `payments`, `customer_kyc`, `bank_accounts`, `documents`, `audit_logs`, `role_permissions`, `refresh_tokens`).
