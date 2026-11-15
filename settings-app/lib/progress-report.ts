// What a round of /progress-record says, built by code from the data files the bot wrote
// (docs/HANDOFF-progress-settings.md 5.2, the creator 2026-11-11: "everything is written again every
// time"). The model writes each fact once, in status.json, assets.json and history.json; the summary
// for Discord, the deep version (STATUS.md) and the page are made here, so the locked formats of
// docs/HANDOFF-progress-record.md section 10 come out the same every round and every number agrees
// everywhere. Pure: no file and no network. Every string in those files came from Discord by way of
// the bot, so each is made harmless for where it goes: Discord, a markdown file on GitHub, a page
// that may be shared with anyone.
import * as z from 'zod'
import { Assets, Cursor, History, Ledger, Stages, Status, harmless, localIso, parseFile, snowflakeTime } from './progress'

export type Data = {
  status: Status
  history: z.output<typeof History> | null
  assets: z.output<typeof Assets> | null
  stages: z.output<typeof Stages> | null
  cursor: z.output<typeof Cursor> | null
}

// The five files as text (null: not there). Only status.json has to be right: a report is of a round.
export type Texts = { status: string | null; history: string | null; assets: string | null; stages: string | null; cursor: string | null }
export function readData(t: Texts): { ok: true; data: Data } | { ok: false; problems: string[] } {
  if (t.status === null) return { ok: false, problems: ['ยังไม่มี status.json'] }
  const status = parseFile('status', t.status)
  if ('problems' in status) return { ok: false, problems: status.problems.map(p => `status.json: ${p}`) }
  const problems: string[] = []
  const opt = <K extends 'history' | 'assets' | 'stages' | 'cursor'>(kind: K, text: string | null) => {
    if (text === null) return null
    const r = parseFile(kind, text)
    if ('problems' in r) { problems.push(...r.problems.map(p => `${kind}.json: ${p}`)); return null }
    return r.data
  }
  const data: Data = { status: status.data, history: opt('history', t.history), assets: opt('assets', t.assets), stages: opt('stages', t.stages), cursor: opt('cursor', t.cursor) }
  // A file that is there and wrong makes no report: half a report would show numbers that disagree.
  return problems.length ? { ok: false, problems } : { ok: true, data }
}

// ---------- the files agree with each other ----------

