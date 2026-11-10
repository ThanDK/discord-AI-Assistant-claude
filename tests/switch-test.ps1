# Workspace switching (W2, ROADMAP 1.4). Two parts:
# 1. discord-bot.ps1 launch-args on throwaway data folders (safe mode, nothing is started): which
#    folder the bot would run in (the same rule as the settings app), and which resume requests in
#    launch.json it honours. The script never resumes anything but a session file of the
#    workspace in use, and an unknown or broken workspace never moves the bot somewhere else.
# 2. The switch through the settings app on the safe-mode staging copy (tests\staging.ps1 setup,
#    then start). Safe mode never controls a process, so lib/botctl.ts runs on its dry-run bot
#    (tests\staging\.local\botctl-dry.json), whose start asks discord-bot.ps1 launch-args what the
#    real start would run. Checked: step order, quiet notices, resume, rollback, the busy check,
#    an interrupted operation, the move out of the repo. The test removes what it created.
$tests = Split-Path $PSCommandPath
$repo = Split-Path $tests
$root = Join-Path $tests 'staging'
$base = 'http://127.0.0.1:7979'
$ps = Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe'
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = $got }) }
$utf8 = New-Object Text.UTF8Encoding $false
function PutJson([string]$File, $Value) { [IO.File]::WriteAllText($File, (ConvertTo-Json -Depth 10 -Compress -InputObject $Value), $utf8) }
function Encode([string]$Dir) { [regex]::Replace([IO.Path]::GetFullPath($Dir).TrimEnd('\'), '[^A-Za-z0-9]', '-') }
function NowMs { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Session([string]$ProjectsDir, [string]$HomeDir, [string]$Name) {
  $dir = Join-Path $ProjectsDir (Encode $HomeDir)
  [void][IO.Directory]::CreateDirectory($dir)
  $line = ConvertTo-Json -Depth 6 -Compress -InputObject @{ type = 'assistant'; cwd = $HomeDir; message = @{ usage = @{ input_tokens = 2; cache_read_input_tokens = 1000; cache_creation_input_tokens = 10; output_tokens = 5 } } }
  $file = Join-Path $dir $Name
  [IO.File]::WriteAllText($file, "{`"type`":`"user`"}`n$line`n", $utf8)
  $file
}

# ---------- 1. launch-args on throwaway data folders ----------
function LaunchArgs([string]$DataRoot, [string]$File = '', [switch]$NotSafe) {
  $cmd = "-NoProfile -ExecutionPolicy Bypass -File `"$repo\discord-bot.ps1`" launch-args"
  if ($File) { $cmd += " -LaunchFile `"$File`"" }
  $psi = New-Object Diagnostics.ProcessStartInfo $ps, $cmd
  $psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true; $psi.CreateNoWindow = $true
  if ($NotSafe) { [void]$psi.EnvironmentVariables.Remove('SETTINGS_SAFE') } else { $psi.EnvironmentVariables['SETTINGS_SAFE'] = '1' }
  $psi.EnvironmentVariables['SETTINGS_ROOT'] = $DataRoot
  $p = [Diagnostics.Process]::Start($psi)
  $err = $p.StandardError.ReadToEndAsync()
  $out = $p.StandardOutput.ReadToEnd()
  $p.WaitForExit()
  $json = $null; try { $json = $out | ConvertFrom-Json } catch {}
  [pscustomobject]@{ Exit = $p.ExitCode; Json = $json; Err = $err.Result }
}
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('switch-test-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$art = Join-Path $tmp 'workspaces\art'
$cfg = [ordered]@{
  '$schemaVersion' = 5; workspace = 'bot'; model = 'sonnet'; effort = 'medium'; permissionMode = 'manual'; sessionName = 'discord-coordinator'
  workspaces = [ordered]@{ coordinator = @{ label = 'C'; home = 'bot' }; art = @{ label = 'A'; home = $art } }
  activeWorkspace = 'art'
}
function SetConfig($Patch) {
  $c = [ordered]@{}; foreach ($k in $cfg.Keys) { $c[$k] = $cfg[$k] }
  foreach ($k in $Patch.Keys) { $c[$k] = $Patch[$k] }
  PutJson "$tmp\bot.config.json" $c
}
try {
  foreach ($d in @("$tmp\bot", $art, "$tmp\.local", "$tmp\elsewhere")) { [void][IO.Directory]::CreateDirectory($d) }
  $projects = Join-Path $tmp 'claude-projects'
  $sessionFile = Session $projects $art '0b8e3c4a-1111-4222-8333-944445555666.jsonl'
  $lf = "$tmp\launch-test.json"

  SetConfig @{}
  $r = LaunchArgs $tmp
  Check 'launch-args: the workspace in use, full path' ($r.Exit -eq 0 -and $r.Json.workspace -eq 'art' -and $r.Json.cwd -eq $art -and $null -eq $r.Json.resume) "$($r.Exit) $($r.Json.workspace) $($r.Json.cwd)"
  # The folders the file tools may read besides the bot's own go in one --settings file, written at
  # the start. The read limit does not count them from the folder's settings.json, and no Discord
  # attachment could be read (2026-11-10). In safe mode the state folder is in the data copy.
  $fixedArgs = '--channels plugin:discord@claude-plugins-official --no-chrome --permission-mode manual --model sonnet --effort medium -n discord-coordinator --settings "' + "$tmp\.local\launch-dirs.json" + '"'
  $inbox = "$tmp\.local\safe-state\inbox"
  Check 'launch-args: the fixed argument list, with the one --settings file' (($r.Json.args -join ' ') -ceq $fixedArgs) ($r.Json.args -join ' ')
  Check 'launch-args: with no role folders, only the inbox is opened' ((@($r.Json.readDirs) -join '|') -eq $inbox -and @($r.Json.warnings).Count -eq 0) (@($r.Json.readDirs) -join '|')
  Check 'launch-args writes nothing' (-not (Test-Path "$tmp\.local\launch-dirs.json")) '-'

  # One list for every layer: the folders of the people in the guard's policy, each once.
  [void][IO.Directory]::CreateDirectory("$tmp\.local\workspaces\art")
  [void][IO.Directory]::CreateDirectory("$tmp\role folder")
  $a = '100000000000000001'; $b = '100000000000000002'
  function Person($Read, $Write) { @{ role = 'x'; rules = @(); tools = @(); read = @($Read); write = @($Write); auto = $false } }
  PutJson "$tmp\.local\workspaces\art\guard.json" @{ home = $art; people = @{
    $a = (Person @(("$tmp\elsewhere" -replace '\\', '/'), "$tmp\missing") @("$tmp\role folder\"))
    $b = (Person @("$tmp\ELSEWHERE", "$tmp\else%where") @()) } }
  $r = LaunchArgs $tmp
  $got = @($r.Json.readDirs | Sort-Object) -join '|'
  $want = @($inbox, "$tmp\elsewhere", "$tmp\role folder" | Sort-Object) -join '|'
  Check 'launch-args: the folders of every person in the policy, each once, a space in a name included' ($r.Exit -eq 0 -and $got -eq $want) $got
  Check 'launch-args: a folder that is missing or has a character a command line could take another way is left out, with one warning' (@($r.Json.warnings).Count -eq 1 -and "$($r.Json.warnings)" -match '^2 folder\(s\) of the roles in use') "$($r.Json.warnings)"
  Check 'launch-args: the arguments do not change with the folders' (($r.Json.args -join ' ') -ceq $fixedArgs) ($r.Json.args -join ' ')
  $written = $null; try { $written = "$($r.Json.settingsJson)" | ConvertFrom-Json } catch {}
  Check 'launch-args: the text for the --settings file holds one key, with those folders' ("$($r.Json.settingsJson)" -cmatch '^\{"permissions":\{"additionalDirectories":\[' -and ((@($written.permissions.additionalDirectories) | Sort-Object) -join '|') -eq $want) "$($r.Json.settingsJson)"
  # What the guard refuses, the launcher refuses the same way: nobody unlocks anything, so only the inbox.
  $refused = [ordered]@{
    'a whole drive' = 'C:\'; 'a drive as a dot' = 'C:\.'; 'a relative folder' = 'relative\folder'; 'a climbing folder' = "$tmp\elsewhere\..\elsewhere"
    'a dot inside' = "$tmp\.\elsewhere"; 'a trailing dot' = "$tmp\elsewhere."; 'a trailing space' = "$tmp\elsewhere "; 'an entry that is no text' = 7
  }
  foreach ($k in $refused.Keys) {
    PutJson "$tmp\.local\workspaces\art\guard.json" @{ home = $art; people = @{ $a = (Person @("$tmp\elsewhere", $refused[$k]) @()) } }
    $r = LaunchArgs $tmp
    Check "launch-args: $k in the policy opens only the inbox, with a warning" ($r.Exit -eq 0 -and (@($r.Json.readDirs) -join '|') -eq $inbox -and "$($r.Json.warnings)" -match 'a form the guard refuses') "$(@($r.Json.readDirs) -join '|') / $($r.Json.warnings)"
  }
  foreach ($shape in @(
      @{ name = 'a person whose folders are text, not a list'; people = @{ $a = @{ role = 'x'; rules = @(); tools = @(); read = "$tmp\elsewhere"; write = @(); auto = $false } } },
      @{ name = 'a person with no auto field'; people = @{ $a = @{ role = 'x'; rules = @(); tools = @(); read = @("$tmp\elsewhere"); write = @() } } },
      @{ name = 'a name that is no Discord id'; people = @{ 'someone' = (Person @("$tmp\elsewhere") @()) } },
      @{ name = 'people as a list'; people = @((Person @("$tmp\elsewhere") @())) })) {
    PutJson "$tmp\.local\workspaces\art\guard.json" @{ home = $art; people = $shape.people }
    $r = LaunchArgs $tmp
    Check "launch-args: $($shape.name) opens only the inbox, with a warning" ($r.Exit -eq 0 -and (@($r.Json.readDirs) -join '|') -eq $inbox -and "$($r.Json.warnings)" -match 'a form the guard refuses') "$(@($r.Json.readDirs) -join '|') / $($r.Json.warnings)"
  }
  [IO.File]::WriteAllText("$tmp\.local\workspaces\art\guard.json", '{ not json', $utf8)
  $r = LaunchArgs $tmp
  Check 'launch-args: a policy that cannot be read opens only the inbox, with a warning' ($r.Exit -eq 0 -and (@($r.Json.readDirs) -join '|') -eq $inbox -and "$($r.Json.warnings)" -match 'guard policy could not be read') "$(@($r.Json.readDirs) -join '|') / $($r.Json.warnings)"
  Remove-Item -LiteralPath "$tmp\.local\workspaces" -Recurse -Force

  # A folder listed in the workspace's settings.json opens nothing: a hand edit of that file must not
  # widen what the file tools reach.
  [void][IO.Directory]::CreateDirectory("$art\.claude")
  PutJson "$art\.claude\settings.json" @{ permissions = @{ blockReadsOutsideWorkingDirectories = $true; additionalDirectories = @("$tmp\elsewhere", 'C:/Windows') } }
  $r = LaunchArgs $tmp
  Check 'launch-args: a folder listed in settings.json adds nothing' ($r.Exit -eq 0 -and ($r.Json.args -join ' ') -ceq $fixedArgs -and (@($r.Json.readDirs) -join '|') -eq $inbox -and @($r.Json.warnings).Count -eq 0) (@($r.Json.readDirs) -join '|')
  Remove-Item -LiteralPath "$art\.claude" -Recurse -Force

  SetConfig @{ workspaces = [ordered]@{ coordinator = @{ label = 'C'; home = 'bot' }; art = @{ label = 'A'; home = 'C:\Windows' } } }
  $r = LaunchArgs $tmp
  Check 'a home outside the rule is never used: the legacy folder' ($r.Exit -eq 0 -and $r.Json.workspace -eq 'coordinator' -and $r.Json.cwd -eq "$tmp\bot") "$($r.Json.workspace) $($r.Json.cwd)"
  SetConfig @{ workspaces = [ordered]@{ coordinator = @{ label = 'C'; home = 'bot' }; art = @{ label = 'A'; home = 'workspaces\art' } } }
  $r = LaunchArgs $tmp
  Check 'a relative home is never used' ($r.Json.workspace -eq 'coordinator' -and $r.Json.cwd -eq "$tmp\bot") "$($r.Json.workspace) $($r.Json.cwd)"
  # A path .NET cannot even resolve (audit v0.5.0 CR-2): the check says no instead of throwing.
  SetConfig @{ workspaces = [ordered]@{ coordinator = @{ label = 'C'; home = 'bot' }; art = @{ label = 'A'; home = 'C:\a:b' } } }
  $r = LaunchArgs $tmp
  Check 'a home .NET cannot parse: the legacy folder, no error' ($r.Exit -eq 0 -and $r.Json.workspace -eq 'coordinator' -and $r.Json.cwd -eq "$tmp\bot") "$($r.Exit) $($r.Json.workspace) $($r.Json.cwd)"
  $j = Join-Path $tmp 'workspaces\junc'
  cmd.exe /d /c "mklink /J `"$j`" `"$tmp\elsewhere`"" | Out-Null
  SetConfig @{ workspaces = [ordered]@{ coordinator = @{ label = 'C'; home = 'bot' }; junc = @{ label = 'J'; home = $j } }; activeWorkspace = 'junc' }
  $r = LaunchArgs $tmp
  Check 'a junction in place of the folder is never used' ((Test-Path $j) -and $r.Json.workspace -eq 'coordinator' -and $r.Json.cwd -eq "$tmp\bot") "$($r.Json.workspace) $($r.Json.cwd)"
  SetConfig @{ activeWorkspace = 'nope' }
  $r = LaunchArgs $tmp
  Check 'an unknown activeWorkspace: the legacy folder' ($r.Json.workspace -eq 'coordinator' -and $r.Json.cwd -eq "$tmp\bot") "$($r.Json.workspace) $($r.Json.cwd)"
  SetConfig @{ workspaces = [ordered]@{ coordinator = @{ label = 'C'; home = 'bot' }; gone = @{ label = 'G'; home = (Join-Path $tmp 'workspaces\gone') } }; activeWorkspace = 'gone' }
  $r = LaunchArgs $tmp
  Check 'a missing folder: start refused (exit 1)' ($r.Exit -ne 0 -and $r.Err -match 'does not exist') "$($r.Exit) $($r.Err.Trim().Split("`n")[0])"
  SetConfig @{ permissionMode = 'bypassPermissions' }
  $r = LaunchArgs $tmp
  Check 'a hand-written bypassPermissions: refused (exit 1)' ($r.Exit -ne 0 -and $r.Err -match 'not allowed') $r.Exit

  SetConfig @{}
  PutJson $lf @{ v = 1; workspace = 'art'; resume = $sessionFile; created = (NowMs) }
  $r = LaunchArgs $tmp $lf
  $quoted = '"' + $sessionFile + '"'
  Check 'resume: a session file of the workspace in use, quoted' ($r.Json.resume -eq $sessionFile -and @($r.Json.args) -contains '--resume' -and @($r.Json.args) -contains $quoted -and @($r.Json.warnings).Count -eq 0) "$($r.Json.resume) | $(@($r.Json.warnings) -join ';')"
  Check 'launch-args leaves launch.json in place' (Test-Path $lf) '-'
  $outside = Join-Path $tmp 'x.jsonl'; [IO.File]::WriteAllText($outside, '{}')
  $other = Session $projects "$tmp\bot" '0b8e3c4a-1111-4222-8333-944445555777.jsonl'
  $vectors = [ordered]@{
    'a file outside the projects folder' = $outside
    'another folder''s session' = $other
    'a way out with ..' = (Join-Path (Split-Path $sessionFile) "..\$(Encode "$tmp\bot")\0b8e3c4a-1111-4222-8333-944445555777.jsonl")
    'a name that is no session id' = ($sessionFile -replace '0b8e3c4a-1111-4222-8333-944445555666\.jsonl$', 'notes.txt')
    'a quote in the path' = ($sessionFile + '" --dangerously-skip-permissions "')
    'a session that is not there' = ($sessionFile -replace '666\.jsonl$', '000.jsonl')
    'a relative path' = '0b8e3c4a-1111-4222-8333-944445555666.jsonl'
  }
  foreach ($k in $vectors.Keys) {
    PutJson $lf @{ v = 1; workspace = 'art'; resume = $vectors[$k]; created = (NowMs) }
    $r = LaunchArgs $tmp $lf
    Check "resume refused: $k (fresh start, warning)" ($r.Exit -eq 0 -and $null -eq $r.Json.resume -and @($r.Json.args) -notcontains '--resume' -and @($r.Json.warnings).Count -eq 1) "$($r.Exit) $($r.Json.resume) | $(@($r.Json.warnings) -join ';')"
  }
  PutJson $lf @{ v = 1; workspace = 'coordinator'; resume = $sessionFile; created = (NowMs) }
  $r = LaunchArgs $tmp $lf
  Check 'launch.json for another workspace: fresh start' ($null -eq $r.Json.resume -and @($r.Json.warnings).Count -eq 1) (@($r.Json.warnings) -join ';')
  PutJson $lf @{ v = 1; workspace = 'art'; resume = $sessionFile; created = ((NowMs) - 11 * 60000) }
  $r = LaunchArgs $tmp $lf
  Check 'launch.json older than 10 minutes: fresh start' ($null -eq $r.Json.resume -and @($r.Json.warnings).Count -eq 1) (@($r.Json.warnings) -join ';')
  [IO.File]::WriteAllText($lf, '{not json')
  $r = LaunchArgs $tmp $lf
  Check 'launch.json that is not JSON: fresh start' ($r.Exit -eq 0 -and $null -eq $r.Json.resume -and @($r.Json.warnings).Count -eq 1) (@($r.Json.warnings) -join ';')
  $r = LaunchArgs $tmp $lf -NotSafe
  Check '-LaunchFile outside safe mode: refused (exit 1)' ($r.Exit -ne 0 -and $r.Err -match 'safe-mode') $r.Exit
} finally {
  cmd.exe /d /c "rmdir `"$tmp\workspaces\junc`"" 2>$null | Out-Null
  Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
}

# ---------- 2. the switch through the settings app (staging, dry-run bot) ----------
Add-Type -AssemblyName System.Net.Http
$h = New-Object System.Net.Http.HttpClientHandler; $h.AllowAutoRedirect = $false; $h.UseCookies = $false
$c = New-Object System.Net.Http.HttpClient($h)
$script:cookie = $null
function Send($method, $path, $body = $null, [hashtable]$Headers = @{}, [switch]$NoApp) {
  $m = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod $method), "$base$path")
  if (-not $NoApp) { [void]$m.Headers.TryAddWithoutValidation('x-requested-with', 'settings-app'); [void]$m.Headers.TryAddWithoutValidation('Origin', $base) }
  if ($script:cookie) { [void]$m.Headers.TryAddWithoutValidation('Cookie', $script:cookie) }
  foreach ($k in $Headers.Keys) { [void]$m.Headers.TryAddWithoutValidation($k, $Headers[$k]) }
  if ($null -ne $body) { $m.Content = New-Object System.Net.Http.StringContent(($body | ConvertTo-Json -Depth 10 -Compress), [Text.Encoding]::UTF8, 'application/json') }
  $r = $c.SendAsync($m).GetAwaiter().GetResult()
  $hdr = @{}; foreach ($x in $r.Headers) { $hdr[$x.Key] = ($x.Value -join ', ') }
  $text = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  $json = $null; try { $json = $text | ConvertFrom-Json } catch {}
  [pscustomobject]@{ Status = [int]$r.StatusCode; Json = $json; Headers = $hdr }
}
function WaitOp([int]$Seconds = 90) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  do { Start-Sleep -Milliseconds 400; $r = Send GET '/api/botctl' } while (($r.Json.busy -or $r.Json.current.state -eq 'running') -and (Get-Date) -lt $deadline)
  $r.Json.current
}
$steps = { param($op) (@($op.steps | ForEach-Object step) -join ',') }
$dry = "$root\.local\botctl-dry.json"
$journal = "$root\.local\botctl.json"
$quietFile = "$root\.local\quiet.json"
$launchFile = "$root\.local\launch.json"
$id = 'sw' + (Get-Random -Maximum 99999)
$mv = 'mv' + (Get-Random -Maximum 99999)
$home2 = Join-Path $root "workspaces\$id"
$botHome = Join-Path $root 'bot'
$key = [IO.File]::ReadAllText("$root\.local\settings.key").Trim()
$r = Send POST '/auth/key' @{ key = $key }
$script:cookie = (($r.Headers['Set-Cookie']) -split ';')[0]
# A fresh journal: the hourly limit counts this test's switches only.
PutJson $journal @{ v = 1; current = $null; recent = @(); limited = @() }
$cfg0 = [IO.File]::ReadAllText("$root\bot.config.json") | ConvertFrom-Json
try {
  $r = Send GET '/api/botctl'
  Check 'botctl: the dry-run bot in safe mode, idle' ($r.Status -eq 200 -and $r.Json.executor -eq 'dry-run' -and -not $r.Json.busy) "$($r.Status) $($r.Json.executor)"
  $r = Send POST '/api/workspaces' @{ id = $id; template = 'blank' }
  Check 'a workspace to switch to' ($r.Status -eq 200) $r.Status
  $planted = Session "$root\claude-projects" $home2 '7f3c9a10-aaaa-4bbb-8ccc-0123456789ab.jsonl'
  $r = Send POST "/api/workspaces/$id/activate" @{ resume = 'auto' } -NoApp
  Check 'switch without the page headers: 403' ($r.Status -eq 403) $r.Status

  PutJson $dry @{ running = $true }
  $r = Send POST "/api/workspaces/$id/activate" @{ resume = 'auto'; force = $true }
  Check 'switch: accepted (202), runs in the background' ($r.Status -eq 202 -and $r.Json.op.state -eq 'running' -and $r.Json.op.wasRunning -eq $true) "$($r.Status) $($r.Json.op.state)"
  $op = WaitOp
  Check 'switch: done, in order: stop, flip, generate, launch, start, verify' ($op.state -eq 'done' -and (& $steps $op) -eq 'stop,flip,generate,launch,start,verify') "$($op.state) $(& $steps $op) $($op.error)"
  $cfg = [IO.File]::ReadAllText("$root\bot.config.json") | ConvertFrom-Json
  $last = ([IO.File]::ReadAllText($dry) | ConvertFrom-Json).lastLaunch
  Check 'switch: the workspace in use is the new one' ($cfg.activeWorkspace -eq $id -and (Send GET '/api/workspaces').Json.active -eq $id) $cfg.activeWorkspace
  Check 'switch: discord-bot.ps1 would start the bot in its folder, resuming its session' ($last.workspace -eq $id -and $last.cwd -eq $home2 -and $last.resume -eq $planted -and @($last.args) -contains '--resume') "$($last.cwd) | $($last.resume)"
  # Quiet outlives the switch by a short grace (audit v0.5.0 CR-1): the new session's online
  # notice can come after the check that saw the bot up. /internal/notify is what the bot's
  # notify hook calls, and it sends nothing while quiet.
  $q = $(if (Test-Path $quietFile) { [IO.File]::ReadAllText($quietFile) | ConvertFrom-Json } else { $null })
  $left = $(if ($q) { [long]$q.until - (NowMs) } else { -1 })
  Check 'switch: launch.json taken; quiet kept for at most 60 s more' (-not (Test-Path $launchFile) -and $q.op -eq $op.id -and $left -gt 0 -and $left -le 60000) "$(Test-Path $launchFile) $($q.op) $left"
  $r = Send POST '/internal/notify' @{ mode = 'online' } -Headers @{ 'x-settings-key' = $key } -NoApp
  Check 'quiet: the online notice right after the switch is not sent' ($r.Status -eq 200 -and $r.Json.quiet -eq $true -and $r.Json.sent -eq 0) "$($r.Status) quiet=$($r.Json.quiet)"
  Remove-Item -LiteralPath $quietFile -Force -ErrorAction SilentlyContinue

  $r = Send POST '/api/workspaces/coordinator/activate' @{ resume = 'fresh'; force = $true }
  $op = WaitOp
  $last = ([IO.File]::ReadAllText($dry) | ConvertFrom-Json).lastLaunch
  Check 'switch back: done, the repo folder, a fresh session' ($op.state -eq 'done' -and $last.cwd -eq $botHome -and $null -eq $last.resume -and @($last.args) -notcontains '--resume') "$($op.state) $($last.cwd) $($last.resume)"

  PutJson $dry @{ running = $true; failStart = @($id) }
  $r = Send POST "/api/workspaces/$id/activate" @{ force = $true }
  $op = WaitOp
  $cfg = [IO.File]::ReadAllText("$root\bot.config.json") | ConvertFrom-Json
  Check 'a start that fails: rolled back to the workspace it came from' ($op.state -eq 'rolled-back' -and $cfg.activeWorkspace -eq 'coordinator' -and (& $steps $op) -match 'rollback-flip,rollback-generate,rollback-launch,rollback-start,rollback-verify$' -and $op.error -match 'dry-run: start failed') "$($op.state) $($cfg.activeWorkspace) $(& $steps $op)"
  $q = $(if (Test-Path $quietFile) { [IO.File]::ReadAllText($quietFile) | ConvertFrom-Json } else { $null })
  Check 'rolled back: the bot runs again in the repo folder, quiet for the grace only' ((([IO.File]::ReadAllText($dry) | ConvertFrom-Json).lastLaunch.cwd) -eq $botHome -and $q.op -eq $op.id -and ([long]$q.until - (NowMs)) -le 60000) "$($q.op) $($op.id)"
  Remove-Item -LiteralPath $quietFile -Force -ErrorAction SilentlyContinue

  PutJson $dry @{ running = $true }
  [void][IO.Directory]::CreateDirectory("$root\logs")
  $auditTouch = "$root\logs\audit-switch-test.jsonl"
  [IO.File]::WriteAllText($auditTouch, "{}`n")
  $r = Send POST "/api/workspaces/$id/activate" @{}
  Check 'a bot that used a tool a moment ago: 409 asking to confirm' ($r.Status -eq 409 -and $r.Json.busy -eq $true) "$($r.Status) busy=$($r.Json.busy)"
  Remove-Item -LiteralPath $auditTouch -Force -ErrorAction SilentlyContinue

  PutJson $dry @{ running = $false }
  $r = Send POST "/api/workspaces/$id/activate" @{}
  $op = WaitOp
  Check 'bot off: flip and files only' ($op.state -eq 'done' -and (& $steps $op) -eq 'flip,generate' -and $op.wasRunning -eq $false) "$($op.state) $(& $steps $op)"
  $r = Send POST '/api/workspaces/coordinator/activate' @{}
  $op = WaitOp
  Check 'bot off: and back' ($op.state -eq 'done' -and ([IO.File]::ReadAllText("$root\bot.config.json") | ConvertFrom-Json).activeWorkspace -eq 'coordinator') $op.state
  $r = Send POST '/api/workspaces/coordinator/activate' @{}
  Check 'the workspace in use: 409' ($r.Status -eq 409) $r.Status

  # An operation the app did not finish waits for an owner.
  PutJson $journal @{ v = 1; current = @{ id = 'cut'; kind = 'switch'; actor = 'test'; from = 'coordinator'; to = $id; resume = 'fresh'; wasRunning = $false; flipped = $false; state = 'interrupted'; error = 'test'; startedAt = (NowMs); updatedAt = (NowMs); steps = @() }; recent = @(); limited = @() }
  $r = Send POST "/api/workspaces/$id/activate" @{}
  Check 'interrupted: a new switch waits (409)' ($r.Status -eq 409) $r.Status
  $r = Send POST '/api/botctl/resolve' @{ action = 'dismiss' }
  Check 'interrupted: dismissed' ($r.Status -eq 200 -and (Send GET '/api/botctl').Json.current.state -eq 'failed') $r.Status
  $r = Send POST '/api/botctl/resolve' @{ action = 'dismiss' }
  Check 'nothing interrupted: 409' ($r.Status -eq 409) $r.Status
  $r = Send POST '/api/botctl/resolve' @{ action = 'sideways' }
  Check 'resolve with an unknown action: 400' ($r.Status -eq 400) $r.Status

  # Moving a workspace out of the repo: a second legacy one, so staging's coordinator stays.
  $legacyDir = Join-Path $botHome $mv
  [void][IO.Directory]::CreateDirectory("$legacyDir\progress")
  [IO.File]::WriteAllText("$legacyDir\CLAUDE.md", "# moved`n")
  [IO.File]::WriteAllText("$legacyDir\progress\note.md", "n`n")
  [IO.File]::WriteAllText("$legacyDir\.bot.pid", '1')
  [void][IO.Directory]::CreateDirectory("$root\.local\move-test-target")
  cmd.exe /d /c "mklink /J `"$legacyDir\link`" `"$root\.local\move-test-target`"" | Out-Null
  $raw = [IO.File]::ReadAllText("$root\bot.config.json") | ConvertFrom-Json
  $raw.workspaces | Add-Member -NotePropertyName $mv -NotePropertyValue ([pscustomobject]@{ label = 'Move test'; home = "bot/$mv" }) -Force
  PutJson "$root\bot.config.json" $raw
  PutJson $dry @{ running = $true }
  $r = Send POST "/api/workspaces/$mv/move" @{}
  Check 'move: refused while the bot runs (409)' ($r.Status -eq 409) $r.Status
  PutJson $dry @{ running = $false }
  $r = Send POST "/api/workspaces/$mv/move" @{}
  $op = WaitOp
  $moved = Join-Path $root "workspaces\$mv"
  $raw = [IO.File]::ReadAllText("$root\bot.config.json") | ConvertFrom-Json
  $policy = [IO.File]::ReadAllText("$root\.local\workspaces\$mv\guard.json") | ConvertFrom-Json
  Check 'move: done (copy, check, flip, generate)' ($r.Status -eq 202 -and $op.state -eq 'done' -and (& $steps $op) -eq 'copy,check,flip,generate') "$($r.Status) $($op.state) $(& $steps $op) $($op.error)"
  Check 'move: files copied, no pid file, no link followed, old folder kept' ((Test-Path "$moved\progress\note.md") -and -not (Test-Path "$moved\.bot.pid") -and -not (Test-Path "$moved\link") -and (Test-Path "$legacyDir\CLAUDE.md")) '-'
  Check 'move: the workspace uses the new folder, its guard policy too' ($raw.workspaces.$mv.home -eq $moved -and $policy.home -eq $moved) "$($raw.workspaces.$mv.home) | $($policy.home)"
  $r = Send POST "/api/workspaces/$mv/move" @{}
  Check 'move: a workspace already outside the repo is refused (409)' ($r.Status -eq 409) $r.Status
} finally {
  # Back to the staging copy as it was: the same workspace in use, without the test's two.
  $now = [IO.File]::ReadAllText("$root\bot.config.json") | ConvertFrom-Json
  foreach ($k in @('activeWorkspace', 'workspace')) { if ($null -ne $cfg0.$k) { $now | Add-Member -NotePropertyName $k -NotePropertyValue $cfg0.$k -Force } }
  foreach ($x in @($id, $mv)) { if ($now.workspaces.PSObject.Properties[$x]) { $now.workspaces.PSObject.Properties.Remove($x) } }
  PutJson "$root\bot.config.json" $now
  foreach ($x in @($id, $mv)) { Remove-Item -LiteralPath "$root\.local\workspaces\$x" -Recurse -Force -ErrorAction SilentlyContinue }
  # The junction goes first, so nothing below follows it.
  cmd.exe /d /c "rmdir `"$botHome\$mv\link`"" 2>$null | Out-Null
  foreach ($d in @($home2, (Join-Path $root "workspaces\$mv"), (Join-Path $botHome $mv), "$root\.local\move-test-target", "$root\claude-projects")) {
    Remove-Item -LiteralPath $d -Recurse -Force -ErrorAction SilentlyContinue
  }
  Remove-Item -LiteralPath $dry, $quietFile, $launchFile -Force -ErrorAction SilentlyContinue
  PutJson $journal @{ v = 1; current = $null; recent = @(); limited = @() }
  [void](Send POST '/auth/logout' @{})
}
$results | Format-Table -AutoSize | Out-String -Width 220
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
