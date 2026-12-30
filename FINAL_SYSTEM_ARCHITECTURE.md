# Final System Architecture — FinTrack

FinTrack is an internal, **staff-only** financial customer record management platform. It records customer profiles, card charge percentages, masked bank accounts, manual KYC statuses, external transaction records, customer dues/payments, private documents, and immutable audit logs.

> **Scope Boundary:** FinTrack never executes money transfers, automatic bank debits, payment gateway transactions, customer logins, or DigiLocker API calls.

## High-Level Architecture

- **Frontend (`src/`)**: React 18, TypeScript, Vite 6, Tailwind CSS 3.4, React Router 6 (route-level `React.lazy` code splitting), TanStack Query 5, React Hook Form + Zod, Lucide React, Recharts.
- **Backend (`backend/`)**: ASP.NET Core 8 Web API, C#, Entity Framework Core 8, PostgreSQL (`Npgsql`), FluentValidation, Serilog, Swagger/OpenAPI.
- **Authentication & RBAC**: PBKDF2 password hashing (`PasswordHasher<Staff>`), HMAC-SHA256 JWT access tokens, SHA-256 hashed rotating refresh tokens, server-enforced roles (`Super Admin`, `Admin`, `Staff`, `Accounts Staff`, `Auditor`).
- **Storage**: Private local file storage (`LocalDocumentStorageService`) outside `wwwroot` and public frontend assets, with `IDocumentStorageService` abstraction for future cloud object storage.
