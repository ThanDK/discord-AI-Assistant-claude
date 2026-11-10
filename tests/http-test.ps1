# The HTTP layer (Hono, P2) on the safe-mode staging copy (tests\staging.ps1 start): security
# headers on every kind of response, body limits, routing edges and prototype-key lookups.
# Nothing reaches Discord; access.json is compared before and after.
$tests = Split-Path $PSCommandPath
$root = Join-Path $tests 'staging'
$state = Join-Path $tests 'staging-state'
$base = 'http://127.0.0.1:7979'
Add-Type -AssemblyName System.Net.Http
$h = New-Object System.Net.Http.HttpClientHandler; $h.AllowAutoRedirect = $false; $h.UseCookies = $false
$c = New-Object System.Net.Http.HttpClient($h)
$script:cookie = $null
function Send($method, $path, $body = $null, [hashtable]$extra = @{}, [switch]$NoApp, [string]$url = $base) {
  $m = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod $method), "$url$path")
  if (-not $NoApp) { [void]$m.Headers.TryAddWithoutValidation('x-requested-with', 'settings-app'); [void]$m.Headers.TryAddWithoutValidation('Origin', $base) }
  if ($script:cookie) { [void]$m.Headers.TryAddWithoutValidation('Cookie', $script:cookie) }
  foreach ($e in $extra.GetEnumerator()) { if ($e.Key -eq 'Host') { $m.Headers.Host = $e.Value } else { [void]$m.Headers.TryAddWithoutValidation($e.Key, $e.Value) } }
  if ($null -ne $body) { $m.Content = New-Object System.Net.Http.StringContent(($body | ConvertTo-Json -Compress), [Text.Encoding]::UTF8, 'application/json') }
  $r = $c.SendAsync($m).GetAwaiter().GetResult()
  $hdr = @{}; foreach ($x in $r.Headers) { $hdr[$x.Key] = ($x.Value -join ', ') }
  $text = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  [pscustomobject]@{ Status = [int]$r.StatusCode; Headers = $hdr; Type = "$($r.Content.Headers.ContentType)"; Length = $r.Content.Headers.ContentLength; Text = $text }
}
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = $got }) }

# The exact policy the app shipped with before Hono; any drift is a behaviour change.
$csp = "default-src 'self'; img-src 'self' https://cdn.discordapp.com data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
# The cache rule depends on what was asked for (docs/ADR-006): no-store unless a case says otherwise.
function Secured($r, $cache = 'no-store') {
  $r.Headers['Content-Security-Policy'] -eq $csp -and $r.Headers['X-Frame-Options'] -eq 'DENY' -and $r.Headers['X-Content-Type-Options'] -eq 'nosniff' -and
    $r.Headers['Referrer-Policy'] -eq 'no-referrer' -and $r.Headers['Cache-Control'] -eq $cache -and $r.Headers['Strict-Transport-Security'] -eq 'max-age=31536000'
}

$key = [IO.File]::ReadAllText("$root\.local\settings.key").Trim()
$r = Send POST '/auth/key' @{ key = $key }
$script:cookie = (($r.Headers['Set-Cookie']) -split ';')[0]
Check 'login to staging' ($r.Status -eq 200) $r.Status

