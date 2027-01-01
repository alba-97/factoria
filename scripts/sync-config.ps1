param(
  [string]$ConfigDir = (Join-Path $env:USERPROFILE ".config\opencode"),
  [switch]$Prune
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

$sets = @(
  @{ Name = "agents";   Source = Join-Path $root "agents";   Dest = Join-Path $ConfigDir "agents" },
  @{ Name = "commands"; Source = Join-Path $root "commands"; Dest = Join-Path $ConfigDir "commands" },
  @{ Name = "skills";   Source = Join-Path $root "skills";   Dest = Join-Path $ConfigDir "skills" }
)

foreach ($set in $sets) {
  if (-not (Test-Path $set.Source)) { continue }
  New-Item -ItemType Directory -Force $set.Dest | Out-Null
  Get-ChildItem $set.Source -Recurse -File | ForEach-Object {
    $relative = $_.FullName.Substring($set.Source.Length).TrimStart('\', '/')
    $target = Join-Path $set.Dest $relative
    New-Item -ItemType Directory -Force (Split-Path -Parent $target) | Out-Null
    Copy-Item $_.FullName $target -Force
  }
  Write-Output "synced $($set.Name) -> $($set.Dest)"
}

$bbInstall = Join-Path $root "bug-bounty\install.ps1"
if (Test-Path $bbInstall) {
  & $bbInstall -ConfigDir $ConfigDir
}

if ($Prune) {
  # Local-only agents that are not part of this kit (job-search helper).
  $excluded = @(
    "agents\rambo.md"
  )
  foreach ($relative in $excluded) {
    $path = Join-Path $ConfigDir $relative
    if (Test-Path $path) {
      Remove-Item $path -Recurse -Force
      Write-Output "pruned $relative"
    }
  }
}

Write-Output "done -> $ConfigDir"
