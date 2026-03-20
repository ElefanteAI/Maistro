@echo off
:: ─────────────────────────────────────────────────────────────────────────────
::  MAESTRO  ·  Installer  ·  Windows
::  Double-click this file to install MAESTRO.
:: ─────────────────────────────────────────────────────────────────────────────

title MAESTRO Installer

echo.
echo   ╔══════════════════════════════════════════════════════╗
echo   ║     M A E S T R O   Installer  ^|  Windows           ║
echo   ╚══════════════════════════════════════════════════════╝
echo.
echo   Launching installer in PowerShell...
echo   If Windows asks "Do you want to allow this app to make changes?"
echo   please click YES.
echo.
pause

:: Run the PowerShell installer — bypass execution policy for this session only
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"

echo.
pause
