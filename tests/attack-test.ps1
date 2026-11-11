# An attack run on the doors of the settings app, against the safe-mode staging copy only
# (tests\staging.ps1 setup, then start): its app on 7979 and its public listener on 7980. Every
# request here is one that must be refused. Nothing reaches Discord, the real app or the real bot.
# The owner asked for it on 2026-11-10 ("try to break in, to be sure").
#   The routes are read from the code, so a route added later is attacked too.
$tests = Split-Path $PSCommandPath
$repo = Split-Path $tests
$root = Join-Path $tests 'staging'
$local = 'http://127.0.0.1:7979'
$pub = 'http://127.0.0.1:7980'
$fake = 'test-pc.tailnet-test.ts.net'
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
Add-Type -AssemblyName System.Net.Http
$h = New-Object System.Net.Http.HttpClientHandler; $h.AllowAutoRedirect = $false; $h.UseCookies = $false
$c = New-Object System.Net.Http.HttpClient($h)
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = "$got" }) }

# One request. $headers: a hashtable; Host goes where .NET wants it. $body: an object (sent as JSON), a
# string (sent as it is), or nothing.
function Send($method, $url, [hashtable]$headers = @{}, $body = $null) {
  $m = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod $method), $url)
  foreach ($e in $headers.GetEnumerator()) { if ($e.Key -eq 'Host') { $m.Headers.Host = $e.Value } else { [void]$m.Headers.TryAddWithoutValidation($e.Key, "$($e.Value)") } }
  if ($null -ne $body) { $m.Content = New-Object System.Net.Http.StringContent($(if ($body -is [string]) { $body } else { $body | ConvertTo-Json -Compress -Depth 6 }), [Text.Encoding]::UTF8, 'application/json') }
  $r = $c.SendAsync($m).GetAwaiter().GetResult()
  $cookies = $null; [void]$r.Headers.TryGetValues('Set-Cookie', [ref]$cookies)
  $hdr = @{}; foreach ($x in $r.Headers) { $hdr[$x.Key] = ($x.Value -join ', ') }
  [pscustomobject]@{ Status = [int]$r.StatusCode; Location = "$($r.Headers.Location)"; Cookies = @($cookies); Headers = $hdr; Text = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult() }
}
# A path exactly as typed: curl with --path-as-is, because .NET tidies "../" away before sending.
function Raw($url, [string[]]$extra = @()) {
  $out = [IO.Path]::GetTempFileName()
  try {
    # With "-D -" the answer's headers come first on stdout; the status curl prints is always the last line.
    $lines = @(& $curl -s -m 10 --path-as-is -o $out -w '\n%{http_code}' @extra $url 2>$null)
    [pscustomobject]@{ Status = [int]("$($lines[-1])".Trim()); Text = (($lines | Select-Object -SkipLast 1) -join "`n") + "`n" + [IO.File]::ReadAllText($out) }
  } finally { Remove-Item -LiteralPath $out -Force -ErrorAction SilentlyContinue }
}
$app = @{ 'x-requested-with' = 'settings-app'; 'Origin' = $local }
function With([hashtable]$more) { $x = @{}; foreach ($e in $app.GetEnumerator()) { $x[$e.Key] = $e.Value }; foreach ($e in $more.GetEnumerator()) { $x[$e.Key] = $e.Value }; $x }

# Every owner route, from the code: api('METHOD', 'path'.
$routes = @()
$routeFiles = @('settings-app\server.ts', 'settings-app\lib\roles\routes.ts') + @(Get-ChildItem (Join-Path $repo 'settings-app\routes') -Filter '*.ts' | ForEach-Object { "settings-app\routes\$($_.Name)" })
foreach ($f in $routeFiles) {
  foreach ($m in [regex]::Matches([IO.File]::ReadAllText((Join-Path $repo $f)), "(?m)^\s*api\('(GET|PUT|PATCH|POST|DELETE)', '([^']+)'")) {
    $routes += [pscustomobject]@{ Method = $m.Groups[1].Value; Path = '/api/' + ($m.Groups[2].Value -replace ':id', '100000000000000001') }
  }
}
Check 'the routes were found in the code' ($routes.Count -ge 50) $routes.Count
$writes = @($routes | Where-Object Method -ne 'GET')

$key = [IO.File]::ReadAllText("$root\.local\settings.key").Trim()

