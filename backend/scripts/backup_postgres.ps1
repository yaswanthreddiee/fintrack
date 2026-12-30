<#
.SYNOPSIS
  Creates a compressed, timestamped PostgreSQL backup for FinTrack.
.PARAMETER Database
  Target PostgreSQL database name (default: fintrack_prod).
.PARAMETER OutputDir
  Directory to store backups (outside public web roots).
#>
param(
  [string]$HostName = "localhost",
  [int]$Port = 5432,
  [string]$Username = "postgres",
  [string]$Database = "fintrack_prod",
  [string]$OutputDir = "C:\fintrack-backups"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$outFile = Join-Path $OutputDir "${Database}_${timestamp}.dump"

Write-Host "Starting PostgreSQL backup of '$Database' to '$outFile'..."
pg_dump -h $HostName -p $Port -U $Username -F c -b -v -f $outFile $Database
if ($LASTEXITCODE -ne 0) {
  throw "pg_dump failed with exit code $LASTEXITCODE"
}

Write-Host "Backup completed: $outFile"
Write-Host "Recommended: Encrypt '$outFile' at rest (e.g., GPG/BitLocker/KMS) and replicate off-site."
