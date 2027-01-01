#requires -Version 5.1
param(
  [switch]$NoBundleNode,
  [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"

$InstallerDir = $PSScriptRoot
$ProjectRoot = Split-Path -Parent $InstallerDir
$DistDir = Join-Path $InstallerDir "dist"
$StageApp = Join-Path $DistDir "_stage_app"
$StageSed = Join-Path $DistDir "_stage_sed"

if (-not (Test-Path $DistDir)) { New-Item -ItemType Directory -Path $DistDir | Out-Null }
if (Test-Path $StageApp) { Remove-Item $StageApp -Recurse -Force }
if (Test-Path $StageSed) { Remove-Item $StageSed -Recurse -Force }
New-Item -ItemType Directory -Path $StageApp | Out-Null
New-Item -ItemType Directory -Path $StageSed | Out-Null

$pkgJson = Get-Content (Join-Path $ProjectRoot "package.json") -Raw | ConvertFrom-Json
$AppVersion = [string]$pkgJson.version
$BuiltAt = (Get-Date -Format "yyyy-MM-dd HH:mm")

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Build Paket Lengkap eRapor PK v$AppVersion" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# Pastikan build produksi (.next) terbaru tersedia untuk digabung ke 1 paket lengkap
$nextDir = Join-Path $ProjectRoot ".next"
$buildIdFile = Join-Path $nextDir "BUILD_ID"
if (-not $SkipBuild -and (-not (Test-Path $buildIdFile))) {
  Write-Host "`n[0/4] Membangun aplikasi produksi (next build)..." -ForegroundColor Yellow
  Push-Location $ProjectRoot
  & npm.cmd run build
  Pop-Location
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $buildIdFile)) {
    Write-Error "Build produksi gagal — .next\BUILD_ID tidak ditemukan."
    exit 1
  }
}

# Bersihkan artefak versi lama di installer/dist agar hanya tersisa 1 versi setup terbaru
Get-ChildItem -File $DistDir -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -match '^(eRaporPK-(Full|Setup)|eRapor\.PK\.Setup|eraporpk.*\.sed)' } |
  Remove-Item -Force -ErrorAction SilentlyContinue

# 1. Salin seluruh file aplikasi + build produksi (.next tanpa cache)
Write-Host "`n[1/4] Menyiapkan berkas aplikasi & build produksi (.next)..." -ForegroundColor Yellow
$includeItems = @(
  "src",
  "public",
  "docs",
  "db",
  "scripts",
  "tests",
  "package.json",
  "package-lock.json",
  "next.config.ts",
  "tsconfig.json",
  "README.md",
  "CHANGELOG.md",
  ".env.example",
  ".gitignore"
)

foreach ($item in $includeItems) {
  $srcPath = Join-Path $ProjectRoot $item
  if (Test-Path $srcPath) {
    Copy-Item -Path $srcPath -Destination (Join-Path $StageApp $item) -Recurse -Force
  }
}

# Gabungkan hasil build produksi .next (tanpa cache, dev, dan junction node_modules) ke dalam paket lengkap
if (Test-Path $buildIdFile) {
  $stageNext = Join-Path $StageApp ".next"
  New-Item -ItemType Directory -Path $stageNext -Force | Out-Null
  Get-ChildItem -Path $nextDir -Force | Where-Object { $_.Name -notin @("cache", "dev", "node_modules") } | ForEach-Object {
    Copy-Item -Path $_.FullName -Destination (Join-Path $stageNext $_.Name) -Recurse -Force
  }
  Write-Host "  + Build produksi .next disertakan (tanpa cache/dev)." -ForegroundColor Green
}

