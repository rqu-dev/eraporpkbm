#requires -Version 5.1
$ErrorActionPreference = "Stop"

$InstallerDir = $PSScriptRoot
$ProjectRoot = Split-Path -Parent $InstallerDir
$DistDir = Join-Path $InstallerDir "dist"
if (-not (Test-Path $DistDir)) {
  New-Item -ItemType Directory -Path $DistDir | Out-Null
}

# Baca versi langsung dari package.json
$pkgJson = Get-Content (Join-Path $ProjectRoot "package.json") -Raw | ConvertFrom-Json
$AppVersion = [string]$pkgJson.version
$BuiltAt = (Get-Date -Format "yyyy-MM-dd HH:mm")

# Tulis metadata build untuk UI installer
$buildInfo = [ordered]@{
  name = "eRapor PK"
  version = $AppVersion
  builtAt = $BuiltAt
} | ConvertTo-Json
Set-Content -Path (Join-Path $InstallerDir "build-info.json") -Value $buildInfo -Encoding UTF8

$OutExe = Join-Path $DistDir "eRaporPK-Setup-v$AppVersion.exe"
$AliasExe = Join-Path $DistDir "eRaporPK-Setup.exe"
$SedFile = Join-Path $DistDir "eraporpk.sed"

$files = @(
  "bootstrap.cmd",
  "setup-gui.ps1",
  "build-info.json",
  "install-windows.ps1",
  "start-eraporpk.vbs",
  "start-eraporpk.bat",
  "stop-eraporpk.bat",
  "README-WINDOWS.md"
)

foreach ($f in $files) {
  $full = Join-Path $InstallerDir $f
  if (-not (Test-Path $full)) {
    Write-Error "Berkas sumber tidak ditemukan: $full"
    exit 1
  }
}

$fileDefs = @()
$fileRefs = @()
for ($i = 0; $i -lt $files.Count; $i++) {
  $fileDefs += "FILE$i=`"$($files[$i])`""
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
  "InstallPrompt=Buka Installer eRapor PK v$AppVersion (Build $BuiltAt)?",
  "DisplayLicense=",
  "FinishMessage=",
  "TargetName=$OutExe",
  "FriendlyName=eRapor PK Setup v$AppVersion",
  "AppLaunched=cmd.exe /c bootstrap.cmd",
  "PostInstallCmd=<None>",
  "AdminQuietInstCmd=",
  "UserQuietInstCmd=",
  $fileDefs,
  "[SourceFiles]",
  "SourceFiles0=$InstallerDir\",
  "[SourceFiles0]",
  $fileRefs
)

Set-Content -Path $SedFile -Value $sedLines -Encoding ASCII
Write-Host "Membangun 1 file gabungan eRaporPK-Setup-v$AppVersion.exe..." -ForegroundColor Yellow

$proc = Start-Process -FilePath "iexpress.exe" -ArgumentList @("/N", "/Q", $SedFile) -Wait -PassThru
if ($proc.ExitCode -ne 0 -or -not (Test-Path $OutExe)) {
  Write-Error "Gagal membangun eRaporPK-Setup-v$AppVersion.exe (exit code: $($proc.ExitCode))."
  exit 1
}

Copy-Item -Path $OutExe -Destination $AliasExe -Force
$sizeKb = [Math]::Round((Get-Item $OutExe).Length / 1KB, 1)
Write-Host "BERHASIL! Installer gabungan dibuat:" -ForegroundColor Green
Write-Host "  - $OutExe ($sizeKb KB)" -ForegroundColor Green
Write-Host "  - $AliasExe ($sizeKb KB)" -ForegroundColor Green
