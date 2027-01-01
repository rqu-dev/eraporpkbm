@echo off
setlocal
if exist "%~dp0start-eraporpk.vbs" (
  start "" wscript.exe //nologo "%~dp0start-eraporpk.vbs" %*
  exit /b 0
)

cd /d "%~dp0.."
set "PORT=5000"
if exist ".env.local" (
  for /f "usebackq tokens=1,* delims==" %%A in (".env.local") do (
    if /i "%%A"=="PORT" set "PORT=%%B"
  )
)

powershell.exe -NoProfile -WindowStyle Hidden -Command "Start-Process -FilePath 'node' -ArgumentList 'node_modules\next\dist\bin\next','start','-H','0.0.0.0','-p','%PORT%' -WorkingDirectory '%CD%' -WindowStyle Hidden"
if /i "%~1" NEQ "--no-browser" (
  start "" "http://localhost:%PORT%"
)
exit /b 0