// The same fact is written in several files of a round: a count in status.json, the items of
// assets.json, this round's row of history.json, the stage's name in stages.json. A report built from
// files that disagree shows one number in the summary and another in the table (audit of 2026-11-14,
// M4), so each disagreement is named by its field, for the bot to put right in the same round. An asset
// that is done must be a file of the game repository as the app's own ledger has it (ADR-015 decision 4),
// so that "done" means a file exists, not that the model said so. Pure: the ledger is handed in.
//
// What the app knows that the files do not say, handed in so that this stays pure:
//   reading   how many messages each room has in the rooms file the app wrote, when this round's cursor
//             names that reading; `last` is the id on each such room's `last:` line
//   unnamed   the rooms file is there and the cursor names another reading, or none: its readId, and the
//             `last:` id of each forum in it (only that file can give a forum's point)
//   built     the app already built this round's report, before a rule that came later; such a rule does not
//             undo a round that was accepted
//   now       the app's clock
//   pulled    the rows of history.json in the version the round's pull brought (lib/memory-git.ts)
//   asked     when this round's questions were written, while they still wait at the build
// The use audit of 2026-11-14: a time was the model's own (finding 17), an old row of the history could be
// rewritten to make a difference pass (20), and the point a round left in a room moved onto its answer, past
// chat nobody read (22).
export type HistoryRows = z.output<typeof History>['rounds']
export type Told = { reading?: Record<string, number> | null; last?: Record<string, string> | null; unnamed?: { readId: string; forums: Record<string, string> } | null; built?: boolean; now?: number; pulled?: HistoryRows | null; asked?: number | null }
// A recordedAt this far ahead of the app's clock is still taken: the bot copies the app's own `now`.
export const CLOCK_SLACK_MS = 2 * 60_000
const NOW_HINT = 'ใช้ค่า now ของ .claude/progress-settings.json ตามที่เขียนไว้'
export function disagreements(d: Data, ledger: z.output<typeof Ledger> | null = null, told: Told = {}): string[] {
  const s = d.status
  const out: string[] = []
  const fresh = !told.built
  // The count in the summary's head is the model's own. A real round wrote 19 where 7 were new: what the
  // tool gave back, not what came after the point the round before left (the dry run of 2026-11-14). So it
  // is counted room by room, the head is their sum, and a room the app read itself is the app's count.
  const by = s.read.byRoom
  if (!by) {
    if (fresh) out.push('status.json: read.byRoom ยังไม่มี: ใส่จำนวนข้อความของรอบนี้แยกตามห้อง (id ของห้อง: จำนวน) นับเฉพาะข้อความหลังจุดที่ cursor.json ของรอบก่อนจดไว้')
  } else {
    const rooms = Object.keys(by)
    const sum = rooms.reduce((n, id) => n + by[id], 0)
    if (s.read.messages !== sum) out.push(`status.json: read.messages เป็น ${s.read.messages} แต่ read.byRoom รวมได้ ${sum}`)
    if (s.read.rooms !== rooms.length) out.push(`status.json: read.rooms เป็น ${s.read.rooms} แต่ read.byRoom มี ${rooms.length} ห้อง`)
    // A room with something read has its point in the cursor; one with nothing new keeps the point it had, or has none yet.
    if (d.cursor) for (const id of rooms) if (by[id] > 0 && !Object.hasOwn(d.cursor.rooms, id)) out.push(`status.json: read.byRoom มีห้อง ${id} ซึ่ง cursor.json ไม่มี`)
    for (const [id, n] of Object.entries(told.reading ?? {})) {
      if (!Object.hasOwn(by, id)) out.push(`status.json: read.byRoom ไม่มีห้อง ${id} ซึ่งไฟล์ห้องที่แอปอ่านมี ${n} ข้อความ`)
      else if (by[id] !== n) out.push(`status.json: read.byRoom.${id} เป็น ${by[id]} แต่ไฟล์ห้องที่แอปอ่านมี ${n} ข้อความ`)
    }
  }
  // The point a round leaves in a room is the last message it read there, and an answer is not chat it read:
  // a point on the answer, or after it, skips whatever was written between the question and the answer.
  if (fresh) {
    s.qa.forEach((q, i) => { if (!q.source) out.push(`status.json: qa.${i}.source ยังไม่มี: ใส่ "answer:<id ของข้อความที่ตอบ>"`) })
    // Where the round was ordered: the app looks there for the summary once the round is on GitHub
    // (lib/progress-announce.ts). The ids are checked against Discord there, not here.
    if (!s.order) out.push('status.json: order ยังไม่มี: ใส่ห้องและข้อความของคำสั่ง /progress-record ที่เริ่มรอบนี้ เป็น { "room": "<chat_id>", "message": "<message_id>" } (รอบใหม่: ข้อความ /progress-record · รอบที่ได้คำตอบ: บรรทัด where: ของ questions.md · รอบที่ถูกปิด: ข้อความ /progress-record ของ turn นี้)')
    // An answer is the message at hand in the turn that records such a round, and passes the rule of time below.
    else if (s.qa.some(q => q.source === `answer:${s.order!.message}`)) out.push(`status.json: order.message (${s.order.message}) เป็นข้อความคำตอบ ไม่ใช่คำสั่ง: ใส่ข้อความ /progress-record ที่เริ่มรอบนี้ (รอบใหม่: ข้อความ /progress-record · รอบที่ได้คำตอบ: บรรทัด where: ของ questions.md · รอบที่ถูกปิด: ข้อความ /progress-record ของ turn นี้)`)
    else if (snowflakeTime(s.order.message) > Date.parse(s.recordedAt) + CLOCK_SLACK_MS) out.push(`status.json: order.message (${s.order.message}) ถูกเขียนหลัง recordedAt ของรอบนี้: ใส่ข้อความคำสั่ง /progress-record ที่เริ่มรอบนี้ ไม่ใช่ข้อความที่มาทีหลัง`)
    if (d.cursor) {
      const answers = s.qa.flatMap(q => (q.source ? [BigInt(q.source.slice('answer:'.length))] : []))
      const first = answers.length ? answers.reduce((a, b) => (b < a ? b : a)) : null
      for (const [id, r] of Object.entries(d.cursor.rooms)) {
        if (first !== null && BigInt(r.lastMessage) >= first) out.push(`cursor.json: rooms.${id}.lastMessage (${r.lastMessage}) เป็นข้อความคำตอบหรือหลังจากนั้น: ใส่ข้อความสุดท้ายที่อ่านได้ก่อนถามคำถาม คำตอบไม่นับเป็นแชตที่อ่าน`)
        // A round that closes with no answer (the questions waited too long) has no answer id: the time the
        // questions were written bounds it instead. That time is this PC's and a message's is Discord's, so
        // the same two minutes are let through as for the round's own time: a PC that runs a little behind
        // must not have the order itself refused, which the bot could not put right.
        else if (told.asked != null && snowflakeTime(r.lastMessage) > told.asked + CLOCK_SLACK_MS) out.push(`cursor.json: rooms.${id}.lastMessage (${r.lastMessage}) ถูกเขียนหลังจากที่รอบนี้ถามคำถาม: ใส่ข้อความสุดท้ายที่อ่านได้ก่อนถามคำถาม`)
      }
      // A room the app read keeps the point the app's own file gave it, and a forum's point comes from that
      // file alone, so a forum that moved to it without naming the reading would lose its posts' points.
      for (const [id, last] of Object.entries(told.last ?? {})) {
        const at = Object.hasOwn(d.cursor.rooms, id) ? d.cursor.rooms[id].lastMessage : null
        if (at !== last) out.push(`cursor.json: rooms.${id}.lastMessage เป็น ${at ?? 'ไม่มี'} แต่บรรทัด last ของห้องนี้ในไฟล์ห้องที่แอปอ่านคือ ${last}`)
      }
      for (const [id, last] of Object.entries(told.unnamed?.forums ?? {})) {
        if (Object.hasOwn(d.cursor.rooms, id) && d.cursor.rooms[id].lastMessage === last) out.push(`cursor.json: roomsRead ยังไม่มีหรือไม่ตรง: rooms.${id}.lastMessage มาจากไฟล์ห้องที่แอปอ่าน ให้ใส่ "roomsRead": "${told.unnamed!.readId}"`)
      }
    }
  }
  if (d.assets) {
    s.assets.forEach((a, i) => {
      for (const state of ['done', 'wip', 'planned'] as const) {
        const n = d.assets!.items.filter(x => x.kind === a.kind && x.state === state).length
        if (a[state] !== n) out.push(`status.json: assets.${i}.${state} (${a.kind}) เป็น ${a[state]} แต่ assets.json มี ${n} ชิ้นที่ state เป็น ${state}`)
      }
    })
    for (const k of new Set(d.assets.items.map(x => x.kind))) if (!s.assets.some(a => a.kind === k)) out.push(`status.json: assets ไม่มีชนิด ${k} ซึ่ง assets.json มี ${d.assets.items.filter(x => x.kind === k).length} ชิ้น`)
  }
  const rows = d.history?.rounds ?? []
  const row = rows.find(r => r.round === s.round)
  // The rows of earlier rounds are the ones the round's pull brought, every field: the difference of this
  // round is taken from them, and "put those fields right" must never be done by rewriting the past. A row
  // after the newest one pulled is of a round recorded here and not on GitHub yet, and is taken as it stands.
  if (told.pulled) {
    const newest = told.pulled.reduce((n, r) => Math.max(n, r.round), 0)
    const mine = rows.filter(r => r.round < s.round && r.round <= newest)
    const theirs = told.pulled.filter(r => r.round < s.round)
    for (const p of theirs) {
      const r = mine.find(x => x.round === p.round)
      if (!r) { out.push(`history.json: แถวของรอบที่ ${p.round} หายไป แต่รุ่นที่ดึงมามี: ใส่กลับตามเดิม อย่าลบหรือแก้แถวของรอบก่อน`); continue }
      const kinds = [...new Set([...Object.keys(p.assets), ...Object.keys(r.assets)])]
      const differs = r.at !== p.at ? ['at', r.at, p.at]
        : (r.stage.index ?? null) !== (p.stage.index ?? null) ? ['stage.index', r.stage.index, p.stage.index]
          : r.criteriaDone !== p.criteriaDone ? ['criteriaDone', r.criteriaDone, p.criteriaDone]
            : (r.checked ?? null) !== (p.checked ?? null) ? ['checked', r.checked ?? 'ไม่มี', p.checked ?? 'ไม่มี']
              : kinds.flatMap(k => (Object.hasOwn(r.assets, k) && Object.hasOwn(p.assets, k) && r.assets[k] === p.assets[k] ? [] : [[`assets.${k}`, Object.hasOwn(r.assets, k) ? r.assets[k] : 'ไม่มี', Object.hasOwn(p.assets, k) ? p.assets[k] : 'ไม่มี']]))[0]
      // A mark that was added to or taken off an earlier row is put back in that row: nothing in status.json
      // can do it, and "do not touch the row" would leave the bot with no edit to make.
      if (differs && differs[0] === 'checked') out.push(`history.json: แถวของรอบที่ ${p.round} checked เป็น ${differs[1]} แต่รุ่นที่ดึงมาเป็น ${differs[2]}: ${p.checked === false ? `ใส่ "checked": false กลับที่แถวของรอบที่ ${p.round}` : `เอา "checked" ออกจากแถวของรอบที่ ${p.round}`} ให้ตรงกับรุ่นที่ดึงมา`)
      else if (differs) out.push(`history.json: แถวของรอบที่ ${p.round} ${differs[0]} เป็น ${differs[1]} แต่รุ่นที่ดึงมาเป็น ${differs[2]}: แก้ที่ status.json อย่าแก้แถวของรอบก่อน`)
    }
    for (const r of mine) if (!theirs.some(p => p.round === r.round)) out.push(`history.json: แถวของรอบที่ ${r.round} ไม่มีในรุ่นที่ดึงมา: อย่าเพิ่มแถวของรอบก่อน`)
    if (mine.length === theirs.length && mine.some((r, i) => r.round !== theirs[i].round) && mine.every(r => theirs.some(p => p.round === r.round))) out.push('history.json: ลำดับแถวของรอบก่อนไม่ตรงกับรุ่นที่ดึงมา: เรียงตามเดิม')
  }
  if (fresh) for (const n of new Set(rows.map(r => r.round))) if (rows.filter(r => r.round === n).length > 1) out.push(`history.json: มีแถวของรอบที่ ${n} มากกว่าหนึ่งแถว`)
  if (row) {
    // The time of a round is the app's clock, copied from the settings file: the day's limit is counted from
    // these rows, and a real round wrote one made-up minute for two rounds, three minutes ahead of the clock.
    if (fresh) {
      const earlier = rows.filter(r => r.round < s.round).sort((a, b) => b.round - a.round)[0]
      if (row.at !== s.recordedAt) out.push(`history.json: แถวของรอบที่ ${s.round} at เป็น ${row.at} แต่ status.json recordedAt เป็น ${s.recordedAt}: ทั้งสองต้องเป็นค่าเดียวกัน ${NOW_HINT}`)
      if (earlier && Date.parse(row.at) <= Date.parse(earlier.at)) out.push(`history.json: แถวของรอบที่ ${s.round} at (${row.at}) ไม่หลังแถวของรอบที่ ${earlier.round} (${earlier.at}): ${NOW_HINT}`)
      if (told.now !== undefined && Date.parse(s.recordedAt) > told.now + CLOCK_SLACK_MS) out.push(`status.json: recordedAt (${s.recordedAt}) ล้ำหน้านาฬิกาของแอป ซึ่งตอนนี้คือ ${localIso(told.now)}: ${NOW_HINT}`)
    }
    const reached = s.stage ? s.stage.criteria.filter(c => c.done).length : 0
    if (row.criteriaDone !== reached) out.push(`history.json: แถวของรอบที่ ${s.round} criteriaDone เป็น ${row.criteriaDone} แต่ status.json ผ่านเกณฑ์ ${reached} ข้อ`)
    if ((row.stage.index ?? null) !== (s.stage?.index ?? null)) out.push(`history.json: แถวของรอบที่ ${s.round} stage.index เป็น ${row.stage.index} แต่ status.json เป็น ${s.stage?.index ?? null}`)
    for (const a of s.assets) if (countOf(row.assets, a.kind) !== a.done) out.push(`history.json: แถวของรอบที่ ${s.round} assets.${a.kind} เป็น ${countOf(row.assets, a.kind)} แต่ status.json done เป็น ${a.done}`)
    // The difference is against the round before; in the first round there is none to take. Asked only
    // once the round has its own row: a history without it is already named as missing, and a second
    // line about the difference would be the same fault told twice.
    const before = rowBefore(rows, s.round)
    s.assets.forEach((a, i) => {
      const want = before ? a.done - countOf(before.assets, a.kind) : null
      if (a.delta !== want) out.push(`status.json: assets.${i}.delta (${a.kind}) เป็น ${a.delta} แต่ควรเป็น ${want === null ? 'null (ยังไม่มีรอบก่อน)' : `${want} (${a.done} ลบ ${countOf(before!.assets, a.kind)} ของรอบที่ ${before!.round})`}`)
    })
  }
  // The stage moves on in the round where the last thing it needs is reached, and does not go back: the steps
  // did not say, and a real round moved on by itself (the owner, 2026-11-15). Only what the files can show is
  // asked: whether the stage left behind was complete is in no file. Stages a person agreed after the round
  // before number them anew, and a number above the stages there are now could be kept by no edit: neither
  // is held (the review of 2026-11-15: a refused round that agreed fewer stages left every later round refused).
  if (fresh && s.stage) {
    if (s.stage.index < s.stage.of && s.stage.criteria.length > 0 && s.stage.criteria.every(c => c.done)) out.push(`status.json: stage: เกณฑ์ของขั้นที่ ${s.stage.index} ผ่านครบแล้ว: ขั้นของรอบนี้คือขั้นถัดไปที่ยังมีเกณฑ์ไม่ผ่าน เริ่มดูจากขั้นที่ ${s.stage.index + 1} ของ stages.json (ถ้าผ่านครบทุกขั้น ใช้ขั้นสุดท้าย) พร้อมเกณฑ์ของขั้นนั้น และบอกการขยับขั้นใน changes`)
    const was = rowBefore(rows, s.round)
    const renumbered = !!was && !!d.stages && Date.parse(d.stages.agreed.at) > Date.parse(was.at)
    if (was && was.stage.index !== null && s.stage.index < was.stage.index && was.stage.index <= s.stage.of && !renumbered) out.push(`status.json: stage.index เป็น ${s.stage.index} แต่รอบที่ ${was.round} อยู่ขั้นที่ ${was.stage.index} แล้ว: ขั้นของเกมไม่ถอยหลัง`)
  }
  if (d.stages && s.stage) {
    if (s.stage.of !== d.stages.stages.length) out.push(`status.json: stage.of เป็น ${s.stage.of} แต่ stages.json มี ${d.stages.stages.length} ขั้น`)
    const named = d.stages.stages[s.stage.index - 1]
    if (named && named.name !== s.stage.name) out.push(`status.json: stage.name ไม่ตรงกับขั้นที่ ${s.stage.index} ของ stages.json`)
    // What the stage needs is what a person agreed, word for word and in order: "ผ่าน 1 จาก 1" of a list the
    // bot shortened or added to would be a number about another list.
    if (named) {
      if (s.stage.criteria.length !== named.criteria.length) out.push(`status.json: stage.criteria มี ${s.stage.criteria.length} ข้อ แต่ขั้นนี้ใน stages.json มี ${named.criteria.length} ข้อ`)
      else s.stage.criteria.forEach((c, i) => { if (c.text !== named.criteria[i]) out.push(`status.json: stage.criteria.${i}.text ไม่ตรงกับเกณฑ์ที่ตกลงไว้ใน stages.json: "${named.criteria[i]}"`) })
    }
  }
  if (d.assets && ledger) {
    d.assets.items.forEach((x, i) => {
      if (x.state !== 'done') return
      const m = /^repo:([a-z0-9][a-z0-9-]{0,39}):(.+)$/.exec(x.source)
      if (!m) return
      const files = Object.hasOwn(ledger.repos, m[1]) ? ledger.repos[m[1]].files : null
      if (!files) out.push(`assets.json: items.${i} (${x.id}) อ้าง repo ${m[1]} ซึ่งไม่มีในทะเบียน asset`)
      else if (!Object.hasOwn(files, m[2])) out.push(`assets.json: items.${i} (${x.id}) state เป็น done แต่ไฟล์ ${m[2].slice(0, 120)} ไม่มีใน repo ${m[1]} รุ่นที่อ่าน: ใช้ wip หรือ planned`)
    })
  }
  // A round marks its own row only after the app refused it three times (the steps, step 7). Whatever else
  // agrees by then, a round that says of itself that it was not checked is not built.
  if (row?.checked === false && !out.length) out.push(`history.json: แถวของรอบที่ ${s.round} มี "checked": false ซึ่งใส่เฉพาะรอบที่แอปไม่รับครบสามครั้ง: รอบนี้จึงยังไม่ผ่านการตรวจ ถ้ายังแก้ไม่ครบสามครั้ง ให้ลบ "checked" ออกจากแถวของรอบนี้`)
  return out.map(p => p.slice(0, 300))
}

