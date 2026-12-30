$ErrorActionPreference = 'Stop'
$log = Join-Path $PSScriptRoot '03-docker.log'
Start-Transcript -Path $log -Append | Out-Null

$installer = Join-Path $env:TEMP 'DockerDesktopInstaller.exe'
$url = 'https://desktop.docker.com/win/main/amd64/247714/Docker%20Desktop%20Installer.exe'

function Write-Step([string]$text) {
  Write-Host ""
  Write-Host "=== $text ==="
}

try {
  Write-Step "Checking Windows build"
  $build = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
  Write-Host "Build: $($build.CurrentBuild).$($build.UBR) ($($build.DisplayVersion))"
  if ([int]$build.CurrentBuild -lt 19045) {
    throw "Docker Desktop requires Windows 10 22H2 (19045). Current build: $($build.CurrentBuild)."
  }

  Write-Step "Downloading Docker Desktop 4.101.0"
  $ProgressPreference = 'SilentlyContinue'
  Invoke-WebRequest -Uri $url -OutFile $installer -UseBasicParsing
  Write-Host "Downloaded: $installer ($([math]::Round((Get-Item $installer).Length/1MB,1)) MB)"

  Write-Step "Installing in per-user mode (no admin)"
  $p = Start-Process -FilePath $installer -ArgumentList 'install','--user','--accept-license','--backend=wsl-2' -Wait -PassThru -NoNewWindow
  Write-Host "installer exit: $($p.ExitCode)"
  if ($p.ExitCode -ne 0) { throw "Docker Desktop installer failed with code $($p.ExitCode)." }

  Write-Step "Starting Docker Desktop"
  $exe = Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\Docker Desktop.exe'
  if (Test-Path $exe) {
    Start-Process $exe | Out-Null
    Write-Host "Docker Desktop started. Wait until it says 'Engine running'."
  } else {
    Write-Host "Could not find $exe. Open Docker Desktop from the Start menu."
  }
}
catch {
  Write-Host "ERROR: $($_.Exception.Message)"
  exit 1
}
finally {
  Stop-Transcript | Out-Null
}
