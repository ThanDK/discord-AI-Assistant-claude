// Why a git command of the app's own failed, from what git printed (lib/git-explain.ts). The use audit of
// 2026-11-14, finding 14: the test named for the private-repository hint asserted nothing about it, the hint
// could not be reached in any test, and the cause was matched after the text had been cut to 240 characters.
// The texts below are git's and GitHub's own, typed here: they hold the code to those words, not to what
// GitHub sends next year (the live wording is proved only by one real pull with a revoked token).
import { describe, expect, test } from 'bun:test'
import { gitCause, point, scrub, short, type GitCause } from '../../settings-app/lib/git-explain'

// What git prints before it gets to the point: long enough to push the cause past the old cut.
const NOISE = `Cloning into 'C:/Users/someone/AppData/Local/discord-coordinator/game-clones/prototype-game.cloning-12345'...\nremote: Enumerating objects: 12345, done.\nremote: Counting objects: 100% (12345/12345), done.\nremote: Compressing objects: 100% (4567/4567), done.\n`

describe('the cause of a git failure', () => {
  const cases: [GitCause, string, string[]][] = [
    ['auth', 'no token, a wrong or expired one, one with no access, a repository that is gone', [
      "fatal: could not read Username for 'https://github.com': terminal prompts disabled",
      // Each of git's ways of saying it, alone: one may come without the others.
      "fatal: could not read Username for 'https://github.com': No such device or address",
      "fatal: could not read Password for 'https://x-access-token@github.com': No such device or address",
      'fatal: Cannot prompt because terminal prompts disabled',
      "fatal: Authentication failed for 'https://github.com/acme/game.git/'",
      'remote: Invalid username or password.',
      "remote: Invalid username or token. Password authentication is not supported for Git operations.\nfatal: Authentication failed for 'https://github.com/acme/game.git/'",
      'remote: Repository not found.\nfatal: repository \'https://github.com/acme/game.git/\' not found',
      "fatal: unable to access 'https://github.com/acme/game.git/': The requested URL returned error: 403",
      "remote: Write access to repository not granted.\nfatal: unable to access 'https://github.com/acme/memory.git/': The requested URL returned error: 403",
      'remote: Permission to acme/memory.git denied to someone.',
    ]],
    ['history', 'the history was rewritten upstream, or the clone holds something of its own', [
      'fatal: Not possible to fast-forward, aborting.',
      'hint: Diverging branches can\'t be fast-forwarded, you need to either:',
      'error: Your local changes to the following files would be overwritten by merge:\n\tdocs/GDD.md',
      'fatal: refusing to merge unrelated histories',
      ' + 1a2b3c4...5d6e7f8 main       -> origin/main  (forced update)',
    ]],
    ['empty', 'a remote with no commit yet', [
      'warning: You appear to have cloned an empty repository.',
      "Your configuration specifies to merge with the ref 'refs/heads/main'\nfrom the remote, but no such ref was fetched.",
      "fatal: Couldn't find remote ref main",
    ]],
    ['locked', 'a git that was ended left its lock', [
      "fatal: Unable to create 'C:/x/game-clones/game/.git/index.lock': File exists.",
      'Another git process seems to be running in this repository, e.g. an editor opened by git commit.',
    ]],
    ['network', 'GitHub could not be reached', [
      "fatal: unable to access 'https://github.com/acme/game.git/': Could not resolve host: github.com",
      "fatal: unable to access 'https://github.com/acme/game.git/': Failed to connect to github.com port 443 after 21050 ms: Could not connect to server",
      "fatal: unable to access 'https://github.com/acme/game.git/': Recv failure: Connection was reset",
      // Said without "unable to access", as another transport says it.
      'ssh: Could not resolve hostname github.com: Name or service not known',
      'error: RPC failed; curl 28 Operation timed out after 300000 milliseconds with 0 out of 0 bytes received',
      'ssh: connect to host github.com port 22: Connection refused',
      'error: RPC failed; curl 7 Failed to connect to github.com port 443',
    ]],
    ['gone', 'a path that is no repository', [
      "fatal: 'C:/x/test-remotes/acme/nowhere.git' does not appear to be a git repository\nfatal: Could not read from remote repository.",
    ]],
  ]
  for (const [cause, what, texts] of cases) {
    test(`${cause}: ${what}`, () => {
      for (const t of texts) {
        expect(`${t.slice(0, 50)}: ${gitCause(t)}`).toBe(`${t.slice(0, 50)}: ${cause}`)
        // The same words after everything git prints first: the cause is found in the whole text.
        expect(NOISE.length).toBeGreaterThan(240)
        expect(gitCause(NOISE + t)).toBe(cause)
      }
    })
  }
  test('a text that fits no cause is no cause: it is shown as git said it', () => {
    for (const t of ['', 'fatal: bad object HEAD', 'error: something new that nobody has seen', 'Already up to date.']) expect(gitCause(t)).toBe('other')
  })
  // A refused token names its own instruction before a network fault does: the 403 line also says "unable to access".
  test('a 403 is a refused token, not a network fault', () => {
    expect(gitCause("fatal: unable to access 'https://github.com/a/b.git/': The requested URL returned error: 403")).toBe('auth')
    expect(gitCause("fatal: unable to access 'https://github.com/a/b.git/': The requested URL returned error: 500")).toBe('other')
  })
})

describe('what is shown of git\'s own text', () => {
  test('nothing that could be a credential: not an address with a name in it, not a token', () => {
    const said = scrub({ err: "fatal: unable to access 'https://x-access-token:github_pat_11ABCDEFG0123456789_abcdefghijklmnopqrstuvwxyz@github.com/a/b.git/': and github_pat_11ABCDEFG0123456789_zzzz again", out: '' })
    expect(said).not.toMatch(/github_pat_|x-access-token/)
    expect(said).toContain("'https://github.com/a/b.git/'")
    expect(said).toContain('***')
  })
  test('what git wrote as an error comes first, its other output only when there is none; one line, cut to a length', () => {
    expect(scrub({ err: 'the error', out: 'the output' })).toBe('the error')
    expect(scrub({ err: '', out: 'the output' })).toBe('the output')
    expect(short('a\n\n  b\tc  ')).toBe('a b c')
    expect(short('x'.repeat(500))).toHaveLength(240)
    expect(short('x'.repeat(500), 10)).toHaveLength(10)
  })
  // Seen in the app's own test: "Cloning into '<a long folder>'..." used up the 240 characters, and the line
  // that said why was cut in the middle.
  test('it starts where git says why: at its first "fatal:" or "error:" line, not at what it printed before', () => {
    expect(point(`${NOISE}fatal: 'C:/x/nowhere.git' does not appear to be a git repository\nfatal: Could not read from remote repository.`)).toBe("fatal: 'C:/x/nowhere.git' does not appear to be a git repository\nfatal: Could not read from remote repository.")
    expect(point(`${NOISE}error: something\nfatal: the end`)).toBe('error: something\nfatal: the end')
    // A text with no such line, and one that opens with it, are shown whole; the words inside a line do not count.
    expect(point('Already up to date.')).toBe('Already up to date.')
    expect(point('fatal: first\nmore')).toBe('fatal: first\nmore')
    expect(point('a remote said: fatal: not at the start of a line')).toBe('a remote said: fatal: not at the start of a line')
  })
})
