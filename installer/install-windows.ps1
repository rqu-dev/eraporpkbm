#requires -Version 5.1
param(
  [int]$Port = 5000,
  [switch]$SkipChromium,
  [switch]$NoShortcut
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Installer eRapor PK untuk Windows" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Lokasi instalasi: $ProjectRoot"

# 1. Periksa Node.js
Write-Host "`n[1/5] Memeriksa Node.js..." -ForegroundColor Yellow
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  Write-Host "ERROR: Node.js belum terpasang." -ForegroundColor Red
  Write-Host "Unduh Node.js LTS (>= 20) dari https://nodejs.org lalu jalankan ulang installer ini."
  exit 1
}
$nodeVersion = (& node -v).Trim()
Write-Host "Ditemukan Node.js $nodeVersion" -ForegroundColor Green

$major = 0
if ($nodeVersion -match '^v(\d+)\.') { $major = [int]$Matches[1] }
if ($major -lt 20) {
  Write-Host "WARNING: Disarankan Node.js >= 20 LTS (terdeteksi $nodeVersion)." -ForegroundColor Yellow
}

# 2. Hentikan server aktif pada port agar file node_modules (.node) tidak terkunci
Write-Host "`n[2/5] Memasang dependensi aplikasi..." -ForegroundColor Yellow
try {
  $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    Write-Host "Menghentikan proses server lama pada port $Port (PID $($c.OwningProcess))..." -ForegroundColor DarkYellow
    Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
  }
  if ($conns) { Start-Sleep -Milliseconds 600 }
} catch {}
if (Test-Path (Join-Path $ProjectRoot "package-lock.json")) {
  & npm.cmd ci
  if ($LASTEXITCODE -ne 0) {
    Write-Host "npm ci gagal, mencoba npm install..." -ForegroundColor Yellow
    & npm.cmd install
  }
} else {
  & npm.cmd install
}
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERROR: Gagal memasang dependensi npm." -ForegroundColor Red
  exit 1
}

# 3. Pasang browser Chromium untuk cetak PDF Playwright
if (-not $SkipChromium) {
  Write-Host "`n[3/5] Memasang browser Chromium untuk cetak PDF..." -ForegroundColor Yellow
  & npx.cmd playwright install chromium
  if ($LASTEXITCODE -ne 0) {
    Write-Host "WARNING: Pemasangan Chromium gagal. Cetak PDF server mungkin belum aktif." -ForegroundColor Yellow
  }
} else {
  Write-Host "`n[3/5] Lewati pemasangan Chromium (--SkipChromium)." -ForegroundColor DarkGray
}

# 4. Siapkan .env.local jika belum ada (tidak menimpa konfigurasi/data lama)
$envFile = Join-Path $ProjectRoot ".env.local"
if (-not (Test-Path $envFile)) {
  Write-Host "`n[4/5] Membuat berkas konfigurasi .env.local..." -ForegroundColor Yellow
  $envContent = @(
    "PORT=$Port"
    "APP_ORIGIN=http://localhost:$Port"
    "ERAPOR_PUBLIC_URL=http://localhost:$Port"
  ) -join "`r`n"
  Set-Content -Path $envFile -Value $envContent -Encoding UTF8
  Write-Host "Dibuat: .env.local" -ForegroundColor Green
} else {
  Write-Host "`n[4/5] .env.local sudah ada, dipertahankan." -ForegroundColor Green
}

# 5. Build produksi
Write-Host "`n[5/5] Membangun aplikasi produksi (next build)..." -ForegroundColor Yellow
& npm.cmd run build
if ($LASTEXITCODE -ne 0) {
  Write-Host "ERROR: Build produksi gagal." -ForegroundColor Red
  exit 1
}

# Cek stabilisasi pasca-build
if (-not (Test-Path (Join-Path $ProjectRoot ".next\BUILD_ID"))) {
  Write-Host "ERROR: Cek stabilisasi gagal — berkas .next\BUILD_ID tidak ditemukan." -ForegroundColor Red
  exit 1
}

# Hapus shortcut lama 'eRapor PK Setup' jika ada, lalu buat shortcut 'eRapor PK' SETELAH instalasi selesai
try {
  $desktop = [Environment]::GetFolderPath("Desktop")
  foreach ($oldName in @("eRapor PK Setup.lnk", "eRapor.PK.Setup.lnk")) {
    $oldLnk = Join-Path $desktop $oldName
    if (Test-Path $oldLnk) { Remove-Item $oldLnk -Force -ErrorAction SilentlyContinue }
  }
  if (-not $NoShortcut) {
    $shortcutPath = Join-Path $desktop "eRapor PK.lnk"
    $wsh = New-Object -ComObject WScript.Shell
    $sc = $wsh.CreateShortcut($shortcutPath)
    $sc.TargetPath = Join-Path $PSScriptRoot "start-eraporpk.bat"
    $sc.WorkingDirectory = $ProjectRoot
    $sc.Description = "Jalankan server lokal eRapor PK"
    $iconPath = Join-Path $ProjectRoot "installer-tauri\src-tauri\icons\icon.ico"
    if (Test-Path $iconPath) { $sc.IconLocation = $iconPath }
    $sc.Save()
    Write-Host "`nShortcut Desktop dibuat: $shortcutPath" -ForegroundColor Green
  }
} catch {
  Write-Host "WARNING: Tidak dapat memperbarui shortcut Desktop: $($_.Exception.Message)" -ForegroundColor Yellow
}

Write-Host "`n========================================" -ForegroundColor Green
Write-Host "  Instalasi eRapor PK SELESAI!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host "Jalankan aplikasi melalui shortcut Desktop 'eRapor PK'"
Write-Host "atau klik ganda: $PSScriptRoot\start-eraporpk.bat"
Write-Host "Alamat akses: http://localhost:$Port"
