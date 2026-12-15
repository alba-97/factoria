@echo off
setlocal
cd /d "%~dp0"
for %%I in ("%~dp0.") do set "ROOT=%%~fI"

rem Prefer Windows Terminal when it is installed; cmd/conhost has no Shift+Insert.
if not defined WT_SESSION (
  where wt.exe >nul 2>&1
  if not errorlevel 1 (
    wt.exe -d "%ROOT%" cmd /c ""%~f0" %*"
    exit /b 0
  )
)

rem Keep Windows clipboard images available inside the sandbox as @inbox\clipboard.png
if /i "%~1"=="clipboard-stop" goto skip_clipboard
if /i "%~1"=="down" goto skip_clipboard
if /i "%~1"=="reset" goto skip_clipboard
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sandbox.ps1" clipboard >nul 2>&1
:skip_clipboard

if not "%~1"=="" goto passthrough

echo Starting the software factory sandbox...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sandbox.ps1" up
if errorlevel 1 goto failed

echo.
echo Opening OpenCode inside the sandbox...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sandbox.ps1" opencode

echo.
echo Sandbox session closed.
pause
exit /b 0

:passthrough
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sandbox.ps1" %*
if errorlevel 1 pause
exit /b %errorlevel%

:failed
echo.
echo Could not start the sandbox.
pause
exit /b 1