# ---- 1. nobody signed in ----
$bad = @($routes | Where-Object { (Send $_.Method "$local$($_.Path)" $app $(if ($_.Method -ne 'GET') { @{} })).Status -ne 401 })
Check "not signed in: every one of the $($routes.Count) owner routes answers 401" ($bad.Count -eq 0) (($bad | ForEach-Object { "$($_.Method) $($_.Path)" }) -join '; ')
foreach ($forged in 'sid=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'sid=', 'sid=../../x', 'sid=null', ("sid=" + ('a' * 5000))) {
  $r = Send GET "$local/api/state" (With @{ Cookie = $forged })
  Check "a made-up session cookie is nobody ($($forged.Substring(0, [Math]::Min(14, $forged.Length))))" ($r.Status -eq 401) $r.Status
}

# ---- 2. signed in on this PC, then a page from another site tries to act ----
$r = Send POST "$local/auth/key" $app @{ key = $key }
$sid = (($r.Cookies | Where-Object { $_ -like 'sid=*' } | Select-Object -First 1) -split ';')[0]
Check 'sign in to staging with its key' ($r.Status -eq 200 -and $sid) $r.Status
$me = @{ Cookie = $sid }
foreach ($case in @(
    @{ name = 'without the app''s own header'; headers = @{ Cookie = $sid; Origin = $local } },
    @{ name = 'from another site'; headers = @{ Cookie = $sid; 'x-requested-with' = 'settings-app'; Origin = 'https://evil.example' } },
    @{ name = 'with no Origin'; headers = @{ Cookie = $sid; 'x-requested-with' = 'settings-app' } },
    @{ name = 'from a look-alike address'; headers = @{ Cookie = $sid; 'x-requested-with' = 'settings-app'; Origin = "$local.evil.example" } },
    @{ name = 'with Origin null'; headers = @{ Cookie = $sid; 'x-requested-with' = 'settings-app'; Origin = 'null' } })) {
  $bad = @($writes | Where-Object { (Send $_.Method "$local$($_.Path)" $case.headers @{}).Status -ne 403 })
  Check "a change $($case.name): every one of the $($writes.Count) routes that change something answers 403" ($bad.Count -eq 0) (($bad | ForEach-Object { "$($_.Method) $($_.Path)" }) -join '; ')
}
$r = Send OPTIONS "$local/api/state" @{ Origin = 'https://evil.example'; 'Access-Control-Request-Method' = 'PUT'; 'Access-Control-Request-Headers' = 'x-requested-with' }
Check 'no other site is ever told it may call the app (no CORS answer)' (-not $r.Headers.ContainsKey('Access-Control-Allow-Origin')) "$($r.Status)"

# ---- 3. this PC's key and session, used as if from the internet ----
$r = Send GET "$local/api/state" (With @{ Cookie = $sid; 'cf-connecting-ip' = '203.0.113.9' })
Check 'the key''s session is nobody when the request came through the tunnel' ($r.Status -eq 401) $r.Status
$r = Send POST "$local/auth/key" (With @{ 'cf-ray' = 'x' }) @{ key = $key }
Check 'the right key through the tunnel is refused' ($r.Status -eq 403) $r.Status
$r = Send POST "$local/internal/shutdown" (With @{ 'x-settings-key' = $key; 'cf-connecting-ip' = '203.0.113.9' }) @{}
Check 'the shutdown call through the tunnel is refused, right key or not' ($r.Status -eq 403) $r.Status
$r = Send POST "$local/internal/shutdown" $app @{}
Check 'the shutdown call without the key is refused' ($r.Status -eq 403) $r.Status
$r = Send POST "$local/internal/notify" (With @{ 'x-settings-key' = 'wrong' }) @{ mode = 'online' }
Check 'the notice call with a wrong key is refused' ($r.Status -eq 403) $r.Status
Check 'the app is still up after those' ((Send GET "$local/health").Status -eq 200) ''

# ---- 4. the name the request asks for ----
foreach ($name in 'evil.example', '127.0.0.1:7878', '127.0.0.1.evil.example:7979', 'localhost', $fake) {
  $r = Send GET "$local/health" @{ Host = $name }
  Check "a request for the host $name is refused" ($r.Status -eq 421) $r.Status
}

