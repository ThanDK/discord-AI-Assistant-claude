// The routes every page starts from: who is signed in, the whole state, the logs, the settings through
// their schema, and the bot's own start, stop and restart. Moved out of server.ts unchanged (docs/ADR-011);
// what needs the running server (its state cache, what a saved setting sets in motion) is handed in.
import * as auth from '../lib/auth'
import { readConfig, remoteEmails, snowflake } from '../lib/store'
import { HttpError } from '../lib/infra/http-error'
import { userInfo, usersInfo } from '../lib/discord'
import { tunnelState } from '../lib/tunnel'
import { slashStatus } from '../lib/slash'
import { readAdminLog, readAuditLog } from '../lib/logs'
import { LEVELS, debugOn, devlogStats, readDevlog } from '../lib/infra/devlog'
import { applyChanges, readSettings, restartsOf, schemaInfo, settings, type Applied, type Change } from '../lib/settings/service'
import { manual } from '../lib/botctl'
import { roundRunning } from '../lib/progress-hooks'
import { activeHome } from '../lib/progress-files'
import { cutsRound } from '../lib/requests'
import { runScript } from '../lib/script'
import { ROUTE_FIELDS, confirmOf, need, oneOf } from '../lib/requests'
import type { Api, Ctx, Effects, Json, SaveLegacy } from './types'

type Deps = {
  doorOf: (ctx: Ctx) => string
  fullState: (ctx: Ctx) => Promise<unknown>
  botState: (fresh?: boolean) => Promise<any>
  needsRestart: (status: any) => boolean
  stateVersion: () => string
  sameTag: (header: string | null | undefined, tag: string) => boolean
  cutoffOf: (ctx: Ctx) => (a: Applied) => string | null
  afterChange: (applied: Applied[], actor?: string) => Promise<Effects>
  saveLegacy: SaveLegacy
}

