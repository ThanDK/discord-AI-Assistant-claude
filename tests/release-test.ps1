# Release copies, rollback, the targeted settings-stop (R-19) and the supervisor (ROADMAP 1.1), end
# to end in safe mode on a throwaway checkout: this working tree committed into a new git repo in
# %TEMP%, with its own data (from the staging setup), its own ports (7989/7990) and its own releases
# folder. The real releases folder, production, the bot and Discord are never touched.
# Needs `tests\staging.ps1 setup` first; staging (7979) is started if it is down and must stay up
# through every stop here (the R-19 check). About 2 minutes: two package installs, a 30 s wait.
$tests = Split-Path $PSCommandPath
$repo = Split-Path $tests
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = $got }) }
function Up([int]$Port) { try { (Invoke-WebRequest "http://127.0.0.1:$Port/health" -UseBasicParsing -TimeoutSec 2).Content -eq 'ok' } catch { $false } }
function ReadJson($f) { if (Test-Path -LiteralPath $f) { try { [IO.File]::ReadAllText($f) | ConvertFrom-Json } catch { $null } } else { $null } }
function PidOf($f) { $n = 0; if ((Test-Path -LiteralPath $f) -and [int]::TryParse(([IO.File]::ReadAllText($f)).Trim(), [ref]$n)) { $n } else { 0 } }
function Proc([int]$Id) { if ($Id) { Get-CimInstance Win32_Process -Filter "ProcessId=$Id" -ErrorAction SilentlyContinue } else { $null } }
function Has($text, $part) { "$text".IndexOf("$part", [StringComparison]::OrdinalIgnoreCase) -ge 0 }
# PowerShell wraps a long error message at the console width: compare without whitespace.
function HasText($text, $part) { Has ("$text" -replace '\s', '') ("$part" -replace '\s', '') }
function Same($a, $b) { $a -and $b -and [string]::Equals([IO.Path]::GetFullPath("$a").TrimEnd('\'), [IO.Path]::GetFullPath("$b").TrimEnd('\'), [StringComparison]::OrdinalIgnoreCase) }
$utf8 = New-Object Text.UTF8Encoding $false
$git = (Get-Command git).Source

if (-not (Up 7979)) { & "$tests\staging.ps1" start | Out-Null }
$stagingPid = PidOf "$tests\staging\.local\settings.pid"
Check 'staging is up before the test (7979)' ((Up 7979) -and $stagingPid) "pid $stagingPid"
function StagingSame { (Up 7979) -and (PidOf "$tests\staging\.local\settings.pid") -eq $stagingPid -and (Proc $stagingPid) }

$tmp = Join-Path ([IO.Path]::GetTempPath()) ('release-test-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$co = Join-Path $tmp 'checkout'; $rel = Join-Path $tmp 'releases'; $state = Join-Path $tmp 'state'
New-Item -ItemType Directory -Force $co, $rel, $state | Out-Null

# The checkout: every file git would commit from this working tree (tracked and new, not ignored).
foreach ($f in @(& $git -C $repo ls-files --cached --others --exclude-standard)) {
  $src = Join-Path $repo $f
  if (-not (Test-Path -LiteralPath $src -PathType Leaf)) { continue } # deleted, still in the index
  $dst = Join-Path $co $f
  New-Item -ItemType Directory -Force (Split-Path $dst) | Out-Null
  Copy-Item -LiteralPath $src $dst
}
function Git { & $git -C $co -c user.name=release-test -c user.email=release-test@invalid -c commit.gpgsign=false -c init.defaultBranch=main @args }
Git init -q
Git add -A
Git commit -q -m 'snapshot of the working tree'
$good = "$(Git rev-parse HEAD)".Trim()

# Its data: the staging copy's config on ports of its own, roles and plugin state; nothing remote.
$cfg = [IO.File]::ReadAllText("$tests\staging\bot.config.json") | ConvertFrom-Json
foreach ($kv in @(@('settingsPort', 7989), @('publicPort', 7990), @('remoteAccess', $false), @('autoStartBot', $false))) { $cfg | Add-Member -NotePropertyName $kv[0] -NotePropertyValue $kv[1] -Force }
[IO.File]::WriteAllText("$co\bot.config.json", ($cfg | ConvertTo-Json -Depth 10), $utf8)
Copy-Item "$tests\staging\bot\roles.json" "$co\bot\roles.json"
Copy-Item "$tests\staging-state\access.json" "$state\access.json"

# One command of the throwaway checkout's discord-bot.ps1 in safe mode with the test's folders. A
# deadline instead of waiting forever: what the command starts must not keep its output open.
function Ps1([string]$Command) {
  $ps = Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe'
  $psi = New-Object Diagnostics.ProcessStartInfo $ps, "-NoProfile -ExecutionPolicy Bypass -File `"$co\discord-bot.ps1`" $Command"
  $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
  $psi.EnvironmentVariables['SETTINGS_SAFE'] = '1'
  $psi.EnvironmentVariables['DISCORD_STATE_DIR'] = $state
  $psi.EnvironmentVariables['DISCORD_RELEASES_DIR'] = $rel
  $p = [Diagnostics.Process]::Start($psi)
  $o = $p.StandardOutput.ReadToEndAsync(); $e = $p.StandardError.ReadToEndAsync()
  if (-not $p.WaitForExit(300000)) { $p.Kill(); return [pscustomobject]@{ exit = 'timeout'; out = ''; err = "$Command still running after 5 minutes" } }
  $null = $o.Wait(10000); $null = $e.Wait(10000)
  [pscustomobject]@{ exit = $p.ExitCode; out = $(if ($o.IsCompleted) { $o.Result } else { '' }); err = $(if ($e.IsCompleted) { $e.Result } else { 'output still held open' }) }
}
function Devlog { @(Get-ChildItem "$co\logs" -Filter 'app-*.jsonl' -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object { [IO.File]::ReadAllLines($_.FullName) } | ForEach-Object { try { $_ | ConvertFrom-Json } catch {} }) }
function LastEvent($name) { @(Devlog | Where-Object { $_.event -eq $name }) | Select-Object -Last 1 }
function App { Proc (PidOf "$co\.local\settings.pid") }
function Supervisor { $j = ReadJson "$co\.local\supervisor.json"; $s = if ($j) { Proc ([int]$j.pid) } else { $null }; if ($s -and (Has $s.CommandLine 'supervise')) { $s } else { $null } }
$goodDir = Join-Path $rel $good.Substring(0, 12)

try {
# 1. A deploy makes the copy and runs the app from it, under its supervisor.
$r = Ps1 'deploy'
Check 'deploy: exit 0' ($r.exit -eq 0) "$($r.exit) $($r.err.Trim())"
$info = ReadJson "$goodDir\release.json"
Check 'deploy: the copy names its commit and this data folder' ($info.commit -ceq $good -and (Same $info.dataRoot $co)) "$($info.commit) $($info.dataRoot)"
Check 'deploy: the copy holds committed files only (no .git, no bot.config.json)' (-not (Test-Path "$goodDir\.git") -and -not (Test-Path "$goodDir\bot.config.json") -and (Test-Path "$goodDir\settings-app\server.ts")) '-'
$ptr = ReadJson "$co\.local\release.json"
Check 'deploy: the pointer names the copy' ($ptr.current.commit -ceq $good -and (Same $ptr.current.dir $goodDir)) "$($ptr.current.commit)"
$app = App
Check 'deploy: the app on 7989 runs the copy' ((Up 7989) -and (Has $app.CommandLine "$goodDir\settings-app\server.ts")) "$($app.CommandLine)"
$start = LastEvent 'app.start'
$page = try { Invoke-WebRequest 'http://127.0.0.1:7989/app/' -UseBasicParsing -TimeoutSec 5 } catch { $null }
Check 'deploy: the copy serves the web pages it built' ($page -and $page.StatusCode -eq 200 -and (Has $page.Content 'app-root')) "$($page.StatusCode)"
$icons = try { Invoke-WebRequest 'http://127.0.0.1:7989/app/favicon.svg' -UseBasicParsing -TimeoutSec 5 } catch { $null }
Check 'deploy: the static files came with them' ($icons -and $icons.StatusCode -eq 200) "$($icons.StatusCode)"
Check 'deploy: the build tools did not stay in the copy' (-not (Test-Path "$goodDir\settings-app\web\node_modules")) '-'
Check 'deploy: the devlog start names the commit and the copy' ($start.commit -eq $good.Substring(0, 7) -and $start.release -eq $true -and $start.safe -eq $true) "$($start.commit) release=$($start.release)"
Check 'deploy: written to the devlog' ((LastEvent 'app.deploy').commit -eq $good.Substring(0, 12)) '-'
Check 'deploy: the supervisor runs' ($null -ne (Supervisor)) '-'
Check 'deploy: staging untouched' (StagingSame) '-'

# 2. R-19: settings-stop stops this folder's app and supervisor, never another instance.
$r = Ps1 'settings-stop'
Check 'settings-stop: exit 0 and the app is down' ($r.exit -eq 0 -and -not (Up 7989)) "$($r.exit) $($r.out.Trim())"
Check 'settings-stop: the supervisor ended (nothing starts it again)' ($null -eq (Supervisor) -and -not (Test-Path "$co\.local\supervisor.json")) '-'
Check 'settings-stop: the app stopped itself on the shutdown request' ((LastEvent 'app.stop').reason -like 'shutdown request*') "$((LastEvent 'app.stop').reason)"
Check 'settings-stop: staging still up, same process (R-19)' (StagingSame) '-'
# Aimed at a port that another instance holds (staging's), it refuses and kills nothing.
$cfg | Add-Member -NotePropertyName settingsPort -NotePropertyValue 7979 -Force
[IO.File]::WriteAllText("$co\bot.config.json", ($cfg | ConvertTo-Json -Depth 10), $utf8)
$r = Ps1 'settings-stop'
Check "settings-stop on another instance's port: exit 1, nothing killed" ($r.exit -eq 1 -and (StagingSame)) "$($r.exit) $($r.out.Trim())"
$cfg | Add-Member -NotePropertyName settingsPort -NotePropertyValue 7989 -Force
[IO.File]::WriteAllText("$co\bot.config.json", ($cfg | ConvertTo-Json -Depth 10), $utf8)

# 3. settings-start (and boot) run the current copy, not the checkout.
$r = Ps1 'settings-start'
$app = App
Check 'settings-start: the current copy again' ($r.exit -eq 0 -and (Up 7989) -and (Has $app.CommandLine "$goodDir\settings-app\server.ts")) "$($r.exit) $($app.CommandLine)"

# 4. The supervisor: an app that was up 30 s and is then killed outright is started again.
$born = $app.CreationDate
$waitMs = [int](33000 - ((Get-Date) - $born).TotalMilliseconds)
if ($waitMs -gt 0) { Start-Sleep -Milliseconds $waitMs }
Stop-Process -Id $app.ProcessId -Force
$back = $null
for ($i = 0; $i -lt 60; $i++) { Start-Sleep -Milliseconds 500; $n = App; if ((Up 7989) -and $n -and $n.ProcessId -ne $app.ProcessId) { $back = $n; break } }
Check 'supervisor: a killed app is started again' ($null -ne $back -and (Has $back.CommandLine "$goodDir\settings-app\server.ts")) "$(if ($back) { "pid $($app.ProcessId) -> $($back.ProcessId)" } else { 'not back after 30 s' })"
$sup = LastEvent 'app.supervisor'
Check 'supervisor: the restart is in the devlog' ($sup.result -eq 'restarting' -and $sup.exit -ne 0 -and $sup.upSec -ge 30) "$($sup.result) exit=$($sup.exit) up=$($sup.upSec)s"
Check 'supervisor: staging untouched' (StagingSame) '-'

# 5. A commit whose app cannot start: the deploy fails and goes back to the copy that ran before.
$server = "$co\settings-app\server.ts"
[IO.File]::WriteAllText($server, "throw new Error('release-test: this build cannot start')`n" + [IO.File]::ReadAllText($server), $utf8)
Git commit -q -am 'a build that cannot start'
$broken = "$(Git rev-parse HEAD)".Trim()
$r = Ps1 'deploy'
Check 'broken deploy: exit 1, says where it went back to and why' ($r.exit -eq 1 -and (HasText $r.err 'went back to') -and (HasText $r.err 'release-test: this build cannot start')) "$($r.exit) $(($r.err -split "`n")[0])"
$app = App
Check 'broken deploy: the app is up from the good copy' ((Up 7989) -and (Has $app.CommandLine "$goodDir\settings-app\server.ts")) "$($app.CommandLine)"
Check 'broken deploy: the pointer still names the good copy' ((ReadJson "$co\.local\release.json").current.commit -ceq $good) '-'
$rb = LastEvent 'app.rollback'
Check 'broken deploy: the rollback is in the devlog' ($rb.commit -eq $broken.Substring(0, 12) -and $rb.back -eq $good.Substring(0, 12) -and $rb.backUp -eq $true) "$($rb.commit) -> $($rb.back) up=$($rb.backUp)"
Check 'broken deploy: staging untouched' (StagingSame) '-'

# 5b. A commit whose app hangs before it listens: after 30 s the deploy gives up, ends that app (it
# never wrote settings.pid or held the port: the supervisor's launcher is how it is found) and goes back.
Git reset -q --hard $good
[IO.File]::WriteAllText($server, "await Bun.sleep(600000)`n" + [IO.File]::ReadAllText($server), $utf8)
Git commit -q -am 'a build that hangs before it listens'
$hung = "$(Git rev-parse HEAD)".Trim()
$hungDir = Join-Path $rel $hung.Substring(0, 12)
$r = Ps1 'deploy'
Check 'hung deploy: exit 1 after 30 s, went back' ($r.exit -eq 1 -and (HasText $r.err 'not up after 30 s') -and (HasText $r.err 'went back to')) "$($r.exit) $(($r.err -split "`n")[0])"
$stray = @(Get-CimInstance Win32_Process -Filter "Name='bun.exe'" | Where-Object { Has $_.CommandLine "$hungDir\" })
Check 'hung deploy: the hung app was ended' ($stray.Count -eq 0) "$($stray.Count) left"
$app = App
Check 'hung deploy: the app is up from the good copy' ((Up 7989) -and (Has $app.CommandLine "$goodDir\settings-app\server.ts")) "$($app.CommandLine)"
Check 'hung deploy: staging untouched' (StagingSame) '-'

# 6. Old copies: the 3 newest of this data folder stay, and always the current and previous one;
# another data folder's copies are not this deploy's to remove.
Git reset -q --hard $good
foreach ($i in 1..4) {
  $d = Join-Path $rel ('00000000000' + $i)
  New-Item -ItemType Directory -Force "$d\settings-app\node_modules" | Out-Null
  [IO.File]::WriteAllText("$d\release.json", (ConvertTo-Json -InputObject ([ordered]@{ commit = ('0' * 39) + $i; dataRoot = $co; created = "2020-01-0$($i)T00:00:00.000Z" })), $utf8)
  [IO.File]::WriteAllText("$d\settings-app\node_modules\.installed-lock.sha256", 'x')
}
$other = Join-Path $rel 'aaaaaaaaaaaa'
New-Item -ItemType Directory -Force $other | Out-Null
[IO.File]::WriteAllText("$other\release.json", (ConvertTo-Json -InputObject ([ordered]@{ commit = 'a' * 40; dataRoot = (Join-Path $tmp 'other'); created = '2019-01-01T00:00:00.000Z' })), $utf8)
$r = Ps1 'deploy'
$left = @(Get-ChildItem -LiteralPath $rel -Directory | ForEach-Object Name | Sort-Object)
$want = @($good.Substring(0, 12), $broken.Substring(0, 12), $hung.Substring(0, 12), 'aaaaaaaaaaaa' | Sort-Object)
Check 'redeploy of the good commit: exit 0, its copy reused' ($r.exit -eq 0 -and (Has (App).CommandLine "$goodDir\settings-app\server.ts")) "$($r.exit) $($r.err.Trim())"
Check 'old copies removed: 3 newest kept (current and previous always), another folder''s copy kept' (($left -join ',') -eq ($want -join ',')) ($left -join ',')

} finally {
  # Clean up, also after a failure: this test's app and supervisor, then its folder.
  $r = Ps1 'settings-stop'
  Check 'clean up: test app stopped, staging still up' ($r.exit -eq 0 -and -not (Up 7989) -and (StagingSame)) "$($r.exit)"
  Start-Sleep -Milliseconds 500
  $null = & cmd.exe /d /c "rd /s /q `"$tmp`""
}

$results | Format-Table -AutoSize | Out-String -Width 220
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