// What the rooms file the app wrote says of each room (lib/progress-rooms.ts roomsText): how many messages,
// and the id on its `last:` line. A message is one line that begins `- discord:`; the rest of a long one
// follows on lines that begin otherwise, and is not counted again. Pure: the file's text is handed in.
export type RoomsFile = { readId: string | null; rooms: { id: string; kind: 'text' | 'forum'; last: string | null; messages: number }[] }
export function roomsFileOf(text: string | null): RoomsFile | null {
  if (!text) return null
  const rooms: RoomsFile['rooms'] = []
  for (const line of text.split('\n')) {
    const head = /^## room (\d{17,20}) · .* · (text|forum)$/.exec(line)
    const room = rooms.at(-1)
    if (head) rooms.push({ id: head[1], kind: head[2] as 'text' | 'forum', last: null, messages: 0 })
    else if (room && line.startsWith('- discord:')) room.messages++
    else if (room) { const last = /^last: (\d{17,20}) /.exec(line); if (last) room.last = last[1] }
  }
  return { readId: /^readId: (r-[a-z0-9]{1,20})$/m.exec(text)?.[1] ?? null, rooms }
}
// The same, as `disagreements` takes it: the counts and points of the reading the round's cursor names, or,
// when the cursor names another reading or none, the points of the forums in the file that is there.
export function readingOf(roomsFile: string | null, readId: string | undefined): Pick<Told, 'reading' | 'last' | 'unnamed'> {
  const file = roomsFileOf(roomsFile)
  if (!file?.readId) return { reading: null, last: null, unnamed: null }
  if (file.readId !== readId) return { reading: null, last: null, unnamed: { readId: file.readId, forums: Object.fromEntries(file.rooms.flatMap(r => (r.kind === 'forum' && r.last ? [[r.id, r.last]] : []))) } }
  return { reading: Object.fromEntries(file.rooms.map(r => [r.id, r.messages])), last: Object.fromEntries(file.rooms.flatMap(r => (r.last ? [[r.id, r.last]] : []))), unnamed: null }
}

