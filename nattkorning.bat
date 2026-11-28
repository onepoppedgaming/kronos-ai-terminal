@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Kronos Nattkorning
if not exist ".venv\klar.txt" (
  echo  Kor start.bat forst, sa att allt installeras.
  pause
  exit /b 1
)
echo.
echo  KRONOS NATTKORNING
echo  Kor manga backtest och jamfor Kronos med slumpmodellen.
echo  Datorn halls vaken medan den kor. Resultatet syns i dashboarden.
echo  Tryck bara Enter for standardvalet inom hakparentes.
echo.
set "TF=1h"
set "RUNDOR=50"
set "MODELL=Kronos-mini"
set /p "TF=  Tidsram, t.ex. 1h eller 15m,1h,4h,1d [1h]: "
set /p "RUNDOR=  Antal backtest per marknad [50]: "
set /p "M=  Modell: 1 = mini (snabb), 2 = small (noggrannare) [1]: "
if "%M%"=="2" set "MODELL=Kronos-small"
echo.
".venv\Scripts\python.exe" server.py --natt --tidsram "%TF%" --rundor %RUNDOR% --model %MODELL% --vagar 20 --marknad "XAUUSD,NQ,ES"
echo.
pause
