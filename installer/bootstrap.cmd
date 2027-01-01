@echo off
setlocal
set "ERAPOR_DEFAULT_DIR=%CD%"
powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0setup-gui.ps1"
if errorlevel 1 (
  echo.
  echo Terjadi kendala saat membuka jendela Installer eRapor PK.
  pause
  exit /b 1
)
