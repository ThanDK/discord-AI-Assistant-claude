<#
  Claude Code Discord bot manager for the official discord@claude-plugins-official channel plugin.

  Usage: .\discord-bot.ps1 <setup|check|invite|start|stop|restart|status|logs|state|settings|settings-stop>

    setup    Prompt for the bot token (hidden input), validate it with Discord, store it
             in ~/.claude/channels/discord/.env with an owner-only ACL.
    check    Validate token, intents, server membership; list text channels. Never prints the token.
    invite   Print the OAuth2 URL that adds the bot to the configured server.
    start    Launch `claude --channels plugin:discord@claude-plugins-official` in its own window.
    stop     Stop the bot session and its Bun MCP server.
    restart  stop + start.
    status   Show whether the bot is running and the current access policy.
    logs     Show the tail of the newest Discord MCP server log.
    state    Machine-readable status (JSON) for the settings app.
    settings Start the local settings app (127.0.0.1 only) and open it in the browser.
    settings-stop  Stop the settings app.
    boot     Start the settings app, and the bot too when autoStartBot is on (run at Windows sign-in).
    autostart-on / autostart-off  Add or remove the Startup-folder shortcut that runs `boot`.
    tunnel-start / tunnel-stop / tunnel-status  The settings app's Cloudflare quick tunnel, run as
             its own process so settings-app restarts keep the same public URL (used by the app).
    funnel-start / funnel-stop / funnel-status  Tailscale Funnel: the stable https://<name>.ts.net
             address (port 443) to the settings app's public listener, for Login with Discord.
