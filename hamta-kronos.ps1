$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$ok = $false
foreach ($b in @('master', 'main')) {
  try {
    Invoke-WebRequest -UseBasicParsing "https://github.com/shiyu-coder/Kronos/archive/refs/heads/$b.zip" -OutFile kronos.zip
    $ok = $true; break
  } catch { }
}
if (-not $ok) { Write-Host 'Nedladdningen misslyckades'; exit 1 }
Expand-Archive kronos.zip -DestinationPath . -Force
Remove-Item kronos.zip
$d = Get-ChildItem -Directory -Filter 'Kronos-*' | Select-Object -First 1
if ($d) { Rename-Item $d.FullName 'Kronos' }
