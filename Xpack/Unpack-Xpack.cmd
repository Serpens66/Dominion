@echo off
if "%~1"=="" goto interactive
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Unpack-Xpack.ps1" %*
exit /b %errorlevel%

:interactive
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Unpack-Xpack.ps1" -Interactive
set "result=%errorlevel%"
pause
exit /b %result%