export function registerAppRoutes(api: Api, json: Json, deps: Deps): void {
  const { doorOf, fullState, botState, needsRestart, stateVersion, sameTag, cutoffOf, afterChange, saveLegacy } = deps

  api('GET', 'me', async ({ ctx }) => {
    const me = ctx.session!.userId
    if (me === auth.LOCAL_USER) return json({ id: me, name: 'เจ้าของเครื่อง (บนคอมนี้)', avatar: null, local: true, door: doorOf(ctx) })
    const info = await userInfo(me)
    return json({ id: me, name: info?.name ?? me, avatar: info?.avatar ?? null, local: ctx.local, door: doorOf(ctx) })
  })
  api('GET', 'state', async ({ ctx }) => json(await fullState(ctx)))
  api('GET', 'lookup/:id', async ({ id }) => {
    const info = await userInfo(snowflake(id, 'User ID'))
    return info ? json(info) : json({ error: 'ไม่พบผู้ใช้ Discord ที่มี ID นี้' }, 404)
  })
  // needsRestart from this same answer: a page that opened while the app was still checking (it had no answer
  // yet) learns it here, and not only at its next full reload.
  api('GET', 'status', async () => {
    const bot = await botState()
    return json({ bot, needsRestart: needsRestart(bot), remote: { enabled: readConfig().remoteAccess, emails: remoteEmails(), ...tunnelState() }, slash: slashStatus(), stateVersion: stateVersion() })
  })
  api('GET', 'logs', async ({ ctx }) => {
    const q = ctx.url.searchParams
    const limit = Math.min(500, Math.max(1, Number(q.get('limit')) || 100))
    if (q.get('kind') === 'admin') {
      const rows = readAdminLog(limit, q.get('tool') ?? undefined)
      const infos = await usersInfo(rows.map(r => r.actor).filter(a => /^\d{17,20}$/.test(a)))
      const nameOf = (a: string) => a === auth.LOCAL_USER ? 'บนคอมนี้' : a === 'system' ? 'ระบบ' : infos[a]?.name ?? a
      return json(rows.map(r => ({ ...r, actorName: nameOf(r.actor) })))
    }
    return json(readAuditLog(limit, q.get('tool') ?? undefined))
  })
  // The devlog tab: newest lines first, filtered by minimum level and text, plus the debug window
  // and how full today's file is. Lines are already redacted when written.
  api('GET', 'devlog', ({ ctx }) => {
    const q = ctx.url.searchParams
    const level = LEVELS.find(l => l === q.get('level')) ?? 'debug'
    const rows = readDevlog({ limit: Math.min(1000, Math.max(1, Number(q.get('limit')) || 200)), level, q: (q.get('q') ?? '').slice(0, 100) })
    const s = settings().logs
    return json({ debug: { on: debugOn(), until: devlogStats().debugUntil || null, hours: s.debugHours, setting: s.debug }, file: devlogStats(), rows })
  })

  // ---- settings through the schema (lib/settings, ADR-002) ----
  api('GET', 'schema', ({ ctx }) => {
    const info = schemaInfo()
    const keep = { ETag: `W/"${info.hash}"`, 'Cache-Control': 'private, no-cache' }
    if (sameTag(ctx.req.headers.get('if-none-match'), keep.ETag)) return new Response(null, { status: 304, headers: { ...keep, Vary: 'Accept-Encoding' } })
    return json(info, 200, keep)
  })
  api('GET', 'settings', () => json(readSettings()))
  // Body: { changes: [{ path, from, to }], confirm?: [path] }. `from` is the value the page showed:
  // a field someone else changed meanwhile answers 409 with its current value instead of being
  // overwritten. High-risk values answer 428 with the Thai text to confirm; `to: null` = default.
  api('PATCH', 'settings', async ({ ctx, body, log }) => {
    const list: unknown[] = Array.isArray(body.changes) ? body.changes : []
    if (!list.length || list.length > 50) throw new HttpError(400, 'ต้องมีรายการที่จะแก้ 1-50 รายการ')
    const changes: Change[] = list.map(c => {
      if (!c || typeof c !== 'object' || typeof (c as any).path !== 'string' || !Object.hasOwn(c, 'from') || !Object.hasOwn(c, 'to')) {
        throw new HttpError(400, 'แต่ละรายการต้องมี path, from และ to')
      }
      return { path: (c as any).path, from: (c as any).from, to: (c as any).to }
    })
    const confirm = Array.isArray(body.confirm) ? body.confirm.filter((p: unknown) => typeof p === 'string') : []
    const applied = applyChanges(changes, { checkFrom: true, gate: true, local: ctx.local, confirm, cutoff: cutoffOf(ctx), actor: ctx.session?.userId })
    const effects = await afterChange(applied, ctx.session?.userId)
    for (const a of applied) log('แก้ตั้งค่า', `${a.path}: ${JSON.stringify(a.from)} → ${JSON.stringify(a.to)}`)
    return json({ ok: true, applied: applied.map(({ path, from, to }) => ({ path, from, to })), restart: restartsOf(applied), effects, ...readSettings() })
  })

  api('PUT', 'config', async ({ ctx, body, log }) => {
    const changes: Change[] = (['model', 'effort', 'permissionMode', 'sessionName'] as const)
      .filter(k => body[k] != null).map(k => ({ path: `bot.${k}`, to: body[k] }))
    if (typeof body.autoStartBot === 'boolean') changes.push({ path: 'bot.autoStartBot', to: body.autoStartBot })
    await saveLegacy(ctx, changes, confirmOf(body))
    log('แก้ตั้งค่าบอต', JSON.stringify(body))
    return json({ ok: true, restart: true })
  })
  // One start/stop/restart at a time, and never during a workspace switch (lib/botctl.ts): two
  // overlapping starts both pass the script's "already running?" check and launch two bots on one
  // token (double replies, double usage).
  // A stop or a restart while a /progress-record round is under way cuts that round off in the middle: said, and
  // asked once more (docs/ADR-020 B-M1). The page answers with confirmCutoff, as it does for the other actions
  // that cut something off.
  api('POST', 'bot/:id', async ({ id, body, actor, log }) => {
    const action = oneOf(id, ['start', 'stop', 'restart'] as const, 'คำสั่ง')
    const cut = cutsRound(action, roundRunning(activeHome(), Date.now()), body?.confirmCutoff === true)
    if (cut) return json({ error: cut.text, needsConfirm: true, title: cut.title }, 409)
    await manual(action, actor)
    log({ start: 'เปิดบอต', stop: 'ปิดบอต', restart: 'รีสตาร์ตบอต' }[action])
    return json({ ok: true, bot: await botState(true) })
  })

  api('PUT', 'autostart', async ({ body, log }) => { need(body, ROUTE_FIELDS.enabled);
    await runScript(body.enabled === true ? 'autostart-on' : 'autostart-off')
    log(body.enabled === true ? 'เปิดการเริ่มอัตโนมัติ' : 'ปิดการเริ่มอัตโนมัติ')
    return json({ ok: true, autostart: body.enabled === true })
  })
}
