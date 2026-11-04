# Exercises every settings-app API endpoint on 127.0.0.1 without anything reaching Discord:
# no bot start/stop, no tunnel changes, no /active posts, no pairing approvals, no DMs to owners.
# Config files are snapshotted before and compared after.
# Defaults target the safe-mode staging copy (tests\staging.ps1 start). Production only with
# -Production: it writes real files, and an owner editing in the app meanwhile can lose changes.
param([switch]$Production, [int]$Port = 0, [string]$Root = '', [string]$StateDir = '', [switch]$Safe)
$tests = Split-Path $PSCommandPath
if ($Production) {
  if (-not $Port) { $Port = 7878 }; if (-not $Root) { $Root = Split-Path $tests }; if (-not $StateDir) { $StateDir = "$env:USERPROFILE\.claude\channels\discord" }
} else {
  if (-not $Port) { $Port = 7979 }; if (-not $Root) { $Root = "$tests\staging" }; if (-not $StateDir) { $StateDir = "$tests\staging-state" }; $Safe = [switch]$true
}
Add-Type -AssemblyName System.Net.Http
$base = "http://127.0.0.1:$Port"
$handler = New-Object System.Net.Http.HttpClientHandler
$handler.UseCookies = $false
$handler.AllowAutoRedirect = $false
$client = New-Object System.Net.Http.HttpClient($handler)
$client.Timeout = [TimeSpan]::FromSeconds(90)
$script:cookie = $null

function Req($method, $path, $body = $null, $extra = @{}, [switch]$NoAuth, [switch]$NoApp) {
  $msg = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::new($method), "$base$path")
  if (-not $NoApp) { [void]$msg.Headers.TryAddWithoutValidation('x-requested-with', 'settings-app'); [void]$msg.Headers.TryAddWithoutValidation('Origin', $base) }
  if ($script:cookie -and -not $NoAuth) { [void]$msg.Headers.TryAddWithoutValidation('Cookie', $script:cookie) }
  foreach ($h in $extra.GetEnumerator()) { [void]$msg.Headers.TryAddWithoutValidation($h.Key, $h.Value) }
  if ($null -ne $body) { $msg.Content = New-Object System.Net.Http.StringContent(($body | ConvertTo-Json -Depth 8 -Compress), [Text.Encoding]::UTF8, 'application/json') }
  $res = $client.SendAsync($msg).GetAwaiter().GetResult()
  $text = $res.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  $setCookie = $null; $vals = $null
  if ($res.Headers.TryGetValues('Set-Cookie', [ref]$vals)) { $setCookie = ($vals -join '; ') }
  $json = $null; try { $json = $text | ConvertFrom-Json } catch {}
  [pscustomobject]@{ Status = [int]$res.StatusCode; Json = $json; Text = $text; SetCookie = $setCookie }
}

$results = New-Object System.Collections.Generic.List[object]
function Check($area, $name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Area = $area; Test = $name; Got = $got }) }
function Expect($area, $name, $r, [int[]]$codes) { Check $area $name ($codes -contains $r.Status) $r.Status }

# ---- snapshot ----
$files = @{
  config = "$Root\bot.config.json"
  roles = "$Root\bot\roles.json"
  botSettings = "$Root\bot\.claude\settings.json"
  localSettings = "$Root\bot\.claude\settings.local.json"
  access = "$StateDir\access.json"
}
function Snap { $o = @{}; foreach ($f in $files.GetEnumerator()) { $j = [IO.File]::ReadAllText($f.Value) | ConvertFrom-Json; if ($f.Key -eq 'access') { $j.PSObject.Properties.Remove('pending') }; $o[$f.Key] = ($j | ConvertTo-Json -Depth 12 -Compress) }; $o }
$before = Snap
$autostartBefore = Test-Path (Join-Path ([Environment]::GetFolderPath('Startup')) 'Discord Coordinator.lnk')

# ---- auth ----
$k = (Get-Content "$Root\.local\settings.key" -Raw).Trim()
$r = Req POST '/auth/key' @{ key = $k }
Expect 'auth' 'local key login' $r 200
Check 'auth' 'cookie is HttpOnly + SameSite=Lax' ($r.SetCookie -match 'HttpOnly' -and $r.SetCookie -match 'SameSite=Lax') ($r.SetCookie -replace 'sid=[^;]+', 'sid=***')
Check 'auth' 'no Secure flag on plain http localhost' ($r.SetCookie -notmatch 'Secure') '-'
$script:cookie = ($r.SetCookie -split ';')[0]
Expect 'auth' 'me' (Req GET '/api/me') 200
Expect 'auth' 'local session refused when request looks tunneled' (Req GET '/api/me' $null @{ 'cf-connecting-ip' = '203.0.113.9' }) 401
Expect 'auth' 'mutation without app header (CSRF)' (Req PUT '/api/dm-policy' @{ dmPolicy = 'allowlist' } -NoApp) 403
Expect 'auth' 'mutation with foreign Origin' (Req PUT '/api/dm-policy' @{ dmPolicy = 'allowlist' } @{ Origin = 'https://evil.example' }) 403
Expect 'auth' 'bad Host header (DNS rebinding)' (Req GET '/health' $null @{ Host = "evil.example:$Port" }) 421

