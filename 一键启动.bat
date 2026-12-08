@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 启动 NeuroApproach 3D 神经外科手术入路学习平台...

if not exist "dist\index.html" (
  where node >nul 2>&1
  if errorlevel 1 (
    echo 缺少 dist 构建产物。请安装 Node.js 后重新启动，或使用已构建的离线包。
    pause
    exit /b 1
  )
  call npm.cmd run build
  if errorlevel 1 (
    echo 构建失败。请检查上方错误后重试。
    pause
    exit /b 1
  )
)

where node >nul 2>&1
if not errorlevel 1 (
  node scripts\serve_offline.mjs
  exit /b
)

python --version >nul 2>&1
if not errorlevel 1 (
  start "" /b cmd /c "timeout /t 1 /nobreak >nul & start http://127.0.0.1:4173/"
  python -m http.server 4173 --directory dist --bind 127.0.0.1
  exit /b
)

echo 请安装 Node.js 或 Python 后重新启动。
pause
exit /b 1
