@echo off
setlocal
pushd "%~dp0"
title Create Shortcut - GG Play PT

echo ====================================================
echo   Create Desktop Shortcut - GG Play PT
echo ====================================================
echo.
echo Creating Desktop shortcut...

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $desktop = [Environment]::GetFolderPath('Desktop'); $s = $ws.CreateShortcut((Join-Path $desktop 'GG Play PT.lnk')); $s.TargetPath = (Join-Path '%~dp0' 'Iniciar-GG-Play.bat'); $s.WorkingDirectory = '%~dp0'; $s.Description = 'Start GG Play PT Stremio Addon'; $s.Save()"

if %errorlevel% equ 0 (
    echo.
    echo [SUCCESS] Desktop shortcut created successfully!
    echo You can close this window.
) else (
    echo.
    echo [ERROR] Could not create the shortcut automatically.
)

echo.
pause
popd