// ---------- shared ----------

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
// From the text itself, in the offset it was written with: the reader's time zone plays no part.
function dayOf(iso: string, year = true): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return '?'
  return `${Number(m[3])} ${TH_MONTHS[Number(m[2]) - 1] ?? '?'}${year ? ` ${m[1]}` : ''}`
}
const timeOf = (iso: string) => /T(\d{2}:\d{2})/.exec(iso)?.[1] ?? ''
const diff = (d: number | null) => (d === null ? '(รอบแรก)' : d === 0 ? '(เท่าเดิม)' : d > 0 ? `(+${d})` : `(${d})`)
// A count of one kind in a round's row. Asked of the row's own keys only: a kind named `constructor`
// passes the id shape, and a plain look-up would hand back a function for every round without it.
const countOf = (assets: Record<string, number>, kind: string): number => (Object.hasOwn(assets, kind) ? assets[kind] : 0)
const doneOf = (s: Status['stage']) => (s ? s.criteria.filter(c => c.done).length : 0)
// The round before, as the base of a difference: the last earlier row the settings app took. A row marked
// `checked: false` is of a round the app refused, recorded all the same: its numbers were never accepted, so
// nothing is measured from them (the use audit of 2026-11-14, findings 15 and 20; the owner, 2026-11-15).
export const rowBefore = (rows: HistoryRows, round: number) => rows.filter(r => r.round < round && r.checked !== false).sort((a, b) => b.round - a.round)[0]

// The difference in criteria reached, against the round before. A round before in another stage is
// not a comparison, so the stage starts like a first round.
export function criteriaDelta(d: Data): number | null {
  const s = d.status.stage
  if (!s) return null
  const before = rowBefore(d.history?.rounds ?? [], d.status.round)
  if (!before || before.stage.index !== s.index) return null
  return doneOf(s) - before.criteriaDone
}

// ---------- the summary for Discord (hand-off 10.1) ----------

export const SUMMARY_MAX = 1900
const MORE = (n: number) => `และอีก ${n} ข้อในรายละเอียด`
function block(items: string[], per: number): string {
  if (!items.length) return 'ไม่มี'
  const shown = items.slice(0, per).map(l => `• ${l}`)
  if (items.length > per) shown.push(MORE(items.length - per))
  return shown.join('\n')
}

