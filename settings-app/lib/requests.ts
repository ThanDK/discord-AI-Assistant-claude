// What a route checks about a request body before it acts: the fields each old card always sends, the
// lists it cleans, and the owner's own tool rules. Moved out of server.ts unchanged (docs/ADR-011).
import { z } from 'zod'
import { PRESETS, PRESET_DEFAULTS, customRules, presetState, readBotSettings, savePermissions, validateRules } from './store'
import { HttpError } from './infra/http-error'
import type { Change } from './settings/service'
import { broadRules, isShellRule } from './rules'
import { checkFrom, gate } from './roles/service'

export function oneOf<T extends string>(v: unknown, list: readonly T[], what: string): T {
  if (!list.includes(v as T)) throw new HttpError(400, `${what} ไม่ถูกต้อง`)
  return v as T
}

// The paths a request confirms (high-risk values, a change that cuts off the caller).
export const confirmOf = (body: any): string[] => (Array.isArray(body?.confirm) ? body.confirm.filter((p: unknown) => typeof p === 'string') : [])

// The old card routes read a missing field as "back to the default" (e.g. {} to /api/funnel would
// turn Funnel off), so each route names the fields its card always sends, and a body without them
// is refused (audit R-11). The values themselves are checked by the schema or the route.
export const ROUTE_FIELDS = {
  delivery: { ackReaction: z.string(), textChunkLimit: z.union([z.number(), z.string()]), replyToMode: z.string(), chunkMode: z.string() },
  permissions: { presets: z.record(z.string(), z.unknown()), custom: z.object({ allow: z.array(z.unknown()), ask: z.array(z.unknown()), deny: z.array(z.unknown()) }) },
  oauth: { baseUrl: z.string() },
  enabled: { enabled: z.boolean() },
  emails: { emails: z.array(z.unknown()) },
} satisfies Record<string, z.ZodRawShape>
export function need(body: unknown, fields: z.ZodRawShape): void {
  const r = z.looseObject(fields).safeParse(body)
  if (!r.success) throw new HttpError(400, `คำขอไม่ครบหรือผิดชนิด: ${[...new Set(r.error.issues.map(i => i.path.join('.')))].join(', ')}`)
}

// The old cards send whole lists: they are cleaned as the page always cleaned them, and the
// schema decides what is allowed.
export const cleanList = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(x => String(x).trim()).filter(Boolean))]
// A field the card leaves out goes back to its default (null), as the card has always meant.
export const deliveryChanges = (body: any): Change[] => [
  { path: 'delivery.ackReaction', to: String(body.ackReaction ?? '').trim() },
  { path: 'delivery.replyToMode', to: body.replyToMode ?? null },
  { path: 'delivery.textChunkLimit', to: body.textChunkLimit == null ? null : Number(body.textChunkLimit) },
  { path: 'delivery.chunkMode', to: body.chunkMode ?? null },
]

// Every writer of the owner's tool rules ends here (PUT permissions, POST progress/rules), so the checks below
// hold for each of them. local: the request came from this PC. confirm: the paths the owner said yes to.
// path: what the question is filed under, the writer's own (the permissions page's by default).
// body.from: the rules as the page loaded them ({ presets, custom }); left out by a page older than the check.
export type RuleSaveOptions = { local: boolean; confirm?: readonly string[]; path?: string }
type Lists = { allow: string[]; ask: string[]; deny: string[] }

