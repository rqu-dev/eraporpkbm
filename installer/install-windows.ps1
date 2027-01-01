#requires -Version 5.1
param(
  [int]$Port = 5000,
  [switch]$SkipChromium,
  [switch]$NoShortcut,
  [switch]$StartInBackground,
  [switch]$ForceRebuild
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

$AppVersion = "1.1.4"
$PkgFile = Join-Path $ProjectRoot "package.json"
if (Test-Path $PkgFile) {
  try { $AppVersion = [string]((Get-Content $PkgFile -Raw | ConvertFrom-Json).version) } catch {}
}

# Utamakan Node.js built-in (runtime\node\) jika tersedia
$BundledNodeDir = Join-Path $ProjectRoot "runtime\node"
$BundledNodeExe = Join-Path $BundledNodeDir "node.exe"
if (Test-Path $BundledNodeExe) {
  $env:PATH = "$BundledNodeDir;$env:PATH"
  Write-Output "[0/5] Menggunakan Node.js built-in: $BundledNodeExe"
}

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

Write-Output "=== Installer eRapor PK v$AppVersion untuk Windows ==="
Write-Output "Lokasi instalasi: $ProjectRoot"

# 1. Periksa Node.js (built-in atau sistem)
Write-Output "[1/5] Memeriksa runtime Node.js..."
$nodeExe = if (Test-Path $BundledNodeExe) { $BundledNodeExe } else { (Get-Command node -ErrorAction SilentlyContinue).Source }
if (-not $nodeExe) {
  Write-Output "ERROR: Node.js tidak ditemukan (baik built-in maupun sistem)."
  exit 1
}
$nodeVersion = (& $nodeExe -v).Trim()
$nodeKind = if ($nodeExe -eq $BundledNodeExe) { "built-in" } else { "sistem" }
Write-Output "Ditemukan Node.js $nodeVersion ($nodeKind)"

$npmCmd = if (Test-Path (Join-Path $BundledNodeDir "npm.cmd")) { Join-Path $BundledNodeDir "npm.cmd" } else { "npm.cmd" }
$npxCmd = if (Test-Path (Join-Path $BundledNodeDir "npx.cmd")) { Join-Path $BundledNodeDir "npx.cmd" } else { "npx.cmd" }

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
  & $npmCmd ci --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) {
    Write-Output "npm ci gagal, mencoba npm install..."
    & $npmCmd install --no-audit --no-fund
  }
} else {
  & $npmCmd install --no-audit --no-fund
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
  & $npxCmd playwright install chromium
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

# 5. Build produksi (lewati bila .next\BUILD_ID sudah disertakan dari paket lengkap)
$buildIdPath = Join-Path $ProjectRoot ".next\BUILD_ID"
if (-not $ForceRebuild -and (Test-Path $buildIdPath)) {
  Write-Output "[5/5] Build produksi (.next\BUILD_ID) sudah tersedia dari paket lengkap — melewati next build ulang."
} else {
  Write-Output "[5/5] Membangun aplikasi produksi (next build)..."
  & $npmCmd run build
  if ($LASTEXITCODE -ne 0) {
    Write-Output "ERROR: Build produksi gagal."
    exit 1
  }
}

if (-not (Test-Path $buildIdPath)) {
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

# Jalankan server di latar belakang tanpa pop-up
if ($StartInBackground) {
  $vbs = Join-Path $PSScriptRoot "start-eraporpk.vbs"
  if (Test-Path $vbs) {
    Start-Process -FilePath "wscript.exe" -ArgumentList @("//nologo", "`"$vbs`"", "--no-browser") -WindowStyle Hidden
    Start-Sleep -Milliseconds 1200
    Write-Output "Server eRapor PK aktif di latar belakang (http://localhost:$Port)."
  }
}

# SETELAH instalasi selesai & server jalan, buat shortcut Desktop 'eRapor PK' dan README-eRaporPK.txt
if (-not $NoShortcut) {
  try {
    $desktop = [Environment]::GetFolderPath("Desktop")
    $vbs = Join-Path $PSScriptRoot "start-eraporpk.vbs"
    $ico = Join-Path $PSScriptRoot "icon.ico"
    if (-not (Test-Path $ico)) {
      $ico = Join-Path $ProjectRoot "installer-tauri\src-tauri\icons\icon.ico"
    }

    $shortcutPath = Join-Path $desktop "eRapor PK.lnk"
    $wsh = New-Object -ComObject WScript.Shell
    $sc = $wsh.CreateShortcut($shortcutPath)
    if (Test-Path $vbs) {
      $sc.TargetPath = (Join-Path $env:SystemRoot "System32\wscript.exe")
      $sc.Arguments = "//nologo `"$vbs`""
    } else {
      $sc.TargetPath = (Join-Path $PSScriptRoot "start-eraporpk.bat")
    }
    $sc.WorkingDirectory = $ProjectRoot
    $sc.Description = "Buka eRapor PK (berjalan di latar belakang)"
    if (Test-Path $ico) { $sc.IconLocation = $ico }
    $sc.Save()
    Write-Output "Shortcut Desktop dibuat: $shortcutPath"

    $readmePath = Join-Path $desktop "README-eRaporPK.txt"
    $readmeLines = @(
      "============================================================"
      "  eRapor PK v$AppVersion — Pendidikan Kesetaraan (PKBM)"
      "============================================================"
      ""
      "ALAMAT AKSES APLIKASI"
      "  http://localhost:$Port"
      ""
      "CARA MENJALANKAN"
      "  Klik ganda shortcut 'eRapor PK' di Desktop."
      "  Server berjalan otomatis di latar belakang tanpa jendela pop-up."
      ""
      "CARA MENGHENTIKAN SERVER"
      "  Jalankan: $PSScriptRoot\stop-eraporpk.bat"
      ""
      "LOKASI INSTALASI & DATA"
      "  Folder aplikasi : $ProjectRoot"
      "  Database SQLite : $ProjectRoot\data\"
      "  Konfigurasi     : $ProjectRoot\.env.local"
      "  Node.js runtime : $(if (Test-Path $BundledNodeExe) { 'Built-in (' + $BundledNodeDir + ')' } else { 'Sistem' })"
      ""
      "BACKUP & KEAMANAN DATA"
      "  Simpan salinan folder data\ dan file .env.local secara berkala."
      "  Proses pembaruan aplikasi TIDAK menghapus atau menimpa data lama."
      ""
      "CETAK PDF"
      "  Mendukung Chromium, Google Chrome, Microsoft Edge, dan Brave"
      "  yang sudah terpasang di komputer Anda."
      ""
      "DEVELOPER & DOKUMENTASI"
      "  https://github.com/rqu-dev/eraporpkbm"
      "  Panduan lengkap dalam aplikasi: http://localhost:$Port/panduan"
      ""
      "Terima kasih telah menggunakan eRapor PK."
    ) -join "`r`n"
    Set-Content -Path $readmePath -Value $readmeLines -Encoding UTF8
    Write-Output "README Desktop dibuat: $readmePath"
  } catch {
    Write-Output "WARNING: Gagal membuat shortcut/README Desktop: $($_.Exception.Message)"
  }
}

Write-Output "SELESAI: Instalasi eRapor PK v$AppVersion siap di http://localhost:$Port"
