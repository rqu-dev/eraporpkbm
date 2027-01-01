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
$AppVersion = "1.1.4"
$BuildStamp = (Get-Date -Format "dd MMM yyyy HH:mm")
$BundleHasNode = $false
if (Test-Path $BuildMetaFile) {
  try {
    $meta = Get-Content $BuildMetaFile -Raw | ConvertFrom-Json
    if ($meta.version) { $AppVersion = [string]$meta.version }
    if ($meta.builtAt) { $BuildStamp = [string]$meta.builtAt }
    if ($meta.bundledNode) { $BundleHasNode = [bool]$meta.bundledNode }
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

# Design tokens matching eRapor PK Login Page
$Primary  = [System.Drawing.Color]::FromArgb(0, 91, 191)
$Navy     = [System.Drawing.Color]::FromArgb(5, 25, 77)
$Toska    = [System.Drawing.Color]::FromArgb(114, 224, 207)
$Bg       = [System.Drawing.Color]::FromArgb(238, 243, 251)
$CardBg   = [System.Drawing.Color]::White
$SubBg    = [System.Drawing.Color]::FromArgb(248, 250, 252)
$Divider  = [System.Drawing.Color]::FromArgb(226, 232, 240)
$Text     = [System.Drawing.Color]::FromArgb(15, 23, 42)
$Muted    = [System.Drawing.Color]::FromArgb(100, 116, 139)
$Subtle   = [System.Drawing.Color]::FromArgb(148, 163, 184)
$Green    = [System.Drawing.Color]::FromArgb(21, 128, 61)
$Amber    = [System.Drawing.Color]::FromArgb(180, 83, 9)
$Red      = [System.Drawing.Color]::FromArgb(185, 28, 28)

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
    [System.Drawing.Color]::FromArgb(255, 14, 40, 71)
  )
  $g.FillPath($bgBrush, $gp)
  $book = New-Object System.Drawing.Drawing2D.GraphicsPath
  $book.AddBezier((13*$s),(18.5*$s), (20.5*$s),(16.5*$s), (26.5*$s),(18.8*$s), (32*$s),(22.8*$s))
  $book.AddBezier((32*$s),(22.8*$s), (37.5*$s),(18.8*$s), (43.5*$s),(16.5*$s), (51*$s),(18.5*$s))
  $book.AddLine((51*$s),(18.5*$s), (51*$s),(35.5*$s))
  $book.AddBezier((51*$s),(35.5*$s), (43.5*$s),(33.5*$s), (37.5*$s),(35.8*$s), (32*$s),(39.8*$s))
  $book.AddBezier((32*$s),(39.8*$s), (26.5*$s),(35.8*$s), (20.5*$s),(33.5*$s), (13*$s),(35.5*$s))
  $book.CloseFigure()
  $wPen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, [float](2.6*$s)); $wPen.LineJoin = "Round"
  $g.DrawPath($wPen, $book)
  $tPen = New-Object System.Drawing.Pen($Toska, [float](2.4*$s)); $tPen.StartCap = "Round"; $tPen.EndCap = "Round"
  $g.DrawLine($tPen, (32*$s),(23*$s), (32*$s),(39*$s))
  $g.DrawLine($tPen, (19.5*$s),(24.5*$s), (26*$s),(24.5*$s))
  $g.DrawLine($tPen, (19.5*$s),(29.8*$s), (26*$s),(29.8*$s))
  $g.DrawLine($tPen, (38*$s),(24.5*$s), (44.5*$s),(24.5*$s))
  $g.DrawLine($tPen, (38*$s),(29.8*$s), (44.5*$s),(29.8*$s))
  $font = New-Object System.Drawing.Font("Segoe UI", [float](11.2*$s), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $sf = New-Object System.Drawing.StringFormat; $sf.Alignment = "Center"; $sf.LineAlignment = "Center"
  $g.DrawString("PK", $font, [System.Drawing.Brushes]::White, (New-Object System.Drawing.RectangleF(0,(42*$s),$size,(16*$s))), $sf)
  $font.Dispose(); $sf.Dispose(); $tPen.Dispose(); $wPen.Dispose(); $book.Dispose(); $bgBrush.Dispose(); $gp.Dispose(); $g.Dispose()
  return $bmp
}

