@echo off
setlocal
pushd "%~dp0"
title GG Play PT - Stremio Addon

echo ====================================================
echo   GG Play PT - Stremio Addon PT-PT
echo ====================================================
echo.

REM 1. Verificar Node.js
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERRO] O Node.js nao foi encontrado no seu computador!
    echo Por favor instale o Node.js a partir de: https://nodejs.org/
    echo.
    pause
    popd
    exit /b 1
)

REM 2. Verificar dependencias
if not exist "node_modules" (
    echo [INFO] A instalar modulos necessarios...
    call npm install
    if %errorlevel% neq 0 (
        echo [ERRO] Falha ao instalar modulos.
        pause
        popd
        exit /b 1
    )
    echo.
)

REM 3. Abrir o navegador automaticamente
start "" cmd /c "timeout /t 2 >nul & start http://127.0.0.1:7000"

REM 4. Informacoes de conexao
echo [OK] Servidor iniciado com sucesso!
echo Painel Web:     http://127.0.0.1:7000
echo Manifest URL:   http://127.0.0.1:7000/manifest.json
echo.
echo Para fechar o servidor, feche esta janela.
echo ====================================================
echo.

REM 5. Iniciar o servidor Node.js
node server.js
if %errorlevel% neq 0 (
    echo.
    echo [AVISO] O servidor foi encerrado.
    pause
)
popd
