#requires -Version 5.1
param(
  [string]$DefaultDir = "",
  [string]$BundleZip = ""
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.Windows.Forms.Application]::EnableVisualStyles()

$ScriptDir = $PSScriptRoot
$DeveloperUrl = "https://github.com/rqu-dev/eraporpkbm"
$BuildMetaFile = Join-Path $ScriptDir "build-info.json"
$AppVersion = "1.1.2"
$BuildStamp = (Get-Date -Format "dd MMM yyyy HH:mm")
if (Test-Path $BuildMetaFile) {
  try {
    $meta = Get-Content $BuildMetaFile -Raw | ConvertFrom-Json
    if ($meta.version) { $AppVersion = [string]$meta.version }
    if ($meta.builtAt) { $BuildStamp = [string]$meta.builtAt }
  } catch {}
}

$hasBundle = ($BundleZip -and (Test-Path $BundleZip))
$candidates = @(
  $DefaultDir,
  $env:ERAPOR_DEFAULT_DIR,
  (Split-Path -Parent $ScriptDir),
  (Get-Location).Path,
  "C:\eraporpkbm",
  "D:\eraporpkbm"
) | Where-Object { $_ -and (Test-Path (Join-Path $_ "package.json")) }
$initialDir = if ($candidates.Count -gt 0) { $candidates[0] } else { "C:\eraporpkbm" }

# Brand Colors (eRapor PK: Navy #153B68 + Toska #72E0CF)
$Navy     = [System.Drawing.Color]::FromArgb(21, 59, 104)
$NavyDark = [System.Drawing.Color]::FromArgb(14, 40, 71)
$Toska    = [System.Drawing.Color]::FromArgb(114, 224, 207)
$Bg       = [System.Drawing.Color]::FromArgb(238, 242, 247)
$CardBg   = [System.Drawing.Color]::White
$Blue     = [System.Drawing.Color]::FromArgb(29, 78, 216)
$Green    = [System.Drawing.Color]::FromArgb(21, 128, 61)
$Amber    = [System.Drawing.Color]::FromArgb(180, 83, 9)
$Red      = [System.Drawing.Color]::FromArgb(185, 28, 28)
$Muted    = [System.Drawing.Color]::FromArgb(100, 116, 139)

