$ErrorActionPreference = 'Stop'
$drives = @([IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq 'Removable' -and $_.IsReady })
if ($drives.Count -ne 1) { throw 'Connect only the pendrive intended for xyz, then run setup again.' }
$directory = Join-Path $drives[0].RootDirectory.FullName 'RadhikaERP\xyz'
$backend = Join-Path $PSScriptRoot 'backend'
Push-Location $backend
try {
    python scripts/prepare-xyz.py $directory
    if ($LASTEXITCODE -ne 0) { throw 'Pendrive setup did not finish.' }
} finally {
    Pop-Location
}
