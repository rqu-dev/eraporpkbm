#requires -Version 5.1
param(
  [string]$DefaultDir = ""
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$ScriptDir = $PSScriptRoot
$BuildMetaFile = Join-Path $ScriptDir "build-info.json"
$AppVersion = "1.0.0"
$BuildStamp = (Get-Date -Format "dd MMM yyyy HH:mm")
if (Test-Path $BuildMetaFile) {
  try {
    $meta = Get-Content $BuildMetaFile -Raw | ConvertFrom-Json
    if ($meta.version) { $AppVersion = [string]$meta.version }
    if ($meta.builtAt) { $BuildStamp = [string]$meta.builtAt }
  } catch {}
}

$candidates = @(
  $DefaultDir,
  $env:ERAPOR_DEFAULT_DIR,
  (Split-Path -Parent $ScriptDir),
  (Get-Location).Path,
  "D:\eraporpkbm",
  "C:\eraporpkbm"
) | Where-Object { $_ -and (Test-Path (Join-Path $_ "package.json")) }
$initialDir = if ($candidates.Count -gt 0) { $candidates[0] } else { "D:\eraporpkbm" }

# Brand Colors (eRapor PK: Navy #153B68 + Toska #72E0CF)
$Navy    = [System.Drawing.Color]::FromArgb(21, 59, 104)
$Toska   = [System.Drawing.Color]::FromArgb(114, 224, 207)
$Bg      = [System.Drawing.Color]::FromArgb(245, 248, 252)
$CardBg  = [System.Drawing.Color]::White
$Border  = [System.Drawing.Color]::FromArgb(226, 232, 240)
$Blue    = [System.Drawing.Color]::FromArgb(37, 99, 235)
$Green   = [System.Drawing.Color]::FromArgb(22, 163, 74)
$Amber   = [System.Drawing.Color]::FromArgb(217, 119, 6)
$Red     = [System.Drawing.Color]::FromArgb(220, 38, 38)
$Muted   = [System.Drawing.Color]::FromArgb(100, 116, 139)

$form = New-Object System.Windows.Forms.Form
$form.Text = "eRapor PK Installer v$AppVersion"
$form.Size = New-Object System.Drawing.Size(580, 560)
$form.StartPosition = "CenterScreen"
$form.FormBorderStyle = "FixedDialog"
$form.MaximizeBox = $false
$form.BackColor = $Bg
$form.Font = New-Object System.Drawing.Font("Segoe UI", 9)

# Header
$header = New-Object System.Windows.Forms.Panel
$header.Dock = "Top"
$header.Height = 84
$header.BackColor = $Navy
$form.Controls.Add($header)

$accentBar = New-Object System.Windows.Forms.Panel
$accentBar.Dock = "Bottom"
$accentBar.Height = 3
$accentBar.BackColor = $Toska
$header.Controls.Add($accentBar)

$badgeLogo = New-Object System.Windows.Forms.Label
$badgeLogo.Text = "PK"
$badgeLogo.Font = New-Object System.Drawing.Font("Segoe UI", 14, [System.Drawing.FontStyle]::Bold)
$badgeLogo.ForeColor = $Navy
$badgeLogo.BackColor = $Toska
$badgeLogo.TextAlign = "MiddleCenter"
$badgeLogo.Location = New-Object System.Drawing.Point(20, 18)
$badgeLogo.Size = New-Object System.Drawing.Size(44, 44)
$header.Controls.Add($badgeLogo)

$lblTitle = New-Object System.Windows.Forms.Label
$lblTitle.Text = "eRapor PK Setup"
$lblTitle.ForeColor = [System.Drawing.Color]::White
$lblTitle.Font = New-Object System.Drawing.Font("Segoe UI", 15, [System.Drawing.FontStyle]::Bold)
$lblTitle.Location = New-Object System.Drawing.Point(76, 16)
$lblTitle.AutoSize = $true
$header.Controls.Add($lblTitle)

$lblSub = New-Object System.Windows.Forms.Label
$lblSub.Text = "Build v$AppVersion  ·  $BuildStamp  ·  Pendidikan Kesetaraan"
$lblSub.ForeColor = [System.Drawing.Color]::FromArgb(191, 219, 254)
$lblSub.Font = New-Object System.Drawing.Font("Segoe UI", 8.5)
$lblSub.Location = New-Object System.Drawing.Point(77, 46)
$lblSub.AutoSize = $true
$header.Controls.Add($lblSub)

# Folder Row
$lblDir = New-Object System.Windows.Forms.Label
$lblDir.Text = "Lokasi Folder eRapor PK"
$lblDir.ForeColor = $Muted
$lblDir.Font = New-Object System.Drawing.Font("Segoe UI", 8.2, [System.Drawing.FontStyle]::Bold)
$lblDir.Location = New-Object System.Drawing.Point(22, 98)
$lblDir.AutoSize = $true
$form.Controls.Add($lblDir)

$txtDir = New-Object System.Windows.Forms.TextBox
$txtDir.Text = $initialDir
$txtDir.Location = New-Object System.Drawing.Point(22, 118)
$txtDir.Size = New-Object System.Drawing.Size(372, 24)
$form.Controls.Add($txtDir)

$btnBrowse = New-Object System.Windows.Forms.Button
$btnBrowse.Text = "Ubah…"
$btnBrowse.Location = New-Object System.Drawing.Point(402, 116)
$btnBrowse.Size = New-Object System.Drawing.Size(66, 26)
$form.Controls.Add($btnBrowse)

$lblPort = New-Object System.Windows.Forms.Label
$lblPort.Text = "Port"
$lblPort.ForeColor = $Muted
$lblPort.Font = New-Object System.Drawing.Font("Segoe UI", 8.2, [System.Drawing.FontStyle]::Bold)
$lblPort.Location = New-Object System.Drawing.Point(478, 98)
$lblPort.AutoSize = $true
$form.Controls.Add($lblPort)

$numPort = New-Object System.Windows.Forms.NumericUpDown
$numPort.Minimum = 1024; $numPort.Maximum = 65535; $numPort.Value = 5000
$numPort.Location = New-Object System.Drawing.Point(478, 118)
$numPort.Size = New-Object System.Drawing.Size(64, 24)
$form.Controls.Add($numPort)

# Checklist Card
$card = New-Object System.Windows.Forms.Panel
$card.BackColor = $CardBg
$card.BorderStyle = "FixedSingle"
$card.Location = New-Object System.Drawing.Point(22, 156)
$card.Size = New-Object System.Drawing.Size(520, 238)
$form.Controls.Add($card)

$cardHead = New-Object System.Windows.Forms.Label
$cardHead.Text = "CHECKLIST KELENGKAPAN SISTEM"
$cardHead.ForeColor = $Muted
$cardHead.Font = New-Object System.Drawing.Font("Segoe UI", 7.8, [System.Drawing.FontStyle]::Bold)
$cardHead.Location = New-Object System.Drawing.Point(14, 12)
$cardHead.AutoSize = $true
$card.Controls.Add($cardHead)

function New-CheckRow([int]$y, [string]$title, [string]$sub, [bool]$hasAction, [string]$actionText) {
  $ico = New-Object System.Windows.Forms.Label
  $ico.Text = "○"
  $ico.Font = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)
  $ico.ForeColor = $Muted
  $ico.Location = New-Object System.Drawing.Point(14, $y)
  $ico.Size = New-Object System.Drawing.Size(26, 26)
  $ico.TextAlign = "MiddleCenter"
  $card.Controls.Add($ico)

  $lblT = New-Object System.Windows.Forms.Label
  $lblT.Text = $title
  $lblT.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
  $lblT.Location = New-Object System.Drawing.Point(46, ($y - 2))
  $lblT.Size = New-Object System.Drawing.Size(310, 18)
  $card.Controls.Add($lblT)

  $lblS = New-Object System.Windows.Forms.Label
  $lblS.Text = $sub
  $lblS.ForeColor = $Muted
  $lblS.Font = New-Object System.Drawing.Font("Segoe UI", 8.2)
  $lblS.Location = New-Object System.Drawing.Point(46, ($y + 17))
  $lblS.Size = New-Object System.Drawing.Size(330, 16)
  $card.Controls.Add($lblS)

  $btn = $null
  if ($hasAction) {
    $btn = New-Object System.Windows.Forms.Button
    $btn.Text = $actionText
    $btn.Location = New-Object System.Drawing.Point(392, ($y + 2))
    $btn.Size = New-Object System.Drawing.Size(112, 26)
    $btn.Font = New-Object System.Drawing.Font("Segoe UI", 8)
    $card.Controls.Add($btn)
  }

  return @{ Icon = $ico; Title = $lblT; Sub = $lblS; Action = $btn }
}

