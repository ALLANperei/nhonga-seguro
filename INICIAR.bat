@echo off
chcp 65001 >nul
title Nhonga Seguro
cd /d "%~dp0"

rem Procura o Node.js mesmo que nao esteja no PATH do Windows.
where node >nul 2>nul && goto :temnode
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
if defined NVM_SYMLINK if exist "%NVM_SYMLINK%\node.exe" set "PATH=%NVM_SYMLINK%;%PATH%"
if exist "%~dp0..\node\node.exe" set "PATH=%~dp0..\node;%PATH%"
:temnode
where node >nul 2>nul
if errorlevel 1 (
  echo [ERRO] Nao encontrei o Node.js. Instale a versao LTS em https://nodejs.org e volte a abrir este ficheiro.
  pause
  exit /b 1
)

for /f "tokens=1 delims=v." %%a in ('node -v') do set NODEMAJOR=%%a
if %NODEMAJOR% LSS 20 (
  echo [ERRO] O Node.js e antigo. Instale a versao LTS em https://nodejs.org
  pause
  exit /b 1
)

if not exist node_modules (
  echo A instalar as dependencias. Pode demorar alguns minutos na primeira vez...
  call npm install --no-audit --no-fund > instalar-log.txt 2>&1
  if errorlevel 1 ( echo [ERRO] npm install falhou. Veja instalar-log.txt & type instalar-log.txt & pause & exit /b 1 )
)

if not exist .env (
  echo A criar a configuracao local...
  node -e "const c=require('crypto');require('fs').writeFileSync('.env','DATABASE_URL=pglite:./.data/nhonga\nAPP_SECRET='+c.randomBytes(48).toString('base64')+'\nSMS_PROVIDER=console\n')"
)

if not exist .data (
  echo A criar a base de dados local...
  call npm run setup >> instalar-log.txt 2>&1
  if errorlevel 1 ( echo [ERRO] Nao foi possivel criar a base de dados. & pause & exit /b 1 )
)

echo.
echo ============================================================
echo  Nhonga Seguro a arrancar em http://localhost:3000
echo  Os codigos SMS de teste aparecem nesta janela:
echo  procure a linha [SMS de desenvolvimento].
echo  Para parar: feche esta janela ou carregue Ctrl+C.
echo ============================================================
echo.
start "" cmd /c "timeout /t 8 >nul & start http://localhost:3000"
call npm run dev
pause
