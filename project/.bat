@echo off
title Adalto Cell - Iniciando o sistema...
color 0D

echo.
echo   Abrindo o sistema Adalto Cell, aguarde...
echo.

cd /d D:\LojaCell

start "Adalto Cell - NAO FECHE ESTA JANELA" cmd /k "npm run dev"

timeout /t 6 /nobreak >nul

start "" http://localhost:5173

exit