// `link` is the address of the deep version, written by the caller: nothing from a file is ever a link.
export function summaryText(d: Data, link: string): string {
  const s = d.status
  const build = (per: number, max: number): string => {
    const h = (t: string, n = max) => harmless(t, n)
    // No part is wider than the round of cutting allows: a fixed width would keep a long round over the limit.
    const w = (n: number) => Math.min(n, max)
    const read = `อ่านตั้งแต่ ${s.read.from ? dayOf(s.read.from, false) : 'ต้น'} ถึงตอนนี้ · ${s.read.rooms} ห้อง · ${s.read.messages} ข้อความ · อ่านครบ ${Math.max(0, s.read.rooms - s.unread.length)} จาก ${s.read.rooms} ห้อง`
    let stage: string
    if (!s.stage) stage = '**ตอนนี้เกมอยู่ขั้น:** ยังไม่ได้ตกลงรายการขั้นของเกม'
    else {
      const missing = s.stage.criteria.filter(c => !c.done).map(c => h(c.text, w(60)))
      const rest = !s.stage.criteria.length ? 'ยังไม่มีเกณฑ์ของขั้นนี้'
        : `ผ่านเกณฑ์ของขั้นนี้ ${doneOf(s.stage)} จาก ${s.stage.criteria.length} ข้อ ${diff(criteriaDelta(d))}${missing.length ? ` · ที่ยังขาด: ${missing.slice(0, per).join(', ')}${missing.length > per ? ` และอีก ${missing.length - per} ข้อ` : ''}` : ' · ครบแล้ว'}`
      stage = `**ตอนนี้เกมอยู่ขั้น:** ${h(s.stage.name, w(80))} (ขั้น ${s.stage.index} จาก ${s.stage.of})\n${rest}`
    }
    const parts: [string, string[]][] = [
      ['ของที่มีแล้ว', s.assets.map(a => [`${h(a.label, w(40))}: เสร็จ ${a.done} ${h(a.unit, w(20))} ${diff(a.delta)}`, ...(a.wip ? [`กำลังทำ ${a.wip}`] : []), ...(a.planned ? [`วางแผนไว้อีก ${a.planned}`] : [])].join(' · '))],
      ['ที่เปลี่ยนจากรอบก่อน', s.changes.map(c => `${h(c.text)} (${h(c.who, w(40))}) → ${h(c.effect)}`)],
      ['ใครทำอะไรอยู่', s.people.map(p => `${h(p.who, w(40))}: ${h(p.doing)} · ${p.blocked ? `ติด: ${h(p.blocked)}` : 'ไม่ติดอะไร'}`)],
      ['ที่ขัดกัน ต้องมีคนตัดสิน', s.conflicts.map(c => `${h(c.text)}: ${c.sides.map(x => h(x.says, w(60))).join(' / ')} → ${h(c.effect)}`)],
      ['ที่เสี่ยงหรือติดอยู่', s.risks.map(r => h(r.text, max * 2))],
      ['คำแนะนำ', s.advice.map(a => `${h(a.problem, w(60))}: ${h(a.text)} เพราะ${h(a.why)} (ที่มาอยู่ในฉบับลึก)`)],
      ['อ่านไม่ครบ', s.unread.map(u => `${h(u.room, w(40))}: ${h(u.why)}`)],
      ['ถัดไป', s.next.map(n => `${h(n.who, w(40))}: ${h(n.text, max * 2)}`)],
    ]
    return [
      `**บันทึกความคืบหน้า รอบที่ ${s.round}** · ${dayOf(s.recordedAt)}`,
      read, '', stage, '',
      ...parts.flatMap(([title, items]) => [`**${title}**`, block(items, per), '']),
      `ฉบับลึก (ทุกข้อพร้อมที่มา และส่วนของ coder): ${link}`,
    ].join('\n')
  }
  // One Discord message: five items a heading, cut by that rule first and by line length after.
  for (const [per, max] of [[5, 110], [5, 80], [4, 80], [3, 70], [3, 50], [2, 50], [2, 35], [1, 35], [1, 20]] as const) {
    const text = build(per, max)
    if (text.length <= SUMMARY_MAX) return text
  }
  // Every part follows the width of the round of cutting (`w`), so the last round always fits.
  return build(1, 12)
}

// ---------- the deep version: notes/progress/STATUS.md (hand-off 10.4) ----------

// The first line of the file. The bot's steps look for it to know the app built this round's file.
export const builtMark = (round: number) => `<!-- built by the settings app from the data files of round ${round} · do not edit: change the data files -->`
export const builtRound = (text: string | null): number | null => {
  const m = /^<!-- built by the settings app from the data files of round (\d+) /.exec(text ?? '')
  return m ? Number(m[1]) : null
}