# ---- 5. paths that try to climb out of the pages ----
foreach ($p in '/app/../.local/settings.key', '/app/..%2f.local%2fsettings.key', '/app/%2e%2e/%2e%2e/bot.config.json', '/app/..\..\bot.config.json', '/app/....//....//bot.config.json',
  '/app/..%5c..%5cbot.config.json', '/app/%252e%252e/bot.config.json', '/app/media/../../.local/settings.key', '/api/../.local/settings.key', '/.local/settings.key', '/bot.config.json',
  '/app/main.js/../../../.local/settings.key', '/app/.%00./bot.config.json') {
  $r = Raw "$local$p"
  Check "the path $p gives no file from outside the pages" ($r.Text -notmatch [regex]::Escape($key) -and $r.Text -notmatch '"owners"\s*:' -and ($r.Status -ne 200 -or $r.Text -match '<app-root')) $r.Status
}
foreach ($p in '//evil.example/', '/app//evil.example', '/auth/link?t=x&next=https://evil.example', '/\evil.example/') {
  $r = Raw "$local$p" @('-D', '-')
  # Answered at all (a status), and no Location that names another site.
  Check "the address $p never sends the browser to another site" ($r.Status -ge 200 -and $r.Text -notmatch '(?im)^location:\s*(https?:)?[/\\]{2}(?!127\.0\.0\.1:7979)') "$($r.Status) $(([regex]::Match($r.Text, '(?im)^location:.*$')).Value.Trim())"
}

# ---- 6. bodies ----
$r = Send PATCH "$local/api/settings" (With $me) '{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}}}'
Check 'a body that tries to change every object''s shape is refused' ($r.Status -ge 400 -and $r.Status -lt 500) $r.Status
$r = Send GET "$local/api/settings" (With $me)
Check 'and nothing was changed by it' ($r.Status -eq 200 -and $r.Text -notmatch 'polluted') $r.Status
$r = Send PATCH "$local/api/settings" (With $me) ('{"x":"' + ('a' * 70000) + '"}')
Check 'a body over the size limit is refused' ($r.Status -eq 413) $r.Status
foreach ($b in '[]', '"x"', '{', 'null', '123') {
  $r = Send PATCH "$local/api/settings" (With $me) $b
  Check "a body that is no object is refused ($b)" ($r.Status -eq 400) $r.Status
}
foreach ($case in @(
    @{ m = 'PUT'; p = '/api/users/abc'; b = @{ role = 'viewer' }; want = 400 }, @{ m = 'PUT'; p = '/api/users/__proto__'; b = @{ role = 'viewer' }; want = 400 },
    @{ m = 'PUT'; p = '/api/notify/100000000000000009'; b = @{ online = $false }; want = 404 }, @{ m = 'PUT'; p = '/api/notify/__proto__'; b = @{ online = $false }; want = 400 },
    @{ m = 'POST'; p = '/api/roles/check'; b = @{ userId = 'abc'; action = 'read'; target = 'x' }; want = 400 },
    @{ m = 'POST'; p = '/api/roles/check'; b = @{ userId = '100000000000000001'; action = 'tool'; target = '../../x' }; want = 400 },
    @{ m = 'POST'; p = '/api/roles/check'; b = @{ userId = '100000000000000001'; action = 'run'; target = 'x' }; want = 400 },
    @{ m = 'POST'; p = '/api/roles/check'; b = @{ userId = '100000000000000001'; action = 'read'; target = "a`nb" }; want = 400 },
    @{ m = 'PUT'; p = '/api/roles/__proto__'; b = @{ label = 'x' }; want = 400 }, @{ m = 'PUT'; p = '/api/roles/Admin'; b = @{ label = 'x' }; want = 400 },
    @{ m = 'PUT'; p = '/api/channels/abc'; b = @{ everyone = $true }; want = 400 }, @{ m = 'POST'; p = '/api/pairing/constructor/approve'; b = @{}; want = 404 })) {
  $r = Send $case.m "$local$($case.p)" (With $me) $case.b
  Check "a made-up name or id is refused: $($case.m) $($case.p)" ($r.Status -eq $case.want -or ($r.Status -ge 400 -and $r.Status -lt 500 -and $case.want -ge 400)) $r.Status
}

