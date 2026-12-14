@echo off
chcp 65001 >nul
title Antigravity User Enhancements - Uninstall
cd /d "%~dp0" || exit /b 1
python -B -X utf8 install.py --uninstall --purge
set "result=%errorlevel%"
pause
exit /b %result%
