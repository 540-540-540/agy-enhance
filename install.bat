@echo off
chcp 65001 >nul
title Antigravity User Enhancements - One-Click Installer
cd /d "%~dp0"
python install.py --install --yes
if %errorlevel% neq 0 (
  echo.
  echo [!] 安装未完成，请确认本机已安装 Python 3.10+ 并加入 PATH，或将本目录直接交给 AI 助手处理。
) else (
  echo.
  echo [OK] 部署完成！若 Antigravity 当前正开着，请正常关闭等待 3 秒后重新打开即可生效。
)
pause
