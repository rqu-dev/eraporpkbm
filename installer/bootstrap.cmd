@echo off
setlocal
set "ERAPOR_DEFAULT_DIR=%CD%"
set "PS_EXE=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS_EXE%" set "PS_EXE=%WINDIR%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS_EXE%" set "PS_EXE=pwsh.exe"

if not exist "%~dp0app-bundle.zip" goto LAUNCH_GUI
if exist "%ERAPOR_DEFAULT_DIR%\package.json" goto LAUNCH_GUI

if exist "D:\eraporpkbm\package.json" (
  set "TARGET_EXTRACT=D:\eraporpkbm"
  goto DO_EXTRACT
)

set "TARGET_EXTRACT=C:\eraporpkbm"
set /p "TARGET_EXTRACT=Lokasi instalasi eRapor PK [C:\eraporpkbm]: "
if "%TARGET_EXTRACT%"=="" set "TARGET_EXTRACT=C:\eraporpkbm"

:DO_EXTRACT
echo Mengekstrak paket lengkap eRapor PK ke "%TARGET_EXTRACT%"...
if not exist "%TARGET_EXTRACT%" mkdir "%TARGET_EXTRACT%"
"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -Path '%~dp0app-bundle.zip' -DestinationPath '%TARGET_EXTRACT%' -Force"
if errorlevel 1 (
  echo ERROR: Gagal mengekstrak paket eRapor PK.
  pause
  exit /b 1
)
set "ERAPOR_DEFAULT_DIR=%TARGET_EXTRACT%"

:LAUNCH_GUI
"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0setup-gui.ps1"
if errorlevel 1 (
  echo.
  echo Terjadi kendala saat membuka jendela Installer eRapor PK.
  pause
  exit /b 1
)
