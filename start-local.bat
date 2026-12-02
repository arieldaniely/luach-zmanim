@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if not errorlevel 1 (
    py -3 "%~dp0tools\local-server.py"
    if errorlevel 1 pause
    exit /b
)
where python >nul 2>&1
if not errorlevel 1 (
    python "%~dp0tools\local-server.py"
    if errorlevel 1 pause
    exit /b
)
echo Python 3 is required. Install Python 3 and try again.
pause
exit /b 1
