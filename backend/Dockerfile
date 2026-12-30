# Production multi-stage Dockerfile for FinTrack ASP.NET Core 8 Web API (Render-ready)
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src

# Copy project files first for better layer caching
COPY FinTrack.sln ./
COPY src/FinTrack.Domain/FinTrack.Domain.csproj src/FinTrack.Domain/
COPY src/FinTrack.Application/FinTrack.Application.csproj src/FinTrack.Application/
COPY src/FinTrack.Infrastructure/FinTrack.Infrastructure.csproj src/FinTrack.Infrastructure/
COPY src/FinTrack.Api/FinTrack.Api.csproj src/FinTrack.Api/
RUN dotnet restore src/FinTrack.Api/FinTrack.Api.csproj

COPY src/ src/
RUN dotnet publish src/FinTrack.Api/FinTrack.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app

# Create non-root user and private upload directory
RUN adduser --disabled-password --gecos "" fintrack \
    && mkdir -p /var/fintrack/private_uploads \
    && chown -R fintrack:fintrack /app /var/fintrack/private_uploads

USER fintrack
COPY --from=build /app/publish .

ENV ASPNETCORE_ENVIRONMENT=Production
ENV DocumentStorage__LocalRootPath=/var/fintrack/private_uploads
ENV PORT=8080

EXPOSE 8080

# Render injects $PORT at runtime; Program.cs binds http://0.0.0.0:$PORT dynamically.
# Use Render's built-in HTTP healthCheckPath (/health) instead of curl (not installed in aspnet:8.0).
CMD ["sh", "-c", "ASPNETCORE_URLS=http://0.0.0.0:${PORT:-8080} exec dotnet FinTrack.Api.dll"]
