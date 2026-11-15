// /progress-record and /status (docs/HANDOFF-progress-record.md): the shapes of the files the bot keeps
// under notes/ of the memory repository, and what /status says from them. Pure: nothing here reads a
// file or the network, so every rule runs in a unit test. The bot writes these files itself, from
// what people said on Discord, so their text is data from outside: a file that is not exactly the
// shape below is refused with the field named, and what is shown from one is made harmless first.
import * as z from 'zod'
import { card, type CardMessage } from './notices'

// ---------- the shapes (hand-off section 9) ----------

const Line = z.string().trim().min(1).max(400)
const Name = z.string().trim().min(1).max(80)
// Who did or does something, as people in the room know them. A bare Discord id is not that: a real round
// wrote one, and the summary printed "(100000000000000001)" beside "(A)" (the dry run of 2026-11-14).
const Who = Name.refine(v => !/^\d{15,20}$/.test(v), { error: 'ใส่ชื่อที่คนในห้องเห็น ไม่ใช่ id ของ Discord' })
const Id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, { error: 'ใช้ได้เฉพาะ a-z, 0-9 และ -' })
// Where a statement comes from: "discord:<room>/<message>", "repo:<name>:<path>", "notes/<path>", an answer.
const Sources = z.array(z.string().trim().min(1).max(300)).max(20)
const When = z.iso.datetime({ offset: true, error: 'ต้องเป็นวันเวลาแบบ 2026-11-10T14:05:00+07:00' })
// A time as this PC's clock has it, with its offset and to the second: the text the settings file gives a
// round as `now`, and the shape `When` takes. The deep version prints a time from its text, so the offset is
// the PC's own and not +00:00.
export function localIso(t: number): string {
  const off = -new Date(t).getTimezoneOffset()
  const two = (n: number) => String(n).padStart(2, '0')
  return `${new Date(t + off * 60_000).toISOString().slice(0, 19)}${off < 0 ? '-' : '+'}${two(Math.floor(Math.abs(off) / 60))}:${two(Math.abs(off) % 60)}`
}
// When Discord made a message, from its id (the first 42 bits are milliseconds since 2015).
export const snowflakeTime = (id: string): number => Number(BigInt(id) >> 22n) + 1_420_070_400_000
const Count = z.number().int().min(0).max(1_000_000)
const Round = z.number().int().min(1).max(1_000_000)
const Snowflake = z.string().regex(/^\d{17,20}$/)
const list = <T extends z.ZodType>(item: T, max = 200) => z.array(item).max(max)

const Stage = z.strictObject({
  id: Id, name: Name, index: z.number().int().min(1).max(50), of: z.number().int().min(1).max(50),
  criteria: list(z.strictObject({ text: Line, done: z.boolean(), sources: Sources }), 50),
}).refine(s => s.index <= s.of, { path: ['index'], error: 'ต้องไม่เกินจำนวนขั้นทั้งหมด (of)' })

