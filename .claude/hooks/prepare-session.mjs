// Async SessionStart hook: installs locked dependencies if this checkout has none, then updates the
// Graphify graph (offline, no LLM). It prints nothing, so it adds nothing to Claude's context.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
const run = (command, args, cwd, env = {}) => spawnSync(command, args, { cwd, stdio: 'ignore', windowsHide: true, env: { ...process.env, ...env } });

for (const dir of [root, join(root, 'settings-app')]) {
  if (existsSync(join(dir, 'bun.lock')) && !existsSync(join(dir, 'node_modules'))) run('bun', ['install', '--frozen-lockfile'], dir);
}
run('graphify', ['update', '.'], root, { GRAPHIFY_BACKEND: 'none' });