# ---- 7. the public door (Tailscale Funnel's listener) ----
[IO.File]::WriteAllText("$root\.local\discord-oauth-secret", 'staging-dummy-secret')
$r = Send PUT "$local/api/oauth" (With $me) @{ baseUrl = "https://$fake"; confirm = @('remote.oauthBaseUrl') }
Check 'give staging a made-up public address' ($r.Status -eq 200) $r.Status
$door = @{ Host = $fake; 'x-requested-with' = 'settings-app'; Origin = "https://$fake" }
function Door([hashtable]$more) { $x = @{}; foreach ($e in $door.GetEnumerator()) { $x[$e.Key] = $e.Value }; foreach ($e in $more.GetEnumerator()) { $x[$e.Key] = $e.Value }; $x }
Check 'the public door answers its own name' ((Send GET "$pub/health" @{ Host = $fake }).Status -eq 200) ''
$bad = @($routes | Where-Object { (Send $_.Method "$pub$($_.Path)" $door $(if ($_.Method -ne 'GET') { @{} })).Status -ne 401 })
Check "public door, not signed in: every one of the $($routes.Count) owner routes answers 401" ($bad.Count -eq 0) (($bad | ForEach-Object { "$($_.Method) $($_.Path)" }) -join '; ')
$bad = @($routes | Where-Object { (Send $_.Method "$pub$($_.Path)" (Door @{ Cookie = $sid }) $(if ($_.Method -ne 'GET') { @{} })).Status -ne 401 })
Check "public door, with this PC's own session: every route still answers 401" ($bad.Count -eq 0) (($bad | ForEach-Object { "$($_.Method) $($_.Path)" }) -join '; ')
$r = Send POST "$pub/auth/key" $door @{ key = $key }
Check 'public door: the right key is refused' ($r.Status -eq 403 -and -not ($r.Cookies | Where-Object { $_ -like 'sid=*' })) $r.Status
$r = Send POST "$pub/auth/dm" $door @{ who = 'someone' }
Check 'public door: nobody can ask for a login link by DM' ($r.Status -eq 403) $r.Status
$r = Send POST "$pub/auth/link" $door @{ t = 'x' }
Check 'public door: a login link cannot be spent' ($r.Status -eq 403) $r.Status
$r = Send POST "$pub/internal/shutdown" (Door @{ 'x-settings-key' = $key }) @{}
Check 'public door: the shutdown call is refused, right key or not' ($r.Status -eq 403) $r.Status
$r = Send POST "$pub/internal/notify" (Door @{ 'x-settings-key' = $key }) @{ mode = 'online' }
Check 'public door: the notice call is refused, right key or not' ($r.Status -eq 403) $r.Status
foreach ($name in '127.0.0.1:7980', 'localhost:7979', '127.0.0.1:7979', 'evil.example', "$fake.evil.example") {
  $r = Send GET "$pub/health" @{ Host = $name }
  Check "public door: a request for the host $name is refused" ($r.Status -eq 421) $r.Status
}
foreach ($p in '/app/../.local/settings.key', '/app/..%2f..%2fbot.config.json', '/.local/settings.key') {
  $r = Raw "$pub$p" @('-H', "Host: $fake")
  Check "public door: the path $p gives no file from outside the pages" ($r.Text -notmatch [regex]::Escape($key) -and $r.Text -notmatch '"owners"\s*:') $r.Status
}
Check 'the app is still up after the public door was tried' ((Send GET "$local/health").Status -eq 200) ''
Remove-Item "$root\.local\discord-oauth-secret" -ErrorAction SilentlyContinue
$r = Send PUT "$local/api/oauth" (With $me) @{ baseUrl = ''; confirm = @('remote.oauthBaseUrl') }
Check 'clean up the made-up public address' ($r.Status -eq 200) $r.Status

# ---- 8. guessing the key (last: it uses up this address's tries for ten minutes) ----
$codes = 1..30 | ForEach-Object { (Send POST "$local/auth/key" $app @{ key = ('0' * 48) }).Status }
Check 'guessing the key is cut off' (($codes -contains 429) -and -not ($codes -contains 200)) (($codes | Group-Object | ForEach-Object { "$($_.Name)x$($_.Count)" }) -join ' ')

$results | Where-Object Result -eq 'FAIL' | Format-Table -AutoSize -Wrap | Out-String -Width 220
$results | Format-Table -AutoSize | Out-String -Width 220
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
exit $(if (@($results | Where-Object Result -eq 'FAIL').Count) { 1 } else { 0 })
