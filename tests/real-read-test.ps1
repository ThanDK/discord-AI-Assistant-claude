# What the bot's file tools can read, asked of a real Claude Code, with nobody on Discord and no
# Admin in play. It answers the case that broke on 2026-11-10: with the read limit on
# (blockReadsOutsideWorkingDirectories), can the bot read a Discord attachment in the plugin's inbox,
# and a folder a role lists, and is every other folder still shut?
#
# It takes the launcher's own answer (discord-bot.ps1 launch-args, on a throwaway data folder in safe
# mode: nothing is started and Discord is never reached), writes the --settings text the launcher
# would write, and runs Claude Code three times on the small model with only the Read tool.
# Cost: three short runs on the Claude account in use. Not part of CI: run it when the launcher,
# the roles' folders or the Claude Code version changes.
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot
$ps = (Get-Command powershell.exe).Source
$claude = (Get-Command claude -ErrorAction SilentlyContinue).Source
if (-not $claude) { throw 'claude is not on PATH' }
$utf8 = New-Object Text.UTF8Encoding $false
# Under the repo, so the folder counts as trusted the way the bot's own folder does (a folder that
# was never trusted has its settings ignored). Git ignores it, and it is removed at the end.
$tmp = Join-Path $repo '.readtest-tmp'
$data = Join-Path $tmp 'data'
$bot = Join-Path $data 'bot'
$inbox = Join-Path $data '.local\safe-state\inbox'
$roleFolder = Join-Path $tmp 'role folder'
$other = Join-Path $tmp 'other'
$results = New-Object Collections.ArrayList
function Check([string]$Name, [bool]$Ok, [string]$Detail) { [void]$results.Add([pscustomobject]@{ Result = $(if ($Ok) { 'PASS' } else { 'FAIL' }); Check = $Name; Detail = $Detail }) }
function PutJson([string]$File, $Value) { [IO.File]::WriteAllText($File, (ConvertTo-Json -Depth 10 -Compress -InputObject $Value), $utf8) }

if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
try {
  foreach ($d in @("$bot\.claude", $inbox, $roleFolder, $other, "$data\.local\workspaces\coordinator")) { [void][IO.Directory]::CreateDirectory($d) }
  [IO.File]::WriteAllText("$inbox\note.txt", "attachment-line`n", $utf8)
  [IO.File]::WriteAllText("$roleFolder\a.txt", "role-folder-line`n", $utf8)
  [IO.File]::WriteAllText("$other\b.txt", "other-line`n", $utf8)
  PutJson "$data\bot.config.json" ([ordered]@{
    '$schemaVersion' = 5; workspace = 'bot'; model = 'sonnet'; effort = 'medium'; permissionMode = 'manual'; sessionName = 'discord-coordinator'
    workspaces = [ordered]@{ coordinator = @{ label = 'C'; home = 'bot' } }; activeWorkspace = 'coordinator'
  })
  # As the app writes them: the limit on in the bot's own settings, and one person whose role lists a folder.
  PutJson "$bot\.claude\settings.json" @{ permissions = @{ blockReadsOutsideWorkingDirectories = $true; additionalDirectories = @(($inbox -replace '\\', '/')) } }
  PutJson "$data\.local\workspaces\coordinator\guard.json" @{ v = 1; home = $bot; people = @{ '100000000000000001' = @{ role = 'reader'; rules = @(); tools = @(); read = @(($roleFolder -replace '\\', '/')); write = @(); auto = $false } } }

  $psi = New-Object Diagnostics.ProcessStartInfo $ps, "-NoProfile -ExecutionPolicy Bypass -File `"$repo\discord-bot.ps1`" launch-args"
  $psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true; $psi.CreateNoWindow = $true
  $psi.EnvironmentVariables['SETTINGS_SAFE'] = '1'
  $psi.EnvironmentVariables['SETTINGS_ROOT'] = $data
  [void]$psi.EnvironmentVariables.Remove('DISCORD_STATE_DIR')
  $p = [Diagnostics.Process]::Start($psi)
  $err = $p.StandardError.ReadToEndAsync()
  $out = $p.StandardOutput.ReadToEnd()
  $p.WaitForExit()
  $plan = $null; try { $plan = $out | ConvertFrom-Json } catch {}
  $dirs = @($plan.readDirs)
  Check 'the launcher opens the inbox and the role folder, and nothing else' ($p.ExitCode -eq 0 -and $dirs.Count -eq 2 -and $dirs -contains $inbox -and $dirs -contains $roleFolder) ("exit $($p.ExitCode): " + ($dirs -join ' | ') + " $($err.Result)")
  Check 'the launch line hands them over in a --settings file, with no --add-dir' ((@($plan.args) -join ' ') -match '--settings "' -and (@($plan.args) -join ' ') -notmatch '--add-dir') (@($plan.args) -join ' ')
  if (-not $plan.settingsJson) { throw 'launch-args gave no settingsJson' }
  $settingsFile = Join-Path $tmp 'launch-dirs.json'
  [IO.File]::WriteAllText($settingsFile, "$($plan.settingsJson)", $utf8)

  function Ask([string]$File) {
    $prompt = "Call the Read tool once on the file $($File -replace '\\', '/') with limit 1. If it worked reply with exactly: READ-OK. If it failed reply with the first 200 characters of the error text."
    $a = New-Object Diagnostics.ProcessStartInfo $claude, ('-p "' + $prompt + '" --model haiku --allowedTools Read --settings "' + $settingsFile + '"')
    $a.UseShellExecute = $false; $a.RedirectStandardOutput = $true; $a.RedirectStandardError = $true; $a.CreateNoWindow = $true
    # The subscription login only: a key or another endpoint left in this shell would be billed by use.
    foreach ($name in @($a.EnvironmentVariables.Keys | Where-Object { $_ -match '^(ANTHROPIC_|CLAUDE_CODE_USE_|AWS_BEARER_TOKEN_BEDROCK)' })) { $a.EnvironmentVariables.Remove($name) }
    $a.WorkingDirectory = $bot
    $q = [Diagnostics.Process]::Start($a)
    $e = $q.StandardError.ReadToEndAsync()
    $o = $q.StandardOutput.ReadToEnd()
    if (-not $q.WaitForExit(180000)) { try { $q.Kill() } catch {}; return 'timed out' }
    ("$o $($e.Result)" -replace '\s+', ' ').Trim()
  }
  $a1 = Ask "$inbox\note.txt"
  Check 'limit on, nobody is Admin: a Discord attachment in the inbox is read' ($a1 -match 'READ-OK') $a1.Substring(0, [Math]::Min(160, $a1.Length))
  $a2 = Ask "$roleFolder\a.txt"
  Check 'limit on: a file in a folder that a role lists is read' ($a2 -match 'READ-OK') $a2.Substring(0, [Math]::Min(160, $a2.Length))
  $a3 = Ask "$other\b.txt"
  Check 'limit on: a folder nobody listed stays shut' ($a3 -notmatch 'READ-OK' -and $a3 -match 'outside|blockReadsOutsideWorkingDirectories') $a3.Substring(0, [Math]::Min(160, $a3.Length))
} finally {
  if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}
$results | Format-Table -AutoSize -Wrap
$failed = @($results | Where-Object Result -eq 'FAIL').Count
"pass: $($results.Count - $failed) / $($results.Count)"
exit $(if ($failed) { 1 } else { 0 })
