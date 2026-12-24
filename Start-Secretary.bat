@echo off
title سامانه میز کار منشی کلینیک
cd /d "%~dp0"

echo [1/2] در حال راه‌اندازی سرور بک‌اند منشی (پورت 3001)...
start "Secretary Backend" cmd /c "npm run dev:backend"

timeout /t 3 /nobreak >nul

echo [2/2] در حال راه‌اندازی میز کار فرانت‌اند منشی (پورت 5175)...
start "Secretary Frontend" cmd /c "npm run dev"

timeout /t 3 /nobreak >nul

start "" "http://localhost:5175"

exit
