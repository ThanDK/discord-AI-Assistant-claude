# Tests the new batch against the safe-mode staging instance (port 7979).
Add-Type -AssemblyName System.Net.Http
$scratch = Split-Path $PSCommandPath
$root = Join-Path $scratch 'staging'
$base = 'http://127.0.0.1:7979'
$handler = New-Object System.Net.Http.HttpClientHandler; $handler.UseCookies = $false; $handler.AllowAutoRedirect = $false
$client = New-Object System.Net.Http.HttpClient($handler); $client.Timeout = [TimeSpan]::FromSeconds(90)
$script:cookie = $null

function Req($method, $path, $body = $null, $extra = @{}) {
  $msg = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::new($method), "$base$path")
  [void]$msg.Headers.TryAddWithoutValidation('x-requested-with', 'settings-app'); [void]$msg.Headers.TryAddWithoutValidation('Origin', $base)
  if ($script:cookie) { [void]$msg.Headers.TryAddWithoutValidation('Cookie', $script:cookie) }
  foreach ($h in $extra.GetEnumerator()) { [void]$msg.Headers.TryAddWithoutValidation($h.Key, $h.Value) }
  if ($null -ne $body) { $msg.Content = New-Object System.Net.Http.StringContent(($body | ConvertTo-Json -Depth 8 -Compress), [Text.Encoding]::UTF8, 'application/json') }
  $res = $client.SendAsync($msg).GetAwaiter().GetResult()
  $text = $res.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  $hdr = @{}; foreach ($h in $res.Headers) { $hdr[$h.Key] = ($h.Value -join ', ') }
  $json = $null; try { $json = $text | ConvertFrom-Json } catch {}
  [pscustomobject]@{ Status = [int]$res.StatusCode; Json = $json; Text = $text; Headers = $hdr }
}
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = $got }) }
function Login { $k = (Get-Content "$root\.local\settings.key" -Raw).Trim(); $r = Req POST '/auth/key' @{ key = $k }; $script:cookie = (($r.Headers['Set-Cookie']) -split ';')[0]; $r.Status }
$prodTunnelBefore = @(Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" | ForEach-Object ProcessId) -join ','

Check 'login to staging' ((Login) -eq 200) 'key from staging copy'
$st = (Req GET '/api/state').Json
# The copy mirrors production, where remote access may be off; the tunnel checks below need it
# on. In safe mode that only edits the copy and never starts cloudflared.
# remote.enabled is high risk: the old endpoint answers 428 until the path is in `confirm` (audit R-12, R-48).
if (-not $st.config.remoteAccess) { [void](Req PUT '/api/remote' @{ enabled = $true; confirm = @('remote.enabled') }); $st = (Req GET '/api/state').Json }
Check 'state says safe mode' ($st.safe -eq $true) "safe=$($st.safe)"
# The staging copy starts from this PC's own settings when it has any (tests\staging.ps1 setup), so the
# switches are whatever the owner chose; a switch the file does not name is on.
$src = [IO.File]::ReadAllText("$root\bot.config.source.json") | ConvertFrom-Json
$want = @{}; foreach ($k in 'online', 'offline', 'url') { $want[$k] = -not ($src.notify -and $src.notify.$k -eq $false) }
Check 'notify is what the settings say (on when not named)' ($st.notify.online -eq $want.online -and $st.notify.offline -eq $want.offline -and $st.notify.url -eq $want.url) ($st.notify | ConvertTo-Json -Compress)
Check 'safe mode never opens a tunnel' ($st.remote.status -eq 'error' -and $st.remote.error -match '^\S') "status=$($st.remote.status)"
$r = Req GET '/health'
Check 'HSTS header present' ($r.Headers['Strict-Transport-Security'] -eq 'max-age=31536000') $r.Headers['Strict-Transport-Security']

# notification settings
$r = Req PUT '/api/notify' @{ online = $false; offline = $true; url = $false }
Check 'save notify settings' ($r.Status -eq 200 -and -not $r.Json.notify.online -and -not $r.Json.notify.url) $r.Status
$cfg = Get-Content "$root\bot.config.json" -Raw | ConvertFrom-Json
Check 'notify persisted to config' (-not $cfg.notify.online -and $cfg.notify.offline -and -not $cfg.notify.url) ($cfg.notify | ConvertTo-Json -Compress)
$k = (Get-Content "$root\.local\settings.key" -Raw).Trim()
$r = Req POST '/internal/notify' @{ mode = 'online' } @{ 'x-settings-key' = $k }
Check 'online DM suppressed when turned off' ($r.Status -eq 200 -and $r.Json.sent -eq 0) "sent=$($r.Json.sent)"
$r = Req POST '/internal/notify' @{ mode = 'offline' } @{ 'x-settings-key' = $k }
Check 'offline DM still goes (safe mode only logs it)' ($r.Status -eq 200 -and $r.Json.sent -ge 1) "sent=$($r.Json.sent)"
Start-Sleep -Milliseconds 300
$logged = @(Get-Content "$scratch\staging.out" | Where-Object { $_.Contains('[safe mode] DM') }).Count
Check 'safe mode logged instead of sending' ($logged -ge 1) "logged=$logged"
Check 'internal notify needs the key' ((Req POST '/internal/notify' @{ mode = 'online' } @{ 'x-settings-key' = 'wrong' }).Status -eq 403) '-'

# safe-mode refusals: nothing that starts/stops processes or reaches Discord
Check 'safe: bot start refused' ((Req POST '/api/bot/start' @{}).Status -eq 409) '-'
Check 'safe: autostart refused' ((Req PUT '/api/autostart' @{ enabled = $true }).Status -eq 409) '-'
Check 'safe: rotate tunnel refused' ((Req POST '/api/remote/rotate' @{}).Status -eq 409) '-'
$r = Req PUT '/api/remote' @{ enabled = $false }
Check 'remote off without confirmation asks first (428)' ($r.Status -eq 428 -and $r.Json.confirm[0].path -eq 'remote.enabled') $r.Status
$r = Req PUT '/api/remote' @{ enabled = $false; confirm = @('remote.enabled') }
Check 'safe: remote off only edits the copy' ($r.Status -eq 200 -and $r.Json.remote.status -eq 'off') $r.Status
$r = Req PUT '/api/remote' @{ enabled = $true; confirm = @('remote.enabled') }
Check 'safe: remote on does not start cloudflared' ($r.Status -eq 200) $r.Status
Start-Sleep -Seconds 2
$prodTunnelAfter = @(Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" | ForEach-Object ProcessId) -join ','
Check 'real tunnel untouched' ($prodTunnelBefore -eq $prodTunnelAfter) "before=$prodTunnelBefore after=$prodTunnelAfter"

# idle timeout: age every session by 4 days, restart staging, the old cookie must be dead
$oldCookie = $script:cookie
& "$scratch\staging.ps1" stop | Out-Null
$sf = "$root\.local\sessions.json"
$sessions = Get-Content $sf -Raw | ConvertFrom-Json
$fourDays = [DateTimeOffset]::UtcNow.AddDays(-4).ToUnixTimeMilliseconds()
foreach ($p in $sessions.PSObject.Properties) { $p.Value.lastSeen = $fourDays }
[IO.File]::WriteAllText($sf, ($sessions | ConvertTo-Json -Depth 5), (New-Object Text.UTF8Encoding $false))
& "$scratch\staging.ps1" start | Out-Null
$script:cookie = $oldCookie
Check 'idle session (4 days unused) rejected' ((Req GET '/api/me').Status -eq 401) '-'
Check 'idle session removed from store' (-not ((Get-Content $sf -Raw | ConvertFrom-Json).PSObject.Properties | Where-Object { $_.Value.lastSeen -eq $fourDays })) '-'
Check 'fresh login still works' ((Login) -eq 200) '-'
Check 'fresh session accepted' ((Req GET '/api/me').Status -eq 200) '-'
Check 'safe: tunnel still not started after restart' (((Req GET '/api/state').Json.remote.status) -ne 'on') '-'

$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
