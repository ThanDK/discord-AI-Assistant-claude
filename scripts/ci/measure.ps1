<#
  Where the time of one discord-bot.ps1 call goes, on the machine that runs this. Prints a table and
  changes nothing. Written on 2026-11-11: the four web-contract rows that make the app call the script
  took 20 to 47 seconds each on GitHub's machine and 1 to 2 on the owner's PC, and nobody had measured
  why. CI runs it as a step that cannot fail the run (.github/workflows/ci.yml).

  Usage: scripts\ci\measure.ps1
#>
$ErrorActionPreference = 'Continue'
$Root = Split-Path (Split-Path $PSScriptRoot)
$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$rows = New-Object System.Collections.Generic.List[object]
function Row([string]$What, [scriptblock]$Body) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $note = ''
  try { $note = [string](& $Body) } catch { $note = "error: $($_.Exception.Message)" }
  $rows.Add([pscustomobject]@{ Seconds = [math]::Round($sw.Elapsed.TotalSeconds, 2); What = $What; Note = $note })
}
# Each line runs in a fresh Windows PowerShell 5.1, as the settings app starts the script.
function Fresh([string]$Command) { & $ps -NoProfile -ExecutionPolicy Bypass -Command $Command | Out-String | ForEach-Object { $_.Trim() } }

Row 'a fresh PowerShell that does nothing' { Fresh 'exit' }
Row 'Get-Command for a program that is not installed' { Fresh '[bool](Get-Command no-such-program-xyz -ErrorAction SilentlyContinue)' }
Row 'the same, a second time (is anything remembered?)' { Fresh '[bool](Get-Command no-such-program-xyz -ErrorAction SilentlyContinue)' }
Row 'the same, looking only for programs (-CommandType Application)' { Fresh '[bool](Get-Command no-such-program-xyz -CommandType Application -ErrorAction SilentlyContinue)' }
Row 'Get-Command for a program that is installed (bun)' { Fresh '[bool](Get-Command bun -ErrorAction SilentlyContinue)' }
Row 'every process with its command line (Get-CimInstance Win32_Process)' { Fresh '@(Get-CimInstance Win32_Process).Count' }
Row 'the first cmdlet of a module not loaded yet (ConvertTo-Json)' { Fresh '(@{a=1} | ConvertTo-Json -Compress).Length' }
Row 'Get-NetTCPConnection for one port' { Fresh '@(Get-NetTCPConnection -LocalPort 7878 -ErrorAction SilentlyContinue).Count' }
foreach ($cmd in 'state', 'tunnel-status', 'funnel-status') {
  Row "discord-bot.ps1 $cmd" { (& $ps -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Root 'discord-bot.ps1') $cmd | Out-String).Trim().Length.ToString() + ' chars out' }
}
Row 'modules on PSModulePath' { Fresh '@(Get-Module -ListAvailable).Count' }

$rows | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
Write-Host ("PSModulePath folders: " + (($env:PSModulePath -split ';') | Where-Object { $_ }).Count)
