// What the bot may read of a game repository (lib/game-prepare.ts, docs/ADR-015), against bare
// repositories on this PC (./fixture.ts). Held here: the copy has the documents, assets and game data and
// never code or another AI's instructions; Word and PowerPoint files arrive as text. The summary is in
// summary.test.ts and the ledger in ledger.test.ts.
import '../setup'
import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GAME_DIR, LIMITS, copiesOf, preparedOf } from '../../../settings-app/lib/game-prepare'
import { HOME, gameFixture, one, prepare, push, put, remote, set, short, summary } from './fixture'

gameFixture()

describe('the copy the bot reads', () => {
  test('documents, assets and game data, never code, engine files or another AI\'s instructions', async () => {
    const work = remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    const p = await one('setup')
    expect(p).toMatchObject({ state: 'ok', error: null, commit: short(work), counts: { doc: 4, asset: 1, data: 1 } })
    expect(p.copy).toBe(`${GAME_DIR}/game@${short(work)}`)
    const copy = join(HOME(), ...p.copy!.split('/'))
    const files = (dir: string, at = ''): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? files(join(dir, d.name), `${at}${d.name}/`) : [`${at}${d.name}`]))
    // .manifest.json: which content the copy holds, for the next copy to share what did not change.
    expect(files(copy).sort()).toEqual(['.manifest.json', 'README.md', 'assets/sprites/characters/Goblin.png', 'data/cards/foe_cards.json', 'docs/Combat Flow.pptx.txt', 'docs/GDD.md', 'docs/Stat list.docx.txt'])
  })
  test('a file the attributes of the repository change on checkout is copied as the commit holds it', async () => {
    const work = remote('acme/game')
    push(work, 'line ends', w => { put(w, '.gitattributes', 'docs/*.md text eol=crlf\n'); put(w, 'docs/Rules.md', 'one\ntwo\n') })
    set('director.gameRepos', ['acme/game'])
    const p = await one('setup')
    expect(p.skipped).toEqual([])
    expect(readFileSync(join(HOME(), ...p.copy!.split('/'), 'docs', 'Rules.md'), 'utf8')).toBe('one\ntwo\n')
  })
  test('Word and PowerPoint files arrive as their text', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    const p = await one('setup')
    const copy = join(HOME(), ...p.copy!.split('/'))
    expect(readFileSync(join(copy, 'docs', 'Stat list.docx.txt'), 'utf8')).toContain('HP 100 & ATK 12')
    const slides = readFileSync(join(copy, 'docs', 'Combat Flow.pptx.txt'), 'utf8')
    expect(slides.indexOf('เริ่มเทิร์น')).toBeLessThan(slides.indexOf('จบเทิร์น'))
  })
  test('the rules are the owner\'s: an empty list of data reads no data', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    set('director.progress.dataFiles', [])
    expect((await one('setup')).counts).toEqual({ doc: 4, asset: 1, data: 0 })
  })
  test('one copy per commit: a second preparation of the same commit makes nothing new, a new commit makes a new copy and the one before stays', async () => {
    const work = remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    const first = (await one('setup')).copy
    expect((await one()).copy).toBe(first)
    push(work, 'two', w => put(w, 'docs/GDD.md', 'ตัวคูณดาเมจ 2 เท่า'))
    const second = (await one()).copy
    push(work, 'three', w => put(w, 'docs/GDD.md', 'ตัวคูณดาเมจ 3 เท่า'))
    const third = (await one()).copy
    expect(new Set([first, second, third]).size).toBe(3)
    // The copy the summary names and the one before it: an older one goes.
    expect(copiesOf(HOME()).game.sort()).toEqual([second, third].sort())
  })
  // Fable's audit of 2026-11-14: a second preparation of a commit returned the copy as it stood, so what was
  // not copied went unsaid, and a change of the rules never reached the copy.
  // Its name said "... and names no file that is not there", and it looked at the first-read list only; the
  // list of changed files is held in summary.test.ts (the use audit of 2026-11-14, finding 12).
  test('a second preparation of the same commit says again what was not copied, and its list of files to read first has no file that is not there', async () => {
    const work = remote('acme/game')
    push(work, 'a broken Word file', w => put(w, 'docs/Broken.docx', 'not a zip'))
    set('director.gameRepos', ['acme/game'])
    const first = await one('setup')
    expect(first.skipped.map(s => s.path)).toEqual(['docs/Broken.docx'])
    expect(first.skipped[0].kind).toBe('doc')
    const again = await one()
    expect(again.skipped).toEqual(first.skipped)
    expect(again.files.map(f => f.path)).not.toContain('docs/Broken.docx')
    expect(summary()).toContain('not copied: docs 1 · data 0 · assets 0')
    expect(summary()).toContain('documents and game data not copied (the round did not read them):\n- docs/Broken.docx: ')
    // The Director page is told the same: what was copied, and what was not and why.
    expect(preparedOf().game).toMatchObject({ commit: again.commit, state: 'ok', counts: again.counts, skipped: first.skipped, left: { doc: 1, data: 0, asset: 0 } })
  })
  // The use audit of 2026-11-14, finding 11: git lists a tree by path, so assets/ and data/ came before docs/,
  // and a game with many or heavy assets used the copy's limits up before its documents. The fixture has four
  // documents, one game data file and one asset.
  const files = (copy: string, at = ''): string[] => readdirSync(join(HOME(), ...copy.split('/'), ...at.split('/').filter(Boolean)), { withFileTypes: true }).flatMap(d => (d.isDirectory() ? files(copy, `${at}${d.name}/`) : [`${at}${d.name}`]))
  test('the limit on files is spent on documents first, then game data, then assets, and what is left out is counted by kind', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    const four = (await prepare(HOME(), 'setup', Date.now, { ...LIMITS, files: 4 }))![0]
    expect(four.counts).toEqual({ doc: 4, asset: 0, data: 0 })
    expect(files(four.copy!).sort()).toEqual(['.manifest.json', 'README.md', 'docs/Combat Flow.pptx.txt', 'docs/GDD.md', 'docs/Stat list.docx.txt'])
    expect(four.skipped).toEqual([{ path: 'data/cards/foe_cards.json', why: 'เกินเพดานของสำเนา', kind: 'data' }, { path: 'assets/sprites/characters/Goblin.png', why: 'เกินเพดานของสำเนา', kind: 'asset' }])
    expect(summary()).toContain('not copied: docs 0 · data 1 · assets 1')
    expect(preparedOf().game.left).toEqual({ doc: 0, data: 1, asset: 1 })
    // One more place: the game data comes before the asset.
    const five = (await prepare(HOME(), 'round', Date.now, { ...LIMITS, files: 5 }))![0]
    expect(five.counts).toEqual({ doc: 4, asset: 0, data: 1 })
    expect(five.skipped.map(s => s.path)).toEqual(['assets/sprites/characters/Goblin.png'])
  })
  test('the limit on bytes is spent the same way: an asset that would fill it does not keep a document out', async () => {
    const work = remote('acme/game')
    push(work, 'a heavy asset', w => put(w, 'assets/Aaa.png', new Uint8Array(5000)))
    set('director.gameRepos', ['acme/game'])
    // Room for every document and the game data, and not for the heavy asset as well.
    const p = (await prepare(HOME(), 'setup', Date.now, { ...LIMITS, bytes: 6000 }))![0]
    expect(p.counts.doc).toBe(4)
    expect(p.counts.data).toBe(1)
    expect(p.skipped).toEqual([{ path: 'assets/Aaa.png', why: 'เกินเพดานของสำเนา', kind: 'asset' }])
    expect(p.counts.asset).toBe(1)
  })
  test('more files left out than are named: the count is of all of them, on the page and in the summary', async () => {
    const work = remote('acme/game')
    push(work, 'sixty pictures', w => { for (let n = 0; n < 60; n++) put(w, `assets/many/p${String(n).padStart(2, '0')}.png`, 'x') })
    set('director.gameRepos', ['acme/game'])
    const p = (await prepare(HOME(), 'setup', Date.now, { ...LIMITS, files: 5 }))![0]
    expect(p.skipped).toHaveLength(61)
    const note = preparedOf().game
    expect(note.skipped).toHaveLength(50)
    expect(note.left).toEqual({ doc: 0, data: 0, asset: 61 })
    expect(summary()).toContain('not copied: docs 0 · data 0 · assets 61')
    expect(summary()).toContain('assets not copied:\n- assets/many/p00.png: เกินเพดานของสำเนา')
    expect(summary()).toContain('- and 11 more')
    expect(summary()).not.toContain('documents and game data not copied')
  })
  // A copy made before the order changed may lack the documents the limits left out. It is made again, once.
  test('a copy an earlier version made is made again, and so is one made under other limits', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    const p = await one('setup')
    const dir = join(HOME(), ...p.copy!.split('/'))
    const manifest = JSON.parse(readFileSync(join(dir, '.manifest.json'), 'utf8'))
    expect(manifest.v).toBe(3)
    rmSync(join(dir, 'docs', 'GDD.md'))
    // The same commit, the same rules, the manifest of today: the copy is taken as it stands.
    await one()
    expect(existsSync(join(dir, 'docs', 'GDD.md'))).toBe(false)
    writeFileSync(join(dir, '.manifest.json'), JSON.stringify({ ...manifest, v: 2 }))
    await one()
    expect(existsSync(join(dir, 'docs', 'GDD.md'))).toBe(true)
    rmSync(join(dir, 'docs', 'GDD.md'))
    await prepare(HOME(), 'round', Date.now, { ...LIMITS, files: 4999 })
    expect(existsSync(join(dir, 'docs', 'GDD.md'))).toBe(true)
  })
  test('a change of the rules reaches the copy of the same commit: data the owner stopped is no longer there', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    const p = await one('setup')
    const data = join(HOME(), ...p.copy!.split('/'), 'data', 'cards', 'foe_cards.json')
    expect(existsSync(data)).toBe(true)
    set('director.progress.dataFiles', [])
    const q = await one()
    expect(q.counts.data).toBe(0)
    expect(existsSync(data)).toBe(false)
    expect(existsSync(join(HOME(), ...q.copy!.split('/'), 'docs', 'GDD.md'))).toBe(true)
    set('director.progress.dataFiles', ['data/**'])
    expect((await one()).counts.data).toBe(1)
    expect(existsSync(data)).toBe(true)
  })
  test('a repository taken off the list leaves nothing the bot could read', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    await one('setup')
    expect(copiesOf(HOME()).game).toHaveLength(1)
    set('director.gameRepos', [])
    await prepare(HOME(), 'timer')
    expect(copiesOf(HOME())).toEqual({})
  })
})