// One line of markdown with nothing of its own in it: no heading, list, table, link, image or HTML.
const md = (s: string, max = 400) => {
  const one = s.replace(/\s+/g, ' ').trim().replace(/[\\`*_{}[\]<>|#~!()]/g, c => `\\${c}`)
  return one.length > max ? `${one.slice(0, max - 1)}…` : one
}
const src = (list: string[]) => (list.length ? ` (${list.map(x => `\`${x.replace(/[`\s]+/g, ' ').slice(0, 200)}\``).join(', ')})` : '')
const none = (items: string[]) => (items.length ? items : ['ไม่มี'])
const STATE = { done: 'เสร็จ', wip: 'กำลังทำ', planned: 'วางแผนไว้' } as const
const AUDIT = { 'doc-behind-code': 'เอกสารตามโค้ดไม่ทัน', 'code-without-doc': 'โค้ดที่ไม่มีเอกสาร', 'duplicate-work': 'งานที่ดูซ้ำกัน', graph: 'ที่กราฟของโค้ดชี้', other: 'อื่น ๆ' } as const
const HISTORY_ROWS = 50

export function deepText(d: Data, o: { repo: string }): string {
  const s = d.status
  const kinds = d.assets?.kinds ?? s.assets.map(a => ({ id: a.kind, label: a.label, unit: a.unit }))
  const rounds = [...(d.history?.rounds ?? [])].sort((a, b) => a.round - b.round)
  const out: string[] = [builtMark(s.round), '', `# สถานะเกม · รอบที่ ${s.round}`, '']
  const part = (n: number, title: string, lead: string, lines: string[]) => { out.push(`## ${n}. ${title}`, lead, ...lines, '') }

  part(1, 'หัวหน้า',
    `รอบที่ ${s.round} บันทึกเมื่อ ${dayOf(s.recordedAt)} ${timeOf(s.recordedAt)} · ${s.unread.length ? `มี ${s.unread.length} ห้องที่อ่านไม่ครบ` : 'อ่านครบทุกห้องที่ต้องอ่าน'}`,
    [`- อ่าน ${s.read.rooms} ห้อง ${s.read.messages} ข้อความ ตั้งแต่ ${s.read.from ? `${dayOf(s.read.from)} ${timeOf(s.read.from)}` : 'ต้น'} ถึง ${dayOf(s.read.to)} ${timeOf(s.read.to)}`,
      ...s.unread.map(u => `- อ่านไม่ครบ: ${md(u.room, 80)} · ${md(u.why)}`)])

  if (!s.stage) part(2, 'เกมอยู่ขั้นไหน', 'ยังไม่ได้ตกลงรายการขั้นของเกม จึงยังบอกขั้นไม่ได้', ['ไม่มี'])
  else {
    const left = s.stage.criteria.length - doneOf(s.stage)
    const row = d.stages ? d.stages.stages.map((x, i) => (i + 1 === s.stage!.index ? `**${md(x.name, 80)}** ← ตอนนี้` : md(x.name, 80))).join(' · ') : `**${md(s.stage.name, 80)}** ← ตอนนี้`
    part(2, 'เกมอยู่ขั้นไหน',
      `ขั้น ${s.stage.index} จาก ${s.stage.of} "${md(s.stage.name, 80)}" · ผ่านเกณฑ์ ${doneOf(s.stage)} จาก ${s.stage.criteria.length} ข้อ ${diff(criteriaDelta(d))} · ${left ? `ยังขาดอีก ${left} ข้อ` : 'ครบแล้ว'}`,
      [`- ${row}${d.stages ? src([d.stages.agreed.source]) : ''}`, ...none(s.stage.criteria.map(c => `- [${c.done ? 'x' : ' '}] ${md(c.text)}${src(c.sources)}`))])
  }

  const items = d.assets?.items ?? []
  // The trend is of the rounds the app took: a refused round's count is no point on it.
  const taken = rounds.filter(r => r.checked !== false)
  const trend = (kind: string) => taken.map(r => countOf(r.assets, kind))
  part(3, 'ของที่มีแล้ว',
    s.assets.length ? `นับของ ${s.assets.length} ชนิด · เสร็จแล้วรวม ${s.assets.reduce((n, a) => n + a.done, 0)} ชิ้น` : 'ไม่มี · ยังไม่มีของที่นับได้',
    s.assets.flatMap(a => [
      `- **${md(a.label, 80)}**: เสร็จ ${a.done} ${md(a.unit, 20)} ${diff(a.delta)} · กำลังทำ ${a.wip} · วางแผนไว้ ${a.planned}${taken.length > 1 ? ` · ตามรอบ: ${trend(a.kind).join(' → ')}` : ''}`,
      ...items.filter(i => i.kind === a.kind).map(i => `  - ${md(i.name, 80)} · ${STATE[i.state]} · พบครั้งแรกรอบที่ ${i.firstSeen}${src([i.source])}`),
    ]))

  part(4, 'ที่เปลี่ยนรอบนี้', s.changes.length ? `รอบนี้มี ${s.changes.length} เรื่องที่เปลี่ยน` : 'ไม่มี · รอบนี้ไม่พบสิ่งที่เปลี่ยน',
    s.changes.map(c => `- ${md(c.text)} · โดย ${md(c.who, 80)} · ผลต่อเกม: ${md(c.effect)}${src(c.sources)}`))

  part(5, 'ใครทำอะไร', s.people.length ? `มี ${s.people.length} คนที่มีงานในรอบนี้${s.people.some(p => p.blocked) ? ` · ${s.people.filter(p => p.blocked).length} คนติดอยู่` : ''}` : 'ไม่มี · รอบนี้ไม่มีใครเล่าว่าทำอะไรอยู่',
    s.people.flatMap(p => [`- **${md(p.who, 80)}**: กำลังทำ ${md(p.doing)}`, `  - เสร็จรอบนี้: ${p.finished.length ? p.finished.map(f => md(f)).join(', ') : 'ไม่มี'}`, `  - ติด: ${p.blocked ? md(p.blocked) : 'ไม่ติดอะไร'}`, `  - ถัดไป: ${p.next ? md(p.next) : 'ไม่มี'}`]))

  part(6, 'ที่ขัดกัน', s.conflicts.length ? `มี ${s.conflicts.length} เรื่องที่ขัดกัน ต้องมีคนตัดสิน` : 'ไม่มี · ไม่พบเรื่องที่ขัดกัน',
    s.conflicts.flatMap(c => [`- **${md(c.text)}**`, ...c.sides.map(x => `  - ฝ่ายหนึ่งว่า: ${md(x.says)}${src(x.sources)}`), `  - ถ้าไม่มีคนตัดสิน: ${md(c.effect)}`, `  - ทางเลือก: ${c.options.length ? c.options.map(x => md(x)).join(' · ') : 'ไม่มี'}`]))

  part(7, 'ผลตรวจโค้ดและเอกสาร', s.audit.length ? `พบ ${s.audit.length} จุดจากการเทียบโค้ดกับเอกสาร` : 'ไม่มี · ไม่พบจุดที่โค้ดกับเอกสารไม่ตรงกัน หรือยังไม่มีอะไรให้เทียบ',
    s.audit.map(a => `- ${AUDIT[a.kind]}: ${md(a.text)}${src(a.sources)}`))

  part(8, 'ที่เสี่ยงหรือติดอยู่', s.risks.length ? `มี ${s.risks.length} เรื่องที่เสี่ยงหรือติดอยู่${s.stage ? ` · กระทบขั้น "${md(s.stage.name, 80)}"` : ''}` : 'ไม่มี · ไม่พบเรื่องที่เสี่ยงหรือติดอยู่',
    s.risks.map(r => `- ${md(r.text)}${src(r.sources)}`))

  part(9, 'คำแนะนำ', s.advice.length ? 'มาจากการค้นเว็บด้วยคำทั่วไป ไม่ได้มาจากโปรเจกต์ เป็นคำแนะนำเท่านั้น' : 'ไม่มี · รอบนี้ไม่มีเรื่องที่ต้องค้นหาคำแนะนำ',
    s.advice.flatMap(a => [`- **${md(a.problem)}**: ${md(a.text)}`, `  - เพราะ: ${md(a.why)}`, `  - ทางอื่น: ${a.alternatives.length ? a.alternatives.map(x => md(x)).join(' · ') : 'ไม่มี'}`, `  - ที่มา: <${a.url.replace(/[<>\s]/g, '')}>`]))

  part(10, 'คำถามและคำตอบของรอบนี้', `ถาม ${s.qa.length} ข้อ · ยังไม่ชัด ${s.unclear.length} ข้อ`,
    [...none(s.qa.map(q => `- ถาม: ${md(q.q)} · ตอบ: ${md(q.a)} (ผู้ตอบ \`${q.by}\`)`)), ...s.unclear.map(u => `- ยังไม่ชัด: ${md(u.text)}${src(u.sources)}`)])

  part(11, 'ถัดไป', s.next.length ? `มี ${s.next.length} เรื่องที่ต้องทำต่อ` : 'ไม่มี', s.next.map(n => `- **${md(n.who, 80)}**: ${md(n.text)}`))

  const shown = rounds.slice(-HISTORY_ROWS)
  part(12, 'ประวัติ', rounds.length ? `บันทึกมาแล้ว ${rounds.length} รอบ${rounds.length > shown.length ? ` · แสดง ${shown.length} รอบล่าสุด` : ''}` : 'ไม่มี',
    rounds.length ? [
      `| รอบ | วันที่ | ขั้น | เกณฑ์ที่ผ่าน | ${kinds.map(k => md(k.label, 40)).join(' | ') || 'ของ'} |`,
      `|---|---|---|---|${kinds.map(() => '---').join('|') || '---'}|`,
      ...shown.map(r => `| ${r.round}${r.checked === false ? ' (ยังไม่ผ่านการตรวจ)' : ''} | ${dayOf(r.at)} | ${r.stage.index ?? '-'} | ${r.criteriaDone} | ${kinds.map(k => countOf(r.assets, k.id)).join(' | ') || '-'} |`),
    ] : [])

  part(13, 'สำหรับ coder', 'ส่วนนี้ใช้ชื่อไฟล์และคำเทคนิค · ไฟล์ที่เปิดดูและคำค้นเว็บทั้งหมดอยู่ในบันทึกรายรอบ',
    [
      `- บันทึกรายรอบ: [${s.log}](https://github.com/${o.repo}/blob/main/${s.log})`,
      ...Object.entries(d.cursor?.repos ?? {}).map(([name, r]) => `- repo \`${name}\` อ่านถึง commit \`${r.commit}\``),
      ...Object.entries(d.cursor?.rooms ?? {}).map(([room, r]) => `- ห้อง \`${room}\` อ่านถึงข้อความ \`${r.lastMessage}\` (${r.at})`),
      ...s.unread.map(u => `- ช่วงที่อ่านไม่ถึง: ${md(u.room, 80)} · ${md(u.why)}`),
      ...items.map(i => `- asset \`${i.id}\`: \`${i.source.replace(/[`\s]+/g, ' ').slice(0, 200)}\``),
    ])
  return out.join('\n')
}

