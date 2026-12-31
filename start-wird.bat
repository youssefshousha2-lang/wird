@echo off
setlocal
set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
cd /d "%~dp0"
echo Starting WIRD (وِرد) on http://127.0.0.1:5173 ...
call npm.cmd run dev
