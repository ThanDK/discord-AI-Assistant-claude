# The usage API (C1, ROADMAP 1.5) on the safe-mode staging copy (tests\staging.ps1 setup, then
# start). Plants made-up session lines for the staging coordinator (tests\staging\claude-projects,
# where safe mode keeps them) and audit lines, then checks what GET /api/usage adds up, as the
# difference from before (staging may already hold other data): one answer per message id,
# subagent answers apart, tool and blocked calls per day, the API-equivalent estimate, the window
# parameter, a file the parser cannot read, no message text in the answer, and no answer without
# a signed-in owner. Everything planted is removed again.
$tests = Split-Path $PSCommandPath
$root = Join-Path $tests 'staging'
$base = 'http://127.0.0.1:7979'
$utf8 = New-Object Text.UTF8Encoding $false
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

$secret = 'TOP-SECRET-DISCORD-TEXT-' + (Get-Random -Maximum 99999)
$botHome = Join-Path $root 'bot'
$projects = Join-Path $root ('claude-projects\' + [regex]::Replace($botHome, '[^A-Za-z0-9]', '-'))
$session = Join-Path $projects ('5e55a10d-0000-4000-8000-' + ('{0:d12}' -f (Get-Random -Maximum 999999999)) + '.jsonl')
$garbage = Join-Path $projects '5e55a10d-0000-4000-8000-ffffffffffff.jsonl'
$noon = (Get-Date -Hour 12 -Minute 0 -Second 0).ToUniversalTime()
$today = $noon.ToString('o')
$yesterday = $noon.AddDays(-1).ToString('o')
function Answer([string]$Id, [string]$Ts, [string]$Model = 'claude-sonnet-5-5', [bool]$Side = $false) {
  ConvertTo-Json -Depth 8 -Compress -InputObject ([ordered]@{
    type = 'assistant'; timestamp = $Ts; sessionId = 'usage-test'; isSidechain = $Side; cwd = $botHome
    message = [ordered]@{ id = $Id; model = $Model; content = @(@{ type = 'text'; text = $secret }); usage = [ordered]@{ input_tokens = 100; output_tokens = 50; cache_read_input_tokens = 0; cache_creation_input_tokens = 0 } }
  })
}
$auditFile = Join-Path $root ('logs\audit-' + [DateTime]::UtcNow.ToString('yyyy-MM-dd') + '.jsonl')
$auditBefore = $(if (Test-Path -LiteralPath $auditFile) { [IO.File]::ReadAllText($auditFile) } else { $null })

$r = Send GET '/api/usage'
Check 'no session: 401' ($r.Status -eq 401) $r.Status
$key = [IO.File]::ReadAllText("$root\.local\settings.key").Trim()
$r = Send POST '/auth/key' @{ key = $key }
$script:cookie = (($r.Headers['Set-Cookie']) -split ';')[0]
try {
  $before = (Send GET '/api/usage').Json
  Check 'the default window is 14 days' ($before.days -eq 14 -and @($before.perDay).Count -eq 14 -and $before.parser.ok -eq $true) "$($before.days) $(@($before.perDay).Count) ok=$($before.parser.ok)"

  [void][IO.Directory]::CreateDirectory($projects)
  # A response is written as one line per content block, each with the same usage: msg-a counts once.
  $lines = @((Answer 'msg-a' $today), (Answer 'msg-a' $today), (Answer 'msg-a' $today), (Answer 'msg-b' $today 'claude-haiku-5-5' $true), (Answer 'msg-c' $yesterday))
  [IO.File]::WriteAllText($session, (($lines -join "`n") + "`n"), $utf8)
  [void][IO.Directory]::CreateDirectory((Split-Path $auditFile))
  $audit = @(
    (ConvertTo-Json -Compress -InputObject @{ ts = $today; session = 'usage-test'; tool = 'UsageTestTool'; input = '{}'; resultChars = 1 }),
    (ConvertTo-Json -Compress -InputObject @{ ts = $today; session = 'usage-test'; tool = 'UsageTestTool'; input = '{}'; resultChars = 1 }),
    (ConvertTo-Json -Compress -InputObject @{ ts = $today; tool = 'Bash'; input = 'BLOCKED: test'; blocked = $true }),
    (ConvertTo-Json -Compress -InputObject @{ ts = $today; session = 'test'; tool = 'HookTestRun'; input = '{}'; resultChars = 1 })
  )
  [IO.File]::AppendAllText($auditFile, (($audit -join "`n") + "`n"), $utf8)

  $r = Send GET '/api/usage'
  $after = $r.Json
  $d0 = @($before.perDay)[-1]; $d1 = @($after.perDay)[-1]
  $y0 = @($before.perDay)[-2]; $y1 = @($after.perDay)[-2]
  Check 'answers: one per message id, the subagent apart' (($after.totals.turns - $before.totals.turns) -eq 2 -and ($after.totals.subagentTurns - $before.totals.subagentTurns) -eq 1) "turns +$($after.totals.turns - $before.totals.turns) sub +$($after.totals.subagentTurns - $before.totals.subagentTurns)"
  Check 'answers land on their own local day' (($d1.turns - $d0.turns) -eq 1 -and ($d1.subagentTurns - $d0.subagentTurns) -eq 1 -and ($y1.turns - $y0.turns) -eq 1) "today +$($d1.turns - $d0.turns) yesterday +$($y1.turns - $y0.turns)"
  # 2 Sonnet answers (100 in x 2 + 50 out x 10 = 700 micro-USD each) + 1 Haiku (100 x 0.1 + 50 x 0.5 = 35).
  $usd = [math]::Round($after.totals.usd - $before.totals.usd, 6)
  Check 'the API-equivalent estimate' ([math]::Abs($usd - 0.001435) -lt 0.0000015) $usd
  Check 'tool and blocked calls of today; the hook test run left out' (($d1.tools - $d0.tools) -eq 2 -and ($d1.blocked - $d0.blocked) -eq 1 -and (@($after.topTools | Where-Object { $_.tool -eq 'UsageTestTool' }).calls -eq 2) -and -not (@($after.topTools | Where-Object { $_.tool -eq 'HookTestRun' }).Count)) "tools +$($d1.tools - $d0.tools) blocked +$($d1.blocked - $d0.blocked)"
  Check 'the coordinator and both models are listed' ((@($after.byWorkspace | Where-Object { $_.id -eq 'coordinator' }).Count -eq 1) -and (@($after.byModel | Where-Object { $_.model -eq 'claude-haiku-5-5' -and $_.priced }).Count -eq 1)) (@($after.byModel | ForEach-Object model) -join ',')
  Check 'counts only: no message text in the answer' (-not $r.Text.Contains($secret)) '-'
  Check 'the price source is named' ($after.priceSource -and $after.prices.'claude-sonnet-5-5'.input -eq 2) $after.priceSource

  $r = Send GET '/api/usage?days=7'
  Check 'days=7: seven days, ending today' ($r.Json.days -eq 7 -and @($r.Json.perDay).Count -eq 7 -and @($r.Json.perDay)[-1].day -eq $after.to) "$($r.Json.days) $(@($r.Json.perDay)[-1].day)"
  $r = Send GET '/api/usage?days=9999'
  Check 'days above 90: 90' ($r.Json.days -eq 90) $r.Json.days
  $r = Send GET '/api/usage?days=abc'
  Check 'days not a number: 14' ($r.Json.days -eq 14) $r.Json.days

  [IO.File]::WriteAllText($garbage, ((1..25 | ForEach-Object { ConvertTo-Json -Compress -InputObject @{ kind = 'unknown-format'; n = $_; timestamp = $today } }) -join "`n") + "`n", $utf8)
  $r = Send GET '/api/usage'
  Check 'a file the parser cannot read is reported' ($r.Json.parser.ok -eq $false -and $r.Json.parser.unreadable -ge 1) "ok=$($r.Json.parser.ok) unreadable=$($r.Json.parser.unreadable)"
  Remove-Item -LiteralPath $garbage -Force
  $r = Send GET '/api/usage'
  Check 'gone again once the file is gone' ($r.Json.parser.ok -eq $true) "ok=$($r.Json.parser.ok)"
} finally {
  Remove-Item -LiteralPath (Join-Path $root 'claude-projects') -Recurse -Force -ErrorAction SilentlyContinue
  if ($null -eq $auditBefore) { Remove-Item -LiteralPath $auditFile -Force -ErrorAction SilentlyContinue } else { [IO.File]::WriteAllText($auditFile, $auditBefore, $utf8) }
  [void](Send POST '/auth/logout' @{})
}
$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
