// PostToolUse hook: checks the edited file and tells Claude about errors. Which files reach it is
// decided by the `if` fields in .claude/settings.json. A finding is reported once, then only when it changes.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { checkoutOfFile } from './work-root.mjs';

let payload;
try {
  payload = JSON.parse(readFileSync(0, 'utf8'));
} catch { process.exit(0); }

const project = resolve(process.env.CLAUDE_PROJECT_DIR ?? payload.cwd ?? process.cwd());
const raw = payload.tool_input?.file_path;
if (!raw) process.exit(0);
const file = resolve(payload.cwd ?? project, raw);
if (!existsSync(file)) process.exit(0);
const root = checkoutOfFile(dirname(file), project);
if (!file.toLowerCase().startsWith(root.toLowerCase() + sep)) process.exit(0);

// Line numbers move with every edit, so the signature counts rules only.
function findings(name, rows) {
  const counts = {};
  for (const r of rows) counts[r.rule] = (counts[r.rule] ?? 0) + 1;
  const byRule = Object.entries(counts).map(([k, v]) => `${k} x${v}`).sort();
  const first = rows.slice(0, 3).map(r => `L${r.line} ${r.rule}`).join('; ');
  return { signature: byRule.join(','), text: `${name} on ${basename(file)}: ${rows.length} error${rows.length === 1 ? '' : 's'} (${byRule.slice(0, 6).join(', ')}). First: ${first}. Some may predate this edit; fix only what this change caused unless asked.` };
}
const notRun = (name, why) => ({ signature: 'not-run', text: `${name} did not run on this file (${why}). Verify the edit manually before relying on it.` });
const clean = name => ({ signature: 'clean', text: `${name}: no errors now.` });

function checkEslint() {
  const eslint = join(root, 'node_modules', 'eslint', 'bin', 'eslint.js');
  if (!existsSync(eslint)) return notRun('ESLint', 'node_modules is missing, run bun install');
  const r = spawnSync(process.execPath, [eslint, '--format', 'json', '--quiet', '--no-warn-ignored', file], { cwd: root, encoding: 'utf8', timeout: 30_000, windowsHide: true, maxBuffer: 2e7 });
  if (r.error || (r.status !== 0 && r.status !== 1)) return notRun('ESLint', r.error?.code ?? String(r.stderr).trim().split('\n')[0].slice(0, 160));
  const rows = JSON.parse(r.stdout).flatMap(f => f.messages).map(m => ({ line: m.line, rule: m.ruleId ?? 'parse-error' }));
  return rows.length ? findings('ESLint', rows) : clean('ESLint');
}
function checkPowerShell() {
  const command = 'Import-Module PSScriptAnalyzer -ErrorAction Stop; Invoke-ScriptAnalyzer -Path $env:HOOK_FILE -Severity Error,ParseError | ForEach-Object { "$($_.Line)|$($_.RuleName)" }';
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-Command', command], { encoding: 'utf8', timeout: 30_000, windowsHide: true, env: { ...process.env, HOOK_FILE: file } });
  if (r.error || r.status !== 0) return notRun('PSScriptAnalyzer', r.error?.code ?? String(r.stderr).trim().split('\n')[0].slice(0, 160));
  const rows = r.stdout.split(/\r?\n/).filter(Boolean).map(l => { const [line, rule] = l.split('|'); return { line, rule }; });
  return rows.length ? findings('PSScriptAnalyzer', rows) : clean('PSScriptAnalyzer');
}

let result;
try {
  result = extname(file).toLowerCase() === '.ps1' ? checkPowerShell() : checkEslint();
} catch (e) {
  result = notRun('The post-edit check', String(e.message).slice(0, 160));
}

const stateFile = join(tmpdir(), 'claude-edit-check', `${String(payload.session_id ?? 'unknown').replace(/[^\w-]/g, '_')}.json`);
let seen = {};
try { seen = JSON.parse(readFileSync(stateFile, 'utf8')); } catch { /* first edit in this session */ }
const key = file.toLowerCase();
const previous = seen[key] ?? 'clean';
seen[key] = result.signature;
try {
  mkdirSync(dirname(stateFile), { recursive: true });
  writeFileSync(stateFile, JSON.stringify(seen));
} catch { /* losing it only repeats a finding */ }
if (result.signature !== previous) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: result.text } }));
