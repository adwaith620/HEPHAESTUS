@echo off
setlocal
if "%~1"=="" goto desktop
node "%~dp0src\cli.ts" %*
exit /b %errorlevel%
:desktop
pushd "%~dp0"
node src\cli.ts desktop
if errorlevel 1 pause
popd
