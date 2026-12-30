# CI/CD Deployment Guide

Workflow file: `.github/workflows/ci-cd.yml`

## Pipeline Stages (on push / PR to `main`)
1. **Frontend CI**: Node 22 → `npm ci` → `npm run typecheck` → `npm run test:frontend` → `npm run build` (`VITE_USE_MOCK_API=false`) → uploads `fintrack-frontend-dist`.
2. **Backend CI**: .NET 8 → `dotnet restore` → `dotnet build -c Release` → `dotnet test -c Release` → `dotnet publish` → uploads `fintrack-backend-publish`.

## Rollback Procedure
- **Frontend**: Redeploy previous build artifact / instant rollback in Vercel or Cloudflare Pages.
- **Backend**: Redeploy previous container image tag.
- **Database**: Prefer forward-fix migrations; only restore from backup (`restore_postgres.ps1`) with explicit approval after stopping writes.
