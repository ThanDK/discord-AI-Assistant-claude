// Project hooks for Claude Code development sessions, wired from .claude/settings.json.
// The bot starts in bot/ with its own settings, so it never loads that file (docs/DEVOPS.md).
// This file only adds context or refuses a call. It never allows anything.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, delimiter, dirname, extname, join, resolve } from 'node:path';

const SHELL_READ = /\b(cat|type|gc|get-content|head|tail|less|more|bat|sed|awk|grep|rg|select-string|cp|copy|copy-item|mv|move|move-item|base64|certutil|readalltext|readallbytes|readalllines)\b/i;
const ROOT_INSTRUCTION_FILES = ['CLAUDE.md', 'CLAUDE.local.md', join('.claude', 'CLAUDE.md')];

let rawInput = '';
let payload;
try {
  rawInput = readFileSync(0, 'utf8');
  if (rawInput.charCodeAt(0) === 0xfeff) rawInput = rawInput.slice(1);
  payload = JSON.parse(rawInput);
} catch { process.exit(0); }
const event = payload.hook_event_name;
const cwd = resolve(payload.cwd ?? process.cwd());
const root = resolve(process.env.CLAUDE_PROJECT_DIR ?? cwd);
const stateFile = join(tmpdir(), 'claude-project-hook', `${String(payload.session_id ?? 'unknown').replace(/[^\w-]/g, '_')}.json`);

const context = text => process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: text } }));
const deny = reason => process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }));
const git = (...args) => {
  const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', timeout: 5000, windowsHide: true });
  return r.status === 0 ? r.stdout.trim() : null;
};
const onPath = name => String(process.env.PATH ?? '').split(delimiter).some(dir => dir && [name, `${name}.exe`].some(file => existsSync(join(dir, file))));
// PATH first, then the venv this project installs it in (docs/DEVOPS.md). Null means skip Graphify quietly.
const VENV_GRAPHIFY = join(process.env.USERPROFILE ?? process.env.HOME ?? '', '.venvs', 'graphify', 'Scripts', 'graphify.exe');
const graphifyCommand = () => (onPath('graphify') ? 'graphify' : existsSync(VENV_GRAPHIFY) ? VENV_GRAPHIFY : null);
// Runs Graphify's own hook with the same input and passes its answer on unchanged.
function graphifyGuard(args) {
  const command = graphifyCommand();
  if (!command) return;
  const r = spawnSync(command, ['hook-guard', ...args], { cwd, input: rawInput, encoding: 'utf8', timeout: 8000, windowsHide: true });
  if (r.status === 0 && r.stdout) process.stdout.write(r.stdout);
}
const inBackground = (command, args, dir, env = {}) => {
  const child = spawn(command, args, { cwd: dir, detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, ...env } });
  child.on('error', () => {});
  child.unref();
};

function sessionStart() {
  const lines = [];
  const status = git('status', '--porcelain');
  const dirty = status === null ? 'unknown' : status ? status.split('\n').length : 0;
  lines.push(`Live state: branch ${git('branch', '--show-current') || '(detached)'}, HEAD ${git('rev-parse', '--short', 'HEAD') ?? 'unknown'}, ${dirty} uncommitted paths. This comes from git; project docs can lag behind it.`);

  // A fresh worktree has no dependencies yet. The lockfiles are frozen and Bun runs no install scripts here.
  const missing = ['.', 'settings-app'].filter(dir => existsSync(join(root, dir, 'bun.lock')) && !existsSync(join(root, dir, 'node_modules')));
  if (missing.length && onPath('bun')) {
    for (const dir of missing) inBackground('bun', ['install', '--frozen-lockfile'], join(root, dir));
    lines.push('Dependencies are installing in the background. Until they finish, language-server errors about missing modules or Bun names are not code errors.');
  }

  const graphify = graphifyCommand();
  if (graphify) {
    const graph = join(root, 'graphify-out', 'graph.json');
    const behind = !existsSync(graph) || git('rev-list', '--count', `--since=${statSync(graph).mtime.toISOString()}`, 'HEAD') !== '0';
    if (behind) {
      inBackground(graphify, ['update', '.'], root, { GRAPHIFY_BACKEND: 'none' });
      lines.push('The Graphify graph is updating in the background (offline, no LLM).');
    }
    if (graphify !== 'graphify') {
      // CLAUDE_ENV_FILE reaches Bash commands. On Windows it does not reach PowerShell commands, so name the path too.
      if (process.env.CLAUDE_ENV_FILE) appendFileSync(process.env.CLAUDE_ENV_FILE, `export PATH="$PATH:${dirname(graphify).replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`).replace(/\\/g, '/')}"\n`);
      lines.push(`Graphify is not on PATH. In PowerShell commands call it by full path: & "${graphify}"`);
    }
  } else {
    lines.push('Graphify is not installed, so its hook and graph updates are off. Setup is in docs/DEVOPS.md. Use Grep and line-range reads.');
  }
  lines.push('If a tool errors, returns nothing, or you are not confident in its answer, check manually (Grep, then Read the line range) and tell the owner it did not settle the question.');
  context(lines.join('\n'));
}