$rowNode     = New-CheckRow 38  "Node.js LTS (>= 20)"          "Memeriksa…" $true  "Unduh / Update"
$rowChrome   = New-CheckRow 82  "Chrome / Chromium PDF"        "Memeriksa…" $true  "Unduh / Update"
$rowProject  = New-CheckRow 126 "Berkas Proyek & Build"        "Memeriksa…" $false ""
$rowData     = New-CheckRow 170 "Database & Data Lama (Aman)"  "Memeriksa…" $false ""

$chkShortcut = New-Object System.Windows.Forms.CheckBox
$chkShortcut.Text = "Buat shortcut 'eRapor PK' di Desktop"
$chkShortcut.Checked = $true
$chkShortcut.Location = New-Object System.Drawing.Point(16, 208)
$chkShortcut.AutoSize = $true
$card.Controls.Add($chkShortcut)

# Progress & Status
$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Text = "Siap memeriksa kelengkapan sistem."
$lblStatus.ForeColor = $Muted
$lblStatus.Location = New-Object System.Drawing.Point(22, 408)
$lblStatus.Size = New-Object System.Drawing.Size(450, 18)
$form.Controls.Add($lblStatus)

$lblPct = New-Object System.Windows.Forms.Label
$lblPct.Text = "0%"
$lblPct.Font = New-Object System.Drawing.Font("Segoe UI", 8.5, [System.Drawing.FontStyle]::Bold)
$lblPct.TextAlign = "MiddleRight"
$lblPct.Location = New-Object System.Drawing.Point(480, 408)
$lblPct.Size = New-Object System.Drawing.Size(62, 18)
$form.Controls.Add($lblPct)