#>
param(
  [Parameter(Position = 0)]
  [ValidateSet('setup', 'check', 'invite', 'start', 'run', 'stop', 'restart', 'status', 'logs', 'state', 'settings', 'settings-start', 'settings-stop', 'oauth-setup', 'boot', 'autostart-on', 'autostart-off', 'tunnel-start', 'tunnel-stop', 'tunnel-status', 'funnel-start', 'funnel-stop', 'funnel-status', 'env-check')]
  [string]$Command = 'status'
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Root       = $PSScriptRoot
$ConfigFile = Join-Path $Root 'bot.config.json'
# A fresh clone has only the example (the real file holds owner IDs and is git-ignored).
if (-not (Test-Path $ConfigFile)) { Copy-Item (Join-Path $Root 'bot.config.example.json') $ConfigFile }
# The settings app writes UTF-8 without BOM; PS 5.1 would read it as ANSI and mangle Thai text.
$Config     = Get-Content $ConfigFile -Raw -Encoding UTF8 | ConvertFrom-Json
# The bot's folder: exactly "bot" or one plain folder inside it. Same rule as validWorkspaceDir()
# in settings-app/lib/store.ts and the guard; tests/workspace-vectors.json holds all three to it.
# \z, not $: .NET's $ also matches before a final newline.
function Test-WorkspaceDir([object]$Dir) {
  ($Dir -is [string]) -and $Dir.Length -le 100 -and $Dir -cmatch '^bot(/[A-Za-z0-9_-][A-Za-z0-9._-]*)?\z'
}
# No key means the default folder; a value that is there must pass the rule.
$Workspace  = $Config.workspace
if ($null -eq $Workspace) { $Workspace = 'bot' }
if (-not (Test-WorkspaceDir $Workspace)) { throw "bot.config.json: workspace '$Workspace' must be bot or bot/<folder>" }
$BotDir     = Join-Path $Root $Workspace
$PidFile    = Join-Path $BotDir '.bot.pid'
# DISCORD_STATE_DIR only for a safe-mode test instance: a variable leaked into a normal shell
# must never send `setup` (the token) or a real bot to a test copy.
$StateDir   = $(if ($env:DISCORD_STATE_DIR -and $env:SETTINGS_SAFE -eq '1') { $env:DISCORD_STATE_DIR } else { Join-Path $env:USERPROFILE '.claude\channels\discord' })
$EnvFile    = Join-Path $StateDir '.env'
$AccessFile = Join-Path $StateDir 'access.json'
$Api        = 'https://discord.com/api/v10'
$SettingsServer = Join-Path $Root 'settings-app\server.ts'
$NotifyHook     = Join-Path $Root 'settings-app\hooks\notify.ts'
$KeyFile        = Join-Path $Root '.local\settings.key'
$SettingsPort   = $(if ($Config.settingsPort) { [int]$Config.settingsPort } else { 7878 })
$StartupShortcut = Join-Path ([Environment]::GetFolderPath('Startup')) 'Discord Coordinator.lnk'
$TunnelStateFile = Join-Path $Root '.local\tunnel.json'
$TunnelLog       = Join-Path $Root '.local\tunnel.log'
# The settings app's own stdout/stderr (ROADMAP 1.1): what Bun prints when the app crashes, or when
# it fails before its log (logs\app-<day>.jsonl) is open, is kept. Rotated at each start:
# .1 = the run before (the app reads its tail back at start), .2 = the one before that.
$LogDir          = Join-Path $Root 'logs'
$AppOut          = Join-Path $LogDir 'app-stdout.log'
$AppErr          = Join-Path $LogDir 'app-stderr.log'
# View Channels | Send Messages | Send Messages in Threads | Read Message History | Attach Files | Add Reactions
$Permissions = 274878008384
# Application flags: GATEWAY_MESSAGE_CONTENT (1<<18) or GATEWAY_MESSAGE_CONTENT_LIMITED (1<<19)
$MessageContentFlags = 262144 -bor 524288

function Update-SessionPath {
  # winget adds claude/bun to PATH, but already-running shells keep the old value.
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

# ---------- a clean environment for the processes this script starts (audit R-2) ----------
# The bot, the settings app and the CLI checks get only the variables named in
# settings-app/lib/child-env.json (shared with lib/script.ts), never this shell's own. A caller
# such as a Claude Code session carries CLAUDECODE, CLAUDE_CODE_SIMPLE (no plugins, so no Discord
# channel), ANTHROPIC_BASE_URL or an API key, which would change how the bot runs or who pays.
# Nothing here assigns $env:, because `& .\discord-bot.ps1` runs inside the caller's own session.
function Get-CleanEnv {
  $spec = [IO.File]::ReadAllText((Join-Path $Root 'settings-app\lib\child-env.json')) | ConvertFrom-Json
  $vars = @{}
  foreach ($name in @($spec.windows) + @($spec.tools)) {
    $v = [Environment]::GetEnvironmentVariable($name)
    if ($null -ne $v) { $vars[$name] = $v }
  }
  $vars['Path'] = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  # One shell for the bot: Git Bash. The PowerShell tool would be a second command language for
  # the guard hook to model (it evaluates "(expr)" arguments, for one).
  $vars['CLAUDE_CODE_USE_POWERSHELL_TOOL'] = '0'
  # Programs found by name never come from the current folder.
  $vars['NoDefaultCurrentDirectoryInExePath'] = '1'
  $vars
}

function New-CleanStartInfo([string]$Exe, [string]$Arguments, [string]$Dir) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo $Exe, $Arguments
  $psi.UseShellExecute = $false
  if ($Dir) { $psi.WorkingDirectory = $Dir }
  # .Environment (not .EnvironmentVariables) keeps the names' case, which Git Bash relies on for Path.
  $psi.Environment.Clear()
  $vars = Get-CleanEnv
  foreach ($k in $vars.Keys) { $psi.Environment[$k] = $vars[$k] }
  $psi
}

# Runs a console program with the clean environment and returns its standard output.
function Invoke-Clean([string]$Exe, [string]$Arguments) {
  $psi = New-CleanStartInfo $Exe $Arguments $null
  $psi.RedirectStandardOutput = $true
  $psi.CreateNoWindow = $true
  $p = [Diagnostics.Process]::Start($psi)
  $out = $p.StandardOutput.ReadToEnd()
  $p.WaitForExit()
  $out
}

# Starts a program in its own window (or hidden) with the clean environment and returns its PID.
# Start-Process can't take an environment in PowerShell 5.1, so a short-lived PowerShell that
# already has the clean one runs Start-Process; the launch spec it reads is removed first.
# That PowerShell also adds two variables of its own (PSExecutionPolicyPreference from
# -ExecutionPolicy, PSModulePath), removed right before Start-Process: only then, because the
# cmdlets before it (ConvertFrom-Json, Remove-Item) are found through PSModulePath (audit OPS-1).
# With $StdOut/$StdErr (both), the program's output is appended to those files: cmd.exe /d (no
# AutoRun) opens them and starts the program. Not Start-Process -RedirectStandard*: that creates
# the program with handle inheritance, so it would hold this function's own output pipe and the
# ReadToEnd below would wait for as long as the program runs (seen 2026-11-04: the deploy hung).
# Started this way (ShellExecute) nothing of ours is inherited. cmd.exe adds PROMPT to what the
# program gets; env-check probes both ways. Returns the PID of the program, or of that cmd.exe.
function Start-Clean([string]$Exe, [string[]]$ArgumentList, [string]$Dir, [string]$WindowStyle = 'Normal', [string]$StdOut = '', [string]$StdErr = '') {
  if ($StdOut) {
    # cmd expands %VAR% even inside quotes, and a quote would end the path early.
    foreach ($s in @($Exe, $StdOut, $StdErr) + @($ArgumentList)) { if ("$s".Contains('%')) { throw "Start-Clean: % in '$s'" } }
    foreach ($s in @($Exe, $StdOut, $StdErr)) { if ("$s".Contains('"')) { throw "Start-Clean: quote in '$s'" } }
    $line = '"' + $Exe + '" ' + (@($ArgumentList) -join ' ') + ' 1>>"' + $StdOut + '" 2>>"' + $StdErr + '"'
    $Exe = Join-Path ([Environment]::SystemDirectory) 'cmd.exe'
    $ArgumentList = @('/d', '/s', '/c', ('"' + $line + '"'))
  }
  $ps = Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe'
  $inner = '$ProgressPreference = ''SilentlyContinue''; $s = $env:CLEAN_LAUNCH | ConvertFrom-Json; Remove-Item Env:CLEAN_LAUNCH; ' +
    '$a = @{ FilePath = $s.exe; WorkingDirectory = $s.dir; WindowStyle = $s.style; PassThru = $true }; ' +
    'if (@($s.args).Count) { $a.ArgumentList = [string[]]@($s.args) }; ' +
    'Remove-Item Env:PSExecutionPolicyPreference, Env:PSModulePath -ErrorAction SilentlyContinue; (Start-Process @a).Id'
  $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($inner))
  $psi = New-CleanStartInfo $ps "-NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand $enc" $Dir
  $psi.Environment['CLEAN_LAUNCH'] = ConvertTo-Json -Compress -InputObject @{ exe = $Exe; args = @($ArgumentList); dir = $Dir; style = $WindowStyle }
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.CreateNoWindow = $true
  $p = [Diagnostics.Process]::Start($psi)
  $err = $p.StandardError.ReadToEndAsync()
  $out = $p.StandardOutput.ReadToEnd()
  $p.WaitForExit()
  if ($p.ExitCode -ne 0) { throw "Could not start $Exe (exit code $($p.ExitCode)): $($err.Result.Trim())" }
  [int](@($out.Trim() -split "`r?`n")[-1])
}

