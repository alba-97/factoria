$ErrorActionPreference = 'Stop'
$log = Join-Path $PSScriptRoot '04-terminal.log'
Start-Transcript -Path $log -Append | Out-Null

$zip = Join-Path $env:TEMP 'WindowsTerminal10.zip'
$dir = Join-Path $env:TEMP 'WindowsTerminal10'
$url = 'https://github.com/microsoft/terminal/releases/download/v1.25.3131.0/Microsoft.WindowsTerminal_1.25.3131.0_8wekyb3d8bbwe.msixbundle_Windows10_PreinstallKit.zip'

function Write-Step([string]$text) {
  Write-Host ""
  Write-Host "=== $text ==="
}

try {
  Write-Step "Descargando Windows Terminal (kit Windows 10)"
  $ProgressPreference = 'SilentlyContinue'
  Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing

  if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
  Expand-Archive -Path $zip -DestinationPath $dir -Force
  Write-Host "Extraido en $dir"

  Write-Step "Instalando dependencias"
  Get-ChildItem $dir -Recurse -Include *.appx,*.msix -File -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -notmatch '_(arm|arm64|x86)_' } |
    ForEach-Object {
    Write-Host "Dependencia: $($_.Name)"
    Add-AppxPackage -Path $_.FullName -ErrorAction Stop
  }

  Write-Step "Instalando Windows Terminal"
  $bundle = Get-ChildItem $dir -Recurse -Filter '*.msixbundle' -File | Select-Object -First 1
  if (-not $bundle) { throw "No encontre el msixbundle de Terminal." }
  Add-AppxPackage -Path $bundle.FullName -ErrorAction Stop

  Write-Step "Verificando"
  Get-AppxPackage -Name 'Microsoft.WindowsTerminal' | Select-Object Name,Version | Format-Table -AutoSize
  $wt = Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\wt.exe'
  Write-Host "wt.exe presente: $(Test-Path $wt)"
}
catch {
  Write-Host "ERROR: $($_.Exception.Message)"
  exit 1
}
finally {
  Stop-Transcript | Out-Null
}
