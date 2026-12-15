@echo off
setlocal
chcp 65001 >nul
title JustAsk
cd /d "%~dp0.." || goto failed
where node.exe >nul 2>&1
if errorlevel 1 (
  echo [JustAsk] 请先安装 Node.js 22，并重新打开窗口。
  goto failed
)
if not exist "node_modules\express\package.json" (
  echo [JustAsk] 首次启动，正在安装依赖……
  call npm.cmd install
  if errorlevel 1 goto failed
)
if not exist "dist\web\index.html" goto build
if exist "dist\server\server\index.js" goto launch

:build
echo [JustAsk] 正在构建网页和服务……
call npm.cmd run build
if errorlevel 1 goto failed

:launch
node.exe scripts\start.mjs
if not errorlevel 1 exit /b 0

:failed
echo [JustAsk] 启动失败，请检查上面的提示。
pause
exit /b 1
