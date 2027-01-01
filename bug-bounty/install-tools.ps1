param(
  [switch]$WithCredentialAttack
)

# Windows adaptation of install_tools.sh: Python deps + Go tools + nmap hint.
# Does not touch anything outside Python packages and the Go binary directory.

$ErrorActionPreference = "Continue"
$root = $PSScriptRoot

function Test-Cmd {
  param([string]$Name)
  return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

Write-Output "============================================="
Write-Output "  Agentic-Bug-Hunter: Windows tools installer"
Write-Output "============================================="
Write-Output ""

# --- Python + helper dependencies ---
$py = $null
foreach ($cand in @("python", "py")) {
  if (-not (Test-Cmd $cand)) { continue }
  $ver = & $cand --version 2>$null
  if ($LASTEXITCODE -eq 0) { $py = $cand; break }
}
if ($py) {
  Write-Output "[*] Python: $ver"
  & $py -m pip install -r (Join-Path $root "requirements.txt")
} else {
  Write-Output "[!] Python 3.10+ not found. Install it (winget install -e --id Python.Python.3.12) and re-run."
}

# --- Go tools ---
if (Test-Cmd "go") {
  $gopath = (& go env GOPATH).Trim()
  $env:Path = "$env:Path;$gopath\bin"
  Write-Output "[*] Go: $(& go version)"
  $goTools = [ordered]@{
    subfinder = "github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest"
    httpx     = "github.com/projectdiscovery/httpx/cmd/httpx@latest"
    nuclei    = "github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest"
    ffuf      = "github.com/ffuf/ffuf/v2@latest"
    katana    = "github.com/projectdiscovery/katana/cmd/katana@latest"
    dnsx      = "github.com/projectdiscovery/dnsx/cmd/dnsx@latest"
    gau       = "github.com/lc/gau/v2/cmd/gau@v2.2.4"
    dalfox    = "github.com/hahwul/dalfox/v2@v2.13.0"
    subjack   = "github.com/haccer/subjack@v0.0.0-20260316055456-b53899ce6230"
  }
  if ($WithCredentialAttack) {
    $goTools["kerbrute"] = "github.com/ropnop/kerbrute@v1.0.3"
  }
  foreach ($tool in $goTools.Keys) {
    if (Test-Cmd $tool) {
      Write-Output "[+] $tool already installed"
      continue
    }
    Write-Output "[*] installing $tool ..."
    & go install $goTools[$tool]
  }
  if ($env:Path -notlike "*$gopath\bin*") {
    Write-Output "[!] Add Go's bin folder to your PATH: $gopath\bin"
  }
} else {
  Write-Output "[!] Go not found. Install it (winget install -e --id GoLang.Go) and re-run for the Go tools."
}

# --- nmap (winget hint; not auto-installed) ---
if (-not (Test-Cmd "nmap")) {
  Write-Output "[!] nmap not found. Install it with: winget install -e --id Insecure.Nmap"
}

# --- nuclei templates ---
if (Test-Cmd "nuclei") {
  Write-Output "[*] updating nuclei templates ..."
  & nuclei -update-templates
}

Write-Output ""
Write-Output "Verification:"
$all = @("subfinder", "httpx", "nuclei", "ffuf", "katana", "dnsx", "gau", "dalfox", "subjack", "nmap")
$installed = 0
foreach ($tool in $all) {
  if (Test-Cmd $tool) {
    Write-Output ("[+] {0}: {1}" -f $tool, (Get-Command $tool).Source)
    $installed++
  } else {
    Write-Output "[-] ${tool}: NOT FOUND"
  }
}
Write-Output ""
Write-Output "Installed: $installed / $($all.Count)"
