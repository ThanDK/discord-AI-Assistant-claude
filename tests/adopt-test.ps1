# Adoption test on safe-mode staging: given production's tunnel record and "already notified" file,
# a freshly started app must adopt the running tunnel (same URL) and must not try to DM anyone.
$s = Split-Path $PSCommandPath
$prod = Join-Path (Split-Path $s) '.local'
& "$s\staging.ps1" setup | Out-Null
New-Item -ItemType Directory -Force "$s\staging\.local" | Out-Null
Copy-Item "$prod\tunnel.json", "$prod\tunnel-notified.json" "$s\staging\.local\"
$notifiedBefore = Get-Content "$s\staging\.local\tunnel-notified.json" -Raw
$prodUrl = (Get-Content "$prod\tunnel-notified.json" -Raw | ConvertFrom-Json).url
& "$s\staging.ps1" start

Add-Type -AssemblyName System.Net.Http
$client = New-Object System.Net.Http.HttpClient((New-Object System.Net.Http.HttpClientHandler -Property @{ UseCookies = $false }))
function Send($method, $path, $body, $cookie) {
  $m = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::new($method), "http://127.0.0.1:7979$path")
  [void]$m.Headers.TryAddWithoutValidation('x-requested-with', 'settings-app'); [void]$m.Headers.TryAddWithoutValidation('Origin', 'http://127.0.0.1:7979')
  if ($cookie) { [void]$m.Headers.TryAddWithoutValidation('Cookie', $cookie) }
  if ($body) { $m.Content = New-Object System.Net.Http.StringContent($body, [Text.Encoding]::UTF8, 'application/json') }
  $client.SendAsync($m).GetAwaiter().GetResult()
}
$key = (Get-Content "$s\staging\.local\settings.key" -Raw).Trim()
$login = Send POST '/auth/key' (@{ key = $key } | ConvertTo-Json -Compress) $null
$cookie = (($login.Headers.GetValues('Set-Cookie') | Select-Object -First 1) -split ';')[0]
$remote = $null
for ($i = 0; $i -lt 20; $i++) {
  $remote = ((Send GET '/api/state' $null $cookie).Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json).remote
  if ($remote.status -eq 'on') { break }
  Start-Sleep -Seconds 2
}
$out = @(Get-Content "$s\staging.out")
[pscustomobject]@{
  'adopted (status on)'        = $remote.status -eq 'on'
  'same URL as production'     = $remote.url -eq $prodUrl
  'no DM attempted'            = -not ($out | Where-Object { $_.Contains('[safe mode] DM') -or $_.Contains('public url') })
  'notified file untouched'    = (Get-Content "$s\staging\.local\tunnel-notified.json" -Raw) -eq $notifiedBefore
  'errors in staging.err'      = @(Get-Content "$s\staging.err").Count
  'status / url'               = "$($remote.status) / $($remote.url)"
} | Format-List
& "$s\staging.ps1" stop