export const Status = z.strictObject({
  v: z.literal(1),
  round: Round,
  recordedAt: When,
  // The order that started this round: the room it was typed in and the message itself. The app looks there
  // for the round's summary once the round is on GitHub, and sends it when the bot's reply never came
  // (lib/progress-announce.ts). Left out only by rounds before this rule.
  order: z.strictObject({ room: Snowflake, message: Snowflake }).optional(),
  // from: null in the first round, which has no earlier point to read from.
  // byRoom: the messages of this round in each room, by the room's id; `messages` is their sum and `rooms`
  // how many there are (lib/progress-report.ts disagreements). Left out only by rounds before this rule.
  read: z.strictObject({ from: When.nullable(), to: When, rooms: Count, messages: Count, byRoom: z.record(Snowflake, Count).optional() }),
  // null until a person has agreed the list of stages (stages.json): the bot does not name stages itself.
  stage: Stage.nullable(),
  // delta: against the round before, negative when something went away, null in the first round.
  assets: list(z.strictObject({ kind: Id, label: Name, unit: Name, done: Count, wip: Count, planned: Count, delta: z.number().int().min(-1_000_000).max(1_000_000).nullable() }), 50),
  changes: list(z.strictObject({ text: Line, who: Who, effect: Line, sources: Sources })),
  people: list(z.strictObject({ who: Who, doing: Line, finished: list(Line, 50), blocked: Line.nullable(), next: Line.nullable() }), 50),
  conflicts: list(z.strictObject({ text: Line, sides: z.array(z.strictObject({ says: Line, sources: Sources })).min(2).max(10), effect: Line, options: list(Line, 10) }), 50),
  audit: list(z.strictObject({ kind: z.enum(['doc-behind-code', 'code-without-doc', 'duplicate-work', 'graph', 'other']), text: Line, sources: Sources })),
  risks: list(z.strictObject({ text: Line, sources: Sources })),
  advice: list(z.strictObject({ problem: Line, text: Line, why: Line, alternatives: list(Line, 10), url: z.url({ protocol: /^https?$/ }).max(500) }), 3),
  // source: the message that answered, as "answer:<message id>". An answer is not chat the round read: the
  // point a round leaves in a room lies before its first answer (lib/progress-report.ts disagreements; the use
  // audit of 2026-11-14, finding 22). Left out only by rounds before this rule, like `read.byRoom`.
  qa: list(z.strictObject({ q: Line, a: Line, by: Snowflake, source: z.string().regex(/^answer:\d{17,20}$/, { error: 'ต้องเป็น answer:<id ของข้อความที่ตอบ>' }).optional() }), 50),
  unread: list(z.strictObject({ room: Name, why: Line }), 50),
  unclear: list(z.strictObject({ text: Line, sources: Sources })),
  next: list(z.strictObject({ who: Who, text: Line }), 50),
  log: z.string().regex(/^notes\/progress\/log\/\d{4}-\d{2}-\d{2}-\d{4}\.md$/, { error: 'ต้องเป็น notes/progress/log/<ปี-เดือน-วัน>-<เลขรอบ 4 หลัก>.md' }),
})
export type Status = z.output<typeof Status>

export const History = z.strictObject({
  v: z.literal(1),
  // checked: false on the row of a round the settings app refused and that was recorded all the same (the use
  // audit of 2026-11-14, findings 15 and 20): its numbers were never accepted, so no later round takes a
  // difference from it. Only ever `false`: a row without it is one the app took.
  rounds: list(z.strictObject({ round: Round, at: When, stage: z.strictObject({ index: z.number().int().min(1).max(50).nullable() }), criteriaDone: Count, assets: z.record(Id, Count), checked: z.literal(false, { error: 'มีได้ค่าเดียวคือ false (แถวของรอบที่แอปไม่รับ)' }).optional() }), 100_000),
})
export const Cursor = z.strictObject({
  v: z.literal(1),
  round: Round,
  rooms: z.record(Snowflake, z.strictObject({ lastMessage: Snowflake, at: When })),
  repos: z.record(Id, z.strictObject({ commit: z.string().regex(/^[0-9a-f]{7,64}$/) })),
  // The `readId` of the rooms file the settings app wrote, when this round read it (lib/progress-rooms.ts):
  // the app keeps that reading's points only for the round that names it.
  roomsRead: z.string().regex(/^r-[a-z0-9]{1,20}$/, { error: 'ต้องเป็น readId จากไฟล์ห้อง เช่น r-mh1x2k3' }).optional(),
})
export const Assets = z.strictObject({
  v: z.literal(1),
  kinds: list(z.strictObject({ id: Id, label: Name, unit: Name }), 50),
  items: list(z.strictObject({ id: Id, name: Name, kind: Id, state: z.enum(['planned', 'wip', 'done']), source: z.string().trim().min(1).max(300), firstSeen: Round }), 10_000),
}).superRefine((a, ctx) => {
  const kinds = new Set(a.kinds.map(k => k.id))
  const seen = new Set<string>()
  a.items.forEach((item, i) => {
    if (!kinds.has(item.kind)) ctx.addIssue({ code: 'custom', path: ['items', i, 'kind'], message: 'ชนิดนี้ไม่อยู่ใน kinds' })
    if (seen.has(item.id)) ctx.addIssue({ code: 'custom', path: ['items', i, 'id'], message: 'id ซ้ำ' })
    seen.add(item.id)
  })
})
// The stages of the game and what each needs, as a person agreed them in an answer to the bot.
export const Stages = z.strictObject({
  v: z.literal(1),
  agreed: z.strictObject({ by: Snowflake, at: When, source: z.string().trim().min(1).max(300) }),
  // Each stage with at least one thing it needs: a stage with none can never be measured, and a real round
  // agreed one that way (the dry run of 2026-11-14). The bot does not write criteria itself: it asks.
  stages: z.array(z.strictObject({ id: Id, name: Name, criteria: z.array(Line).min(1, { error: 'ทุกขั้นต้องมีเกณฑ์อย่างน้อย 1 ข้อ: ถามคนให้ตกลงเกณฑ์ของขั้นนี้ก่อน อย่าตั้งเอง' }).max(50) })).min(1).max(50),
})