// ---------- the page: notes/progress/page.html ----------

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const text = (s: string, max = 400) => { const one = s.replace(/\s+/g, ' ').trim(); return esc(one.length > max ? `${one.slice(0, max - 1)}…` : one) }
const from = (list: string[]) => (list.length ? `<span class="src">${list.map(x => `<code>${text(x, 200)}</code>`).join(' ')}</span>` : '')
// Only an address the shape check took (http or https), with nothing that could close the attribute.
const href = (url: string) => (/^https?:\/\//i.test(url) ? esc(url) : '#')

const STYLE = `
:root{--bg:#f7f7f5;--card:#fff;--ink:#1c1c1a;--dim:#66665f;--line:#e2e2dc;--accent:#3b6fd8;--good:#2e8b57;--warn:#b7791f;--bad:#c0392b}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#161615;--card:#20201e;--ink:#ecece6;--dim:#a3a39a;--line:#34342f;--accent:#7ea6ff;--good:#62c48d;--warn:#e0b25a;--bad:#ef7b6c}}
:root[data-theme="dark"]{--bg:#161615;--card:#20201e;--ink:#ecece6;--dim:#a3a39a;--line:#34342f;--accent:#7ea6ff;--good:#62c48d;--warn:#e0b25a;--bad:#ef7b6c}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI","Noto Sans Thai",sans-serif}
main{max-width:920px;margin:0 auto;padding:16px}
h1{font-size:1.5rem;margin:8px 0 2px}
h2{font-size:1.1rem;margin:0 0 8px}
p{margin:4px 0}
.dim{color:var(--dim);font-size:.92rem}
section{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:12px 0;overflow-wrap:anywhere}
ul{margin:6px 0;padding-left:20px}
li{margin:3px 0}
.stages{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.stage{border:1px solid var(--line);border-radius:999px;padding:3px 10px;font-size:.9rem;color:var(--dim)}
.stage.now{border-color:var(--accent);color:var(--accent);font-weight:600}
.stage.past{color:var(--good);border-color:var(--good)}
.tick{list-style:none;padding-left:0}
.tick li::before{content:"○ ";color:var(--dim)}
.tick li.done::before{content:"● ";color:var(--good)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.kpi{border:1px solid var(--line);border-radius:10px;padding:10px}
.kpi b{font-size:1.6rem;display:block;line-height:1.2}
.up{color:var(--good)}.down{color:var(--bad)}
.bars{display:flex;align-items:flex-end;gap:3px;height:44px;margin-top:6px}
.bars i{flex:1;min-width:3px;max-width:18px;background:var(--accent);border-radius:2px 2px 0 0;opacity:.75}
.scroll{overflow-x:auto}
table{border-collapse:collapse;width:100%;font-size:.92rem}
th,td{text-align:left;padding:5px 8px;border-bottom:1px solid var(--line);vertical-align:top}
details{border-top:1px solid var(--line);padding:6px 0}
summary{cursor:pointer;font-weight:600}
code{font:.82rem ui-monospace,Consolas,monospace;background:var(--bg);border-radius:4px;padding:0 4px}
.src{display:block;color:var(--dim);font-size:.82rem}
.pill{display:inline-block;border-radius:999px;padding:0 8px;font-size:.8rem;border:1px solid var(--line)}
.pill.done{color:var(--good);border-color:var(--good)}.pill.wip{color:var(--warn);border-color:var(--warn)}
a{color:var(--accent)}
`.trim()

// One page that stands on its own: no script, nothing loaded from another site, every value escaped.
export function pageHtml(d: Data, o: { repo: string }): string {
  const s = d.status
  const rounds = [...(d.history?.rounds ?? [])].sort((a, b) => a.round - b.round)
  const items = d.assets?.items ?? []
  const sec = (title: string, body: string) => `<section><h2>${esc(title)}</h2>${body}</section>`
  const list = (rows: string[], cls = '') => (rows.length ? `<ul${cls ? ` class="${cls}"` : ''}>${rows.map(r => (r.startsWith('<li') ? r : `<li>${r}</li>`)).join('')}</ul>` : '<p class="dim">ไม่มี</p>')
  const sign = (n: number | null) => (n === null ? '<span class="dim">รอบแรก</span>' : n === 0 ? '<span class="dim">เท่าเดิม</span>' : n > 0 ? `<span class="up">+${n}</span>` : `<span class="down">${n}</span>`)

  const stageNames = d.stages ? d.stages.stages.map(x => x.name) : s.stage ? [s.stage.name] : []
  const stage = !s.stage ? '<p>ยังไม่ได้ตกลงรายการขั้นของเกม</p>' : [
    `<p><b>${text(s.stage.name, 80)}</b> · ขั้น ${s.stage.index} จาก ${s.stage.of} · ผ่านเกณฑ์ ${doneOf(s.stage)} จาก ${s.stage.criteria.length} ข้อ ${sign(criteriaDelta(d))}</p>`,
    `<div class="stages">${stageNames.map((n, i) => `<span class="stage${d.stages ? (i + 1 === s.stage!.index ? ' now' : i + 1 < s.stage!.index ? ' past' : '') : ' now'}">${i + 1}. ${text(n, 80)}</span>`).join('')}</div>`,
    list(s.stage.criteria.map(c => `<li${c.done ? ' class="done"' : ''}>${text(c.text)}${from(c.sources)}</li>`), 'tick'),
  ].join('')

  const bars = (kind: string) => {
    const v = rounds.filter(r => r.checked !== false).map(r => countOf(r.assets, kind))
    const top = Math.max(1, ...v)
    return v.length > 1 ? `<div class="bars" title="จำนวนที่เสร็จในแต่ละรอบ">${v.slice(-30).map(n => `<i style="height:${Math.max(4, Math.round((n / top) * 100))}%"></i>`).join('')}</div>` : ''
  }
  const assets = s.assets.length ? [
    `<div class="cards">${s.assets.map(a => `<div class="kpi"><span class="dim">${text(a.label, 80)}</span><b>${a.done}</b><span class="dim">${text(a.unit, 20)} ${sign(a.delta)} · กำลังทำ ${a.wip} · วางแผน ${a.planned}</span>${bars(a.kind)}</div>`).join('')}</div>`,
    ...s.assets.map(a => {
      const mine = items.filter(i => i.kind === a.kind)
      return mine.length ? `<details><summary>${text(a.label, 80)} · ${mine.length} รายการ</summary><div class="scroll"><table><tr><th>ชื่อ</th><th>สถานะ</th><th>พบรอบที่</th><th>ที่มา</th></tr>${mine.map(i => `<tr><td>${text(i.name, 80)}</td><td><span class="pill ${i.state}">${STATE[i.state]}</span></td><td>${i.firstSeen}</td><td><code>${text(i.source, 200)}</code></td></tr>`).join('')}</table></div></details>` : ''
    }),
  ].join('') : '<p class="dim">ไม่มี · ยังไม่มีของที่นับได้</p>'

  const kinds = d.assets?.kinds ?? s.assets.map(a => ({ id: a.kind, label: a.label, unit: a.unit }))
  const shown = rounds.slice(-HISTORY_ROWS)
  const history = rounds.length ? `<div class="scroll"><table><tr><th>รอบ</th><th>วันที่</th><th>ขั้น</th><th>เกณฑ์ที่ผ่าน</th>${kinds.map(k => `<th>${text(k.label, 40)}</th>`).join('')}</tr>${shown.map(r => `<tr><td>${r.round}${r.checked === false ? ' <span class="dim">(ยังไม่ผ่านการตรวจ)</span>' : ''}</td><td>${esc(dayOf(r.at))}</td><td>${r.stage.index ?? '-'}</td><td>${r.criteriaDone}</td>${kinds.map(k => `<td>${countOf(r.assets, k.id)}</td>`).join('')}</tr>`).join('')}</table></div>` : '<p class="dim">ไม่มี</p>'

  const body = [
    `<h1>ความคืบหน้าของเกม</h1><p class="dim">รอบที่ ${s.round} · บันทึกเมื่อ ${esc(dayOf(s.recordedAt))} ${esc(timeOf(s.recordedAt))} · อ่าน ${s.read.rooms} ห้อง ${s.read.messages} ข้อความ · ${s.unread.length ? `อ่านไม่ครบ ${s.unread.length} ห้อง` : 'อ่านครบ'}</p>`,
    sec('เกมอยู่ขั้นไหน', stage),
    sec('ของที่มีแล้ว', assets),
    sec('ที่เปลี่ยนรอบนี้', list(s.changes.map(c => `${text(c.text)} <span class="dim">· ${text(c.who, 80)} · ผลต่อเกม: ${text(c.effect)}</span>${from(c.sources)}`))),
    sec('ใครทำอะไร', list(s.people.map(p => `<b>${text(p.who, 80)}</b>: ${text(p.doing)}<span class="src">เสร็จรอบนี้: ${p.finished.length ? p.finished.map(f => text(f)).join(', ') : 'ไม่มี'} · ติด: ${p.blocked ? text(p.blocked) : 'ไม่ติดอะไร'} · ถัดไป: ${p.next ? text(p.next) : 'ไม่มี'}</span>`))),
    sec('ที่ขัดกัน', list(s.conflicts.map(c => `<b>${text(c.text)}</b>${list(c.sides.map(x => `${text(x.says)}${from(x.sources)}`))}<span class="src">ถ้าไม่มีคนตัดสิน: ${text(c.effect)} · ทางเลือก: ${c.options.length ? c.options.map(x => text(x)).join(' · ') : 'ไม่มี'}</span>`))),
    sec('ผลตรวจโค้ดและเอกสาร', list(s.audit.map(a => `${AUDIT[a.kind]}: ${text(a.text)}${from(a.sources)}`))),
    sec('ที่เสี่ยงหรือติดอยู่', list(s.risks.map(r => `${text(r.text)}${from(r.sources)}`))),
    sec('คำแนะนำ', s.advice.length ? `<p class="dim">มาจากการค้นเว็บด้วยคำทั่วไป ไม่ได้มาจากโปรเจกต์</p>${list(s.advice.map(a => `<b>${text(a.problem)}</b>: ${text(a.text)}<span class="src">เพราะ: ${text(a.why)} · ทางอื่น: ${a.alternatives.length ? a.alternatives.map(x => text(x)).join(' · ') : 'ไม่มี'} · <a href="${href(a.url)}" rel="noopener noreferrer nofollow">ที่มา</a></span>`))}` : '<p class="dim">ไม่มี</p>'),
    sec('คำถามและคำตอบของรอบนี้', list([...s.qa.map(q => `ถาม: ${text(q.q)}<span class="src">ตอบ: ${text(q.a)}</span>`), ...s.unclear.map(u => `ยังไม่ชัด: ${text(u.text)}${from(u.sources)}`)])),
    sec('ถัดไป', list(s.next.map(n => `<b>${text(n.who, 80)}</b>: ${text(n.text)}`))),
    sec('ประวัติ', history),
    sec('สำหรับ coder', list([
      `บันทึกรายรอบ: <code>${text(s.log, 200)}</code> ใน <code>${text(o.repo, 150)}</code>`,
      ...Object.entries(d.cursor?.repos ?? {}).map(([name, r]) => `repo <code>${text(name, 60)}</code> อ่านถึง commit <code>${text(r.commit, 70)}</code>`),
      ...s.unread.map(u => `ช่วงที่อ่านไม่ถึง: ${text(u.room, 80)} · ${text(u.why)}`),
    ])),
  ].join('\n')
  return `<!doctype html>\n<html lang="th">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>ความคืบหน้าของเกม</title>\n<style>\n${STYLE}\n</style>\n</head>\n<body>\n<main>\n${body}\n</main>\n</body>\n</html>\n`
}
