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
  if (Test-Path -LiteralPath $Backup) {
    Remove-Item -LiteralPath $Backup -Force -ErrorAction Stop
  }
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
  # Fallback: keep a working app. Restore the old file if it was moved away,
  # log how to replace it by hand, and relaunch the old version.
  if (-not (Test-Path -LiteralPath $Target) -and (Test-Path -LiteralPath $Backup)) {
    Move-Item -LiteralPath $Backup -Destination $Target -Force
  }
  $folder = Split-Path -Parent $Target
  $log = Join-Path $env:TEMP 'characterforge-update.log'
  Add-Content -LiteralPath $log -Value ((Get-Date).ToString('o') + ' ' + $_.Exception.Message +
    ' Replace manually in folder ' + $folder + ': ' + $Replacement + ' -> ' + $Target)
  if (Test-Path -LiteralPath $Target) {
    Start-Process -FilePath $Target -WorkingDirectory $folder
  }
}
