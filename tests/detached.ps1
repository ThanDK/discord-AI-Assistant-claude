# Runs a script of this repo outside the Windows job of whoever calls it, waits, and prints what it
# printed. For a session that lives inside another program's job (the Claude desktop app is one):
# everything such a session starts dies when that program restarts, which took the settings app and
# the bot down on 2026-11-10 at 14:16 with no stop in any log. A process created through WMI is not
# in the caller's job (measured), and neither is anything it starts.
#   tests\detached.ps1 tests\restart-check.ps1
#   tests\detached.ps1 discord-bot.ps1 start
param([Parameter(Mandatory = $true, Position = 0)][string]$Script, [Parameter(Position = 1, ValueFromRemainingArguments = $true)][string[]]$ScriptArgs = @(), [int]$TimeoutSec = 900)
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot
$target = [IO.Path]::GetFullPath((Join-Path $repo $Script))
if (-not $target.StartsWith($repo + '\', [StringComparison]::OrdinalIgnoreCase) -or $target -notmatch '\.ps1\z' -or -not (Test-Path -LiteralPath $target -PathType Leaf)) { throw "not a script of this repo: $Script" }
foreach ($a in $ScriptArgs) { if ($a -notmatch '^[A-Za-z0-9_.:=\\/-]{1,200}\z') { throw "argument not allowed here: $a" } }
$id = [guid]::NewGuid().ToString('N')
$out = Join-Path ([IO.Path]::GetTempPath()) "detached-$id.txt"
$code = Join-Path ([IO.Path]::GetTempPath()) "detached-$id.exit"
# The script's own text is built here and passed encoded, so no quoting of the command line can change it.
$q = { param($s) "'" + $s.Replace("'", "''") + "'" }
$inner = '& ' + (& $q $target) + ' ' + ($ScriptArgs -join ' ') + ' *> ' + (& $q $out) + '; [IO.File]::WriteAllText(' + (& $q $code) + ', [string]$LASTEXITCODE)'
$enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($inner))
# The system's own PowerShell by its full path, never a name looked up (the rule for the launchers, audit R-21).
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$made = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
  CommandLine = ('"' + $powershell + '" -NoProfile -ExecutionPolicy Bypass -EncodedCommand ' + $enc); CurrentDirectory = $repo }
if ($made.ReturnValue -ne 0) { throw "could not start it (WMI return $($made.ReturnValue))" }
$end = (Get-Date).AddSeconds($TimeoutSec)
while (-not (Test-Path -LiteralPath $code)) {
  if ((Get-Date) -gt $end) { throw "still running after $TimeoutSec s (pid $($made.ProcessId)); its output so far is in $out" }
  if (-not (Get-Process -Id $made.ProcessId -ErrorAction SilentlyContinue)) { Start-Sleep -Milliseconds 300; if (-not (Test-Path -LiteralPath $code)) { break } }
  Start-Sleep -Milliseconds 300
}
if (Test-Path -LiteralPath $out) { Get-Content -LiteralPath $out -Encoding Unicode }
$exit = $(if (Test-Path -LiteralPath $code) { [int]([IO.File]::ReadAllText($code)) } else { 1 })
Remove-Item -LiteralPath $out, $code -Force -ErrorAction SilentlyContinue
exit $exit
