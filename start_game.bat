@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在啟動「微文明：帝國崛起」本機 SQLite 伺服器...
start "" http://localhost:3000
node server.js
pause
