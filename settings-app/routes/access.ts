// The routes of the people, rooms and tool-permission pages. The rules are in lib/people.ts, lib/rooms.ts
// and lib/store.ts; a route reads the request, calls them and writes the admin log. Moved out of server.ts
// unchanged (docs/ADR-011).
import { SNOWFLAKE, customRules, markRestartNeeded, presetState, readBotSettings, readConfig, saveNotifyFor, snowflake } from '../lib/store'
import { SAFE } from '../lib/infra/paths'
import { HttpError } from '../lib/infra/http-error'
import { settings } from '../lib/settings/service'
import { approvePairing, deleteChannel, deleteUser, denyPairing, saveChannel, saveUser } from '../lib/people'
import { clearRemovedDm } from '../lib/system-dm'
import { tellApproved } from '../lib/pairing'
import { closeRoom } from '../lib/rooms'
import { postToChannel } from '../lib/discord'
import { inviteUrl, saveServers, serverRows } from '../lib/servers'
import { offCard } from '../lib/slash'
import { ROUTE_FIELDS, confirmOf, deliveryChanges, need, oneOf, savePermissionsBody } from '../lib/requests'
import { missingRoundRules } from '../lib/contract/round-rules'
import type { NoticeKind } from '../lib/notices'
import type { Api, Json, SaveLegacy } from './types'

type Deps = {
  saveLegacy: SaveLegacy
  notifyOwners: (kind: NoticeKind, only?: string) => Promise<number>
}