$form = New-Object System.Windows.Forms.Form
$form.Text = "eRapor PK — Setup Installer v$AppVersion"
$form.Size = New-Object System.Drawing.Size(720, 620)
$form.StartPosition = "CenterScreen"
$form.FormBorderStyle = "FixedDialog"
$form.MaximizeBox = $false
$form.BackColor = $Bg
$form.Font = New-Object System.Drawing.Font("Segoe UI", 9)

foreach ($ic in @((Join-Path $ScriptDir "icon.ico"), (Join-Path (Split-Path -Parent $ScriptDir) "installer-tauri\src-tauri\icons\icon.ico"))) {
  if (Test-Path $ic) { try { $form.Icon = New-Object System.Drawing.Icon($ic); break } catch {} }
}

# Centered floating white card (matching login page)
$card = New-Object System.Windows.Forms.Panel
$card.BackColor = $CardBg
$card.Location = New-Object System.Drawing.Point(20, 16)
$card.Size = New-Object System.Drawing.Size(664, 548)
$card.BorderStyle = "FixedSingle"
$form.Controls.Add($card)

# Header
$picLogo = New-Object System.Windows.Forms.PictureBox
$picLogo.Image = New-LogoBitmap 44
$picLogo.SizeMode = "StretchImage"
$picLogo.Location = New-Object System.Drawing.Point(22, 16)
$picLogo.Size = New-Object System.Drawing.Size(40, 40)
$card.Controls.Add($picLogo)

$lblTitle = New-Object System.Windows.Forms.Label
$lblTitle.Text = "eRapor PK Setup"
$lblTitle.ForeColor = $Navy
$lblTitle.Font = New-Object System.Drawing.Font("Segoe UI", 13.5, [System.Drawing.FontStyle]::Bold)
$lblTitle.Location = New-Object System.Drawing.Point(72, 14)
$lblTitle.AutoSize = $true
$card.Controls.Add($lblTitle)

$lblSub = New-Object System.Windows.Forms.Label
$lblSub.Text = "Pendidikan Kesetaraan (Paket A / B / C)"
$lblSub.ForeColor = $Muted
$lblSub.Font = New-Object System.Drawing.Font("Segoe UI", 8.5)
$lblSub.Location = New-Object System.Drawing.Point(73, 39)
$lblSub.AutoSize = $true
$card.Controls.Add($lblSub)

$lblVer = New-Object System.Windows.Forms.Label
$lblVer.Text = "v$AppVersion"
$lblVer.ForeColor = $Primary
$lblVer.BackColor = [System.Drawing.Color]::FromArgb(232, 241, 253)
$lblVer.Font = New-Object System.Drawing.Font("Segoe UI", 8.5, [System.Drawing.FontStyle]::Bold)
$lblVer.TextAlign = "MiddleCenter"
$lblVer.Location = New-Object System.Drawing.Point(574, 24)
$lblVer.Size = New-Object System.Drawing.Size(66, 24)
$card.Controls.Add($lblVer)

$sepTop = New-Object System.Windows.Forms.Panel
$sepTop.BackColor = $Divider
$sepTop.Location = New-Object System.Drawing.Point(22, 68)
$sepTop.Size = New-Object System.Drawing.Size(620, 1)
$card.Controls.Add($sepTop)

# Stepper (5 clean steps)
$stepLabels = @("1. Syarat", "2. Petunjuk", "3. Periksa", "4. Instalasi", "5. Selesai")
$stepControls = @()
for ($i = 0; $i -lt 5; $i++) {
  $sl = New-Object System.Windows.Forms.Label
  $sl.Text = $stepLabels[$i]
  $sl.Font = New-Object System.Drawing.Font("Segoe UI", 8.5, [System.Drawing.FontStyle]::Bold)
  $sl.TextAlign = "MiddleCenter"
  $sl.Location = New-Object System.Drawing.Point((22 + $i * 124), 78)
  $sl.Size = New-Object System.Drawing.Size(120, 26)
  $sl.ForeColor = $Subtle
  $card.Controls.Add($sl)
  $stepControls += $sl
}

# Helper to create pane
function New-Pane {
  $p = New-Object System.Windows.Forms.Panel
  $p.Location = New-Object System.Drawing.Point(22, 114)
  $p.Size = New-Object System.Drawing.Size(620, 344)
  $p.BackColor = $CardBg
  $p.Visible = $false
  $card.Controls.Add($p)
  return $p
}

