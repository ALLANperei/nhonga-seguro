@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Feche primeiro a janela do site (INICIAR.bat): a base de dados local so aceita um programa de cada vez.
echo.
set /p ID=Cole o codigo do anuncio (a parte do endereco depois de /anuncios/): 
call npm run review -- %ID% publicar
pause