# ---- reads ----
$st = (Req GET '/api/state').Json
Check 'read' 'state shape' ($st.owners.Count -ge 1 -and $null -ne $st.lockdown -and $null -ne $st.triggers -and $null -ne $st.remote) "owners=$($st.owners.Count) users=$($st.users.Count) channels=$($st.channels.Count)"
Expect 'read' 'status' (Req GET '/api/status') 200
$r = Req GET '/api/logs?kind=audit&limit=5'; Check 'read' 'audit log' ($r.Status -eq 200 -and $r.Json.Count -le 5) "$($r.Status) rows=$(@($r.Json).Count)"
$r = Req GET '/api/logs?kind=audit&limit=5&tool=reply'; Check 'read' 'audit filter' ($r.Status -eq 200 -and (@($r.Json | Where-Object { $_.tool -notmatch 'reply' }).Count -eq 0)) "$($r.Status) rows=$(@($r.Json).Count)"
Expect 'read' 'lookup owner' (Req GET "/api/lookup/$($st.owners[0])") 200
Expect 'read' 'lookup malformed id' (Req GET '/api/lookup/abc') 400
Expect 'read' 'lookup unknown id' (Req GET '/api/lookup/100000000000000009') 404
Expect 'read' 'unknown route' (Req GET '/api/nope') 404

# ---- no-op writes (same values) ----
$c = $st.config
Expect 'write' 'config same values' (Req PUT '/api/config' @{ model = $c.model; effort = $c.effort; permissionMode = $c.permissionMode; sessionName = $c.sessionName }) 200
# Read after the write above, so a fresh staging copy (empty logs) has at least one entry.
$r = Req GET '/api/logs?kind=admin&limit=5'; Check 'read' 'admin log with names' ($r.Status -eq 200 -and $null -ne $r.Json[0].actorName) "$($r.Status) rows=$(@($r.Json).Count)"
Expect 'write' 'config bad model' (Req PUT '/api/config' @{ model = 'gpt-5' }) 400
Expect 'write' 'config bypassPermissions refused' (Req PUT '/api/config' @{ permissionMode = 'bypassPermissions' }) 400
Expect 'write' 'config session name with spaces' (Req PUT '/api/config' @{ sessionName = 'a b' }) 400
Expect 'write' 'dm-policy same value' (Req PUT '/api/dm-policy' @{ dmPolicy = $st.dmPolicy }) 200
Expect 'write' 'dm-policy bad value' (Req PUT '/api/dm-policy' @{ dmPolicy = 'open' }) 400
$d = $st.delivery
Expect 'write' 'delivery same values' (Req PUT '/api/delivery' @{ ackReaction = $d.ackReaction; replyToMode = $d.replyToMode; textChunkLimit = $d.textChunkLimit; chunkMode = $d.chunkMode }) 200
$t = $st.triggers
Expect 'write' 'triggers same values' (Req PUT '/api/triggers' @{ slash = $t.slash; bang = $t.bang; keywords = @($t.keywords); custom = @($t.custom) }) 200
$presets = @{}; foreach ($p in $st.permissions.presets.PSObject.Properties) { $presets[$p.Name] = $p.Value.mode }
$cu = $st.permissions.custom
Expect 'write' 'permissions same values' (Req PUT '/api/permissions' @{ presets = $presets; custom = @{ allow = @($cu.allow); ask = @($cu.ask); deny = @($cu.deny) } }) 200
Expect 'write' 'hooks cannot be switched from the app (no route)' (Req PUT '/api/hooks' @{ notify = $false; audit = $false }) 404

