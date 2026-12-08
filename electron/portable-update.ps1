param(
  [int]$WaitPid,
  [string]$Target,
  [string]$Replacement,
  [string]$Backup,
  [string]$Marker
)

$ErrorActionPreference = 'SilentlyContinue'
try { Wait-Process -Id $WaitPid -Timeout 120 } catch {}
Start-Sleep -Milliseconds 600

for ($i = 0; $i -lt 60; $i++) {
  try {
    $stream = [System.IO.File]::Open($Target, 'Open', 'ReadWrite', 'None')
    $stream.Close()
    break
  } catch {
    Start-Sleep -Milliseconds 250
  }
}

try {
  Remove-Item -LiteralPath $Marker -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $Backup -Force -ErrorAction Stop
  Move-Item -LiteralPath $Target -Destination $Backup -Force -ErrorAction Stop
  try {
    [System.IO.File]::Copy($Replacement, $Target, $true)
  } catch {
    Move-Item -LiteralPath $Backup -Destination $Target -Force -ErrorAction Stop
    throw
  }
  Set-Content -LiteralPath $Marker -Value $Backup -Encoding UTF8
  Start-Process -FilePath $Target -WorkingDirectory (Split-Path -Parent $Target)
} catch {
  Remove-Item -LiteralPath $Marker -Force -ErrorAction SilentlyContinue
  $log = Join-Path $env:TEMP 'characterforge-update.log'
  Add-Content -LiteralPath $log -Value ((Get-Date).ToString('o') + ' ' + $_.Exception.Message)
}
