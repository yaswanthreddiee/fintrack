<#
.SYNOPSIS
  Restores a FinTrack PostgreSQL backup into a target database (use a staging/test DB first!).
#>
param(
  [Parameter(Mandatory=$true)][string]$BackupFile,
  [string]$HostName = "localhost",
  [int]$Port = 5432,
  [string]$Username = "postgres",
  [Parameter(Mandatory=$true)][string]$TargetDatabase
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path $BackupFile)) {
  throw "Backup file not found: $BackupFile"
}

Write-Host "Restoring '$BackupFile' into '$TargetDatabase'..."
pg_restore -h $HostName -p $Port -U $Username -d $TargetDatabase --clean --if-exists -v $BackupFile
if ($LASTEXITCODE -ne 0) {
  throw "pg_restore failed with exit code $LASTEXITCODE"
}

Write-Host "Restore completed. Run verification queries against '$TargetDatabase'."
