@echo off
cd /d "%~dp0"
set PGCLIENTENCODING=UTF8
rem Procura a pasta do PostgreSQL instalada (19, 18, 17, 16...)
set PG_BIN=C:\Program Files\PostgreSQL\19\bin
for /d %%v in ("C:\Program Files\PostgreSQL\*") do if exist "%%v\bin\psql.exe" set PG_BIN=%%v\bin
echo A usar %PG_BIN%

"%PG_BIN%\createdb.exe" -U postgres urbanmove 2>nul
"%PG_BIN%\psql.exe" -U postgres -d urbanmove -f scheme.sql
"%PG_BIN%\psql.exe" -U postgres -d urbanmove -f seed.sql
echo.
echo Base de dados pronta (volte a correr isto antes de cada demonstracao para repor os dados).
pause