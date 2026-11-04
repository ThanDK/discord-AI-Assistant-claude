# The director's admin pages (ROADMAP 2.3) on the safe-mode staging copy (tests\staging.ps1
# setup, then start). Checks: no answer without a signed-in owner; the activity list with the
# newest session of the workspace in use; the MCP catalog shows server names, never their
# command, arguments or environment; the Claude account answer has only its allowlisted fields
# and is reused for 30 s; the worker list is a setting (records widget, own group) saved through
# PATCH /api/settings with a refused bad id; the five page modules are served. Everything made
# here is removed again.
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

$secret = 'TOP-SECRET-MCP-VALUE-' + (Get-Random -Maximum 999999)
$bot = Join-Path $root 'bot'
$mcpFile = Join-Path $bot '.mcp.json'
$mcpBefore = $(if (Test-Path -LiteralPath $mcpFile) { [IO.File]::ReadAllText($mcpFile) } else { $null })
# Safe mode keeps Claude Code's session folders in the data copy (lib/transcripts.ts).
$projects = Join-Path (Join-Path $root 'claude-projects') ((Resolve-Path $bot).Path -replace '[^A-Za-z0-9]', '-')
$projectsMade = -not (Test-Path -LiteralPath $projects)
$session = Join-Path $projects 'dddddddd-0000-4000-8000-000000000023.jsonl'
$workersSaved = $null
try {
  $r = Send GET '/api/activity'
  Check 'no answer without a signed-in owner' ($r.Status -eq 401 -and (Send GET '/api/mcp').Status -eq 401 -and (Send GET '/api/claude-account').Status -eq 401) $r.Status
  $key = [IO.File]::ReadAllText("$root\.local\settings.key").Trim()
  $r = Send POST '/auth/key' @{ key = $key }
  $script:cookie = (($r.Headers['Set-Cookie']) -split ';')[0]

  # Activity: the newest session of the workspace in use, counts only.
  [void][IO.Directory]::CreateDirectory($projects)
  $line = @{ type = 'assistant'; cwd = $bot; message = @{ content = @(@{ type = 'text'; text = $secret }); usage = @{ input_tokens = 10; cache_read_input_tokens = 2000; cache_creation_input_tokens = 300; output_tokens = 5 } } } | ConvertTo-Json -Depth 6 -Compress
  [IO.File]::WriteAllText($session, "$line`n", (New-Object Text.UTF8Encoding $false))
  $r = Send GET '/api/activity'
  $me = @($r.Json | Where-Object { $_.id -eq 'coordinator' })[0]
  Check 'activity: the workspace in use, its newest session and context size' ($r.Status -eq 200 -and $me.active -eq $true -and $me.session.id -eq 'dddddddd-0000-4000-8000-000000000023' -and $me.session.contextTokens -eq 2310) "$($r.Status) $($me.session.id) $($me.session.contextTokens)"
  Check 'activity: no message text in the answer' (-not $r.Text.Contains($secret)) '-'

  # MCP catalog: names and transport only.
  $mcp = @{ mcpServers = @{ blender = @{ command = 'uvx'; args = @('blender-mcp', '--token', $secret); env = @{ API_KEY = $secret } }; docs = @{ type = 'http'; url = "https://example.com/mcp?key=$secret" } } } | ConvertTo-Json -Depth 6 -Compress
  [IO.File]::WriteAllText($mcpFile, $mcp, (New-Object Text.UTF8Encoding $false))
  $r = Send GET '/api/mcp'
  $ws = @($r.Json | Where-Object { $_.id -eq 'coordinator' })[0]
  $names = @($ws.servers | ForEach-Object { "$($_.name):$($_.transport)" }) -join ','
  Check 'mcp: server names and transport of the workspace' ($r.Status -eq 200 -and $names -eq 'blender:stdio,docs:http') $names
  Check 'mcp: never the command, arguments or environment' (-not $r.Text.Contains($secret) -and -not $r.Text.Contains('uvx')) '-'

  # Claude account: allowlisted fields only, reused for 30 s.
  $r = Send GET '/api/claude-account'
  $keys = @($r.Json.PSObject.Properties.Name | Sort-Object) -join ','
  Check 'account: only the allowlisted fields' ($r.Status -eq 200 -and $keys -eq 'apiProvider,authMethod,checkedAt,installed,loggedIn,readable,subscription,subscriptionType') "$($r.Status) $keys"
  Check 'account: no e-mail in the answer' (-not $r.Text.Contains('@')) '-'
  $again = Send GET '/api/claude-account'
  Check 'account: the answer is reused within 30 s' ($again.Status -eq 200 -and $again.Json.checkedAt -eq $r.Json.checkedAt) "$($r.Json.checkedAt) $($again.Json.checkedAt)"

  # Workers: a setting in its own group, edited with the records widget.
  $schema = (Send GET '/api/schema').Json
  $w = $schema.jsonSchema.properties.director.properties.workers
  Check 'workers: in the schema, group workers, records widget' ($w.'x-group' -eq 'workers' -and $w.'x-widget' -eq 'records' -and $w.propertyNames.pattern) "$($w.'x-group') $($w.'x-widget')"
  $workersSaved = (Send GET '/api/settings').Json.values.director.workers
  $team = @{ a = @{ label = 'Dev A'; github = 'dev-a' }; b = @{ label = 'Dev B' } }
  $r = Send PATCH '/api/settings' @{ changes = @(@{ path = 'director.workers'; from = $workersSaved; to = $team }) }
  $now = (Send GET '/api/settings').Json.values.director.workers
  Check 'workers: saved through PATCH /api/settings' ($r.Status -eq 200 -and $now.a.github -eq 'dev-a' -and $now.b.label -eq 'Dev B') "$($r.Status)"
  $r = Send PATCH '/api/settings' @{ changes = @(@{ path = 'director.workers'; from = $now; to = @{ 'Dev A' = @{ label = 'x' } } }) }
  Check 'workers: a bad id is refused with the rule (400)' ($r.Status -eq 400 -and "$($r.Json.error)".Contains('a-z')) "$($r.Status)"
  $r = Send PATCH '/api/settings' @{ changes = @(@{ path = 'director.workers'; from = $now; to = @{ a = @{ label = 'x'; github = '-bad' } } }) }
  Check 'workers: a bad GitHub account is refused (400)' ($r.Status -eq 400) "$($r.Status)"

  # The page modules exist (a syntax error in one would stop the whole page: checks.ps1 builds them).
  $served = @('activity', 'director', 'workers', 'mcp', 'account' | Where-Object { (Send GET "/js/pages/$_.js").Status -eq 200 })
  Check 'the five page modules are served' ($served.Count -eq 5) ($served -join ',')
} finally {
  if ($null -ne $workersSaved) {
    $cur = (Send GET '/api/settings').Json.values.director.workers
    [void](Send PATCH '/api/settings' @{ changes = @(@{ path = 'director.workers'; from = $cur; to = $null }) })
  }
  if ($null -eq $mcpBefore) { Remove-Item -LiteralPath $mcpFile -Force -ErrorAction SilentlyContinue } else { [IO.File]::WriteAllText($mcpFile, $mcpBefore, (New-Object Text.UTF8Encoding $false)) }
  Remove-Item -LiteralPath $session -Force -ErrorAction SilentlyContinue
  if ($projectsMade) { Remove-Item -LiteralPath $projects -Recurse -Force -ErrorAction SilentlyContinue }
}
$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
