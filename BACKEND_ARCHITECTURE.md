# Backend Architecture

The FinTrack backend is implemented inside `backend/` using **ASP.NET Core 8 Web API**, **C#**, **Entity Framework Core 8**, and **PostgreSQL** (`Npgsql`).

## Solution Layout

```text
backend/
├── FinTrack.sln
├── sql/
│   └── 001_initial_schema.sql          # Explicit PostgreSQL DDL mirroring EF Core
├── src/
│   ├── FinTrack.Domain/
│   │   ├── Entities/Entities.cs        # 13+ relational entities (decimal financial types)
│   │   └── Enums/Enums.cs              # Roles, statuses, permission codes
│   ├── FinTrack.Application/
│   │   ├── Common/AppExceptions.cs     # Typed exceptions, PaginatedResult, FinancialMath
│   │   ├── DTOs/Dtos.cs                # Request/Response records aligned to src/types/index.ts
│   │   └── Validators/Validators.cs    # FluentValidation rules
│   ├── FinTrack.Infrastructure/
│   │   ├── Persistence/
│   │   │   ├── FinTrackDbContext.cs    # EF Core PostgreSQL mappings, indexes, precision
│   │   │   └── DbInitializer.cs        # Role/permission seeding & env-based Super Admin bootstrap
│   │   ├── Security/JwtTokenService.cs # JWT generation, refresh token hashing
│   │   └── Storage/LocalDocumentStorageService.cs # Private file storage outside wwwroot
│   └── FinTrack.Api/
│       ├── Program.cs                  # DI, JWT, CORS, Serilog, Swagger, health endpoint
│       ├── Middleware/ExceptionHandlingMiddleware.cs
│       ├── Security/CurrentUserAccessor.cs # Server-side claims + AuditHelper
│       └── Controllers/
│           ├── AuthController.cs
│           ├── CustomersController.cs
│           ├── CardsController.cs
│           ├── DashboardAndBankControllers.cs
│           ├── TransactionsAndKycControllers.cs
│           ├── DuesDocumentsReportsControllers.cs
│           └── AdminControllers.cs
└── tests/
    └── FinTrack.Tests/
        └── DomainAndIntegrationTests.cs
```

## Key Design Decisions

- **No financial execution**: Only records externally performed transactions and manual payments.
- **Exact decimal math**: `decimal` in C# and `numeric(18,2)` / `numeric(5,2)` in PostgreSQL.
- **Immutable history**: `card_charge_history` never overwrites past rates; `transactions.AppliedPercentage` stores a permanent snapshot.
- **Append-only audit logs**: No `PUT`/`DELETE` endpoints exist for `audit_logs`.
- **Private document storage**: Uploaded files are saved under a UUID filename outside publicly served directories.
