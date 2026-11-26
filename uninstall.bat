@echo off
chcp 65001 >nul
title Antigravity User Enhancements - Lossless Uninstaller
cd /d "%~dp0"
echo 即将停止后台守护并无损恢复官方原版 app.asar（请确保已关闭 Antigravity 窗口）...
python install.py --uninstall --purge --yes
pause
