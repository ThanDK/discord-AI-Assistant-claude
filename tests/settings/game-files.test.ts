// /progress-record with the game's repository (settings-app/lib/game-files.ts, docs/ADR-015): which files of
// the game the bot may read. The first layout is the prototype game's (Godot with C#), the first repository
// this runs on: the bot gets its documents, pictures and card data, never its code or another AI's orders.
import './setup'
import { describe, expect, test } from 'bun:test'
import { ASSET_EXT, DATA_EXT, DEFAULT_RULES, DOC_EXT, RULE_PATTERN, classify, ruleProblem, type Classified, type GameFilesRules } from '../../settings-app/lib/game-files'

const NONE: GameFilesRules = { docs: [], assets: [], data: [] }
// Every rule matches every path, so a null under these can only come from the check the test names.
const ALL: GameFilesRules = { docs: ['**'], assets: ['**'], data: ['**'] }
const only = (over: Partial<GameFilesRules>): GameFilesRules => ({ ...NONE, ...over })
const DOC: Classified = { kind: 'doc', convert: null }
const ASSET: Classified = { kind: 'asset', convert: null }
const DATA: Classified = { kind: 'data', convert: null }
type Result = [string, Classified | null]
// Each path with what it came to, so a failure names the path.
const results = (paths: string[], rules: GameFilesRules): Result[] => paths.map(p => [p, classify(p, rules)])
const allNull = (paths: string[]): Result[] => paths.map(p => [p, null])

describe('the prototype game, with the default rules', () => {
  test('its documents, its pictures and its card data go to the bot; its code, its engine files and its AI files do not', () => {
    const layout: Result[] = [
      ['README.md', DOC],
      ['docs/GDD.md', DOC],
      ['docs/Stat list.docx', { kind: 'doc', convert: 'docx' }],
      ['docs/Combat Flow.pptx', { kind: 'doc', convert: 'pptx' }],
      ['assets/sprites/characters/Goblin.png', ASSET],
      ['assets/sprites/characters/Goblin.png.import', null],
      // a Godot resource is text that can carry a script
      ['assets/sprites/characters/GoblinCombatFrames.tres', null],
      ['data/cards/foe_cards.json', DATA],
      ['scripts/Combat.cs', null],
      ['scenes/Main.tscn', null],
      ['project.godot', null],
      ['AGENTS.md', null],
      ['.agents/skills/x/SKILL.md', null],
      ['.godot/imported/x', null],
      ['LICENSE', null],
      ['PrototypeCardCombat.csproj', null],
    ]
    expect(results(layout.map(([p]) => p), DEFAULT_RULES)).toEqual(layout)
  })

  test('AGENTS.md is left out for being another AI\'s orders: a note of the same shape beside it goes', () => {
    expect(classify('NOTES.md', DEFAULT_RULES)).toEqual(DOC)
    expect(classify('AGENTS.md', DEFAULT_RULES)).toBeNull()
  })

  test('the right kind of file in another kind\'s folder is not taken', () => {
    expect(results(['docs/Goblin.png', 'docs/cards.json', 'assets/notes.md', 'assets/foes.csv', 'data/notes.md', 'data/Goblin.png', 'notes/plan.md', 'Goblin.png', 'cards.json'], DEFAULT_RULES))
      .toEqual(allNull(['docs/Goblin.png', 'docs/cards.json', 'assets/notes.md', 'assets/foes.csv', 'data/notes.md', 'data/Goblin.png', 'notes/plan.md', 'Goblin.png', 'cards.json']))
  })
})

