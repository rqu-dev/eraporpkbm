@echo off
setlocal
set "PS_EXE=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS_EXE%" set "PS_EXE=%WINDIR%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS_EXE%" set "PS_EXE=pwsh.exe"

set "BUNDLE_ARG="
if exist "%~dp0app-bundle.zip" (
  set "BUNDLE_ARG=-BundleZip ""%~dp0app-bundle.zip"""
)

start "" "%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -File "%~dp0setup-gui.ps1" %BUNDLE_ARG%
exit /b 0
