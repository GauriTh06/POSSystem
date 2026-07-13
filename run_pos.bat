@echo off
title POS System Launcher
echo ==========================================
echo       Starting POS System (Offline)
echo ==========================================
echo.

:: Self-healing: Check and install dependencies if missing
if not exist "node_modules\" (
    echo [Setup] node_modules not found! Installing POS dependencies...
    call npm install
    echo.
)

:: Start the Backend SQLite Server in a new command window
echo [1/2] Starting Backend Server on port 5000...
start "POS Backend" cmd /k "cd backend && node server.js"

:: Wait 2 seconds for backend to initialize
timeout /t 2 /nobreak >nul

:: Start the Frontend Vite Server in another command window
echo [2/2] Starting Frontend Server on port 5173...
start "POS Frontend" cmd /k "npm run dev"

:: Automatically open the POS Frontend in default browser
echo [3/3] Opening browser at http://localhost:5173...
start http://localhost:5173

echo.
echo ==========================================
echo  POS system is running!
echo  - Frontend: http://localhost:5173
echo  - Backend: http://localhost:5000
echo ==========================================
echo.
echo Press any key to close this launcher window (servers will remain running)...
pause >nul
exit
