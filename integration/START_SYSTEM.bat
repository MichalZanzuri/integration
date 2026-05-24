@echo off
title AI Intel Monitor - Starting...
color 0A

echo.
echo  ============================================================
echo   AI INTEL MONITOR - Full System Startup
echo  ============================================================
echo.

:: Kill any old instances
echo  [1/4] Cleaning up old processes...
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":8080 " ^| findstr "LISTENING"') do (
    taskkill /PID %%p /F >nul 2>&1
)
timeout /t 1 /nobreak >nul

:: Check if WhatsApp bridge is already running
echo  [2/4] Checking WhatsApp bridge...
netstat -ano | findstr ":3001 " | findstr "LISTENING" >nul 2>&1
if %errorlevel% neq 0 (
    echo       Starting bridge...
    start /min "WhatsApp Bridge" cmd /c "cd /d C:\Users\Lev\Desktop\integration\MCP-main\MCP-main\bridge && node server.js"
    timeout /t 4 /nobreak >nul
) else (
    echo       Bridge already running on :3001
)

:: Start main system
echo  [3/4] Starting AI Monitor on port 8080...
cd /d "C:\Users\Lev\Desktop\integration\Michal&Lital- ai agents"
timeout /t 1 /nobreak >nul

echo  [4/4] Opening browser...
timeout /t 6 /nobreak >nul
start "" "http://localhost:8080"

echo.
echo  ============================================================
echo   System starting - browser will open automatically
echo   UI: http://localhost:8080
echo   WhatsApp QR (if needed): http://localhost:3001
echo  ============================================================
echo.

py run_monitor.py
