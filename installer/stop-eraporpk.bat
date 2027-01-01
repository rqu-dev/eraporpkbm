@echo off
setlocal
title Hentikan eRapor PK

set "PORT=5000"
if exist "%~dp0..\.env.local" (
  for /f "usebackq tokens=1,* delims==" %%A in ("%~dp0..\.env.local") do (
    if /i "%%A"=="PORT" set "PORT=%%B"
  )
)

echo Menghentikan proses eRapor PK pada port %PORT%...
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":%PORT% " ^| findstr "LISTENING"') do (
  echo Menghentikan PID %%P
  taskkill /PID %%P /F >nul 2>&1
)
echo Selesai.
timeout /t 2 >nul