$progress = New-Object System.Windows.Forms.ProgressBar
$progress.Location = New-Object System.Drawing.Point(22, 430)
$progress.Size = New-Object System.Drawing.Size(520, 14)
$progress.Minimum = 0; $progress.Maximum = 100
$form.Controls.Add($progress)

# Bottom Buttons
$btnRecheck = New-Object System.Windows.Forms.Button
$btnRecheck.Text = "Periksa Ulang"
$btnRecheck.Location = New-Object System.Drawing.Point(22, 464)
$btnRecheck.Size = New-Object System.Drawing.Size(106, 36)
$form.Controls.Add($btnRecheck)

$btnInstall = New-Object System.Windows.Forms.Button
$btnInstall.Text = "Pasang / Perbarui eRapor PK"
$btnInstall.Location = New-Object System.Drawing.Point(198, 464)
$btnInstall.Size = New-Object System.Drawing.Size(210, 36)
$btnInstall.BackColor = $Blue
$btnInstall.ForeColor = [System.Drawing.Color]::White
$btnInstall.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
$btnInstall.FlatStyle = "Flat"
$form.Controls.Add($btnInstall)

$btnLaunch = New-Object System.Windows.Forms.Button
$btnLaunch.Text = "Buka Aplikasi"
$btnLaunch.Location = New-Object System.Drawing.Point(416, 464)
$btnLaunch.Size = New-Object System.Drawing.Size(126, 36)
$btnLaunch.Enabled = $false
$form.Controls.Add($btnLaunch)

function Set-RowState($row, [string]$icon, [System.Drawing.Color]$color, [string]$subText) {
  $row.Icon.Text = $icon
  $row.Icon.ForeColor = $color
  $row.Sub.Text = $subText
}

