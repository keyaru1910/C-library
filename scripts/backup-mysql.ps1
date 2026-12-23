# Script sao lưu MySQL trên Windows (dành cho kiểm thử hoặc máy chủ Windows)
param(
    [string]$BackupDir = ".\backups",
    [string]$Database = "elibrary",
    [string]$RootPassword = "root"
)

if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir | Out-Null
}

$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$OutFile = Join-Path $BackupDir "elibrary_$Timestamp.sql"

Write-Host "Đang sao lưu database '$Database' -> $OutFile ..."
docker compose exec -T mysql mysqldump -u root "-p$RootPassword" --single-transaction --routines --triggers $Database | Out-File -FilePath $OutFile -Encoding utf8

Write-Host "Sao lưu hoàn tất: $OutFile"
