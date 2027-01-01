#requires -Version 5.1
param(
  [Parameter(Mandatory = $true)]
  [string]$Version,
  [switch]$NoPush
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

if ($Version -notmatch '^\d+\.\d+\.\d+$') {
  Write-Error "Format versi harus SemVer (contoh: 1.0.1 atau 1.1.0)."
  exit 1
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Release eRapor PK v$Version" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 1. Perbarui versi di package.json
$pkgPath = Join-Path $ProjectRoot "package.json"
$pkgRaw = Get-Content $pkgPath -Raw
$pkgUpdated = $pkgRaw -replace '"version":\s*"[^"]+"', "`"version`": `"$Version`""
Set-Content -Path $pkgPath -Value $pkgUpdated -Encoding UTF8 -NoNewline
Write-Host "[1/5] package.json diperbarui ke v$Version" -ForegroundColor Green

# 2. Typecheck
Write-Host "`n[2/5] Menjalankan typecheck..." -ForegroundColor Yellow
& npm.cmd run typecheck
if ($LASTEXITCODE -ne 0) { exit 1 }

# 3. Pengujian domain
Write-Host "`n[3/5] Menjalankan pengujian domain..." -ForegroundColor Yellow
& npm.cmd test
if ($LASTEXITCODE -ne 0) { exit 1 }

# 4. Build paket lengkap installer Windows (ZIP + EXE)
Write-Host "`n[4/5] Membangun installer Windows v$Version..." -ForegroundColor Yellow
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "build-full-bundle.ps1")
if ($LASTEXITCODE -ne 0) { exit 1 }

# 5. Commit, Tag & Push
Write-Host "`n[5/5] Membuat commit dan tag git v$Version..." -ForegroundColor Yellow
& git add -A
& git reset -- debug.log 2>$null
& git commit -m "chore(release): v$Version"
& git tag -a "v$Version" -m "Release eRapor PK v$Version"

if (-not $NoPush) {
  & git push origin main
  & git push origin "v$Version"
  Write-Host "`nRELEASE v$Version BERHASIL DI-PUSH KE GITHUB!" -ForegroundColor Green
} else {
  Write-Host "`nRELEASE v$Version dibuat lokal (--NoPush)." -ForegroundColor Yellow
}