# --- PANE 1: Syarat & Ketentuan ---
$pane1 = New-Pane
$p1H = New-Object System.Windows.Forms.Label
$p1H.Text = "Selamat datang di eRapor PK"
$p1H.ForeColor = $Navy; $p1H.Font = New-Object System.Drawing.Font("Segoe UI", 13, [System.Drawing.FontStyle]::Bold)
$p1H.Location = New-Object System.Drawing.Point(0, 0); $p1H.AutoSize = $true; $pane1.Controls.Add($p1H)

$p1S = New-Object System.Windows.Forms.Label
$p1S.Text = "Silakan baca Syarat dan Ketentuan berikut sebelum melanjutkan pemasangan."
$p1S.ForeColor = $Muted; $p1S.Location = New-Object System.Drawing.Point(0, 26); $p1S.AutoSize = $true; $pane1.Controls.Add($p1S)

$txtTerms = New-Object System.Windows.Forms.TextBox
$txtTerms.Multiline = $true; $txtTerms.ReadOnly = $true; $txtTerms.ScrollBars = "Vertical"
$txtTerms.BackColor = $SubBg; $txtTerms.ForeColor = $Text
$txtTerms.Font = New-Object System.Drawing.Font("Segoe UI", 9)
$txtTerms.Location = New-Object System.Drawing.Point(0, 52); $txtTerms.Size = New-Object System.Drawing.Size(620, 246)
$txtTerms.Text = @(
  "1. LINGKUP PENGGUNAAN"
  "eRapor PK adalah aplikasi manajemen penilaian dan cetak rapor Pendidikan Kesetaraan (Paket A, B, dan C) berbasis satu instalasi untuk satu lembaga PKBM."
  ""
  "2. KEAMANAN DATA & PRIVASI"
  "- Seluruh data operasional disimpan lokal di folder data\ (SQLite) pada komputer Anda."
  "- Proses pemasangan maupun pembaruan TIDAK menghapus atau menimpa folder data\ maupun file .env.local yang sudah ada."
  "- Administrator/operator bertanggung jawab melakukan backup berkala folder data\."
  ""
  "3. KOMPONEN BAWAAN & PRASYARAT"
  "- Installer lengkap menyertakan runtime Node.js built-in (portable) sehingga tidak membutuhkan instalasi Node.js terpisah."
  "- Untuk cetak PDF resmi, aplikasi otomatis memakai browser Chromium, Google Chrome, Microsoft Edge, atau Brave yang sudah terpasang tanpa auto-update paksa."
  ""
  "4. TANGGUNG JAWAB OPERASIONAL"
  "Integrasi Dapodik, penerbitan nilai, dan tanda tangan dokumen mengikuti kebijakan lembaga dan regulasi yang berlaku."
) -join "`r`n"
$pane1.Controls.Add($txtTerms)

$chkAgree = New-Object System.Windows.Forms.CheckBox
$chkAgree.Text = "Saya telah membaca dan menyetujui Syarat & Ketentuan eRapor PK"
$chkAgree.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
$chkAgree.Location = New-Object System.Drawing.Point(2, 310)
$chkAgree.AutoSize = $true
$pane1.Controls.Add($chkAgree)

# --- PANE 2: Petunjuk & Lokasi ---
$pane2 = New-Pane
$p2H = New-Object System.Windows.Forms.Label
$p2H.Text = "Petunjuk Penggunaan & Lokasi Instalasi"
$p2H.ForeColor = $Navy; $p2H.Font = New-Object System.Drawing.Font("Segoe UI", 13, [System.Drawing.FontStyle]::Bold)
$p2H.Location = New-Object System.Drawing.Point(0, 0); $p2H.AutoSize = $true; $pane2.Controls.Add($p2H)

