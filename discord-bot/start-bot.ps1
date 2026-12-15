# Supervisor: keeps bot.mjs alive and restarts it after crashes.
# Runs hidden from the FactoriaDiscordBot scheduled task.
$ErrorActionPreference = "Continue"
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $dir
$log = Join-Path $dir "bot.log"
$supervisorPidFile = Join-Path $dir "supervisor.pid"

$mutex = New-Object System.Threading.Mutex($false, "FactoriaDiscordBotSupervisor")
if (-not $mutex.WaitOne(0)) {
  Write-Output "supervisor already running"
  exit 0
}

$PID | Set-Content $supervisorPidFile

while ($true) {
  Add-Content -Path $log -Value "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] starting bot" -Encoding utf8
  & node bot.mjs 2>&1 | Out-File -FilePath $log -Append -Encoding utf8
  $code = $LASTEXITCODE
  Add-Content -Path $log -Value "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] bot exited ($code); restarting in 5s" -Encoding utf8
  Start-Sleep -Seconds 5
}