function Find-SupportedBrowser {
  $browsers = @(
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
  foreach ($b in $browsers) {
    if ($b.Path -and (Test-Path $b.Path)) { return $b }
  }
  $pwCache = Join-Path $env:LOCALAPPDATA "ms-playwright"
  if ((Test-Path $pwCache) -and (Get-ChildItem $pwCache -Filter "chromium*" -ErrorAction SilentlyContinue)) {
    return @{ Name = "Chromium Playwright"; Path = $pwCache }
  }
  return $null
}

function New-LogoBitmap([int]$size) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $s = $size / 64.0

  $gp = New-Object System.Drawing.Drawing2D.GraphicsPath
  $r = 16 * $s; $d = $r * 2
  $gp.AddArc(2*$s, 2*$s, $d, $d, 180, 90)
  $gp.AddArc((62*$s)-$d, 2*$s, $d, $d, 270, 90)
  $gp.AddArc((62*$s)-$d, (62*$s)-$d, $d, $d, 0, 90)
  $gp.AddArc(2*$s, (62*$s)-$d, $d, $d, 90, 90)
  $gp.CloseFigure()

  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.PointF(0, 0)),
    (New-Object System.Drawing.PointF($size, $size)),
    [System.Drawing.Color]::FromArgb(255, 30, 82, 142),
    $NavyDark
  )
  $g.FillPath($bgBrush, $gp)

  $book = New-Object System.Drawing.Drawing2D.GraphicsPath
  $book.AddBezier((13*$s),(18.5*$s), (20.5*$s),(16.5*$s), (26.5*$s),(18.8*$s), (32*$s),(22.8*$s))
  $book.AddBezier((32*$s),(22.8*$s), (37.5*$s),(18.8*$s), (43.5*$s),(16.5*$s), (51*$s),(18.5*$s))
  $book.AddLine((51*$s),(18.5*$s), (51*$s),(35.5*$s))
  $book.AddBezier((51*$s),(35.5*$s), (43.5*$s),(33.5*$s), (37.5*$s),(35.8*$s), (32*$s),(39.8*$s))
  $book.AddBezier((32*$s),(39.8*$s), (26.5*$s),(35.8*$s), (20.5*$s),(33.5*$s), (13*$s),(35.5*$s))
  $book.CloseFigure()
  $wPen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, [float](2.6*$s))
  $wPen.LineJoin = "Round"
  $g.DrawPath($wPen, $book)

  $tPen = New-Object System.Drawing.Pen($Toska, [float](2.4*$s))
  $tPen.StartCap = "Round"; $tPen.EndCap = "Round"
  $g.DrawLine($tPen, (32*$s), (23*$s), (32*$s), (39*$s))
  $g.DrawLine($tPen, (19.5*$s), (24.5*$s), (26*$s), (24.5*$s))
  $g.DrawLine($tPen, (19.5*$s), (29.8*$s), (26*$s), (29.8*$s))
  $g.DrawLine($tPen, (38*$s), (24.5*$s), (44.5*$s), (24.5*$s))
  $g.DrawLine($tPen, (38*$s), (29.8*$s), (44.5*$s), (29.8*$s))

  $font = New-Object System.Drawing.Font("Segoe UI", [float](11.2*$s), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = "Center"; $sf.LineAlignment = "Center"
  $g.DrawString("PK", $font, [System.Drawing.Brushes]::White, (New-Object System.Drawing.RectangleF(0, (42*$s), $size, (16*$s))), $sf)

  $font.Dispose(); $sf.Dispose(); $tPen.Dispose(); $wPen.Dispose(); $book.Dispose(); $bgBrush.Dispose(); $gp.Dispose(); $g.Dispose()
  return $bmp
}

$form = New-Object System.Windows.Forms.Form
$form.Text = "eRapor PK Setup v$AppVersion"
$form.Size = New-Object System.Drawing.Size(640, 640)
$form.StartPosition = "CenterScreen"
$form.FormBorderStyle = "FixedDialog"
$form.MaximizeBox = $false
$form.BackColor = $Bg
$form.Font = New-Object System.Drawing.Font("Segoe UI", 9)

$icoCandidates = @(
  (Join-Path $ScriptDir "icon.ico"),
  (Join-Path (Split-Path -Parent $ScriptDir) "installer-tauri\src-tauri\icons\icon.ico")
)
foreach ($ic in $icoCandidates) {
  if (Test-Path $ic) { try { $form.Icon = New-Object System.Drawing.Icon($ic); break } catch {} }
}

# Header
$header = New-Object System.Windows.Forms.Panel
$header.Dock = "Top"; $header.Height = 82; $header.BackColor = $Navy
$form.Controls.Add($header)

$accentBar = New-Object System.Windows.Forms.Panel
$accentBar.Dock = "Bottom"; $accentBar.Height = 3; $accentBar.BackColor = $Toska
$header.Controls.Add($accentBar)

$picLogo = New-Object System.Windows.Forms.PictureBox
$picLogo.Image = New-LogoBitmap 52
$picLogo.SizeMode = "StretchImage"
$picLogo.Location = New-Object System.Drawing.Point(22, 14)
$picLogo.Size = New-Object System.Drawing.Size(48, 48)
$picLogo.BackColor = [System.Drawing.Color]::Transparent
$header.Controls.Add($picLogo)