$txtGuide = New-Object System.Windows.Forms.TextBox
$txtGuide.Multiline = $true; $txtGuide.ReadOnly = $true; $txtGuide.ScrollBars = "Vertical"
$txtGuide.BackColor = $SubBg; $txtGuide.ForeColor = $Text
$txtGuide.Font = New-Object System.Drawing.Font("Segoe UI", 9)
$txtGuide.Location = New-Object System.Drawing.Point(0, 32); $txtGuide.Size = New-Object System.Drawing.Size(620, 224)
$txtGuide.Text = @(
  "ALUR PENGGUNAAN SETELAH INSTALASI"
  "1. Setelah instalasi selesai, server eRapor PK langsung aktif di latar belakang tanpa pop-up."
  "2. Shortcut 'eRapor PK' dan file 'README-eRaporPK.txt' akan dibuat otomatis di Desktop."
  "3. Buka aplikasi melalui browser di http://localhost:5000 (atau port pilihan Anda)."
  "4. Untuk menghentikan server, jalankan installer\stop-eraporpk.bat."
  "5. Panduan lengkap Admin, Operator, Tutor, Wali Kelas, PBD, dan Pusat Cetak tersedia di menu Panduan (/panduan)."
  ""
  "TIPS PENTING"
  "- Lakukan backup folder data\ secara rutin sebelum pembaruan versi."
  "- Browser Chromium/Chrome/Edge/Brave yang sudah terpasang akan langsung dipakai untuk cetak PDF."
) -join "`r`n"
$pane2.Controls.Add($txtGuide)

$lblDir = New-Object System.Windows.Forms.Label
$lblDir.Text = "Folder Instalasi"; $lblDir.Font = New-Object System.Drawing.Font("Segoe UI", 8.5, [System.Drawing.FontStyle]::Bold)
$lblDir.Location = New-Object System.Drawing.Point(0, 274); $lblDir.AutoSize = $true; $pane2.Controls.Add($lblDir)

$txtDir = New-Object System.Windows.Forms.TextBox
$txtDir.Text = $initialDir; $txtDir.Location = New-Object System.Drawing.Point(0, 294); $txtDir.Size = New-Object System.Drawing.Size(424, 26)
$pane2.Controls.Add($txtDir)

$btnBrowse = New-Object System.Windows.Forms.Button
$btnBrowse.Text = "Ubah…"; $btnBrowse.Location = New-Object System.Drawing.Point(432, 293); $btnBrowse.Size = New-Object System.Drawing.Size(74, 27)
$pane2.Controls.Add($btnBrowse)

$lblPort = New-Object System.Windows.Forms.Label
$lblPort.Text = "Port Lokal"; $lblPort.Font = New-Object System.Drawing.Font("Segoe UI", 8.5, [System.Drawing.FontStyle]::Bold)
$lblPort.Location = New-Object System.Drawing.Point(520, 274); $lblPort.AutoSize = $true; $pane2.Controls.Add($lblPort)

$numPort = New-Object System.Windows.Forms.NumericUpDown
$numPort.Minimum = 1024; $numPort.Maximum = 65535; $numPort.Value = 5000
$numPort.Location = New-Object System.Drawing.Point(520, 294); $numPort.Size = New-Object System.Drawing.Size(96, 26)
$pane2.Controls.Add($numPort)

# --- PANE 3: Pemeriksaan Sistem ---
$pane3 = New-Pane
$p3H = New-Object System.Windows.Forms.Label
$p3H.Text = "Pemeriksaan Sistem"
$p3H.ForeColor = $Navy; $p3H.Font = New-Object System.Drawing.Font("Segoe UI", 13, [System.Drawing.FontStyle]::Bold)
$p3H.Location = New-Object System.Drawing.Point(0, 0); $p3H.AutoSize = $true; $pane3.Controls.Add($p3H)

$p3S = New-Object System.Windows.Forms.Label
$p3S.Text = "Memastikan runtime Node.js built-in, browser PDF, dan keamanan data siap."
$p3S.ForeColor = $Muted; $p3S.Location = New-Object System.Drawing.Point(0, 26); $p3S.AutoSize = $true; $pane3.Controls.Add($p3S)

$chkBox = New-Object System.Windows.Forms.Panel
$chkBox.Location = New-Object System.Drawing.Point(0, 56); $chkBox.Size = New-Object System.Drawing.Size(620, 214)
$chkBox.BorderStyle = "FixedSingle"; $chkBox.BackColor = $CardBg
$pane3.Controls.Add($chkBox)

function New-CheckRow([int]$y, [string]$title) {
  $ico = New-Object System.Windows.Forms.Label
  $ico.Text = "○"; $ico.Font = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)
  $ico.ForeColor = $Muted; $ico.Location = New-Object System.Drawing.Point(12, $y)
  $ico.Size = New-Object System.Drawing.Size(28, 28); $ico.TextAlign = "MiddleCenter"; $chkBox.Controls.Add($ico)

  $t = New-Object System.Windows.Forms.Label
  $t.Text = $title; $t.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
  $t.Location = New-Object System.Drawing.Point(48, ($y - 2)); $t.Size = New-Object System.Drawing.Size(470, 18); $chkBox.Controls.Add($t)

  $s = New-Object System.Windows.Forms.Label
  $s.Text = "Memeriksa…"; $s.ForeColor = $Muted; $s.Font = New-Object System.Drawing.Font("Segoe UI", 8.2)
  $s.Location = New-Object System.Drawing.Point(48, ($y + 18)); $s.Size = New-Object System.Drawing.Size(550, 18); $chkBox.Controls.Add($s)

  return @{ Icon = $ico; Sub = $s }
}

