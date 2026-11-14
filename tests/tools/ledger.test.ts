// The fact ledger's checker (scripts/docs/ledger.ts; design.md §7, design-amendments.md C1-C17).
// "fixtures": each part on a small ledger in a temp git repository, one that must pass and one that must fail,
// and every case phase 0a's done-when names. They pass from phase 0 on.
// "real routing": the routing and scope of this rework, as phase 0a wrote them.
// "live ledger": the parts of base.json's state run on the real ledger. They stay red until phase F (O-1).
import { afterAll, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import * as L from '../../scripts/docs/ledger.ts'

// No GIT_* from the caller: a hook's GIT_DIR would aim these at the real repository.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))
const temps: string[] = []
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }) })
const temp = (prefix: string) => { const d = mkdtempSync(join(realpathSync.native(tmpdir()), prefix)); temps.push(d); return d }
function git(cwd: string, ...args: string[]): string {
  const r = spawnSync('git', ['-c', 'core.autocrlf=false', '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], { cwd, env, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`)
  return r.stdout.trim()
}
function write(dir: string, files: Record<string, string>) {
  for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), t) }
}
function commit(root: string, msg = 'c'): string {
  git(root, 'add', '-A')
  git(root, 'commit', '-q', '--allow-empty', '-m', msg)
  return git(root, 'rev-parse', 'HEAD')
}

type Fx = { root: string; ledger: string; mem: string; base: string }
/** A temp repository whose first commit is the base, a ledger folder outside it, and a memory folder. */
function repo(files: Record<string, string>, memory: Record<string, string> = {}): Fx {
  const root = temp('ledger-fx-')
  git(root, 'init', '-q', '-b', 'main')
  write(root, files)
  const base = commit(root, 'base')
  const mem = temp('ledger-mem-')
  write(mem, memory)
  const ledger = temp('ledger-dir-')
  mkdirSync(join(ledger, 'rows'))
  return { root, ledger, mem, base }
}
const ctxOf = (fx: Fx, o: Partial<L.Ctx> = {}) => L.makeCtx({ root: fx.root, ledger: fx.ledger, memoryDir: fx.mem, state: 'open', ...o })
/** routing.json and base.json, then --make-scope, then the rows files. */
function setLedger(fx: Fx, routing: L.Route[], extra: Partial<L.Base> = {}, rows: Record<string, object[]> = {}) {
  writeFileSync(join(fx.ledger, 'routing.json'), JSON.stringify({ entries: routing }))
  writeFileSync(join(fx.ledger, 'base.json'), JSON.stringify({ ...L.emptyBase(fx.base), ...extra }))
  const ctx = ctxOf(fx)
  const m = L.makeScope(ctx)
  L.writeScope(ctx, m.scope, m.evidence)
  setRows(fx, rows)
  return m
}
function setRows(fx: Fx, rows: Record<string, object[]>) {
  for (const [file, list] of Object.entries(rows)) writeFileSync(join(fx.ledger, 'rows', file), list.map(r => JSON.stringify(r)).join('\n') + '\n')
}
function check(fx: Fx, part: string, o: Partial<L.Ctx> = {}): L.PartResult {
  const r = L.run(ctxOf(fx, o), [part])
  if (r.refusal) throw new Error(r.refusal)
  return r.results[0]
}
const text = (r: L.PartResult) => r.errors.join('\n')
const scopeOf = (fx: Fx) => JSON.parse(readFileSync(join(fx.ledger, 'scope.json'), 'utf8')).entries as L.ScopeEntry[]

// The small old file most fixtures start from: a heading, a prose fact, a list item with a finding ID.
const OLD = ['# Old notes', '', 'The deploy ships HEAD through tests/detached.ps1 every time.', '', '- Finding R-27 stays open until the owner decides.', ''].join('\n')
const NEW_GOOD = ['# New notes', '', 'The deploy ships HEAD through tests/detached.ps1, so a deploy needs a commit.', '', '- Finding R-27 stays open until the owner decides (waits on the owner).', ''].join('\n')
const ROUTE_OLD: L.Route = { path: 'docs/OLD.md', fate: 'rewritten', agent: 'E1', new: ['docs/NEW.md'] }
const H1 = { id: 'E1:OLD#1', old: 'docs/OLD.md', lines: '1', kind: 'heading', fate: 'heading', text: 'title' }
const DEPLOY = { id: 'E1:OLD#2', old: 'docs/OLD.md', lines: '3', kind: 'fact', fate: 'carried', text: 'The deploy ships HEAD', new: ['docs/NEW.md'], anchors: ['tests/detached.ps1', 'deploy ships HEAD through'] }
const FINDING = { id: 'E1:OLD#3', old: 'docs/OLD.md', lines: '5', kind: 'status', fate: 'carried', text: 'R-27 stays open', new: ['docs/NEW.md'], anchors: ['Finding R-27', 'stays open until the owner decides'] }
/** The standard fixture: OLD at the base, NEW written, three rows that cover OLD. */
function standard(newText = NEW_GOOD, rows: object[] = [H1, DEPLOY, FINDING]): Fx {
  const fx = repo({ 'docs/OLD.md': OLD })
  write(fx.root, { 'docs/NEW.md': newText })
  setLedger(fx, [ROUTE_OLD], {}, { 'E1-handoff.jsonl': rows })
  return fx
}
const T = 20000

