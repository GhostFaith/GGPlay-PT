@echo off
setlocal
pushd "%~dp0"
title GG Play PT - Stremio Addon

echo ====================================================
echo   GG Play PT - Stremio Addon PT-PT
echo ====================================================
echo.

REM 1. Check Node.js
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js was not found on your computer!
    echo Please install Node.js from: https://nodejs.org/
    echo.
    pause
    popd
    exit /b 1
)

REM 2. Check dependencies
if not exist "node_modules" (
    echo [INFO] Installing required modules...
    call npm install
    if %errorlevel% neq 0 (
        echo [ERROR] Failed to install modules.
        pause
        popd
        exit /b 1
    )
    echo.
)

REM 3. Open the browser automatically
start "" cmd /c "timeout /t 2 >nul & start http://127.0.0.1:7000"

REM 4. Connection information
echo [OK] Server started successfully!
echo Web Panel:      http://127.0.0.1:7000
echo Manifest URL:   http://127.0.0.1:7000/manifest.json
echo.
echo To stop the server, close this window.
echo ====================================================
echo.

REM 5. Start the Node.js server
node server.js
if %errorlevel% neq 0 (
    echo.
    echo [WARNING] The server has stopped.
    pause
)
popd