$rowNode    = New-CheckRow 16  "Runtime Node.js Built-in / LTS"
$rowBrowser = New-CheckRow 66  "Browser PDF (Chromium / Chrome / Edge / Brave)"
$rowProject = New-CheckRow 116 "Berkas Proyek & Paket Instalasi"
$rowData    = New-CheckRow 166 "Keamanan Database & Data Lama"

$btnRecheck = New-Object System.Windows.Forms.Button
$btnRecheck.Text = "Periksa Ulang"; $btnRecheck.Location = New-Object System.Drawing.Point(504, 282); $btnRecheck.Size = New-Object System.Drawing.Size(116, 30)
$pane3.Controls.Add($btnRecheck)

# --- PANE 4: Instalasi ---
$pane4 = New-Pane
$p4H = New-Object System.Windows.Forms.Label
$p4H.Text = "Memasang eRapor PK…"
$p4H.ForeColor = $Navy; $p4H.Font = New-Object System.Drawing.Font("Segoe UI", 13, [System.Drawing.FontStyle]::Bold)
$p4H.Location = New-Object System.Drawing.Point(0, 0); $p4H.AutoSize = $true; $pane4.Controls.Add($p4H)

$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Text = "Menyiapkan instalasi di dalam jendela ini…"; $lblStatus.ForeColor = $Text
$lblStatus.Location = New-Object System.Drawing.Point(0, 34); $lblStatus.Size = New-Object System.Drawing.Size(540, 18); $pane4.Controls.Add($lblStatus)

$lblPct = New-Object System.Windows.Forms.Label
$lblPct.Text = "0%"; $lblPct.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
$lblPct.TextAlign = "MiddleRight"; $lblPct.Location = New-Object System.Drawing.Point(550, 34); $lblPct.Size = New-Object System.Drawing.Size(68, 18); $pane4.Controls.Add($lblPct)

$progress = New-Object System.Windows.Forms.ProgressBar
$progress.Location = New-Object System.Drawing.Point(0, 58); $progress.Size = New-Object System.Drawing.Size(620, 14)
$progress.Minimum = 0; $progress.Maximum = 100; $pane4.Controls.Add($progress)

$txtLog = New-Object System.Windows.Forms.TextBox
$txtLog.Multiline = $true; $txtLog.ReadOnly = $true; $txtLog.ScrollBars = "Vertical"
$txtLog.BackColor = [System.Drawing.Color]::FromArgb(15, 23, 42); $txtLog.ForeColor = [System.Drawing.Color]::FromArgb(203, 213, 225)
$txtLog.Font = New-Object System.Drawing.Font("Consolas", 8.5); $txtLog.BorderStyle = "None"
$txtLog.Location = New-Object System.Drawing.Point(0, 84); $txtLog.Size = New-Object System.Drawing.Size(620, 246)
$pane4.Controls.Add($txtLog)

# --- PANE 5: Selesai ---
$pane5 = New-Pane
$doneMark = New-Object System.Windows.Forms.Label
$doneMark.Text = "✔"; $doneMark.Font = New-Object System.Drawing.Font("Segoe UI", 32, [System.Drawing.FontStyle]::Bold)
$doneMark.ForeColor = $Green; $doneMark.TextAlign = "MiddleCenter"
$doneMark.Location = New-Object System.Drawing.Point(0, 14); $doneMark.Size = New-Object System.Drawing.Size(620, 54); $pane5.Controls.Add($doneMark)

$p5H = New-Object System.Windows.Forms.Label
$p5H.Text = "Instalasi Selesai & Server Aktif!"
$p5H.ForeColor = $Navy; $p5H.Font = New-Object System.Drawing.Font("Segoe UI", 14.5, [System.Drawing.FontStyle]::Bold)
$p5H.TextAlign = "MiddleCenter"; $p5H.Location = New-Object System.Drawing.Point(0, 72); $p5H.Size = New-Object System.Drawing.Size(620, 28); $pane5.Controls.Add($p5H)

