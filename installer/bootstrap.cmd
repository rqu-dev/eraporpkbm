@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
set "PS_EXE=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS_EXE%" set "PS_EXE=%WINDIR%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS_EXE%" set "PS_EXE=pwsh.exe"

set "GUI_SCRIPT=%SCRIPT_DIR%setup-gui.ps1"
if not exist "%GUI_SCRIPT%" (
  msg * "Berkas setup-gui.ps1 tidak ditemukan di folder ekstraksi: %SCRIPT_DIR%"
  exit /b 1
)

REM PENTING: Jalankan PowerShell secara sinkron (TANPA 'start' dan TANPA exit lebih awal)
REM agar IExpress TIDAK menghapus folder temp (IXP*.TMP) sebelum jendela Setup GUI selesai.
if exist "%SCRIPT_DIR%app-bundle.zip" (
  "%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -File "%GUI_SCRIPT%" -BundleZip "%SCRIPT_DIR%app-bundle.zip"
) else (
  "%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -File "%GUI_SCRIPT%"
)
exit /b %ERRORLEVEL%