export function registerAccessRoutes(api: Api, json: Json, deps: Deps): void {
  const { saveLegacy, notifyOwners } = deps

  api('PUT', 'dm-policy', async ({ ctx, body, log }) => {
    await saveLegacy(ctx, [{ path: 'access.dmPolicy', to: body.dmPolicy }], confirmOf(body))
    log('เปลี่ยนนโยบาย DM', settings().access.dmPolicy)
    return json({ ok: true })
  })
  // One owner's own notice switches. Any owner may set them, for themself or for another owner: the
  // owners are equals here, and the admin log says who did it.
  api('PUT', 'notify/:id', ({ id, body, log }) => {
    const notifyFor = saveNotifyFor(id, body)
    log('ตั้งการแจ้งเตือนรายคน', `${id}: ปิด ${Object.keys(notifyFor[id] ?? {}).join(', ') || 'ไม่มี'}`)
    return json({ ok: true, notifyFor })
  })
  // What the role gives the person is gated as on the Roles page (lib/roles/service.ts gateRoleGain).
  api('PUT', 'users/:id', ({ ctx, id, body, actor, log }) => {
    saveUser(id, body, { local: ctx.local, confirm: confirmOf(body), actor })
    log('บันทึกผู้ใช้', `${id} → ${body.role}${body.dm === false ? ' (ไม่ให้ DM)' : ''}`)
    return json({ ok: true })
  })
  api('DELETE', 'users/:id', ({ id, actor, log }) => {
    const closed = deleteUser(id)
    void clearRemovedDm(id)
    log('ลบผู้ใช้', id + (closed.length ? ` · ปิดห้องที่ไม่เหลือใคร: ${closed.join(', ')}` : ''))
    return json({ ok: true, closedChannels: closed, signedOut: id === actor })
  })
  api('POST', 'pairing/:id/approve', ({ ctx, id, body, actor, log }) => {
    const { chatId, ...r } = approvePairing(id, oneOf(body.role ?? 'viewer', ['viewer', 'dev'] as const, 'บทบาท'), { local: ctx.local, confirm: confirmOf(body), actor })
    log('อนุมัติการจับคู่', `${r.senderId} → ${r.role} (ได้ปุ่มอนุมัติเครื่องมือ)`)
    if (SNOWFLAKE.test(chatId)) void tellApproved(chatId)
    if (r.owner) void notifyOwners('paired', r.senderId).catch(e => console.error(`notify paired: ${(e as Error).message}`))
    return json({ ok: true, ...r, approver: true })
  })
  api('POST', 'pairing/:id/deny', ({ id, log }) => { denyPairing(id); log('ปฏิเสธการจับคู่', id); return json({ ok: true }) })

  api('PUT', 'channels/:id', async ({ id, body, log }) => {
    await saveChannel(id, body)
    log('บันทึกห้อง', `${id} · ${body.everyone ? 'ทุกคน' : `${(body.allowFrom ?? []).length} คน`}`)
    return json({ ok: true })
  })
  api('DELETE', 'channels/:id', ({ id, log }) => { deleteChannel(id); log('เอาห้องออกจากรายการ', id); return json({ ok: true }) })
  // The servers the bot works in (ADR-019 S1): the ones Discord says it is in, asked afresh, and the link that
  // adds it to another. Saving asks first: adding a server makes its rooms and commands count, taking one off
  // closes its rooms at once.
  api('GET', 'servers', async () => json({ ...(await serverRows(true)), invite: await inviteUrl() }))
  api('PUT', 'servers', async ({ body, log }) => {
    const r = await saveServers(body?.servers, confirmOf(body).includes('servers'))
    if ('confirm' in r) return json({ error: 'ต้องยืนยันก่อนเปลี่ยนเซิร์ฟเวอร์', confirm: r.confirm }, 428)
    if (r.added.length || r.removed.length) log('เปลี่ยนเซิร์ฟเวอร์ที่บอตทำงาน', `เพิ่ม ${r.added.length} · เอาออก ${r.removed.length}`)
    return json({ ok: true, ...r, ...(await serverRows()) })
  })
  // "ปิดตอนนี้" on the page: when the connection for commands is down, /off cannot arrive.
  api('DELETE', 'channels/:id/open', async ({ id, log }) => {
    if (!closeRoom(snowflake(id, 'Channel ID'), 'page')) throw new HttpError(404, 'ห้องนี้ปิดอยู่แล้ว')
    log('ปิดบอตในห้อง (จากแอป)', id)
    const posted = await postToChannel(id, offCard(Date.now())).then(() => !SAFE, () => false)
    return json({ ok: true, posted })
  })
  api('PUT', 'delivery', async ({ ctx, body, log }) => { need(body, ROUTE_FIELDS.delivery); await saveLegacy(ctx, deliveryChanges(body), confirmOf(body)); log('แก้การส่งข้อความ'); return json({ ok: true }) })

  // The bot reads its settings.json at start: a restart is asked for only when the file really changed (audit R-44).
  function botSettingsChanged(write: () => void): boolean {
    const before = JSON.stringify(readBotSettings())
    write()
    const changed = JSON.stringify(readBotSettings()) !== before
    if (changed) markRestartNeeded()
    return changed
  }
  // A new rule that reaches every role (a shell rule, or a broad one) is gated, and a page loaded before
  // another owner saved is refused: both inside savePermissionsBody, which every writer passes (ADR-020 C9, C1).
  api('PUT', 'permissions', ({ ctx, body, log }) => { need(body, ROUTE_FIELDS.permissions)
    const restart = botSettingsChanged(() => savePermissionsBody(body, { local: ctx.local, confirm: confirmOf(body) }))
    log('แก้สิทธิ์เครื่องมือ')
    return json({ ok: true, restart })
  })

  // The rules a round's commit needs, added to the bot's allow list in one press (ADR-018 case 14): the director
  // page told the owner to type them on the permissions page. The guard still lets git add, commit and push run
  // only in the memory clone (hooks/guard.ts); the bot takes the rules when it starts.
  // Its own question covers the gate's question about new shell rules (path progress.rules); a broad rule would
  // still be refused away from this PC, and the presets the owner set are kept as they are.
  api('POST', 'progress/rules', ({ ctx, body, log }) => {
    const perms = readBotSettings().permissions ?? {}
    const missing = missingRoundRules([...(perms.allow ?? []), ...(perms.ask ?? [])])
    if (!missing.length) return json({ ok: true, added: [], restart: false })
    if (!confirmOf(body).includes('progress.rules')) {
      const text = `บอตจะได้กฎ ${missing.join(', ')} ในรายการอนุญาต · กฎ shell ในรายการนี้ใช้ได้กับทุกคนทุก role ที่สั่งบอตได้ แต่ guard ยังให้คำสั่งเหล่านี้ทำงานได้เฉพาะในโฟลเดอร์ repo memory · มีผลเมื่อรีสตาร์ตบอต ยืนยันหรือไม่`
      return json({ error: 'ต้องยืนยันก่อนเพิ่มกฎ', confirm: [{ path: 'progress.rules', title: 'กฎของรอบ /progress-record', text }] }, 428)
    }
    const custom = customRules(perms)
    const next = { presets: presetState(perms), custom: { ...custom, allow: [...custom.allow, ...missing] } }
    const restart = botSettingsChanged(() => savePermissionsBody(next, { local: ctx.local, confirm: confirmOf(body), path: 'progress.rules' }))
    log('เพิ่มกฎของรอบ /progress-record', missing.join(', '))
    return json({ ok: true, added: missing, restart })
  })

  api('PUT', 'notify', async ({ ctx, body, log }) => {
    await saveLegacy(ctx, (['online', 'offline', 'url'] as const).filter(k => typeof body[k] === 'boolean').map(k => ({ path: `notify.${k}`, to: body[k] })), confirmOf(body))
    const notify = readConfig().notify
    log('แก้การแจ้งเตือนทาง DM', JSON.stringify(notify))
    return json({ ok: true, notify })
  })
}