describe('fixtures: fields', () => {
  test('fields: a valid ledger passes', () => {
    expect(check(standard(), 'fields').errors).toEqual([])
  }, T)
  test('fields: a defined ID alone is a good anchor for an id row; a short word is weak', () => {
    for (const a of ['R-27', 'G2', 'B4', 'W-03', 'GAP-014', '§6D', '5 MB', 'security-3']) expect(L.isShortId(a)).toBe(true)
    for (const a of ['abc', 'bot', 'the', 'x-ray']) expect(L.isShortId(a)).toBe(false)
    const id = { ...FINDING, kind: 'id', anchors: ['R-27'], keep: true }
    const fx = standard(NEW_GOOD, [H1, DEPLOY, id])
    expect(check(fx, 'fields').errors).toEqual([])
    setRows(fx, { 'E1-handoff.jsonl': [H1, DEPLOY, { ...id, anchors: ['abc'] }] })
    expect(text(check(fx, 'fields'))).toContain('anchor "abc" is weak')
  }, T)
  test('a writer\'s --dest run and --rows-for, through the command line', () => {
    const fx = standard()
    const at = ['--root', fx.root, '--ledger', fx.ledger, '--memory-dir', fx.mem]
    const out: string[] = []
    expect(L.main(['--rows-for', 'docs/NEW.md', ...at], s => out.push(s))).toBe(0)
    expect(out.map(l => (l.startsWith('{') ? JSON.parse(l).id : l))).toEqual(['E1:OLD#2', 'E1:OLD#3', '2 rows for docs/NEW.md'])
    expect(L.main(['--dest', 'docs/NEW.md', ...at], () => {})).toBe(0)
    write(fx.root, { 'docs/NEW.md': NEW_GOOD.replace('R-27', 'the finding') })
    const bad: string[] = []
    expect(L.main(['--dest', 'docs/NEW.md', ...at], s => bad.push(s))).toBe(1)
    expect(bad.join('\n')).toContain('missing anchor "Finding R-27"')
    expect(bad.join('\n')).toContain('"R-27" is in none of docs/NEW.md')
  }, T)
  test('fields: a row without the fields its fate needs fails', () => {
    const r = check(standard(NEW_GOOD, [H1, { ...DEPLOY, new: undefined, anchors: undefined }]), 'fields')
    expect(text(r)).toContain('needs "new"')
    expect(text(r)).toContain('needs at least one anchor')
  }, T)
  test('a carried rule row whose anchors are all identifiers fails fields', () => {
    const rule = { ...DEPLOY, kind: 'rule', keep: true, anchors: ['tests/detached.ps1', 'Finding R-27'] }
    const fx = standard(NEW_GOOD, [H1, rule])
    expect(text(check(fx, 'fields'))).toContain('every anchor is an identifier')
    // A row whose every target is code or data needs only its identifier (C4.2).
    setRows(fx, { 'E1-handoff.jsonl': [H1, { ...rule, new: ['.claude/settings.json'], anchors: ['tests/detached.ps1'] }] })
    expect(check(fx, 'fields').errors).toEqual([])
  }, T)
  test('a colliding id prefix fails fields', () => {
    const fx = standard()
    setRows(fx, { 'E2-plan.jsonl': [{ ...FINDING, id: 'E1:OLD#9' }] })
    const r = check(fx, 'fields')
    expect(text(r)).toContain('does not match its rows file')
  }, T)
  test('an id whose short name does not match scope.json fails fields', () => {
    const r = check(standard(NEW_GOOD, [H1, { ...DEPLOY, id: 'E1:HANDOFF#2' }]), 'fields')
    expect(text(r)).toContain('is not the short of docs/OLD.md')
  }, T)
  test('a pc-only row with plain anchors fails fields', () => {
    const r = check(standard(NEW_GOOD, [H1, { ...DEPLOY, fate: 'pc-only', new: ['memory:this-pc.md'], anchors: ['tests/detached.ps1'] }]), 'fields')
    expect(text(r)).toContain('no plain "anchors"')
  }, T)
  test('an anchor on a memory note name routed to a non-exception file fails fields', () => {
    const fx = repo({ 'docs/OLD.md': OLD }, { 'develop-branch.md': 'a note\n' })
    write(fx.root, { 'docs/NEW.md': NEW_GOOD })
    const pointer = { ...DEPLOY, kind: 'pointer', anchors: ['the develop-branch note says'] }
    setLedger(fx, [ROUTE_OLD, { path: 'memory:develop-branch.md', fate: 'deleted', agent: 'E8', new: ['docs/NEW.md'] }],
      { memory: { 'develop-branch.md': { sha256: L.sha256('a note\n'), lines: 1 } } }, { 'E1-handoff.jsonl': [H1, pointer] })
    expect(text(check(fx, 'fields'))).toContain('names develop-branch')
    setRows(fx, { 'E1-handoff.jsonl': [H1, { ...pointer, new: ['docs/VERSIONS.md'] }] })
    expect(check(fx, 'fields').errors).toEqual([])
  }, T)
  test('a row anchored on a retired skill name routed to a non-exception file fails fields', () => {
    const r = check(standard(NEW_GOOD, [H1, { ...DEPLOY, kind: 'pointer', anchors: ['the coordinator-working-style skill'] }]), 'fields')
    expect(text(r)).toContain('names coordinator-working-style')
  }, T)
  test('a Thai anchor that is a stoplisted word such as ผู้สร้าง beside a path is all identifiers and fails', () => {
    expect(L.thaiLeft('ผู้สร้าง')).toBe(0)
    expect(L.isPlainWords('ผู้สร้าง')).toBe(false)
    expect(L.isPlainWords('ห้ามรีสตาร์ทบอตเองเด็ดขาด')).toBe(true)
    expect(L.isPlainWords('bun run status now')).toBe(false)
    expect(L.isPlainWords('deploy ships HEAD')).toBe(true)
    expect(L.isPlainWords('25 MiB')).toBe(true)
    expect(L.isPlainWords('B4 deploy')).toBe(false)
    const r = check(standard(NEW_GOOD, [H1, { ...DEPLOY, anchors: ['ผู้สร้าง', 'tests/detached.ps1'] }]), 'fields')
    expect(text(r)).toContain('every anchor is an identifier')
  }, T)
})

