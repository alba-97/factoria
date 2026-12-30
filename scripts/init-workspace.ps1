param(
  [Parameter(Mandatory = $true)][string]$Path
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$template = Join-Path $root "workspace-template"
$target = [System.IO.Path]::GetFullPath($Path)

$appsJson = Join-Path $target "factory\apps.json"
if (Test-Path $appsJson) {
  throw "workspace already initialized: $target"
}

New-Item -ItemType Directory -Force $target | Out-Null
New-Item -ItemType Directory -Force (Join-Path $target "apps") | Out-Null
Copy-Item (Join-Path $template "factory") (Join-Path $target "factory") -Recurse -Force
Copy-Item (Join-Path $template "README.md") (Join-Path $target "README.md") -Force

Write-Output "initialized $target"
Write-Output "next: cd $target; cd factory; node serve.js"