// Every asset file of the game repositories, with git's fingerprint of its content and when it came and
// last changed (docs/ADR-015 decision 4). The settings app writes it from its own clone, never from the
// bot's copy, so that a file planted in the bot's folder cannot count as an asset.
const Sha = z.string().regex(/^[0-9a-f]{40,64}$/)
const Seen = z.strictObject({ commit: z.string().regex(/^[0-9a-f]{7,64}$/), at: When })
// A file's size in bytes: its own shape, not a count of things. Under `Count` one asset over a million
// bytes made the ledger its own writer wrote unreadable (the use audit of 2026-11-14, finding 8).
const Bytes = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)
export const LEDGER_PATH_MAX = 1000
export const LedgerEntry = z.strictObject({
  sha: Sha, size: Bytes,
  image: z.strictObject({ type: z.enum(['png', 'jpeg', 'gif', 'webp']), width: Count, height: Count }).nullable(),
  first: Seen, changed: Seen,
})
export const LedgerRepo = z.strictObject({
  repo: z.string().min(3).max(200),
  commit: z.string().regex(/^[0-9a-f]{7,64}$/),
  at: When,
  files: z.record(z.string().min(1).max(LEDGER_PATH_MAX), LedgerEntry),
})
export const LEDGER_FOLDER = /^[a-z0-9][a-z0-9-]{0,39}$/
export const Ledger = z.strictObject({
  v: z.literal(1),
  repos: z.record(Id, LedgerRepo),
})
export type Ledger = z.output<typeof Ledger>

export const FILES = { status: Status, history: History, cursor: Cursor, assets: Assets, stages: Stages } as const
export type FileKind = keyof typeof FILES
export type Parsed<T> = { ok: true; data: T } | { ok: false; problems: string[] }

// A file's text against its shape. What is wrong is said by field, a few at most: the text itself is not echoed.
export function parseFile<K extends FileKind>(kind: K, text: string): Parsed<z.output<(typeof FILES)[K]>> {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return { ok: false, problems: ['ไฟล์ไม่ใช่ JSON ที่อ่านได้'] } }
  const r = FILES[kind].safeParse(raw)
  if (r.success) return { ok: true, data: r.data as z.output<(typeof FILES)[K]> }
  const problems = r.error.issues.slice(0, 5).map(i => `${i.path.join('.') || '(ทั้งไฟล์)'}: ${i.message}`.slice(0, 200))
  return { ok: false, problems: r.error.issues.length > 5 ? [...problems, `และอีก ${r.error.issues.length - 5} จุด`] : problems }
}

// ---------- what /status says (hand-off 10.3) ----------

export const STATUS_FILE = 'notes/progress/status.json'
export const QUESTIONS_FILE = 'notes/progress/questions.md'
export const DEEP_FILE = 'notes/progress/STATUS.md'
// The app's report of a round, in the bot's folder (lib/progress-files.ts writes it).
export const REPORT_FILE = '.claude/progress-report.md'
// Over this the file is not read at all: a round's status is a few kilobytes.
export const MAX_FILE_BYTES = 512 * 1024

export type StatusView =
  | { state: 'no-memory' }
  | { state: 'never'; pending: boolean }
  | { state: 'broken'; problems: string[]; pending: boolean }
  // The app refused this round's data files (they disagree): its numbers are shown to nobody.
  | { state: 'unchecked'; round: number; problems: number; pending: boolean }
  | { state: 'ok'; status: Status; pending: boolean }