describe('fixtures: anchors', () => {
  test('anchors: every anchor in one block passes', () => {
    expect(check(standard(), 'anchors').errors).toEqual([])
  }, T)
  test('a missing anchor fails anchors', () => {
    const r = check(standard(NEW_GOOD.replace('tests/detached.ps1', 'the deploy script')), 'anchors')
    expect(text(r)).toContain('missing anchor "tests/detached.ps1"')
  }, T)
  test('anchors split across blocks fail anchors', () => {
    const split = ['# New', '', 'The deploy ships HEAD through a script.', '', 'The script is tests/detached.ps1.', '', '- Finding R-27 stays open until the owner decides.', ''].join('\n')
    expect(text(check(standard(split), 'anchors'))).toContain('anchors split across blocks')
  }, T)
  const fourFiles = (target: string, targetText: string) => {
    const fx = repo({ 'docs/OLD.md': OLD })
    // With docs/OLD.md (still in the working tree) and the target, four live files hold the anchor.
    write(fx.root, { 'docs/A.md': 'tests/detached.ps1\n', 'docs/B.md': 'run tests/detached.ps1\n', [target]: targetText })
    setLedger(fx, [ROUTE_OLD], {}, { 'E1-handoff.jsonl': [H1, { ...DEPLOY, kind: 'pointer', new: [target], anchors: ['tests/detached.ps1'], keep: true }] })
    return fx
  }
  test('a sole anchor in four files fails in states open and landing and passes in landed', () => {
    const fx = fourFiles('docs/NEW.md', NEW_GOOD)
    expect(text(check(fx, 'anchors', { state: 'open' }))).toContain('is in 4 files of the live set')
    expect(text(check(fx, 'anchors', { state: 'landing' }))).toContain('is in 4 files of the live set')
    expect(check(fx, 'anchors', { state: 'landed' }).errors).toEqual([])
  }, T)
  test('a row whose only target is a JSON file and whose sole anchor is in four live files passes', () => {
    const fx = fourFiles('config/settings.json', '{"run": "tests/detached.ps1"}\n')
    write(fx.root, { 'docs/D.md': 'tests/detached.ps1\n' })
    expect(check(fx, 'anchors').errors).toEqual([])
  }, T)
  test('two rows with the same anchor pair found in one block fail in open and landing', () => {
    const fx = standard(NEW_GOOD, [H1, DEPLOY, { ...FINDING, anchors: DEPLOY.anchors }])
    for (const state of ['open', 'landing'] as const) expect(text(check(fx, 'anchors', { state }))).toContain('cannot each have a block of their own')
  }, T)
  test('two rows sharing one Thai phrase in one block fail in open and landing', () => {
    const phrase = 'ห้ามรีสตาร์ทบอตเองเด็ดขาด'
    const block = ['# ใหม่', '', `ใช้ tests/detached.ps1 และ scripts/status.ts ${phrase}`, ''].join('\n')
    const fx = standard(block, [H1, { ...DEPLOY, anchors: ['tests/detached.ps1', phrase] }, { ...FINDING, anchors: ['scripts/status.ts', phrase] }])
    for (const state of ['open', 'landing'] as const) expect(text(check(fx, 'anchors', { state }))).toContain('cannot each have a block of their own')
    // Each row given a block of its own passes.
    write(fx.root, { 'docs/NEW.md': ['# ใหม่', '', `ใช้ tests/detached.ps1 ${phrase}`, '', `ใช้ scripts/status.ts ${phrase}`, ''].join('\n') })
    expect(check(fx, 'anchors').errors).toEqual([])
  }, T)
  test('a pc-only row hashed with --hash-anchor passes against a target with other ASCII case and spacing', () => {
    const fx = repo({ 'docs/OLD.md': OLD })
    const staging = temp('ledger-staging-')
    write(staging, { 'this-pc.md': '# This PC\n\n- The Release   COPY lives in D:\\Backups\\Bot today.\n' })
    const plain = 'the release copy lives in d:\\backups\\bot'
    const printed: string[] = []
    expect(L.main(['--hash-anchor', plain], s => printed.push(s))).toBe(0)
    const h = JSON.parse(printed[0])
    expect(h).toEqual(L.hashAnchor(plain))
    const row = { id: 'E1:OLD#2', old: 'docs/OLD.md', lines: '3', kind: 'fact', fate: 'pc-only', text: 'PC-only fact; see this-pc.md', new: ['memory:this-pc.md'], anchors_sha256: [h], keep: false }
    setLedger(fx, [ROUTE_OLD], {}, { 'E1-handoff.jsonl': [H1, row] })
    expect(check(fx, 'fields').errors).toEqual([])
    expect(check(fx, 'anchors', { staging }).errors).toEqual([])
    expect(L.main(['--only', 'anchors', '--memory-staging', staging, '--root', fx.root, '--ledger', fx.ledger, '--memory-dir', fx.mem], () => {})).toBe(0)
    // Without a staging folder (and no live memory folder for this repository) the row is skipped, never passed quietly.
    expect(check(fx, 'anchors').status).toBe('pass')
    expect(check(fx, 'anchors').skips.join('\n')).toContain('E1:OLD#2: no staging folder')
    expect(check(fx, 'anchors', { noSkip: true }).status).toBe('fail')
    setRows(fx, { 'E1-handoff.jsonl': [H1, { ...row, anchors_sha256: [L.hashAnchor('the release copy lives in e:\\backups')] }] })
    expect(text(check(fx, 'anchors', { staging }))).toContain('missing anchor hashed anchor 1')
  }, T)
})

describe('fixtures: unchanged', () => {
  const CODE = ['// header', "import x from 'y'", '', "const RULES = 'a'", "  + 'b'", "const INTRO = 'c'", 'const TEMPLATE_TEXT = {', "  blank: 'd',", '}', '', 'export const other = 1', ''].join('\n')
  const ROUTE_W: L.Route = { path: 'lib/w.ts', fate: 'unchanged', agent: 'E7', ranges: [{ from: { line: '^const RULES = ' }, to: { next: '^\\}\\s*$' }, must_contain: ['^const INTRO = ', '^const TEMPLATE_TEXT\\b'] }], new: ['lib/w.ts'] }
  const setup = () => {
    const fx = repo({ 'lib/w.ts': CODE })
    setLedger(fx, [ROUTE_W])
    const h = L.hashUnchanged(ctxOf(fx), 'lib/w.ts') as { lines: string; sha256: string }[]
    expect(h).toEqual([{ lines: '4-9', sha256: expect.any(String) }])
    setRows(fx, { 'E7-instructions.jsonl': [{ id: 'E7:w#1', old: 'lib/w.ts', lines: h[0].lines, kind: 'code', fate: 'unchanged', text: 'Code: the template strings', sha256: h[0].sha256, keep: false }] })
    return fx
  }
  const crlf = (s: string) => s.replace(/\n/g, '\r\n')
  test('an unchanged range checked against a CRLF working file passes', () => {
    const fx = setup()
    write(fx.root, { 'lib/w.ts': crlf(CODE) })
    expect(check(fx, 'unchanged').errors).toEqual([])
    expect(check(fx, 'coverage').errors).toEqual([])
  }, T)
  test('a range unchanged row against a CRLF working file where the block moved down passes unchanged', () => {
    const fx = setup()
    write(fx.root, { 'lib/w.ts': crlf(`// one\n// two\n// three\n${CODE}`) })
    expect(check(fx, 'unchanged').errors).toEqual([])
  }, T)
  test('unchanged: a changed line inside the range fails', () => {
    const fx = setup()
    write(fx.root, { 'lib/w.ts': CODE.replace("'b'", "'B'") })
    expect(text(check(fx, 'unchanged'))).toContain('it changed')
  }, T)
  test('an unchanged row whose sha256 was taken from a CRLF working file fails coverage', () => {
    const fx = repo({ '.claude/launch.json': '{\n  "a": 1\n}\n' })
    write(fx.root, { '.claude/launch.json': '{\r\n  "a": 1\r\n}\r\n' })
    setLedger(fx, [{ path: '.claude/launch.json', fate: 'unchanged', agent: 'E7', new: ['.claude/launch.json'] }])
    const row = { id: 'E7:launch#1', old: '.claude/launch.json', lines: '1-3', kind: 'code', fate: 'unchanged', text: 'Code: the preview server', keep: false }
    setRows(fx, { 'E7-instructions.jsonl': [{ ...row, sha256: L.sha256(readFileSync(join(fx.root, '.claude/launch.json'))) }] })
    expect(text(check(fx, 'coverage'))).toContain('its sha256 is not the hash of .claude/launch.json')
    const [h] = L.hashUnchanged(ctxOf(fx), '.claude/launch.json') as { sha256: string }[]
    setRows(fx, { 'E7-instructions.jsonl': [{ ...row, sha256: h.sha256 }] })
    expect(check(fx, 'coverage').errors).toEqual([])
    expect(check(fx, 'unchanged').errors).toEqual([])
  }, T)
})

