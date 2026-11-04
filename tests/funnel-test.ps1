# The public listener (Tailscale Funnel's target) on the safe-mode staging copy: staging app on
# 7979, its public listener on 7980. Nothing is exposed: tailscale is only asked for its status.
# A dummy client secret and a made-up ts.net address go into the staging copy only.
$tests = Split-Path $PSCommandPath
$root = Join-Path $tests 'staging'
$local = 'http://localhost:7979'
$pub = 'http://127.0.0.1:7980'
$fake = 'test-pc.tailnet-test.ts.net'
Add-Type -AssemblyName System.Net.Http
$h = New-Object System.Net.Http.HttpClientHandler; $h.AllowAutoRedirect = $false; $h.UseCookies = $false
$c = New-Object System.Net.Http.HttpClient($h)
function Send($method, $url, $hostName, $cookie, $body, $origin) {
  $m = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod $method), $url)
  if ($hostName) { $m.Headers.Host = $hostName }
  if ($cookie) { [void]$m.Headers.TryAddWithoutValidation('Cookie', $cookie) }
  if ($method -ne 'GET') {
    [void]$m.Headers.TryAddWithoutValidation('X-Requested-With', 'settings-app')
    if ($origin) { [void]$m.Headers.TryAddWithoutValidation('Origin', $origin) }
    $m.Content = New-Object System.Net.Http.StringContent(($(if ($body) { $body } else { @{} }) | ConvertTo-Json -Compress), [Text.Encoding]::UTF8, 'application/json')
  }
  $r = $c.SendAsync($m).GetAwaiter().GetResult()
  $cookies = $null; [void]$r.Headers.TryGetValues('Set-Cookie', [ref]$cookies)
  [pscustomobject]@{ Status = [int]$r.StatusCode; Location = "$($r.Headers.Location)"; Cookies = @($cookies); Text = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult() }
}
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = $got }) }

$r = Send GET "$pub/health" $fake
Check 'no public address saved: public listener answers nothing' ($r.Status -eq 421) $r.Status

$key = [IO.File]::ReadAllText("$root\.local\settings.key").Trim()
$r = Send POST "$local/auth/key" $null $null @{ key = $key } $local
$sid = (($r.Cookies | Where-Object { $_ -like 'sid=*' } | Select-Object -First 1) -split ';')[0]
Check 'local login on staging' ($r.Status -eq 200 -and $sid) $r.Status
$r = Send PUT "$local/api/oauth" $null $sid @{ baseUrl = "https://$fake" } $local
Check 'public address without confirmation asks first (428, audit R-12)' ($r.Status -eq 428 -and ($r.Text | ConvertFrom-Json).confirm[0].path -eq 'remote.oauthBaseUrl') $r.Status
$r = Send PUT "$local/api/oauth" $null $sid @{ baseUrl = "https://$fake"; confirm = @('remote.oauthBaseUrl') } $local
Check 'save the public address' ($r.Status -eq 200) $r.Status

$r = Send GET "$pub/health" $fake
Check 'public host answered' ($r.Status -eq 200) $r.Status
$r = Send GET "$pub/health" 'localhost:7979'
Check 'a local Host on the public port is refused' ($r.Status -eq 421) $r.Status
$r = Send GET "$pub/health" 'evil.example'
Check 'any other Host is refused' ($r.Status -eq 421) $r.Status
$m = (Send GET "$pub/auth/methods" $fake).Text | ConvertFrom-Json
Check 'public door offers no DM link' ($m.dm -eq $false) "dm=$($m.dm)"
$r = Send POST "$pub/auth/dm" $fake $null @{ who = 'someone' } "https://$fake"
Check 'public: DM link request refused' ($r.Status -eq 403) $r.Status
$r = Send POST "$pub/auth/key" $fake $null @{ key = $key } "https://$fake"
Check 'public: the right local key is still refused' ($r.Status -eq 403) $r.Status
$r = Send GET "$pub/api/state" $fake $sid
Check 'public: a local-key session is not accepted' ($r.Status -in 401, 403) $r.Status
$r = Send GET "$pub/api/state" $fake $null
Check 'public: no session, no state' ($r.Status -eq 401) $r.Status

[IO.File]::WriteAllText("$root\.local\discord-oauth-secret", 'dummy_secret_for_staging_only_0123456789', (New-Object Text.UTF8Encoding $false))
$m = (Send GET "$pub/auth/methods" $fake).Text | ConvertFrom-Json
Check 'with secret: Discord button on the public door' ($m.discord -eq $true) "discord=$($m.discord)"
$r = Send GET "$pub/auth/discord/start" $fake
$q = [Web.HttpUtility]::ParseQueryString(([Uri]$r.Location).Query)
Check 'public redirect_uri is the https ts.net callback' ($q['redirect_uri'] -eq "https://$fake/auth/discord/callback") $q['redirect_uri']
$tx = ($r.Cookies | Where-Object { $_ -like 'oauth_tx=*' } | Select-Object -First 1)
Check 'public tx cookie is Secure' ($tx -match '; Secure') ($tx -replace 'oauth_tx=[^;]+', 'oauth_tx=***')
Remove-Item "$root\.local\discord-oauth-secret" -ErrorAction SilentlyContinue

$f = (Send GET "$local/api/funnel" $null $sid).Text | ConvertFrom-Json
Check 'funnel status readable in safe mode' ($null -ne $f.installed) "installed=$($f.installed) public=$($f.public)"
$r = Send PUT "$local/api/funnel" $null $sid @{ enabled = $true } $local
Check 'funnel refused without a client secret' ($r.Status -eq 400) $r.Status

$r = Send PUT "$local/api/oauth" $null $sid @{ baseUrl = ''; confirm = @('remote.oauthBaseUrl') } $local
Check 'clean up the public address' ($r.Status -eq 200) $r.Status
$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
