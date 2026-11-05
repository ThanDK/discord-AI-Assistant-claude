# The workspaces API (W1, ROADMAP 1.3) on the safe-mode staging copy (tests\staging.ps1 setup,
# then start): list, create from a template, CLAUDE.md read/write with its conflict check and
# secret refusal, preflight, rename, take off the list, and that none of it works without a
# signed-in owner or the page's CSRF headers. Staging keeps its workspaces in
# tests\staging\workspaces (safe mode never touches %USERPROFILE%\DiscordBotWorkspaces); the
# test removes what it created.
$tests = Split-Path $PSCommandPath
$root = Join-Path $tests 'staging'
$base = 'http://127.0.0.1:7979'
Add-Type -AssemblyName System.Net.Http
$h = New-Object System.Net.Http.HttpClientHandler; $h.AllowAutoRedirect = $false; $h.UseCookies = $false
$c = New-Object System.Net.Http.HttpClient($h)
$script:cookie = $null
function Send($method, $path, $body = $null, [switch]$NoApp) {
  $m = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod $method), "$base$path")
  if (-not $NoApp) { [void]$m.Headers.TryAddWithoutValidation('x-requested-with', 'settings-app'); [void]$m.Headers.TryAddWithoutValidation('Origin', $base) }
  if ($script:cookie) { [void]$m.Headers.TryAddWithoutValidation('Cookie', $script:cookie) }
  if ($null -ne $body) { $m.Content = New-Object System.Net.Http.StringContent(($body | ConvertTo-Json -Depth 10 -Compress), [Text.Encoding]::UTF8, 'application/json') }
  $r = $c.SendAsync($m).GetAwaiter().GetResult()
  $hdr = @{}; foreach ($x in $r.Headers) { $hdr[$x.Key] = ($x.Value -join ', ') }
  $text = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  $json = $null; try { $json = $text | ConvertFrom-Json } catch {}
  [pscustomobject]@{ Status = [int]$r.StatusCode; Json = $json; Headers = $hdr }
}
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = $got }) }
$id = 'wstest' + (Get-Random -Maximum 99999)
$wsRoot = Join-Path $root 'workspaces'

# Without a session nothing answers; with one but without the page's headers no change goes through.
$r = Send GET '/api/workspaces'
Check 'no session: 401' ($r.Status -eq 401) $r.Status
$key = [IO.File]::ReadAllText("$root\.local\settings.key").Trim()
$r = Send POST '/auth/key' @{ key = $key }
$script:cookie = (($r.Headers['Set-Cookie']) -split ';')[0]
$r = Send POST '/api/workspaces' @{ id = $id; template = 'blank' } -NoApp
Check 'create without the CSRF headers: 403' ($r.Status -eq 403 -and -not (Test-Path (Join-Path $wsRoot $id))) $r.Status

$r = Send GET '/api/workspaces'
Check 'list: the root is inside the staging copy' ($r.Status -eq 200 -and $r.Json.root -eq $wsRoot -and $r.Json.switchable -eq $true) "$($r.Status) $($r.Json.root)"
Check 'list: the workspace in use is the bot folder, in the repo' (@($r.Json.workspaces | Where-Object { $_.active -and $_.legacy -and $_.home -eq 'bot' }).Count -eq 1) (@($r.Json.workspaces | ForEach-Object id) -join ',')

$r = Send POST '/api/workspaces' @{ id = $id; label = 'Test room'; template = 'blank' }
$home2 = Join-Path $wsRoot $id
Check 'create: 200 and the folder with its files' ($r.Status -eq 200 -and $r.Json.workspace.path -eq $home2 -and (Test-Path "$home2\CLAUDE.md") -and (Test-Path "$home2\.claude\settings.json") -and (Test-Path "$root\.local\workspaces\$id\guard.json")) "$($r.Status) $($r.Json.workspace.path)"
$s = [IO.File]::ReadAllText("$home2\.claude\settings.json") | ConvertFrom-Json
$guard = @($s.hooks.PreToolUse | ForEach-Object { $_.hooks } | ForEach-Object command)
Check 'create: settings locked, guard names this workspace''s policy' ($s.disableAllHooks -eq $false -and $s.permissions.blockReadsOutsideWorkingDirectories -eq $true -and $guard.Count -eq 1 -and $guard[0].Contains("/.local/workspaces/$id/guard.json")) ($guard -join ' | ')
$r = Send POST '/api/workspaces' @{ id = $id; template = 'blank' }
Check 'create the same name again: 409' ($r.Status -eq 409) $r.Status
$r = Send POST '/api/workspaces' @{ id = 'Bad Name'; template = 'blank' }
Check 'create a bad name: 400' ($r.Status -eq 400) $r.Status
$r = Send POST '/api/workspaces' @{ id = 'x' }
Check 'create without a template: 400' ($r.Status -eq 400) $r.Status

