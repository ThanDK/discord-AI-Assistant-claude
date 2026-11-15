// The bot's start, stop and restart buttons in the frame of every page (docs/ADR-020 B-M1). A restart went out
// at one tap with no question, and neither it nor a stop said that a /progress-record round under way would be
// cut off in the middle. The server decides when to ask; the page asks.
import './setup'
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cutsRound } from '../../settings-app/lib/requests'
import { SHELL } from '../../settings-app/web/src/app/core/i18n/text'

const REPO = resolve(import.meta.dir, '..', '..')
const read = (...p: string[]) => readFileSync(join(REPO, ...p), 'utf8').replaceAll('\r\n', '\n')

describe('a round under way', () => {
  test('a stop and a restart are asked once more, each in its own words; a start never is', () => {
    expect(cutsRound('stop', true, false)!.text).toContain('ปิดบอต')
    expect(cutsRound('restart', true, false)!.text).toContain('รีสตาร์ตบอต')
    expect(cutsRound('stop', true, false)!.text).toContain('ตัดรอบ /progress-record')
    expect(cutsRound('start', true, false)).toBeNull()
  })
  test('no round, or the owner said yes: nothing more is asked', () => {
    expect(cutsRound('stop', false, false)).toBeNull()
    expect(cutsRound('restart', false, false)).toBeNull()
    expect(cutsRound('stop', true, true)).toBeNull()
    expect(cutsRound('restart', true, true)).toBeNull()
  })
  test('the route asks before it does anything, and takes the page\'s yes', () => {
    const route = read('settings-app', 'routes', 'app.ts')
    const at = route.indexOf("api('POST', 'bot/:id'")
    const body = route.slice(at, route.indexOf('\n  })', at))
    const ask = body.indexOf('if (cut) return json({ error: cut.text, needsConfirm: true, title: cut.title }, 409)')
    expect(ask).toBeGreaterThan(-1)
    expect(body.indexOf('await manual(action, actor)')).toBeGreaterThan(ask)
    expect(body).toContain("cutsRound(action, roundRunning(activeHome(), Date.now()), body?.confirmCutoff === true)")
  })
})

describe('the buttons', () => {
  const store = read('settings-app', 'web', 'src', 'app', 'core', 'state', 'app.store.ts')
  test('a restart asks first, like a stop, with words of its own', () => {
    expect(store).toContain("if (cmd === 'restart' && !(await this.dialogs.ask({ title: SHELL.restartTitle, text: SHELL.restartText, okLabel: SHELL.restart }))) return;")
    expect(store).toContain("if (cmd === 'stop' && !(await this.dialogs.ask({ title: SHELL.stopTitle, text: SHELL.stopText, okLabel: SHELL.stop, danger: true }))) return;")
    expect(SHELL.restartText).toContain('หยุดกลางคัน')
    expect(SHELL.restartText).toContain('DM')
  })
  test('the request goes through the helper that shows the server\'s question and sends the yes', () => {
    expect(store).toContain("this.api.withCutoffConfirm('POST', API.bot(cmd), StatusAnswer.pick({ bot: true }), {}, SHELL.roundTitle,")
    // "No" at that question leaves the page as it was.
    expect(store).toMatch(/withCutoffConfirm\('POST', API\.bot\(cmd\)[^\n]*\n\s*if \(!r\) return;/)
  })
})

// docs/ADR-020 D5: "sign out every other device" signs out every session but this one, the other owners' too.
// The dialog read as if it were about the person's own devices.
describe('signing out every other device', () => {
  test('the dialog names the other people whose devices go, each once; alone, it names nobody', async () => {
    const { othersSignedIn } = await import('../../settings-app/web/src/app/features/access/sessions-view')
    const { ACCESS } = await import('../../settings-app/web/src/app/core/i18n/access')
    const sessions = [
      { userId: 'me', name: 'ผม', current: true }, { userId: 'me', name: 'ผม' },
      { userId: 'other', name: 'ANKIDUN' }, { userId: 'other', name: 'ANKIDUN' }, { userId: 'local', name: 'บนคอมนี้ (key)' },
    ]
    expect(othersSignedIn(sessions, 'me')).toEqual(['ANKIDUN', 'บนคอมนี้ (key)'])
    expect(othersSignedIn(sessions.slice(0, 2), 'me')).toEqual([])
    expect(ACCESS.othersText(['ANKIDUN'])).toContain('รวมอุปกรณ์ของ ANKIDUN')
    expect(ACCESS.othersText([])).not.toContain('รวมอุปกรณ์ของ')
    expect(read('settings-app', 'web', 'src', 'app', 'features', 'access', 'access-page.ts')).toContain('ACCESS.othersText(othersSignedIn(this.sessions(), this.app.state()!.me.id))')
  })
})

// docs/ADR-020 D4: the sign-in page through the public door, when Login with Discord is not set for that address
// (the machine was renamed, or the client secret is gone): it showed its title and nothing else.
describe('a sign-in page with no way in', () => {
  test('it says so, and what to do instead', async () => {
    const { LOGIN } = await import('../../settings-app/web/src/app/core/i18n/login')
    const page = read('settings-app', 'web', 'src', 'app', 'features', 'login', 'login-page.ts')
    expect(page).toContain('@if (!discord() && !dm()) { <div class="notice warn">{{ t.noWay }}</div> }')
    expect(LOGIN.noWay).toContain('DM')
    expect(LOGIN.noWay).toContain('คอมที่รันบอต')
  })
})
