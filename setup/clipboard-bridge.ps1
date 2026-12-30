param(
  [string]$OutDir = (Join-Path $PSScriptRoot '..\inbox'),
  [int]$IntervalMs = 800
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$OutDir = [IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$log = Join-Path $OutDir 'clipboard.log'

function Write-Log([string]$text) {
  try { "[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $text | Add-Content -Path $log } catch {}
}

Write-Log "bridge started (pid $PID, out=$OutDir)"

$lastHash = ''
while ($true) {
  try {
    if ([System.Windows.Forms.Clipboard]::ContainsImage()) {
      $img = [System.Windows.Forms.Clipboard]::GetImage()
      if ($img) {
        $ms = New-Object IO.MemoryStream
        $img.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        $bytes = $ms.ToArray()
        $sha = [Security.Cryptography.SHA256]::Create()
        $hash = [BitConverter]::ToString($sha.ComputeHash($bytes))
        $sha.Dispose()
        if ($hash -ne $lastHash) {
          $lastHash = $hash
          $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
          [IO.File]::WriteAllBytes((Join-Path $OutDir 'clipboard.png'), $bytes)
          [IO.File]::WriteAllBytes((Join-Path $OutDir "clipboard-$stamp.png"), $bytes)
          Write-Log ("image {0}x{1} -> clipboard.png (+ clipboard-{2}.png)" -f $img.Width, $img.Height, $stamp)
        }
        $img.Dispose()
        $ms.Dispose()
      }
    }
  }
  catch {
    # The clipboard can be locked by another process for a moment; retry.
  }
  Start-Sleep -Milliseconds $IntervalMs
}
