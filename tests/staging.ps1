# Safe-mode staging instance of the settings app on port 7979, on a copy of the data and
# without the bot token: it cannot reach Discord, control the bot, or touch the real tunnel.
param([ValidateSet('setup', 'start', 'stop')][string]$Action = 'start')
$scratch = Split-Path $PSCommandPath
# The checkout this script belongs to: its code runs staging, and its data (when any) is copied.
$repo = Split-Path $scratch
$root = Join-Path $scratch 'staging'
$state = Join-Path $scratch 'staging-state'
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')

function Stop-Staging {
  Get-CimInstance Win32_Process -Filter "Name='bun.exe'" | Where-Object { $_.CommandLine -like '*settings-app*server.ts*' } |
    Where-Object { (Get-CimInstance Win32_Process -Filter "ProcessId=$($_.ProcessId)") } | ForEach-Object {
      $envPort = $null
      # Staging is the bun whose working copy is the staging root; identify it by the pid file.
      if (Test-Path "$root\.local\settings.pid") { $envPort = [int](Get-Content "$root\.local\settings.pid") }
      if ($_.ProcessId -eq $envPort) { Stop-Process -Id $_.ProcessId -Force; "stopped staging pid $($_.ProcessId)" }
    }
}

switch ($Action) {
  'setup' {
    Stop-Staging
    Remove-Item $root, $state -Recurse -Force -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Force "$root\bot\.claude", $state | Out-Null
    # A checkout that runs the real app copies its data. A fresh clone has no bot.config.json,
    # roles.json or plugin access.json yet, so it starts from the committed examples and the
    # plugin's defaults. A copy that fails stops setup: a half-filled staging would test nothing.
    $copies = @(
      @("$repo\bot.config.json", "$repo\bot.config.example.json", "$root\bot.config.json"),
      @("$repo\bot\roles.json", "$repo\bot\roles.example.json", "$root\bot\roles.json"),
      @("$repo\bot\.claude\settings.json", $null, "$root\bot\.claude\settings.json"),
      @("$repo\bot\.claude\settings.local.json", $null, "$root\bot\.claude\settings.local.json"),
      # The coordinator's standing instructions (committed): a workspace switch back to it checks it is there.
      @("$repo\bot\CLAUDE.md", $null, "$root\bot\CLAUDE.md")
    )
    foreach ($c in $copies) {
      $src = if (Test-Path $c[0]) { $c[0] } elseif ($c[1]) { $c[1] } else { throw "staging setup: $($c[0]) is missing" }
      Copy-Item $src $c[2] -ErrorAction Stop
      "  $(Split-Path $c[2] -Leaf) <- $src"
    }
    # The suites need what production always has: an owner (offline DM, approver checks), a client
    # ID (Login with Discord) and a mode for the server channel below. A config without an owner is
    # the committed example (discord-bot.ps1 also copies it to the repo root on its first run), so
    # it gets made-up IDs (the unit tests' convention), in the staging copy only.
    $cfg = [IO.File]::ReadAllText("$root\bot.config.json") | ConvertFrom-Json
    if (-not @($cfg.owners | Where-Object { $_ }).Count) {
      $cfg | Add-Member -NotePropertyName owners -NotePropertyValue @('100000000000000001') -Force
      if (-not $cfg.clientId) { $cfg | Add-Member -NotePropertyName clientId -NotePropertyValue '100000000000000010' -Force }
      $cfg | Add-Member -NotePropertyName channelModes -NotePropertyValue ([pscustomobject]@{ '200000000000000001' = [pscustomobject]@{ mode = 'mention' } }) -Force
      [IO.File]::WriteAllText("$root\bot.config.json", ($cfg | ConvertTo-Json -Depth 10), (New-Object Text.UTF8Encoding $false))
      '  bot.config.json: test owner, client ID and channel mode added'
    }
    # settings-api-test checks the migrated copy against exactly what was copied here.
    Copy-Item "$root\bot.config.json" "$root\bot.config.source.json" -ErrorAction Stop
    $access = "$env:USERPROFILE\.claude\channels\discord\access.json"
    if (Test-Path $access) {
      Copy-Item $access "$state\access.json" -ErrorAction Stop
      "  access.json <- $access"
    } else {
      # The defaults discord-bot.ps1 (Read-Access) assumes when the plugin has written nothing yet,
      # one made-up server channel for the listen-window tests, and the delivery values the app reports
      # for absent keys (server.ts state.delivery), which a save through PUT /api/delivery writes out. Same
      # layout as writeJson (2-space indent, final newline): a no-op save leaves the bytes unchanged.
      $json = "{`n  `"dmPolicy`": `"pairing`",`n  `"allowFrom`": [],`n  `"groups`": {`n    `"200000000000000001`": {`n      `"requireMention`": true,`n      `"allowFrom`": []`n    }`n  },`n  `"pending`": {},`n  `"replyToMode`": `"first`",`n  `"textChunkLimit`": 2000,`n  `"chunkMode`": `"length`"`n}`n"
      [IO.File]::WriteAllText("$state\access.json", $json, (New-Object Text.UTF8Encoding $false))
      '  access.json <- plugin defaults and a test channel'
    }
    'staging data copied (no token, no key, no sessions)'
  }
  'start' {
    Stop-Staging
    # Start-Process in PS 5.1 can't take an environment, so set it only around the launch:
    # left in this session it would leak into later production commands (boot, start).
    $env:SETTINGS_SAFE = '1'; $env:SETTINGS_ROOT = $root; $env:DISCORD_STATE_DIR = $state; $env:SETTINGS_PORT = '7979'
    try {
      Start-Process -FilePath (Get-Command bun).Source -ArgumentList "`"$repo\settings-app\server.ts`"" -WorkingDirectory "$repo\settings-app" `
        -WindowStyle Hidden -RedirectStandardOutput "$scratch\staging.out" -RedirectStandardError "$scratch\staging.err"
    } finally {
      Remove-Item Env:SETTINGS_SAFE, Env:SETTINGS_ROOT, Env:DISCORD_STATE_DIR, Env:SETTINGS_PORT -ErrorAction SilentlyContinue
    }
    for ($i = 0; $i -lt 30; $i++) { try { if ((Invoke-WebRequest http://127.0.0.1:7979/health -UseBasicParsing -TimeoutSec 2).Content -eq 'ok') { 'staging up on 7979'; return } } catch {}; Start-Sleep -Milliseconds 300 }
    'staging did not start'; Get-Content "$scratch\staging.err" -Tail 20
  }
  'stop' { Stop-Staging }
}