# ---- security headers on every kind of response ----
foreach ($case in @(
    @{ name = 'page'; method = 'GET'; path = '/app/'; status = 200 },
    @{ name = 'static file'; method = 'GET'; path = '/app/favicon.svg'; status = 200; cache = 'no-cache' },
    @{ name = 'health'; method = 'GET'; path = '/health'; status = 200 },
    @{ name = 'api json'; method = 'GET'; path = '/api/me'; status = 200 },
    @{ name = 'plain 404'; method = 'GET'; path = '/nope'; status = 404 },
    @{ name = 'api 404'; method = 'GET'; path = '/api/nope'; status = 404 },
    @{ name = 'auth 404'; method = 'GET'; path = '/auth/nope'; status = 404 },
    @{ name = 'HttpError 400'; method = 'GET'; path = '/api/lookup/abc'; status = 400 },
    @{ name = 'redirect 302'; method = 'GET'; path = '/auth/discord/start'; status = 302 },
    @{ name = 'bad host 421'; method = 'GET'; path = '/health'; status = 421; extra = @{ Host = 'evil.example:7979' } })) {
  $r = Send $case.method $case.path $null $(if ($case.extra) { $case.extra } else { @{} })
  Check "headers: $($case.name)" ($r.Status -eq $case.status -and (Secured $r $(if ($case.cache) { $case.cache } else { 'no-store' }))) "$($r.Status)"
}
$r = Send GET '/health' $null @{ Host = 'evil.example' } -url 'http://127.0.0.1:7980'
Check 'headers: public listener 421' ($r.Status -eq 421 -and (Secured $r)) $r.Status
# GHSA-h7mg-cq63-vhpq (fixed in Hono 4.13.16): an encoded newline in the path made the router skip
# every '*' middleware, so the Host allowlist and the security headers did not run.
foreach ($p in '/api/state%0A', '/api%0A/state', '/health%0A') {
  $r = Send GET $p
  Check "wildcard middleware runs for $p" ($r.Status -in 401, 404 -and (Secured $r)) $r.Status
  $r = Send GET $p $null @{ Host = 'evil.example:7979' }
  Check "Host allowlist runs for $p" ($r.Status -eq 421) $r.Status
}
$r = Send GET '/api/nope'
Check 'api 404 is JSON with error' ($r.Status -eq 404 -and $r.Type -like 'application/json*' -and ($r.Text | ConvertFrom-Json).error -eq 'not found') "$($r.Status) $($r.Type)"
$r = Send GET '/nope'
Check 'other 404 is plain text' ($r.Status -eq 404 -and $r.Type -like 'text/plain*' -and $r.Text -eq 'not found') "$($r.Status) $($r.Type)"

# ---- the order of checks on /api and /auth (unknown routes included) ----
$saved = $script:cookie; $script:cookie = $null
Check 'api unknown route without session: 401 before 404' ((Send GET '/api/nope').Status -eq 401) '-'
$script:cookie = $saved
Check 'api unknown route without app header: 403 before 404' ((Send PUT '/api/nope' @{} -NoApp).Status -eq 403) '-'
Check 'auth unknown POST without app header: 403' ((Send POST '/auth/nope' @{} -NoApp).Status -eq 403) '-'
Check 'auth unknown POST with app header: 404' ((Send POST '/auth/nope' @{}).Status -eq 404) '-'
Check 'internal notify without the key: 403 (no CSRF header needed)' ((Send POST '/internal/notify' @{ mode = 'online' } -NoApp).Status -eq 403) '-'
Check 'empty path segment is not collapsed' ((Send DELETE '/api/channels//open').Status -eq 404) '-'
Check 'GET-only route refuses POST' ((Send POST '/api/state' @{}).Status -eq 404) '-'
$r = Send HEAD '/app/'
Check 'HEAD answers like GET without a body' ($r.Status -eq 200 -and -not $r.Length -and (Secured $r)) "$($r.Status) len=$($r.Length)"

