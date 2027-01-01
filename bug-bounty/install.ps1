param(
  [string]$ConfigDir = (Join-Path $env:USERPROFILE ".config\opencode"),
  [string]$Model = "opencode-go/deepseek-v4.1-flash#high"
)

# Windows installer for the Agentic-Bug-Hunter skills, commands and agents
# (OpenCode target). Mirrors `install.sh --agent opencode`, but rewrites the
# agent frontmatter (Claude Code tools/model) to OpenCode frontmatter.

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

function Copy-Tree {
  param([string]$Source, [string]$Dest)
  if (-not (Test-Path $Source)) { return 0 }
  New-Item -ItemType Directory -Force $Dest | Out-Null
  $count = 0
  Get-ChildItem $Source -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($Source.Length).TrimStart('\', '/')
    $target = Join-Path $Dest $rel
    New-Item -ItemType Directory -Force (Split-Path -Parent $target) | Out-Null
    Copy-Item $_.FullName $target -Force
    $count++
  }
  return $count
}

$skills = Copy-Tree (Join-Path $root "skills") (Join-Path $ConfigDir "skills")
Write-Output "skills    -> $skills files"

$commands = Copy-Tree (Join-Path $root "commands") (Join-Path $ConfigDir "commands")
Write-Output "commands  -> $commands files"

$agentSrc = Join-Path $root "bughunter\agents"
$agentDst = Join-Path $ConfigDir "agents"
New-Item -ItemType Directory -Force $agentDst | Out-Null
$enc = New-Object System.Text.UTF8Encoding($false)
$agents = 0
Get-ChildItem $agentSrc -Filter *.md | Where-Object { $_.Name -ne "README.md" } | ForEach-Object {
  $name = $_.BaseName
  $raw = Get-Content $_.FullName -Raw -Encoding UTF8
  $m = [regex]::Match($raw, '(?s)^---\r?\n(.*?)\r?\n---\r?\n')
  if ($m.Success) {
    $fm = $m.Groups[1].Value
    $body = $raw.Substring($m.Length).TrimStart("`r", "`n")
    $desc = ([regex]::Match($fm, '(?m)^description:\s*(.+)$')).Groups[1].Value.Trim()
  } else {
    $desc = $name
    $body = $raw
  }
  $out = "---`nname: $name`ndescription: $desc`nmode: subagent`nmodel: $Model`n---`n`n$body"
  [System.IO.File]::WriteAllText((Join-Path $agentDst $_.Name), $out, $enc)
  $agents++
}
Write-Output "agents    -> $agents files"

Write-Output ""
Write-Output "Done -> $ConfigDir"
Write-Output "External tools: run .\install-tools.ps1 (from this folder)."
Write-Output "Engine scripts live in $root\bughunter\tools; run them with this folder as the working directory."
