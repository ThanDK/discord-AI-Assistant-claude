# The clean launcher of discord-bot.ps1 (Start-Clean, audit R-2) when it keeps a program's output
# (ROADMAP 1.1, the settings app): it must return at once while the program keeps running, the
# output must land in the files, and the program must not hold the launcher's pipes. The real
# functions are taken from discord-bot.ps1 itself (by the PowerShell parser), and the child is a
# throwaway bun script in a temp folder: nothing of the app, the bot or Discord is touched.
$p = Split-Path (Split-Path $PSCommandPath)
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
$results = New-Object System.Collections.Generic.List[object]
function Check($name, $ok, $got) { $results.Add([pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $name; Got = $got }) }
# The program still has the files open for writing: read them the way a log viewer does.
function ReadShared($f) { $s = [IO.File]::Open($f, "Open", "Read", "ReadWrite"); try { (New-Object IO.StreamReader($s)).ReadToEnd() } finally { $s.Dispose() } }

$ast = [System.Management.Automation.Language.Parser]::ParseFile("$p\discord-bot.ps1", [ref]$null, [ref]$null)
$names = 'Get-CleanEnv', 'New-CleanStartInfo', 'Start-Clean'
$defs = @($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $names -contains $n.Name }, $true) | ForEach-Object { $_.Extent.Text })
Check 'the three launcher functions found in discord-bot.ps1' ($defs.Count -eq 3) $defs.Count

$dir = Join-Path ([IO.Path]::GetTempPath()) ("launcher-test-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force $dir | Out-Null
$child = Join-Path $dir 'child.ts'
$marker = "launcher-test-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
[IO.File]::WriteAllText($child, "console.log('started $marker'); console.error('err-line'); setTimeout(() => {}, 20000)`n")
$out = Join-Path $dir 'out.log'; $err = Join-Path $dir 'err.log'
$bun = (Get-Command bun).Source

# In a separate process with a deadline, so a launcher that waits on its child fails instead of hanging.
$job = Start-Job -ArgumentList (($defs -join "`n"), $p, $bun, $child, $dir, $out, $err) -ScriptBlock {
  param($code, $root, $bun, $child, $dir, $out, $err)
  $ErrorActionPreference = 'Stop'
  $Root = $root; $CodeRoot = $root; $Safe = $false
  Invoke-Expression $code
  $t = [Diagnostics.Stopwatch]::StartNew()
  $id = Start-Clean $bun @('"' + $child + '"') $dir 'Hidden' $out $err
  [pscustomobject]@{ id = $id; ms = $t.ElapsedMilliseconds }
}
$done = Wait-Job $job -Timeout 20
$r = if ($done) { Receive-Job $job } else { $null }
Check 'Start-Clean with output files returns while the program runs' ($null -ne $r -and $r.ms -lt 15000) $(if ($r) { "$($r.ms) ms" } else { 'still waiting after 20 s' })
Remove-Job $job -Force

for ($i = 0; $i -lt 40 -and -not ((Test-Path $out) -and ((ReadShared $out)).Contains($marker)); $i++) { Start-Sleep -Milliseconds 250 }
$kid = @(Get-CimInstance Win32_Process -Filter "Name='bun.exe'" | Where-Object { $_.CommandLine -like "*$child*" })
Check 'the program is still running after the launcher returned' ($kid.Count -eq 1) "$($kid.Count) process"
Check 'its stdout is in the stdout file' ((Test-Path $out) -and ((ReadShared $out)).Contains($marker)) '-'
Check 'its stderr is in the stderr file' ((Test-Path $err) -and ((ReadShared $err)).Contains('err-line')) '-'
foreach ($k in $kid) { Stop-Process -Id $k.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 300
Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue

$results | Format-Table -AutoSize | Out-String -Width 200
"pass: $(@($results | Where-Object Result -eq 'PASS').Count) / $($results.Count)"