$lblTitle = New-Object System.Windows.Forms.Label
$lblTitle.Text = "eRapor PK Setup"
$lblTitle.ForeColor = [System.Drawing.Color]::White
$lblTitle.Font = New-Object System.Drawing.Font("Segoe UI", 15, [System.Drawing.FontStyle]::Bold)
$lblTitle.Location = New-Object System.Drawing.Point(82, 15)
$lblTitle.AutoSize = $true
$header.Controls.Add($lblTitle)

$lblSub = New-Object System.Windows.Forms.Label
$lblSub.Text = "Pendidikan Kesetaraan (Paket A / B / C)  ·  Berjalan di Latar Belakang"
$lblSub.ForeColor = [System.Drawing.Color]::FromArgb(203, 213, 225)
$lblSub.Font = New-Object System.Drawing.Font("Segoe UI", 8.5)
$lblSub.Location = New-Object System.Drawing.Point(83, 44)
$lblSub.AutoSize = $true
$header.Controls.Add($lblSub)

$lblVer = New-Object System.Windows.Forms.Label
$lblVer.Text = "v$AppVersion · $BuildStamp"
$lblVer.ForeColor = $Toska
$lblVer.Font = New-Object System.Drawing.Font("Segoe UI", 8, [System.Drawing.FontStyle]::Bold)
$lblVer.Location = New-Object System.Drawing.Point(445, 30)
$lblVer.Size = New-Object System.Drawing.Size(160, 20)
$lblVer.TextAlign = "MiddleRight"
$header.Controls.Add($lblVer)

# Folder Row
$lblDir = New-Object System.Windows.Forms.Label
$lblDir.Text = "FOLDER INSTALASI ERAPOR PK"
$lblDir.ForeColor = $Muted
$lblDir.Font = New-Object System.Drawing.Font("Segoe UI", 7.8, [System.Drawing.FontStyle]::Bold)
$lblDir.Location = New-Object System.Drawing.Point(22, 96)
$lblDir.AutoSize = $true
$form.Controls.Add($lblDir)

$txtDir = New-Object System.Windows.Forms.TextBox
$txtDir.Text = $initialDir
$txtDir.Location = New-Object System.Drawing.Point(22, 114)
$txtDir.Size = New-Object System.Drawing.Size(412, 26)
$form.Controls.Add($txtDir)

$btnBrowse = New-Object System.Windows.Forms.Button
$btnBrowse.Text = "Ubah…"
$btnBrowse.Location = New-Object System.Drawing.Point(442, 113)
$btnBrowse.Size = New-Object System.Drawing.Size(68, 27)
$form.Controls.Add($btnBrowse)

$lblPort = New-Object System.Windows.Forms.Label
$lblPort.Text = "PORT"
$lblPort.ForeColor = $Muted
$lblPort.Font = New-Object System.Drawing.Font("Segoe UI", 7.8, [System.Drawing.FontStyle]::Bold)
$lblPort.Location = New-Object System.Drawing.Point(520, 96)
$lblPort.AutoSize = $true
$form.Controls.Add($lblPort)

$numPort = New-Object System.Windows.Forms.NumericUpDown
$numPort.Minimum = 1024; $numPort.Maximum = 65535; $numPort.Value = 5000
$numPort.Location = New-Object System.Drawing.Point(520, 114)
$numPort.Size = New-Object System.Drawing.Size(82, 26)
$form.Controls.Add($numPort)

# Checklist Card
$card = New-Object System.Windows.Forms.Panel
$card.BackColor = $CardBg; $card.BorderStyle = "FixedSingle"
$card.Location = New-Object System.Drawing.Point(22, 152)
$card.Size = New-Object System.Drawing.Size(580, 206)
$form.Controls.Add($card)

$cardHead = New-Object System.Windows.Forms.Label
$cardHead.Text = "CHECKLIST KELENGKAPAN SISTEM"
$cardHead.ForeColor = $Muted
$cardHead.Font = New-Object System.Drawing.Font("Segoe UI", 7.6, [System.Drawing.FontStyle]::Bold)
$cardHead.Location = New-Object System.Drawing.Point(14, 10)
$cardHead.AutoSize = $true
$card.Controls.Add($cardHead)

