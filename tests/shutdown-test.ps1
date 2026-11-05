# Rooms never stay open without the app (audit R-5, docs/ADR-004), on the safe-mode staging copy: with a
# room open, POST /internal/shutdown (what discord-bot.ps1 settings-stop sends) closes it, keeps its
# time saved for the next start, and ends the process. The next start opens only what has time left.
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
function RoomEntry { ([IO.File]::ReadAllText("$state\access.json") | ConvertFrom-Json).groups.$ch }
function PutRooms([int64]$Until) { [IO.File]::WriteAllText("$root\.local\rooms.json", "{`"open`":{`"$ch`":{`"until`":$Until,`"by`":`"test`"}},`"draining`":{}}", $utf8) }

# A room on the list and open: its time saved in rooms.json.
& "$tests\staging.ps1" stop | Out-Null
$ch = '200000000000000001'
$cfg = [IO.File]::ReadAllText("$root\bot.config.json") | ConvertFrom-Json
if (-not $cfg.roomAccess) { $cfg | Add-Member -NotePropertyName roomAccess -NotePropertyValue ([pscustomobject]@{}) -Force }
$cfg.roomAccess | Add-Member -NotePropertyName $ch -NotePropertyValue ([pscustomobject]@{ allowFrom = @() }) -Force
[IO.File]::WriteAllText("$root\bot.config.json", ($cfg | ConvertTo-Json -Depth 10), $utf8)
$until = [DateTimeOffset]::UtcNow.AddMinutes(10).ToUnixTimeMilliseconds()
New-Item -ItemType Directory -Force "$root\.local" | Out-Null
PutRooms $until
& "$tests\staging.ps1" start | Out-Null
# staging.ps1 stop is Stop-Process -Force: the run before ended with no stop line of its own.
$prev = @(Devlog | Where-Object { $_.event -eq 'app.previous-run' }) | Select-Object -Last 1
Check 'devlog: a run killed outright is reported at the next start' ($prev.last -eq 'no-stop-event') "$($prev.last)"
Check 'staging up with a room open' ((Up) -and (RoomEntry).requireMention -eq $false) $ch

$key = [IO.File]::ReadAllText("$root\.local\settings.key").Trim()
$status = try { [int](Invoke-WebRequest "$base/internal/shutdown" -Method Post -Headers @{ 'x-settings-key' = 'wrong' } -UseBasicParsing -TimeoutSec 5).StatusCode } catch { [int]$_.Exception.Response.StatusCode }
Check 'shutdown needs the key' ($status -eq 403) $status
$r = Invoke-WebRequest "$base/internal/shutdown" -Method Post -Headers @{ 'x-settings-key' = $key } -UseBasicParsing -TimeoutSec 5
Check 'shutdown answers with the rooms it closed' ($r.StatusCode -eq 200 -and ($r.Content | ConvertFrom-Json).suspended -eq 1) $r.Content
for ($i = 0; $i -lt 20 -and (Up); $i++) { Start-Sleep -Milliseconds 250 }
Check 'the app ended itself' (-not (Up)) '-'
$stop = @(Devlog | Where-Object { $_.event -eq 'app.stop' }) | Select-Object -Last 1
Check 'devlog: the stop and its reason are written' ($stop.reason -like 'shutdown request*' -and $stop.exit -eq 0) "$($stop.reason) exit=$($stop.exit)"
Check 'no room left open while nothing runs' ($null -eq (RoomEntry)) '-'
Check 'its time still saved for the next start' (([IO.File]::ReadAllText("$root\.local\rooms.json") | ConvertFrom-Json).open.$ch.until -eq $until) '-'

# The next start opens what has time left, and not what ran out while the app was stopped.
& "$tests\staging.ps1" start | Out-Null
Check 'the next start reopens a room with time left' ((Up) -and (RoomEntry).requireMention -eq $false) '-'
$start = @(Devlog | Where-Object { $_.event -eq 'app.start' }) | Select-Object -Last 1
Check 'devlog: the next start knows the last one stopped cleanly' ($start.previous -eq 'stopped' -and $start.pid -gt 0) "$($start.previous) pid=$($start.pid)"
& "$tests\staging.ps1" stop | Out-Null
PutRooms ([DateTimeOffset]::UtcNow.AddMinutes(-1).ToUnixTimeMilliseconds())
& "$tests\staging.ps1" start | Out-Null
# The first tick closes it the way /off does (docs/ADR-004): at most an entry for a job still running,
# with one id on it that is no person's, so nobody can wake the bot there.
$entry = RoomEntry
$nobody = $null -eq $entry -or ($entry.requireMention -eq $true -and @($entry.allowFrom).Count -eq 1 -and @($cfg.owners) -notcontains @($entry.allowFrom)[0])
$stillOpen = ([IO.File]::ReadAllText("$root\.local\rooms.json") | ConvertFrom-Json).open.$ch
Check 'a room whose time ran out does not come back: nobody can wake the bot there' ((Up) -and $nobody -and $null -eq $stillOpen) "$(@($entry.allowFrom) -join ',')"

# A damaged rooms.json (power cut) must not keep the app from starting, and no room opens (R-15).
& "$tests\staging.ps1" stop | Out-Null
[IO.File]::WriteAllText("$root\.local\rooms.json", 'garbage', $utf8)
& "$tests\staging.ps1" start | Out-Null
Check 'app starts with a damaged rooms.json, every room closed' ((Up) -and $null -eq (RoomEntry)) '-'

$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
