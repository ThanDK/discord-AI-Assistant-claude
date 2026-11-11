<#
  The safe check suite, shared by CI (.github/workflows/ci.yml) and the local pre-push hook
  (.githooks/pre-push), so both always run the same thing.

  It only reads the repo and writes to a temp folder, plus short-lived .hook-failure-test-* and
  .guard-check-test-* folders in the profile, because the guard refuses a home under AppData (a run
  that is killed can leave them; they are safe to delete). It never starts the real settings app or the
  bot, never contacts Discord and never reads .local/, logs/ or the plugin's .env (docs/DEVOPS.md). The
  look check, the flow check and web-contract.test.ts start the settings app in safe mode on made-up data in
  a temp folder.
  tests/tools/hook-failure.test.ts does run the installed claude, with a throwaway config folder and
  a local stand-in for the model API: no account, no quota. It adds about 36 seconds.
  Suites that need a running app (tests\staging*.ps1, oauth/funnel/http/settings-api tests) or
  production (restart-check, public-test, adopt-test, dm-peek) are deliberately not here.

  Usage: scripts\ci\checks.ps1 [-Install]    (-Install = bun install --frozen-lockfile first, and the test
         browser, for CI)
  Exit code 1 when any check fails.
#>
param([switch]$Install)

$ErrorActionPreference = 'Continue'
$Root = Split-Path (Split-Path $PSScriptRoot)
Set-Location $Root
# Run from a git hook this process inherits GIT_DIR and friends, so a test's git init in a temp
# folder would act on the real repository (from a linked worktree it set core.bare=true). githooks(5)
# says to clear them before running git elsewhere; the list is git's own.
foreach ($v in @(git rev-parse --local-env-vars)) { Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
$Out = Join-Path ([IO.Path]::GetTempPath()) "ci-checks-$PID"
$results = New-Object System.Collections.Generic.List[object]

# A step passes when its block throws nothing and the last native command exited 0.
function Step([string]$Name, [scriptblock]$Body) {
  Write-Host "`n=== $Name" -ForegroundColor Cyan
  $global:LASTEXITCODE = 0
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $ok = $true
  try { & $Body; if ($LASTEXITCODE -ne 0) { $ok = $false } } catch { Write-Host $_ -ForegroundColor Red; $ok = $false }
  $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Check = $Name; Seconds = [math]::Round($sw.Elapsed.TotalSeconds, 1) })
}

if ($Install) {
  Step 'bun install --frozen-lockfile (lockfile hashes)' { Push-Location settings-app; try { bun install --frozen-lockfile } finally { Pop-Location } }
  # The developer tools at the repo root (the type check, and Playwright for the look and flow checks), and
  # Playwright's own browser: the small headless one only, from Playwright's own download address, at the
  # version the lockfile pins.
  Step 'developer tools and the test browser' {
    bun install --frozen-lockfile
    if ($LASTEXITCODE -ne 0) { throw 'bun install failed at the repo root' }
    node node_modules/@playwright/test/cli.js install --only-shell chromium
  }
}

# Every TypeScript file the root tsconfig.json names, checked against its types.
$typeName = 'type check'
if (Test-Path node_modules/typescript) { Step $typeName { node node_modules/typescript/bin/tsc --noEmit } }
else { $results.Add([pscustomobject]@{ Result = 'SKIP'; Check = $typeName; Seconds = 0 }) }

# The linter over the whole repo (eslint.config.mjs says why each rule it loosens is loosened). A gate since
# 2026-11-11: before that it reported 46 problems and was run by hand.
$lintName = 'lint (eslint)'
if (Test-Path node_modules/eslint) { Step $lintName { node node_modules/eslint/bin/eslint.js . } }
else { $results.Add([pscustomobject]@{ Result = 'SKIP'; Check = $lintName; Seconds = 0 }) }

Step 'guard tests' { bun tests/guard-test.ts }

# The Angular pages: this build is what checks their strict templates and the contract with the server.
Step 'web pages build' {
  Push-Location settings-app/web
  try {
    if ($Install -or -not (Test-Path node_modules)) {
      bun install --frozen-lockfile
      if ($LASTEXITCODE -ne 0) { throw 'bun install failed in settings-app/web' }
    }
    node node_modules/@angular/cli/bin/ng.js build
  } finally { Pop-Location }
}