// Best effort: stops an accidental read of a secret through the shell, not a determined one.
function shellReadsSecret(command) {
  const text = command.replace(/tests[\\/]+staging[\\/]+\.local/gi, '');
  const namesSecret = /(^|[\s"'`=\\/:])\.local([\\/\s"'`]|$)/i.test(text) || /channels[\\/]+discord[\\/]+\.env/i.test(text);
  return namesSecret && SHELL_READ.test(text);
}

function preTool() {
  const input = payload.tool_input ?? {};
  const tool = payload.tool_name;
  if (tool === 'Bash' || tool === 'PowerShell') {
    if (shellReadsSecret(String(input.command ?? ''))) deny('Project rule: never read or print .local/* or the bot token file. Test-Path and listing names are fine. If this is a false alarm, run the unrelated part as its own command.');
    return;
  }
  const raw = input.file_path ?? input.path;
  if (!raw) return;
  const file = resolve(cwd, raw);
  if (/(^|[\\/])\.local([\\/]|$)/i.test(file) && !/[\\/]tests[\\/]staging[\\/]/i.test(file)) return deny('Project rule: never read or print .local/*. Check existence with Test-Path instead.');
  if (/[\\/]channels[\\/]discord[\\/]\.env$/i.test(file)) return deny('Project rule: the bot token file is never read.');
  if ((tool === 'Write' || tool === 'Edit') && ROOT_INSTRUCTION_FILES.some(name => file.toLowerCase() === join(root, name).toLowerCase())) deny('Project rule: no CLAUDE.md at the repo root, because the bot works below it and would load it as instructions.');
}

// Line numbers move with every edit, so the signature counts rules only.
function findings(name, file, rows) {
  const counts = {};
  for (const r of rows) counts[r.rule] = (counts[r.rule] ?? 0) + 1;
  const byRule = Object.entries(counts).map(([k, v]) => `${k} x${v}`).sort();
  const first = rows.slice(0, 3).map(r => `L${r.line} ${r.rule}`).join('; ');
  return { signature: byRule.join(','), text: `${name} on ${basename(file)}: ${rows.length} error${rows.length === 1 ? '' : 's'} (${byRule.slice(0, 6).join(', ')}). First: ${first}. Some may predate this edit; fix only what this change caused unless asked.` };
}
const notRun = (name, why) => ({ signature: 'not-run', text: `${name} did not run on this file (${why}). Verify the edit manually before relying on it.` });
const clean = name => ({ signature: 'clean', text: `${name}: no errors now.` });

function checkEslint(file) {
  const eslint = join(root, 'node_modules', 'eslint', 'bin', 'eslint.js');
  if (!existsSync(eslint)) return notRun('ESLint', 'node_modules is missing, run bun install');
  const r = spawnSync(process.execPath, [eslint, '--format', 'json', '--quiet', '--no-warn-ignored', file], { cwd: root, encoding: 'utf8', timeout: 30_000, windowsHide: true, maxBuffer: 2e7 });
  if (r.error || (r.status !== 0 && r.status !== 1)) return notRun('ESLint', r.error?.code ?? String(r.stderr).trim().split('\n')[0].slice(0, 160));
  const rows = JSON.parse(r.stdout).flatMap(f => f.messages).map(m => ({ line: m.line, rule: m.ruleId ?? 'parse-error' }));
  return rows.length ? findings('ESLint', file, rows) : clean('ESLint');
}
function checkPowerShell(file) {
  const command = 'Import-Module PSScriptAnalyzer -ErrorAction Stop; Invoke-ScriptAnalyzer -Path $env:HOOK_FILE -Severity Error,ParseError | ForEach-Object { "$($_.Line)|$($_.RuleName)" }';
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-Command', command], { encoding: 'utf8', timeout: 30_000, windowsHide: true, env: { ...process.env, HOOK_FILE: file } });
  if (r.error || r.status !== 0) return notRun('PSScriptAnalyzer', r.error?.code ?? String(r.stderr).trim().split('\n')[0].slice(0, 160));
  const rows = r.stdout.split(/\r?\n/).filter(Boolean).map(l => { const [line, rule] = l.split('|'); return { line, rule }; });
  return rows.length ? findings('PSScriptAnalyzer', file, rows) : clean('PSScriptAnalyzer');
}

function postTool() {
  const raw = payload.tool_input?.file_path;
  if (!raw) return;
  const file = resolve(cwd, raw);
  if (!file.toLowerCase().startsWith(`${root.toLowerCase()}\\`) && !file.startsWith(`${root}/`)) return;
  if (!existsSync(file)) return;
  const ext = extname(file).toLowerCase();
  let result;
  try {
    if (['.ts', '.tsx', '.js', '.mjs', '.cjs'].includes(ext)) result = checkEslint(file);
    else if (ext === '.ps1') result = checkPowerShell(file);
    else return;
  } catch (e) {
    result = notRun('The post-edit check', String(e.message).slice(0, 160));
  }
  // Silent when nothing changed: the same finding is already in context.
  let seen = {};
  try { seen = JSON.parse(readFileSync(stateFile, 'utf8')); } catch { /* first edit in this session */ }
  const key = file.toLowerCase();
  const previous = seen[key] ?? 'clean';
  seen[key] = result.signature;
  try { mkdirSync(join(stateFile, '..'), { recursive: true }); writeFileSync(stateFile, JSON.stringify(seen)); } catch { /* losing it only repeats a finding */ }
  if (result.signature !== previous) context(result.text);
}

// Staging runs a copy of the bot below this folder; a session moved into bot/ gets no project hooks either.
const relative = cwd.toLowerCase().startsWith(root.toLowerCase()) ? cwd.slice(root.length).replace(/^[\\/]+/, '') : null;
if (relative !== null && !/^(bot|tests[\\/]staging)([\\/]|$)/i.test(relative)) {
  if (process.argv[2] === 'graphify-guard') graphifyGuard(process.argv.slice(3));
  else if (event === 'SessionStart') sessionStart();
  else if (event === 'PreToolUse') preTool();
  else if (event === 'PostToolUse') postTool();
}