describe('how a rule matches (Bun.Glob, checked here rather than assumed)', () => {
  test('"*.md" is the root only; "docs/**" is every folder under docs/, and not a folder that only starts like it', () => {
    expect(classify('README.md', only({ docs: ['*.md'] }))).toEqual(DOC)
    expect(classify('docs/a.md', only({ docs: ['*.md'] }))).toBeNull()
    expect(classify('docs/a.md', only({ docs: ['docs/**'] }))).toEqual(DOC)
    expect(classify('docs/a/b/c.md', only({ docs: ['docs/**'] }))).toEqual(DOC)
    expect(classify('docsx/a.md', only({ docs: ['docs/**'] }))).toBeNull()
    expect(classify('docs/a/b.md', only({ docs: ['docs/*'] }))).toBeNull()
    expect(classify('assets/ui/icons/sword.png', only({ assets: ['assets/**/*.png'] }))).toEqual(ASSET)
  })

  test('a folder\'s letters match as they are, like git on Linux; the ending is compared in lower case', () => {
    expect(classify('Docs/a.md', DEFAULT_RULES)).toBeNull()
    expect(classify('README.MD', DEFAULT_RULES)).toBeNull()
    expect(classify('docs/GDD.MD', DEFAULT_RULES)).toEqual(DOC)
    expect(classify('docs/Stat list.DOCX', DEFAULT_RULES)).toEqual({ kind: 'doc', convert: 'docx' })
    expect(classify('docs/Flow.PpTx', DEFAULT_RULES)).toEqual({ kind: 'doc', convert: 'pptx' })
    expect(classify('assets/Goblin.PNG', DEFAULT_RULES)).toEqual(ASSET)
    expect(classify('data/Foes.CSV', DEFAULT_RULES)).toEqual(DATA)
  })

  test('names with spaces, Thai letters and several dots', () => {
    expect(results(['docs/Combat Flow v2.pptx', 'docs/เอกสารออกแบบ.md', 'docs/v1.2/notes.txt', 'docs/a.b.c.md', 'assets/ตัวละคร/ก็อบลิน.png'], DEFAULT_RULES).map(([, r]) => r))
      .toEqual([{ kind: 'doc', convert: 'pptx' }, DOC, DOC, DOC, ASSET])
    expect(classify('เอกสาร/ข้อมูลเกม.docx', only({ docs: ['เอกสาร/**'] }))).toEqual({ kind: 'doc', convert: 'docx' })
  })

  test('a file with no ending, or an ending no list has, is nothing', () => {
    expect(results(['docs/README', 'docs/notes.', 'docs/a.markdown', 'assets/x.exr'], ALL)).toEqual(allNull(['docs/README', 'docs/notes.', 'docs/a.markdown', 'assets/x.exr']))
  })
})

describe('never given to the bot, whatever the rules say', () => {
  test('a folder or file whose name starts with "." (tools\' folders)', () => {
    const paths = ['.git/description.md', '.godot/imported/a.png', '.agents/skills/x/SKILL.md', '.claude/rules/a.md', '.vscode/notes.md', '.github/README.md', 'docs/.hidden/a.md', 'docs/.notes.md', 'assets/.cache/a.png', '.env.json']
    expect(results(paths, ALL)).toEqual(allNull(paths))
  })

  test('another AI\'s instruction files, in any letter case and any folder', () => {
    const paths = ['AGENTS.md', 'agents.md', 'docs/Agents.MD', 'CLAUDE.md', 'docs/sub/claude.md', 'CLAUDE.local.md', 'docs/CLAUDE.LOCAL.MD', 'GEMINI.md', 'data/gemini.md']
    expect(results(paths, ALL)).toEqual(allNull(paths))
    // Only those names: one that merely contains them is a document like any other.
    expect(results(['docs/AGENTS-notes.md', 'docs/MY_CLAUDE.md', 'docs/claude.md.txt', 'docs/gemini.markdown.md'], ALL).map(([, r]) => r)).toEqual([DOC, DOC, DOC, DOC])
  })

  test('what an engine writes about an import', () => {
    const paths = ['assets/a.png.import', 'assets/a.png.uid', 'assets/a.png.meta', 'docs/GDD.md.import', 'scripts/Combat.cs.uid', 'Assets/Goblin.png.META']
    expect(results(paths, ALL)).toEqual(allNull(paths))
  })

  test('code, scenes and project files', () => {
    const paths = ['scripts/Combat.cs', 'scripts/player.gd', 'scenes/Main.tscn', 'assets/x.tres', 'project.godot', 'export_presets.cfg', 'Game.csproj', 'Game.sln', 'tools/build.ps1', 'tools/run.sh', 'tools/a.bat', 'tools/a.cmd', 'web/a.js', 'web/a.ts', 'tools/a.py', 'bin/Game.dll', 'bin/Game.exe', 'Makefile', 'LICENSE', 'web/index.html']
    expect(results(paths, ALL)).toEqual(allNull(paths))
  })

  test('a path that is not one plain path inside the repository', () => {
    const paths = [
      '', 'docs/../AGENTS.md', '../secret.md', 'docs/..', 'docs/a..b.md',
      'docs\\a.md', '/docs/a.md', 'docs//a.md', 'docs/', 'C:/docs/a.md', 'C:a.md', 'c:\\docs\\a.md',
      'docs/a\nb.md', 'docs/a.md\n', 'docs/a\u0000.md', 'docs/a\tb.md', 'docs/a\u007f.md', 'docs/a\u0085.md',
      // what plain `git ls-files` prints for docs/ก.md (without -z)
      '"docs/\\340\\270\\201.md"',
    ]
    expect(results(paths, ALL)).toEqual(allNull(paths))
  })

  test('a backslash is refused before any rule: "*.md" alone would take a\\b.md as a file at the root', () => {
    expect(classify('a\\b.md', only({ docs: ['*.md'] }))).toBeNull()
  })

  test('a name Windows would store under another name, or not as a file: the check was made on one name and the file would land on another', () => {
    const paths = [
      'docs/a.md:hidden', 'docs/a<b.md', 'docs/a>b.md', 'docs/a|b.md', 'docs/a?.md', 'docs/a*.md', 'docs/"a".md',
      'docs./a.md', 'docs /a.md', 'docs/a.md ', 'docs/a.md.',
      'docs/con.md', 'docs/NUL.txt', 'docs/Aux.md', 'docs/prn', 'docs/com1.md', 'docs/LPT9.txt', 'con/a.md',
    ]
    expect(results(paths, ALL)).toEqual(allNull(paths))
  })

  // Each path in these two tests was given to Git for Windows 2.56 with `git update-index --add --cacheinfo`
  // in a scratch repository (2026-11-14), which refuses a path it would not check out with "Invalid path".
  test('the names Git for Windows refuses, so a clone never holds them: a device name with spaces before its dot, lpt0, the console\'s names, and git~1, the short name of .git', () => {
    const paths = [
      'docs/nul .md', 'docs/con .txt', 'docs/aux  .md', 'docs/prn .png', 'docs/lpt1 .txt', 'docs/com9 .json',
      'docs/lpt0.md', 'docs/lpt0.png',
      'docs/conin$.md', 'docs/CONOUT$.md', 'docs/conin$ .md',
      'GIT~1/a.md', 'docs/GIT~1/a.md', 'docs/Git~1/a.png',
    ]
    expect(results(paths, ALL)).toEqual(allNull(paths))
  })

  test('names git takes are files like any other, also when they only start like a device: com0.md was also cloned and read back', () => {
    const paths = [
      'docs/Console.md', 'docs/com10.md', 'docs/nullable.md', 'docs/auxiliary.md', 'docs/com0.md',
      'docs/conin.md', 'docs/conin$x.md', 'docs/clock$.md', 'docs/git~1.md', 'docs/GIT~2/a.md',
    ]
    expect(results(paths, ALL)).toEqual(paths.map(p => [p, DOC]))
  })
})