function New-CheckRow([int]$y, [string]$title, [string]$sub, [bool]$hasAction, [string]$actionText) {
  $ico = New-Object System.Windows.Forms.Label
  $ico.Text = "○"; $ico.Font = New-Object System.Drawing.Font("Segoe UI", 11, [System.Drawing.FontStyle]::Bold)
  $ico.ForeColor = $Muted; $ico.Location = New-Object System.Drawing.Point(12, $y)
  $ico.Size = New-Object System.Drawing.Size(26, 26); $ico.TextAlign = "MiddleCenter"
  $card.Controls.Add($ico)

  $lblT = New-Object System.Windows.Forms.Label
  $lblT.Text = $title; $lblT.Font = New-Object System.Drawing.Font("Segoe UI", 9.2, [System.Drawing.FontStyle]::Bold)
  $lblT.Location = New-Object System.Drawing.Point(44, ($y - 1)); $lblT.Size = New-Object System.Drawing.Size(390, 18)
  $card.Controls.Add($lblT)

  $lblS = New-Object System.Windows.Forms.Label
  $lblS.Text = $sub; $lblS.ForeColor = $Muted; $lblS.Font = New-Object System.Drawing.Font("Segoe UI", 8)
  $lblS.Location = New-Object System.Drawing.Point(44, ($y + 17)); $lblS.Size = New-Object System.Drawing.Size(415, 16)
  $card.Controls.Add($lblS)

  $btn = $null
  if ($hasAction) {
    $btn = New-Object System.Windows.Forms.Button
    $btn.Text = $actionText; $btn.Location = New-Object System.Drawing.Point(474, ($y + 2))
    $btn.Size = New-Object System.Drawing.Size(90, 26); $btn.Font = New-Object System.Drawing.Font("Segoe UI", 8)
    $card.Controls.Add($btn)
  }

  return @{ Icon = $ico; Title = $lblT; Sub = $lblS; Action = $btn }
}

$rowNode    = New-CheckRow 34  "Node.js LTS (>= 20)"                        "Memeriksa…" $true  "Pasang"
$rowBrowser = New-CheckRow 76  "Browser PDF (Chromium/Chrome/Edge/Brave)"   "Memeriksa…" $true  "Pasang"
$rowProject = New-CheckRow 118 "Berkas Proyek & Build"                      "Memeriksa…" $false ""
$rowData    = New-CheckRow 160 "Database & Data Lama (Aman)"                "Memeriksa…" $false ""

# Progress + Embedded Log Box (everything stays INSIDE the setup box!)
$statusBox = New-Object System.Windows.Forms.Panel
$statusBox.BackColor = $CardBg; $statusBox.BorderStyle = "FixedSingle"
$statusBox.Location = New-Object System.Drawing.Point(22, 370)
$statusBox.Size = New-Object System.Drawing.Size(580, 128)
$form.Controls.Add($statusBox)

$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Text = "Siap memeriksa kelengkapan sistem."
$lblStatus.Location = New-Object System.Drawing.Point(12, 8)
$lblStatus.Size = New-Object System.Drawing.Size(490, 18)
$statusBox.Controls.Add($lblStatus)

$lblPct = New-Object System.Windows.Forms.Label
$lblPct.Text = "0%"
$lblPct.Font = New-Object System.Drawing.Font("Segoe UI", 8.5, [System.Drawing.FontStyle]::Bold)
$lblPct.TextAlign = "MiddleRight"
$lblPct.Location = New-Object System.Drawing.Point(510, 8)
$lblPct.Size = New-Object System.Drawing.Size(56, 18)
$statusBox.Controls.Add($lblPct)