$md = Send GET "/api/workspaces/$id/claude-md"
Check 'CLAUDE.md: readable, editable' ($md.Status -eq 200 -and $md.Json.editable -eq $true -and $md.Json.text.Contains('# Workspace')) "$($md.Status) editable=$($md.Json.editable)"
$r = Send PUT "/api/workspaces/$id/claude-md" @{ text = "# Test`n"; from = $md.Json.hash }
Check 'CLAUDE.md: saved' ($r.Status -eq 200 -and [IO.File]::ReadAllText("$home2\CLAUDE.md") -eq "# Test`n") $r.Status
$r = Send PUT "/api/workspaces/$id/claude-md" @{ text = 'late'; from = $md.Json.hash }
Check 'CLAUDE.md: a stale hash is a conflict (409, current text sent back)' ($r.Status -eq 409 -and $r.Json.current.text -eq "# Test`n") $r.Status
$fresh = (Send GET "/api/workspaces/$id/claude-md").Json.hash
$r = Send PUT "/api/workspaces/$id/claude-md" @{ text = ('key ' + ('a1' * 24)); from = $fresh }
Check 'CLAUDE.md: secret-shaped text refused (400)' ($r.Status -eq 400) $r.Status
$r = Send PUT '/api/workspaces/coordinator/claude-md' @{ text = 'x'; from = 'x' }
Check 'CLAUDE.md of the bot folder in the repo: read-only (409)' ($r.Status -eq 409) $r.Status

$r = Send GET "/api/workspaces/$id/preflight"
Check 'preflight: ready (trust is a note the app cannot check)' ($r.Status -eq 200 -and $r.Json.ready -eq $true -and @($r.Json.checks | Where-Object { $_.ok -eq $false }).Count -eq 0) "$($r.Status) ready=$($r.Json.ready)"

$r = Send PATCH "/api/workspaces/$id" @{ label = 'Renamed' }
Check 'rename' ($r.Status -eq 200 -and ([IO.File]::ReadAllText("$root\bot.config.json") | ConvertFrom-Json).workspaces.$id.label -eq 'Renamed') $r.Status
$r = Send DELETE '/api/workspaces/coordinator'
Check 'the workspace in use cannot be removed (409)' ($r.Status -eq 409) $r.Status
$r = Send DELETE "/api/workspaces/$id"
Check 'remove: off the list, policy gone, folder kept' ($r.Status -eq 200 -and $null -eq ([IO.File]::ReadAllText("$root\bot.config.json") | ConvertFrom-Json).workspaces.$id -and -not (Test-Path "$root\.local\workspaces\$id\guard.json") -and (Test-Path "$home2\CLAUDE.md")) $r.Status
$r = Send GET "/api/workspaces/$id/preflight"
Check 'a removed workspace is not found (404)' ($r.Status -eq 404) $r.Status
$admin = @(Get-ChildItem "$root\logs" -Filter 'admin-*.jsonl' -ErrorAction SilentlyContinue | ForEach-Object { [IO.File]::ReadAllLines($_.FullName) } | Where-Object { $_.Contains($id) })
Check 'every change is in the admin log' ($admin.Count -ge 4) "$($admin.Count) lines"

[void](Send POST '/auth/logout' @{})
Remove-Item -LiteralPath $home2 -Recurse -Force -ErrorAction SilentlyContinue
$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