function Run-Checks {
  # 1. Node.js
  $nodeOk = $false
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  if ($nodeCmd) {
    $nv = (& node -v).Trim()
    $major = 0
    if ($nv -match '^v(\d+)\.') { $major = [int]$Matches[1] }
    if ($major -ge 20) {
      Set-RowState $rowNode "✔" $Green "Terpasang $nv — Siap digunakan"
      $rowNode.Action.Text = "Perbarui"
      $nodeOk = $true
    } else {
      Set-RowState $rowNode "!" $Amber "Terpasang $nv — disarankan >= v20 LTS"
      $rowNode.Action.Text = "Perbarui LTS"
    }
  } else {
    Set-RowState $rowNode "✕" $Red "Belum terpasang — klik Unduh / Update"
    $rowNode.Action.Text = "Unduh Otomatis"
  }

  # 2. Chrome / Chromium
  $chromePaths = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  )
  $chromeExe = $chromePaths | Where-Object { Test-Path $_ } | Select-Object -First 1
  $pwCache = Join-Path $env:LOCALAPPDATA "ms-playwright"
  $hasPw = (Test-Path $pwCache) -and (Get-ChildItem $pwCache -Filter "chromium*" -ErrorAction SilentlyContinue)
  if ($chromeExe) {
    $cv = (Get-Item $chromeExe).VersionInfo.ProductVersion
    Set-RowState $rowChrome "✔" $Green "Google Chrome v$cv terdeteksi"
    $rowChrome.Action.Text = "Perbarui"
  } elseif ($hasPw) {
    Set-RowState $rowChrome "✔" $Green "Chromium PDF Playwright terpasang"
    $rowChrome.Action.Text = "Perbarui"
  } else {
    Set-RowState $rowChrome "!" $Amber "Belum ada — akan diunduh otomatis saat instalasi"
    $rowChrome.Action.Text = "Unduh Otomatis"
  }

  # 3. Project Folder
  $proj = $txtDir.Text.Trim()
  $pkgPath = Join-Path $proj "package.json"
  if ($proj -and (Test-Path $pkgPath)) {
    $pkg = Get-Content $pkgPath -Raw | ConvertFrom-Json
    Set-RowState $rowProject "✔" $Green "$($pkg.name) v$($pkg.version) ditemukan"
    $projOk = $true
  } else {
    Set-RowState $rowProject "✕" $Red "package.json tidak ditemukan di lokasi ini"
    $projOk = $false
  }

  # 4. Data preservation
  $dbDir = Join-Path $proj "data"
  if (Test-Path $dbDir) {
    Set-RowState $rowData "✔" $Green "Folder data ditemukan — aman & tidak ditimpa"
  } else {
    Set-RowState $rowData "✔" $Green "Instalasi bersih — database dibuat otomatis"
  }

  $lblStatus.Text = if ($projOk) { "Pemeriksaan selesai. Siap memasang / memperbarui." } else { "Pilih folder proyek eRapor PK yang valid." }
  $btnInstall.Enabled = $projOk
}

function Install-Or-Update-Node {
  $winget = Get-Command winget -ErrorAction SilentlyContinue
  $lblStatus.Text = "Mengunduh / memperbarui Node.js LTS otomatis…"
  [System.Windows.Forms.Application]::DoEvents()
  if ($winget) {
    $p = Start-Process -FilePath "winget" -ArgumentList @("install", "--id", "OpenJS.NodeJS.LTS", "-e", "--accept-package-agreements", "--accept-source-agreements") -Wait -PassThru
    if ($p.ExitCode -eq 0) {
      $lblStatus.Text = "Node.js LTS berhasil dipasang / diperbarui."
    } else {
      $p2 = Start-Process -FilePath "winget" -ArgumentList @("upgrade", "--id", "OpenJS.NodeJS.LTS", "-e", "--accept-package-agreements", "--accept-source-agreements") -Wait -PassThru
      $lblStatus.Text = "Node.js selesai (kode $($p2.ExitCode))."
    }
  } else {
    Start-Process "https://nodejs.org/en/download"
    $lblStatus.Text = "Membuka halaman resmi Node.js LTS."
  }
  Run-Checks
}

