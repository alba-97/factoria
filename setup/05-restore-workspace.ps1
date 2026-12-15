$ErrorActionPreference = 'Stop'
$log = Join-Path $PSScriptRoot '05-restore-workspace.log'
Start-Transcript -Path $log -Append | Out-Null

function Write-Step([string]$text) {
  Write-Host ""
  Write-Host "=== $text ==="
}

try {
  $dockerBin = Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin'
  if (Test-Path $dockerBin) { $env:PATH = "$dockerBin;$env:PATH" }

  $factory = Split-Path $PSScriptRoot -Parent
  Set-Location $factory

  Write-Step "Waiting for Docker"
  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    docker info --format '{{.ServerVersion}}' 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Seconds 10
  }
  if (-not $ready) { throw "Docker is not responding. Open Docker Desktop and wait for 'Engine running'." }
  Write-Host "Docker OK"

  Write-Step "Verifying that the container exists"
  docker compose up -d
  docker compose ps

  Write-Step "Copying backup into the container"
  docker cp .\factory-workspace-backup.tgz software-factory:/tmp/factory-workspace-backup.tgz

  Write-Step "Replacing /workspace"
  docker compose exec -T factory sh -lc "find /workspace -mindepth 1 -maxdepth 1 -exec rm -rf {} + && tar xzf /tmp/factory-workspace-backup.tgz -C /workspace"

  Write-Step "Restarting container"
  docker compose restart
  Start-Sleep -Seconds 5
  docker compose ps

  Write-Step "Verifying contents"
  docker compose exec -T factory sh -lc "ls -la /workspace && echo '---' && ls /workspace/factory && echo '---' && ls /workspace/apps"
  Write-Host ""
  Write-Host "Workspace restore complete. Dashboard: http://localhost:8000/dashboard.html"
}
catch {
  Write-Host "ERROR: $($_.Exception.Message)"
  exit 1
}
finally {
  Stop-Transcript | Out-Null
}