# Which variable names a process started by this script receives (names only, never values),
# checked against the allowlist: exit 1 when any name outside child-env.json's windows + tools and
# the fixed names Get-CleanEnv sets appears (PROMPT: cmd.exe, the probe, adds it itself), or when
# one of those fixed names is missing (then the probe read nothing and proved nothing).
# Probed both ways Start-Clean launches: plain (the bot's window) and with stdout/stderr going to
# files (the settings app, ROADMAP 1.1).
function Get-ProbeNames([switch]$Redirect) {
  $tmp = [IO.Path]::GetTempFileName()
  try {
    $cmd = Join-Path ([Environment]::SystemDirectory) 'cmd.exe'
    # Redirected: `set` prints to the stdout file, exactly the way the app's output is kept.
    if ($Redirect) { $file = "$tmp.out"; $null = Start-Clean $cmd @('/d', '/c', 'set') ([IO.Path]::GetTempPath()) 'Hidden' $file "$tmp.err" }
    else { $file = $tmp; $null = Start-Clean $cmd @('/d', '/c', "set > `"$tmp`"") ([IO.Path]::GetTempPath()) 'Hidden' }
    for ($i = 0; $i -lt 50 -and (-not (Test-Path $file) -or (Get-Item $file).Length -eq 0); $i++) { Start-Sleep -Milliseconds 100 }
    Start-Sleep -Milliseconds 200
    @(Get-Content $file | ForEach-Object { ($_ -split '=', 2)[0] } | Where-Object { $_ })
  } finally { Remove-Item $tmp, "$tmp.out", "$tmp.err" -ErrorAction SilentlyContinue }
}
function Test-CleanEnv {
  $names = @(Get-ProbeNames)
  $redirected = @(Get-ProbeNames -Redirect)
  $spec = [IO.File]::ReadAllText((Join-Path $Root 'settings-app\lib\child-env.json')) | ConvertFrom-Json
  $fixed = @('Path', 'CLAUDE_CODE_USE_POWERSHELL_TOOL', 'NoDefaultCurrentDirectoryInExePath')
  $allowed = @($spec.windows) + @($spec.tools) + $fixed + @('PROMPT')
  # Case-sensitive: the child gets each name exactly as the allowlist spells it (Git Bash needs Path).
  $unexpected = @(@($names) + @($redirected) | Where-Object { $allowed -cnotcontains $_ } | Select-Object -Unique)
  $missing = @($fixed | Where-Object { ($names -cnotcontains $_) -or ($redirected -cnotcontains $_) })
  $claude = Get-Command claude -ErrorAction SilentlyContinue
  $auth = $(if ($claude) { (Invoke-Clean $claude.Source 'auth status') | ConvertFrom-Json } else { $null })
  ConvertTo-Json -Compress -InputObject @{ names = $names; redirectedNames = $redirected.Count; unexpected = $unexpected; missing = $missing; claudeLoggedIn = [bool]$auth.loggedIn; authMethod = "$($auth.authMethod)" }
  if ($unexpected.Count -or $missing.Count) { exit 1 }
}

function Get-Token {
  if (-not (Test-Path $EnvFile)) { return $null }
  foreach ($line in [IO.File]::ReadAllLines($EnvFile)) {
    if ($line -match '^DISCORD_BOT_TOKEN=(.+)$') { return $Matches[1].Trim() }
  }
  return $null
}

function Invoke-Discord([string]$Path, [string]$Token) {
  $result = Invoke-RestMethod -Uri "$Api$Path" -Headers @{
    Authorization = "Bot $Token"
    'User-Agent'  = 'DiscordBot (claude-code-channel-setup, 1.0)'
  }
  # PS 5.1 emits a JSON array as one pipeline object; re-emitting the variable enumerates it.
  $result
}

function Get-HttpStatus($ErrorRecord) {
  $resp = $ErrorRecord.Exception.Response
  if ($resp) { return [int]$resp.StatusCode }
  return $ErrorRecord.Exception.Message
}

function Save-Config {
  # Re-read first so a change the settings app made meanwhile isn't overwritten, then write
  # UTF-8 without BOM to a temp file and swap it in (the app never sees a half-written file).
  $fresh = Get-Content $ConfigFile -Raw -Encoding UTF8 | ConvertFrom-Json
  $fresh | Add-Member -NotePropertyName clientId -NotePropertyValue $Config.clientId -Force
  $tmp = "$ConfigFile.$PID.tmp"
  [IO.File]::WriteAllText($tmp, ($fresh | ConvertTo-Json -Depth 10), (New-Object Text.UTF8Encoding $false))
  # File.Replace swaps in one step; Move-Item -Force on PS 5.1 deletes the target first, and in
  # that gap the settings app would read a missing config as defaults (no owners).
  [IO.File]::Replace($tmp, $ConfigFile, $null)
}

function Protect-EnvFile {
  # server.ts chmods .env to 0600, which is a no-op on Windows; restrict the ACL to the current user.
  $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  $null = & icacls.exe $EnvFile /inheritance:r /grant:r "*${sid}:(F)"
  if ($LASTEXITCODE -ne 0) { throw "icacls failed to lock down $EnvFile" }
}

function Read-Access {
  if (-not (Test-Path $AccessFile)) {
    return [pscustomobject]@{ dmPolicy = 'pairing'; allowFrom = @(); groups = [pscustomobject]@{}; pending = [pscustomobject]@{} }
  }
  Get-Content $AccessFile -Raw | ConvertFrom-Json
}

function Invoke-Setup {
  New-Item -ItemType Directory -Force $StateDir | Out-Null
  while ($true) {
    $secure = Read-Host 'Paste the Discord bot token (input is hidden)' -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    $token = ($token -replace '^\s*Bot\s+', '').Trim()
    if (-not $token) { Write-Host 'Nothing entered, try again.' -ForegroundColor Yellow; continue }
    try {
      $me = Invoke-Discord '/users/@me' $token
      break
    } catch {
      Write-Host "Discord rejected that token (HTTP $(Get-HttpStatus $_)). Copy a fresh one from Developer Portal > Bot > Reset Token." -ForegroundColor Red
    }
  }
  # LF and no BOM: server.ts splits on "\n" and matches ^(\w+)=(.*)$, so a CR or BOM would corrupt the token.
  [IO.File]::WriteAllText($EnvFile, "DISCORD_BOT_TOKEN=$token`n", (New-Object Text.UTF8Encoding $false))
  Protect-EnvFile
  $token = $null
  Write-Host "Token saved for bot '$($me.username)' (id $($me.id)). File is readable only by your Windows account." -ForegroundColor Green
  Invoke-Check
}

function Invoke-Check {
  $token = Get-Token
  if (-not $token) { throw "No token in $EnvFile. Run: .\discord-bot.ps1 setup" }

  $me     = Invoke-Discord '/users/@me' $token
  $app    = Invoke-Discord '/oauth2/applications/@me' $token
  $guilds = @(Invoke-Discord '/users/@me/guilds' $token)
  $guild  = $guilds | Where-Object { $_.id -eq $Config.guildId } | Select-Object -First 1

  if (-not $Config.clientId) { $Config.clientId = $app.id; Save-Config }

  $channels = @()
  if ($guild) {
    $channels = @(Invoke-Discord "/guilds/$($Config.guildId)/channels" $token |
      Where-Object { $_.type -eq 0 -or $_.type -eq 5 } | Sort-Object position |
      ForEach-Object { [pscustomobject]@{ id = $_.id; name = $_.name } })
  }

  $access = Read-Access
  [pscustomobject]@{
    bot                  = $me.username
    botUserId            = $me.id
    clientId             = $app.id
    clientIdMatches      = ($app.id -eq $Config.clientId)
    messageContentIntent = (([int64]$app.flags -band $MessageContentFlags) -ne 0)
    publicBot            = $app.bot_public
    guildId              = $Config.guildId
    inGuild              = [bool]$guild
    guildName            = $(if ($guild) { $guild.name } else { $null })
    textChannels         = $channels
    dmPolicy             = $access.dmPolicy
    allowFrom            = @($access.allowFrom)
    groups               = $access.groups
  } | ConvertTo-Json -Depth 5
}

function Get-InviteUrl {
  $clientId = $Config.clientId
  if (-not $clientId) {
    $token = Get-Token
    if (-not $token) { throw 'No clientId in bot.config.json and no token to look it up. Run setup first.' }
    $clientId = (Invoke-Discord '/oauth2/applications/@me' $token).id
    $Config.clientId = $clientId; Save-Config
  }
  "https://discord.com/oauth2/authorize?client_id=$clientId&scope=bot&permissions=$Permissions&integration_type=0&guild_id=$($Config.guildId)&disable_guild_select=true"
}

function Get-ProcessTree($All, [int]$ParentId, $Seen = @{}) {
  # Windows reuses PIDs, so a child can carry its dead ancestor's id: never visit a process twice.
  foreach ($child in $All | Where-Object { $_.ParentProcessId -eq $ParentId }) {
    if ($Seen.ContainsKey([int]$child.ProcessId)) { continue }
    $Seen[[int]$child.ProcessId] = $true
    $child
    Get-ProcessTree $All $child.ProcessId $Seen
  }
}

function Test-HasClaudeAncestor($ById, $Proc) {
  $seen = @{}
  $parentId = [int]$Proc.ParentProcessId
  while ($ById.ContainsKey($parentId) -and -not $seen.ContainsKey($parentId)) {
    $seen[$parentId] = $true
    $parent = $ById[$parentId]
    if ($parent.Name -eq 'claude.exe') { return $true }
    $parentId = [int]$parent.ParentProcessId
  }
  return $false
}

function Get-BotProcesses {
  # The bot is the claude.exe launched with --channels for this plugin; its Bun MCP server runs underneath it.
  $all = @(Get-CimInstance Win32_Process)
  $byId = @{}
  foreach ($p in $all) { $byId[[int]$p.ProcessId] = $p }
  $roots = @($all | Where-Object { $_.Name -eq 'claude.exe' -and $_.CommandLine -like "*--channels*$($Config.channelPlugin)*" })
  # Bun servers whose claude parent died still hold a gateway connection with the same token.
  $orphans = @($all | Where-Object {
      $_.Name -eq 'bun.exe' -and $_.CommandLine -match 'claude-plugins-official[\\/]+discord' -and
      -not (Test-HasClaudeAncestor $byId $_)
    })
  [pscustomobject]@{
    Roots   = $roots
    Servers = @($roots + $orphans | ForEach-Object { Get-ProcessTree $all $_.ProcessId } | Where-Object { $_.Name -eq 'bun.exe' })
    Orphans = $orphans
  }
}

function Start-Bot([switch]$Foreground) {
  # Two starts at once (autostart + a click, two owners) would both pass the "already running?"
  # check and launch two bots on one token: double replies and double Claude usage.
  $lock = Enter-BotLock 0
  if (-not $lock) { throw 'Another start or stop of the bot is already in progress.' }
  try { Start-BotLocked -Foreground:$Foreground } finally { $lock.ReleaseMutex(); $lock.Dispose() }
}

function Start-BotLocked([switch]$Foreground) {
  $procs = Get-BotProcesses
  if ($procs.Roots.Count) { Write-Host "Bot is already running (PID $($procs.Roots.ProcessId -join ', '))."; return }
  if ($procs.Orphans.Count) { Stop-BotLocked }

  Update-SessionPath
  if (-not (Get-Token)) { throw "No token yet. Run: .\discord-bot.ps1 setup" }
  $claude = (Get-Command claude -ErrorAction Stop).Source
  $null = Get-Command bun -ErrorAction Stop # the plugin's MCP server runs on Bun

  # Checked with the same clean environment the bot gets, so the answer is the bot's.
  $auth = (Invoke-Clean $claude 'auth status') | ConvertFrom-Json
  if ($auth.loggedIn -and "$($auth.authMethod)" -cne 'claude.ai') {
    # Free must stay free: an API key or another provider bills per token (audit R-2).
    throw "Claude Code is signed in with '$($auth.authMethod)', not a claude.ai subscription. The bot only runs on the subscription."
  }
  if (-not $auth.loggedIn) {
    # The settings app runs this hidden, where an interactive login would hang.
    if ($env:DISCORD_BOT_NONINTERACTIVE) { throw 'Claude Code CLI is not logged in. Run start-bot.cmd once to log in.' }
    Write-Host 'Claude Code CLI is not logged in; starting login (a browser window will open).' -ForegroundColor Yellow
    & $claude auth login
  }

  # Discord senders can steer this session, so it never gets the user's Chrome, and
  # every tool call outside the allowlist waits for an owner's approval (manual mode).
  # bot.config.json can be edited by hand, so every value that reaches the command line is
  # checked against the same fixed lists the settings app enforces (server.ts), before anything
  # starts: a hand-written bypassPermissions must never get through.
  $plugin = $(if ($Config.channelPlugin) { "$($Config.channelPlugin)" } else { 'plugin:discord@claude-plugins-official' })
  $mode   = $(if ($Config.permissionMode) { "$($Config.permissionMode)" } else { 'manual' })
  if ($plugin -cne 'plugin:discord@claude-plugins-official') { throw "bot.config.json: channelPlugin must be plugin:discord@claude-plugins-official" }
  if ($mode -cnotin 'manual', 'dontAsk', 'auto') { throw "bot.config.json: permissionMode '$mode' is not allowed (manual, dontAsk or auto)" }
  if ($Config.model -and "$($Config.model)" -cnotin 'opus', 'sonnet', 'haiku', 'fable') { throw "bot.config.json: model '$($Config.model)' is not allowed" }
  if ($Config.effort -and "$($Config.effort)" -cnotin 'low', 'medium', 'high', 'xhigh', 'max') { throw "bot.config.json: effort '$($Config.effort)' is not allowed" }
  if ($Config.sessionName -and "$($Config.sessionName)" -cnotmatch '^[A-Za-z0-9._-]{1,40}$') { throw "bot.config.json: sessionName must be 1-40 of A-Z a-z 0-9 . _ -" }
  # The SessionStart hook DMs the owner a link to the settings app, so bring it up first.
  Start-SettingsApp
  $botArgs = @('--channels', $plugin, '--no-chrome', '--permission-mode', $mode)
  if ($Config.model) { $botArgs += '--model', $Config.model }
  if ($Config.effort) { $botArgs += '--effort', $Config.effort }
  if ($Config.sessionName) { $botArgs += '-n', $Config.sessionName }
  # The values in $botArgs were checked against fixed lists above, so none holds a space or quote.
  if ($Foreground) {
    # Run inside the current console (e.g. the Claude app's Terminal panel) instead of a new window.
    $p = [Diagnostics.Process]::Start((New-CleanStartInfo $claude ($botArgs -join ' ') $BotDir))
    $p.WaitForExit()
    return
  }
  $botPid = Start-Clean $claude $botArgs $BotDir 'Normal'
  Set-Content -Path $PidFile -Value $botPid
  Write-Host "Bot started in a new window (PID $botPid). Keep that window open; closing it takes the bot offline." -ForegroundColor Green
}

function Enter-BotLock([int]$WaitMs) {
  # One lock for start and stop: a stop that arrives while a start is still checking waits for
  # it and then stops what it started, instead of finding nothing and letting the bot come up.
  $m = New-Object System.Threading.Mutex($false, 'Local\DiscordCoordinatorBotStart')
  try { $got = $m.WaitOne($WaitMs) } catch [System.Threading.AbandonedMutexException] { $got = $true } # holder was killed
  if (-not $got) { $m.Dispose(); return $null }
  return $m
}

function Stop-Bot {
  $lock = Enter-BotLock 45000
  if (-not $lock) { throw 'A start of the bot is still running; try again in a moment.' }
  try { Stop-BotLocked } finally { $lock.ReleaseMutex(); $lock.Dispose() }
}

function Stop-BotLocked {
  $procs = Get-BotProcesses
  $targets = @($procs.Roots + $procs.Orphans)
  if (-not $targets.Count) { Write-Host 'Bot is not running.'; Remove-Item $PidFile -ErrorAction SilentlyContinue; return }
  $botSettings = Join-Path $BotDir '.claude\settings.json'
  $notify = $procs.Roots.Count -and (Test-Path $botSettings) -and ((Get-Content $botSettings -Raw) -match 'hooks/notify\.ts')
  foreach ($t in $targets) {
    # /T takes the Bun MCP server down with its claude parent.
    $null = & taskkill.exe /PID $t.ProcessId /T /F
  }
  Remove-Item $PidFile -ErrorAction SilentlyContinue
  Write-Host "Stopped $($targets.Count) bot process tree(s)." -ForegroundColor Green
  # Killing skips SessionEnd hooks, so the offline notice is sent from here: after the kill (a
  # slow Discord can't delay or abort the stop) and in the background (the caller's timeout
  # can't cut it off halfway and trigger a second, fallback DM).
  if ($notify) {
    Update-SessionPath
    Start-Process -FilePath (Get-Command bun).Source -ArgumentList ('"' + $NotifyHook + '"'), 'offline' -WindowStyle Hidden
  }
}

function Show-Status {
  $procs = Get-BotProcesses
  $access = Read-Access
  if ($procs.Roots.Count) {
    $started = $procs.Roots | ForEach-Object { $_.CreationDate } | Sort-Object | Select-Object -First 1
    Write-Host "Bot: RUNNING (claude PID $($procs.Roots.ProcessId -join ', '), since $started)" -ForegroundColor Green
    if ($procs.Servers.Count) { Write-Host "Discord MCP server: up (bun PID $($procs.Servers.ProcessId -join ', '))" }
    else { Write-Host 'Discord MCP server: NOT running. Check the bot window, or run: .\discord-bot.ps1 logs' -ForegroundColor Yellow }
  } else {
    Write-Host 'Bot: STOPPED' -ForegroundColor Yellow
  }
  if ($procs.Orphans.Count) { Write-Host "Orphaned Discord servers: $($procs.Orphans.Count) (run stop to clean up)" -ForegroundColor Yellow }
  Write-Host "Token: $(if (Get-Token) { 'set' } else { 'NOT set (run setup)' })"
  $groupCount = @($access.groups.PSObject.Properties).Count
  $allowCount = @($access.allowFrom | Where-Object { $_ }).Count
  Write-Host "DM policy: $($access.dmPolicy) | allowed users: $allowCount | guild channels: $groupCount"
}

function Get-BotState {
  # JSON only: the settings app parses stdout, so nothing here may Write-Host.
  $procs = Get-BotProcesses
  $since = $null
  if ($procs.Roots.Count) { $since = ($procs.Roots | ForEach-Object { $_.CreationDate } | Sort-Object | Select-Object -First 1).ToString('o') }
  [pscustomobject]@{
    running    = [bool]$procs.Roots.Count
    serverUp   = [bool]$procs.Servers.Count
    claudePids = @($procs.Roots | ForEach-Object { $_.ProcessId })
    serverPids = @($procs.Servers | ForEach-Object { $_.ProcessId })
    orphans    = $procs.Orphans.Count
    since      = $since
    tokenSet   = [bool](Get-Token)
  } | ConvertTo-Json -Compress
}

function Test-SettingsApp {
  try { (Invoke-WebRequest -Uri "http://127.0.0.1:$SettingsPort/health" -UseBasicParsing -TimeoutSec 2).Content -eq 'ok' } catch { $false }
}

function Start-SettingsApp {
  if (Test-SettingsApp) { return }
  Update-SessionPath
  $bun = (Get-Command bun -ErrorAction Stop).Source
  # The app depends on pinned packages (package.json + bun.lock). Install exactly the locked
  # versions, never newer ones, whenever bun.lock differs from the one last installed: a fresh
  # clone, and also a pull that added a package to an existing node_modules (the app would not start).
  $appDir = Split-Path $SettingsServer
  $lockHash = (Get-FileHash (Join-Path $appDir 'bun.lock') -Algorithm SHA256).Hash
  $stamp = Join-Path $appDir 'node_modules\.installed-lock.sha256'
  $installed = if (Test-Path $stamp) { ([IO.File]::ReadAllText($stamp)).Trim() } else { '' }
  if ($installed -ne $lockHash) {
    # bun prints progress on stderr; under 'Stop' a redirected stderr line would throw, so the
    # exit code alone decides.
    Push-Location $appDir
    $eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { & $bun install --frozen-lockfile 2>&1 | Out-Null; $code = $LASTEXITCODE } finally { $ErrorActionPreference = $eap; Pop-Location }
    if ($code -ne 0) { throw 'bun install --frozen-lockfile failed' }
    [IO.File]::WriteAllText($stamp, $lockHash)
  }
  # Full path in the command line keeps it distinguishable from the plugin's own `bun server.ts`.
  # Clean environment: the app passes it on to this script, and so to the bot (audit R-2).
  # Its stdout/stderr go to logs\ (ROADMAP 1.1), so a crash or a failed start leaves a trace.
  $out = Step-AppConsoleLogs
  $null = Start-Clean $bun @('"' + $SettingsServer + '"') (Split-Path $SettingsServer) 'Hidden' $out[0] $out[1]
  # Up to 30 s: right after Windows sign-in (cold disk, antivirus scanning bun) 5 s was not enough
  # and the hidden autostart gave up before starting the bot.
  for ($i = 0; $i -lt 120; $i++) {
    Start-Sleep -Milliseconds 250
    if (Test-SettingsApp) { return }
  }
  $tail = if (Test-Path $out[1]) { (Get-Content $out[1] -Tail 15 -Encoding UTF8) -join "`n" } else { '' }
  throw "Settings app did not come up on port $SettingsPort. Last lines of $($out[1]):`n$tail"
}

# Moves the last run's non-empty stdout/stderr to .1 (and .1 to .2) and returns the two files the
# new run writes. A file still held open (a stray app process) is left alone and the new run gets
# its own pair, named by time.
function Step-AppConsoleLogs {
  if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Force $LogDir | Out-Null }
  try {
    foreach ($f in @($AppOut, $AppErr)) {
      if (-not (Test-Path $f) -or (Get-Item $f).Length -eq 0) { continue }
      $one = $f -replace '\.log$', '.1.log'
      $two = $f -replace '\.log$', '.2.log'
      if (Test-Path $two) { [IO.File]::Delete($two) }
      if (Test-Path $one) { [IO.File]::Move($one, $two) }
      [IO.File]::Move($f, $one)
    }
    return @($AppOut, $AppErr)
  } catch {
    $stamp = [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss', [Globalization.CultureInfo]::InvariantCulture)
    return @(($AppOut -replace '\.log$', ".$stamp.log"), ($AppErr -replace '\.log$', ".$stamp.log"))
  }
}

# One line in the app's own log (same format as settings-app/lib/devlog.ts) for what only this
# script sees, e.g. settings-stop killing app processes. ASCII fields only; never fails the caller.
function Write-AppLogLine([string]$Level, [string]$Event, [hashtable]$Fields) {
  try {
    if (-not (Test-Path $LogDir)) { return }
    $now = [DateTime]::UtcNow
    $inv = [Globalization.CultureInfo]::InvariantCulture
    $o = [ordered]@{ time = $now.ToString('yyyy-MM-ddTHH:mm:ss.fffZ', $inv); level = $Level; event = $Event }
    foreach ($k in $Fields.Keys) { $o[$k] = $Fields[$k] }
    $file = Join-Path $LogDir ('app-' + $now.ToString('yyyy-MM-dd', $inv) + '.jsonl')
    [IO.File]::AppendAllText($file, (ConvertTo-Json -Compress -Depth 4 -InputObject $o) + "`n", (New-Object Text.UTF8Encoding($false)))
  } catch {}
}

function Open-SettingsApp {
  Start-SettingsApp
  $key = (Get-Content $KeyFile -Raw).Trim()
  Start-Process "http://127.0.0.1:$SettingsPort/#k=$key"
  Write-Host "Settings app: http://127.0.0.1:$SettingsPort (opened in your browser)" -ForegroundColor Green
}

function Stop-SettingsApp {
  # Ask the app to put listen windows back to "mention first" before it goes (audit R-5): killed
  # outright, a channel inside a window keeps hearing every message until the app is back.
  if ((Test-SettingsApp) -and (Test-Path $KeyFile)) {
    try {
      $key = ([IO.File]::ReadAllText($KeyFile)).Trim()
      $null = Invoke-WebRequest -Uri "http://127.0.0.1:$SettingsPort/internal/shutdown" -Method Post -Headers @{ 'x-settings-key' = $key } -UseBasicParsing -TimeoutSec 5
      for ($i = 0; $i -lt 20 -and (Test-SettingsApp); $i++) { Start-Sleep -Milliseconds 250 }
    } catch { Write-Host 'The settings app did not answer the shutdown request; stopping it anyway.' -ForegroundColor Yellow }
  }
  $procs = @(Get-CimInstance Win32_Process -Filter "Name='bun.exe'" | Where-Object { $_.CommandLine -like '*settings-app*server.ts*' })
  $killed = @()
  # No 2> on taskkill: under 'Stop', PS 5.1 turns a redirected stderr line into a thrown error.
  foreach ($p in $procs) { $null = & taskkill.exe /PID $p.ProcessId /T /F; if ($LASTEXITCODE -eq 0) { $killed += [int]$p.ProcessId } }
  # Killed outright = no stop line of their own: say who did it. This kills every app process,
  # a staging copy too (R-19), which is how an outage can come from another session's command.
  if ($killed.Count) {
    $me = Get-CimInstance Win32_Process -Filter "ProcessId=$PID" -ErrorAction SilentlyContinue
    $parent = if ($me) { Get-CimInstance Win32_Process -Filter "ProcessId=$($me.ParentProcessId)" -ErrorAction SilentlyContinue } else { $null }
    Write-AppLogLine 'warn' 'app.killed' @{ source = 'discord-bot.ps1 settings-stop'; pids = $killed; caller = "$($parent.Name) (pid $($me.ParentProcessId))" }
  }
  Write-Host "Stopped settings app ($($procs.Count) process)."
}

function Set-Autostart([bool]$On) {
  if (-not $On) { Remove-Item $StartupShortcut -ErrorAction SilentlyContinue; return }
  $lnk = (New-Object -ComObject WScript.Shell).CreateShortcut($StartupShortcut)
  # The system's own PowerShell by full path: a name lookup could pick a powershell.exe planted
  # in the current folder or earlier on PATH, and this shortcut runs at every sign-in (audit R-21).
  # SystemDirectory comes from Windows itself (not PATH or env), and $PSHOME would be pwsh 7's folder there.
  $lnk.TargetPath = Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe'
  $lnk.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`" boot"
  $lnk.WorkingDirectory = $Root
  $lnk.WindowStyle = 7 # minimized
  $lnk.Description = 'Start the Discord coordinator settings app (and bot)'
  $lnk.Save()
}

function Set-OAuthSecret {
  # The Discord application's OAuth2 Client Secret for "Login with Discord". Typed here, hidden,
  # and stored only in the owner-only .local folder: it never goes through a chat or into git.
  Write-Host 'Discord Developer Portal -> your application -> OAuth2 -> Client Secret (Reset Secret if you never copied it).'
  $secure = Read-Host -AsSecureString 'Paste the Client Secret (input is hidden)'
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
  if ($plain -notmatch '^[A-Za-z0-9_-]{20,64}$') { throw 'That does not look like a Discord client secret (20-64 letters, digits, - or _).' }
  $dir = Join-Path $Root '.local'
  New-Item -ItemType Directory -Force $dir | Out-Null
  [IO.File]::WriteAllText((Join-Path $dir 'discord-oauth-secret'), $plain, (New-Object Text.UTF8Encoding $false))
  Write-Host 'Saved to .local\discord-oauth-secret (owner-only folder, git-ignored). Login with Discord is ready once the redirect is registered.' -ForegroundColor Green
}

function Find-Cloudflared {
  $c = Get-Command cloudflared -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  foreach ($p in 'C:\Program Files (x86)\cloudflared\cloudflared.exe', 'C:\Program Files\cloudflared\cloudflared.exe') { if (Test-Path $p) { return $p } }
  return $null
}

# Only tunnels pointed at this settings app; other cloudflared tunnels on the PC are left alone.
function Get-OurTunnels {
  @(Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" | Where-Object { $_.CommandLine -like "*--url http://127.0.0.1:$SettingsPort*" })
}

function Start-Tunnel {
  Update-SessionPath
  $cf = Find-Cloudflared
  if (-not $cf) { throw 'cloudflared is not installed (winget install Cloudflare.cloudflared)' }
  foreach ($t in Get-OurTunnels) { Stop-Process -Id $t.ProcessId -Force -ErrorAction SilentlyContinue }
  Remove-Item $TunnelLog, "$TunnelLog.out" -ErrorAction SilentlyContinue
  # Started from this short-lived script, cloudflared is not a child of the settings app, so
  # restarting the app (taskkill /T on it) leaves the tunnel and its URL in place.
  $cfArgs = @('tunnel', '--no-autoupdate', '--url', "http://127.0.0.1:$SettingsPort")
  # Cloudflare's own email one-time-PIN gate in front of the app (Protected Quick Tunnels,
  # cloudflared 2026.9.3+). Start-Process joins arguments unquoted, so only plain addresses
  # pass; the settings app validates the same pattern before saving.
  # Lowercased and matched case-sensitively, exactly like remoteEmails() in lib/store.ts.
  $mails = @($Config.remoteEmails | ForEach-Object { "$_".Trim().ToLower() } | Where-Object { $_ -cmatch '^(\*|[a-z0-9._%+-]+)@[a-z0-9.-]+\.[a-z]{2,}$' })
  if ($mails.Count) {
    # An older cloudflared would exit on the unknown flag and the app would keep restarting it.
    $ver = [regex]::Match((& $cf --version 2>&1 | Out-String), '(\d+)\.(\d+)\.(\d+)').Value
    if (-not $ver -or [version]$ver -lt [version]'2026.9.3') { throw "The email gate needs cloudflared 2026.9.3 or newer (found $ver). Run: winget upgrade Cloudflare.cloudflared" }
    $cfArgs += '--allowed-mail', ($mails -join ',')
  }
  $p = Start-Process -FilePath $cf -ArgumentList $cfArgs `
    -WindowStyle Hidden -RedirectStandardError $TunnelLog -RedirectStandardOutput "$TunnelLog.out" -PassThru
  $state = @{ pid = $p.Id; log = $TunnelLog; startedAt = (Get-Date).ToString('o'); mails = ($mails -join ',') } | ConvertTo-Json -Compress
  [IO.File]::WriteAllText($TunnelStateFile, $state, (New-Object Text.UTF8Encoding $false))
}

function Stop-Tunnel {
  foreach ($t in Get-OurTunnels) { Stop-Process -Id $t.ProcessId -Force -ErrorAction SilentlyContinue }
  Remove-Item $TunnelStateFile -ErrorAction SilentlyContinue
}

function Get-TunnelStatus {
  # JSON only (parsed by the settings app).
  $state = $null
  if (Test-Path $TunnelStateFile) { $state = Get-Content $TunnelStateFile -Raw | ConvertFrom-Json }
  $ours = Get-OurTunnels
  [pscustomobject]@{
    pid     = $(if ($state) { $state.pid } else { $null })
    alive   = [bool]($state -and ($ours | Where-Object { $_.ProcessId -eq $state.pid }))
    running = @($ours | ForEach-Object { $_.ProcessId })
  } | ConvertTo-Json -Compress
}

function Find-Tailscale {
  $c = Get-Command tailscale -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  $p = 'C:\Program Files\Tailscale\tailscale.exe'
  if (Test-Path $p) { return $p }
  return $null
}

# Funnel points the machine's https://<name>.ts.net (port 443) at the settings app's public
# listener, which trusts nothing from headers. Port 443 is the only Funnel port Discord's
# redirect needs; a 443 config pointing elsewhere is not ours and is never replaced or removed.
$PublicPort = $(if ($env:SETTINGS_PUBLIC_PORT) { [int]$env:SETTINGS_PUBLIC_PORT } elseif ($Config.publicPort) { [int]$Config.publicPort } else { $SettingsPort + 1 })
$FunnelTarget = "http://127.0.0.1:$PublicPort"

function Get-FunnelInfo {
  $ts = Find-Tailscale
  if (-not $ts) { return [pscustomobject]@{ installed = $false } }
  $st = & $ts status --json 2>$null | Out-String | ConvertFrom-Json
  $dns = "$($st.Self.DNSName)".TrimEnd('.')
  $cfg = & $ts funnel status --json 2>$null | Out-String | ConvertFrom-Json
  $hostPort = "$($dns):443"
  $web = $(if ($cfg.Web) { $cfg.Web.$hostPort } else { $null })
  $proxy = $(if ($web -and $web.Handlers) { $web.Handlers.'/'.Proxy } else { $null })
  # What the tailnet policy grants this machine. Without these, `tailscale funnel` prints a
  # consent link and waits, and the app's script call runs into its timeout.
  $caps = @($st.Self.CapMap.PSObject.Properties.Name)
  $portsCap = $caps | Where-Object { $_ -like 'https://tailscale.com/cap/funnel-ports?ports=*' } | Select-Object -First 1
  $ports = $(if ($portsCap) { @(($portsCap -split '=', 2)[1] -split ',') } else { @() })
  [pscustomobject]@{
    installed = $true
    exe       = $ts
    backend   = "$($st.BackendState)"
    dnsName   = $dns
    url       = $(if ($dns) { "https://$dns" } else { $null })
    target    = $FunnelTarget
    proxy     = $proxy
    ours      = ($proxy -eq $FunnelTarget)
    public    = [bool]($cfg.AllowFunnel -and $cfg.AllowFunnel.$hostPort)
    capFunnel = $caps -contains 'funnel'
    capHttps  = $caps -contains 'https'
    port443   = $ports -contains '443'
    cert      = @($st.CertDomains) -contains $dns
  }
}

function Start-Funnel {
  $f = Get-FunnelInfo
  if (-not $f.installed) { throw 'Tailscale is not installed (winget install Tailscale.Tailscale)' }
  if ($f.backend -ne 'Running') { throw "Tailscale is not connected (state: $($f.backend)). Sign in from the Tailscale tray icon." }
  if (-not $f.capHttps -or -not $f.cert) { throw "HTTPS certificates are off for this tailnet. Admin console: DNS > HTTPS Certificates > Enable." }
  if (-not $f.capFunnel -or -not $f.port443) { throw "Funnel is not allowed for this machine on port 443. Admin console: Access controls > nodeAttrs: {target: [autogroup:member], attr: [funnel]}." }
  if ($f.proxy -and -not $f.ours) { throw "Port 443 on $($f.dnsName) already serves $($f.proxy); not replacing it." }
  & $f.exe funnel --bg --yes --https=443 $FunnelTarget | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "tailscale funnel failed (code $LASTEXITCODE). Is Funnel enabled for this machine in the admin console?" }
}

function Stop-Funnel {
  $f = Get-FunnelInfo
  if (-not $f.installed -or -not $f.proxy) { return }
  # Saying "off" while 443 still serves something else would leave the owner believing it closed.
  if (-not $f.ours) { throw "Port 443 on $($f.dnsName) serves $($f.proxy), not this app ($FunnelTarget); left as it is. Turn it off with: tailscale funnel --https=443 off" }
  & $f.exe funnel --https=443 off | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "tailscale funnel off failed (code $LASTEXITCODE)" }
}

function Show-Logs {
  $dirs = @("$env:LOCALAPPDATA\claude-cli-nodejs", "$env:USERPROFILE\.cache\claude-cli-nodejs") | Where-Object { Test-Path $_ }
  $log = $dirs | ForEach-Object { Get-ChildItem $_ -Recurse -File -ErrorAction SilentlyContinue } |
    Where-Object { $_.DirectoryName -like '*mcp-logs*discord*' } |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not $log) { Write-Host 'No Discord MCP log found yet. Start the bot first.'; return }
  Write-Host "== $($log.FullName)"
  Get-Content $log.FullName -Tail 60
}

