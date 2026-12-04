@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Unpack-Xpack.ps1" %*
exit /b %errorlevel%
