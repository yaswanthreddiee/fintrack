# AWS ECS Express Mode Backend Deployment — FinTrack

> **Note:** AWS App Runner is avoided for new customers; deploy the ASP.NET Core 8 API container using **AWS ECS Express Mode** (or standard ECS Fargate behind an ALB).

## 1. Create ECR Repository & Push Image
```powershell
aws ecr create-repository --repository-name fintrack-api --region ap-south-1
aws ecr get-login-password --region ap-south-1 | docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.ap-south-1.amazonaws.com
docker build -t fintrack-api:latest ./backend
docker tag fintrack-api:latest <ACCOUNT_ID>.dkr.ecr.ap-south-1.amazonaws.com/fintrack-api:latest
docker push <ACCOUNT_ID>.dkr.ecr.ap-south-1.amazonaws.com/fintrack-api:latest
```

## 2. Configure Secrets in AWS Secrets Manager
Store these sensitive values securely (never hardcode in task definitions or Git):
- `ConnectionStrings__DefaultConnection` (Neon **pooled** connection string with `SSL Mode=Require`)
- `Jwt__SecretKey` (random string, minimum 32 characters)
- Temporary bootstrap credentials (remove after first Super Admin login):
  - `BootstrapAdmin__Email`
  - `BootstrapAdmin__Username`
  - `BootstrapAdmin__Password`

## 3. ECS Service Environment Variables (Non-Secret)
- `ASPNETCORE_ENVIRONMENT=Production`
- `ASPNETCORE_URLS=http://+:8080`
- `Jwt__Issuer=FinTrack.Api`
- `Jwt__Audience=FinTrack.Web`
- `Cors__AllowedOrigins__0=https://<YOUR-AMPLIFY-DOMAIN>`
- `DocumentStorage__LocalRootPath=/var/fintrack/private_uploads` (or S3 migration per `DOCUMENT_STORAGE_GUIDE.md`)

## 4. Health Check & Verification
- Container port: `8080`
- Health check path: `GET /health` (verifies API + Neon PostgreSQL connectivity)
- Expected: `{ "status": "healthy", "database": "connected", "service": "FinTrack.Api" }`