describe('fixtures: fresh', () => {
  const lines = Array.from({ length: 10 }, (_, i) => `- Line number ${i + 1} states one fact in plain words for the reader.`)
  const rewrite = (kept: number) => {
    const fx = repo({ 'docs/OLD.md': `# Old\n\n${lines.join('\n')}\n` })
    write(fx.root, { 'docs/OLD.md': `# New\n\n${lines.map((l, i) => (i < kept ? l : `- Fact ${i + 1}, said again in new words.`)).join('\n')}\n` })
    setLedger(fx, [{ ...ROUTE_OLD, new: ['docs/OLD.md'] }])
    return check(fx, 'fresh', { verbose: true })
  }
  test('fresh: a rewritten file passes', () => {
    const r = rewrite(2)
    expect(r.errors).toEqual([])
    expect(r.notes.join('\n')).toContain('2 of 10 counted lines survive (20%, limit 30%)')
  }, T)
  test('fresh: a rewrite that keeps too many old lines fails', () => {
    expect(text(rewrite(4))).toContain('4 of 10 counted lines survive (40%, limit 30%); first: 3: - Line number 1')
  }, T)
  test('an untouched rewritten file fails fresh', () => {
    expect(text(check(standard(), 'fresh'))).toContain('docs/OLD.md: untouched')
  }, T)
  test('an untouched moved file fails fresh', () => {
    const body = Array.from({ length: 8 }, (_, i) => `- Tool number ${i + 1} was looked at and set aside for a stated reason.`).join('\n') + '\n'
    const fx = repo({ 'docs/RESEARCH.md': body })
    rmSync(join(fx.root, 'docs/RESEARCH.md'))
    write(fx.root, { 'docs/research/tools.md': body })
    setLedger(fx, [{ path: 'docs/RESEARCH.md', fate: 'moved', agent: 'E5', moved_to: 'docs/research/tools.md', fresh_limit: 0.4, new: ['docs/research/tools.md'] }])
    expect(text(check(fx, 'fresh'))).toContain('docs/RESEARCH.md: untouched (docs/research/tools.md holds the base text)')
    write(fx.root, { 'docs/research/tools.md': `> **Record of 2026-11-04**\n\n${body}` })
    expect(text(check(fx, 'fresh'))).toContain('8 of 8 counted lines survive (100%, limit 40%)')
  }, T)
})

describe('fixtures: evidence', () => {
  const setup = () => {
    const fx = repo({ 'docs/OLD.md': OLD })
    write(fx.root, { 'docs/research/r/decisions.md': '# Decisions\n\n| when | words |\n|---|---|\n| 08:19 | "rework all" |\n' })
    const round = commit(fx.root, 'step O-0')
    setLedger(fx, [ROUTE_OLD, { path: 'docs/research/r/decisions.md', fate: 'evidence', agent: 'O', source: 'evidence_at', new: ['docs/research/r/decisions.md'] }],
      { evidence_at: { 'docs/research/r/decisions.md': round } })
    return fx
  }
  test('an evidence file of this round read at its evidence_at commit, with a row appended, passes', () => {
    const fx = setup()
    expect(readFileSync(join(fx.ledger, 'rows/O-evidence.jsonl'), 'utf8')).toContain('"id":"O:decisions#1","old":"docs/research/r/decisions.md","lines":"1-5"')
    write(fx.root, { 'docs/research/r/decisions.md': '> **Record of 2026-11-12**\n# Decisions\n\n| when | words |\n|---|---|\n| 08:19 | "rework all" |\n| 15:0x | "Keep Opus" |\n' })
    const r = check(fx, 'evidence')
    expect(r.errors).toEqual([])
    expect(r.notes).toContain('1 evidence files checked')
  }, T)
  test('an evidence file of this round with a line edited fails evidence', () => {
    const fx = setup()
    write(fx.root, { 'docs/research/r/decisions.md': '# Decisions\n\n| when | words |\n|---|---|\n| 08:19 | "rework everything" |\n' })
    expect(text(check(fx, 'evidence'))).toContain('line 5 of its text')
  }, T)
})

describe('fixtures: coverage', () => {
  test('coverage: every line covered passes', () => {
    expect(check(standard(), 'coverage').errors).toEqual([])
  }, T)
  test('coverage: an uncovered line fails', () => {
    expect(text(check(standard(NEW_GOOD, [H1, DEPLOY]), 'coverage'))).toContain('docs/OLD.md: lines 5 are covered by no row')
  }, T)
  test('a heading row on a prose line fails coverage', () => {
    expect(text(check(standard(NEW_GOOD, [H1, { ...H1, id: 'E1:OLD#2', lines: '3' }, FINDING]), 'coverage'))).toContain('which is not a heading or decoration')
  }, T)
  test('a heading test fooled by a fenced block fails coverage', () => {
    const old = ['# Title', '', '```md', '## Not a heading', '```', '', 'Some prose line that is long enough to count.', ''].join('\n')
    const fx = repo({ 'docs/OLD.md': old })
    write(fx.root, { 'docs/NEW.md': '# T\n\nSome prose line that is long enough to count.\n' })
    const prose = { ...DEPLOY, lines: '7', anchors: ['Some prose line', 'that is long enough'] }
    setLedger(fx, [ROUTE_OLD], {}, { 'E1-handoff.jsonl': [H1, { ...H1, id: 'E1:OLD#3', lines: '4' }, prose] })
    expect(text(check(fx, 'coverage'))).toContain('covers line 4 of docs/OLD.md, which is not a heading')
    setRows(fx, { 'E1-handoff.jsonl': [H1, { ...DEPLOY, id: 'E1:OLD#3', lines: '4', kind: 'fact', anchors: ['Not a heading', 'that is long enough'] }, prose] })
    expect(check(fx, 'coverage').errors).toEqual([])
  }, T)
})

