# The settings API (S1, docs/ADR-002) on the safe-mode staging copy (tests\staging.ps1 setup, then
# start): the copy of the real config migrated to v5 with a backup and nothing lost, GET /api/schema,
# GET /api/settings, and PATCH /api/settings (conflicts, confirmation, validation, locks, CSRF).
# Only the staging copy is written; every value is put back at the end.
$tests = Split-Path $PSCommandPath
$root = Join-Path $tests 'staging'
$base = 'http://127.0.0.1:7979'
Add-Type -AssemblyName System.Net.Http
$h = New-Object System.Net.Http.HttpClientHandler; $h.AllowAutoRedirect = $false; $h.UseCookies = $false
$c = New-Object System.Net.Http.HttpClient($h)
$script:cookie = $null
function Send($method, $path, $body = $null, [switch]$NoApp) {
  $m = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod $method), "$base$path")
  if (-not $NoApp) { [void]$m.Headers.TryAddWithoutValidation('x-requested-with', 'settings-app'); [void]$m.Headers.TryAddWithoutValidation('Origin', $base) }
  if ($script:cookie) { [void]$m.Headers.TryAddWithoutValidation('Cookie', $script:cookie) }
  if ($null -ne $body) { $m.Content = New-Object System.Net.Http.StringContent(($body | ConvertTo-Json -Depth 10 -Compress), [Text.Encoding]::UTF8, 'application/json') }
  $r = $c.SendAsync($m).GetAwaiter().GetResult()
  $hdr = @{}; foreach ($x in $r.Headers) { $hdr[$x.Key] = ($x.Value -join ', ') }
  $text = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  $json = $null; try { $json = $text | ConvertFrom-Json } catch {}
  [pscustomobject]@{ Status = [int]$r.StatusCode; Json = $json; Headers = $hdr }
}
function Patch($changes, $confirm = @()) { Send PATCH '/api/settings' @{ changes = @($changes); confirm = @($confirm) } }
function Config { [IO.File]::ReadAllText("$root\bot.config.json") | ConvertFrom-Json }
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = $got }) }

# ---- the staging copy of the real config, migrated at start ----
# What staging.ps1 setup copied: production's config, or the example on a fresh clone.
$prodText = [IO.File]::ReadAllText("$root\bot.config.source.json")
$prod = $prodText | ConvertFrom-Json
$cfg = Config
Check 'migrated to layout v5' ($cfg.'$schemaVersion' -eq 5) "v$($cfg.'$schemaVersion')"
Check 'workspace recorded from the folder in use' ($cfg.workspaces.($cfg.activeWorkspace).home -eq $prod.workspace -or ($null -eq $prod.workspace -and $cfg.workspaces.($cfg.activeWorkspace).home -eq 'bot')) "$($cfg.activeWorkspace) -> $($cfg.workspaces.($cfg.activeWorkspace).home)"
$lost = @($prod.PSObject.Properties | Where-Object { ($cfg.($_.Name) | ConvertTo-Json -Depth 10 -Compress) -ne ($_.Value | ConvertTo-Json -Depth 10 -Compress) } | ForEach-Object Name)
Check 'every key of the real config kept with its value' ($lost.Count -eq 0) $(if ($lost.Count) { $lost -join ',' } else { "$(@($prod.PSObject.Properties).Count) keys" })
$backups = @(Get-ChildItem "$root\.local\backups" -Filter 'bot.config.*.json' -ErrorAction SilentlyContinue)
if ($null -eq $prod.'$schemaVersion') {
  Check 'backup written before the migration' ($backups.Count -eq 1 -and [IO.File]::ReadAllText($backups[0].FullName) -eq $prodText) "$($backups.Count) file(s) $(if ($backups.Count) { $backups[0].Name })"
} else {
  # The copied config is already on the current layout: a start must not migrate (or back up) again.
  Check 'already v5: no second migration, no backup' ($backups.Count -eq 0 -and [IO.File]::ReadAllText("$root\bot.config.json") -eq $prodText) "$($backups.Count) backup(s)"
}

