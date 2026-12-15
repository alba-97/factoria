$ErrorActionPreference = 'Stop'
$log = Join-Path $PSScriptRoot '02-wsl.log'
Start-Transcript -Path $log -Append | Out-Null

$wslMsi = Join-Path $env:TEMP 'wsl.3.0.5.0.x64.msi'
$wslUrl = 'https://github.com/microsoft/WSL/releases/download/3.0.5/wsl.3.0.5.0.x64.msi'

function Write-Step([string]$text) {
  Write-Host ""
  Write-Host "=== $text ==="
}

try {
  Write-Step "Enabling Microsoft-Windows-Subsystem-Linux"
  $p1 = Start-Process dism.exe -ArgumentList '/online','/enable-feature','/featurename:Microsoft-Windows-Subsystem-Linux','/all','/norestart' -Wait -PassThru -NoNewWindow
  Write-Host "dism WSL exit: $($p1.ExitCode)"

  Write-Step "Enabling VirtualMachinePlatform"
  $p2 = Start-Process dism.exe -ArgumentList '/online','/enable-feature','/featurename:VirtualMachinePlatform','/all','/norestart' -Wait -PassThru -NoNewWindow
  Write-Host "dism VMP exit: $($p2.ExitCode)"

  Write-Step "Downloading WSL 3.0.5"
  $ProgressPreference = 'SilentlyContinue'
  Invoke-WebRequest -Uri $wslUrl -OutFile $wslMsi -UseBasicParsing
  Write-Host "Downloaded: $wslMsi ($([math]::Round((Get-Item $wslMsi).Length/1MB,1)) MB)"

  Write-Step "Installing WSL"
  $p3 = Start-Process msiexec.exe -ArgumentList '/i',"`"$wslMsi`"",'/qn','/norestart' -Wait -PassThru -NoNewWindow
  Write-Host "msiexec exit: $($p3.ExitCode)"
  if ($p3.ExitCode -ne 0 -and $p3.ExitCode -ne 3010) {
    throw "WSL installation failed with code $($p3.ExitCode)."
  }

  Write-Step "Done. Restart Windows to enable WSL2."
}
catch {
  Write-Host "ERROR: $($_.Exception.Message)"
  exit 1
}
finally {
  Stop-Transcript | Out-Null
}