describe('fixtures: scope', () => {
  const setup = (memory: Record<string, string>) => {
    const fx = repo({ 'docs/OLD.md': OLD }, memory)
    write(fx.root, { 'docs/NEW.md': NEW_GOOD })
    setLedger(fx, [ROUTE_OLD, { path: 'memory:a.md', fate: 'deleted', agent: 'E8', new: ['docs/NEW.md'] }],
      { memory: { 'a.md': { sha256: L.sha256('---\nname: a\n---\nThe note says the deploy ships HEAD through tests/detached.ps1.\n'), lines: 4 } } },
      { 'E1-handoff.jsonl': [H1, DEPLOY, FINDING], 'E8-memory.jsonl': [{ id: 'E8:mem:a#1', old: 'memory:a.md', lines: '1-4', kind: 'fact', fate: 'duplicate', same_as: 'E1:OLD#2', text: 'same as the deploy fact' }] })
    return fx
  }
  const A = '---\nname: a\n---\nThe note says the deploy ships HEAD through tests/detached.ps1.\n'
  test('scope: every path and note with rows passes', () => {
    const fx = setup({ 'a.md': A })
    expect(check(fx, 'scope').errors).toEqual([])
    expect(check(fx, 'coverage').errors).toEqual([])
  }, T)
  test('a memory note added after the base fails scope', () => {
    const fx = setup({ 'a.md': A, 'b.md': 'new\n' })
    expect(text(check(fx, 'scope'))).toContain('memory:b.md: a note added since the base')
  }, T)
  test('scope: a path with no rows fails', () => {
    const fx = setup({ 'a.md': A })
    setRows(fx, { 'E8-memory.jsonl': [] })
    expect(text(check(fx, 'scope'))).toContain('1 scope entries have no rows')
  }, T)
})

describe('fixtures: ids', () => {
  test('an old file that backticks a retired skill name, routed to a live file that does not name it, passes ids', () => {
    const old = '# Old\n\nFinding R-27: see `.claude/skills/project-handoff/SKILL.md` and `bun run status`.\n'
    expect(L.collectTokens('docs/OLD.md', old.split('\n')[2])).toEqual(['R-27', 'bun run status'])
    const fx = repo({ 'docs/OLD.md': old })
    write(fx.root, { 'docs/NEW.md': '# New\n\nFinding R-27 is open; check it with `bun run status`.\n' })
    setLedger(fx, [ROUTE_OLD], {}, { 'E1-handoff.jsonl': [H1, { ...DEPLOY, kind: 'pointer', anchors: ['Finding R-27'] }] })
    expect(check(fx, 'ids').errors).toEqual([])
  }, T)
  test('a duplicate whose IDs vanished fails ids', () => {
    const fx = repo({ 'docs/OLD.md': OLD, 'docs/OTHER.md': 'Finding R-27 stays open; see also R-31.\n' })
    write(fx.root, { 'docs/NEW.md': NEW_GOOD })
    setLedger(fx, [ROUTE_OLD, { path: 'docs/OTHER.md', fate: 'deleted', agent: 'E1', new: ['docs/NEW.md'] }], {},
      { 'E1-handoff.jsonl': [H1, DEPLOY, FINDING, { id: 'E1:OTHER#1', old: 'docs/OTHER.md', lines: '1', kind: 'status', fate: 'duplicate', same_as: 'E1:OLD#3', text: 'R-27 again' }] })
    const r = check(fx, 'ids')
    expect(text(r)).toContain('docs/OTHER.md:1: "R-31" is in none of docs/NEW.md')
    expect(text(r)).not.toContain('"R-27"')
  }, T)
})

describe('fixtures: idmap', () => {
  const setup = (ids: object[], handoff: string) => {
    const fx = standard()
    write(fx.root, { 'docs/HANDOFF.md': handoff })
    setLedger(fx, [ROUTE_OLD], { ids_live: true }, { 'E1-handoff.jsonl': [H1, DEPLOY, FINDING] })
    writeFileSync(join(fx.ledger, 'ids.json'), JSON.stringify({ version: 1, families: { W: { home: 'docs/HANDOFF.md', pattern: '\\bW-\\d{2,3}\\b' } }, ids }))
    return fx
  }
  test('idmap: every open ID defined in its home passes', () => {
    const fx = setup([{ id: 'W-01', status: 'open' }, { id: 'W-02', status: 'closed' }], '# HANDOFF\n\n- W-01 · ผู้สร้าง · merge develop · แนะนำ: ใช่\n')
    expect(check(fx, 'idmap').errors).toEqual([])
  }, T)
  test('idmap: an open ID with no definition, and a definition with no ID, fail', () => {
    const fx = setup([{ id: 'W-01', status: 'open' }, { id: 'W-02', status: 'open' }], '# HANDOFF\n\n- W-01 · ผู้สร้าง · a\n\n| W-03 | ANKIDUN | b |\n')
    const r = text(check(fx, 'idmap'))
    expect(r).toContain('W-02: open in ids.json but not defined in docs/HANDOFF.md')
    expect(r).toContain('W-03: defined in docs/HANDOFF.md but not in ids.json')
  }, T)
  test('idmap skips while ids_live is false in state open', () => {
    const fx = standard()
    expect(check(fx, 'idmap').status).toBe('skip')
  }, T)
})

describe('fixtures: gone', () => {
  const setup = () => {
    const fx = repo({ 'docs/OLD.md': OLD, 'docs/GONE.md': 'Gone now.\n' })
    write(fx.root, { 'docs/NEW.md': NEW_GOOD })
    setLedger(fx, [{ ...ROUTE_OLD, new: ['docs/OLD.md'] }, { path: 'docs/GONE.md', fate: 'deleted', agent: 'E1', new: ['docs/NEW.md'] }])
    return fx
  }
  test('gone: a deleted path absent and a rewritten path present pass', () => {
    const fx = setup()
    rmSync(join(fx.root, 'docs/GONE.md'))
    expect(check(fx, 'gone', { state: 'landing' }).errors).toEqual([])
  }, T)
  test('gone: a deleted path still there fails', () => {
    expect(text(check(setup(), 'gone', { state: 'landing' }))).toContain('docs/GONE.md: fate deleted, but it is still there')
  }, T)
})

describe('fixtures: memory-compare', () => {
  const setup = () => {
    const fx = repo({ 'docs/OLD.md': OLD }, { 'a.md': 'one\n', 'MEMORY.md': '- [a](a.md)\n' })
    setLedger(fx, [ROUTE_OLD])
    expect(L.initMemory(ctxOf(fx))).toEqual({ errors: [], count: 2 })
    return fx
  }
  test('memory-compare: the folder as base.json has it passes', () => {
    expect(check(setup(), 'memory-compare', { state: 'landing' }).errors).toEqual([])
  }, T)
  test('memory-compare: a changed note fails', () => {
    const fx = setup()
    write(fx.mem, { 'a.md': 'two\n' })
    expect(text(check(fx, 'memory-compare', { state: 'landing' }))).toContain('changed: a.md')
  }, T)
  test('--only memory-compare in state landed with no --state exits 1, naming the part and the state', () => {
    const fx = setup()
    const base = JSON.parse(readFileSync(join(fx.ledger, 'base.json'), 'utf8'))
    writeFileSync(join(fx.ledger, 'base.json'), JSON.stringify({ ...base, state: 'landed' }))
    const out: string[] = []
    expect(L.main(['--only', 'memory-compare', '--root', fx.root, '--ledger', fx.ledger, '--memory-dir', fx.mem], s => out.push(s))).toBe(1)
    expect(out.join('\n')).toContain('part memory-compare does not run in state landed')
    expect(L.main(['--only', 'memory-compare', '--state', 'landing', '--root', fx.root, '--ledger', fx.ledger, '--memory-dir', fx.mem], () => {})).toBe(0)
  }, T)
})