# ---- create / update / delete with a throwaway user on a closed channel ----
$fake = '100000000000000007'
$closed = ($st.channels | Where-Object { -not $_.enabled -and -not $_.missing } | Select-Object -First 1).id
# Without the bot token (staging) there is no guild channel list. These routes validate the id
# but never call Discord for a closed channel, so a made-up one exercises them just the same.
if (-not $closed) { $closed = '100000000000000008' }
Expect 'crud' 'add viewer without DM' (Req PUT "/api/users/$fake" @{ role = 'viewer'; dm = $false; commands = $null; topics = @('docs') }) 200
Expect 'crud' 'edit to dev with custom commands' (Req PUT "/api/users/$fake" @{ role = 'dev'; dm = $true; commands = @('chat', '/status'); topics = @() }) 200
$u = ((Req GET '/api/state').Json.users | Where-Object id -eq $fake)
Check 'crud' 'edit persisted' ($u.role -eq 'dev' -and $u.dm -and ($u.commands -join ',') -eq 'chat,/status') "role=$($u.role) dm=$($u.dm) cmds=$($u.commands -join ',')"
Expect 'crud' 'open closed channel for fake user only' (Req PUT "/api/channels/$closed" @{ everyone = $false; allowFrom = @($fake); mode = 'activatable'; activeDefault = 10; activeMax = 20 }) 200
Expect 'crud' 'edit the room the way the page does: no listen times sent' (Req PUT "/api/channels/$closed" @{ everyone = $false; allowFrom = @($fake); mode = 'activatable' }) 200
$room = ((Req GET '/api/state').Json.channels | Where-Object { $_.id -eq $closed })
Check 'crud' 'the room keeps its own listen times' ($room.activeDefault -eq 10 -and $room.activeMax -eq 20) "default=$($room.activeDefault) max=$($room.activeMax)"
Expect 'crud' 'channel needs someone or everyone' (Req PUT "/api/channels/$closed" @{ everyone = $false; allowFrom = @(); mode = 'mention' }) 400
Expect 'crud' 'stop listen when not listening' (Req DELETE "/api/channels/$closed/active") 404
$r = Req DELETE "/api/users/$fake"
Check 'crud' 'delete user closes channel left empty' ($r.Status -eq 200 -and @($r.Json.closedChannels) -contains $closed) "$($r.Status) closed=$(@($r.Json.closedChannels) -join ',')"
$st2 = (Req GET '/api/state').Json
Check 'crud' 'channel mode forgotten with channel' (-not ($st2.channels | Where-Object { $_.id -eq $closed }).enabled) '-'
Expect 'crud' 'delete user again' (Req DELETE "/api/users/$fake") 200
Expect 'crud' 'approve unknown pairing code' (Req POST '/api/pairing/zz9999/approve' @{}) 404
Expect 'crud' 'deny unknown pairing code' (Req POST '/api/pairing/zz9999/deny' @{}) 404
Expect 'crud' 'bot action not allowed' (Req POST '/api/bot/explode' @{}) 400
Expect 'crud' 'listen on closed channel' (Req POST "/api/channels/$closed/active" @{}) 400
Expect 'crud' 'revoke unknown session' (Req DELETE '/api/sessions/deadbeef0000') 404

# ---- autostart round trip (local shortcut only) ----
if ($Safe) {
  Expect 'system' 'safe: autostart refused' (Req PUT '/api/autostart' @{ enabled = $true }) 409
  $after2 = Test-Path (Join-Path ([Environment]::GetFolderPath('Startup')) 'Discord Coordinator.lnk')
  Check 'system' 'safe: shortcut untouched' ($after2 -eq $autostartBefore) "before=$autostartBefore after=$after2"
} else {
  Expect 'system' 'autostart on' (Req PUT '/api/autostart' @{ enabled = $true }) 200
  $on = Test-Path (Join-Path ([Environment]::GetFolderPath('Startup')) 'Discord Coordinator.lnk')
  Expect 'system' 'autostart back to original' (Req PUT '/api/autostart' @{ enabled = $autostartBefore }) 200
  $after2 = Test-Path (Join-Path ([Environment]::GetFolderPath('Startup')) 'Discord Coordinator.lnk')
  Check 'system' 'shortcut created then restored' ($on -and ($after2 -eq $autostartBefore)) "on=$on restored=$after2"
}

# ---- rate limit on DM login requests (unknown name: never sends a DM) ----
$codes = 1..6 | ForEach-Object { (Req POST '/auth/dm' @{ who = 'no-such-owner-ratelimit' } -NoAuth).Status }
Check 'auth' 'DM login request rate limit (5 per 10 min)' ($codes[0..4] -notcontains 429 -and $codes[5] -eq 429) ($codes -join ',')

# ---- logout ----
Expect 'auth' 'logout' (Req POST '/auth/logout' @{}) 200
Expect 'auth' 'session dead after logout' (Req GET '/api/me') 401

# ---- nothing changed ----
$afterSnap = Snap
foreach ($key in $before.Keys) { Check 'files' "$key unchanged" ($before[$key] -eq $afterSnap[$key]) $(if ($before[$key] -eq $afterSnap[$key]) { 'same' } else { 'CHANGED' }) }

$results | Format-Table -AutoSize | Out-String -Width 220
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
