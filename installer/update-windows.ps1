#requires -Version 5.1
param(
  [switch]$SkipBuildExe
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Pembaruan Otomatis eRapor PK" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 1. Tarik kode terbaru dari GitHub (tanpa menimpa data/ dan .env.local)
Write-Host "`n[1/4] Mengambil pembaruan terbaru dari GitHub..." -ForegroundColor Yellow
& git fetch origin
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERROR: Gagal menghubungi GitHub. Periksa koneksi internet Anda." -ForegroundColor Red
  exit 1
}
& git pull --ff-only origin main
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERROR: Tidak dapat melakukan fast-forward pull. Periksa perubahan lokal dengan 'git status'." -ForegroundColor Red
  exit 1
}

# 2. Perbarui dependensi bila berubah
Write-Host "`n[2/4] Memeriksa dependensi npm..." -ForegroundColor Yellow
if (Test-Path (Join-Path $ProjectRoot "package-lock.json")) {
  & npm.cmd ci
} else {
  & npm.cmd install
}
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERROR: Gagal memperbarui dependensi npm." -ForegroundColor Red
  exit 1
}

# 3. Build ulang aplikasi produksi
Write-Host "`n[3/4] Membangun aplikasi produksi..." -ForegroundColor Yellow
& npm.cmd run build
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERROR: Build produksi gagal." -ForegroundColor Red
  exit 1
}

# 4. Build ulang installer Windows EXE
if (-not $SkipBuildExe) {
  Write-Host "`n[4/4] Memperbarui installer Windows (.EXE)..." -ForegroundColor Yellow
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "build-exe.ps1")
} else {
  Write-Host "`n[4/4] Lewati build ulang EXE (--SkipBuildExe)." -ForegroundColor DarkGray
}

$ver = (Get-Content (Join-Path $ProjectRoot "package.json") -Raw | ConvertFrom-Json).version
Write-Host "`nSELESAI! eRapor PK diperbarui ke v$ver." -ForegroundColor Green
Write-Host "Data pada folder data/ dan .env.local tetap aman." -ForegroundColor Green