switch ($Command) {
  'setup'   { Invoke-Setup }
  'check'   { Invoke-Check }
  'invite'  { Get-InviteUrl }
  'start'   { Start-Bot }
  'run'     { Start-Bot -Foreground }
  'stop'    { Stop-Bot }
  'restart' { Stop-Bot; Start-Sleep -Seconds 2; Start-Bot }
  'status'  { Show-Status }
  'logs'    { Show-Logs }
  'state'   { Get-BotState }
  'settings'      { Open-SettingsApp }
  'settings-start' { Start-SettingsApp } # app only: never starts the bot, opens no browser
  'oauth-setup'    { Set-OAuthSecret }
  'settings-stop' { Stop-SettingsApp }
  'boot' {
    Start-SettingsApp
    if ($Config.autoStartBot) { $env:DISCORD_BOT_NONINTERACTIVE = '1'; Start-Bot }
  }
  'autostart-on'  { Set-Autostart $true }
  'autostart-off' { Set-Autostart $false }
  'tunnel-start'  { Start-Tunnel }
  'tunnel-stop'   { Stop-Tunnel }
  'tunnel-status' { Get-TunnelStatus }
  'funnel-start'  { Start-Funnel }
  'funnel-stop'   { Stop-Funnel }
  'funnel-status' { Get-FunnelInfo | Select-Object -Property * -ExcludeProperty exe | ConvertTo-Json -Compress } # JSON only (parsed by the settings app)
  'env-check'     { Test-CleanEnv } # names only: what the bot and the settings app would receive; exit 1 = a name outside the allowlist (audit R-2, OPS-1)
}
