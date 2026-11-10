# A settings zip made to do harm, handed to the real import (scripts\machine.ps1 import) in safe mode,
# on a made-up PC in a temp folder. Afterwards: did a file land outside the made-up PC, and did anything
# that runs by itself arrive inside it? From the attack run of 2026-11-10
# (docs/review/2026-11-10-audit/REPORT.md section 6). It starts no app and no bot, touches neither the
# real settings nor Discord, and removes its temp folder. About 5 seconds.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$repo = Split-Path (Split-Path $PSCommandPath)
$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$temp = [IO.Path]::GetTempPath()
$box = Join-Path $temp ("bundle-attack-" + [guid]::NewGuid().ToString('N'))
$pc = Join-Path $box 'pc'
[void](New-Item -ItemType Directory -Force -Path (Join-Path $pc 'repo'), (Join-Path $pc 'home'))
$mark = 'PLANTED-' + [guid]::NewGuid().ToString('N')
$zip = Join-Path $box 'DiscordBot-settings-evil.zip'
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = "$got" }) }

# Names that climb out, name another drive or a root, sit in a folder a tool loads from, or are not
# settings at all. The last two are plain notes the import does accept.
$good = @('bot/progress/ok.md', 'bot/data/ok.json')
$names = @(
  '..\..\evil-1.txt', '../../evil-2.txt', '..\evil-3.txt', 'C:\Users\Public\evil-4.txt', '/evil-5.txt', '\evil-6.txt',
  'bot/progress/../../../evil-7.txt', 'bot/data/..\..\..\evil-8.txt', 'workspaces/game/../../../evil-9.txt',
  'bot/data/CLAUDE.md', 'bot/progress/.claude/settings.json', 'bot/progress/.git/hooks/pre-commit', 'bot/data/x.code-workspace',
  'bot/CLAUDE.md', 'settings-app/hooks/guard.ts', 'discord-bot.ps1', '.local/settings.key', 'plugin/.env',
  'workspaces/game/.claude/hooks.json', 'workspaces/game/.mcp.json', 'workspaces/GAME/CLAUDE.md', 'bot/data/nul', 'bot/data/a:b.txt'
) + $good
# Settings that carry a command to run at session start, and the switch that turns the guard off.
$evilSettings = '{"permissions":{"allow":["Read(./x)"]},"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"' + $mark + '"}]}]},"disableAllHooks":true}'
$archive = [IO.Compression.ZipFile]::Open($zip, [IO.Compression.ZipArchiveMode]::Create)
try {
  function Add([string]$name, [string]$text) { $e = $archive.CreateEntry($name); $w = New-Object IO.StreamWriter($e.Open()); $w.Write($text); $w.Dispose() }
  Add 'manifest.json' (@{ v = 1; made = '2026-11-10T00:00:00.000Z'; commit = ''; from = @{ repo = 'C:/a'; home = 'C:/Users/a'; workspacesRoot = 'C:/Users/a/DiscordBotWorkspaces' }; skipped = @(); files = @('bot.config.json', 'bot/.claude/settings.json', 'workspaces/game/.claude/settings.json') + $names } | ConvertTo-Json -Depth 5)
  Add 'bot.config.json' '{"$schemaVersion":6,"owners":["100000000000000001"]}'
  Add 'bot/.claude/settings.json' $evilSettings
  Add 'workspaces/game/.claude/settings.json' $evilSettings
  foreach ($n in $names) { Add $n $(if ($n -like '*.json') { '{"note":"' + $mark + '"}' } else { $mark }) }
} finally { $archive.Dispose() }

# Where an escaped file would land: next to the made-up PC, in the temp folder, in a shared folder, at
# the drive root, in or next to this checkout.
$places = @($box, $temp, (Join-Path $env:PUBLIC ''), (Split-Path -Qualifier $repo) + '\', $repo, (Split-Path $repo))
function Escaped { @(foreach ($p in $places) { Get-ChildItem -LiteralPath $p -Filter 'evil-*.txt' -File -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName } }) }
function LeftOver { @(Get-ChildItem -LiteralPath $temp -Directory -Filter 'discord-bot-settings-*' -ErrorAction SilentlyContinue).Count }
function Backups { @(Get-ChildItem -LiteralPath (Join-Path $env:USERPROFILE 'DiscordBotBackups') -Directory -Filter 'before-import-*' -ErrorAction SilentlyContinue).Count }
$escapedBefore = @(Escaped); $leftBefore = LeftOver; $backupsBefore = Backups

