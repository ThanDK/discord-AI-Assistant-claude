# Login with Discord on the safe-mode staging copy (tests\staging.ps1 start). Nothing reaches
# Discord's token endpoint: only the redirect to Discord and the refusals are checked. A dummy
# client secret is written into the staging copy only.
$tests = Split-Path $PSCommandPath
$root = Join-Path $tests 'staging'
$base = 'http://localhost:7979'
Add-Type -AssemblyName System.Net.Http
$h = New-Object System.Net.Http.HttpClientHandler; $h.AllowAutoRedirect = $false; $h.UseCookies = $false
$c = New-Object System.Net.Http.HttpClient($h)
function Get($url, $cookie) {
  $m = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Get, $url)
  if ($cookie) { [void]$m.Headers.TryAddWithoutValidation('Cookie', $cookie) }
  $r = $c.SendAsync($m).GetAwaiter().GetResult()
  $cookies = $null; [void]$r.Headers.TryGetValues('Set-Cookie', [ref]$cookies)
  [pscustomobject]@{ Status = [int]$r.StatusCode; Location = "$($r.Headers.Location)"; Cookies = @($cookies); Text = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult() }
}
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = $got }) }

$m = (Get "$base/auth/methods").Text | ConvertFrom-Json
Check 'no secret yet: Discord button hidden' (-not $m.discord) "discord=$($m.discord)"
[IO.File]::WriteAllText("$root\.local\discord-oauth-secret", 'dummy_secret_for_staging_only_0123456789', (New-Object Text.UTF8Encoding $false))
$m = (Get "$base/auth/methods").Text | ConvertFrom-Json
Check 'with secret: Discord button shown locally' ($m.discord -eq $true) "discord=$($m.discord)"

$r = Get "http://127.0.0.1:7979/auth/discord/start"
Check '127.0.0.1 is sent to localhost first (cookie host = callback host)' ($r.Status -eq 302 -and $r.Location -eq "$base/auth/discord/start") $r.Location
$r = Get "$base/auth/discord/start"
$u = [Uri]$r.Location
$q = [Web.HttpUtility]::ParseQueryString($u.Query)
Check 'redirects to Discord authorize' ($r.Status -eq 302 -and $u.Host -eq 'discord.com' -and $u.AbsolutePath -eq '/api/oauth2/authorize') "$($u.Host)$($u.AbsolutePath)"
Check 'PKCE S256 + state + identify only' ($q['code_challenge_method'] -eq 'S256' -and $q['code_challenge'].Length -ge 43 -and $q['state'].Length -ge 20 -and $q['scope'] -eq 'identify') "scope=$($q['scope'])"
Check 'redirect_uri is the registered localhost callback' ($q['redirect_uri'] -eq "$base/auth/discord/callback") $q['redirect_uri']
$tx = ($r.Cookies | Where-Object { $_ -like 'oauth_tx=*' } | Select-Object -First 1)
Check 'tx cookie HttpOnly, SameSite=Lax, scoped, short' ($tx -match 'HttpOnly' -and $tx -match 'SameSite=Lax' -and $tx -match 'Path=/auth/discord' -and $tx -match 'Max-Age=600') ($tx -replace 'oauth_tx=[^;]+', 'oauth_tx=***')
$txCookie = ($tx -split ';')[0]

$r = Get "$base/auth/discord/callback?code=x&state=wrong&iss=https%3A%2F%2Fdiscord.com" $txCookie
Check 'wrong state refused, no session' ($r.Status -eq 302 -and $r.Location -like '*login=failed' -and -not ($r.Cookies -match '^sid=')) $r.Location
$r = Get "$base/auth/discord/callback?code=x&state=$($q['state'])&iss=https%3A%2F%2Fdiscord.com" $txCookie
Check 'transaction is single use (replay refused)' ($r.Status -eq 302 -and $r.Location -like '*login=failed' -and -not ($r.Cookies -match '^sid=')) $r.Location
$r = Get "$base/auth/discord/callback?code=x&state=y"
Check 'callback without tx cookie refused' ($r.Status -eq 302 -and $r.Location -like '*login=failed') $r.Location
$r2 = Get "$base/auth/discord/start"; $q2 = [Web.HttpUtility]::ParseQueryString(([Uri]$r2.Location).Query); $tx2 = (($r2.Cookies | Where-Object { $_ -like 'oauth_tx=*' }) -split ';')[0]
$r = Get "$base/auth/discord/callback?code=x&state=$($q2['state'])&iss=https%3A%2F%2Fevil.example" $tx2
Check 'wrong issuer (mix-up) refused before any token request' ($r.Status -eq 302 -and $r.Location -like '*login=failed') $r.Location

Remove-Item "$root\.local\discord-oauth-secret" -ErrorAction SilentlyContinue
$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
