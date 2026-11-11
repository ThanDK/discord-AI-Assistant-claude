// What a route checks about a request body before it acts: the fields each old card always sends, the
// lists it cleans, and the owner's own tool rules. Moved out of server.ts unchanged (docs/ADR-011).
import { z } from 'zod'
import { HttpError, savePermissions, validateRules } from './store'
import type { Change } from './settings/service'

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

export function savePermissionsBody(body: any): void {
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
  savePermissions(body.presets ?? {}, custom)
}