function Install-Or-Update-Chrome {
  $winget = Get-Command winget -ErrorAction SilentlyContinue
  $lblStatus.Text = "Mengunduh / memperbarui Google Chrome otomatis…"
  [System.Windows.Forms.Application]::DoEvents()
  if ($winget) {
    $p = Start-Process -FilePath "winget" -ArgumentList @("install", "--id", "Google.Chrome", "-e", "--accept-package-agreements", "--accept-source-agreements") -Wait -PassThru
    if ($p.ExitCode -ne 0) {
      $null = Start-Process -FilePath "winget" -ArgumentList @("upgrade", "--id", "Google.Chrome", "-e", "--accept-package-agreements", "--accept-source-agreements") -Wait -PassThru
    }
    $lblStatus.Text = "Google Chrome siap digunakan."
  } elseif (Get-Command npx.cmd -ErrorAction SilentlyContinue) {
    $null = Start-Process -FilePath "npx.cmd" -ArgumentList @("playwright", "install", "chromium") -Wait -PassThru
    $lblStatus.Text = "Chromium PDF Playwright berhasil diperbarui."
  } else {
    Start-Process "https://www.google.com/chrome/"
    $lblStatus.Text = "Membuka halaman resmi Google Chrome."
  }
  Run-Checks
}

$rowNode.Action.Add_Click({ Install-Or-Update-Node })
$rowChrome.Action.Add_Click({ Install-Or-Update-Chrome })
$btnRecheck.Add_Click({ Run-Checks })

$btnBrowse.Add_Click({
  $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
  if (Test-Path $txtDir.Text) { $dlg.SelectedPath = $txtDir.Text }
  if ($dlg.ShowDialog() -eq "OK") {
    $txtDir.Text = $dlg.SelectedPath
    Run-Checks
  }
})

$btnInstall.Add_Click({
  $proj = $txtDir.Text.Trim()
  $port = [int]$numPort.Value
  $btnInstall.Enabled = $false; $btnRecheck.Enabled = $false
  try {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
      $progress.Value = 15
      Install-Or-Update-Node
    }
    $progress.Value = 35
    $lblStatus.Text = "Menyiapkan instalasi & build produksi eRapor PK…"
    [System.Windows.Forms.Application]::DoEvents()

    $destInst = Join-Path $proj "installer"
    if (-not (Test-Path $destInst)) { New-Item -ItemType Directory -Path $destInst | Out-Null }
    foreach ($f in @("install-windows.ps1", "start-eraporpk.bat", "stop-eraporpk.bat", "README-WINDOWS.md")) {
      $src = Join-Path $ScriptDir $f
      $dst = Join-Path $destInst $f
      if ((Test-Path $src) -and ($src -ne $dst)) { Copy-Item $src $dst -Force }
    }

    $argsList = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", (Join-Path $destInst "install-windows.ps1"), "-Port", "$port")
    if (-not $chkShortcut.Checked) { $argsList += "-NoShortcut" }
    $psExe = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
    if (-not (Test-Path $psExe)) { $psExe = "powershell.exe" }
    $proc = Start-Process -FilePath $psExe -ArgumentList $argsList -WorkingDirectory $proj -Wait -PassThru

    $progress.Value = 100
    $lblPct.Text = "100%"
    if ($proc.ExitCode -eq 0) {
      $lblStatus.Text = "Selesai! eRapor PK v$AppVersion siap dijalankan di http://localhost:$port"
      $btnLaunch.Enabled = $true
      Run-Checks
    } else {
      $lblStatus.Text = "Instalasi berhenti dengan kode $($proc.ExitCode)."
    }
  } finally {
    $btnInstall.Enabled = $true; $btnRecheck.Enabled = $true
  }
})

$btnLaunch.Add_Click({
  $proj = $txtDir.Text.Trim()
  $launcher = Join-Path $proj "installer\start-eraporpk.bat"
  if (Test-Path $launcher) { Start-Process -FilePath $launcher -WorkingDirectory $proj }
})

$form.Add_Shown({ Run-Checks })
[void]$form.ShowDialog()