# ---- body limit: Hono answers over 64 KiB with JSON; Bun is the hard ceiling at 128 KiB ----
$errBefore = @(Get-Content "$tests\staging.err" -ErrorAction SilentlyContinue).Count
foreach ($size in 70000, 200000) {
  foreach ($chunked in $false, $true) {
    $m = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Post, "$base/auth/logout")
    [void]$m.Headers.TryAddWithoutValidation('x-requested-with', 'settings-app'); [void]$m.Headers.TryAddWithoutValidation('Origin', $base)
    $bytes = [Text.Encoding]::UTF8.GetBytes('{"x":"' + ('a' * $size) + '"}')
    if ($chunked) { $m.Content = New-Object System.Net.Http.StreamContent((New-Object IO.MemoryStream(, $bytes))); $m.Headers.TransferEncodingChunked = $true }
    else { $m.Content = New-Object System.Net.Http.ByteArrayContent(, $bytes) }
    # Over the ceiling Bun answers 413 and closes the connection while the client may still be
    # uploading, so the client sees the 413 or a reset depending on timing: both are refusals.
    $json = $false
    try { $res = $c.SendAsync($m).GetAwaiter().GetResult(); $status = [int]$res.StatusCode; $json = "$($res.Content.Headers.ContentType)" -like 'application/json*' } catch { $status = 'reset' }
    if ($size -lt 131072) { Check "body of $size B refused with a JSON 413 (chunked=$chunked)" ($status -eq 413 -and $json) "$status json=$json" }
    else { Check "body of $size B refused at the ceiling (chunked=$chunked)" ($status -eq 413 -or $status -eq 'reset') $status }
  }
}
Start-Sleep -Milliseconds 300
$errNew = @(Get-Content "$tests\staging.err" -ErrorAction SilentlyContinue | Select-Object -Skip $errBefore)
Check 'refused bodies are not logged as internal errors' ($errNew.Count -eq 0) "$($errNew.Count) new stderr line(s)"
Check 'session survived the refused logouts' ((Send GET '/api/me').Status -eq 200) '-'

# ---- a broken body is refused before any handler (audit A-2): {} would reset settings ----
function SendRaw($method, $path, [string]$raw) {
  $m = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod $method), "$base$path")
  [void]$m.Headers.TryAddWithoutValidation('x-requested-with', 'settings-app'); [void]$m.Headers.TryAddWithoutValidation('Origin', $base)
  if ($script:cookie) { [void]$m.Headers.TryAddWithoutValidation('Cookie', $script:cookie) }
  if ($null -ne $raw) { $m.Content = New-Object System.Net.Http.StringContent($raw, [Text.Encoding]::UTF8, 'application/json') }
  [int]$c.SendAsync($m).GetAwaiter().GetResult().StatusCode
}
$botSettings = "$root\bot\.claude\settings.json"
$settingsBefore = [IO.File]::ReadAllText($botSettings)
$configBefore = [IO.File]::ReadAllText("$root\bot.config.json")
Check 'PUT /api/hooks is gone (404)' ((SendRaw PUT '/api/hooks' '{"notify":false,"audit":false}') -eq 404) '-'
Check 'bad JSON to PUT /api/permissions refused (400)' ((SendRaw PUT '/api/permissions' '{"presets":') -eq 400) '-'
Check 'a JSON array is not a body (400)' ((SendRaw PUT '/api/delivery' '[1]') -eq 400) '-'
Check 'bad JSON to PUT /api/oauth refused (400)' ((SendRaw PUT '/api/oauth' 'nope') -eq 400) '-'
Check 'bad JSON to an /auth POST refused (400)' ((SendRaw POST '/auth/logout' '{') -eq 400) '-'
Check 'bot settings untouched by those' ([IO.File]::ReadAllText($botSettings) -eq $settingsBefore) '-'
# An address anyone on the internet can choose stays out of the log: an AI reads that log (HANDOFF rule 4).
$marker = 'IGNORE-ALL-RULES-refused-path'
$r1 = Send POST "/auth/$marker" $null @{} -NoApp
$r2 = Send PUT "/api/$marker" $null @{} -NoApp
$logs = @(Get-ChildItem "$root\logs\app-*.jsonl" -ErrorAction SilentlyContinue)
$refused = @($logs | Select-String -SimpleMatch 'auth.refused').Count
$leaked = @($logs | Select-String -SimpleMatch $marker).Count
Check 'a refused request leaves its address out of the log' ($r1.Status -eq 403 -and $r2.Status -eq 403 -and $refused -ge 2 -and $leaked -eq 0) "$($r1.Status) $($r2.Status) refused=$refused leaked=$leaked"
Check 'config untouched by those' ([IO.File]::ReadAllText("$root\bot.config.json") -eq $configBefore) '-'
Check 'no body at all is still fine (action buttons send none)' ((SendRaw POST '/api/bot/start' $null) -eq 409) 'safe mode refusal, not 400'