const FIELD_MAX = 1024
const PER_HEADING = 5
// A zero-width space, by its number: the character itself cannot be seen in this file.
const ZWSP = String.fromCharCode(0x200b)
const clamp = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)
// Text that came from Discord by way of the bot: one line, no link that opens, no mention, no markdown of its own.
export function harmless(s: string, max = 160): string {
  return clamp(s.replace(/\s+/g, ' ').trim()
    .replace(/[`*_~|>#[\]()\\]/g, '')
    .replace(/@/g, `@${ZWSP}`)
    .replace(/:\/\//g, `:/${ZWSP}/`), max)
}
const delta = (d: number | null) => (d === null ? '(รอบแรก)' : d === 0 ? '(เท่าเดิม)' : d > 0 ? `(+${d})` : `(${d})`)
// At most five lines under a heading, then how many more there are; "ไม่มี" when there is nothing.
function lines(items: string[]): string {
  if (!items.length) return 'ไม่มี'
  // 180 a line: five of them and the count of the rest stay inside one field of a card (1024).
  const shown = items.slice(0, PER_HEADING).map(l => `• ${clamp(l, 180)}`)
  if (items.length > PER_HEADING) shown.push(`และอีก ${items.length - PER_HEADING} ข้อในฉบับลึก`)
  return shown.join('\n')
}

export function stageText(s: Status['stage']): string {
  if (!s) return 'ยังไม่ได้ตกลงรายการขั้นของเกม'
  const done = s.criteria.filter(c => c.done).length
  const missing = s.criteria.filter(c => !c.done).map(c => harmless(c.text, 60))
  const head = `${harmless(s.name, 80)} (ขั้น ${s.index} จาก ${s.of})`
  if (!s.criteria.length) return `${head}\nยังไม่มีเกณฑ์ของขั้นนี้`
  const rest = missing.length ? ` · ที่ยังขาด: ${missing.slice(0, PER_HEADING).join(', ')}${missing.length > PER_HEADING ? ` และอีก ${missing.length - PER_HEADING} ข้อ` : ''}` : ' · ครบแล้ว'
  return clamp(`${head}\nผ่านเกณฑ์ของขั้นนี้ ${done} จาก ${s.criteria.length} ข้อ${rest}`, FIELD_MAX)
}
export const assetsText = (a: Status['assets']) => lines(a.map(x =>
  [`${harmless(x.label, 40)}: เสร็จ ${x.done} ${harmless(x.unit, 20)} ${delta(x.delta)}`, ...(x.wip ? [`กำลังทำ ${x.wip}`] : []), ...(x.planned ? [`วางแผนไว้อีก ${x.planned}`] : [])].join(' · ')))
export const peopleText = (p: Status['people']) => lines(p.map(x => `${harmless(x.who, 40)}: ${harmless(x.doing, 100)} · ${x.blocked ? `ติด: ${harmless(x.blocked, 100)}` : 'ไม่ติดอะไร'}`))

// The link to the deep version is the one address in the card. It is built from the repository's
// name in the settings, never from the file.
export const deepLink = (repo: string) => `https://github.com/${repo}/blob/main/${DEEP_FILE}`

// One card, seen only by whoever asked. `content` holds no text from the file: a mention there would ping.
export function statusCard(v: StatusView, o: { repo: string; now: number }): CardMessage {
  const base = { color: 'info', footer: 'command', now: o.now } as const
  if (v.state === 'no-memory') {
    return card({ ...base, color: 'warn', content: '📊 ยังดูความคืบหน้าไม่ได้', title: '📊 ยังดูความคืบหน้าไม่ได้', description: 'ยังไม่ได้ตั้งที่เก็บความจำของบอต\nต้องทำ: owner กด "เตรียม repo memory" ที่หน้าตั้งค่า director ของแอปตั้งค่า' })
  }
  const pendingLine = (round: number) => `รอบที่ ${round} รอคำตอบอยู่: ตอบคำถามของบอตในห้องก่อน บอตจึงจะบันทึก`
  const deep = { name: 'ฉบับลึก', value: deepLink(o.repo) }
  if (v.state === 'never') {
    return card({
      ...base, content: '📊 ยังไม่เคยบันทึกความคืบหน้า', title: '📊 ยังไม่เคยบันทึกความคืบหน้า',
      description: v.pending ? pendingLine(1) : 'ต้องทำ: คนที่มีสิทธิ์พิมพ์ /progress-record ถึงบอตในห้องที่เปิดอยู่',
      // The deep version is always pointed at (hand-off 10.3), also before there is one.
      fields: [{ name: 'ฉบับลึก (มีหลังบันทึกรอบแรก)', value: deepLink(o.repo) }],
    })
  }
  if (v.state === 'broken') {
    return card({
      ...base, color: 'warn', content: '📊 ไฟล์สถานะล่าสุดอ่านไม่ได้', title: '📊 ไฟล์สถานะล่าสุดอ่านไม่ได้',
      description: 'ต้องทำ: สั่ง /progress-record อีกรอบให้บอตเขียนใหม่ หรือให้ owner เปิดดูไฟล์ในที่เก็บความจำ',
      fields: [{ name: 'ที่ผิด', value: clamp(v.problems.map(p => `• ${harmless(p, 190)}`).join('\n') || 'ไม่ทราบ', FIELD_MAX) }, { name: 'ไฟล์', value: STATUS_FILE }, deep],
    })
  }
  if (v.state === 'unchecked') {
    // No stage, no count and no name from the refused files: only that the round is there and was not accepted.
    return card({
      ...base, color: 'warn', content: `📊 รอบที่ ${v.round} ยังไม่ผ่านการตรวจ`, title: `📊 รอบที่ ${v.round} ยังไม่ผ่านการตรวจ`,
      description: [`บอตจดข้อมูลของรอบนี้แล้ว แต่แอปตั้งค่าตรวจพบ ${v.problems} จุดที่ไฟล์ข้อมูลไม่ตรงกัน จึงยังไม่แสดงตัวเลขของรอบนี้`, 'ต้องทำ: owner ดูรายการที่ไม่ตรงในการ์ด "รอบล่าสุด" ที่หน้า Director ของแอปตั้งค่า แล้วสั่ง /progress-record อีกรอบ', ...(v.pending ? [pendingLine(v.round + 1)] : [])].join('\n'),
      fields: [{ name: 'ฉบับลึก (ยังเป็นของรอบก่อนหน้า)', value: deepLink(o.repo) }],
    })
  }
  const s = v.status
  const at = Math.floor(Date.parse(s.recordedAt) / 1000)
  return card({
    ...base, content: `📊 ความคืบหน้าล่าสุด · รอบที่ ${s.round}`, title: `📊 ความคืบหน้าล่าสุด · รอบที่ ${s.round}`,
    description: [`บันทึกเมื่อ <t:${at}:f> (<t:${at}:R>)`, ...(v.pending ? [pendingLine(s.round + 1)] : [])].join('\n'),
    fields: [
      { name: 'ตอนนี้เกมอยู่ขั้น', value: stageText(s.stage) },
      { name: 'ของที่มีแล้ว', value: assetsText(s.assets) },
      { name: 'ใครทำอะไรอยู่', value: peopleText(s.people) },
      deep,
    ],
  })
}

// What the app's report file (.claude/progress-report.md, lib/progress-files.ts reportFileOf) says of a round:
// its head only, never the text under `---`.
export function reportHead(report: string | null): { round: number | null; built: boolean; problems: string[] } | null {
  if (report === null) return null
  const head = report.split('\n---')[0]
  const round = /^round: (\d{1,7})$/m.exec(head)
  const state = /^state: (built|not built)$/m.exec(head)
  if (!state) return null
  return { round: round ? Number(round[1]) : null, built: state[1] === 'built', problems: head.split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2)) }
}

// What the files come to. `status` and `questions` are the text of the two files in the clone, null when the
// file is not there, 'too-big' when it was not read. `report` is the app's own report file: the one authority
// for "the app accepted this round" (the use audit of 2026-11-14, finding 15). A status.json of the right
// shape whose round the app refused is shown as not checked, with none of its numbers.
export function viewOf(status: string | null | 'too-big', questions: string | null | 'too-big', report: string | null = null): StatusView {
  // A questions file that is there with anything in it means a round is waiting (hand-off section 7, step 1).
  const pending = questions === 'too-big' || (questions !== null && questions.trim().length > 0)
  if (status === null) return { state: 'never', pending }
  if (status === 'too-big') return { state: 'broken', problems: [`ไฟล์ใหญ่เกิน ${MAX_FILE_BYTES / 1024} KB`], pending }
  const parsed = parseFile('status', status)
  if ('problems' in parsed) return { state: 'broken', problems: parsed.problems, pending }
  const head = reportHead(report)
  if (head && !head.built && head.round === parsed.data.round) return { state: 'unchecked', round: parsed.data.round, problems: head.problems.length, pending }
  return { state: 'ok', status: parsed.data, pending }
}
