# Restart the production settings app once and prove the tunnel (and its URL) survived without a DM.
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
$s = Split-Path $PSCommandPath
$p = 'C:\Discord Project'
function Tunnels { @(Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" | ForEach-Object ProcessId) -join ',' }
function LastDm($id) { (& bun "$s\dm-peek.ts" $id 1 | Select-Object -Last 1) }
$owners = @((Get-Content "$p\bot.config.json" -Raw -Encoding UTF8 | ConvertFrom-Json).owners)
$before = @{ tunnels = Tunnels; notified = Get-Content "$p\.local\tunnel-notified.json" -Raw; record = Get-Content "$p\.local\tunnel.json" -Raw }
$dmBefore = @{}; foreach ($o in $owners) { $dmBefore[$o] = LastDm $o }
$url = ($before.notified | ConvertFrom-Json).url

& "$p\discord-bot.ps1" settings-stop
# settings-start, not boot: boot would also start the bot when autoStartBot is on (and DM owners).
& "$p\discord-bot.ps1" settings-start

Add-Type -AssemblyName System.Net.Http
$client = New-Object System.Net.Http.HttpClient((New-Object System.Net.Http.HttpClientHandler -Property @{ UseCookies = $false }))
function Send($method, $uri, $body, $cookie) {
  $m = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::new($method), $uri)
  [void]$m.Headers.TryAddWithoutValidation('x-requested-with', 'settings-app'); [void]$m.Headers.TryAddWithoutValidation('Origin', 'http://127.0.0.1:7878')
  if ($cookie) { [void]$m.Headers.TryAddWithoutValidation('Cookie', $cookie) }
  if ($body) { $m.Content = New-Object System.Net.Http.StringContent($body, [Text.Encoding]::UTF8, 'application/json') }
  $client.SendAsync($m).GetAwaiter().GetResult()
}
$key = (Get-Content "$p\.local\settings.key" -Raw).Trim()
$login = Send POST 'http://127.0.0.1:7878/auth/key' (@{ key = $key } | ConvertTo-Json -Compress) $null
$cookie = (($login.Headers.GetValues('Set-Cookie') | Select-Object -First 1) -split ';')[0]
$remote = $null
for ($i = 0; $i -lt 20; $i++) {
  $remote = ((Send GET 'http://127.0.0.1:7878/api/state' $null $cookie).Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json).remote
  if ($remote.status -eq 'on') { break }
  Start-Sleep -Seconds 2
}
[void](Send POST 'http://127.0.0.1:7878/auth/logout' '{}' $cookie)
$public = Send GET "$url/health" $null $null
Start-Sleep -Seconds 5  # give a (wrong) DM time to land before looking
$dmSame = $true; foreach ($o in $owners) { if ((LastDm $o) -ne $dmBefore[$o]) { $dmSame = $false } }

[pscustomobject]@{
  'same cloudflared process'   = (Tunnels) -eq $before.tunnels
  'app adopted it (status on)' = $remote.status -eq 'on'
  'same URL'                   = $remote.url -eq $url
  'public URL answers'         = ([int]$public.StatusCode -eq 200) -and ($public.Headers.Contains('Strict-Transport-Security'))
  'no new DM to either owner'  = $dmSame
  'notified file untouched'    = (Get-Content "$p\.local\tunnel-notified.json" -Raw) -eq $before.notified
  'tunnel record untouched'    = (Get-Content "$p\.local\tunnel.json" -Raw) -eq $before.record
  'cloudflared pid(s)'         = Tunnels
} | Format-List