describe('fixtures: drift', () => {
  // c0 on main is the fork; base adds an evidence file on the branch; develop then edits docs/B.md and deletes it.
  const setup = (developCommits: (root: string) => void) => {
    const fx = repo({ 'docs/OLD.md': OLD, 'docs/B.md': 'B before.\n' })
    git(fx.root, 'branch', 'develop')
    write(fx.root, { 'docs/research/ev.md': 'evidence\n' })
    const base = commit(fx.root, 'evidence on the branch')
    git(fx.root, 'switch', '-q', 'develop')
    developCommits(fx.root)
    git(fx.root, 'switch', '-q', 'main')
    const f2 = { ...fx, base }
    setLedger(f2, [ROUTE_OLD, { path: 'docs/B.md', fate: 'rewritten', agent: 'E1', new: ['docs/NEW.md'] }, { path: 'docs/research/ev.md', fate: 'evidence', agent: 'O', new: ['docs/research/ev.md'] }])
    return f2
  }
  const drift = (fx: Fx) => check(fx, 'drift', { state: 'landing', refs: ['develop'] })
  test('drift: nothing in scope changed on develop passes, and an evidence file present only in the base commit is not reported as D', () => {
    const fx = setup(root => { write(root, { 'notes.txt': 'not in scope\n' }); commit(root, 'out of scope') })
    expect(git(fx.root, 'diff', '--name-status', fx.base, 'develop')).toContain('docs/research/ev.md')
    const r = drift(fx)
    expect(r.errors).toEqual([])
    expect(r.notes.join('\n')).toContain('nothing in scope changed')
  }, T)
  test('drift: an old path changed on develop and not re-extracted fails', () => {
    const fx = setup(root => { write(root, { 'docs/OLD.md': `${OLD}More.\n` }); commit(root, 'edit OLD') })
    expect(text(drift(fx))).toContain('M docs/OLD.md: changed on develop; set rebased[docs/OLD.md]')
  }, T)
  test('a D path is read at its deleting commit\'s first parent', () => {
    let d1 = '', d2 = ''
    const fx = setup(root => {
      write(root, { 'docs/B.md': 'B changed on develop.\n' }); d1 = commit(root, 'edit B')
      git(root, 'rm', '-q', 'docs/B.md'); d2 = commit(root, 'delete B')
    })
    const r = text(drift(fx))
    expect(r).toContain(`D docs/B.md: deleted on develop by ${d2.slice(0, 7)}`)
    expect(r).toContain(`set rebased[docs/B.md] to ${d1}`)
    expect(r).not.toContain('docs/research/ev.md')
    expect(L.show(fx.root, d1, 'docs/B.md')).toBe('B changed on develop.\n')
    const base = JSON.parse(readFileSync(join(fx.ledger, 'base.json'), 'utf8'))
    writeFileSync(join(fx.ledger, 'base.json'), JSON.stringify({ ...base, deleted: { 'docs/B.md': d2 }, rebased: { 'docs/B.md': d1 } }))
    setRows(fx, { 'DR-B.jsonl': [{ id: 'DR:B#1', old: 'docs/B.md', lines: '1', kind: 'fact', fate: 'stale', text: 'B was deleted on develop', evidence: d2 }] })
    expect(drift(fx).errors).toEqual([])
  }, T)
  test('drift after the step-3 merge: PRE is found from the merge, and the range check reads the working file', () => {
    const code = ['// header', "import x from 'y'", '', "const RULES = 'a'", "const INTRO = 'c'", 'const TEMPLATE_TEXT = {', "  blank: 'd',", '}', '', 'export const other = 1', ''].join('\n')
    const fx = repo({ 'docs/OLD.md': OLD, 'lib/w.ts': code })
    git(fx.root, 'branch', 'develop')
    write(fx.root, { 'docs/research/ev.md': 'evidence\n' })
    const base = commit(fx.root, 'evidence on the branch')
    write(fx.root, { 'lib/w.ts': code.replace("'a'", "'branch text'") })
    commit(fx.root, 'the branch edits inside the range')
    git(fx.root, 'switch', '-q', 'develop')
    write(fx.root, { 'lib/w.ts': code.replace('export const other = 1', 'export const other = 2') })
    const d1 = commit(fx.root, 'develop edits outside the range')
    git(fx.root, 'switch', '-q', 'main')
    git(fx.root, 'merge', '-q', '-X', 'no-renames', '--no-edit', 'develop')
    const f2 = { ...fx, base }
    setLedger(f2, [ROUTE_OLD, { path: 'docs/research/ev.md', fate: 'evidence', agent: 'O', new: ['docs/research/ev.md'] },
      { path: 'lib/w.ts', fate: 'edited', agent: 'E7', ranges: [{ from: { line: '^const RULES = ' }, to: { next: '^\\}\\s*$' } }], new: ['lib/w.ts'] }],
    { rebased: { 'lib/w.ts': d1 } }, { 'DR-w.jsonl': [{ id: 'DR:w#1', old: 'lib/w.ts', lines: '4-8', kind: 'code', fate: 'stale', text: 'develop', evidence: d1 }] })
    expect(drift(f2).errors).toEqual([])
    write(fx.root, { 'lib/w.ts': code.replace("'a'", "'branch text'") })
    expect(text(drift(f2))).toContain('lib/w.ts: outside the ranges')
    write(fx.root, { 'lib/w.ts': code.replace("'a'", "'develop text'").replace('export const other = 1', 'export const other = 2') })
    expect(text(drift(f2))).toContain('lib/w.ts: inside range 1')
  }, T)
  const SPECS: L.RangeSpec[] = [{ from: { line: '^const RULES = ' }, to: { next: '^\\}\\s*$' } }]
  const PRE =['// top', 'const keep = 1', "const RULES = 'new branch text'", 'const T = {', '}', 'export const tail = 2', ''].join('\n')
  const DEV = ['// top', 'const keep = 1', 'const added = 3', "const RULES = 'old text'", 'const T = {', '}', 'export const tail = 2', ''].join('\n')
  test('the range check passes a correct merge', () => {
    const merged = ['// top', 'const keep = 1', 'const added = 3', "const RULES = 'new branch text'", 'const T = {', '}', 'export const tail = 2', ''].join('\n')
    expect(L.rangeCheck(merged, DEV, PRE, SPECS)).toEqual([])
  })
  test('a merged copy of a range-scoped file that lost a line of develop\'s outside its range fails the range check', () => {
    const merged = ['// top', 'const keep = 1', "const RULES = 'new branch text'", 'const T = {', '}', 'export const tail = 2', ''].join('\n')
    expect(L.rangeCheck(merged, DEV, PRE, SPECS).join('\n')).toContain('differs from develop\'s text')
  })
  test('a merged copy with a line of develop\'s spliced inside a range fails the range check', () => {
    const merged = ['// top', 'const keep = 1', 'const added = 3', "const RULES = 'new branch text'", "  + 'develop'", 'const T = {', '}', 'export const tail = 2', ''].join('\n')
    expect(L.rangeCheck(merged, DEV, PRE, SPECS).join('\n')).toContain('inside range 1')
  })
})

