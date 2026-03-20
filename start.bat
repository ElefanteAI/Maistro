@echo off
:: ─────────────────────────────────────────────────────────────────────────────
::  MAESTRO  ·  Launcher  ·  Windows
::  Double-click this file to start MAESTRO.
:: ─────────────────────────────────────────────────────────────────────────────

title MAESTRO — Math Tutor

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"

pause
