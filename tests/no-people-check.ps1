# One command for the cases that would otherwise need people on Discord (owner, 2026-11-10: "too
# many to test by hand"). Each row is a real situation and the automated check that stands in for it.
# Nothing here reaches Discord, starts the bot or touches the real settings.
#   -Real  also asks a real Claude Code what the bot's file tools can read (three short runs on the
#          small model of the Claude account in use). Without it that row is skipped.
param([switch]$Real)
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot
$bun = (Get-Command bun -ErrorAction Stop).Source
$ps = (Get-Command powershell.exe).Source
$rows = New-Object Collections.ArrayList

function Run([string]$Exe, [string]$Arguments) {
  $i = New-Object Diagnostics.ProcessStartInfo $Exe, $Arguments
  $i.UseShellExecute = $false; $i.RedirectStandardOutput = $true; $i.RedirectStandardError = $true; $i.CreateNoWindow = $true
  $i.WorkingDirectory = $repo
  $p = [Diagnostics.Process]::Start($i)
  $err = $p.StandardError.ReadToEndAsync()
  $out = $p.StandardOutput.ReadToEnd()
  $p.WaitForExit()
  [pscustomobject]@{ Exit = $p.ExitCode; Text = "$out`n$($err.Result)" }
}
function BunTests([string]$Situation, [string[]]$Files) {
  $t0 = Get-Date
  $r = Run $bun ('test ' + (($Files | ForEach-Object { "tests/settings/$_" }) -join ' '))
  $pass = [regex]::Match($r.Text, '(?m)^\s*(\d+) pass').Groups[1].Value
  $fail = [regex]::Match($r.Text, '(?m)^\s*(\d+) fail').Groups[1].Value
  [void]$rows.Add([pscustomobject]@{ Result = $(if ($r.Exit -eq 0) { 'PASS' } else { 'FAIL' }); Situation = $Situation; Checks = "$pass pass, $fail fail"; Seconds = [Math]::Round(((Get-Date) - $t0).TotalSeconds, 1) })
  if ($r.Exit -ne 0) { ($r.Text -split "`n" | Where-Object { $_ -match '\(fail\)' }) | ForEach-Object { Write-Host "  $_" -ForegroundColor Red } }
}

BunTests 'Someone not on the list asks to talk to the bot: asks, asks again, is refused, a fourth while three wait, a request that runs out, the plugin overwriting the file, someone already in the app with DM off' @('pairing-flow.test.ts', 'pairing.test.ts')
BunTests 'What each person may do, judged by the real guard: no role, a folder in the role, Admin, a command, a private address, an unknown tool' @('rights-check.test.ts')
BunTests 'The guard and the sender: two people in one turn, a message that arrives mid-turn, a forged sender, config planted in a role folder' @('guard-roles.test.ts')
BunTests 'The roles page: saving a role (built-in ones too), folders, the restart notice, the try-a-right box, the answers the page parses' @('roles.test.ts', 'roles-routes.test.ts', 'role-draft.test.ts')
BunTests 'Notices: which owner gets which (the switch for everyone, then each owner''s own), the clean-up of the bot''s own notices, a removed person''s DM' @('notify-for.test.ts', 'notify-switch.test.ts', 'system-dm.test.ts')
BunTests 'Someone asks for the last recorded progress with /status: a recorded round, nothing recorded yet, a file that cannot be read or is too big, no memory set up, a question waiting, someone with no right in the room, text in the file that tries to ping or link' @('progress.test.ts', 'slash.test.ts')
BunTests 'Someone who holds only the project-git group orders /progress-record: every command the bot''s steps name passes the real guard on production''s rules, the call that hands the round to a worker passes with its four inputs and no other, the notes are written, and the steps and the app''s files cannot be rewritten' @('progress-steps.test.ts')
BunTests 'A round of /progress-record with the settings app beside it: the settings of a round and the day''s count, the report built from the data files (and the field named when one is wrong), a game repository cloned and pulled, a room and a forum read to the last message after the room was told' @('progress-files.test.ts', 'progress-report.test.ts', 'game-repos.test.ts', 'progress-rooms.test.ts')
BunTests 'A round is on GitHub and the bot''s summary never reached the room: the app looks in the room of the order for the bot''s own message and sends the summary itself only when it is not there; an order it cannot find, a room it cannot read to its end, a round finished late or recorded long ago: nothing is sent' @('progress-announce.test.ts', 'progress-hooks.test.ts')
BunTests 'A round the app refused three times, then the next round: the refused row is marked and no difference is taken from it; a stage whose list is complete moves on and does not go back' @('progress-agreement.test.ts')

if ($Real) {
  $t0 = Get-Date
  $r = Run $ps ("-NoProfile -ExecutionPolicy Bypass -File `"$repo\tests\real-read-test.ps1`"")
  $sum = [regex]::Match($r.Text, 'pass: (\d+) / (\d+)')
  [void]$rows.Add([pscustomobject]@{ Result = $(if ($r.Exit -eq 0) { 'PASS' } else { 'FAIL' }); Situation = 'A real Claude Code, read limit on, nobody Admin: reads a Discord attachment and a role''s folder, and no other folder'; Checks = $(if ($sum.Success) { "$($sum.Groups[1].Value) of $($sum.Groups[2].Value)" } else { 'no result' }); Seconds = [Math]::Round(((Get-Date) - $t0).TotalSeconds, 1) })
  if ($r.Exit -ne 0) { Write-Host $r.Text -ForegroundColor Red }
} else {
  [void]$rows.Add([pscustomobject]@{ Result = 'SKIP'; Situation = 'A real Claude Code, read limit on, nobody Admin: reads a Discord attachment and a role''s folder (run with -Real: three short runs on the small model)'; Checks = '-'; Seconds = 0 })
}

$rows | Format-Table -AutoSize -Wrap
$failed = @($rows | Where-Object Result -eq 'FAIL').Count
"pass: $(@($rows | Where-Object Result -eq 'PASS').Count) / $($rows.Count)$(if (-not $Real) { ' (1 skipped)' })"
exit $(if ($failed) { 1 } else { 0 })