$p5Info = New-Object System.Windows.Forms.Label
$p5Info.Text = "eRapor PK kini berjalan di latar belakang tanpa jendela konsol.`r`n`r`n• Shortcut Desktop 'eRapor PK' telah dibuat.`r`n• File panduan 'README-eRaporPK.txt' telah dibuat di Desktop.`r`n• Runtime Node.js built-in siap digunakan."
$p5Info.ForeColor = $Text; $p5Info.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)
$p5Info.BackColor = $SubBg; $p5Info.BorderStyle = "FixedSingle"
$p5Info.Padding = New-Object System.Windows.Forms.Padding(16)
$p5Info.Location = New-Object System.Drawing.Point(36, 118); $p5Info.Size = New-Object System.Drawing.Size(548, 138); $pane5.Controls.Add($p5Info)

$lblDoneUrl = New-Object System.Windows.Forms.Label
$lblDoneUrl.Text = "Alamat akses: http://localhost:5000"
$lblDoneUrl.ForeColor = $Primary; $lblDoneUrl.Font = New-Object System.Drawing.Font("Segoe UI", 10.5, [System.Drawing.FontStyle]::Bold)
$lblDoneUrl.TextAlign = "MiddleCenter"; $lblDoneUrl.Location = New-Object System.Drawing.Point(0, 274); $lblDoneUrl.Size = New-Object System.Drawing.Size(620, 24); $pane5.Controls.Add($lblDoneUrl)

$panes = @($pane1, $pane2, $pane3, $pane4, $pane5)

# Nav Bar
$sepBot = New-Object System.Windows.Forms.Panel
$sepBot.BackColor = $Divider; $sepBot.Location = New-Object System.Drawing.Point(22, 466); $sepBot.Size = New-Object System.Drawing.Size(620, 1); $card.Controls.Add($sepBot)

$btnBack = New-Object System.Windows.Forms.Button
$btnBack.Text = "Kembali"; $btnBack.Location = New-Object System.Drawing.Point(22, 476); $btnBack.Size = New-Object System.Drawing.Size(104, 34); $card.Controls.Add($btnBack)

$btnNext = New-Object System.Windows.Forms.Button
$btnNext.Text = "Lanjutkan"; $btnNext.Location = New-Object System.Drawing.Point(496, 476); $btnNext.Size = New-Object System.Drawing.Size(146, 34)
$btnNext.BackColor = $Primary; $btnNext.ForeColor = [System.Drawing.Color]::White; $btnNext.FlatStyle = "Flat"
$btnNext.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold); $btnNext.Enabled = $false; $card.Controls.Add($btnNext)

$btnOpen = New-Object System.Windows.Forms.Button
$btnOpen.Text = "Buka Aplikasi"; $btnOpen.Location = New-Object System.Drawing.Point(496, 476); $btnOpen.Size = New-Object System.Drawing.Size(146, 34)
$btnOpen.BackColor = $Green; $btnOpen.ForeColor = [System.Drawing.Color]::White; $btnOpen.FlatStyle = "Flat"
$btnOpen.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold); $btnOpen.Visible = $false; $card.Controls.Add($btnOpen)

# Footer matching login page
$lblFoot = New-Object System.Windows.Forms.Label
$lblFoot.Text = "© 2026–2027 eRapor PK · Build $BuildStamp · Node.js built-in"
$lblFoot.ForeColor = $Subtle; $lblFoot.Font = New-Object System.Drawing.Font("Segoe UI", 7.8)
$lblFoot.Location = New-Object System.Drawing.Point(22, 520); $lblFoot.AutoSize = $true; $card.Controls.Add($lblFoot)

$lnkDev = New-Object System.Windows.Forms.LinkLabel
$lnkDev.Text = "Developer: github.com/rqu-dev/eraporpkbm"
$lnkDev.LinkColor = $Primary; $lnkDev.Font = New-Object System.Drawing.Font("Segoe UI", 7.8, [System.Drawing.FontStyle]::Bold)
$lnkDev.Location = New-Object System.Drawing.Point(404, 520); $lnkDev.Size = New-Object System.Drawing.Size(238, 18); $lnkDev.TextAlign = "MiddleRight"
$lnkDev.Add_LinkClicked({ Start-Process $DeveloperUrl }); $card.Controls.Add($lnkDev)

