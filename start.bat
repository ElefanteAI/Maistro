@echo off
:: ─────────────────────────────────────────────────────────────────────────────
::  MAESTRO  ·  Shared Launcher  ·  Windows
::  Unique gate: find Python, then run the shared start.py engine.
:: ─────────────────────────────────────────────────────────────────────────────

setlocal
title MAESTRO Launcher
cd /d "%~dp0"

echo.
echo   MAESTRO launcher is starting...
echo   If setup is incomplete, the launcher may route you back into the installer.
echo   Installer status is written to .maestro-install-status.txt in this folder.
echo   Launch status is written to .maestro-launch-status.txt in this folder.
echo   Launch log is written to .maestro-launch.log in this folder.
echo.

call :findPython
if defined PYTHON_CMD goto :run

echo.
echo   Python not found on this system. Installing...
echo.

where winget >nul 2>&1
if %errorlevel%==0 (
	echo   Installing Python 3.12 via winget...
	winget install --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements --silent -e >nul 2>&1
	call :findPython
	if defined PYTHON_CMD goto :run
)

echo   Downloading Python installer from python.org...
certutil -urlcache -split -f "https://www.python.org/ftp/python/3.12.8/python-3.12.8-amd64.exe" "%TEMP%\python_setup.exe" >nul 2>&1
if exist "%TEMP%\python_setup.exe" (
	echo   Installing Python silently (this may take a moment)...
	"%TEMP%\python_setup.exe" /quiet InstallAllUsers=0 PrependPath=1 Include_launcher=1
	del "%TEMP%\python_setup.exe" >nul 2>&1
	call :findPython
	if defined PYTHON_CMD goto :run
)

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

:run
echo   Found Python: %PYTHON_CMD%
echo.

%PYTHON_CMD% -u "%~dp0start.py"

if errorlevel 1 (
	echo.
	echo   MAESTRO did not exit cleanly. Check the messages above.
	echo   Current installer status: .maestro-install-status.txt
	echo   Current launch status: .maestro-launch-status.txt
	echo   Current launch log: .maestro-launch.log
	echo.
	pause
)
exit /b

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
