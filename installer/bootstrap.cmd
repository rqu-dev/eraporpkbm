@echo off
setlocal
set "ERAPOR_DEFAULT_DIR=%CD%"
set "PS_EXE=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS_EXE%" set "PS_EXE=%WINDIR%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS_EXE%" set "PS_EXE=pwsh.exe"

"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0setup-gui.ps1"
if errorlevel 1 (
  echo.
  echo Terjadi kendala saat membuka jendela Installer eRapor PK.
  pause
  exit /b 1
)
