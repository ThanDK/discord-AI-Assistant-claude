# The memory repository API (ROADMAP 2.2, ADR-003) on the safe-mode staging copy (tests\staging.ps1
# setup, then start). Safe mode maps owner/name to a bare repository in the staging data folder
# (tests\staging\test-remotes\<owner>\<name>.git), never GitHub. Checks: no answer without a
# signed-in owner, the status before and after "set up", the clone in the workspace in use, its
# credential helper and identity, the guard policy that names the clone's config hash, a second
# set up that changes nothing, and a folder that is not the clone left alone. Everything made here
# is removed again.
$tests = Split-Path $PSCommandPath
$root = Join-Path $tests 'staging'
$base = 'http://127.0.0.1:7979'
Add-Type -AssemblyName System.Net.Http
$h = New-Object System.Net.Http.HttpClientHandler; $h.AllowAutoRedirect = $false; $h.UseCookies = $false
$c = New-Object System.Net.Http.HttpClient($h)
$script:cookie = $null
function Send($method, $path, $body = $null) {
  $m = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod $method), "$base$path")
  [void]$m.Headers.TryAddWithoutValidation('x-requested-with', 'settings-app'); [void]$m.Headers.TryAddWithoutValidation('Origin', $base)
  if ($script:cookie) { [void]$m.Headers.TryAddWithoutValidation('Cookie', $script:cookie) }
  if ($null -ne $body) { $m.Content = New-Object System.Net.Http.StringContent(($body | ConvertTo-Json -Depth 10 -Compress), [Text.Encoding]::UTF8, 'application/json') }
  $r = $c.SendAsync($m).GetAwaiter().GetResult()
  $hdr = @{}; foreach ($x in $r.Headers) { $hdr[$x.Key] = ($x.Value -join ', ') }
  $text = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  $json = $null; try { $json = $text | ConvertFrom-Json } catch {}
  [pscustomobject]@{ Status = [int]$r.StatusCode; Json = $json; Text = $text; Headers = $hdr }
}
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = $got }) }
function Invoke-Git([string]$Dir) { $out = & git.exe -C $Dir @args 2>&1; if ($LASTEXITCODE -ne 0) { throw "git $($args -join ' '): $out" }; "$out" }
# .NET, not Get-FileHash: a Windows PowerShell started with Start-Process from PowerShell 7 keeps
# PowerShell 7's module path and cannot load Get-FileHash (HANDOFF section 9).
function Sha256([string]$File) {
  $sha = [Security.Cryptography.SHA256]::Create()
  try { ([BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($File))) -replace '-', '').ToLowerInvariant() } finally { $sha.Dispose() }
}

