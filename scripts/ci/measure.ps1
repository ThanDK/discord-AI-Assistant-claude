<#
  Where the time of one discord-bot.ps1 call goes, on the machine that runs this. Prints a table and
  changes nothing. Written on 2026-11-11: the four web-contract rows that make the app call the script
  took 20 to 47 seconds each on GitHub's machine and 1 to 2 on the owner's PC, and nobody had measured
  why. Its first run there showed the cause (docs/ADR-010); the rows at the end time the call the way the
  app makes it. CI runs it as a step that cannot fail the run (.github/workflows/ci.yml).

  Usage: scripts\ci\measure.ps1 [-Before]
#>
param([switch]$Before)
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

# The rows above run with everything this shell has. The settings app passes the script only the variables
# named in settings-app/lib/child-env.json (lib/script.ts childEnv), so the same call is timed that way too.
# GitHub's machines keep PowerShell's list of which module holds which command in a file named by
# PSModuleAnalysisCachePath (actions/runner-images, Configure-PowerShell.ps1: "speedup first powershell
# invocation by 20s"). Until 2026-11-11 the app did not pass that name on. On 2026-11-11 this script timed
# the same call both ways on GitHub's machine: 2.9 seconds with the name, 25.7 without it (264 modules
# installed there, 67 seconds to list them all). Pass -Before to time the old way again; it is slow.
function AsApp([string]$Command, [string[]]$Without = @()) {
  $spec = [IO.File]::ReadAllText((Join-Path $Root 'settings-app\lib\child-env.json')) | ConvertFrom-Json
  $psi = New-Object Diagnostics.ProcessStartInfo
  $psi.FileName = $ps
  $psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $Root 'discord-bot.ps1')`" $Command"
  $psi.UseShellExecute = $false
  $psi.RedirectStandardOutput = $true
  $psi.CreateNoWindow = $true
  $psi.EnvironmentVariables.Clear()
  foreach ($name in @($spec.windows) + @($spec.tools) + 'Path') {
    if ($Without -contains $name) { continue }
    $v = [Environment]::GetEnvironmentVariable($name)
    if ($null -ne $v) { $psi.EnvironmentVariables[$name] = $v }
  }
  $psi.EnvironmentVariables['DISCORD_BOT_NONINTERACTIVE'] = '1'
  $p = [Diagnostics.Process]::Start($psi)
  $out = $p.StandardOutput.ReadToEnd()
  $p.WaitForExit()
  "$($out.Trim().Length) chars out, exit $($p.ExitCode)"
}
Row 'discord-bot.ps1 state, with only what the app passes on' { AsApp 'state' }
Row 'discord-bot.ps1 funnel-status, with only what the app passes on' { AsApp 'funnel-status' }
if ($Before) { Row 'discord-bot.ps1 state, as the app passed it before (no PSModuleAnalysisCachePath)' { AsApp 'state' @('PSModuleAnalysisCachePath') } }

# The program the tests put in PowerShell's place is a whole bun written to disk (tests/settings/stand-in-build.ts).
# On 2026-11-15 that build was ended by a test hook's five seconds on GitHub's machine, in one run of two; it
# takes 0.4 seconds on the owner's PC. Nobody had timed it on GitHub's machine: these rows do, alone, before the
# tests start. The tests build it once more, beside the other test files, and that time is not in this table.
function BuildOne {
  $dir = Join-Path ([IO.Path]::GetTempPath()) ("measure-build-" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $dir | Out-Null
  try {
    Set-Content -Path (Join-Path $dir 'one.ts') -Value "process.stdout.write('built')" -Encoding ascii
    & bun build --compile (Join-Path $dir 'one.ts') --outfile (Join-Path $dir 'one.exe') 2>&1 | Out-Null
    $exe = Get-Item (Join-Path $dir 'one.exe') -ErrorAction SilentlyContinue
    if ($exe) { "$([math]::Round($exe.Length / 1e6)) MB written, exit $LASTEXITCODE" } else { "nothing written, exit $LASTEXITCODE" }
  } finally { Remove-Item -Recurse -Force $dir -ErrorAction SilentlyContinue }
}
Row 'bun build --compile of a one-line program (the tests'' stand-in)' { BuildOne }
Row 'the same, a second time' { BuildOne }

$rows | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
Write-Host ("PSModulePath folders: " + (($env:PSModulePath -split ';') | Where-Object { $_ }).Count)
Write-Host ("PSModuleAnalysisCachePath is set on this machine: " + [bool]$env:PSModuleAnalysisCachePath)