# Salin skrip runtime installer saja (tanpa skrip build ulang & tanpa dist/ agar tidak berulang)
$stageInst = Join-Path $StageApp "installer"
New-Item -ItemType Directory -Path $stageInst | Out-Null
foreach ($f in @("install-windows.ps1", "start-eraporpk.vbs", "start-eraporpk.bat", "stop-eraporpk.bat", "update-windows.ps1", "README-WINDOWS.md")) {
  $p = Join-Path $InstallerDir $f
  if (Test-Path $p) { Copy-Item -Path $p -Destination (Join-Path $stageInst $f) -Force }
}
$iconSrc = Join-Path $ProjectRoot "installer-tauri\src-tauri\icons\icon.ico"
if (Test-Path $iconSrc) {
  Copy-Item -Path $iconSrc -Destination (Join-Path $stageInst "icon.ico") -Force
}

# 2. Sertakan runtime Node.js built-in (portable) agar instalasi tidak butuh download Node.js terpisah
$bundledNodeLabel = "tanpa Node.js built-in"
if (-not $NoBundleNode) {
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  if ($nodeCmd) {
    $nodeDir = Split-Path -Parent $nodeCmd.Source
    $npmPkgDir = Join-Path $nodeDir "node_modules\npm"
    Write-Host "`n[2/4] Menyertakan runtime Node.js built-in ($(& node -v))..." -ForegroundColor Yellow
    $stageNode = Join-Path $StageApp "runtime\node"
    New-Item -ItemType Directory -Path $stageNode -Force | Out-Null
    Copy-Item -Path $nodeCmd.Source -Destination (Join-Path $stageNode "node.exe") -Force
    foreach ($nf in @("npm", "npm.cmd", "npx", "npx.cmd")) {
      $np = Join-Path $nodeDir $nf
      if (Test-Path $np) { Copy-Item -Path $np -Destination (Join-Path $stageNode $nf) -Force }
    }
    if (Test-Path $npmPkgDir) {
      $stageNodeMods = Join-Path $stageNode "node_modules"
      New-Item -ItemType Directory -Path $stageNodeMods -Force | Out-Null
      Copy-Item -Path $npmPkgDir -Destination (Join-Path $stageNodeMods "npm") -Recurse -Force
    }
    $bundledNodeLabel = "Node.js $(& node -v) built-in"
  } else {
    Write-Host "`n[2/4] WARNING: node.exe tidak ditemukan, paket dibangun tanpa runtime Node.js built-in." -ForegroundColor Yellow
  }
} else {
  Write-Host "`n[2/4] Lewati bundling Node.js (-NoBundleNode)." -ForegroundColor DarkGray
}

# Metadata build
$buildInfo = [ordered]@{
  name = "eRapor PK"
  version = $AppVersion
  builtAt = $BuiltAt
  bundledNode = (-not $NoBundleNode -and (Test-Path (Join-Path $StageApp "runtime\node\node.exe")))
  prebuiltNext = (Test-Path (Join-Path $StageApp ".next\BUILD_ID"))
} | ConvertTo-Json
Set-Content -Path (Join-Path $InstallerDir "build-info.json") -Value $buildInfo -Encoding UTF8
Set-Content -Path (Join-Path $stageInst "build-info.json") -Value $buildInfo -Encoding UTF8

# 3. Kompres app-bundle.zip & eRaporPK-Full-v<ver>.zip
Write-Host "`n[3/4] Mengemas arsip lengkap ZIP ($bundledNodeLabel)..." -ForegroundColor Yellow
$FullZip = Join-Path $DistDir "eRaporPK-Full-v$AppVersion.zip"
$BundleZip = Join-Path $StageSed "app-bundle.zip"
$ProgressPreference = "SilentlyContinue"
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path $FullZip) { Remove-Item $FullZip -Force }
[System.IO.Compression.ZipFile]::CreateFromDirectory($StageApp, $FullZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)
Copy-Item -Path $FullZip -Destination $BundleZip -Force

$zipMb = [Math]::Round((Get-Item $FullZip).Length / 1MB, 2)
Write-Host "Dibuat: $FullZip ($zipMb MB)" -ForegroundColor Green

