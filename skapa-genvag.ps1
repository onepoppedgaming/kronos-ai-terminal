# Skapar genvagen "Kronos Forecast" pa skrivbordet (med egen ikon).
param([switch]$Quiet)
$dir = $PSScriptRoot
$desk = [Environment]::GetFolderPath('Desktop')
$sh = New-Object -ComObject WScript.Shell
$lnk = $sh.CreateShortcut((Join-Path $desk 'Kronos Forecast.lnk'))
$lnk.TargetPath = Join-Path $dir 'start.bat'
$lnk.WorkingDirectory = $dir
$lnk.IconLocation = (Join-Path $dir 'kronos.ico') + ',0'
$lnk.Description = 'Kronos Forecast - XAUUSD och NQ'
$lnk.Save()
$n = $sh.CreateShortcut((Join-Path $desk 'Kronos Nattkorning.lnk'))
$n.TargetPath = Join-Path $dir 'nattkorning.bat'
$n.WorkingDirectory = $dir
$n.IconLocation = (Join-Path $dir 'kronos.ico') + ',0'
$n.Description = 'Kronos - manga backtest medan du sover'
$n.Save()
Write-Host '   genvagar pa skrivbordet: Kronos Forecast + Kronos Nattkorning'