describe('the rules and the kinds', () => {
  test('empty lists: nothing of that kind, and the other kinds as before', () => {
    const paths = ['README.md', 'docs/GDD.md', 'assets/sprites/characters/Goblin.png', 'data/cards/foe_cards.json']
    expect(results(paths, NONE)).toEqual(allNull(paths))
    expect(results(paths, { ...DEFAULT_RULES, docs: [] }).map(([, r]) => r)).toEqual([null, null, ASSET, DATA])
    expect(results(paths, { ...DEFAULT_RULES, assets: [] }).map(([, r]) => r)).toEqual([DOC, DOC, null, DATA])
    expect(results(paths, { ...DEFAULT_RULES, data: [] }).map(([, r]) => r)).toEqual([DOC, DOC, ASSET, null])
  })

  test('the lists are the agreed ones, cannot be changed by a caller, and hold nothing that runs', () => {
    expect([...DOC_EXT]).toEqual(['md', 'txt', 'pdf', 'docx', 'pptx'])
    expect([...ASSET_EXT].sort()).toEqual(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'tga', 'psd', 'kra', 'ase', 'aseprite', 'xcf', 'blend', 'fbx', 'glb', 'gltf', 'obj', 'wav', 'ogg', 'mp3', 'flac', 'ttf', 'otf'].sort())
    expect([...DATA_EXT]).toEqual(['json', 'csv'])
    for (const list of [DOC_EXT, ASSET_EXT, DATA_EXT]) expect(Object.isFrozen(list)).toBe(true)
    const runs = ['cs', 'gd', 'gdshader', 'tscn', 'tres', 'godot', 'csproj', 'sln', 'js', 'mjs', 'ts', 'py', 'sh', 'ps1', 'bat', 'cmd', 'exe', 'dll', 'html', 'import', 'uid', 'meta']
    expect([...DOC_EXT, ...ASSET_EXT, ...DATA_EXT].filter(e => runs.includes(e))).toEqual([])
  })

  test('no ending is in two lists, so each file is one kind by its ending even when every rule matches it', () => {
    const all = [...DOC_EXT, ...ASSET_EXT, ...DATA_EXT]
    expect(new Set(all).size).toBe(all.length)
    for (const ext of DOC_EXT) expect(classify(`x/a.${ext}`, ALL)?.kind).toBe('doc')
    for (const ext of ASSET_EXT) expect(classify(`x/a.${ext}`, ALL)).toEqual(ASSET)
    for (const ext of DATA_EXT) expect(classify(`x/a.${ext}`, ALL)).toEqual(DATA)
  })

  test('only Word and PowerPoint files are marked for turning into text', () => {
    expect(results(['docs/a.docx', 'docs/a.pptx', 'docs/a.pdf', 'docs/a.md', 'docs/a.txt'], DEFAULT_RULES).map(([, r]) => r))
      .toEqual([{ kind: 'doc', convert: 'docx' }, { kind: 'doc', convert: 'pptx' }, DOC, DOC, DOC])
  })

  test('a rule the settings would refuse matches nothing, though Bun.Glob would read it', () => {
    // To Bun.Glob '!docs/**' is every file outside docs/, and '{}' and '[]' pick between names.
    expect(new Bun.Glob('!docs/**').match('scripts/a.md')).toBe(true)
    expect(classify('scripts/a.md', only({ docs: ['!docs/**'] }))).toBeNull()
    expect(classify('scripts/a.md', only({ docs: ['{docs,scripts}/**'] }))).toBeNull()
    expect(classify('scripts/a.md', only({ docs: ['[s]cripts/**'] }))).toBeNull()
    // A good rule beside it still works.
    expect(classify('docs/a.md', only({ docs: ['!docs/**', 'docs/**'] }))).toEqual(DOC)
  })
})