$script:step = 1

function Add-Log([string]$msg) {
  $ts = (Get-Date).ToString("HH:mm:ss")
  $txtLog.AppendText("[$ts] $msg`r`n")
  $txtLog.SelectionStart = $txtLog.TextLength; $txtLog.ScrollToCaret()
  [System.Windows.Forms.Application]::DoEvents()
}

function Invoke-HiddenCommand([string]$filePath, [string]$arguments, [string]$workDir) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $filePath; $psi.Arguments = $arguments
  if ($workDir) { $psi.WorkingDirectory = $workDir }
  $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
  $proc = New-Object System.Diagnostics.Process; $proc.StartInfo = $psi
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
  if ($restOut) { foreach ($l in ($restOut -split "`r?`n")) { if ($l.Trim()) { Add-Log $l.Trim() } } }
  $restErr = $proc.StandardError.ReadToEnd()
  if ($restErr) { foreach ($l in ($restErr -split "`r?`n")) { if ($l.Trim()) { Add-Log $l.Trim() } } }
  return $proc.ExitCode
}

function Run-Checks {
  $proj = $txtDir.Text.Trim()
  $bundledNode = Join-Path $proj "runtime\node\node.exe"
  $sysNode = Get-Command node -ErrorAction SilentlyContinue
  if (Test-Path $bundledNode) {
    $rowNode.Icon.Text = "✔"; $rowNode.Icon.ForeColor = $Green
    $rowNode.Sub.Text = "Node.js built-in siap digunakan ($(& $bundledNode -v))"
  } elseif ($BundleHasNode -and $hasBundle) {
    $rowNode.Icon.Text = "✔"; $rowNode.Icon.ForeColor = $Green
    $rowNode.Sub.Text = "Node.js built-in tersedia di dalam paket (diekstrak otomatis)"
  } elseif ($sysNode) {
    $rowNode.Icon.Text = "✔"; $rowNode.Icon.ForeColor = $Green
    $rowNode.Sub.Text = "Node.js sistem terdeteksi ($(& node -v))"
  } else {
    $rowNode.Icon.Text = "✕"; $rowNode.Icon.ForeColor = $Red
    $rowNode.Sub.Text = "Node.js belum ditemukan"
  }

  $b = Find-SupportedBrowser
  if ($b) {
    $rowBrowser.Icon.Text = "✔"; $rowBrowser.Icon.ForeColor = $Green
    $rowBrowser.Sub.Text = "$($b.Name) terdeteksi — tidak perlu auto-update/unduh"
  } else {
    $rowBrowser.Icon.Text = "!"; $rowBrowser.Icon.ForeColor = $Amber
    $rowBrowser.Sub.Text = "Belum terdeteksi — akan diunduh otomatis saat instalasi"
  }

  if ($proj -and (Test-Path (Join-Path $proj "package.json"))) {
    $pkg = Get-Content (Join-Path $proj "package.json") -Raw | ConvertFrom-Json
    $rowProject.Icon.Text = "✔"; $rowProject.Icon.ForeColor = $Green
    $rowProject.Sub.Text = "$($pkg.name) v$($pkg.version) ditemukan di $proj"
  } elseif ($hasBundle) {
    $rowProject.Icon.Text = "✔"; $rowProject.Icon.ForeColor = $Green
    $rowProject.Sub.Text = "Paket lengkap v$AppVersion siap diekstrak ke $proj"
  } else {
    $rowProject.Icon.Text = "✕"; $rowProject.Icon.ForeColor = $Red
    $rowProject.Sub.Text = "package.json tidak ditemukan di $proj"
  }

  if (Test-Path (Join-Path $proj "data")) {
    $rowData.Icon.Text = "✔"; $rowData.Icon.ForeColor = $Green
    $rowData.Sub.Text = "Folder data ditemukan — aman & tidak ditimpa"
  } else {
    $rowData.Icon.Text = "✔"; $rowData.Icon.ForeColor = $Green
    $rowData.Sub.Text = "Instalasi bersih — database dibuat otomatis"
  }
}

