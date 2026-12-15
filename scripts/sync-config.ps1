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

if ($Prune) {
  $excluded = @(
    "agents\rambo.md",
    "agents\autopilot.md",
    "agents\chain-builder.md",
    "agents\recon-agent.md",
    "agents\recon-ranker.md",
    "agents\report-writer.md",
    "agents\validator.md",
    "agents\web3-auditor.md",
    "skills\bb-methodology",
    "skills\bug-bounty",
    "skills\report-writing",
    "skills\security-arsenal",
    "skills\triage-validation",
    "skills\web2-recon",
    "skills\web2-vuln-classes",
    "skills\web3-audit"
  )
  foreach ($relative in $excluded) {
    $path = Join-Path $ConfigDir $relative
    if (Test-Path $path) {
      Remove-Item $path -Recurse -Force
      Write-Output "pruned $relative"
    }
  }
  Get-ChildItem (Join-Path $ConfigDir "commands") -Filter "job-*.md" -ErrorAction SilentlyContinue |
    ForEach-Object { Remove-Item $_.FullName -Force; Write-Output "pruned commands\$($_.Name)" }
}

Write-Output "done -> $ConfigDir"
