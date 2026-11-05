// The folder a hook should work in. In a desktop-app worktree session CLAUDE_PROJECT_DIR is the main
// checkout, so a script that trusts it lints and installs in the wrong folder (docs/DEVOPS.md).
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

function gitPaths(dir) {
  const r = spawnSync('git', ['-C', dir, 'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-common-dir'], { encoding: 'utf8', timeout: 10_000, windowsHide: true });
  if (r.error || r.status !== 0) return null;
  const [top, common] = r.stdout.trim().split(/\r?\n/).map(p => resolve(p));
  return { top, common };
}

// The checkout that holds `dir`, or `dir` itself outside git.
export function checkoutOf(dir) {
  return gitPaths(dir)?.top ?? resolve(dir);
}

// The checkout an edited file's folder belongs to, when it shares the project's repository. A folder
// of any other repository, or outside git, gives the project, so the caller sees a file outside it.
export function checkoutOfFile(fileDir, project) {
  const file = gitPaths(fileDir);
  const own = gitPaths(project);
  return file && own && file.common.toLowerCase() === own.common.toLowerCase() ? file.top : resolve(project);
}
