// The routes of the workspace page and what sits beside it: the folders the bot can be switched to, the
// switch and the move themselves (lib/botctl.ts), usage, the memory repository and the Claude account.
// Moved out of server.ts unchanged (docs/ADR-011).
import { z } from 'zod'
import { createWorkspace, listWorkspaces, readClaudeMd, removeWorkspace, renameWorkspace, writeClaudeMd } from '../lib/workspaces'
import { preflight } from '../lib/domain/switch'
import { botctlStatus, requestMove, requestSwitch, resolveInterrupted } from '../lib/botctl'
import { usageReport } from '../lib/usage'
import { memoryStatus, setupMemory } from '../lib/memory'
import { gameRepos, syncing } from '../lib/game-repos'
import { prepareGame, preparedOf, preparingNow } from '../lib/game-prepare'
import { activeHome, writeSettingsFiles } from '../lib/progress-files'
import { SAFE } from '../lib/infra/paths'
import { HttpError } from '../lib/infra/http-error'
import { runScript } from '../lib/script'
import { progressRooms, progressState } from '../lib/progress-app'
import { forumPosts, notifyRooms } from '../lib/progress-rooms'
import { LOGIN_CMD, claudeAccount, claudeInfo, openLoginWindow, switchAccount } from '../lib/account'
import { confirmOf, need } from '../lib/requests'
import type { Api, Json, SaveLegacy } from './types'

