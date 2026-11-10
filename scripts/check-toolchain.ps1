<#
  Compares the tools installed on this PC with the security floors in toolchain.json ("local").
  Read-only and offline: it only runs each tool's version command.
  FAIL = below the floor (update it), WARN = not installed. Exit code 1 on any FAIL.
  Usage: scripts\check-toolchain.ps1
#>
$ErrorActionPreference = 'Continue'
$Root = Split-Path $PSScriptRoot
$floors = (Get-Content (Join-Path $Root 'toolchain.json') -Raw -Encoding UTF8 | ConvertFrom-Json).local

# Tools may be installed without being on PATH (same fallbacks as discord-bot.ps1).
function Find-Exe([string]$Name, [string[]]$Fallbacks) {
  $c = Get-Command $Name -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  foreach ($p in $Fallbacks) { if (Test-Path $p) { return $p } }
  return $null
}

# name -> how to read its version as dotted numbers. Git for Windows "2.55.0.windows.5" becomes
# 2.55.0.5 so the Windows patch level counts.
$probes = [ordered]@{
  bun         = @{ exe = Find-Exe 'bun' @(); args = @('--version'); re = '(\d+\.\d+\.\d+)' }
  claude      = @{ exe = Find-Exe 'claude' @(); args = @('--version'); re = '(\d+\.\d+\.\d+)' }
  node        = @{ exe = Find-Exe 'node' @(); args = @('--version'); re = '(\d+\.\d+\.\d+)' }
  git         = @{ exe = Find-Exe 'git' @(); args = @('--version'); re = '(\d+\.\d+\.\d+)(?:\.windows\.(\d+))?' }
  cloudflared = @{ exe = Find-Exe 'cloudflared' @('C:\Program Files (x86)\cloudflared\cloudflared.exe', 'C:\Program Files\cloudflared\cloudflared.exe'); args = @('--version'); re = '(\d+\.\d+\.\d+)' }
  tailscale   = @{ exe = Find-Exe 'tailscale' @('C:\Program Files\Tailscale\tailscale.exe'); args = @('version'); re = '(\d+\.\d+\.\d+)' }
}

$rows = foreach ($name in $floors.PSObject.Properties.Name | Where-Object { $_ -ne '$comment' }) {
  $floor = $floors.$name
  $p = $probes[$name]
  if (-not $p) { [pscustomobject]@{ Result = 'WARN'; Tool = $name; Installed = '?'; Minimum = $floor.min; Why = 'no version probe for this tool in check-toolchain.ps1' }; continue }
  if (-not $p.exe) { [pscustomobject]@{ Result = 'WARN'; Tool = $name; Installed = 'not installed'; Minimum = $floor.min; Why = $floor.why }; continue }
  $out = (& $p.exe @($p.args) 2>&1 | Out-String)
  $m = [regex]::Match($out, $p.re)
  if (-not $m.Success) { [pscustomobject]@{ Result = 'WARN'; Tool = $name; Installed = 'unreadable'; Minimum = $floor.min; Why = $floor.why }; continue }
  $v = $m.Groups[1].Value + $(if ($m.Groups.Count -gt 2 -and $m.Groups[2].Success) { '.' + $m.Groups[2].Value } else { '' })
  [pscustomobject]@{ Result = $(if ([version]$v -ge [version]$floor.min) { 'PASS' } else { 'FAIL' }); Tool = $name; Installed = $v; Minimum = $floor.min; Why = $floor.why }
}

# discord-bot.ps1 and the tests launch (Get-Command bun).Source with Start-Process, which runs only a
# real bun.exe. An npm-installed bun puts bun.ps1/bun.cmd wrappers first on PATH ("not a valid Win32
# application"), so the version can pass while every app start fails.
$bunCmd = Get-Command bun -ErrorAction SilentlyContinue
if ($bunCmd -and $bunCmd.Source -notmatch '\.exe$') {
  $rows = @($rows) + [pscustomobject]@{ Result = 'FAIL'; Tool = 'bun launcher'; Installed = $bunCmd.Source; Minimum = 'bun.exe'; Why = 'winget install Oven-sh.Bun, then npm uninstall -g bun' }
}

$rows | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
if (@($rows | Where-Object Result -eq 'FAIL').Count) { Write-Host 'Update the FAIL rows (e.g. winget upgrade <id>), then run this again.'; exit 1 }
