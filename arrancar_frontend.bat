@echo off
cd /d "%~dp0frontend"
echo A instalar (se preciso) e arrancar o frontend UrbanMove...
if not exist node_modules call npm install
start "" http://localhost:5173
npm run dev
pause