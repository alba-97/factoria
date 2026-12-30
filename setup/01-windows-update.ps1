$ErrorActionPreference = 'Stop'
$log = Join-Path $PSScriptRoot '01-windows-update.log'
Start-Transcript -Path $log -Append | Out-Null

function Write-Step([string]$text) {
  Write-Host ""
  Write-Host "=== $text ==="
}

try {
  Write-Step "Current build: $((Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').CurrentBuild).$((Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').UBR) ($((Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').DisplayVersion))"

  $session = New-Object -ComObject Microsoft.Update.Session
  $searcher = $session.CreateUpdateSearcher()
  Write-Step "Searching for updates"
  $result = $searcher.Search("IsInstalled=0")
  $feature = @($result.Updates | Where-Object { $_.Title -match '22H2' })

  if ($feature.Count -eq 0) {
    throw "Windows Update does not offer the 22H2 update."
  }

  $coll = New-Object -ComObject Microsoft.Update.UpdateColl
  foreach ($u in $feature) {
    Write-Host "Selected: $($u.Title)"
    if (-not $u.EulaAccepted) { $u.AcceptEula() }
    $coll.Add($u) | Out-Null
  }

  Write-Step "Downloading (this may take a while)"
  $downloader = $session.CreateUpdateDownloader()
  $downloader.Updates = $coll
  $downloadResult = $downloader.Download()
  Write-Host "Download ResultCode: $($downloadResult.ResultCode)"

  Write-Step "Installing"
  $installer = $session.CreateUpdateInstaller()
  $installer.Updates = $coll
  $installResult = $installer.Install()
  Write-Host "Install ResultCode: $($installResult.ResultCode)"
  Write-Host "RebootRequired: $($installResult.RebootRequired)"

  $build = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
  Write-Step "Current build: $($build.CurrentBuild).$($build.UBR) ($($build.DisplayVersion))"
  if ($installResult.ResultCode -eq 2) {
    Write-Host "OK: update installed. Restart Windows to complete."
  } else {
    Write-Host "WARNING: unexpected ResultCode. Check the log."
  }
}
catch {
  Write-Host "ERROR: $($_.Exception.Message)"
  exit 1
}
finally {
  Stop-Transcript | Out-Null
}
