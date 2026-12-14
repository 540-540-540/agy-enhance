@echo off
chcp 65001 >nul
title Antigravity User Enhancements - Uninstall
cd /d "%~dp0"
echo 请先完全退出 Antigravity。卸载将保留增强目录中的设置和备份。
python install.py --uninstall --yes
pause