export function registerWorkspaceRoutes(api: Api, json: Json, saveLegacy: SaveLegacy): void {
  // ---- workspaces (W1, ROADMAP 1.3): prepare folders the bot can be switched to ----
  api('GET', 'workspaces', () => json(listWorkspaces()))
  api('POST', 'workspaces', ({ body, log }) => {
    need(body, { id: z.string(), template: z.string() })
    const w = createWorkspace(body)
    log('สร้าง workspace', `${w.id} (${w.template}) ${w.path}`)
    return json({ ok: true, workspace: w })
  })
  api('PATCH', 'workspaces/:id', ({ id, body, log }) => {
    need(body, { label: z.string() })
    renameWorkspace(id, body.label)
    log('เปลี่ยนชื่อ workspace', `${id} → ${String(body.label).trim().slice(0, 40)}`)
    return json({ ok: true })
  })
  api('DELETE', 'workspaces/:id', ({ id, log }) => {
    const r = removeWorkspace(id)
    log('เอา workspace ออกจากรายการ', `${id} (โฟลเดอร์ ${r.path} ยังอยู่)`)
    return json({ ok: true, ...r })
  })
  api('GET', 'workspaces/:id/claude-md', ({ id }) => json(readClaudeMd(id)))
  api('PUT', 'workspaces/:id/claude-md', ({ id, body, log }) => {
    need(body, { text: z.string(), from: z.string() })
    const r = writeClaudeMd(id, body.text, body.from)
    log('แก้ CLAUDE.md ของ workspace', id)
    return json({ ok: true, ...r })
  })
  api('GET', 'workspaces/:id/preflight', ({ id }) => json(preflight(id)))

  // ---- switching (W2, ROADMAP 1.4): lib/botctl.ts runs it in the background; the page polls /api/botctl ----
  api('POST', 'workspaces/:id/activate', async ({ id, body, actor, log }) => {
    const op = await requestSwitch(id, body, actor)
    log('สลับ workspace', `${op.from} → ${op.to} (${op.wasRunning ? 'บอตเปิดอยู่' : 'บอตปิดอยู่'}, ${op.resume === 'auto' ? 'ทำต่อถ้าได้' : 'เริ่มใหม่'})`)
    return json({ ok: true, op }, 202)
  })
  api('POST', 'workspaces/:id/move', async ({ id, actor, log }) => {
    const op = await requestMove(id, actor)
    log('ย้าย workspace ออกจาก repo', id)
    return json({ ok: true, op }, 202)
  })
  api('GET', 'botctl', () => json(botctlStatus()))

  // ---- usage (C1, ROADMAP 1.5): counts per day from the bot's session files and the audit log ----
  api('GET', 'usage', async ({ ctx }) => json(await usageReport(ctx.url.searchParams.get('days'))))

  // ---- the memory repository (ROADMAP 2.2, ADR-003): the director's clone in the workspace in use ----
  api('GET', 'memory', () => json(memoryStatus()))
  api('POST', 'memory/setup', async ({ log }) => {
    const s = await setupMemory()
    log('เตรียม repo memory', `${s.repo} → ${s.dir}`)
    return json({ ok: true, ...s })
  })

  // ---- /progress-record (docs/HANDOFF-progress-settings.md): the game repositories, the rooms and the last round ----
  api('GET', 'game-repos', () => json({ ...gameRepos(), preparing: syncing() || preparingNow(), prepared: preparedOf() }))
  // A first clone of a game with its art can take minutes, longer than a request may wait (audit D7): the
  // click starts it and answers at once, and the card asks again until it is done.
  api('POST', 'game-repos/setup', async ({ log }) => {
    const home = activeHome()
    if (!home) throw new HttpError(409, 'workspace ที่ใช้อยู่ไม่อยู่ในรายการหรือโฟลเดอร์ไม่ถูกต้อง')
    if (syncing() || preparingNow()) throw new HttpError(409, 'กำลังเตรียม repo ของเกมอยู่ รอให้เสร็จก่อน')
    const now = gameRepos()
    log('เริ่มเตรียม repo ของเกม', now.repos.map(r => r.repo).join(', ') || 'ไม่มี repo ในรายการ')
    void prepareGame(home, 'setup').finally(() => { try { writeSettingsFiles(home) } catch { /* the minute's rewrite tries again */ } })
    return json({ ok: true, ...now, preparing: true, prepared: preparedOf() }, 202)
  })
  api('GET', 'progress/rooms', async () => json(await progressRooms()))
  // The posts and tags of one listed forum, for the owner to choose which are read (ADR-018 D4).
  api('GET', 'progress/forum/:id', async ({ id }) => {
    if (!/^\d{17,20}$/.test(id)) throw new HttpError(400, 'id ของฟอรัมไม่ถูกต้อง')
    const r = await forumPosts(id)
    if (!r) throw new HttpError(404, 'ห้องนี้ไม่ใช่ฟอรัมของเซิร์ฟเวอร์นี้')
    return json(r)
  })
  api('PUT', 'progress/rooms', async ({ ctx, body, log }) => {
    need(body, { channels: z.array(z.string()), notify: z.record(z.string(), z.boolean()).optional(), forums: z.record(z.string(), z.unknown()).optional() })
    // Through the settings themselves, so the list is checked, the confirmation asked and each new room told. The
    // choices of notice and of forum posts go with it, so one save is one confirmation (ADR-018 D4, D5).
    const changes = [
      { path: 'director.progress.channels', to: body.channels },
      ...(body.notify ? [{ path: 'director.progress.notify', to: body.notify }] : []),
      ...(body.forums ? [{ path: 'director.progress.forums', to: body.forums }] : []),
    ]
    const { effects } = await saveLegacy(ctx, changes, confirmOf(body))
    log('ตั้งห้องที่ /progress-record อ่านทุกรอบ', `${body.channels.length} ห้อง`)
    // Saved again with nothing changed: a room that could not be told before is tried again now. The rooms
    // are told first and the rows read after: read first, a room that was just told still came back as
    // "could not be told", with the old reason, beside a message that said it was saved.
    const told = effects.rooms ?? await notifyRooms()
    return json({ ok: true, ...(await progressRooms()), told })
  })
  api('GET', 'progress', () => json(progressState()))

  // ---- the Claude account the bot runs on: the overview warns when it stands in the way, the bot page switches it ----
  // ?fresh=1: the card's "check again", which skips the 30-second reuse (lib/account.ts).
  api('GET', 'claude-account', async ({ ctx }) => json(await claudeAccount(Date.now(), runScript, ctx.url.searchParams.get('fresh') === '1')))
  // ADR-021: the plan and Claude Code's version, for the bot page's card only (the overview does not wait on it).
  api('GET', 'claude-info', async ({ ctx }) => json(await claudeInfo(Date.now(), runScript, ctx.url.searchParams.get('fresh') === '1')))
  // ADR-019 A2: a window of setup-claude-login.cmd on this PC. The bot's state is asked afresh, as a start or
  // stop does; an answer that cannot be read refuses, since the script would act on a running bot otherwise.
  api('POST', 'claude-account/switch', async ({ ctx, log }) => {
    const r = await switchAccount({
      local: ctx.local, safe: SAFE, open: openLoginWindow,
      running: async () => {
        const out = await runScript('state')
        let s: { running?: unknown } | null = null
        try { s = JSON.parse(out) } catch { /* said below */ }
        if (typeof s?.running !== 'boolean') throw new HttpError(502, 'อ่านสถานะบอตไม่ได้ จึงยังไม่เปลี่ยนบัญชี')
        return s.running
      },
    })
    log('เปลี่ยนบัญชี Claude ของบอต', r.opened ? `เปิดหน้าต่าง ${LOGIN_CMD} บนคอม` : 'โหมดทดสอบ: ไม่ได้เปิดหน้าต่าง')
    return json(r)
  })
  api('POST', 'botctl/resolve', async ({ body, actor, log }) => {
    need(body, { action: z.enum(['continue', 'rollback', 'dismiss']) })
    const op = await resolveInterrupted(body.action, actor)
    log('จัดการงานสลับที่ค้าง', String(body.action))
    return json({ ok: true, op }, op ? 202 : 200)
  })
}
