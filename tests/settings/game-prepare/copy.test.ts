// What the bot may read of a game repository (lib/game-prepare.ts, docs/ADR-015), against bare
// repositories on this PC (./fixture.ts). Held here: the copy has the documents, assets and game data and
// never code or another AI's instructions; Word and PowerPoint files arrive as text. The summary is in
// summary.test.ts and the ledger in ledger.test.ts.
import '../setup'
import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { GAME_DIR, copiesOf, preparedOf } from '../../../settings-app/lib/game-prepare'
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
  test('a second preparation of the same commit says again what was not copied, and names no file that is not there', async () => {
    const work = remote('acme/game')
    push(work, 'a broken Word file', w => put(w, 'docs/Broken.docx', 'not a zip'))
    set('director.gameRepos', ['acme/game'])
    const first = await one('setup')
    expect(first.skipped.map(s => s.path)).toEqual(['docs/Broken.docx'])
    const again = await one()
    expect(again.skipped).toEqual(first.skipped)
    expect(again.files.map(f => f.path)).not.toContain('docs/Broken.docx')
    expect(summary()).toContain('not copied:')
    // The Director page is told the same: what was copied, and what was not and why.
    expect(preparedOf().game).toMatchObject({ commit: again.commit, state: 'ok', counts: again.counts, skipped: first.skipped })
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
