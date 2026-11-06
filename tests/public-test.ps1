# Black-box tests of the settings app through its public tunnel URL.
# Uses no real credentials and never names a real owner, so nothing is sent to Discord.
param([Parameter(Mandatory)][string]$Base)

Add-Type -AssemblyName System.Net.Http
$handler = New-Object System.Net.Http.HttpClientHandler
$handler.AllowAutoRedirect = $false
$handler.UseCookies = $false
$client = New-Object System.Net.Http.HttpClient($handler)
$client.Timeout = [TimeSpan]::FromSeconds(30)
$origin = $Base.TrimEnd('/')

function Req($method, $path, $body = $null, $headers = @{}) {
  $msg = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::new($method), "$origin$path")
  foreach ($h in $headers.GetEnumerator()) { [void]$msg.Headers.TryAddWithoutValidation($h.Key, $h.Value) }
  if ($null -ne $body) { $msg.Content = New-Object System.Net.Http.StringContent($body, [Text.Encoding]::UTF8, 'application/json') }
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $res = $client.SendAsync($msg).GetAwaiter().GetResult()
  $sw.Stop()
  $text = $res.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  $hdr = @{}
  foreach ($h in $res.Headers) { $hdr[$h.Key] = ($h.Value -join ', ') }
  foreach ($h in $res.Content.Headers) { $hdr[$h.Key] = ($h.Value -join ', ') }
  [pscustomobject]@{ Status = [int]$res.StatusCode; Body = $text; Headers = $hdr; Ms = $sw.ElapsedMilliseconds }
}

$app = @{ 'x-requested-with' = 'settings-app'; 'Origin' = $origin }
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $want, $r, $note = '') {
  $ok = if ($want -is [scriptblock]) { & $want $r } else { $r.Status -eq $want }
  $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = "$($r.Status)$(if ($note) { " · $note" })"; Ms = $r.Ms })
}

$r = Req GET '/health';                      Check 'health over HTTPS' { param($x) $x.Status -eq 200 -and $x.Body -eq 'ok' } $r
$r = Req GET '/';                            Check 'app page served' { param($x) $x.Status -eq 200 -and $x.Body -match 'app-root' } $r
$h = $r.Headers
Check 'CSP blocks inline/foreign scripts' { param($x) $h['Content-Security-Policy'] -match "script-src 'self'" -and $h['Content-Security-Policy'] -match "frame-ancestors 'none'" } $r
Check 'clickjacking + sniffing headers' { param($x) $h['X-Frame-Options'] -eq 'DENY' -and $h['X-Content-Type-Options'] -eq 'nosniff' -and $h['Referrer-Policy'] -eq 'no-referrer' } $r
Check 'no caching of app responses' { param($x) $h['Cache-Control'] -match 'no-store' } $r
Check 'HSTS on the public origin' { param($x) [bool]$h['Strict-Transport-Security'] } $r $(if ($h['Strict-Transport-Security']) { $h['Strict-Transport-Security'] } else { 'header missing' })

$r = Req GET '/api/state';                   Check 'state needs login' 401 $r
$r = Req GET '/api/status';                  Check 'status needs login' 401 $r
$r = Req PUT '/api/config' '{"model":"haiku"}' $app; Check 'mutation needs login' 401 $r
$r = Req POST '/auth/key' '{"key":"0000"}' $app
# PS 5.1 reads this file as ANSI, so build the Thai text ("เฉพาะบนคอม") from code points.
$localOnly = -join [char[]](0x0E40, 0x0E09, 0x0E1E, 0x0E32, 0x0E30, 0x0E1A, 0x0E19, 0x0E04, 0x0E2D, 0x0E21)
Check 'local key refused from internet (before key check)' { param($x) $x.Status -eq 403 -and $x.Body.Contains($localOnly) } $r
$r = Req POST '/auth/dm' '{"who":"no-such-owner-test"}'
Check 'login request without app header (CSRF)' 403 $r
$r = Req POST '/auth/dm' '{"who":"no-such-owner-test"}' @{ 'x-requested-with' = 'settings-app'; 'Origin' = 'https://evil.example' }
Check 'login request from foreign Origin' 403 $r
$r = Req POST '/auth/dm' '{"who":"no-such-owner-test"}' $app
Check 'unknown name gets the generic answer (no enumeration)' { param($x) $x.Status -eq 200 -and $x.Body -eq '{"ok":true}' } $r
$r = Req POST '/auth/dm' '{"who":""}' $app;  Check 'empty name rejected' 400 $r
$r = Req GET '/auth/link?t=bogus-token'
Check 'login link GET only serves the page' { param($x) $x.Status -eq 200 -and -not $x.Headers['Set-Cookie'] } $r
$r = Req POST '/auth/link' '{"t":"bogus-token"}' $app;  Check 'forged link token' 410 $r
$r = Req POST '/auth/link' '{"t":"bogus-token"}' ($app + @{ 'User-Agent' = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)' })
Check 'link preview bots cannot sign in' 403 $r
$r = Req POST '/internal/notify' '{"mode":"online"}' @{ 'x-settings-key' = '0000' }
Check 'internal notify unreachable from internet' 403 $r
$r = Req GET '/api/state' $null @{ Cookie = 'sid=forged-session-token' }
Check 'forged session cookie' 401 $r
# Cloudflare's edge may reject the encoded traversal itself (400) before it reaches the app (404).
$r = Req GET '/..%2f..%2fbot.config.json';   Check 'path traversal' { param($x) $x.Status -in 400, 404 -and $x.Body -notmatch 'clientId' } $r
$r = Req GET '/.local/settings.key';         Check 'secret files not served' 404 $r
$js = [regex]::Match((Req GET '/app/').Body, 'main-[A-Za-z0-9_-]+\.js').Value
$r = Req GET "/app/$js";                     Check 'static JS served with right type' { param($x) $x.Status -eq 200 -and $x.Headers['Content-Type'] -match 'javascript' } $r

$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
