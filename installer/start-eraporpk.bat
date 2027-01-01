@echo off
setlocal
title eRapor PK - Server Lokal
cd /d "%~dp0.."

set "PORT=5000"
if exist ".env.local" (
  for /f "usebackq tokens=1,* delims==" %%A in (".env.local") do (
    if /i "%%A"=="PORT" set "PORT=%%B"
  )
)

echo ========================================
echo   Menjalankan eRapor PK (Port %PORT%)
echo ========================================
echo Jangan tutup jendela ini selama aplikasi digunakan.
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:%PORT%"
call npm.cmd run start -- -H 0.0.0.0 -p %PORT%
pause
