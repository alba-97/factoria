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
  Write-Step "Habilitando Microsoft-Windows-Subsystem-Linux"
  $p1 = Start-Process dism.exe -ArgumentList '/online','/enable-feature','/featurename:Microsoft-Windows-Subsystem-Linux','/all','/norestart' -Wait -PassThru -NoNewWindow
  Write-Host "dism WSL exit: $($p1.ExitCode)"

  Write-Step "Habilitando VirtualMachinePlatform"
  $p2 = Start-Process dism.exe -ArgumentList '/online','/enable-feature','/featurename:VirtualMachinePlatform','/all','/norestart' -Wait -PassThru -NoNewWindow
  Write-Host "dism VMP exit: $($p2.ExitCode)"

  Write-Step "Descargando WSL 3.0.5"
  $ProgressPreference = 'SilentlyContinue'
  Invoke-WebRequest -Uri $wslUrl -OutFile $wslMsi -UseBasicParsing
  Write-Host "Descargado: $wslMsi ($([math]::Round((Get-Item $wslMsi).Length/1MB,1)) MB)"

  Write-Step "Instalando WSL"
  $p3 = Start-Process msiexec.exe -ArgumentList '/i',"`"$wslMsi`"",'/qn','/norestart' -Wait -PassThru -NoNewWindow
  Write-Host "msiexec exit: $($p3.ExitCode)"
  if ($p3.ExitCode -ne 0 -and $p3.ExitCode -ne 3010) {
    throw "La instalacion de WSL fallo con codigo $($p3.ExitCode)."
  }

  Write-Step "Listo. Reinicia Windows para activar WSL2."
}
catch {
  Write-Host "ERROR: $($_.Exception.Message)"
  exit 1
}
finally {
  Stop-Transcript | Out-Null
}
