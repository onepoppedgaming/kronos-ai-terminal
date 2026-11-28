@echo off
rem Startar Kronos Forecast sa att den ocksa nas fran telefonen pa samma wifi.
rem Forsta gangen fragar Windows om brandvaggen - valj Tillat (privata natverk).
call "%~dp0start.bat" --host 0.0.0.0