# 4. Bangun 1 file gabungan EXE self-extracting (installer + seluruh file aplikasi + Node.js built-in)
Write-Host "`n[4/4] Membangun installer self-extracting EXE..." -ForegroundColor Yellow
$sedFiles = @(
  "bootstrap.cmd",
  "setup-gui.ps1",
  "build-info.json",
  "install-windows.ps1",
  "start-eraporpk.vbs",
  "start-eraporpk.bat",
  "stop-eraporpk.bat",
  "README-WINDOWS.md"
)
foreach ($f in $sedFiles) {
  Copy-Item -Path (Join-Path $InstallerDir $f) -Destination (Join-Path $StageSed $f) -Force
}
if (Test-Path $iconSrc) {
  Copy-Item -Path $iconSrc -Destination (Join-Path $StageSed "icon.ico") -Force
  $sedFiles = $sedFiles + @("icon.ico")
}
$allSedFiles = $sedFiles + @("app-bundle.zip")

$OutExe = Join-Path $DistDir "eRaporPK-Setup-v$AppVersion.exe"
$AliasExe = Join-Path $DistDir "eRaporPK-Setup.exe"
$SedFile = Join-Path $DistDir "eraporpk-full.sed"

$fileDefs = @()
$fileRefs = @()
for ($i = 0; $i -lt $allSedFiles.Count; $i++) {
  $fileDefs += "FILE$i=`"$($allSedFiles[$i])`""
  $fileRefs += "%FILE$i%="
}

$sedLines = @(
  "[Version]",
  "Class=IEXPRESS",
  "SEDVersion=3",
  "[Options]",
  "PackagePurpose=InstallApp",
  "ShowInstallProgramWindow=0",
  "HideExtractAnimation=0",
  "UseLongFileName=1",
  "InsideCompressed=0",
  "CAB_FixedSize=0",
  "CAB_ResvCodeSigning=0",
  "RebootMode=N",
  "InstallPrompt=%InstallPrompt%",
  "DisplayLicense=%DisplayLicense%",
  "FinishMessage=%FinishMessage%",
  "TargetName=%TargetName%",
  "FriendlyName=%FriendlyName%",
  "AppLaunched=%AppLaunched%",
  "PostInstallCmd=%PostInstallCmd%",
  "AdminQuietInstCmd=%AdminQuietInstCmd%",
  "UserQuietInstCmd=%UserQuietInstCmd%",
  "SourceFiles=SourceFiles",
  "[Strings]",
  "InstallPrompt=Pasang Paket Lengkap eRapor PK v$AppVersion (Build $BuiltAt)?",
  "DisplayLicense=",
  "FinishMessage=",
  "TargetName=$OutExe",
  "FriendlyName=eRapor PK Full Setup v$AppVersion",
  "AppLaunched=cmd.exe /c bootstrap.cmd",
  "PostInstallCmd=<None>",
  "AdminQuietInstCmd=",
  "UserQuietInstCmd=",
  $fileDefs,
  "[SourceFiles]",
  "SourceFiles0=$StageSed\",
  "[SourceFiles0]",
  $fileRefs
)

Set-Content -Path $SedFile -Value $sedLines -Encoding ASCII
$proc = Start-Process -FilePath "iexpress.exe" -ArgumentList @("/N", "/Q", $SedFile) -Wait -PassThru
if ($proc.ExitCode -ne 0 -or -not (Test-Path $OutExe)) {
  Write-Error "Gagal membangun $OutExe (exit code: $($proc.ExitCode))."
  exit 1
}

Copy-Item -Path $OutExe -Destination $AliasExe -Force
Remove-Item $StageApp -Recurse -Force
Remove-Item $StageSed -Recurse -Force

$exeMb = [Math]::Round((Get-Item $OutExe).Length / 1MB, 2)
Write-Host "`nBERHASIL! Paket Lengkap eRapor PK v$AppVersion ($bundledNodeLabel) selesai:" -ForegroundColor Green
Write-Host "  - $OutExe ($exeMb MB)" -ForegroundColor Green
Write-Host "  - $FullZip ($zipMb MB)" -ForegroundColor Green
