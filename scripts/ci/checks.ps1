<#
  The safe check suite, shared by CI (.github/workflows/ci.yml) and the local pre-push hook
  (.githooks/pre-push), so both always run the same thing.

  It only reads the repo and writes to a temp folder, plus short-lived .hook-failure-test-*,
  .guard-check-test-* and .mutate-test-* folders in the profile, because the guard refuses a home under
  AppData (a run that is killed can leave them; they are safe to delete). It never starts the real settings
  app or the bot, never contacts Discord and never reads .local/, logs/ or the plugin's .env
  (docs/DEVOPS.md). The look check, the flow check and web-contract.test.ts start the settings app in safe
  mode on made-up data in a temp folder.
  tests/tools/hook-failure.test.ts does run the installed claude, with a throwaway config folder and
  a local stand-in for the model API: no account, no quota.
  Suites that need a running app (tests\staging*.ps1, oauth/funnel/http/settings-api tests) or
  production (restart-check, public-test, adopt-test, dm-peek) are deliberately not here.

  Gates that do not need each other run at the same time, in three waves (docs/ADR-016): the build of the
  pages beside every short gate, the architecture tests of tests/arch among them; then the two browser
  checks, which need that build; then the two test gates of tests/settings and tests/tools, which share the
  PC's places for programs (tests/pool.ts).
  Each gate is this script started again with -Gate, writing to a log file of its own. What is printed is
  one table, the log of each gate that failed, and where the logs are.

  Usage:
    scripts\ci\checks.ps1                every gate
    scripts\ci\checks.ps1 -Sequential    every gate, one after another, output as it comes: to tell a real
                                         failure from two gates in each other's way
    scripts\ci\checks.ps1 -Gate lint     one gate, output as it comes (ids: the Gate column of the table)
    -Base <commit> [-Head <commit>]      for a push: when every file that differs between the two is
                                         documentation (scripts/ci/docs-only.ts), only the gates documents
                                         can break are run
    -Install                             bun install --frozen-lockfile first, and the test browser, for CI
    -AllowSkip                           a gate this PC cannot run (a tool or the test browser missing) is
                                         skipped and does not fail the run. The pre-push hook takes no
                                         switches: CI_CHECKS_ALLOW_SKIP=1 in the push's environment does the
                                         same, for as long as it is set
  Exit code 1 when any gate fails. A gate that could not start, or was ended, has failed. So has a gate that
  was skipped, unless -AllowSkip: before ADR-022 a skip passed, and a PC or a CI runner without the test
  browser showed green without ever opening a page.
#>
param([switch]$Install, [switch]$Sequential, [switch]$AllowSkip, [string]$Gate = '', [string]$Base = '', [string]$Head = 'HEAD')

