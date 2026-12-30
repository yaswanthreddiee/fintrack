# Environment Setup

## Prerequisites

1. **.NET 8 SDK** (`https://dotnet.microsoft.com/download/dotnet/8.0`)
2. **PostgreSQL 15+** (`https://www.postgresql.org/download/`)
3. **Node.js 20+ / npm 10+** (already installed: Node v22.16.0, npm 10.9.2)

## Backend Setup (`backend/`)

```powershell
cd backend
dotnet restore

# Configure secrets safely (never commit to git)
cd src\FinTrack.Api
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Port=5432;Database=fintrack_dev;Username=postgres;Password=YOUR_PASSWORD"
dotnet user-secrets set "Jwt:SecretKey" "REPLACE_WITH_A_RANDOM_SECRET_AT_LEAST_32_CHARACTERS_LONG"
dotnet user-secrets set "BootstrapAdmin:Email" "arvind.menon@fintrack.internal"
dotnet user-secrets set "BootstrapAdmin:Username" "arvind.admin"
dotnet user-secrets set "BootstrapAdmin:Password" "YOUR_STRONG_DEV_PASSWORD"

# Create initial migration and apply to PostgreSQL
dotnet ef migrations add InitialCreate --project ..\FinTrack.Infrastructure --startup-project .
dotnet ef database update --project ..\FinTrack.Infrastructure --startup-project .

# Run the API (Swagger available at https://localhost:7001/swagger)
dotnet run
```

## Frontend Setup (workspace root)

```powershell
copy .env.example .env
# Ensure .env contains:
# VITE_API_BASE_URL=https://localhost:7001/api
# VITE_USE_MOCK_API=false

npm install
npm run dev
```

To run the frontend offline without PostgreSQL/.NET, set `VITE_USE_MOCK_API=true` in `.env`.
