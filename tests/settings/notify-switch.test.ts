// The first layer in docs/ADR-004: a notify switch that is off means the DM is never sent, on any
// path. The one rule is noticeAllowed; each path that sends is held to it here, and hooks/notify.ts is
// really run (in safe mode, where a DM only prints a line).
import './setup'
import { describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { noticeAllowed } from '../../settings-app/lib/notices'
import { ACCESS } from '../../settings-app/web/src/app/core/i18n/access'

const APP = resolve(import.meta.dir, '..', '..', 'settings-app')
const read = (file: string) => readFileSync(join(APP, file), 'utf8')

describe('the one rule', () => {
  test('off means no; on or not set means yes', () => {
    for (const kind of ['online', 'offline', 'url'] as const) {
      expect(noticeAllowed(kind, { [kind]: false })).toBe(false)
      expect(noticeAllowed(kind, { [kind]: true })).toBe(true)
      expect(noticeAllowed(kind, {})).toBe(true)
      // One switch does not speak for another.
      const others = Object.fromEntries((['online', 'offline', 'url'] as const).filter(k => k !== kind).map(k => [k, false]))
      expect(noticeAllowed(kind, others)).toBe(true)
    }
  })

  test('"you are an owner now" has no switch: it goes once, to the first owner', () => {
    expect(noticeAllowed('paired', { online: false, offline: false, url: false })).toBe(true)
  })
})

describe('every path that sends asks it', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap(n => {
    if (n === 'node_modules' || n === 'web') return []
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : []
  })

  test('only server.ts and hooks/notify.ts send a DM', () => {
    const senders = walk(APP).filter(f => /\bsendDM\(/.test(readFileSync(f, 'utf8'))).map(f => f.slice(APP.length + 1).replace(/\\/g, '/')).sort()
    expect(senders).toEqual(['hooks/notify.ts', 'lib/discord.ts', 'server.ts'])
  })

  test('each owner\'s own switches are asked on both paths that send to all owners', () => {
    const server = read('server.ts')
    const fn = server.slice(server.indexOf('async function notifyOwners('), server.indexOf('// True when owners were told'))
    expect(fn).toContain('noticeRecipients(kind, cfg.owners, cfg.notify, cfg.notifyFor)')
    expect(read('hooks/notify.ts')).toContain('noticeRecipients(mode, config.owners, config.notify, config.notifyFor)')
    expect(read('hooks/notify.ts')).not.toMatch(/for \(const id of config\.owners\)/)
  })

  test('lib/pairing.ts tells the owners through what server.ts hands it, and itself sends only to the person who asked', () => {
    const src = read('lib/pairing.ts')
    expect(src).not.toMatch(/\bsendDM\(/)
    expect(src).toContain('await tellOwners(')
    expect(read('server.ts')).toContain("startPairingWatch(who => notifyOwners('request', undefined, undefined, who))")
  })

  test('server.ts: notices go through notifyOwners, which asks first; the other send is the link an owner asked for', () => {
    const src = read('server.ts')
    const fn = src.slice(src.indexOf('async function notifyOwners('), src.indexOf('// True when owners were told'))
    expect(fn.indexOf('noticeAllowed(kind, cfg.notify)')).toBeGreaterThan(-1)
    expect(fn.indexOf('noticeAllowed(kind, cfg.notify)')).toBeLessThan(fn.indexOf('sendDM('))
    const sends = [...src.matchAll(/\bsendDM\(([^,]+),\s*([^)\n]+)/g)].map(m => m[2])
    expect(sends.length).toBe(2)
    expect(sends.some(s => s.startsWith('message'))).toBe(true)
    expect(sends.some(s => s.startsWith('loginLinkText'))).toBe(true)
    expect(fn).toContain('noticeCard(')
  })

  test('server.ts: a new tunnel address asks too, and answers "done" so it is not retried', () => {
    const src = read('server.ts')
    const fn = src.slice(src.indexOf('async function onTunnelUrl('), src.indexOf('// ---------- bot process control'))
    expect(fn).toContain("if (!noticeAllowed('url', readConfig().notify)) return true")
  })
})

// hooks/notify.ts as the bot runs it, with the app not answering: its fallback is the path that has no
// server.ts in front of it.
async function runHook(mode: 'online' | 'offline', notify: Record<string, boolean>): Promise<string> {
  const tmp = mkdtempSync(join(tmpdir(), 'notify-hook-'))
  try {
    const root = join(tmp, 'root')
    mkdirSync(join(root, '.local'), { recursive: true })
    mkdirSync(join(tmp, 'state'), { recursive: true })
    // Port 1: nothing listens there, so the hook goes straight to its fallback.
    writeFileSync(join(root, 'bot.config.json'), JSON.stringify({ $schemaVersion: 6, owners: ['100000000000000001'], settingsPort: 1, notify }))
    const p = Bun.spawn(['bun', join(APP, 'hooks', 'notify.ts'), mode], {
      cwd: APP,
      env: { ...process.env, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: join(tmp, 'state') },
      stdout: 'pipe', stderr: 'pipe',
    })
    const out = await new Response(p.stdout).text()
    await p.exited
    return out
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

describe('hooks/notify.ts, really run', () => {
  test('switch on: the DM goes (in safe mode it prints that line)', async () => {
    expect(await runHook('online', { online: true, offline: true, url: true })).toContain('[safe mode] DM to 100000000000000001')
    expect(await runHook('offline', { online: true, offline: true, url: true })).toContain('[safe mode] DM to 100000000000000001')
  })

  test('switch off: nothing at all', async () => {
    expect(await runHook('online', { online: false, offline: true, url: true })).not.toContain('[safe mode] DM')
    expect(await runHook('offline', { online: true, offline: false, url: true })).not.toContain('[safe mode] DM')
  })
})

describe('what the page says', () => {
  const offline = /title: 'แจ้งเมื่อบอตออฟไลน์', description: '([^']+)'/.exec(read('lib/settings/schema/notify.ts'))?.[1] ?? ''

  test('the switches: off means never sent, and they apply to every owner', () => {
    expect(ACCESS.notifyLead).toContain('owner ทุกคน')
    expect(ACCESS.notifyLead).toContain('ปิดแล้วจะไม่ส่ง')
  })

  test('"offline" off: a bot that goes down sends no DM, and it does not promise one when on', () => {
    expect(offline).toContain('ถ้าปิดสวิตช์นี้ บอตล่ม')
    expect(offline).toContain('ไม่มี DM แจ้ง')
    expect(offline).toContain('ยังไม่แจ้ง')
  })

  test('a new address does not claim to carry a login link: notices hold no token', () => {
    const src = read('web/src/app/core/i18n/access.ts')
    expect(src).not.toContain('พร้อมลิงก์เข้าสู่ระบบ')
    expect(src).toContain('ไม่มีลิงก์เข้าสู่ระบบ')
  })
})
