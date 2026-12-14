@echo off
rem ==========================================================
rem  UrbanMove - executar tudo com um duplo clique
rem  Requisitos: Node.js e PostgreSQL (password do user postgres = postgres)
rem ==========================================================
cd /d "%~dp0"
set PGPASSWORD=postgres
set PGCLIENTENCODING=UTF8

where node >nul 2>nul || (echo [ERRO] Node.js nao esta instalado: https://nodejs.org & pause & exit /b 1)

set PG_BIN=
for /d %%v in ("C:\Program Files\PostgreSQL\*") do if exist "%%v\bin\psql.exe" set PG_BIN=%%v\bin
if "%PG_BIN%"=="" (echo [ERRO] PostgreSQL nao encontrado: https://www.postgresql.org/download/windows/ & pause & exit /b 1)

echo [1/4] Dependencias...
if not exist node_modules call npm install
if not exist frontend\node_modules (cd frontend & call npm install & cd ..)

echo [2/4] Base de dados (repoe os dados de exemplo)...
"%PG_BIN%\createdb.exe" -U postgres urbanmove 2>nul
"%PG_BIN%\psql.exe" -U postgres -d urbanmove -q -f scheme.sql >nul
"%PG_BIN%\psql.exe" -U postgres -d urbanmove -q -f seed.sql >nul || (echo [ERRO] Falha na base de dados. Confirma que o PostgreSQL esta ligado e a password e "postgres". & pause & exit /b 1)

echo [3/4] A arrancar servidor (porta 3001)...
start "UrbanMove - Servidor" cmd /k node servidor.js

echo [4/4] A arrancar frontend (porta 5173)...
start "UrbanMove - Frontend" cmd /k "cd frontend && npm run dev"

timeout /t 4 >nul
start "" http://localhost:5173
echo.
echo Pronto! Abre http://localhost:5173
echo Para parar: fecha as janelas "UrbanMove - Servidor" e "UrbanMove - Frontend".
pause
