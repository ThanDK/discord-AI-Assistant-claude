# The director's admin pages (ROADMAP 2.3) on the safe-mode staging copy (tests\staging.ps1
# setup, then start). Checks: no answer without a signed-in owner; the Claude account answer has
# only its allowlisted fields and is reused for 30 s; the worker list is a setting (records widget,
# own group) saved through PATCH /api/settings with a refused bad id; the page modules are served
# and the removed ones are not. Everything made here is removed again.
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

$workersSaved = $null
try {
  $r = Send GET '/api/claude-account'
  Check 'no answer without a signed-in owner' ($r.Status -eq 401 -and (Send GET '/api/memory').Status -eq 401) $r.Status
  $key = [IO.File]::ReadAllText("$root\.local\settings.key").Trim()
  $r = Send POST '/auth/key' @{ key = $key }
  $script:cookie = (($r.Headers['Set-Cookie']) -split ';')[0]

  # A removed page leaves no route behind.
  Check 'removed: /api/activity and /api/mcp answer 404' ((Send GET '/api/activity').Status -eq 404 -and (Send GET '/api/mcp').Status -eq 404) '-'

  # Claude account: allowlisted fields only, reused for 30 s.
  $r = Send GET '/api/claude-account'
  $keys = @($r.Json.PSObject.Properties.Name | Sort-Object) -join ','
  Check 'account: only the allowlisted fields' ($r.Status -eq 200 -and $keys -eq 'account,apiProvider,authMethod,checkedAt,folder,installed,loggedIn,org,readable,subscription,subscriptionType') "$($r.Status) $keys"
  # ADR-019 A1: the e-mail only masked (k***h@domain), never in full: no two plain characters right before an @.
  Check 'account: no full e-mail in the answer' ($r.Text -cnotmatch '[^\s@*"]{2,}@' -and ("$($r.Json.account)" -eq '' -or "$($r.Json.account)" -cmatch '^[^\s@*]\*{3}[^\s@*]?@')) '-'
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
  $served = @('director', 'workers' | Where-Object { (Send GET "/js/pages/$_.js").Status -eq 200 })
  Check 'the page modules are served' ($served.Count -eq 2) ($served -join ',')
  $gone = @('activity', 'mcp', 'account', 'system' | Where-Object { (Send GET "/js/pages/$_.js").Status -ne 404 })
  Check 'a removed page module is not served' ($gone.Count -eq 0) ($gone -join ',')
} finally {
  if ($null -ne $workersSaved) {
    $cur = (Send GET '/api/settings').Json.values.director.workers
    [void](Send PATCH '/api/settings' @{ changes = @(@{ path = 'director.workers'; from = $cur; to = $null }) })
  }
}
$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
