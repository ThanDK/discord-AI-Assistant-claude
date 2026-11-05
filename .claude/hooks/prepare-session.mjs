// Async SessionStart hook: installs locked dependencies if this checkout has none, then updates the
// Graphify graph (offline, no LLM). It prints nothing, so it adds nothing to Claude's context.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkoutOf } from './work-root.mjs';

let payload = {};
try {
  payload = JSON.parse(readFileSync(0, 'utf8'));
} catch { /* no hook input: use the fallbacks below */ }
const root = checkoutOf(payload.cwd ?? process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
const run = (command, args, cwd, env = {}) => spawnSync(command, args, { cwd, stdio: 'ignore', windowsHide: true, env: { ...process.env, ...env } });

for (const dir of [root, join(root, 'settings-app')]) {
  if (existsSync(join(dir, 'bun.lock')) && !existsSync(join(dir, 'node_modules'))) run('bun', ['install', '--frozen-lockfile'], dir);
}
run('graphify', ['update', '.'], root, { GRAPHIFY_BACKEND: 'none' });