function Show-Step([int]$n) {
  $script:step = $n
  for ($i = 0; $i -lt 5; $i++) {
    $panes[$i].Visible = ($i -eq ($n - 1))
    if (($i + 1) -lt $n) { $stepControls[$i].ForeColor = $Green }
    elseif (($i + 1) -eq $n) { $stepControls[$i].ForeColor = $Primary }
    else { $stepControls[$i].ForeColor = $Subtle }
  }
  $btnBack.Visible = ($n -eq 2 -or $n -eq 3)
  $btnOpen.Visible = ($n -eq 5)
  $btnNext.Visible = ($n -le 3)
  if ($n -eq 1) { $btnNext.Text = "Lanjutkan"; $btnNext.Enabled = $chkAgree.Checked }
  elseif ($n -eq 2) { $btnNext.Text = "Periksa Sistem"; $btnNext.Enabled = $true }
  elseif ($n -eq 3) { $btnNext.Text = "Pasang Sekarang"; $btnNext.Enabled = $true; Run-Checks }
  elseif ($n -eq 5) { $lblDoneUrl.Text = "Alamat akses: http://localhost:$([int]$numPort.Value)" }
}

function Start-Install {
  Show-Step 4
  $proj = $txtDir.Text.Trim()
  $port = [int]$numPort.Value
  $txtLog.Clear()
  $progress.Value = 10; $lblPct.Text = "10%"
  Add-Log "Memulai instalasi eRapor PK v$AppVersion di $proj (port $port)…"

  if ($hasBundle -and (-not (Test-Path (Join-Path $proj "package.json")) -or -not (Test-Path (Join-Path $proj "runtime\node\node.exe")))) {
    $lblStatus.Text = "Mengekstrak paket lengkap & Node.js built-in…"
    Add-Log "Mengekstrak arsip lengkap ke $proj…"
    if (-not (Test-Path $proj)) { New-Item -ItemType Directory -Path $proj -Force | Out-Null }
    $exCmd = "Expand-Archive -LiteralPath '$($BundleZip.Replace("'", "''"))' -DestinationPath '$($proj.Replace("'", "''"))' -Force"
    $psExe = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
    [void](Invoke-HiddenCommand $psExe "-NoProfile -ExecutionPolicy Bypass -Command `"$exCmd`"" $proj)
  }

  $progress.Value = 35; $lblPct.Text = "35%"
  $lblStatus.Text = "Memasang dependensi & membangun aplikasi di dalam setup…"
  $instScript = Join-Path $proj "installer\install-windows.ps1"
  if (-not (Test-Path $instScript)) { $instScript = Join-Path $ScriptDir "install-windows.ps1" }
  $psExe = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
  $psArgs = "-NoProfile -ExecutionPolicy Bypass -File `"$instScript`" -Port $port -StartInBackground"
  if (Find-SupportedBrowser) {
    $psArgs += " -SkipChromium"
    Add-Log "Browser PDF sudah tersedia — melewati auto-update/unduh Chromium."
  }

  $code = Invoke-HiddenCommand $psExe $psArgs $proj
  if ($code -eq 0) {
    $progress.Value = 100; $lblPct.Text = "100%"
    Show-Step 5
  } else {
    $lblStatus.Text = "Instalasi berhenti dengan kode $code."
    Add-Log "ERROR: Instalasi gagal (kode $code)."
    $btnBack.Visible = $true
  }
}

$chkAgree.Add_CheckedChanged({ if ($script:step -eq 1) { $btnNext.Enabled = $chkAgree.Checked } })
$btnBrowse.Add_Click({
  $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
  if (Test-Path $txtDir.Text) { $dlg.SelectedPath = $txtDir.Text }
  if ($dlg.ShowDialog() -eq "OK") { $txtDir.Text = $dlg.SelectedPath }
})
$btnRecheck.Add_Click({ Run-Checks })
$btnBack.Add_Click({ if ($script:step -eq 4) { Show-Step 3 } elseif ($script:step -gt 1) { Show-Step ($script:step - 1) } })
$btnNext.Add_Click({
  if ($script:step -eq 1) { Show-Step 2 }
  elseif ($script:step -eq 2) { Show-Step 3 }
  elseif ($script:step -eq 3) { Start-Install }
})
$btnOpen.Add_Click({
  $proj = $txtDir.Text.Trim()
  $vbs = Join-Path $proj "installer\start-eraporpk.vbs"
  if (Test-Path $vbs) {
    Start-Process -FilePath "wscript.exe" -ArgumentList @("//nologo", "`"$vbs`"") -WindowStyle Hidden
  } else {
    Start-Process "http://localhost:$([int]$numPort.Value)"
  }
})

$form.Add_Shown({ Show-Step 1 })
[void]$form.ShowDialog()
