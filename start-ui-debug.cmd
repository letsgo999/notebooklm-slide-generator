@echo on
cd /d "%~dp0"
echo === Starting UI server ===
echo Working dir: %CD%
echo.

REM Capture all output (stdout + stderr) to debug log AND show on screen
npm.cmd run ui > debug-output.log 2>&1
set EXITCODE=%ERRORLEVEL%

echo.
echo === npm.cmd exited with code %EXITCODE% ===
echo.
echo === Last 50 lines of debug-output.log: ===
powershell -Command "Get-Content debug-output.log -Tail 50"

echo.
echo === Press any key to close ===
pause
