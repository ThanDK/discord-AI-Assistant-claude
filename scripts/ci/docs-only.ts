// Is a push documentation and nothing else? Then the pre-push hook and CI run only the gates documents can
// break (scripts/ci/checks.ps1 -Base), and not the builds, the browser checks and the whole test suite. Most
// pushes here are documents.
//
//   bun scripts/ci/docs-only.ts <base> [head]   exit 0: every file that differs is documentation
//                                               exit 1: something else differs · exit 2: could not tell
//   bun scripts/ci/docs-only.ts --tests         the test files that read documents, one a line
//
// Narrow on purpose. Documentation is docs/** and a .md file at the repo root. It is NOT bot/**, worker-kit/**,
// .claude/** or tests/**, whatever the file is called: the bot loads those, and tests read them. A root
// CLAUDE.md or AGENTS.md is an instruction file every session would load (docs/RULES.md, rule 9), not a
// document. Anything this cannot place counts as code, and everything runs.
export function isDoc(path: string): boolean {
  const p = path.replace(/\\/g, '/')
  if (p.startsWith('docs/') && p.length > 'docs/'.length) return true
  return !p.includes('/') && /\.md$/i.test(p) && !/^(claude|agents)(\.local)?\.md$/i.test(p)
}
export const docsOnly = (paths: string[]): boolean => paths.length > 0 && paths.every(isDoc)

// The tests that read documents by path: links and the index, the skills, the session-start text and the top
// of the hand-off. tests/tools/quick.test.ts fails when another test starts reading a document and is not here,
// and is here itself: it looks at which files there are, so a new document named like a path some test makes
// up would fail it at the next push of code, on a test nobody touched.
export const DOC_TESTS = ['./tests/tools/docs.test.ts', './tests/tools/claude-settings.test.ts', './tests/tools/quick.test.ts']

// Every path that differs between two commits. A file that was moved is two paths, the old and the new: with
// git's rename detection a file moved out of bot/ into docs/ would show as a document only.
export function differing(base: string, head: string, cwd: string): string[] | null {
  if (!/^[0-9A-Za-z._/@^~-]+$/.test(base) || !/^[0-9A-Za-z._/@^~-]+$/.test(head) || base.startsWith('-') || head.startsWith('-')) return null
  const r = Bun.spawnSync(['git', 'diff', '--name-only', '--no-renames', '-z', base, head, '--'], { cwd, stdout: 'pipe', stderr: 'pipe' })
  if (r.exitCode !== 0) return null
  return r.stdout.toString().split('\0').filter(Boolean)
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  if (args[0] === '--tests') {
    console.log(DOC_TESTS.join('\n'))
    process.exit(0)
  }
  if (!args[0]) {
    console.error('usage: bun scripts/ci/docs-only.ts <base> [head] | --tests')
    process.exit(2)
  }
  const paths = differing(args[0], args[1] ?? 'HEAD', process.cwd())
  if (!paths || !paths.length) process.exit(2)
  process.exit(docsOnly(paths) ? 0 : 1)
}
