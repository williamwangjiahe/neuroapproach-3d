@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 启动 NeuroApproach 3D 神经外科手术入路学习平台...
start "" cmd /c "timeout /t 2 >nul & start http://localhost:5173"
npm.cmd run dev -- --port 5173 --strictPort
pause