$remotes = Join-Path $root 'test-remotes'
$bare = Join-Path $remotes 'ThanDK\memory.git'
$work = Join-Path ([IO.Path]::GetTempPath()) ('memory-test-' + (Get-Random -Maximum 999999))
$clone = Join-Path $root 'bot\repos\memory'
$reposMade = -not (Test-Path -LiteralPath (Split-Path $clone))
$record = Join-Path $root '.local\workspaces\coordinator\memory.json'
$policyFile = Join-Path $root '.local\workspaces\coordinator\guard.json'
$policyBefore = $(if (Test-Path -LiteralPath $policyFile) { [IO.File]::ReadAllText($policyFile) } else { $null })
try {
  if (Test-Path -LiteralPath $clone) { throw "$clone exists already: remove it, then run this test again" }
  # A bare repository with one commit where safe mode points ThanDK/memory.
  [void][IO.Directory]::CreateDirectory($work)
  $null = Invoke-Git $work init -q -b main
  [IO.File]::WriteAllText((Join-Path $work 'README.md'), "# memory`n")
  $null = Invoke-Git $work add README.md
  $null = Invoke-Git $work -c user.name=test -c user.email=test@invalid commit -q -m first
  [void][IO.Directory]::CreateDirectory((Split-Path $bare))
  $null = Invoke-Git $root clone -q --bare $work $bare

  $r = Send GET '/api/memory'
  Check 'no answer without a signed-in owner' ($r.Status -eq 401 -or $r.Status -eq 403) $r.Status
  $key = [IO.File]::ReadAllText("$root\.local\settings.key").Trim()
  $r = Send POST '/auth/key' @{ key = $key }
  $script:cookie = (($r.Headers['Set-Cookie']) -split ';')[0]

  $r = Send GET '/api/memory'
  Check 'status before: not cloned, safe mode, no token used' ($r.Status -eq 200 -and $r.Json.repo -eq 'ThanDK/memory' -and -not $r.Json.cloned -and -not $r.Json.ready -and $r.Json.safe -eq $true -and $null -eq $r.Json.token) "$($r.Status) cloned=$($r.Json.cloned) ready=$($r.Json.ready)"

  $r = Send POST '/api/memory/setup'
  Check 'set up: cloned and ready' ($r.Status -eq 200 -and $r.Json.ready -eq $true -and $r.Json.workspace -eq 'coordinator') "$($r.Status) $($r.Json.error) ready=$($r.Json.ready)"
  Check 'the clone is in the workspace in use, with the repository content' (Test-Path -LiteralPath (Join-Path $clone 'README.md')) $clone
  $helpers = @(Invoke-Git $clone config --local --get-all credential.helper) -join '|'
  Check 'credential helpers: an empty one first, then the GH_TOKEN one' ($helpers -like '*GH_TOKEN*' -and (& git -C $clone config --local --get-all credential.helper | Select-Object -First 1) -eq '') $helpers
  Check 'its own git identity' ((Invoke-Git $clone config --local user.name).Trim() -eq 'Director') '-'
  $hash = Sha256 (Join-Path $clone '.git\config')
  $policy = [IO.File]::ReadAllText($policyFile) | ConvertFrom-Json
  Check 'the guard policy names the clone''s config hash' ($policy.memory.config -eq $hash) "$($policy.memory.config)"
  Check 'the record names the repository' ((([IO.File]::ReadAllText($record) | ConvertFrom-Json).repo) -eq 'ThanDK/memory') '-'

  $r = Send POST '/api/memory/setup'
  Check 'set up again: still ready, the config unchanged' ($r.Status -eq 200 -and $r.Json.ready -eq $true -and (Sha256 (Join-Path $clone '.git\config')) -eq $hash) $r.Status

  # A config changed behind the app's back is no longer the clone the guard trusts.
  $null = Invoke-Git $clone config --local remote.origin.pushurl https://example.invalid/x.git
  $r = Send GET '/api/memory'
  Check 'a changed .git/config: not ready' ($r.Status -eq 200 -and $r.Json.cloned -eq $true -and $r.Json.ready -eq $false) "ready=$($r.Json.ready)"

  # A folder there that is not a clone is never overwritten.
  Remove-Item -LiteralPath $clone -Recurse -Force
  [void][IO.Directory]::CreateDirectory($clone)
  [IO.File]::WriteAllText((Join-Path $clone 'mine.md'), 'mine')
  $r = Send POST '/api/memory/setup'
  Check 'a folder that is not the clone: 409, left as it was' ($r.Status -eq 409 -and (Test-Path -LiteralPath (Join-Path $clone 'mine.md'))) $r.Status
} finally {
  Remove-Item -LiteralPath $clone -Recurse -Force -ErrorAction SilentlyContinue
  if ($reposMade) { Remove-Item -LiteralPath (Split-Path $clone) -Recurse -Force -ErrorAction SilentlyContinue }
  Remove-Item -LiteralPath $remotes, $work -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $record -Force -ErrorAction SilentlyContinue
  if ($null -eq $policyBefore) { Remove-Item -LiteralPath $policyFile -Force -ErrorAction SilentlyContinue } else { [IO.File]::WriteAllText($policyFile, $policyBefore, (New-Object Text.UTF8Encoding $false)) }
}
$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
