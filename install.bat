@echo off
:: ─────────────────────────────────────────────────────────────────────────────
::  MAESTRO  ·  One-Click Installer  ·  Windows
::  Unique gate: find Python, then run the shared install.py engine.
:: ─────────────────────────────────────────────────────────────────────────────

setlocal
title MAESTRO Installer
cd /d "%~dp0"

call :ensureAdmin
if errorlevel 1 exit /b 1
if "%MAESTRO_ELEVATION_HANDOFF%"=="1" exit /b

echo.
echo   MAESTRO one-click install is starting...
echo   This installer runs with Administrator privileges on Windows.
echo   This window should remain visible for the full install.
echo   You will be asked exactly one question: your xAI API key.
echo   Press Enter with no input to use local Ollama instead.
echo   Install status is written to .maestro-install-status.txt in this folder.
echo   Install summary is written to .maestro-install-summary.txt in this folder.
echo   Installer log is written to .maestro-install.log in this folder.
echo.

:: ── Find Python ──────────────────────────────────────────────────────────────
call :findPython
if defined PYTHON_CMD goto :run

:: ── Python not found — install it ────────────────────────────────────────────
echo.
echo   Python not found on this system. Installing...
echo.

:: Strategy 1: winget (Windows 10 1709+ / Windows 11)
where winget >nul 2>&1
if %errorlevel%==0 (
    echo   Installing Python 3.12 via winget...
    winget install --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements --silent -e >nul 2>&1
    call :findPython
    if defined PYTHON_CMD goto :run
)

:: Strategy 2: Direct download from python.org via certutil
echo   Downloading Python installer from python.org...
certutil -urlcache -split -f "https://www.python.org/ftp/python/3.12.8/python-3.12.8-amd64.exe" "%TEMP%\python_setup.exe" >nul 2>&1
if exist "%TEMP%\python_setup.exe" (
    echo   Installing Python silently (this may take a moment)...
    "%TEMP%\python_setup.exe" /quiet InstallAllUsers=0 PrependPath=1 Include_launcher=1
    del "%TEMP%\python_setup.exe" >nul 2>&1
    call :findPython
    if defined PYTHON_CMD goto :run
)

:: Strategy 3: Relaunch once to pick up new PATH
if "%MAESTRO_RELAUNCHED%"=="1" goto :giveUp
set MAESTRO_RELAUNCHED=1
cmd /c ""%~f0""
exit /b

:giveUp
echo.
echo   ────────────────────────────────────────────────────────
echo   Could not install Python automatically.
echo.
echo   Please install Python 3.8+ from https://python.org
echo   IMPORTANT: Check "Add Python to PATH" during install.
echo   Then double-click this file again.
echo   ────────────────────────────────────────────────────────
echo.
pause
exit /b 1

:: ── Run the enabler ──────────────────────────────────────────────────────────
:run
echo   Found Python: %PYTHON_CMD%
echo.

:: Launch the shared install gate
%PYTHON_CMD% -u "%~dp0install.py"

:: Keep window open if python exited with error
if errorlevel 1 (
    echo.
    echo   Something went wrong. Check the messages above.
    echo   Current installer status: .maestro-install-status.txt
    echo   Current installer summary: .maestro-install-summary.txt
    echo   Current installer log: .maestro-install.log
    echo.
    pause
)
exit /b

:: ── Ensure the installer runs elevated on Windows ───────────────────────────
:ensureAdmin
fltmc >nul 2>&1
if %errorlevel%==0 goto :eof

echo.
echo   Administrator privileges are required for the MAESTRO installer.
echo   Windows will show a User Account Control prompt next.
echo   Click Yes to continue the one-click installation safely.
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs" >nul 2>&1
if errorlevel 1 (
    echo   Administrator approval was cancelled or failed.
    echo   Please right-click install.bat and choose Run as administrator.
    echo.
    pause
    exit /b 1
)

set MAESTRO_ELEVATION_HANDOFF=1
exit /b 0

:: ─────────────────────────────────────────────────────────────────────────────
::  :findPython — sets PYTHON to the first working Python 3.8+ it finds
:: ─────────────────────────────────────────────────────────────────────────────
:findPython
set PYTHON_CMD=

py -3 -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>&1 && (
    set "PYTHON_CMD=py -3"
    goto :eof
)

python -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>&1 && (
    set "PYTHON_CMD=python"
    goto :eof
)

python3 -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>&1 && (
    set "PYTHON_CMD=python3"
    goto :eof
)

:: Check common Windows install locations
for %%V in (313 312 311 310 39 38) do (
    if exist "%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe" (
        call :checkPath "%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe"
        if defined PYTHON_CMD goto :eof
    )
    if exist "%PROGRAMFILES%\Python%%V\python.exe" (
        call :checkPath "%PROGRAMFILES%\Python%%V\python.exe"
        if defined PYTHON_CMD goto :eof
    )
)
goto :eof

:checkPath
"%~1" -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>&1 && set "PYTHON_CMD="%~1""
goto :eof