$key = [IO.File]::ReadAllText("$root\.local\settings.key").Trim()
$r = Send POST '/auth/key' @{ key = $key }
$script:cookie = (($r.Headers['Set-Cookie']) -split ';')[0]
Check 'login to staging' ($r.Status -eq 200) $r.Status

# ---- reading ----
$r = Send GET '/api/schema'
$js = $r.Json
Check 'schema: JSON Schema with Thai titles and x-* metadata' ($r.Status -eq 200 -and $js.jsonSchema.properties.bot.properties.model.'x-risk' -eq 'medium' -and $js.groups.Count -ge 10) "$($r.Status) groups=$($js.groups.Count)"
Check 'schema: ETag is the hash' ($r.Headers['ETag'] -eq "`"$($js.hash)`"") $r.Headers['ETag']
Check 'schema: defaults included, an internal setting marked and still with its default' ($js.defaults.bot.model -eq 'sonnet' -and $js.jsonSchema.properties.listen.properties.pollSeconds.'x-internal' -eq $true -and $js.defaults.listen.pollSeconds -eq 3) "poll=$($js.defaults.listen.pollSeconds)"
$s = (Send GET '/api/settings').Json
Check 'settings: values match the files' ($s.values.bot.model -eq $prod.model -and $s.values.triggers.keywords.Count -eq @($prod.triggers.keywords).Count) "model=$($s.values.bot.model)"
Check 'settings: nothing invalid in the real config' (@($s.invalid).Count -eq 0) (($s.invalid | ForEach-Object path) -join ',')
Check 'settings: not read-only' ($s.readOnly -eq $false) $s.readOnly

# ---- writing ----
$poll = $s.values.listen.pollSeconds
$r = Patch @{ path = 'listen.pollSeconds'; from = $poll; to = 10 }
Check 'patch: a live setting saves' ($r.Status -eq 200 -and (Config).listen.pollSeconds -eq 10 -and @($r.Json.restart) -contains 'live') "$($r.Status) restart=$($r.Json.restart -join ',')"
$r = Patch @{ path = 'listen.pollSeconds'; from = $poll; to = 5 }
Check 'patch: stale `from` answers 409 with the current value' ($r.Status -eq 409 -and $r.Json.conflicts[0].current -eq 10) "$($r.Status) current=$($r.Json.conflicts[0].current)"
$r = Patch @{ path = 'listen.pollSeconds'; from = 10; to = 1 }
Check 'patch: out of range answers 400 with the field' ($r.Status -eq 400 -and $r.Json.issues[0].path -eq 'listen.pollSeconds') $r.Status
$r = Patch @{ path = 'bot.model'; from = $s.values.bot.model; to = 'fable' }
Check 'patch: an expensive model asks for confirmation (428)' ($r.Status -eq 428 -and $r.Json.confirm[0].path -eq 'bot.model' -and (Config).model -eq $prod.model) "$($r.Status) file=$((Config).model)"
$r = Patch @{ path = 'bot.model'; from = $s.values.bot.model; to = 'fable' } @('bot.model')
Check 'patch: confirmed, it saves and asks for a bot restart' ($r.Status -eq 200 -and (Config).model -eq 'fable' -and @($r.Json.restart) -contains 'bot') "$($r.Status) restart=$($r.Json.restart -join ',')"
$st = (Send GET '/api/state').Json
Check 'old state endpoint sees the same value' ($st.config.model -eq 'fable') $st.config.model
Check 'patch: locked setting refused (403)' ((Patch @{ path = 'system.settingsPort'; from = 7878; to = 8000 }).Status -eq 403) '-'
Check 'patch: unknown setting refused (400)' ((Patch @{ path = 'bot.nope'; from = 1; to = 2 }).Status -eq 400) '-'
Check 'patch: a change without `from` refused (400)' ((Send PATCH '/api/settings' @{ changes = @(@{ path = 'listen.pollSeconds'; to = 4 }) }).Status -eq 400) '-'
Check 'patch: no app header (CSRF) refused (403)' ((Send PATCH '/api/settings' @{ changes = @(@{ path = 'listen.pollSeconds'; from = 10; to = 4 }) } -NoApp).Status -eq 403) '-'
$logs = (Send GET '/api/logs?kind=admin&limit=10').Json
Check 'each saved setting is in the admin log' (@($logs | Where-Object { $_.detail -like 'bot.model:*' -or $_.detail -like 'listen.pollSeconds:*' }).Count -ge 2) "$(@($logs).Count) rows"

# ---- devlog (ROADMAP 1.1): debug mode is a schema setting, confirmed, closing by itself ----
$r = Patch @{ path = 'logs.debug'; from = $false; to = $true }
Check 'devlog: turning debug on asks for confirmation (428)' ($r.Status -eq 428 -and $r.Json.confirm[0].path -eq 'logs.debug') $r.Status
$r = Patch @{ path = 'logs.debug'; from = $false; to = $true } @('logs.debug')
$d = (Send GET '/api/devlog?level=debug&limit=50').Json
$untilMs = if ($d.debug.until) { [int64]$d.debug.until } else { 0 }
$hoursLeft = ($untilMs - [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) / 3600000
Check 'devlog: confirmed on this PC, debug is on with an end time' ($r.Status -eq 200 -and $d.debug.on -eq $true -and $hoursLeft -gt 0 -and $hoursLeft -le $d.debug.hours) "$($r.Status) on=$($d.debug.on) left=$([math]::Round($hoursLeft, 2))h"
[void](Send GET '/api/settings'); [void](Send GET '/api/devlog?level=debug&limit=5')
$rows = @((Send GET '/api/devlog?level=debug&q=http.request&limit=20').Json.rows)
Check 'devlog: requests are logged with route pattern, door, actor and time' ($rows.Count -ge 1 -and $rows[0].route -like '/api/*' -and $rows[0].door -eq 'local' -and $rows[0].actor -eq 'local' -and $null -ne $rows[0].ms) "$($rows.Count) rows, $($rows[0].route)"
$w = @((Send GET '/api/devlog?q=settings.write&limit=5').Json.rows)
Check 'devlog: the settings write names the key, not its value' ($w.Count -ge 1 -and @($w[0].paths) -contains 'logs.debug' -and -not ($w[0] | ConvertTo-Json -Compress).Contains('true,')) "$(@($w[0].paths) -join ',')"
$logText = (Get-ChildItem "$root\logs" -Filter 'app-*.jsonl' | ForEach-Object { [IO.File]::ReadAllText($_.FullName) }) -join "`n"
$sid = ($script:cookie -split '=', 2)[1]
Check 'devlog: no session id, settings key or cookie in the file' ($logText.Length -gt 0 -and -not $logText.Contains($sid) -and -not $logText.Contains($key) -and -not $logText.Contains('sid=')) "$($logText.Length) chars"
$r = Patch @{ path = 'logs.debug'; from = $true; to = $false }
$d = (Send GET '/api/devlog?limit=1').Json
Check 'devlog: turning it off needs no confirmation' ($r.Status -eq 200 -and $d.debug.on -eq $false) "$($r.Status) on=$($d.debug.on)"
$r = Patch @{ path = 'logs.devlogRetentionDays'; from = 14; to = 7 }
Check 'devlog: a shorter retention asks for confirmation (428)' ($r.Status -eq 428) $r.Status
$r = Patch @{ path = 'logs.debug'; from = $false; to = $null }
Check 'devlog: debug key removed again' ($r.Status -eq 200 -and $null -eq (Config).logs.debug) $r.Status

# ---- put everything back ----
# Confirmed too: the real model may itself be one that needs confirmation (opus).
$r = Patch @(@{ path = 'listen.pollSeconds'; from = 10; to = $null }, @{ path = 'bot.model'; from = 'fable'; to = $prod.model }) @('bot.model')
$after = Config
Check 'restored: model back, listen key removed' ($r.Status -eq 200 -and $after.model -eq $prod.model -and $null -eq $after.listen.pollSeconds) "$($r.Status) model=$($after.model)"
$saved = $script:cookie; $script:cookie = $null
Check 'not signed in: 401' ((Send GET '/api/settings').Status -eq 401) '-'
$script:cookie = $saved
[void](Send POST '/auth/logout' @{})

$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