$progress = New-Object System.Windows.Forms.ProgressBar
$progress.Location = New-Object System.Drawing.Point(12, 30)
$progress.Size = New-Object System.Drawing.Size(554, 10)
$progress.Minimum = 0; $progress.Maximum = 100
$statusBox.Controls.Add($progress)

$txtLog = New-Object System.Windows.Forms.TextBox
$txtLog.Multiline = $true; $txtLog.ReadOnly = $true; $txtLog.ScrollBars = "Vertical"
$txtLog.BackColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
$txtLog.ForeColor = [System.Drawing.Color]::FromArgb(203, 213, 225)
$txtLog.Font = New-Object System.Drawing.Font("Consolas", 8.2)
$txtLog.BorderStyle = "None"
$txtLog.Location = New-Object System.Drawing.Point(12, 48)
$txtLog.Size = New-Object System.Drawing.Size(554, 68)
$statusBox.Controls.Add($txtLog)

# Buttons Row
$btnRecheck = New-Object System.Windows.Forms.Button
$btnRecheck.Text = "Periksa Ulang"
$btnRecheck.Location = New-Object System.Drawing.Point(22, 512)
$btnRecheck.Size = New-Object System.Drawing.Size(112, 36)
$form.Controls.Add($btnRecheck)

$btnInstall = New-Object System.Windows.Forms.Button
$btnInstall.Text = "Pasang / Perbarui eRapor PK"
$btnInstall.Location = New-Object System.Drawing.Point(242, 512)
$btnInstall.Size = New-Object System.Drawing.Size(222, 36)
$btnInstall.BackColor = $Blue; $btnInstall.ForeColor = [System.Drawing.Color]::White
$btnInstall.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
$btnInstall.FlatStyle = "Flat"
$form.Controls.Add($btnInstall)

$btnLaunch = New-Object System.Windows.Forms.Button
$btnLaunch.Text = "Buka Aplikasi"
$btnLaunch.Location = New-Object System.Drawing.Point(474, 512)
$btnLaunch.Size = New-Object System.Drawing.Size(128, 36)
$btnLaunch.BackColor = $Green; $btnLaunch.ForeColor = [System.Drawing.Color]::White
$btnLaunch.FlatStyle = "Flat"
$btnLaunch.Enabled = $false
$form.Controls.Add($btnLaunch)

# Footer with Developer Link
$footer = New-Object System.Windows.Forms.Panel
$footer.Dock = "Bottom"; $footer.Height = 32; $footer.BackColor = $CardBg
$form.Controls.Add($footer)

$lblBgNote = New-Object System.Windows.Forms.Label
$lblBgNote.Text = "Server berjalan otomatis di latar belakang tanpa pop-up"
$lblBgNote.ForeColor = $Muted
$lblBgNote.Font = New-Object System.Drawing.Font("Segoe UI", 8)
$lblBgNote.Location = New-Object System.Drawing.Point(22, 8)
$lblBgNote.AutoSize = $true
$footer.Controls.Add($lblBgNote)

$lnkDev = New-Object System.Windows.Forms.LinkLabel
$lnkDev.Text = "Developer: github.com/rqu-dev/eraporpkbm"
$lnkDev.LinkColor = $Navy
$lnkDev.Font = New-Object System.Drawing.Font("Segoe UI", 8, [System.Drawing.FontStyle]::Bold)
$lnkDev.Location = New-Object System.Drawing.Point(360, 8)
$lnkDev.Size = New-Object System.Drawing.Size(244, 18)
$lnkDev.TextAlign = "MiddleRight"
$lnkDev.Add_LinkClicked({ Start-Process $DeveloperUrl })
$footer.Controls.Add($lnkDev)

function Add-Log([string]$msg) {
  $ts = (Get-Date).ToString("HH:mm:ss")
  $txtLog.AppendText("[$ts] $msg`r`n")
  $txtLog.SelectionStart = $txtLog.TextLength
  $txtLog.ScrollToCaret()
  [System.Windows.Forms.Application]::DoEvents()
}