export function savePermissionsBody(body: any, o: RuleSaveOptions): void {
  const custom = {
    allow: validateRules(body.custom?.allow ?? [], 'อนุญาต'),
    ask: validateRules(body.custom?.ask ?? [], 'ถามก่อน'),
    deny: validateRules(body.custom?.deny ?? [], 'ห้าม'),
  }
  const seen = new Map<string, string>()
  for (const [list, rules] of Object.entries(custom)) {
    for (const r of rules) {
      if (seen.has(r)) throw new HttpError(400, `กฎ ${r} อยู่ทั้ง "${seen.get(r)}" และ "${list}"`)
      seen.set(r, list)
    }
  }
  const perms = readBotSettings().permissions ?? {}
  const was = customRules(perms)
  // ADR-020 C1: a second owner's page, loaded before the first one saved, would wipe that save out.
  checkFrom({ presets: presetState(perms), custom: was }, body?.from, 'กฎสิทธิ์')
  // The rules a preset brings count too: the git and gh presets are shell rules, and one switched from "deny"
  // to "ask" or "allow" reaches every role exactly as a rule typed by hand does. A preset that was not on "deny"
  // already reached them, so its move between "ask" and "allow" is not asked about here.
  const modeWas = presetState(perms)
  const fromPresets = Object.entries(PRESETS)
    .filter(([k]) => modeWas[k] === 'deny' && (body.presets?.[k] ?? PRESET_DEFAULTS[k]) !== 'deny')
    .flatMap(([, p]) => p.rules.filter(isShellRule))
  gateNewRules(custom, was, o, fromPresets)
  savePermissions(body.presets ?? {}, custom)
}

// ADR-020 C9: the guard hands every rule of "allow" and "ask" to the shell check of every person, whatever their
// role, a Viewer included (hooks/guard.ts, parked). So a rule that reaches everyone is gated as a role of the same
// strength is (lib/roles/service.ts gate): a broad one only from this PC, any new shell rule asked first. Taking
// rules away, moving one to "deny" and saving what is already there are never asked about.
function gateNewRules(next: Lists, was: Lists, o: RuleSaveOptions, fromPresets: string[] = []): void {
  // Either list for a plain shell rule: in "ask" the guard already gave it to every role.
  const reached = new Set([...was.allow, ...was.ask])
  // A broad rule moved from "ask" to "allow" no longer waits for anyone's press, so it counts as added; moved
  // the other way it only tightens.
  const broad = broadRules(next).filter(b => !(b.list === 'allow' ? was.allow.includes(b.rule) : reached.has(b.rule)))
  const named = new Set(broad.map(b => b.rule))
  const shell = [...new Set([...[...next.allow, ...next.ask].filter(r => isShellRule(r) && !reached.has(r) && !named.has(r)), ...fromPresets])]
  if (!broad.length && !shell.length) return
  const path = o.path ?? 'permissions'
  const everyone = 'กฎ shell และกฎกว้างในช่อง "อนุญาต" หรือ "ถามก่อน" ใช้ได้กับทุกคนทุก role ที่สั่งบอตได้ ไม่ใช่เฉพาะ owner · ยืนยันหรือไม่'
  if (broad.length) {
    const why = broad.map(b => `${b.rule} (${b.list === 'allow' ? 'อนุญาต' : 'ถามก่อน'}): ${b.why}`)
    const plain = shell.length ? [`กฎ shell ใหม่: ${shell.join(', ')}`] : []
    gate('critical', path, `กฎ ${broad.map(b => b.rule).join(', ')} ให้ทุกคนที่คุยกับบอตได้รันอะไรก็ได้`, [...why, ...plain, everyone].join(' · '), o)
  } else {
    gate('high', path, 'กฎ shell ใหม่ใช้ได้กับทุก role', `${shell.join(', ')} · ${everyone}`, o)
  }
}

// What a stop or a restart of the bot must ask first when a /progress-record round is under way (docs/ADR-020
// B-M1): the round is cut off in the middle, and what it read is read again by the next one. null: nothing to ask.
export function cutsRound(action: 'start' | 'stop' | 'restart', roundUnderWay: boolean, confirmed: boolean): { title: string; text: string } | null {
  if (action === 'start' || !roundUnderWay || confirmed) return null
  return { title: 'รอบ /progress-record กำลังทำอยู่', text: `${action === 'stop' ? 'ปิดบอต' : 'รีสตาร์ตบอต'}ตอนนี้จะตัดรอบ /progress-record ที่กำลังทำอยู่กลางคัน รอบนั้นจะไม่ถูกบันทึก และต้องสั่งใหม่ ทำต่อหรือไม่` }
}
