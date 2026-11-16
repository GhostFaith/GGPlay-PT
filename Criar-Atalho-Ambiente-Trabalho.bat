@echo off
setlocal
pushd "%~dp0"
title Criar Atalho - GG Play PT

echo ====================================================
echo   Criar Atalho no Ambiente de Trabalho - GG Play PT
echo ====================================================
echo.
echo A criar o atalho no Ambiente de Trabalho...

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $desktop = [Environment]::GetFolderPath('Desktop'); $s = $ws.CreateShortcut((Join-Path $desktop 'GG Play PT.lnk')); $s.TargetPath = (Join-Path '%~dp0' 'Iniciar-GG-Play.bat'); $s.WorkingDirectory = '%~dp0'; $s.Description = 'Iniciar GG Play PT Stremio Addon'; $s.Save()"

if %errorlevel% equ 0 (
    echo.
    echo [SUCESSO] Atalho criado no Ambiente de Trabalho com sucesso!
    echo Pode fechar esta janela.
) else (
    echo.
    echo [ERRO] Nao foi possivel criar o atalho automaticamente.
)

echo.
pause
popd
