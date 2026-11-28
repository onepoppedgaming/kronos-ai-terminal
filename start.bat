@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Kronos Forecast
echo.
echo  KRONOS FORECAST - startar...
echo.

if exist ".venv\klar.txt" if exist "Kronos\model" goto run

set "PY="
py -3.13 --version >nul 2>nul && set "PY=py -3.13"
if not defined PY py -3.12 --version >nul 2>nul && set "PY=py -3.12"
if not defined PY py -3.11 --version >nul 2>nul && set "PY=py -3.11"
if not defined PY goto nopython
echo  Anvander: %PY%

if exist "Kronos\model" goto havekronos
echo  [1/3] Laddar ned Kronos fran GitHub...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0hamta-kronos.ps1"
if not exist "Kronos\model" goto nokronos
:havekronos

if exist ".venv\klar.txt" goto run
echo  [2/3] Installerar paket - tar 5-15 minuter forsta gangen...
%PY% -m venv .venv
if errorlevel 1 goto fail
".venv\Scripts\python.exe" -m pip install --upgrade pip
".venv\Scripts\python.exe" krav.py Kronos\requirements.txt krav.txt
if errorlevel 1 goto fail
".venv\Scripts\python.exe" -m pip install --prefer-binary -r krav.txt
if errorlevel 1 goto fail
echo ok> ".venv\klar.txt"

:run
echo  [3/3] Startar dashboarden...
".venv\Scripts\python.exe" server.py %*
echo.
echo  Servern stangdes.
pause
exit /b 0

:nopython
echo  Hittar inte Python 3.13.
echo  Installera Windows installer 64-bit fran python.org/downloads/release/python-31317/
echo  och kryssa i "Add python.exe to PATH". Kor sedan start.bat igen.
pause
exit /b 1

:nokronos
echo  Kunde inte ladda ned Kronos. Kolla internet och forsok igen.
pause
exit /b 1

:fail
echo  Nagot gick fel under installationen - ta en bild pa fonstret och skicka till Claude.
if exist ".venv" rmdir /s /q ".venv"
pause
exit /b 1
