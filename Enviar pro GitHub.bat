@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  Enviando esta pasta para github.com/rodrigoclf-dev/adalto-cell ...
echo.
where git >nul 2>&1 || (echo  [ERRO] O Git nao esta instalado. Baixe em https://git-scm.com/download/win & pause & exit /b 1)
if not exist .git git init -b main >nul
git config user.name >nul 2>&1 || git config user.name "Rodrigo C. Ferreira"
git config user.email >nul 2>&1 || git config user.email "rodrigoclf-dev@users.noreply.github.com"
git remote get-url origin >nul 2>&1 || git remote add origin https://github.com/rodrigoclf-dev/adalto-cell.git
git add -A
rem Trava de seguranca: se algum .env entrou, para tudo.
git diff --cached --name-only | findstr /r /i "\.env$ auth_whatsapp" >nul && (echo  [PAROU] Tem arquivo secreto ^(.env/auth_whatsapp^) na lista. Me chama. & git reset -q & pause & exit /b 1)
git commit -q -m "Atualização %date% %time:~0,5%" || echo  (nada novo pra salvar)
git push -u origin main
if errorlevel 1 (echo. & echo  [ERRO] Nao consegui enviar. Me manda um print dessa tela.) else (echo. & echo  Pronto! Salvo no GitHub.)
echo.
pause
