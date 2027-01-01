#requires -Version 5.1
param(
  [int]$Port = 5000,
  [switch]$SkipChromium,
  [switch]$NoShortcut,
  [switch]$StartInBackground
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

function Find-SupportedBrowser {
  $candidates = @(
    @{ Name = "Chromium";       Path = "$env:ProgramFiles\Chromium\Application\chrome.exe" },
    @{ Name = "Chromium";       Path = "${env:ProgramFiles(x86)}\Chromium\Application\chrome.exe" },
    @{ Name = "Chromium";       Path = "$env:LOCALAPPDATA\Chromium\Application\chrome.exe" },
    @{ Name = "Google Chrome";  Path = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" },
    @{ Name = "Google Chrome";  Path = "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe" },
    @{ Name = "Google Chrome";  Path = "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe" },
    @{ Name = "Microsoft Edge"; Path = "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe" },
    @{ Name = "Microsoft Edge"; Path = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe" },
    @{ Name = "Microsoft Edge"; Path = "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe" },
    @{ Name = "Brave";          Path = "$env:ProgramFiles\BraveSoftware\Brave-Browser\Application\brave.exe" },
    @{ Name = "Brave";          Path = "${env:ProgramFiles(x86)}\BraveSoftware\Brave-Browser\Application\brave.exe" },
    @{ Name = "Brave";          Path = "$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe" }
  )
  foreach ($c in $candidates) {
    if ($c.Path -and (Test-Path $c.Path)) { return $c }
  }
  $pwCache = Join-Path $env:LOCALAPPDATA "ms-playwright"
  if ((Test-Path $pwCache) -and (Get-ChildItem $pwCache -Filter "chromium*" -ErrorAction SilentlyContinue)) {
    return @{ Name = "Chromium Playwright"; Path = $pwCache }
  }
  return $null
}

Write-Output "=== Installer eRapor PK untuk Windows ==="
Write-Output "Lokasi instalasi: $ProjectRoot"

# 1. Periksa Node.js
Write-Output "[1/5] Memeriksa Node.js..."
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  Write-Output "ERROR: Node.js belum terpasang."
  exit 1
}
$nodeVersion = (& node -v).Trim()
Write-Output "Ditemukan Node.js $nodeVersion"

$major = 0
if ($nodeVersion -match '^v(\d+)\.') { $major = [int]$Matches[1] }
if ($major -lt 20) {
  Write-Output "WARNING: Disarankan Node.js >= 20 LTS (terdeteksi $nodeVersion)."
}

# 2. Hentikan server aktif pada port agar file node_modules (.node) tidak terkunci
Write-Output "[2/5] Memasang dependensi aplikasi..."
try {
  $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    Write-Output "Menghentikan proses server lama pada port $Port (PID $($c.OwningProcess))..."
    Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
  }
  if ($conns) { Start-Sleep -Milliseconds 600 }
} catch {}

if (Test-Path (Join-Path $ProjectRoot "package-lock.json")) {
  & npm.cmd ci --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) {
    Write-Output "npm ci gagal, mencoba npm install..."
    & npm.cmd install --no-audit --no-fund
  }
} else {
  & npm.cmd install --no-audit --no-fund
}
if ($LASTEXITCODE -ne 0) {
  Write-Output "ERROR: Gagal memasang dependensi npm."
  exit 1
}

# 3. Periksa browser Chromium / Chrome / Edge / Brave sebelum mengunduh Playwright Chromium
$detectedBrowser = Find-SupportedBrowser
if ($SkipChromium) {
  Write-Output "[3/5] Lewati pemasangan Chromium (-SkipChromium)."
} elseif ($detectedBrowser) {
  Write-Output "[3/5] $($detectedBrowser.Name) terdeteksi — tidak perlu auto-update/unduh Chromium."
} else {
  Write-Output "[3/5] Browser belum terdeteksi, memasang Chromium untuk cetak PDF..."
  & npx.cmd playwright install chromium
  if ($LASTEXITCODE -ne 0) {
    Write-Output "WARNING: Pemasangan Chromium gagal. Cetak PDF server mungkin belum aktif."
  }
}

# 4. Siapkan .env.local jika belum ada (tidak menimpa konfigurasi/data lama)
$envFile = Join-Path $ProjectRoot ".env.local"
if (-not (Test-Path $envFile)) {
  Write-Output "[4/5] Membuat berkas konfigurasi .env.local..."
  $envContent = @(
    "PORT=$Port"
    "APP_ORIGIN=http://localhost:$Port"
    "ERAPOR_PUBLIC_URL=http://localhost:$Port"
  ) -join "`r`n"
  Set-Content -Path $envFile -Value $envContent -Encoding UTF8
} else {
  Write-Output "[4/5] .env.local sudah ada, dipertahankan."
}

# 5. Build produksi
Write-Output "[5/5] Membangun aplikasi produksi (next build)..."
& npm.cmd run build
if ($LASTEXITCODE -ne 0) {
  Write-Output "ERROR: Build produksi gagal."
  exit 1
}

if (-not (Test-Path (Join-Path $ProjectRoot ".next\BUILD_ID"))) {
  Write-Output "ERROR: Cek stabilisasi gagal — berkas .next\BUILD_ID tidak ditemukan."
  exit 1
}

# Bersihkan shortcut setup lama jika ada
try {
  $desktop = [Environment]::GetFolderPath("Desktop")
  foreach ($oldName in @("eRapor PK Setup.lnk", "eRapor.PK.Setup.lnk")) {
    $oldLnk = Join-Path $desktop $oldName
    if (Test-Path $oldLnk) { Remove-Item $oldLnk -Force -ErrorAction SilentlyContinue }
  }
} catch {}

# Jalankan di latar belakang tanpa pop-up bila diminta
if ($StartInBackground) {
  $vbs = Join-Path $PSScriptRoot "start-eraporpk.vbs"
  if (Test-Path $vbs) {
    Start-Process -FilePath "wscript.exe" -ArgumentList @("//nologo", "`"$vbs`"", "--no-browser") -WindowStyle Hidden
    Write-Output "Server eRapor PK aktif di latar belakang (http://localhost:$Port)."
  }
}

Write-Output "SELESAI: Instalasi eRapor PK siap di http://localhost:$Port"
