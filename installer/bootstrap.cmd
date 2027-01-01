@echo off
setlocal
title eRapor PK - Setup Installer Windows
powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0setup-gui.ps1" -DefaultDir "%CD%"
