// What the bot may read of a game repository (lib/game-prepare.ts, docs/ADR-015), against bare
// repositories on this PC (./fixture.ts). Held here: the ledger comes from the app's own clone, so a file
// planted in the bot's folder is never an asset, and its history holds when a repository cannot be read.
import '../setup'
import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TMP } from '../setup'
import { cloneDirOf } from '../../../settings-app/lib/game-repos'
import { LEDGER_OWN, readLedger } from '../../../settings-app/lib/asset-ledger'
import { LEDGER_FILE } from '../../../settings-app/lib/game-prepare'
import { HOME, MEM, gameFixture, git, ident, ledger, one, png, prepare, push, put, remote, set, short } from './fixture'

gameFixture()

describe('the ledger', () => {
  test('every asset file with git\'s fingerprint, its size and its picture\'s size, from the app\'s own clone', async () => {
    const work = remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    await one('setup')
    const l = ledger()
    const f = l.repos.game.files['assets/sprites/characters/Goblin.png']
    expect(f).toMatchObject({ size: 33, image: { type: 'png', width: 64, height: 32 }, first: { commit: short(work) }, changed: { commit: short(work) } })
    expect(f.sha).toBe(git(['rev-parse', 'HEAD:assets/sprites/characters/Goblin.png'], work))
    expect(Object.keys(l.repos.game.files)).toEqual(['assets/sprites/characters/Goblin.png'])
  })
  test('a file changed upstream keeps when it first came and gets when it last changed', async () => {
    const work = remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    const first = short(work)
    await one('setup')
    push(work, 'bigger goblin', w => put(w, 'assets/sprites/characters/Goblin.png', png(128, 64)))
    await one()
    const f = ledger().repos.game.files['assets/sprites/characters/Goblin.png']
    expect(f.first.commit).toBe(first)
    expect(f.changed.commit).toBe(short(work))
    expect(f.image).toMatchObject({ width: 128, height: 64 })
  })
  test('a file planted in the bot\'s copy is not an asset: the ledger is the clone\'s', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    const p = await one('setup')
    put(join(HOME(), ...p.copy!.split('/')), 'assets/sprites/characters/Fake.png', png(1, 1))
    await one()
    expect(Object.keys(ledger().repos.game.files)).toEqual(['assets/sprites/characters/Goblin.png'])
  })
  test('no memory clone yet: nothing is written there', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    Bun.spawnSync(['cmd', '/c', 'rmdir', '/s', '/q', MEM()])
    await one('setup')
    expect(existsSync(join(MEM(), ...LEDGER_FILE.split('/')))).toBe(false)
  })
  // The use audit of 2026-11-14 (findings 1, 8, 10, 24): the ledger was started empty at every preparation and
  // read back through a shape its own writer could break, so a repository that could not be read once lost
  // its history, and one asset over a million bytes made the whole file unreadable for ever after.
  const firstOf = (path: string) => ledger().repos.game.files[path].first.commit
  test('a repository that cannot be read this time keeps what the ledger had of it', async () => {
    const work = remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    await one('setup')
    const commit = short(work)
    Bun.spawnSync(['cmd', '/c', 'rmdir', '/s', '/q', cloneDirOf('game')])
    for (const why of ['round', 'timer'] as const) {
      expect((await one(why)).state).toBe('missing')
      expect(ledger().repos.game.commit).toBe(commit)
      expect(firstOf('assets/sprites/characters/Goblin.png')).toBe(commit)
    }
    // Cloned again later: the picture is still first seen at the commit it first came in.
    push(work, 'another picture', w => put(w, 'assets/sprites/characters/Orc.png', png(16, 16)))
    expect((await one('setup')).state).toBe('ok')
    expect(firstOf('assets/sprites/characters/Goblin.png')).toBe(commit)
    expect(firstOf('assets/sprites/characters/Orc.png')).toBe(short(work))
  })
  test('of two repositories, the one that can be read goes on and the other keeps its entry', async () => {
    remote('acme/game')
    const other = remote('acme/second')
    set('director.gameRepos', ['acme/game', 'acme/second'])
    await prepare(HOME(), 'setup')
    const before = ledger().repos.game
    Bun.spawnSync(['cmd', '/c', 'rmdir', '/s', '/q', cloneDirOf('game')])
    push(other, 'more', w => put(w, 'assets/sprites/characters/Bat.png', png(8, 8)))
    await prepare(HOME(), 'round')
    expect(ledger().repos.game).toEqual(before)
    expect(Object.keys(ledger().repos.second.files)).toContain('assets/sprites/characters/Bat.png')
  })
  test('an asset of more than a million bytes: the ledger still reads back, and its history holds across a pull', async () => {
    const work = remote('acme/game')
    push(work, 'music', w => put(w, 'assets/music/theme.ogg', new Uint8Array(1_200_000).fill(7)))
    const first = short(work)
    set('director.gameRepos', ['acme/game'])
    await one('setup')
    expect(ledger().repos.game.files['assets/music/theme.ogg'].size).toBe(1_200_000)
    push(work, 'a document', w => put(w, 'docs/More.md', 'more'))
    await one()
    expect(firstOf('assets/music/theme.ogg')).toBe(first)
    expect(ledger().repos.game.files['assets/music/theme.ogg'].changed.commit).toBe(first)
  })
  test('nothing new in the game: the ledger in the memory is the same file, byte for byte', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    let t = Date.parse('2026-11-14T10:00:00Z')
    await prepare(HOME(), 'setup', () => t)
    const before = readFileSync(join(MEM(), ...LEDGER_FILE.split('/')), 'utf8')
    t += 15 * 60_000
    await prepare(HOME(), 'timer', () => t)
    expect(readFileSync(join(MEM(), ...LEDGER_FILE.split('/')), 'utf8')).toBe(before)
  })
  test('the check that "done" means a file exists reads the app\'s own ledger: one the bot rewrote in the memory changes nothing', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    await one('setup')
    const forged = JSON.parse(readFileSync(join(MEM(), ...LEDGER_FILE.split('/')), 'utf8'))
    forged.repos.game.files['assets/sprites/characters/Dragon.png'] = forged.repos.game.files['assets/sprites/characters/Goblin.png']
    const real = forged.repos.game.files['assets/sprites/characters/Goblin.png'].first.commit
    forged.repos.game.files['assets/sprites/characters/Goblin.png'] = { ...forged.repos.game.files['assets/sprites/characters/Goblin.png'], first: { commit: '0000000', at: '2020-01-01T00:00:00+00:00' } }
    writeFileSync(join(MEM(), ...LEDGER_FILE.split('/')), JSON.stringify(forged))
    expect(Object.keys(readLedger().repos.game.files)).not.toContain('assets/sprites/characters/Dragon.png')
    // And the next preparation puts the memory's copy right again.
    await one()
    expect(Object.keys(ledger().repos.game.files)).not.toContain('assets/sprites/characters/Dragon.png')
    // Nor does a history the bot rewrote there become the history: it comes from the app's own ledger.
    expect(firstOf('assets/sprites/characters/Goblin.png')).toBe(real)
  })
  test('a PC with no ledger of its own yet (the bot moved there) takes the history from the memory\'s copy, once', async () => {
    const work = remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    await one('setup')
    const commit = short(work)
    rmSync(LEDGER_OWN)
    push(work, 'a document', w => put(w, 'docs/More.md', 'more'))
    await one()
    expect(firstOf('assets/sprites/characters/Goblin.png')).toBe(commit)
  })
  test('an own ledger that is damaged keeps every entry that still reads, and is never taken for an empty one', async () => {
    const work = remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    await one('setup')
    const commit = short(work)
    const own = JSON.parse(readFileSync(LEDGER_OWN, 'utf8'))
    own.repos.game.files['assets/odd.png'] = { sha: 'not a sha', size: -1 }
    writeFileSync(LEDGER_OWN, JSON.stringify(own))
    expect(Object.keys(readLedger().repos.game.files)).toEqual(['assets/sprites/characters/Goblin.png'])
    push(work, 'a document', w => put(w, 'docs/More.md', 'more'))
    await one()
    expect(firstOf('assets/sprites/characters/Goblin.png')).toBe(commit)
  })
  // The dry run of 2026-11-14: the round committed every file it wrote and left the ledger out, so the memory
  // on GitHub never had it. The app stages it, and the round's own commit takes it with the rest.
  test('the ledger is staged in the memory clone, so the round\'s commit takes it', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    Bun.spawnSync(['cmd', '/c', 'rmdir', '/s', '/q', MEM()])
    git(['init', '-q', '-b', 'main', MEM()], TMP)
    put(MEM(), 'README.md', 'memory')
    git(['add', '-A'], MEM())
    git([...ident, 'commit', '-q', '-m', 'template'], MEM())
    await one('setup')
    expect(git(['status', '--porcelain'], MEM())).toBe(`A  ${LEDGER_FILE}`)
  })
  test('a memory clone with no commit yet is left alone: its first pull must find nothing staged', async () => {
    remote('acme/game')
    set('director.gameRepos', ['acme/game'])
    Bun.spawnSync(['cmd', '/c', 'rmdir', '/s', '/q', MEM()])
    git(['init', '-q', '-b', 'main', MEM()], TMP)
    await one('setup')
    expect(git(['status', '--porcelain', '-uall'], MEM())).toBe(`?? ${LEDGER_FILE}`)
  })
})
