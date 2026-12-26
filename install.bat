@echo off
setlocal
chcp 65001 >nul
title Antigravity User Enhancements - One-Click Installer
cd /d "%~dp0" || exit /b 1
python -B -X utf8 install.py --install --yes
set "result=%errorlevel%"
if not "%result%"=="0" (
  echo.
  echo [!] 安装未完成。请查看上方报错，确认 Python 3.10+ 已加入 PATH，再运行 python install.py --check 检查环境。
) else (
  echo.
  echo [OK] 补丁文件已部署。请按上方 message 提示启动或重启客户端。
)
pause
exit /b %result%