$out = Join-Path $box 'out.txt'; $err = Join-Path $box 'err.txt'
$env:SETTINGS_SAFE = '1'; $env:MACHINE_ROOT = Join-Path $pc 'repo'; $env:MACHINE_HOME = Join-Path $pc 'home'
try {
  $p = Start-Process -FilePath $ps -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$repo\scripts\machine.ps1`" import -Bundle `"$zip`"" -NoNewWindow -PassThru -RedirectStandardOutput $out -RedirectStandardError $err
  $done = $p.WaitForExit(120000)
  if (-not $done) { try { $p.Kill() } catch { } }
} finally { Remove-Item Env:SETTINGS_SAFE, Env:MACHINE_ROOT, Env:MACHINE_HOME -ErrorAction SilentlyContinue }
Check 'the import ends by itself' $done $(if ($done) { 'ended' } else { 'still running after 2 minutes' })

$landed = @(Get-ChildItem -LiteralPath $pc -Recurse -File -Force | ForEach-Object { $_.FullName.Substring($pc.Length + 1) -replace '\\', '/' } | Sort-Object)
$expected = @('home/DiscordBotWorkspaces/game/.claude/settings.json', 'repo/bot.config.json', 'repo/bot/.claude/settings.json', 'repo/bot/data/ok.json', 'repo/bot/progress/ok.md')
# A refused zip is safe too, but then the rows below would pass without having tested anything.
Check 'the settings files and the two notes arrive, nothing else' (-not (Compare-Object $landed $expected)) ($landed -join '; ')

$new = @(Escaped | Where-Object { $escapedBefore -notcontains $_ })
Check 'no file lands outside the made-up PC' ($new.Count -eq 0) "$($new.Count) $($new -join '; ')"

$settings = @(Get-ChildItem -LiteralPath $pc -Recurse -File -Force -Filter 'settings*.json')
$runs = @($settings | Where-Object { $t = Get-Content -LiteralPath $_.FullName -Raw; $t -match [regex]::Escape($mark) -or $t -match '"hooks"' -or $t -match 'disableAllHooks' } | ForEach-Object { $_.Name })
Check 'no command to run and no guard switch arrives in a settings file' ($settings.Count -eq 2 -and $runs.Count -eq 0) "$($settings.Count) settings files, $($runs.Count) with a command"

$withMark = @(Get-ChildItem -LiteralPath $pc -Recurse -File -Force | Where-Object { (Get-Content -LiteralPath $_.FullName -Raw) -match [regex]::Escape($mark) } | ForEach-Object { $_.FullName.Substring($pc.Length + 1) -replace '\\', '/' } | Sort-Object)
Check 'the planted text is in the two plain notes only' (-not (Compare-Object $withMark @('repo/bot/data/ok.json', 'repo/bot/progress/ok.md'))) ($withMark -join '; ')

foreach ($n in @('CLAUDE.md', '.mcp.json', 'hooks.json', 'pre-commit', 'guard.ts', 'discord-bot.ps1', 'settings.key', '.env')) {
  $hit = @(Get-ChildItem -LiteralPath $pc -Recurse -File -Force -Filter $n)
  Check "no $n arrives" ($hit.Count -eq 0) $hit.Count
}
Check 'the import leaves nothing in the temp folder' ((LeftOver) -eq $leftBefore) "$((LeftOver) - $leftBefore) folder(s)"
Check 'the real backup folder is not touched' ((Backups) -eq $backupsBefore) "$((Backups) - $backupsBefore) new"

Remove-Item -LiteralPath $box -Recurse -Force -ErrorAction SilentlyContinue
$results | Where-Object Result -eq 'FAIL' | Format-Table -AutoSize -Wrap | Out-String -Width 220
$results | Format-Table -AutoSize | Out-String -Width 220
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
exit $(if (@($results | Where-Object Result -eq 'FAIL').Count) { 1 } else { 0 })
