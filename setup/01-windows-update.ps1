$ErrorActionPreference = 'Stop'
$log = Join-Path $PSScriptRoot '01-windows-update.log'
Start-Transcript -Path $log -Append | Out-Null

function Write-Step([string]$text) {
  Write-Host ""
  Write-Host "=== $text ==="
}

try {
  Write-Step "Build actual: $((Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').CurrentBuild).$((Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').UBR) ($((Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').DisplayVersion))"

  $session = New-Object -ComObject Microsoft.Update.Session
  $searcher = $session.CreateUpdateSearcher()
  Write-Step "Buscando actualizaciones"
  $result = $searcher.Search("IsInstalled=0")
  $feature = @($result.Updates | Where-Object { $_.Title -match '22H2' })

  if ($feature.Count -eq 0) {
    throw "Windows Update no ofrece la actualizacion a 22H2."
  }

  $coll = New-Object -ComObject Microsoft.Update.UpdateColl
  foreach ($u in $feature) {
    Write-Host "Seleccionada: $($u.Title)"
    if (-not $u.EulaAccepted) { $u.AcceptEula() }
    $coll.Add($u) | Out-Null
  }

  Write-Step "Descargando (puede tardar bastante)"
  $downloader = $session.CreateUpdateDownloader()
  $downloader.Updates = $coll
  $downloadResult = $downloader.Download()
  Write-Host "Download ResultCode: $($downloadResult.ResultCode)"

  Write-Step "Instalando"
  $installer = $session.CreateUpdateInstaller()
  $installer.Updates = $coll
  $installResult = $installer.Install()
  Write-Host "Install ResultCode: $($installResult.ResultCode)"
  Write-Host "RebootRequired: $($installResult.RebootRequired)"

  $build = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
  Write-Step "Build ahora: $($build.CurrentBuild).$($build.UBR) ($($build.DisplayVersion))"
  if ($installResult.ResultCode -eq 2) {
    Write-Host "OK: actualizacion instalada. Reinicia Windows para completar."
  } else {
    Write-Host "ATENCION: ResultCode inesperado. Revisar el log."
  }
}
catch {
  Write-Host "ERROR: $($_.Exception.Message)"
  exit 1
}
finally {
  Stop-Transcript | Out-Null
}