$ErrorActionPreference = 'Continue'
$Root = Split-Path (Split-Path $PSScriptRoot)
Set-Location $Root
# Run from a git hook this process inherits GIT_DIR and friends, so a test's git init in a temp
# folder would act on the real repository (from a linked worktree it set core.bare=true). githooks(5)
# says to clear them before running git elsewhere; the list is git's own.
foreach ($v in @(git rev-parse --local-env-vars)) { Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
$PowerShellExe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
# A gate started by this script finds the run's temp folder and the -Install switch in the environment.
$child = [bool]$env:CI_CHECKS_OUT
if ($child) { $Out = $env:CI_CHECKS_OUT } else { $Out = Join-Path ([IO.Path]::GetTempPath()) "ci-checks-$PID"; $env:CI_CHECKS_OUT = $Out }
if ($Install) { $env:CI_CHECKS_INSTALL = '1' }
$installing = $env:CI_CHECKS_INSTALL -eq '1'
# Only the person sets CI_CHECKS_ALLOW_SKIP, never this script: one that set it and was stopped half way would
# leave it in the session, and every later run there would accept skips without being asked.
$skipsAccepted = $AllowSkip -or $env:CI_CHECKS_ALLOW_SKIP -eq '1'
$skipHelp = 'a skipped gate fails the run: set up what it needs, or run again with -AllowSkip to accept the skip knowingly'
$browserHelp = 'set it up once with "bun install" at the repo root, then "node node_modules/@playwright/test/cli.js install --only-shell chromium"'
function Test-Browser {
  if (-not (Test-Path node_modules/@playwright/test)) { return $false }
  return [bool]($env:LOCALAPPDATA -and @(Get-ChildItem (Join-Path $env:LOCALAPPDATA 'ms-playwright') -Directory -Filter 'chromium_headless_shell-*' -ErrorAction SilentlyContinue).Count -gt 0)
}

# The gates, in the order -Sequential runs them. Wave: which gates run at the same time. Skip: a reason not
# to run it on this PC, or nothing. A gate passes when its block throws nothing and the last program it
# started ended with 0.
$gates = @(
  # Every TypeScript file the root tsconfig.json names, checked against its types.
  @{ Id = 'types'; Wave = 1; Name = 'type check'
     Skip = { if (-not (Test-Path node_modules/typescript)) { 'the developer tools are not installed: bun install at the repo root' } }
     Run = { node node_modules/typescript/bin/tsc --noEmit } }
  # The linter over the whole repo (eslint.config.mjs says why each rule it loosens is loosened). A gate
  # since 2026-11-11: before that it reported 46 problems and was run by hand.
  @{ Id = 'lint'; Wave = 1; Name = 'lint (eslint)'
     Skip = { if (-not (Test-Path node_modules/eslint)) { 'the developer tools are not installed: bun install at the repo root' } }
     Run = { node node_modules/eslint/bin/eslint.js . } }
  @{ Id = 'guard'; Wave = 1; Name = 'guard tests'; Run = { bun tests/guard-test.ts } }
  # The structure rules of ADR-022 (docs/review/architecture-2026-11-16/PLAN.md, section 5), each against a
  # baseline file in tests/arch: the import graph (cycles, forbidden edges, how many files load store.ts), an
  # outside owner's values written outside its owner, and strict TypeScript errors per file. A number that differs
  # from its baseline in either direction fails, so the commit that fixes something also lowers its number
  # (docs/TESTING.md). bun run test runs these files too; this gate is where CI and the pre-push hook run them.
  @{ Id = 'arch'; Wave = 1; Name = 'structure rules against their baselines (tests/arch)'
     Skip = { if (-not (Test-Path node_modules/typescript)) { 'the developer tools are not installed: bun install at the repo root' } }
     Run = { bun test ./tests/arch } }
  # knip: files nothing loads and exports nothing imports, in the app, the developer tools and the pages
  # (settings-app/web is one of knip.json's workspaces since ADR-022 S0). That is what a move leaves behind
  # as a dead copy. Import cycles are tests/arch's. What is there today is held as a count of each kind in
  # $knipBaseline: a count that differs in either direction fails, so the commit that removes an unused
  # export also lowers its number here. Unlisted dependencies and configuration hints are left to bun run knip.
  @{ Id = 'knip'; Wave = 1; Name = 'unused files and exports (knip) against their counts'
     Skip = { if (-not (Test-Path node_modules/knip)) { 'the developer tools are not installed: bun install at the repo root' } }
     Run = {
       # Measured on 2026-11-16. Only ever lowered, in the commit that makes the fix.
       $knipBaseline = [ordered]@{ files = 0; exports = 60; types = 17; duplicates = 1; enumMembers = 0; namespaceMembers = 0 }
       # Not 0 before knip runs: if node could not be started, the 0 an earlier program left behind would pass.
       $global:LASTEXITCODE = 2
       $text = @(node node_modules/knip/bin/knip.js --files --exports --reporter json --no-progress) -join "`n"
       # knip ends with 1 when it finds anything, as it does today. Above 1 it could not do its work.
       if ($LASTEXITCODE -gt 1) { throw "knip could not run (exit $LASTEXITCODE)" }
       try { $report = $text | ConvertFrom-Json } catch { throw "knip's report is not JSON: $_" }
       if (-not $report -or $report.PSObject.Properties.Name -notcontains 'issues') { throw 'knip gave no list of issues' }
       $found = [ordered]@{}
       $items = @{}
       foreach ($k in $knipBaseline.Keys) { $found[$k] = 0; $items[$k] = @() }
       foreach ($issue in @($report.issues)) {
         foreach ($p in $issue.PSObject.Properties) {
           if ($p.Value -isnot [array] -or -not $p.Value.Count) { continue }
           if (-not $found.Contains($p.Name)) { $found[$p.Name] = 0; $items[$p.Name] = @() }
           foreach ($x in $p.Value) {
             $found[$p.Name]++
             # A duplicate is a group of names for one export; anything else is one name at one line.
             if ($x -is [array]) { $items[$p.Name] += "$($issue.file): $(($x | ForEach-Object { $_.name }) -join ' = ')" }
             elseif ($p.Name -eq 'files') { $items[$p.Name] += $issue.file }
             else { $items[$p.Name] += "$($issue.file):$($x.line) $($x.name)" }
           }
         }
       }
       $bad = @()
       foreach ($k in @($found.Keys)) {
         $want = 0
         if ($knipBaseline.Contains($k)) { $want = $knipBaseline[$k] }
         if ($found[$k] -gt $want) {
           $bad += "knip $k is $($found[$k]), the baseline holds $want. Use or remove what is new; the number is not raised. All of them now:"
           $bad += @($items[$k] | ForEach-Object { "  $_" })
         } elseif ($found[$k] -lt $want) {
           $bad += "knip $k is $($found[$k]), below the baseline's $want. Write $($found[$k]) for $k into `$knipBaseline in scripts/ci/checks.ps1 in this commit."
         }
       }
       if ($bad.Count) { throw ($bad -join "`n") }
       Write-Host ('knip, as the baseline holds: ' + (@($found.Keys | ForEach-Object { "$_ $($found[$_])" }) -join ', '))
       $global:LASTEXITCODE = 0
     } }
  # The Angular pages: this build is what checks their strict templates and the contract with the server.
  # The browser checks and web-contract.test.ts read what it builds, so they are in later waves.
  @{ Id = 'web'; Wave = 1; Name = 'web pages build'
     Run = {
       Push-Location settings-app/web
       try {
         if ($installing -or -not (Test-Path node_modules)) {
           bun install --frozen-lockfile
           if ($LASTEXITCODE -ne 0) { throw 'bun install failed in settings-app/web' }
         }
         node node_modules/@angular/cli/bin/ng.js build
       } finally { Pop-Location }
     } }
  # The look check (docs/ADR-009): a real browser opens every page of the made-up preview at a phone's
  # width, a window's and a wide screen's, and fails on what a person would see as broken. The flow check
  # (docs/ADR-010): the same browser uses the pages the way a person does (changes a setting and saves,
  # cancels, confirms a risky choice, adds and removes a person) and reads the result back from the app.
  # Each has a preview and a port of its own, so the two run beside each other. Both need the developer
  # tools at the repo root and Playwright's own browser; -Install sets them up. A PC without them skips
  # both, and that fails the run unless -AllowSkip.
  @{ Id = 'look'; Wave = 2; Name = 'look check (every page, three screen sizes)'
     Skip = { if (-not (Test-Browser)) { $browserHelp } }
     Run = { bun run look } }
  @{ Id = 'flow'; Wave = 2; Name = 'flow check (the pages used the way a person does)'
     Skip = { if (-not (Test-Browser)) { $browserHelp } }
     Run = { bun run flow } }
  # The unit tests, and a gate on what they reach (scripts/ci/coverage.ts, docs/ADR-010): a code file no
  # test loads, or one that lost tested lines, fails here. Test files run four at a time.
  @{ Id = 'settings'; Wave = 3; Name = 'settings unit tests, and what they reach'
     Run = {
       $cov = Join-Path $Out 'coverage'
       bun test ./tests/settings/ --parallel=4 --coverage --coverage-reporter=lcov --coverage-dir=$cov
       if ($LASTEXITCODE -ne 0) { throw 'unit tests failed' }
       bun scripts/ci/coverage.ts (Join-Path $cov 'lcov.info')
     } }
  @{ Id = 'tools'; Wave = 3; Name = 'Claude Code project hook tests'; Run = { bun test ./tests/tools/ --parallel=4 } }
  # A settings zip made to do harm, handed to the real import on a made-up PC in the temp folder.
  @{ Id = 'zip'; Wave = 1; Name = 'settings zip attack'
     Run = { & $PowerShellExe -NoProfile -ExecutionPolicy Bypass -File tests\bundle-attack-test.ps1 } }
  # Every entry point the app or the bot runs, so a syntax or import error fails here and not at
  # the next restart. Found by pattern, not listed by hand.
  @{ Id = 'entries'; Wave = 1; Name = 'build every entry point'
     Run = {
       $entries = @('settings-app/server.ts') + @(Get-ChildItem settings-app/hooks/*.ts, settings-app/cli/*.ts -File | ForEach-Object { $_.FullName })
       foreach ($e in $entries) {
         bun build $e --target bun --outdir (Join-Path $Out 'entries') --entry-naming '[name]-[hash].[ext]' | Out-Null
         if ($LASTEXITCODE -ne 0) { throw "build failed: $e" }
       }
       Write-Host "built $($entries.Count) entry points"
     } }
  @{ Id = 'ps1'; Wave = 1; Name = 'PowerShell scripts parse'
     Run = {
       $bad = @()
       foreach ($f in @(git ls-files '*.ps1')) {
         try { [void][scriptblock]::Create((Get-Content $f -Raw -Encoding UTF8)) } catch { $bad += "$f : $($_.Exception.Message)" }
       }
       if ($bad.Count) { throw ($bad -join "`n") }
     } }
  # cmd.exe looks in the current folder before PATH, so a bare "powershell" could run a planted
  # powershell.bat/.exe from the repo (audit R-21). Launchers must name the system binary.
  @{ Id = 'launchers'; Wave = 1; Name = 'launchers call PowerShell by its full path'
     Run = {
       $bad = @(git ls-files '*.cmd' | ForEach-Object { $f = $_; Select-String -Path $f -Pattern '^\s*@?(powershell|pwsh)(\.exe)?\s' | ForEach-Object { "${f}:$($_.LineNumber): $($_.Line.Trim())" } })
       if ($bad.Count) { throw ("bare PowerShell call:`n" + ($bad -join "`n")) }
     } }
  @{ Id = 'json'; Wave = 1; Docs = $true; Name = 'tracked JSON files parse'
     Run = {
       $bad = @()
       foreach ($f in @(git ls-files '*.json')) {
         try { [void](Get-Content $f -Raw -Encoding UTF8 | ConvertFrom-Json) } catch { $bad += "$f : $($_.Exception.Message)" }
       }
       if ($bad.Count) { throw ($bad -join "`n") }
     } }
  # The lists of tests/mutations: well formed, and every "from" still found exactly once in its source.
  # No test is started (scripts/mutate.ts --check); the changes themselves are run with "bun run mutate".
  @{ Id = 'mutations'; Wave = 1; Name = 'mutation lists still fit their sources'; Run = { bun scripts/mutate.ts --check } }
  # Only for a push of documents: the tests that read documents (the list is in scripts/ci/docs-only.ts).
  # In a whole run they are inside the 'tools' gate.
  @{ Id = 'docs'; Wave = 1; Docs = $true; OnlyDocs = $true; Name = 'tests that read the documents'
     Run = {
       $files = @(bun scripts/ci/docs-only.ts --tests)
       if ($LASTEXITCODE -ne 0 -or -not $files.Count) { throw 'scripts/ci/docs-only.ts --tests gave no test files' }
       bun test @files
     } }
)

# One gate, here, with its output as it comes.
function Invoke-Gate($g) {
  $global:LASTEXITCODE = 0
  $ok = $true
  try { & $g.Run | Out-Host; if ($LASTEXITCODE -ne 0) { $ok = $false } } catch { Write-Host $_ -ForegroundColor Red; $ok = $false }
  $script:gateOk = $ok
}
function Get-SkipReason($g) { if ($g.Skip) { return (& $g.Skip) } }

if ($Gate) {
  $one = $gates | Where-Object { $_.Id -eq $Gate }
  if (-not $one) { Write-Host "no gate named '$Gate'. Gates: $(($gates | ForEach-Object { $_.Id }) -join ', ')" -ForegroundColor Red; exit 1 }
  # Its output goes to a log file when the whole run started it: keep what the programs print as it is.
  try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
  $why = Get-SkipReason $one
  if ($why) {
    Write-Host "skipped: $why" -ForegroundColor Yellow
    if ($skipsAccepted) { Write-Host 'the skip is accepted (-AllowSkip, or CI_CHECKS_ALLOW_SKIP=1)' -ForegroundColor Yellow } else { Write-Host $skipHelp -ForegroundColor Red }
    $script:gateOk = $skipsAccepted
  } else { Invoke-Gate $one }
  if (-not $child) {
    Remove-Item -Recurse -Force $Out -ErrorAction SilentlyContinue
    Remove-Item Env:CI_CHECKS_OUT, Env:CI_CHECKS_INSTALL -ErrorAction SilentlyContinue
  }
  if ($script:gateOk) { exit 0 } else { exit 1 }
}

# A push of documents only? Then only the gates documents can break. Anything else, or no answer: all of them.
$docsOnly = $false
if ($Base) {
  # Not 0 before the question is asked: if bun could not be started, the 0 an earlier program left behind
  # would read as "documents only".
  $global:LASTEXITCODE = 2
  try { bun scripts/ci/docs-only.ts $Base $Head | Out-Null } catch { $global:LASTEXITCODE = 2 }
  if ($LASTEXITCODE -eq 0) { $docsOnly = $true }
}
if ($docsOnly) {
  Write-Host "only documentation differs between $Base and $Head`: running the gates documents can break"
  $gates = @($gates | Where-Object { $_.Docs })
} else { $gates = @($gates | Where-Object { -not $_.OnlyDocs }) }

$results = New-Object System.Collections.Generic.List[object]
$skipWhy = [ordered]@{}
function Add-Result($g, [string]$result, [double]$seconds) {
  $results.Add([pscustomobject]@{ Result = $result; Gate = $g.Id; Seconds = [math]::Round($seconds, 1); Check = $g.Name })
}
$whole = [Diagnostics.Stopwatch]::StartNew()

if ($Install -and -not $docsOnly) {
  $steps = @(
    @{ Id = 'install'; Name = 'bun install --frozen-lockfile (lockfile hashes)'; Run = { Push-Location settings-app; try { bun install --frozen-lockfile } finally { Pop-Location } } }
    # The developer tools at the repo root (the type check, and Playwright for the look and flow checks), and
    # Playwright's own browser: the small headless one only, from Playwright's own download address, at the
    # version the lockfile pins.
    @{ Id = 'tools-install'; Name = 'developer tools and the test browser'
       Run = {
         bun install --frozen-lockfile
         if ($LASTEXITCODE -ne 0) { throw 'bun install failed at the repo root' }
         node node_modules/@playwright/test/cli.js install --only-shell chromium
       } }
  )
  foreach ($s in $steps) {
    Write-Host "`n=== $($s.Name)" -ForegroundColor Cyan
    $sw = [Diagnostics.Stopwatch]::StartNew()
    Invoke-Gate $s
    Add-Result $s $(if ($script:gateOk) { 'PASS' } else { 'FAIL' }) $sw.Elapsed.TotalSeconds
  }
}

$Logs = Join-Path ([IO.Path]::GetTempPath()) 'ci-checks-logs'
if ($Sequential) {
  foreach ($g in $gates) {
    Write-Host "`n=== $($g.Name)" -ForegroundColor Cyan
    $why = Get-SkipReason $g
    if ($why) { Write-Host "skipped: $why" -ForegroundColor Yellow; $skipWhy[$g.Id] = $why; Add-Result $g 'SKIP' 0; continue }
    $sw = [Diagnostics.Stopwatch]::StartNew()
    Invoke-Gate $g
    Add-Result $g $(if ($script:gateOk) { 'PASS' } else { 'FAIL' }) $sw.Elapsed.TotalSeconds
  }
} else {
  Remove-Item -Recurse -Force $Logs -ErrorAction SilentlyContinue
  New-Item -ItemType Directory -Force $Logs | Out-Null
  # A person watching sees each gate end; an AI agent or CI reads the table.
  $quiet = [bool]($env:CLAUDECODE -or $env:CI -or $env:AGENT)
  foreach ($wave in @($gates | ForEach-Object { $_.Wave } | Sort-Object -Unique)) {
    $running = @()
    foreach ($g in @($gates | Where-Object { $_.Wave -eq $wave })) {
      $why = Get-SkipReason $g
      if ($why) { $skipWhy[$g.Id] = $why; Add-Result $g 'SKIP' 0; Set-Content -Path (Join-Path $Logs "$($g.Id).log") -Value "skipped: $why" -Encoding UTF8; continue }
      $log = Join-Path $Logs "$($g.Id).log"
      try {
        $p = Start-Process -FilePath $PowerShellExe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Gate $($g.Id)$(if ($AllowSkip) { ' -AllowSkip' })" -RedirectStandardOutput $log -RedirectStandardError "$log.err" -NoNewWindow -PassThru
        $null = $p.Handle # without this Windows PowerShell 5.1 cannot read the exit code later
        $running += @{ Gate = $g; Process = $p; Clock = [Diagnostics.Stopwatch]::StartNew() }
      } catch {
        Set-Content -Path $log -Value "could not start: $_" -Encoding UTF8
        Add-Result $g 'FAIL' 0
      }
    }
    while ($running.Count) {
      Start-Sleep -Milliseconds 100
      foreach ($r in @($running)) {
        if (-not $r.Process.HasExited) { continue }
        $r.Process.WaitForExit() # the redirected output is complete only after this
        $ok = $r.Process.ExitCode -eq 0
        Add-Result $r.Gate $(if ($ok) { 'PASS' } else { 'FAIL' }) $r.Clock.Elapsed.TotalSeconds
        if (-not $quiet) { Write-Host ("{0}  {1,6:N1} s  {2}" -f $(if ($ok) { 'PASS' } else { 'FAIL' }), $r.Clock.Elapsed.TotalSeconds, $r.Gate.Name) }
        $running = @($running | Where-Object { $_ -ne $r })
      }
    }
  }
}

Remove-Item -Recurse -Force $Out -ErrorAction SilentlyContinue
# So that a second run in the same PowerShell session is not taken for a gate started by the first.
Remove-Item Env:CI_CHECKS_OUT, Env:CI_CHECKS_INSTALL -ErrorAction SilentlyContinue
$failedGates = @($results | Where-Object Result -eq 'FAIL')
$skipped = @($results | Where-Object Result -eq 'SKIP').Count
$results | Format-Table Result, Gate, Seconds, Check -AutoSize | Out-String -Width 200 | Write-Host
if (-not $Sequential) {
  foreach ($f in $failedGates) {
    Write-Host "=== FAILED: $($f.Check)  (again, alone: scripts\ci\checks.ps1 -Gate $($f.Gate))" -ForegroundColor Red
    foreach ($file in @((Join-Path $Logs "$($f.Gate).log"), (Join-Path $Logs "$($f.Gate).log.err"))) {
      if (Test-Path $file) { Get-Content $file -Encoding UTF8 | Out-Host }
    }
  }
  Write-Host "the output of every gate: $Logs"
}
# A skip is a gate that did not look: said in every mode, and a failure unless the run was told to accept it.
foreach ($id in $skipWhy.Keys) {
  Write-Host "=== SKIPPED: $id ($($skipWhy[$id]))" -ForegroundColor $(if ($skipsAccepted) { 'Yellow' } else { 'Red' })
}
if ($skipped -and -not $skipsAccepted) { Write-Host $skipHelp -ForegroundColor Red }
# A gate that takes half again as long as it did when scripts/ci/gate-seconds.json was written is said, not
# failed: slowness is seen when it comes back. The numbers are the owner's PC's, so CI does not compare.
$budget = Join-Path $PSScriptRoot 'gate-seconds.json'
if (-not $env:CI -and -not $Sequential -and -not $docsOnly -and (Test-Path $budget)) {
  try {
    $expected = (Get-Content $budget -Raw -Encoding UTF8 | ConvertFrom-Json).seconds
    $slow = @()
    foreach ($r in $results) {
      $e = $expected.($r.Gate)
      if ($e -and $r.Seconds -gt 1.5 * $e -and ($r.Seconds - $e) -gt 5) { $slow += "$($r.Gate) $($r.Seconds) s (was $e s)" }
    }
    $e = $expected.whole
    if ($e -and $whole.Elapsed.TotalSeconds -gt 1.5 * $e) { $slow += "the whole run $([math]::Round($whole.Elapsed.TotalSeconds, 1)) s (was $e s)" }
    if ($slow.Count) { Write-Host "slower than scripts/ci/gate-seconds.json: $($slow -join '; ')" -ForegroundColor Yellow }
  } catch { Write-Host "scripts/ci/gate-seconds.json could not be read: $_" -ForegroundColor Yellow }
}
Write-Host "pass: $($results.Count - $failedGates.Count - $skipped) / $($results.Count - $skipped)$(if ($skipped) { " (skipped: $skipped$(if ($skipsAccepted) { ', accepted' } else { ', which fails the run' }))" })  in $([math]::Round($whole.Elapsed.TotalSeconds, 1)) s"
if ($failedGates.Count -or ($skipped -and -not $skipsAccepted)) { exit 1 }