describe('fixtures: report', () => {
  const setup = (gone: L.Route) => {
    const fx = repo({ 'docs/OLD.md': OLD, 'docs/GONE.md': 'Gone now.\n' })
    write(fx.root, { 'docs/NEW.md': NEW_GOOD })
    setLedger(fx, [ROUTE_OLD, gone], {}, { 'E1-handoff.jsonl': [H1, DEPLOY, FINDING] })
    return fx
  }
  test('report: writes REPORT-th.md and retired.json', () => {
    const fx = setup({ path: 'docs/GONE.md', fate: 'deleted', agent: 'E1', new: ['docs/NEW.md'] })
    expect(check(fx, 'report', { state: 'landing' }).errors).toEqual([])
    expect(JSON.parse(readFileSync(join(fx.ledger, 'retired.json'), 'utf8'))).toEqual({ 'docs/GONE.md': 'docs/NEW.md' })
    expect(readFileSync(join(fx.ledger, 'REPORT-th.md'), 'utf8')).toContain('| `docs/OLD.md` | rewritten | 3 | 2 |')
  }, T)
  test('report: a deleted path with no new home fails', () => {
    const fx = setup({ path: 'docs/GONE.md', fate: 'deleted', agent: 'E1', new: [] })
    expect(text(check(fx, 'report', { state: 'landing' }))).toContain('docs/GONE.md: fate deleted but no new home')
    expect(existsSync(join(fx.ledger, 'retired.json'))).toBe(false)
  }, T)
})

describe('fixtures: scope, shorts and ranges', () => {
  test('a path in added is read and extracted at its commit, with a new short that leaves the existing shorts as they were', () => {
    const fx = repo({ 'docs/a/NOTE.md': '# A\n\nThe first note.\n' })
    const route: L.Route = { path: 'docs/a/NOTE.md', fate: 'rewritten', agent: 'E1', new: ['docs/a/NOTE.md'] }
    setLedger(fx, [route])
    expect(scopeOf(fx).map(e => e.short)).toEqual(['NOTE'])
    git(fx.root, 'branch', 'develop')
    git(fx.root, 'switch', '-q', 'develop')
    write(fx.root, { 'docs/b/NOTE.md': '# B\n\nAdded on develop.\nA second line.\n' })
    const d1 = commit(fx.root, 'add b')
    git(fx.root, 'switch', '-q', 'main')
    expect(existsSync(join(fx.root, 'docs/b/NOTE.md'))).toBe(false)
    writeFileSync(join(fx.ledger, 'routing.json'), JSON.stringify({ entries: [route, { path: 'docs/b/NOTE.md', fate: 'rewritten', agent: 'E1', new: ['docs/a/NOTE.md'] }] }))
    writeFileSync(join(fx.ledger, 'base.json'), JSON.stringify({ ...L.emptyBase(fx.base), added: { 'docs/b/NOTE.md': d1 } }))
    const ctx = ctxOf(fx)
    const m = L.makeScope(ctx)
    expect(m.errors).toEqual([])
    L.writeScope(ctx, m.scope, m.evidence)
    const b = scopeOf(fx).find(e => e.path === 'docs/b/NOTE.md')!
    expect(scopeOf(fx).map(e => [e.path, e.short])).toEqual([['docs/a/NOTE.md', 'NOTE'], ['docs/b/NOTE.md', 'b/NOTE']])
    expect([b.source, b.commit, b.lines]).toEqual(['added', d1, '1-4'])
    setRows(fx, { 'DR-b-NOTE.jsonl': [{ id: 'DR:b/NOTE#1', old: 'docs/b/NOTE.md', lines: '1', kind: 'heading', fate: 'heading', text: 'B' },
      { id: 'DR:b/NOTE#2', old: 'docs/b/NOTE.md', lines: '3-4', kind: 'history', fate: 'stale', text: 'added on develop', evidence: d1 }] })
    expect(check(fx, 'coverage', { src: ['docs/b/NOTE.md'] }).errors).toEqual([])
    expect(check(fx, 'fields', { src: ['docs/b/NOTE.md'] }).errors).toEqual([])
  }, T)
  const CODE = ['// header', "import x from 'y'", '', "const RULES = 'a'", "  + 'b'", "const INTRO = 'c'", 'const TEMPLATE_TEXT = {', "  blank: 'd',", '}', '', 'export const other = 1', ''].join('\n')
  const SPECS: L.RangeSpec[] = [{ from: { line: '^const RULES = ' }, to: { next: '^\\}\\s*$' }, must_contain: ['^const INTRO = ', '^const TEMPLATE_TEXT\\b'] }]
  test('the named anchors give shifted numbers on a copy with lines inserted above', () => {
    expect(L.findRanges(CODE, SPECS)).toEqual({ ranges: [[4, 9]], errors: [] })
    expect(L.findRanges(`a\nb\nc\n${CODE}`, SPECS)).toEqual({ ranges: [[7, 12]], errors: [] })
  })
  test('a named anchor that matches two lines fails', () => {
    expect(L.findRanges(CODE.replace('// header', "const RULES = 'x'"), SPECS).errors.join('\n')).toContain('matches 2 lines, not one')
  })
  test('comments_above takes the run of // lines directly above', () => {
    const t = ['x', '// one', '// two', 'export function agentFileOf(o) {', '  return 1', '}', ''].join('\n')
    expect(L.findRanges(t, [{ from: { comments_above: '^export function agentFileOf\\(' }, to: { next: '^\\}\\s*$' } }])).toEqual({ ranges: [[2, 6]], errors: [] })
  })
  test('a --no-skip run without history must fail', () => {
    const fx = standard()
    const base = JSON.parse(readFileSync(join(fx.ledger, 'base.json'), 'utf8'))
    writeFileSync(join(fx.ledger, 'base.json'), JSON.stringify({ ...base, commit: '0123456789abcdef0123456789abcdef01234567' }))
    const plain = L.run(ctxOf(fx), ['coverage', 'fresh'])
    expect(plain.results.map(r => r.status)).toEqual(['pass', 'skip'])
    expect(plain.exit).toBe(0)
    const strict = L.run(ctxOf(fx, { noSkip: true }), ['coverage', 'fresh'])
    expect(strict.exit).toBe(1)
    expect(strict.results.map(r => r.status)).toEqual(['fail', 'fail'])
    expect(text(strict.results[1])).toContain('skipped under --no-skip: no git history holding 0123456789abcdef')
  }, T)
  test('a --packet for one carried row holds its old lines and its block', () => {
    const fx = standard()
    const list = join(fx.ledger, 'sample.txt')
    writeFileSync(list, 'E1:OLD#2\n')
    const out = join(fx.ledger, 'packet.json')
    expect(L.main(['--packet', list, '--out', out, '--root', fx.root, '--ledger', fx.ledger, '--memory-dir', fx.mem], () => {})).toBe(0)
    const p = JSON.parse(readFileSync(out, 'utf8'))
    expect(p.rows).toHaveLength(1)
    expect(p.rows[0].old_lines).toEqual([{ n: 3, text: 'The deploy ships HEAD through tests/detached.ps1 every time.' }])
    expect(p.rows[0].blocks).toEqual([{ target: 'docs/NEW.md', lines: '3-3', holds_all_anchors: true, text: 'The deploy ships HEAD through tests/detached.ps1, so a deploy needs a commit.' }])
  }, T)
  test('the prose blocks: heading, table row, list item with its nested item, paragraph, fence', () => {
    const b = L.proseBlocks(['# H', '| a | b |', '', '- item', '  more', '  - nested', '', 'para one', 'para two', '```', 'x', '', 'y', '```', ''].join('\n'), false)
    expect(b.map(x => [x.start, x.end])).toEqual([[1, 1], [2, 2], [4, 6], [6, 6], [8, 9], [10, 14]])
  })
})

