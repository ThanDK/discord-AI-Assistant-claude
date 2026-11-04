# Safe-mode staging instance of the settings app on port 7979, on a copy of the data and
# without the bot token: it cannot reach Discord, control the bot, or touch the real tunnel.
param([ValidateSet('setup', 'start', 'stop')][string]$Action = 'start')
$scratch = Split-Path $PSCommandPath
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
    Copy-Item 'C:\Discord Project\bot.config.json' "$root\bot.config.json"
    Copy-Item 'C:\Discord Project\bot\roles.json' "$root\bot\roles.json"
    Copy-Item 'C:\Discord Project\bot\.claude\settings.json', 'C:\Discord Project\bot\.claude\settings.local.json' "$root\bot\.claude\"
    Copy-Item "$env:USERPROFILE\.claude\channels\discord\access.json" "$state\access.json"
    'staging data copied (no token, no key, no sessions)'
  }
  'start' {
    Stop-Staging
    # Start-Process in PS 5.1 can't take an environment, so set it only around the launch:
    # left in this session it would leak into later production commands (boot, start).
    $env:SETTINGS_SAFE = '1'; $env:SETTINGS_ROOT = $root; $env:DISCORD_STATE_DIR = $state; $env:SETTINGS_PORT = '7979'
    try {
      Start-Process -FilePath (Get-Command bun).Source -ArgumentList '"C:\Discord Project\settings-app\server.ts"' -WorkingDirectory 'C:\Discord Project\settings-app' `
        -WindowStyle Hidden -RedirectStandardOutput "$scratch\staging.out" -RedirectStandardError "$scratch\staging.err"
    } finally {
      Remove-Item Env:SETTINGS_SAFE, Env:SETTINGS_ROOT, Env:DISCORD_STATE_DIR, Env:SETTINGS_PORT -ErrorAction SilentlyContinue
    }
    for ($i = 0; $i -lt 30; $i++) { try { if ((Invoke-WebRequest http://127.0.0.1:7979/health -UseBasicParsing -TimeoutSec 2).Content -eq 'ok') { 'staging up on 7979'; return } } catch {}; Start-Sleep -Milliseconds 300 }
    'staging did not start'; Get-Content "$scratch\staging.err" -Tail 20
  }
  'stop' { Stop-Staging }
}