# The look check (docs/ADR-009): a real browser opens every page of the made-up preview at a phone's
# width, a window's and a wide screen's, and fails on what a person would see as broken. The flow check
# (docs/ADR-010): the same browser uses the pages the way a person does (changes a setting and saves, cancels,
# confirms a risky choice, adds and removes a person) and reads the result back from the app. Both need the
# developer tools at the repo root and Playwright's own browser; -Install sets them up, and a PC without
# them skips both, which the table below says.
$browserChecks = [ordered]@{ 'look check (every page, three screen sizes)' = 'look'; 'flow check (the pages used the way a person does)' = 'flow' }
$testBrowser = $env:LOCALAPPDATA -and @(Get-ChildItem (Join-Path $env:LOCALAPPDATA 'ms-playwright') -Directory -Filter 'chromium_headless_shell-*' -ErrorAction SilentlyContinue).Count -gt 0
foreach ($name in $browserChecks.Keys) {
  $which = $browserChecks[$name]
  if ((Test-Path node_modules/@playwright/test) -and $testBrowser) {
    Step $name { bun run $which }
  } else {
    Write-Host "`n=== $name" -ForegroundColor Cyan
    Write-Host 'skipped: set it up once with "bun install" at the repo root, then "node node_modules/@playwright/test/cli.js install --only-shell chromium"' -ForegroundColor Yellow
    $results.Add([pscustomobject]@{ Result = 'SKIP'; Check = $name; Seconds = 0 })
  }
}

# The unit tests, and a gate on what they reach (scripts/ci/coverage.ts, docs/ADR-010): a code file no test
# loads, or one that lost tested lines, fails here.
Step 'settings unit tests, and what they reach' {
  $cov = Join-Path $Out 'coverage'
  bun test ./tests/settings/ --coverage --coverage-reporter=lcov --coverage-dir=$cov
  if ($LASTEXITCODE -ne 0) { throw 'unit tests failed' }
  bun scripts/ci/coverage.ts (Join-Path $cov 'lcov.info')
}

Step 'Claude Code project hook tests' { bun test ./tests/tools/ }

# A settings zip made to do harm, handed to the real import on a made-up PC in the temp folder.
Step 'settings zip attack' {
  & (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe') -NoProfile -ExecutionPolicy Bypass -File tests\bundle-attack-test.ps1
}

# Every entry point the app or the bot runs, so a syntax or import error fails here and not at
# the next restart. Found by pattern, not listed by hand.
Step 'build every entry point' {
  $entries = @('settings-app/server.ts') + @(Get-ChildItem settings-app/hooks/*.ts, settings-app/cli/*.ts -File | ForEach-Object { $_.FullName })
  foreach ($e in $entries) {
    bun build $e --target bun --outdir $Out --entry-naming '[name]-[hash].[ext]' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "build failed: $e" }
  }
  Write-Host "built $($entries.Count) entry points"
}

Step 'PowerShell scripts parse' {
  $bad = @()
  foreach ($f in @(git ls-files '*.ps1')) {
    try { [void][scriptblock]::Create((Get-Content $f -Raw -Encoding UTF8)) } catch { $bad += "$f : $($_.Exception.Message)" }
  }
  if ($bad.Count) { throw ($bad -join "`n") }
}

# cmd.exe looks in the current folder before PATH, so a bare "powershell" could run a planted
# powershell.bat/.exe from the repo (audit R-21). Launchers must name the system binary.
Step 'launchers call PowerShell by its full path' {
  $bad = @(git ls-files '*.cmd' | ForEach-Object { $f = $_; Select-String -Path $f -Pattern '^\s*@?(powershell|pwsh)(\.exe)?\s' | ForEach-Object { "${f}:$($_.LineNumber): $($_.Line.Trim())" } })
  if ($bad.Count) { throw ("bare PowerShell call:`n" + ($bad -join "`n")) }
}

Step 'tracked JSON files parse' {
  $bad = @()
  foreach ($f in @(git ls-files '*.json')) {
    try { [void](Get-Content $f -Raw -Encoding UTF8 | ConvertFrom-Json) } catch { $bad += "$f : $($_.Exception.Message)" }
  }
  if ($bad.Count) { throw ($bad -join "`n") }
}

Remove-Item -Recurse -Force $Out -ErrorAction SilentlyContinue
$results | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
$failed = @($results | Where-Object Result -eq 'FAIL').Count
$skipped = @($results | Where-Object Result -eq 'SKIP').Count
Write-Host "pass: $($results.Count - $failed - $skipped) / $($results.Count - $skipped)$(if ($skipped) { " (skipped: $skipped)" })"
if ($failed) { exit 1 }
