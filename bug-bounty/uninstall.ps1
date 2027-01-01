param(
  [string]$ConfigDir = (Join-Path $env:USERPROFILE ".config\opencode")
)

# Windows adaptation of uninstall.sh (OpenCode target): removes the bug-bounty
# skills, commands and agents installed by install.ps1 from the OpenCode config.

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

$removed = 0

foreach ($skill in Get-ChildItem (Join-Path $root "skills") -Directory) {
  $target = Join-Path $ConfigDir "skills\$($skill.Name)"
  if (Test-Path $target) {
    Remove-Item $target -Recurse -Force
    Write-Output "removed skill $($skill.Name)"
    $removed++
  }
}

foreach ($cmd in Get-ChildItem (Join-Path $root "commands") -Filter *.md) {
  $target = Join-Path $ConfigDir "commands\$($cmd.Name)"
  if (Test-Path $target) {
    Remove-Item $target -Force
    Write-Output "removed command $($cmd.BaseName)"
    $removed++
  }
}

foreach ($agent in Get-ChildItem (Join-Path $root "bughunter\agents") -Filter *.md | Where-Object { $_.Name -ne "README.md" }) {
  $target = Join-Path $ConfigDir "agents\$($agent.Name)"
  if (Test-Path $target) {
    Remove-Item $target -Force
    Write-Output "removed agent $($agent.BaseName)"
    $removed++
  }
}

Write-Output "done: $removed items removed from $ConfigDir"
