[CmdletBinding()]
param(
  [Parameter(Position = 0)]
  [ValidateSet("up", "down", "restart", "build", "opencode", "login", "shell", "test", "logs", "status", "backup", "export", "reset", "clipboard", "clipboard-stop", "help")]
  [string]$Action = "up",
  [switch]$Force
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Show-Help {
  Write-Host @"
Software factory sandbox

  .\sandbox.ps1 up         Build and start the sandbox + dashboard
  .\sandbox.ps1 login      OpenCode login (first time)
  .\sandbox.ps1 opencode   OpenCode TUI inside the sandbox
  .\sandbox.ps1 shell      bash inside the sandbox
  .\sandbox.ps1 test       Run the notes-api tests inside the sandbox
  .\sandbox.ps1 status     Container status
  .\sandbox.ps1 logs       Follow container logs
  .\sandbox.ps1 backup     Tar the workspace volume into this folder
  .\sandbox.ps1 export     Copy the workspace volume to .\workspace-export
  .\sandbox.ps1 clipboard  Bridge Windows clipboard images to .\inbox (for @inbox\clipboard.png)
  .\sandbox.ps1 clipboard-stop  Stop the clipboard bridge
  .\sandbox.ps1 down       Stop the sandbox (volumes stay)
  .\sandbox.ps1 reset      Delete the volumes and reseed (destructive)

Dashboard: http://localhost:8000/dashboard.html
"@
}

switch ($Action) {
  "up" {
    docker compose up -d
    docker compose ps
  }
  "build" {
    docker compose build
    docker compose up -d
  }
  "down" {
    docker compose down
  }
  "restart" {
    docker compose restart
  }
  "opencode" {
    docker compose exec -it factory opencode
  }
  "login" {
    docker compose exec -it factory opencode auth login
  }
  "shell" {
    docker compose exec -it factory bash
  }
  "test" {
    docker compose exec -T factory sh -lc "cd /workspace/apps/notes-api && npm test"
  }
  "logs" {
    docker compose logs -f --tail 100
  }
  "status" {
    docker compose ps
  }
  "backup" {
    $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
    docker run --rm -v software-factory-workspace:/data -v "${PSScriptRoot}:/backup" alpine:3.20 sh -c "tar czf /backup/factory-workspace-$stamp.tgz -C /data ."
    Write-Host "Backup written to factory-workspace-$stamp.tgz"
  }
  "export" {
    $target = Join-Path $PSScriptRoot "workspace-export"
    New-Item -ItemType Directory -Force -Path $target | Out-Null
    docker cp software-factory:/workspace/. $target
    Write-Host "Workspace exported to $target"
  }
  "clipboard" {
    $bridge = Join-Path $PSScriptRoot 'setup\clipboard-bridge.ps1'
    $pidFile = Join-Path $PSScriptRoot 'setup\clipboard-bridge.pid'
    if (Test-Path $pidFile) {
      $old = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
      if ($old -and (Get-Process -Id $old -ErrorAction SilentlyContinue)) {
        Write-Host "Clipboard bridge already running (PID $old)."
        Write-Host "Images go to $PSScriptRoot\inbox\clipboard.png (container: /workspace/inbox/clipboard.png)"
        break
      }
    }
    $p = Start-Process powershell.exe -WindowStyle Hidden -ArgumentList '-NoProfile','-STA','-ExecutionPolicy','Bypass','-File',"`"$bridge`"" -PassThru
    $p.Id | Set-Content $pidFile
    Write-Host "Clipboard bridge started (PID $($p.Id))."
    Write-Host "Copy an image, then reference @inbox\clipboard.png in OpenCode."
  }
  "clipboard-stop" {
    $pidFile = Join-Path $PSScriptRoot 'setup\clipboard-bridge.pid'
    if (Test-Path $pidFile) {
      $old = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
      if ($old) { Stop-Process -Id $old -Force -ErrorAction SilentlyContinue }
      Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
    Write-Host "Clipboard bridge stopped."
  }
  "reset" {
    if (-not $Force) {
      $answer = Read-Host "This deletes the workspace and OpenCode volumes. Type RESET to continue"
      if ($answer -ne "RESET") { Write-Host "Cancelled."; exit 1 }
    }
    docker compose down -v
    docker compose up -d --build
    docker compose ps
  }
  default {
    Show-Help
  }
}
