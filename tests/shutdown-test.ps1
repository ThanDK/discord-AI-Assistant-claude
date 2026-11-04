# Listen windows never outlive the app (audit R-5), on the safe-mode staging copy: with a window
# open, POST /internal/shutdown (what discord-bot.ps1 settings-stop sends) puts the channel back
# to "mention first", keeps the window saved for the next start, and ends the process.
# Run it last: it stops the staging app, then starts it again.
$tests = Split-Path $PSCommandPath
$root = Join-Path $tests 'staging'
$state = Join-Path $tests 'staging-state'
$base = 'http://127.0.0.1:7979'
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = $got }) }
function Up { try { (Invoke-WebRequest "$base/health" -UseBasicParsing -TimeoutSec 2).Content -eq 'ok' } catch { $false } }
$utf8 = New-Object Text.UTF8Encoding $false

# The app's own log (ROADMAP 1.1) on staging: the newest lines of tests\staging\logs\app-<day>.jsonl.
function Devlog { @(Get-ChildItem "$root\logs" -Filter 'app-*.jsonl' -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object { [IO.File]::ReadAllLines($_.FullName) } | ForEach-Object { try { $_ | ConvertFrom-Json } catch {} }) }

# A channel inside an open window: requireMention false, the window saved in listen.json.
& "$tests\staging.ps1" stop | Out-Null
$acc = [IO.File]::ReadAllText("$state\access.json") | ConvertFrom-Json
$ch = @($acc.groups.PSObject.Properties.Name)[0]
$acc.groups.$ch.requireMention = $false
[IO.File]::WriteAllText("$state\access.json", ($acc | ConvertTo-Json -Depth 10), $utf8)
$until = [DateTimeOffset]::UtcNow.AddMinutes(10).ToUnixTimeMilliseconds()
New-Item -ItemType Directory -Force "$root\.local" | Out-Null
[IO.File]::WriteAllText("$root\.local\listen.json", "{`"$ch`":{`"until`":$until,`"by`":`"test`"}}", $utf8)
& "$tests\staging.ps1" start | Out-Null
# staging.ps1 stop is Stop-Process -Force: the run before ended with no stop line of its own.
$prev = @(Devlog | Where-Object { $_.event -eq 'app.previous-run' }) | Select-Object -Last 1
Check 'devlog: a run killed outright is reported at the next start' ($prev.last -eq 'no-stop-event') "$($prev.last)"
Check 'staging up with a window open' ((Up) -and (([IO.File]::ReadAllText("$state\access.json") | ConvertFrom-Json).groups.$ch.requireMention -eq $false)) $ch

$key = [IO.File]::ReadAllText("$root\.local\settings.key").Trim()
$status = try { [int](Invoke-WebRequest "$base/internal/shutdown" -Method Post -Headers @{ 'x-settings-key' = 'wrong' } -UseBasicParsing -TimeoutSec 5).StatusCode } catch { [int]$_.Exception.Response.StatusCode }
Check 'shutdown needs the key' ($status -eq 403) $status
$r = Invoke-WebRequest "$base/internal/shutdown" -Method Post -Headers @{ 'x-settings-key' = $key } -UseBasicParsing -TimeoutSec 5
Check 'shutdown answers with the windows it put back' ($r.StatusCode -eq 200 -and ($r.Content | ConvertFrom-Json).suspended -eq 1) $r.Content
for ($i = 0; $i -lt 20 -and (Up); $i++) { Start-Sleep -Milliseconds 250 }
Check 'the app ended itself' (-not (Up)) '-'
$stop = @(Devlog | Where-Object { $_.event -eq 'app.stop' }) | Select-Object -Last 1
Check 'devlog: the stop and its reason are written' ($stop.reason -like 'shutdown request*' -and $stop.exit -eq 0) "$($stop.reason) exit=$($stop.exit)"
Check 'channel back to mention first while nothing runs' ((([IO.File]::ReadAllText("$state\access.json") | ConvertFrom-Json).groups.$ch.requireMention) -eq $true) '-'
Check 'window still saved for the next start' (([IO.File]::ReadAllText("$root\.local\listen.json") | ConvertFrom-Json).$ch.until -eq $until) '-'

# A damaged listen.json (power cut) must not keep the app from starting (R-15).
[IO.File]::WriteAllText("$root\.local\listen.json", 'garbage', $utf8)
& "$tests\staging.ps1" start | Out-Null
Check 'app starts with a damaged listen.json' (Up) '-'
$start = @(Devlog | Where-Object { $_.event -eq 'app.start' }) | Select-Object -Last 1
Check 'devlog: the next start knows the last one stopped cleanly' ($start.previous -eq 'stopped' -and $start.pid -gt 0) "$($start.previous) pid=$($start.pid)"

$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
