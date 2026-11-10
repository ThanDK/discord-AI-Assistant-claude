# Deploy HEAD to the production settings app once (a release copy, ROADMAP 1.1: run it with nothing
# uncommitted that should ship) and prove nothing reached Discord and every public door
# that was open survived: the Cloudflare tunnel (same process, same URL) when remote access is on,
# and the Tailscale Funnel door (https://<pc>.<tailnet>.ts.net -> public listener) when it is on.
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
$s = Split-Path $PSCommandPath
$p = Split-Path $s
function Tunnels { @(Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" | ForEach-Object ProcessId) -join ',' }
function LastDm($id) { (& bun "$s\dm-peek.ts" $id 1 | Select-Object -Last 1) }
function ReadIf($f) { if (Test-Path $f) { [IO.File]::ReadAllText($f) } else { $null } }
function FunnelStatus { (& "$p\discord-bot.ps1" funnel-status | Out-String) | ConvertFrom-Json }
$cfg = Get-Content "$p\bot.config.json" -Raw -Encoding UTF8 | ConvertFrom-Json
$owners = @($cfg.owners)
$remoteOn = $cfg.remoteAccess -eq $true
$funnel = FunnelStatus
$funnelOn = $funnel.public -eq $true -and $funnel.ours -eq $true
$before = @{ tunnels = Tunnels; notified = ReadIf "$p\.local\tunnel-notified.json"; record = ReadIf "$p\.local\tunnel.json"; funnel = $funnel | ConvertTo-Json -Compress }
$dmBefore = @{}; foreach ($o in $owners) { $dmBefore[$o] = LastDm $o }
$url = if ($before.notified) { ($before.notified | ConvertFrom-Json).url } else { $null }

# deploy (ROADMAP 1.1): HEAD becomes a release copy in %USERPROFILE%\DiscordBotReleases and the app
# restarts from it, under its supervisor. It never starts the bot (boot would, when autoStartBot is
# on, and DM the owners). A copy that does not come up is rolled back and deploy fails; the checks
# below then run against the copy it went back to.
$head = "$(& git -C $p rev-parse HEAD)".Trim()
$deployed = $true
try { & "$p\discord-bot.ps1" deploy } catch { $deployed = $false; Write-Host "deploy failed: $_" -ForegroundColor Red }

Add-Type -AssemblyName System.Net.Http
$client = New-Object System.Net.Http.HttpClient((New-Object System.Net.Http.HttpClientHandler -Property @{ UseCookies = $false }))
function Send($method, $uri, $body, $cookie) {
  $m = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::new($method), $uri)
  [void]$m.Headers.TryAddWithoutValidation('x-requested-with', 'settings-app'); [void]$m.Headers.TryAddWithoutValidation('Origin', 'http://127.0.0.1:7878')
  if ($cookie) { [void]$m.Headers.TryAddWithoutValidation('Cookie', $cookie) }
  if ($body) { $m.Content = New-Object System.Net.Http.StringContent($body, [Text.Encoding]::UTF8, 'application/json') }
  $client.SendAsync($m).GetAwaiter().GetResult()
}
$health = Send GET 'http://127.0.0.1:7878/health' $null $null
$key = (Get-Content "$p\.local\settings.key" -Raw).Trim()
$login = Send POST 'http://127.0.0.1:7878/auth/key' (@{ key = $key } | ConvertTo-Json -Compress) $null
$cookie = (($login.Headers.GetValues('Set-Cookie') | Select-Object -First 1) -split ';')[0]
$remote = $null
for ($i = 0; $i -lt 20; $i++) {
  $remote = ((Send GET 'http://127.0.0.1:7878/api/state' $null $cookie).Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json).remote
  if (-not $remoteOn -or $remote.status -eq 'on') { break }
  Start-Sleep -Seconds 2
}
[void](Send POST 'http://127.0.0.1:7878/auth/logout' '{}' $cookie)
$checks = [ordered]@{ 'app answers on this PC' = [int]$health.StatusCode -eq 200 -and $health.Headers.Contains('Content-Security-Policy') }
if ($remoteOn) {
  $public = Send GET "$url/health" $null $null
  $checks['same cloudflared process'] = (Tunnels) -eq $before.tunnels
  $checks['app adopted it (status on)'] = $remote.status -eq 'on'
  $checks['same URL'] = $remote.url -eq $url
  $checks['public URL answers'] = ([int]$public.StatusCode -eq 200) -and ($public.Headers.Contains('Strict-Transport-Security'))
} else {
  $checks['remote access off: no cloudflared started'] = (Tunnels) -eq $before.tunnels
  $checks['remote access off: status off'] = $remote.status -eq 'off'
}
if ($funnelOn) {
  $door = Send GET "https://$($funnel.dnsName)/health" $null $null
  $checks['Funnel door answers (https -> public listener)'] = ([int]$door.StatusCode -eq 200) -and ($door.Headers.Contains('Strict-Transport-Security'))
  $checks['Funnel config untouched'] = ((FunnelStatus) | ConvertTo-Json -Compress) -eq $before.funnel
}
Start-Sleep -Seconds 5  # give a (wrong) DM time to land before looking
$dmSame = $true; foreach ($o in $owners) { if ((LastDm $o) -ne $dmBefore[$o]) { $dmSame = $false } }
$checks['no new DM to any owner'] = $dmSame
# The app's own log (ROADMAP 1.1): the running app wrote its start, and its stdout/stderr are captured.
# The socket that listens, not a connection the app before this one left behind: a page that was open
# during the deploy keeps one for a while, and the two checks below then named the old process
# (2026-11-10 13:23). Some Windows builds report Bun's listening socket with state 0, so a remote
# port of 0, which only a listener has, counts too; with neither, the first socket as before.
$sockets = @(Get-NetTCPConnection -LocalPort 7878 -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -gt 0 })
$listening = @($sockets | Where-Object { "$($_.State)" -eq 'Listen' -or $_.RemotePort -eq 0 })
$listener = @($(if ($listening.Count) { $listening } else { $sockets }) | ForEach-Object OwningProcess)[0]
$today = Join-Path $p ('logs\app-' + [DateTime]::UtcNow.ToString('yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture) + '.jsonl')
$started = if (Test-Path $today) { @([IO.File]::ReadAllLines($today) | ForEach-Object { try { $_ | ConvertFrom-Json } catch {} } | Where-Object { $_.event -eq 'app.start' }) | Select-Object -Last 1 } else { $null }
$checks['devlog: app.start of the running app'] = $null -ne $started -and [int]$started.pid -eq [int]$listener
$running = Get-CimInstance Win32_Process -Filter "ProcessId=$([int]$listener)" -ErrorAction SilentlyContinue
$copy = Join-Path $env:USERPROFILE ('DiscordBotReleases\' + $head.Substring(0, 12) + '\settings-app\server.ts')
$checks['deploy: HEAD runs from its release copy'] = $deployed -and "$($running.CommandLine)".IndexOf($copy, [StringComparison]::OrdinalIgnoreCase) -ge 0
$supPid = try { [int]([IO.File]::ReadAllText("$p\.local\supervisor.json") | ConvertFrom-Json).pid } catch { 0 }
$checks['deploy: the supervisor runs'] = $supPid -gt 0 -and "$((Get-CimInstance Win32_Process -Filter "ProcessId=$supPid" -ErrorAction SilentlyContinue).CommandLine)" -match ' supervise\s*$'
$checks['devlog: stdout/stderr captured to logs\'] = (Test-Path "$p\logs\app-stdout.log") -and (Test-Path "$p\logs\app-stderr.log")
$checks['notified file untouched'] = (ReadIf "$p\.local\tunnel-notified.json") -eq $before.notified
$checks['tunnel record untouched'] = (ReadIf "$p\.local\tunnel.json") -eq $before.record
[pscustomobject]$checks | Format-List
"cloudflared pid(s): '$(Tunnels)' | remote access: $remoteOn | Funnel: $funnelOn"