function Set-RowState($row, [string]$icon, [System.Drawing.Color]$color, [string]$subText) {
  $row.Icon.Text = $icon
  $row.Icon.ForeColor = $color
  $row.Sub.Text = $subText
}

function Invoke-HiddenCommand([string]$filePath, [string]$arguments, [string]$workDir) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $filePath
  $psi.Arguments = $arguments
  if ($workDir) { $psi.WorkingDirectory = $workDir }
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true

  $proc = New-Object System.Diagnostics.Process
  $proc.StartInfo = $psi
  [void]$proc.Start()

  while (-not $proc.HasExited) {
    while (-not $proc.StandardOutput.EndOfStream) {
      $line = $proc.StandardOutput.ReadLine()
      if ($line) { Add-Log $line }
    }
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 80
  }
  $restOut = $proc.StandardOutput.ReadToEnd()
  if ($restOut) {
    foreach ($l in ($restOut -split "`r?`n")) { if ($l.Trim()) { Add-Log $l.Trim() } }
  }
  $restErr = $proc.StandardError.ReadToEnd()
  if ($restErr) {
    foreach ($l in ($restErr -split "`r?`n")) { if ($l.Trim()) { Add-Log $l.Trim() } }
  }
  return $proc.ExitCode
}

function Run-Checks {
  # 1. Node.js
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  if ($nodeCmd) {
    $nv = (& node -v).Trim()
    $major = 0
    if ($nv -match '^v(\d+)\.') { $major = [int]$Matches[1] }
    if ($major -ge 20) {
      Set-RowState $rowNode "✔" $Green "Terpasang $nv — tidak perlu auto-update"
      $rowNode.Action.Text = "Siap"; $rowNode.Action.Enabled = $false
    } else {
      Set-RowState $rowNode "!" $Amber "Terpasang $nv — disarankan >= v20 LTS"
      $rowNode.Action.Text = "Pasang"; $rowNode.Action.Enabled = $true
    }
  } else {
    Set-RowState $rowNode "✕" $Red "Belum terpasang — klik Pasang"
    $rowNode.Action.Text = "Pasang"; $rowNode.Action.Enabled = $true
  }

  # 2. Browser PDF: Chromium / Chrome / Edge / Brave
  $browser = Find-SupportedBrowser
  if ($browser) {
    Set-RowState $rowBrowser "✔" $Green "$($browser.Name) terdeteksi — tidak perlu auto-update/unduh"
    $rowBrowser.Action.Text = "Siap"; $rowBrowser.Action.Enabled = $false
  } else {
    Set-RowState $rowBrowser "!" $Amber "Belum terdeteksi — akan diunduh otomatis saat instalasi"
    $rowBrowser.Action.Text = "Pasang"; $rowBrowser.Action.Enabled = $true
  }

  # 3. Project Folder or Bundle
  $proj = $txtDir.Text.Trim()
  $pkgPath = Join-Path $proj "package.json"
  if ($proj -and (Test-Path $pkgPath)) {
    $pkg = Get-Content $pkgPath -Raw | ConvertFrom-Json
    Set-RowState $rowProject "✔" $Green "$($pkg.name) v$($pkg.version) ditemukan"
    $projOk = $true
  } elseif ($hasBundle) {
    Set-RowState $rowProject "✔" $Green "Paket lengkap siap diekstrak ke $proj"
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

function Install-NodeHidden {
  $winget = Get-Command winget -ErrorAction SilentlyContinue
  if (-not $winget) {
    Add-Log "winget tidak tersedia. Membuka https://nodejs.org"
    Start-Process "https://nodejs.org/en/download"
    return
  }
  $lblStatus.Text = "Memasang Node.js LTS secara senyap…"
  Add-Log "Menjalankan winget install OpenJS.NodeJS.LTS…"
  $code = Invoke-HiddenCommand "winget" "install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements" ""
  Add-Log "Node.js selesai (kode $code)."
  Run-Checks
}

function Install-BrowserHidden {
  if (Find-SupportedBrowser) {
    Add-Log "Browser pendukung sudah terdeteksi — melewati pemasangan."
    return
  }
  $winget = Get-Command winget -ErrorAction SilentlyContinue
  if (-not $winget) {
    Add-Log "winget tidak tersedia. Membuka https://www.google.com/chrome/"
    Start-Process "https://www.google.com/chrome/"
    return
  }
  $lblStatus.Text = "Memasang Google Chrome secara senyap…"
  Add-Log "Menjalankan winget install Google.Chrome…"
  $code = Invoke-HiddenCommand "winget" "install --id Google.Chrome -e --silent --accept-package-agreements --accept-source-agreements" ""
  Add-Log "Browser selesai (kode $code)."
  Run-Checks
}

$rowNode.Action.Add_Click({ Install-NodeHidden })
$rowBrowser.Action.Add_Click({ Install-BrowserHidden })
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
    # Extract bundle inside GUI if package.json is not present yet
    if (-not (Test-Path (Join-Path $proj "package.json")) -and $hasBundle) {
      $progress.Value = 15; $lblPct.Text = "15%"
      $lblStatus.Text = "Mengekstrak paket aplikasi eRapor PK…"
      Add-Log "Mengekstrak paket ke $proj…"
      if (-not (Test-Path $proj)) { New-Item -ItemType Directory -Path $proj -Force | Out-Null }
      [System.IO.Compression.ZipFile]::ExtractToDirectory($BundleZip, $proj)
    }

    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
      $progress.Value = 28; $lblPct.Text = "28%"
      Install-NodeHidden
    }

    $progress.Value = 40; $lblPct.Text = "40%"
    $lblStatus.Text = "Memasang dependensi & membangun aplikasi di dalam setup…"

    $instScript = Join-Path $proj "installer\install-windows.ps1"
    if (-not (Test-Path $instScript)) {
      $instScript = Join-Path $ScriptDir "install-windows.ps1"
    }

    $psExe = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
    if (-not (Test-Path $psExe)) { $psExe = "powershell.exe" }
    $psArgs = "-NoProfile -ExecutionPolicy Bypass -File `"$instScript`" -Port $port -NoShortcut -StartInBackground"
    if (Find-SupportedBrowser) {
      $psArgs += " -SkipChromium"
      Add-Log "Browser PDF sudah tersedia — melewati auto-update/unduh Chromium."
    }

    $exitCode = Invoke-HiddenCommand $psExe $psArgs $proj
    if ($exitCode -eq 0) {
      $progress.Value = 100; $lblPct.Text = "100%"
      $lblStatus.Text = "Selesai! eRapor PK berjalan di latar belakang (http://localhost:$port)"
      Add-Log "Instalasi selesai dan server aktif di latar belakang."
      $btnLaunch.Enabled = $true
      Run-Checks
    } else {
      $lblStatus.Text = "Instalasi berhenti dengan kode $exitCode."
      Add-Log "ERROR: Instalasi gagal (kode $exitCode)."
    }
  } finally {
    $btnInstall.Enabled = $true; $btnRecheck.Enabled = $true
  }
})

$btnLaunch.Add_Click({
  $proj = $txtDir.Text.Trim()
  $port = [int]$numPort.Value
  $vbs = Join-Path $proj "installer\start-eraporpk.vbs"
  if (Test-Path $vbs) {
    Start-Process -FilePath "wscript.exe" -ArgumentList @("//nologo", "`"$vbs`"") -WindowStyle Hidden
  } else {
    Start-Process "http://localhost:$port"
  }
})

$form.Add_Shown({
  Add-Log "eRapor PK Setup v$AppVersion siap."
  Run-Checks
})
[void]$form.ShowDialog()