describe('the rules the settings accept', () => {
  const good = ['docs/**', '*.md', '*.txt', 'assets/**', 'data/**', '**', 'a', 'Design Docs/**', 'assets/sprites/*.png', 'docs/v1.2/*', 'game-design_notes/**', 'เอกสาร/**', 'ข้อมูลเกม/*.json', 'x'.repeat(100)]
  const bad: [string, string][] = [
    ['', 'ว่างอยู่'],
    ['x'.repeat(101), 'ยาวเกิน 100'],
    ['docs\\**', 'ไม่ใช้ \\'],
    ['/docs/**', 'ห้ามขึ้นต้นด้วย /'],
    ['../**', 'สองตัวติดกัน'],
    ['docs/../**', 'สองตัวติดกัน'],
    ['a..b/**', 'สองตัวติดกัน'],
    ['{docs,scripts}/**', '{ [ !'],
    ['[d]ocs/**', '{ [ !'],
    ['!docs/**', '{ [ !'],
    ['docs/', 'ลงท้ายด้วย /'],
    ['docs//**', '/ ติดกัน'],
    ['.github/**', 'ขึ้นต้นด้วย .'],
    ['docs/.notes/**', 'ขึ้นต้นด้วย .'],
    ['.', 'ขึ้นต้นด้วย .'],
    [' docs/**', 'เว้นวรรค'],
    ['docs/** ', 'เว้นวรรค'],
    // Windows drops a dot or a space at the end of a name, so classify never takes such a file
    ['docs/a.md.', 'ลงท้ายด้วย . หรือเว้นวรรค'],
    ['docs/*.', 'ลงท้ายด้วย . หรือเว้นวรรค'],
    ['docs/a /b.md', 'ลงท้ายด้วย . หรือเว้นวรรค'],
    ['Design Docs./**', 'ลงท้ายด้วย . หรือเว้นวรรค'],
    ['docs/?.md', 'ใช้ได้เฉพาะ'],
    ['docs/a:b', 'ใช้ได้เฉพาะ'],
    ['C:/docs/**', 'ใช้ได้เฉพาะ'],
    ['docs/\n', 'ใช้ได้เฉพาะ'],
    ['docs/é/**', 'ใช้ได้เฉพาะ'],
  ]

  test('the default rules and ordinary ones pass', () => {
    for (const rule of [...DEFAULT_RULES.docs, ...DEFAULT_RULES.assets, ...DEFAULT_RULES.data, ...good]) expect([rule, ruleProblem(rule)]).toEqual([rule, null])
  })

  test('each kind of wrong rule is said for what it is, in one short Thai sentence', () => {
    for (const [rule, says] of bad) {
      const problem = ruleProblem(rule)
      expect([rule, problem?.includes(says)]).toEqual([rule, true])
      expect(problem!.length).toBeLessThan(100)
      expect(problem).toMatch(/[\u0E00-\u0E7F]/)
    }
  })

  // z.toJSONSchema writes RULE_PATTERN.source, with no flags, into the schema the page gets; a page that checks
  // a rule builds it again from that text. (The page checks a record's fields so; addListItem checks no pattern yet.)
  test('the schema\'s pattern and ruleProblem agree on every rule, also when built again from the text the JSON schema carries', () => {
    expect(RULE_PATTERN.flags).toBe('')
    const page = new RegExp(RULE_PATTERN.source)
    for (const rule of [...good, ...bad.map(([r]) => r)]) {
      const fine = ruleProblem(rule) === null
      expect([rule, RULE_PATTERN.test(rule)]).toEqual([rule, fine])
      expect([rule, page.test(rule)]).toEqual([rule, fine])
    }
  })
})