describe('fixtures: only Bun built-ins', () => {
  test('ledger.ts and this test import only node:, bun: and the checker', () => {
    for (const f of ['scripts/docs/ledger.ts', 'tests/tools/ledger.test.ts']) {
      const src = readFileSync(join(L.REPO_ROOT, f), 'utf8')
      const specs = [...src.matchAll(/^import[^'"\n]*from\s+'([^']+)'/gm)].map(m => m[1])
      expect(specs.length).toBeGreaterThan(0)
      expect(specs.filter(s => !/^(node|bun):/.test(s) && s !== '../../scripts/docs/ledger.ts')).toEqual([])
      expect(/\brequire\(/.test(src)).toBe(false)
    }
  })
})

// ---------------------------------------------------------------------------------------------------------------
const real = L.makeCtx()
const realScope = existsSync(join(real.ledger, 'scope.json')) ? L.loadScope(real)! : []
const hasRealBase = L.hasCommit(L.REPO_ROOT, '10af44e')

describe('real routing (phase 0a)', () => {
  test.skipIf(!hasRealBase)('the named anchors of C5.1 give 24-31, 124-144 and 1-9, 11-13, 17-30, 32-57, 109 at 10af44e', () => {
    const routes = L.loadRouting(real)
    for (const [path, want] of [['settings-app/lib/workspaces.ts', '24-31'], ['settings-app/lib/progress-files.ts', '124-144'], ['.claude/workflows/pre-release-audit.js', '1-9,11-13,17-30,32-57,109']]) {
      const f = L.findRanges(L.show(L.REPO_ROOT, '10af44e', path)!, routes.find(r => r.path === path)!.ranges!)
      expect(f.errors).toEqual([])
      expect(L.formatSpec(f.ranges.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)))).toBe(want)
    }
  })
  test('scope.json has the shorts C5.1 names', () => {
    const short = (p: string) => realScope.find(e => e.path === p)?.short
    expect(short('docs/HANDOFF.md')).toBe('HANDOFF')
    expect(short('.claude/skills/root-cause/SKILL.md')).toBe('root-cause/SKILL')
    expect(short('worker-kit/skills/director-inbox/SKILL.md')).toBe('director-inbox/SKILL')
    expect(short('worker-kit/memory-repo/templates/task.md')).toBe('templates/task')
    expect(short('worker-kit/memory-repo/.github/ISSUE_TEMPLATE/task.md')).toBe('ISSUE_TEMPLATE/task')
    expect(short('README.md')).toBe('README')
    expect(short('worker-kit/README.md')).toBe('worker-kit/README')
    expect(short('worker-kit/memory-repo/README.md')).toBe('memory-repo/README')
    expect(short('.claude/settings.json')).toBe('.claude/settings')
    expect(short('bot/.claude/settings.json')).toBe('bot/.claude/settings')
    expect(short('bot/CLAUDE.md')).toBe('bot/CLAUDE')
    expect(short('settings-app/web/CLAUDE.md')).toBe('web/CLAUDE')
    expect(short('.claude/skills/best-practice-first/evals/handoff-queue-choice/prompt.md')).toBe('handoff-queue-choice/prompt')
    expect(short('memory:develop-branch.md')).toBe('mem:develop-branch')
    expect(new Set(realScope.map(e => e.short)).size).toBe(realScope.length)
  })
  test('scope.json holds the 162 base paths, the 11 files of this round (ten of 2026-11-12 and locked-instructions.md of 2026-11-14), both code ranges, every note of base.json memory and 4 out-of-scope files', () => {
    const by = (s: string) => realScope.filter(e => e.source === s)
    expect(by('base')).toHaveLength(162)
    expect(by('evidence_at')).toHaveLength(11)
    // 32 at phase 0 (31 notes and MEMORY.md); a note re-extracted later (C12) adds one to both.
    expect(by('memory').map(e => e.path.slice(7)).sort()).toEqual(Object.keys(L.loadBase(real).memory).sort())
    expect(by('outside-filter').filter(e => e.ranges).map(e => e.path)).toEqual(['settings-app/lib/progress-files.ts', 'settings-app/lib/workspaces.ts'])
    expect(realScope.filter(e => e.fate === 'out-of-scope').map(e => e.path).sort()).toEqual(['settings-app/hooks/audit.ts', 'settings-app/hooks/guard-rules.ts', 'settings-app/hooks/guard.ts', 'settings-app/hooks/notify.ts'])
    expect(realScope.filter(e => e.fate === 'evidence')).toHaveLength(24)
  })
})

describe('live ledger (red until phase F)', () => {
  const needsHistory = new Set(['fresh', 'evidence', 'coverage', 'scope', 'ids'])
  let results: Map<string, L.PartResult> | null = null
  const resultOf = (p: string) => {
    if (!results) results = new Map(L.run(real).results.map(r => [r.part, r]))
    return results.get(p)!
  }
  for (const p of L.PARTS.filter(x => L.RUNS[x][real.state] === 'run')) {
    test.skipIf(needsHistory.has(p) && !hasRealBase)(`live: ${p}`, () => {
      expect(resultOf(p).errors.slice(0, 20)).toEqual([])
    }, 60000)
  }
})
