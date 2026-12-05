@echo off
setlocal
chcp 65001 >nul
set "SITE_ROOT=%~dp0"
if not exist "%SITE_ROOT%server\deployment\windows\run-local.mjs" set "SITE_ROOT=%~dp0..\..\..\"
set "SITE_NODE=%SITE_ROOT%runtime\node\node.exe"
if not exist "%SITE_NODE%" set "SITE_NODE=node.exe"
"%SITE_NODE%" "%SITE_ROOT%server\deployment\windows\run-local.mjs" %*
if errorlevel 1 pause