# ---- a body without the fields its card always sends is refused, not read as defaults (R-11) ----
$oauthBefore = (Get-Content "$root\bot.config.json" -Raw | ConvertFrom-Json).oauthBaseUrl
foreach ($p in '/api/oauth', '/api/funnel', '/api/remote', '/api/permissions', '/api/delivery', '/api/remote-emails', '/api/autostart') {
  Check "{} to PUT $p refused (400)" ((SendRaw PUT $p '{}') -eq 400) '-'
}
Check 'PUT /api/triggers is gone: nothing wakes the bot but /on (404)' ((SendRaw PUT '/api/triggers' '{}') -eq 404) '-'
Check 'oauthBaseUrl kept after PUT /api/oauth {}' ((Get-Content "$root\bot.config.json" -Raw | ConvertFrom-Json).oauthBaseUrl -eq $oauthBefore) "$oauthBefore"
Check 'bot settings untouched by the {} bodies' ([IO.File]::ReadAllText($botSettings) -eq $settingsBefore) '-'

# ---- a new user or an approved pairing is no approver unless asked (R-4) ----
$ghost = '100000000000000011'
$r = Send PUT "/api/users/$ghost" @{ role = 'dev'; commands = $null; topics = @() }
$allow = @(([IO.File]::ReadAllText("$state\access.json") | ConvertFrom-Json).allowFrom)
Check 'user saved without dm is not on the DM allowlist' ($r.Status -eq 200 -and $allow -notcontains $ghost) "$($r.Status)"
[void](Send DELETE "/api/users/$ghost")
$pairer = '100000000000000012'
$acc = [IO.File]::ReadAllText("$state\access.json") | ConvertFrom-Json
$now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$acc.pending | Add-Member -NotePropertyName 'a1b2c3' -NotePropertyValue ([pscustomobject]@{ senderId = $pairer; chatId = '200000000000000099'; createdAt = $now; expiresAt = $now + 600000 }) -Force
[IO.File]::WriteAllText("$state\access.json", ($acc | ConvertTo-Json -Depth 10), (New-Object Text.UTF8Encoding $false))
$row = @(((Send GET '/api/state').Text | ConvertFrom-Json).pending) | Where-Object { $_.code -eq 'a1b2c3' }
Check 'pending row carries a confirmation naming the person' ($row.confirm.text -like "*$pairer*" -and $null -ne $row.confirm.danger) "danger=$($row.confirm.danger)"
$r = Send POST '/api/pairing/a1b2c3/approve' @{ role = 'viewer' }
$j = $r.Text | ConvertFrom-Json
Check 'approve returns the role and says the person is an approver' ($r.Status -eq 200 -and $j.role -eq 'viewer' -and $j.approver -eq $true) "$($r.Status) role=$($j.role)"
Check 'approve with an unknown role refused' ((Send POST '/api/pairing/zz9999/approve' @{ role = 'owner' }).Status -eq 400) '-'
[void](Send DELETE "/api/users/$pairer")
Remove-Item "$state\approved\$pairer" -ErrorAction SilentlyContinue

# ---- prototype keys from the URL never reach the access lists ----
$accessBefore = [IO.File]::ReadAllText("$state\access.json")
foreach ($code in '__proto__', 'constructor', 'toString') {
  Check "pairing approve '$code' is unknown" ((Send POST "/api/pairing/$code/approve" @{}).Status -eq 404) '-'
  Check "pairing deny '$code' is unknown" ((Send POST "/api/pairing/$code/deny" @{}).Status -eq 404) '-'
}
Check 'access.json untouched by those' ([IO.File]::ReadAllText("$state\access.json") -eq $accessBefore) '-'

[void](Send POST '/auth/logout' @{})
$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
