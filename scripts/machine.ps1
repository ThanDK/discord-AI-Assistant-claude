<#
  One command for a new PC, and one to carry the settings to it (docs/ADR-008-new-machine.md).

    setup    Check the tools this project needs and offer to install the missing ones with winget,
             install the packages from the lockfiles, put a settings file from the old PC in place
             when one is found, then say what is left. Never starts the bot.
    doctor   What is ready on this PC and what is left to do. Reads only.
    export   Write this PC's settings to one file on the Desktop. No token or secret goes in.
    import   Put a settings file in place: -Bundle <zip>.

  The words shown are in machine.th.json: Windows PowerShell 5.1 reads a script without a BOM as ANSI.
  The work on the settings themselves is settings-app\cli\machine.ts, run with bun.
#>
param(
  [Parameter(Position = 0)][ValidateSet('setup', 'doctor', 'export', 'import')][string]$Command = 'doctor',
  [string]$Bundle = '',
  # setup: answer yes to every question (installing with winget, placing a settings file).
  [switch]$Yes,
  # export: the folder the file goes in. Default: the Desktop.
  [string]$Out = ''
)
$ErrorActionPreference = 'Stop'
$Repo = Split-Path $PSScriptRoot
try { [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false } catch { }
$T = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'machine.th.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$Cli = Join-Path $Repo 'settings-app\cli\machine.ts'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

# winget ids for what `setup` may install. bun is pinned to the version in toolchain.json.
$Tools = [ordered]@{
  git    = @{ id = 'Git.Git'; needed = $true }
  bun    = @{ id = 'Oven-sh.Bun'; needed = $true }
  node   = @{ id = 'OpenJS.NodeJS.LTS'; needed = $true }
  claude = @{ id = 'Anthropic.ClaudeCode'; needed = $true }
}

# What an installer added to PATH, without a new window.
function Update-Path {
  $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $user = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = (@($machine, $user, (Join-Path $env:USERPROFILE '.bun\bin')) | Where-Object { $_ }) -join ';'
}
function Find-Tool([string]$Name) { $c = Get-Command $Name -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { $c.Source } else { $null } }
function Ask([string]$Question) { if ($Yes) { return $true }; (Read-Host $Question) -match '^\s*[Yy]' }
function Step([string]$Text) { Write-Host ''; Write-Host $Text -ForegroundColor Cyan }

function Install-Tools {
  Step $T.stepTools
  $pinnedBun = "$((Get-Content -LiteralPath (Join-Path $Repo 'toolchain.json') -Raw -Encoding UTF8 | ConvertFrom-Json).bun)"
  $missing = @()
  foreach ($name in $Tools.Keys) {
    if (Find-Tool $name) { Write-Host "  $name : $($T.have)" } else { Write-Host "  $name : $($T.missing)" -ForegroundColor Yellow; $missing += $name }
  }
  if (-not $missing.Count) { return }
  $winget = Find-Tool 'winget'
  $commands = foreach ($name in $missing) {
    $c = "winget install --id $($Tools[$name].id) -e"
    if ($name -eq 'bun' -and $pinnedBun -match '^\d+\.\d+\.\d+$') { $c += " --version $pinnedBun" }
    [pscustomobject]@{ Name = $name; Line = $c }
  }
  $commands | ForEach-Object { Write-Host "    $($_.Line)" }
  if (-not $winget) { throw $T.noWinget }
  if (-not (Ask $T.askInstall)) { throw $T.stillMissing }
  foreach ($c in $commands) {
    Write-Host "  $($T.installing) $($c.Name) ..."
    $parts = ($c.Line -split ' ' | Select-Object -Skip 1) + @('--accept-source-agreements', '--accept-package-agreements')
    & $winget @parts | Out-Host
    if ($LASTEXITCODE -ne 0) { Write-Host "  $($T.installFailed): $($c.Line)" -ForegroundColor Red }
  }
  Update-Path
  if (@($Tools.Keys | Where-Object { -not (Find-Tool $_) }).Count) { throw $T.stillMissing }
}

function Install-Packages {
  Step $T.stepPackages
  $bun = Find-Tool 'bun'
  foreach ($dir in @('', 'settings-app', 'settings-app\web')) {
    $full = $(if ($dir) { Join-Path $Repo $dir } else { $Repo })
    Write-Host "  $($T.packagesIn) $(if ($dir) { $dir } else { '.' }) ..."
    Push-Location -LiteralPath $full
    # bun prints progress on stderr; the exit code alone decides.
    $eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { & $bun install --frozen-lockfile 2>&1 | Out-Null; $code = $LASTEXITCODE } finally { $ErrorActionPreference = $eap; Pop-Location }
    if ($code -ne 0) { throw "$($T.packagesFailed) $full" }
  }
  Write-Host "  $($T.packagesDone)"
}

function Invoke-Cli([string[]]$CliArgs) {
  $bun = Find-Tool 'bun'
  & $bun --no-env-file $Cli @CliArgs | Out-Host
  $LASTEXITCODE
}

function New-TempDir {
  $d = Join-Path ([IO.Path]::GetTempPath()) ("discord-bot-settings-" + [guid]::NewGuid().ToString('N'))
  [void](New-Item -ItemType Directory -Path $d)
  $d
}

# A settings file is data from another PC. Only plain relative names come out of it, and only into the
# folder made for it: no rooted name, no "..", no drive, nothing over 5 MB.
function Expand-Bundle([string]$Zip, [string]$Target) {
  $root = [IO.Path]::GetFullPath($Target).TrimEnd('\') + '\'
  $archive = [IO.Compression.ZipFile]::OpenRead($Zip)
  $total = 0; $count = 0
  try {
    foreach ($entry in $archive.Entries) {
      $name = $entry.FullName -replace '\\', '/'
      if ($name.EndsWith('/') -or $entry.Length -gt 5MB) { continue }
      # A real settings file is a few hundred small files at most.
      $total += $entry.Length; $count++
      if ($total -gt 100MB -or $count -gt 5000) { throw 'too large to be a settings file' }
      if ($name -notmatch '^[^/:*?"<>|]+(/[^/:*?"<>|]+)*$' -or @($name -split '/' | Where-Object { $_ -eq '..' -or $_ -eq '.' }).Count) { continue }
      $to = [IO.Path]::GetFullPath((Join-Path $Target ($name -replace '/', '\')))
      if (-not $to.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { continue }
      [void](New-Item -ItemType Directory -Force -Path (Split-Path $to))
      [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $to, $true)
    }
  } finally { $archive.Dispose() }
}

# Entry names with forward slashes, which every unzip tool reads the same way.
function Compress-Bundle([string]$Source, [string]$Zip) {
  $root = [IO.Path]::GetFullPath($Source).TrimEnd('\') + '\'
  $archive = [IO.Compression.ZipFile]::Open($Zip, [IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($file in Get-ChildItem -LiteralPath $Source -Recurse -File -Force) {
      $name = $file.FullName.Substring($root.Length) -replace '\\', '/'
      [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, $name, [IO.Compression.CompressionLevel]::Optimal)
    }
  } finally { $archive.Dispose() }
}

function Find-Bundle {
  # The Desktop and this folder only: where the owner puts it. Not Downloads, where a file a web page sent lands.
  $places = @([Environment]::GetFolderPath('Desktop'), $Repo) | Where-Object { $_ -and (Test-Path -LiteralPath $_) }
  $found = foreach ($p in $places) { Get-ChildItem -LiteralPath $p -Filter 'DiscordBot-settings-*.zip' -File -ErrorAction SilentlyContinue }
  $found | Sort-Object LastWriteTime -Descending | Select-Object -First 1
}

function Import-Bundle([string]$Zip) {
  if (-not (Test-Path -LiteralPath $Zip -PathType Leaf)) { throw "$($T.bundleBad): $Zip" }
  $dir = New-TempDir
  try {
    try { Expand-Bundle $Zip $dir } catch { throw "$($T.bundleBad): $Zip" }
    if ((Invoke-Cli @('import', $dir)) -ne 0) { throw "$($T.bundleBad): $Zip" }
  } finally { Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue }
}

function Export-Bundle {
  $folder = $(if ($Out) { [IO.Path]::GetFullPath($Out) } else { [Environment]::GetFolderPath('Desktop') })
  $zip = Join-Path $folder ("DiscordBot-settings-{0:yyyyMMdd-HHmm}.zip" -f (Get-Date))
  $dir = New-TempDir
  try {
    $stage = Join-Path $dir 'bundle'
    if ((Invoke-Cli @('export', $stage)) -ne 0) { exit 1 }
    if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
    Compress-Bundle $stage $zip
  } finally { Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue }
  Write-Host ''
  Write-Host "$($T.exportDone): $zip" -ForegroundColor Green
  Write-Host $T.exportNext
}

function Show-Doctor {
  if (-not (Find-Tool 'bun')) {
    foreach ($name in $Tools.Keys) { Write-Host "  $name : $(if (Find-Tool $name) { $T.have } else { $T.missing })" }
    Write-Host $T.needBun -ForegroundColor Yellow
    return 1
  }
  Invoke-Cli @('doctor')
}

Update-Path
switch ($Command) {
  'doctor' { exit (Show-Doctor) }
  'export' { Export-Bundle }
  'import' { if (-not $Bundle) { throw '-Bundle <zip>' }; Import-Bundle ([IO.Path]::GetFullPath($Bundle)); exit (Show-Doctor) }
  'setup' {
    Write-Host $T.title -ForegroundColor Green
    Install-Tools
    Install-Packages
    Step $T.stepBundle
    $zip = $(if ($Bundle) { Get-Item -LiteralPath ([IO.Path]::GetFullPath($Bundle)) } else { Find-Bundle })
    if (-not $zip) { Write-Host "  $($T.bundleNone)" }
    else {
      Write-Host "  $($T.bundleFound): $($zip.FullName)"
      if (Ask "  $($T.askBundle)") { Import-Bundle $zip.FullName } else { Write-Host "  $($T.bundleSkipped)" }
    }
    Step $T.stepCheck
    $code = Show-Doctor
    Write-Host ''
    Write-Host $T.done -ForegroundColor Green
    exit $code
  }
}
