# Watchdog: if the bot task is not running, start it.
$ErrorActionPreference = "SilentlyContinue"
try {
  $task = Get-ScheduledTask -TaskName "FactoriaDiscordBot"
  if ($task.State -ne "Running") {
    Start-ScheduledTask -TaskName "FactoriaDiscordBot"
  }
} catch { }
