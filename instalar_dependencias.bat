@echo off
cd /d "%~dp0"
echo A instalar dependencias do Node.js (servidor)...
call npm install
echo A instalar dependencias do frontend...
cd frontend
call npm install
echo.
pause