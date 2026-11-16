// The routes of the ways into the app from outside this PC: the Cloudflare tunnel and its e-mail gate,
// Tailscale Funnel and the address for Login with Discord, and the sessions and the key of this PC.
// Moved out of server.ts unchanged (docs/ADR-011).
import * as auth from '../lib/auth'
import { readConfig, remoteEmails } from '../lib/store'
import { SAFE } from '../lib/infra/paths'
import { HttpError } from '../lib/infra/http-error'
import { disableTunnel, enableTunnel, rotateTunnel, tunnelState } from '../lib/tunnel'
import { runScript } from '../lib/script'
import { CALLBACK_PATH, oauthReady } from '../lib/oauth'
import { devlog } from '../lib/infra/devlog'
import { ROUTE_FIELDS, cleanList, confirmOf, need } from '../lib/requests'
import type { Api, Ctx, Json, SaveLegacy } from './types'

type Deps = {
  saveLegacy: SaveLegacy
  oauthBase: () => string | null
  doorOf: (ctx: Ctx) => string
  onTunnelUrl: (url: string) => Promise<boolean>
  willNotifyUrl: () => boolean
}

export function registerRemoteRoutes(api: Api, json: Json, deps: Deps): void {
  const { saveLegacy, oauthBase, doorOf, onTunnelUrl, willNotifyUrl } = deps

  api('PUT', 'remote', async ({ ctx, body, log }) => { need(body, ROUTE_FIELDS.enabled);
    const enabled = body.enabled === true
    // Unchanged still re-runs the tunnel switch, as before: "on" again retries a tunnel that failed.
    const { applied, effects } = await saveLegacy(ctx, [{ path: 'remote.enabled', to: enabled }], confirmOf(body))
    if (!applied.length) {
      if (enabled) enableTunnel(onTunnelUrl)
      else await disableTunnel()
    }
    log(enabled ? 'เปิดการเข้าถึงจากทุกที่' : 'ปิดการเข้าถึงจากทุกที่')
    return json({ ok: true, remote: tunnelState(), effects })
  })
  api('PUT', 'oauth', async ({ ctx, body, log }) => { need(body, ROUTE_FIELDS.oauth);
    const v = String(body.baseUrl ?? '').trim().replace(/\/+$/, '')
    await saveLegacy(ctx, [{ path: 'remote.oauthBaseUrl', to: v }], confirmOf(body))
    log('ตั้งที่อยู่สำหรับ Login with Discord', v || 'ลบ')
    return json({ ok: true, baseUrl: oauthBase() })
  })
  // Output that isn't JSON (a tailscale error, a PowerShell warning) is shown, not turned into a bare 500.
  async function funnelStatus(): Promise<any> {
    const out = await runScript('funnel-status')
    try { return JSON.parse(out) } catch { throw new HttpError(502, `อ่านสถานะ Funnel ไม่ได้: ${out.trim().slice(0, 200)}`) }
  }
  api('GET', 'funnel', async () => json(await funnelStatus()))
  api('PUT', 'funnel', async ({ ctx, body, log }) => { need(body, ROUTE_FIELDS.enabled);
    // Tailscale Funnel = the stable https://<pc>.<tailnet>.ts.net door to the public listener.
    // Only opened once Login with Discord works, because that door offers nothing else.
    const enabled = body.enabled === true
    if (enabled && !oauthReady()) throw new HttpError(400, 'ตั้ง Client Secret ก่อน (ดับเบิลคลิก setup-discord-login.cmd บนคอม)')
    if (!enabled && ctx.viaPublic && body.confirmCutoff !== true) return json({ error: 'คุณกำลังเข้าผ่าน Funnel อยู่ ปิดแล้วหน้านี้จะหลุดทันที', needsConfirm: true, title: 'ปิด Tailscale Funnel?' }, 409)
    await runScript(enabled ? 'funnel-start' : 'funnel-stop')
    const st = await funnelStatus()
    // tailscale must really be in the state asked for: "ok" on a no-op would leave the owner wrong
    // about what the internet can reach.
    if (st.public !== enabled || (enabled && !st.ours)) {
      devlog.warn('funnel.state', { actor: ctx.session?.userId, door: doorOf(ctx), result: 'not as asked', asked: enabled ? 'on' : 'off', public: st.public, ours: st.ours })
      throw new HttpError(502, `Funnel ไม่ได้${enabled ? 'เปิด' : 'ปิด'}ตามที่สั่ง (public=${st.public}, proxy=${st.proxy ?? '-'})`, { funnel: st })
    }
    if (enabled && st.url && st.url !== oauthBase()) {
      // A renamed machine or tailnet: the public listener answers only the saved address, and
      // Discord redirects only to the registered one, so the owner confirms and re-registers.
      if (oauthBase() && body.confirmCutoff !== true) {
        return json({ error: `ชื่อเครื่องใน Tailscale เปลี่ยนเป็น ${st.url} (เดิม ${oauthBase()}) · ยืนยันเพื่อใช้ที่อยู่ใหม่ แล้วเพิ่ม ${st.url}${CALLBACK_PATH} เป็น Redirect ใน Discord Developer Portal`, needsConfirm: true, title: 'ใช้ที่อยู่ Funnel ใหม่?', funnel: st }, 409)
      }
      // Confirmed above (rename) or nothing was saved yet: this is the only value the listener can serve.
      await saveLegacy(ctx, [{ path: 'remote.oauthBaseUrl', to: st.url }], ['remote.oauthBaseUrl'])
    }
    log(enabled ? 'เปิด Tailscale Funnel' : 'ปิด Tailscale Funnel', st.url ?? '')
    devlog.info('funnel.state', { actor: ctx.session?.userId, door: doorOf(ctx), result: enabled ? 'on' : 'off' })
    return json({ ok: true, funnel: st, baseUrl: oauthBase() })
  })
  api('PUT', 'remote-emails', async ({ ctx, body, log }) => { need(body, ROUTE_FIELDS.emails);
    const list = cleanList((Array.isArray(body.emails) ? body.emails : []).map((e: unknown) => String(e).toLowerCase()))
    const cfg = readConfig()
    if (list.join(',') === remoteEmails(cfg).join(',')) return json({ ok: true, emails: list, rotated: false, willNotify: false }) // unchanged: keep the tunnel
    const { effects } = await saveLegacy(ctx, [{ path: 'remote.emails', to: list }], confirmOf(body)) // a running tunnel restarts with the gate (afterChange)
    log('ตั้งด่านอีเมลของ Cloudflare', list.join(', ') || 'ปิด')
    return json({ ok: true, emails: list, rotated: effects.tunnel === 'rotating', willNotify: effects.willNotify })
  })
  api('POST', 'remote/rotate', ({ ctx, body, log }) => {
    if (!readConfig().remoteAccess) throw new HttpError(400, 'ยังไม่ได้เปิดการเข้าถึงจากทุกที่')
    // Only a session that came in through Cloudflare loses its connection (audit D-12).
    if (!ctx.local && !ctx.viaPublic && body.confirmCutoff !== true) return json({ error: 'คุณกำลังเข้าผ่าน Cloudflare: ที่อยู่นี้จะใช้ไม่ได้ทันที', needsConfirm: true, title: 'ขอที่อยู่ใหม่?' }, 409)
    if (SAFE) throw new HttpError(409, 'โหมดทดสอบ: ไม่เปลี่ยน tunnel')
    // Fire and forget: when this request came through the tunnel, its connection ends with it.
    void rotateTunnel().catch(e => console.error(`rotate: ${(e as Error).message}`))
    log('เปลี่ยนที่อยู่สาธารณะใหม่')
    return json({ ok: true, willNotify: willNotifyUrl() })
  })

  api('DELETE', 'sessions/:id', ({ ctx, id, log }) => {
    if (!auth.revokeById(id)) throw new HttpError(404, 'ไม่พบการเข้าสู่ระบบนี้')
    log('ออกจากระบบอุปกรณ์อื่น', id)
    return json({ ok: true, signedOut: id === ctx.session!.id })
  })
  api('DELETE', 'sessions', ({ ctx, log }) => {
    const n = auth.revokeAllExcept(ctx.session!.id)
    log('ออกจากระบบทุกอุปกรณ์อื่น', `${n} session`)
    return json({ ok: true, revoked: n })
  })
  api('POST', 'key/rotate', ({ ctx, log }) => {
    auth.rotateKey()
    log('เปลี่ยน key ของเครื่อง')
    return json({ ok: true, signedOut: ctx.session!.userId === auth.LOCAL_USER })
  })
}
