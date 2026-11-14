// The fact ledger of the docs rework (docs/research/rework-2026-11-12/design.md §7, as changed by
// design-amendments.md C1-C17). For each line of each old file it checks where the information went, or why
// it was knowingly dropped. Anchors are chosen from the old text before anything is written, so a lost fact
// fails here without trusting the writer. Format, states and flags: docs/research/rework-2026-11-12/ledger/README.md.
//
//   bun run docs:ledger                                 every part of the state's column (C17 item 5)
//   bun run docs:ledger --only fields,coverage --src docs/HANDOFF.md
//   bun run docs:ledger --dest docs/RULES.md            what one writer must carry
//   bun run docs:ledger --make-scope                    scope.json and rows/O-evidence.jsonl from routing.json
//
// Only Bun built-ins. base.json keeps a memory note's sha256 and line count only, a pc-only row is matched by
// hashes only and never goes into a packet. Error lines may quote short tokens of an old line; a --packet holds
// the old lines of the rows it samples.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

export const REPO_ROOT = resolve(import.meta.dir, '..', '..')
export const LEDGER_REL = 'docs/research/rework-2026-11-12/ledger'
export const STAGING_REL = 'bot/data/memory-staging-2026-11-12'
// C5.1: the in-scope paths of a commit's tree (162 at 10af44e).
export const SCOPE_FILTER = /\.md$|(^|\/)CLAUDE[^/]*$|^\.claude\/|^bot\/|^worker-kit\/|^docs\/graphify-requirements\.lock\.txt$/

export type State = 'open' | 'landing' | 'landed'
export const STATES: State[] = ['open', 'landing', 'landed']
export const PARTS = ['fields', 'anchors', 'unchanged', 'fresh', 'evidence', 'coverage', 'scope', 'ids', 'idmap', 'gone', 'memory-compare', 'drift', 'report'] as const
export type Part = typeof PARTS[number]
// C17 item 5. 'run': in a bare run; 'only': only when --only names it; 'no': never (--only exits 1).
export const RUNS: Record<Part, Record<State, 'run' | 'only' | 'no'>> = {
  fields: { open: 'run', landing: 'run', landed: 'run' },
  anchors: { open: 'run', landing: 'run', landed: 'run' },
  unchanged: { open: 'run', landing: 'run', landed: 'no' },
  fresh: { open: 'run', landing: 'run', landed: 'no' },
  evidence: { open: 'run', landing: 'run', landed: 'no' },
  coverage: { open: 'run', landing: 'run', landed: 'no' },
  scope: { open: 'run', landing: 'run', landed: 'no' },
  ids: { open: 'run', landing: 'run', landed: 'no' },
  idmap: { open: 'run', landing: 'run', landed: 'no' },
  gone: { open: 'no', landing: 'run', landed: 'no' },
  'memory-compare': { open: 'no', landing: 'only', landed: 'no' },
  drift: { open: 'no', landing: 'only', landed: 'no' },
  report: { open: 'no', landing: 'only', landed: 'no' },
}

export const RETIRED_SKILLS = ['best-practice-first', 'coordinator-working-style', 'project-handoff', 'explain-again', 'writing-docs']
// C4.2, exactly as at phase 0. Only the orchestrator adds a string, between phases, and names it in the phase report.
export const THAI_STOPLIST = ['ผู้สร้าง', 'เจ้าของ', 'บอต', 'การ์ด', 'แอป', 'หน้า', 'สกิล', 'เอกสาร', 'ไฟล์', 'ข้อความ', 'คำสั่ง', 'ตั้งค่า', 'ทดสอบ', 'ความจำ', 'ความปลอดภัย', 'ข้อเท็จจริง', 'เปลี่ยนแปลง', 'ผู้ใช้', 'ห้อง', 'รอบ', 'ตรวจ', 'แก้', 'ทำ', 'ใช้', 'ได้', 'ไม่', 'และ', 'ของ', 'ที่', 'ใน', 'ให้', 'เป็น', 'มี', 'จาก', 'แล้ว', 'ว่า', 'กับ', 'หรือ', 'ต้อง', 'ก่อน', 'หลัง', 'ยัง', 'จะ', 'คือ', 'นี้', 'นั้น', 'เมื่อ', 'ถ้า', 'ด้วย', 'ไป', 'มา', 'อยู่', 'การ', 'ความ', 'เรื่อง', 'ทุก', 'คน', 'งาน', 'ระบบ', 'เวลา', 'วันนี้']
const THAI_STOP_SORTED = [...THAI_STOPLIST].sort((a, b) => b.length - a.length)
// §7.3 rule 3: an anchor that is one of these words proves nothing.
const WEAK_WORDS = new Set(['guard', 'bot', 'owner', 'test', 'tests', 'docs', 'doc', 'the', 'and', 'of', 'และ', 'ของ', 'ที่'])
const COMMANDS = ['bun', 'git', 'gh', 'claude', 'npm', 'node', 'pwsh', 'powershell', 'cmd', 'curl']
const KINDS = new Set(['rule', 'fact', 'decision', 'owner-quote', 'number', 'id', 'pointer', 'status', 'history', 'heading', 'code'])
const ROW_FATES = new Set(['carried', 'merged', 'stale', 'duplicate', 'heading', 'snapshot', 'pc-only', 'unchanged', 'evidence'])
const FILE_FATES = new Set(['rewritten', 'record', 'evidence', 'edited', 'unchanged', 'deleted', 'moved', 'out-of-scope'])
const LIVE = new Set(['carried', 'merged', 'snapshot'])
const NEEDS_NEW = new Set(['carried', 'merged', 'snapshot', 'pc-only'])
export const GAP_AREAS = ['guard and bot runtime', 'settings app and web', 'operations and launcher', 'CI and supply chain', 'director and progress', 'cost', 'known limit']

export type Edge = { line?: string; after?: string; before?: string; comments_above?: string; next?: string }
export type RangeSpec = { name?: string; from: Edge; to: Edge; must_contain?: string[] }
export type Exempt = { front_matter?: boolean; section?: string; headings?: boolean; table_headers?: boolean; from?: Edge; to?: Edge }
export type Route = { path?: string; pattern?: string; fate: string; agent?: string; new?: string[]; ranges?: RangeSpec[]; fresh?: boolean; fresh_limit?: number; fresh_exempt?: Exempt[]; moved_to?: string; reason?: string; source?: string; short?: string; note?: string }
export type ScopeEntry = {
  path: string; short: string; fate: string; agent?: string; new: string[]
  source: 'base' | 'added' | 'evidence_at' | 'memory' | 'outside-filter'; commit: string | null
  line_count: number | null; lines: string | null; ranges?: RangeSpec[]; range_lines?: [number, number][]
  fresh: boolean; fresh_limit: number; fresh_exempt?: string; moved_to?: string; reason?: string; pending?: string
}
export type Base = {
  commit: string; rebased: Record<string, string>; added: Record<string, string>; deleted: Record<string, string>
  evidence_at: Record<string, string | null>; state: State; ids_live: boolean
  memory: Record<string, { sha256: string; lines: number }>; staging: Record<string, string>
}
export type Row = {
  id: string; old: string; lines: string; kind: string; fate: string; text: string; new?: string[]; anchors?: string[]
  anchors_sha256?: { len: number; sha256: string }[]; evidence?: string; same_as?: string; keep?: boolean; rule?: string
  sha256?: string; item?: any; _file?: string; _line?: number
}
export type PartResult = { part: string; status: 'pass' | 'fail' | 'skip'; errors: string[]; warnings: string[]; notes: string[]; skips: string[] }

// ---------------------------------------------------------------------------------------------------------------
// Text

const dec = new TextDecoder()
export const lf = (s: string) => s.replace(/\r\n/g, '\n')
export const sha256 = (s: string | Uint8Array) => createHash('sha256').update(s).digest('hex')
/** The lines of a text whose CRLF is already LF; a final newline does not make an extra line. */
export function splitLines(text: string): string[] {
  const l = text.split('\n')
  if (l.length && l[l.length - 1] === '') l.pop()
  return l
}
/** "12", "12-20", "3,7-9" to line numbers; null when malformed. */
export function parseSpec(spec: string): number[] | null {
  if (typeof spec !== 'string' || !/^\d+(-\d+)?(,\d+(-\d+)?)*$/.test(spec)) return null
  const out: number[] = []
  for (const part of spec.split(',')) {
    const [a, b] = part.split('-').map(Number)
    if (a < 1 || (b !== undefined && b < a)) return null
    for (let n = a; n <= (b ?? a); n++) out.push(n)
  }
  return out
}
export function formatSpec(nums: Iterable<number>): string {
  const s = [...new Set(nums)].sort((a, b) => a - b)
  const parts: string[] = []
  for (let i = 0; i < s.length;) {
    let j = i
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++
    parts.push(s[i] === s[j] ? `${s[i]}` : `${s[i]}-${s[j]}`)
    i = j + 1
  }
  return parts.join(',')
}
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** A glob of routing.json and --src: `*` within a path part, `**` across parts, `?`, and `[...]`. */
export function globRe(g: string): RegExp {
  let re = ''
  for (let i = 0; i < g.length; i++) {
    const c = g[i]
    if (c === '*') {
      if (g[i + 1] === '*') { i++; if (g[i + 1] === '/') { i++; re += '(?:.*/)?' } else re += '.*' } else re += '[^/]*'
    } else if (c === '?') re += '[^/]'
    else if (c === '[') { const j = g.indexOf(']', i); re += g.slice(i, j + 1); i = j } else re += esc(c)
  }
  return new RegExp(`^${re}$`)
}

/** §7.4 and C8.3: NFC, `\\` read as `\`, backticks and `*` removed, ASCII lowercased, whitespace collapsed. */
export function normAnchor(s: string): string {
  return s.normalize('NFC').replace(/\\\\/g, '\\').replace(/[`*]/g, '').replace(/[A-Z]/g, c => c.toLowerCase()).replace(/\s+/g, ' ').trim()
}
export function hashAnchor(text: string): { len: number; sha256: string } {
  const n = normAnchor(text)
  return { len: Array.from(n).length, sha256: sha256(n) }
}
/** C4.2 test (a): Thai code points left once every stoplist string is removed, longest first. */
export function thaiLeft(s: string): number {
  let t = s.normalize('NFC')
  for (const w of THAI_STOP_SORTED) t = t.split(w).join('')
  return Array.from(t).filter(c => c >= '\u0E01' && c <= '\u0E5B').length
}
/** C4.2: an anchor that is not an identifier carries plain words: Thai (12 code points after the stoplist), a date
 * or a number with a word, or three plain words in a row (not a command). */
export function isPlainWords(anchor: string): boolean {
  const a = normAnchor(anchor)
  if (/[\u0E01-\u0E5B]/.test(a) && thaiLeft(a) >= 12) return true
  if (/\d{4}-\d{2}-\d{2}/.test(a)) return true
  if (/(?<![\p{L}\d_-])\d[\d.,]*\s\p{L}+/u.test(a)) return true
  if (!COMMANDS.includes(a.split(' ')[0]) && /(?<![\p{L}\p{N}_])\p{L}+ \p{L}+ \p{L}+(?![\p{L}\p{N}_])/u.test(a)) return true
  return false
}
/** §7.3 rule 3 prefers a defined ID (`R-27`, `G2`, `B4`, `W-03`), a section number or a number with its unit
 * (`5 MB`): such an anchor is not weak for being under 6 characters. A sole one in more than three live files
 * still fails the count rule (C4.2). */
export const isShortId = (a: string) => /^(?:[A-Z]{1,10}-\d{1,3}|[A-Z]{1,5}\d{1,3}[a-z]?|(?:security|ops|contracts|cost-truth)-\d+|§\d+[A-Z]?(?:\.\d+)?|\d[\d.,]*\s?[\p{L}%]+)$/u.test(a.trim())
const nameRe = (name: string, md: boolean) => new RegExp(`(?<![\\w-])${esc(name)}${md ? '(\\.md)?' : ''}(?![\\w-])`, 'i')
/** C13: the memory note names and retired skill names a text names (with the hyphen guards). */
export function oldNamesIn(text: string, noteNames: string[]): string[] {
  return [...noteNames.filter(n => nameRe(n, true).test(text)), ...RETIRED_SKILLS.filter(n => nameRe(n, false).test(text))]
}
/** C13: the files that may still name a memory note or a retired skill. */
export const isExceptionFile = (p: string) => p === 'docs/ADR-012-skills-and-docs-for-agents.md' || /^docs\/ADR-014-[^/]+\.md$/.test(p)
  || p === 'docs/VERSIONS.md' || p === 'docs/FEEDBACK.md' || /^docs\/(archive|review|research)\//.test(p)

const isTableRule = (l: string) => /^[\s|:-]+$/.test(l) && l.includes('|') && /-{3,}/.test(l)
const isFenceLine = (l: string) => /^\s*(`{3,}|~{3,})/.test(l)
const isHeadingLine = (l: string) => /^ {0,3}#{1,6}(\s|$)/.test(l)
const isComment = (l: string) => /^\s*<!--.*-->\s*$/.test(l)
/** True for every line of a fenced block, the fences included (C4.2). */
export function fenceMask(lines: string[]): boolean[] {
  const m = new Array(lines.length).fill(false)
  let open: string | null = null
  for (let i = 0; i < lines.length; i++) {
    const f = /^\s*(`{3,}|~{3,})/.exec(lines[i])
    if (open) {
      m[i] = true
      const c = /^\s*(`{3,}|~{3,})\s*$/.exec(lines[i])
      if (c && c[1][0] === open[0] && c[1].length >= open.length) open = null
    } else if (f) { m[i] = true; open = f[1] }
  }
  return m
}
/** Lines inside an HTML comment that spans lines. */
function commentMask(lines: string[]): boolean[] {
  const m = new Array(lines.length).fill(false)
  let open = false
  for (let i = 0; i < lines.length; i++) {
    if (open) { m[i] = true; if (lines[i].includes('-->')) open = false; continue }
    const s = lines[i].lastIndexOf('<!--')
    if (s >= 0 && lines[i].indexOf('-->', s) < 0) { m[i] = true; open = true }
  }
  return m
}
/** §7.3 rule 5: lines that need no row. */
const exemptForCoverage = (l: string) => !l.trim() || isTableRule(l) || isFenceLine(l) || /^---\s*$/.test(l) || isComment(l)

export type Block = { start: number; end: number; text: string }
/** C4.2: the blocks of a prose file. A heading line, one table row, one list item (nested items are blocks too),
 * a paragraph, a fenced block. In a plain-text file each line starting `- ` or `B<n> ` is a list item. */
export function proseBlocks(text: string, plain: boolean): Block[] {
  const L = text.split('\n')
  const out: Block[] = []
  const push = (a: number, b: number) => out.push({ start: a + 1, end: b + 1, text: L.slice(a, b + 1).join('\n') })
  const fence = (l: string) => /^\s*(`{3,}|~{3,})/.exec(l)
  const closes = (l: string, f: string) => { const c = /^\s*(`{3,}|~{3,})\s*$/.exec(l); return !!c && c[1][0] === f[0] && c[1].length >= f.length }
  const marker = plain ? /^(\s*)(?:- |B\d+ )/ : /^(\s*)(?:[-*+]|\d+[.)])(?:\s|$)/
  const heading = (l: string) => !plain && isHeadingLine(l)
  const table = (l: string) => !plain && /^\s*\|/.test(l)
  const indent = (l: string) => /^\s*/.exec(l)![0].replace(/\t/g, '    ').length
  const fenceEnd = (j: number) => { const f = fence(L[j])![1]; let k = j + 1; while (k < L.length && !closes(L[k], f)) k++; return Math.min(k, L.length - 1) }
  const itemEnd = (i: number, ind: number) => {
    let j = i + 1
    while (j < L.length && L[j].trim() && indent(L[j]) > ind) { if (fence(L[j])) j = fenceEnd(j); j++ }
    return j - 1
  }
  const nested = (from: number, to: number, ind: number) => {
    for (let k = from; k <= to; k++) {
      if (fence(L[k])) { k = fenceEnd(k); continue }
      const m = marker.exec(L[k])
      if (m && indent(m[1]) > ind) { const e = Math.min(itemEnd(k, indent(m[1])), to); push(k, e); nested(k + 1, e, indent(m[1])); k = e }
    }
  }
  let i = 0
  while (i < L.length) {
    const l = L[i]
    if (!l.trim()) { i++; continue }
    if (fence(l)) { const j = fenceEnd(i); push(i, j); i = j + 1; continue }
    if (heading(l) || table(l)) { push(i, i); i++; continue }
    const m = marker.exec(l)
    if (m) { const ind = indent(m[1]); const e = itemEnd(i, ind); push(i, e); nested(i + 1, e, ind); i = e + 1; continue }
    let j = i + 1
    while (j < L.length && L[j].trim() && !fence(L[j]) && !heading(L[j]) && !table(L[j]) && !marker.exec(L[j])) j++
    push(i, j - 1)
    i = j
  }
  return out
}

/** C5.1: find code ranges by named anchors. Line numbers are 1-based and inclusive. */
export function findRanges(text: string, specs: RangeSpec[]): { ranges: [number, number][]; errors: string[] } {
  const L = splitLines(text)
  const errors: string[] = []
  const ranges: [number, number][] = []
  specs.forEach((s, k) => {
    const label = s.name ?? `range ${k + 1}`
    const one = (re: string, what: string) => {
      const rx = new RegExp(re)
      const hits = L.flatMap((l, i) => (rx.test(l) ? [i] : []))
      if (hits.length !== 1) { errors.push(`${label}: ${what} /${re}/ matches ${hits.length} lines, not one`); return -1 }
      return hits[0]
    }
    const edge = (e: Edge, role: 'from' | 'to', from = -1): number => {
      if (e.line) return one(e.line, `${role} line`)
      if (e.after) { const i = one(e.after, `${role} after`); return i < 0 ? -1 : i + 1 }
      if (e.before) { const i = one(e.before, `${role} before`); return i < 0 ? -1 : i - 1 }
      if (e.comments_above && role === 'from') {
        const i = one(e.comments_above, 'from comments_above')
        if (i < 0) return -1
        let j = i
        while (j > 0 && /^\s*\/\//.test(L[j - 1])) j--
        if (j === i) { errors.push(`${label}: no // lines directly above /${e.comments_above}/`); return -1 }
        return j
      }
      if (e.next && role === 'to') {
        const rx = new RegExp(e.next)
        for (let j = from + 1; j < L.length; j++) if (rx.test(L[j])) return j
        errors.push(`${label}: to next /${e.next}/ finds no line after line ${from + 1}`)
        return -1
      }
      errors.push(`${label}: the ${role} edge has no rule this checker knows`)
      return -1
    }
    const a = edge(s.from, 'from')
    if (a < 0) return
    const b = edge(s.to, 'to', a)
    if (b < 0) return
    if (b < a) { errors.push(`${label}: ends at line ${b + 1}, before it starts at line ${a + 1}`); return }
    for (const re of s.must_contain ?? []) {
      const rx = new RegExp(re)
      if (!L.slice(a, b + 1).some(l => rx.test(l))) errors.push(`${label}: must_contain /${re}/ matches nothing in lines ${a + 1}-${b + 1}`)
    }
    ranges.push([a + 1, b + 1])
  })
  return { ranges, errors }
}

/** C4.1: the line numbers a fresh_exempt list names in a text. */
export function exemptLines(text: string, specs: Exempt[]): { lines: number[]; errors: string[] } {
  const L = splitLines(text)
  const fm = fenceMask(L)
  const out: number[] = []
  const errors: string[] = []
  const level = (l: string) => /^ {0,3}(#{1,6})/.exec(l)![1].length
  for (const s of specs) {
    if (s.front_matter) {
      if (L[0] === '---') { const j = L.indexOf('---', 1); if (j > 0) for (let n = 1; n <= j + 1; n++) out.push(n) }
    } else if (s.section) {
      const rx = new RegExp(s.section)
      const hits = L.flatMap((l, i) => (!fm[i] && isHeadingLine(l) && rx.test(l) ? [i] : []))
      if (hits.length !== 1) { errors.push(`section /${s.section}/ matches ${hits.length} headings, not one`); continue }
      const lv = level(L[hits[0]])
      let j = hits[0] + 1
      while (j < L.length && !(!fm[j] && isHeadingLine(L[j]) && level(L[j]) <= lv)) j++
      for (let n = hits[0] + 1; n <= j; n++) out.push(n)
    } else if (s.headings) {
      L.forEach((l, i) => { if (!fm[i] && isHeadingLine(l)) out.push(i + 1) })
    } else if (s.table_headers) {
      L.forEach((l, i) => { if (!fm[i] && i > 0 && isTableRule(l) && /^\s*\|/.test(L[i - 1])) out.push(i, i + 1) })
    } else if (s.from && s.to) {
      const f = findRanges(text, [{ name: 'fresh_exempt', from: s.from, to: s.to }])
      errors.push(...f.errors)
      for (const [a, b] of f.ranges) for (let n = a; n <= b; n++) out.push(n)
    } else errors.push(`a fresh_exempt entry this checker does not know: ${JSON.stringify(s)}`)
  }
  return { lines: [...new Set(out)].sort((a, b) => a - b), errors }
}

/** C12: outside the ranges the merged file equals develop's text, inside them it equals PRE's. */
export function rangeCheck(merged: string, develop: string, pre: string, specs: RangeSpec[]): string[] {
  const errs: string[] = []
  const find = (t: string, who: string) => {
    const f = findRanges(lf(t), specs)
    for (const e of f.errors) errs.push(`${who}: ${e}`)
    return f.ranges.slice().sort((a, b) => a[0] - b[0])
  }
  const rm = find(merged, 'merged file'), rd = find(develop, 'develop'), rp = find(pre, 'PRE')
  if (errs.length) return errs
  const [Lm, Ld, Lp] = [merged, develop, pre].map(t => splitLines(lf(t)))
  const outside = (L: string[], rs: [number, number][]) => {
    const segs: { from: number; lines: string[] }[] = []
    let s = 1
    for (const [a, b] of rs) { segs.push({ from: s, lines: L.slice(s - 1, a - 1) }); s = b + 1 }
    segs.push({ from: s, lines: L.slice(s - 1) })
    return segs
  }
  const om = outside(Lm, rm), od = outside(Ld, rd)
  om.forEach((seg, i) => {
    const want = od[i].lines
    if (seg.lines.join('\n') !== want.join('\n')) {
      let k = 0
      while (k < seg.lines.length && seg.lines[k] === want[k]) k++
      errs.push(`outside the ranges, the part from merged line ${seg.from} differs from develop's text (first at merged line ${seg.from + k})`)
    }
  })
  rm.forEach(([a, b], i) => {
    const [c, d] = rp[i]
    if (Lm.slice(a - 1, b).join('\n') !== Lp.slice(c - 1, d).join('\n')) errs.push(`inside range ${i + 1} (merged lines ${a}-${b}) the text differs from PRE's`)
  })
  return errs
}

/** C4.1: one line as the fresh test compares it. */
export function freshNorm(line: string): string {
  const inline = (s: string) => s.replace(/`/g, '').replace(/\*\*|__/g, '').replace(/(^|\s)[*_]+/g, '$1').replace(/[*_]+(?=\s|$)/g, '').replace(/\s+/g, ' ').trim()
  let s = line.normalize('NFC').trim()
  if (s.startsWith('|')) return s.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map(c => inline(c.trim())).join('|')
  for (let prev = ''; prev !== s;) { prev = s; s = s.replace(/^#+\s*/, '').replace(/^>\s*/, '').replace(/^([-*+]|\d+[.)])\s+/, '').trim() }
  return inline(s)
}
const cps = (s: string) => Array.from(s).length

// ---------------------------------------------------------------------------------------------------------------
// ids (§7.4 as changed by C1 and C13)

const FINDING = /\b(?:R-\d+|[A-F]-\d+|(?:SERVER|SETTINGS|FRONTEND|OPS)-\d+|(?:security|ops|contracts|cost-truth)-\d+|CR-\d+)\b/g
const HASH = /\b(?=[0-9a-f]*[a-f])(?=[0-9a-f]*\d)[0-9a-f]{7,40}\b/g
const DEFINED = /\b(?:W-\d+|G2|D1|E4|F[1-3]|H3|I8)\b/g
const SECTION = /§\d+[A-Z]?(?:\.\d+)?/g
/** The tokens of one old line that its rows' targets must carry. A memory note name and a retired skill name are
 * never collected (C13). */
export function collectTokens(path: string, line: string, noteNames: string[] = []): string[] {
  const out = new Set<string>()
  const add = (t: string) => { if (t.trim() && !oldNamesIn(t, noteNames).length) out.add(t) }
  for (const m of line.matchAll(FINDING)) add(m[0])
  for (const m of line.matchAll(HASH)) add(m[0])
  for (const m of line.matchAll(DEFINED)) add(m[0])
  if (/^docs\/gaps\//.test(path)) for (const m of line.matchAll(/\bP\d+\b/g)) add(m[0])
  for (const m of line.matchAll(SECTION)) add(m[0])
  if (path === 'docs/ROADMAP.md' || /ROADMAP/.test(line)) for (const m of line.matchAll(/\b[0-3]\.\d\b/g)) add(m[0])
  for (const m of line.matchAll(/"([^"\n]*[\u0E01-\u0E5B][^"\n]*)"|“([^”\n]*[\u0E01-\u0E5B][^”\n]*)”/g)) add(m[1] ?? m[2])
  for (const m of line.matchAll(/`([^`\n]+)`/g)) {
    const t = m[1].trim()
    if (/[/\\]/.test(t) || /\.[A-Za-z0-9]{1,6}$/.test(t) || new RegExp(`^(?:${COMMANDS.join('|')}|&)\\s`).test(t)) add(t)
  }
  return [...out]
}

// ---------------------------------------------------------------------------------------------------------------
// git

const gitEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))) as Record<string, string>
export function git(root: string, args: string[], input?: string): { ok: boolean; out: string; err: string } {
  try {
    const r = Bun.spawnSync(['git', '-c', 'core.quotepath=false', ...args], {
      cwd: root, env: gitEnv(), stdin: input === undefined ? 'ignore' : new TextEncoder().encode(input), stdout: 'pipe', stderr: 'pipe',
    })
    return { ok: r.exitCode === 0, out: dec.decode(r.stdout ?? new Uint8Array()), err: dec.decode(r.stderr ?? new Uint8Array()) }
  } catch (e) { return { ok: false, out: '', err: String(e) } }
}
const isHash = (c: string) => /^[0-9a-f]{7,40}$/.test(c)
const blobs = new Map<string, string | null>()
const trees = new Map<string, string[] | null>()
const bkey = (root: string, c: string, p: string) => `${root}\u0000${c}\u0000${p}`
export function revParse(root: string, ref: string): string | null {
  const r = git(root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])
  return r.ok ? r.out.trim() : null
}
export const hasCommit = (root: string, c: string) => !!c && git(root, ['cat-file', '-e', `${c}^{commit}`]).ok
/** Read many `commit:path` blobs with one `git cat-file --batch`; texts are cached with CRLF turned to LF. */
export function readBlobs(root: string, specs: Array<[string, string]>): void {
  const todo = [...new Map(specs.filter(([c, p]) => isHash(c) && !blobs.has(bkey(root, c, p))).map(s => [`${s[0]}:${s[1]}`, s])).values()]
  if (!todo.length) return
  let out: Uint8Array = new Uint8Array()
  try {
    const r = Bun.spawnSync(['git', 'cat-file', '--batch'], { cwd: root, env: gitEnv(), stdin: new TextEncoder().encode(todo.map(([c, p]) => `${c}:${p}\n`).join('')), stdout: 'pipe', stderr: 'pipe' })
    if (r.exitCode === 0 && r.stdout) out = r.stdout
  } catch {}
  let pos = 0
  for (const [c, p] of todo) {
    let text: string | null = null
    const nl = out.indexOf(10, pos)
    if (nl >= 0) {
      const m = /^[0-9a-f]{40,64} (\w+) (\d+)$/.exec(dec.decode(out.subarray(pos, nl)))
      if (m) {
        const size = Number(m[2])
        if (m[1] === 'blob') text = lf(dec.decode(out.subarray(nl + 1, nl + 1 + size)))
        pos = nl + 1 + size + 1
      } else pos = nl + 1
    }
    blobs.set(bkey(root, c, p), text)
  }
}
/** The text of a path at a commit, CRLF turned to LF; null when the path is not there. */
export function show(root: string, commit: string, path: string): string | null {
  const c = isHash(commit) ? commit : revParse(root, commit)
  if (!c) return null
  readBlobs(root, [[c, path]])
  return blobs.get(bkey(root, c, path)) ?? null
}
export function lsTree(root: string, commit: string): string[] | null {
  const c = isHash(commit) ? commit : revParse(root, commit)
  if (!c) return null
  const k = `${root}\u0000${c}`
  if (!trees.has(k)) {
    const r = git(root, ['ls-tree', '-r', '-z', '--name-only', c])
    trees.set(k, r.ok ? r.out.split('\0').filter(Boolean) : null)
  }
  return trees.get(k)!
}

// ---------------------------------------------------------------------------------------------------------------
// The ledger's files and the run context

// memoryDir: where the OLD notes are read (--memory-dir, else the live folder). liveMemoryDir: the live folder,
// where a NEW memory file is read once no staging folder exists (C8.2), also in a run given --memory-dir.
export type Ctx = {
  root: string; ledger: string; memoryDir: string | null; memoryDirGiven: boolean; liveMemoryDir: string | null; staging: string | null
  state: State; stateGiven: boolean; noSkip: boolean; verbose: boolean; src: string[]; dest: string[]; pre: string | null; refs: string[]
}
export const ledgerFile = (ctx: Ctx, name: string) => join(ctx.ledger, name)
function readJson(file: string): any {
  if (!existsSync(file)) return undefined
  return JSON.parse(readFileSync(file, 'utf8'))
}
const writeJson = (file: string, v: unknown) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, `${JSON.stringify(v, null, 2)}\n`) }
export function emptyBase(commit: string): Base {
  return { commit, rebased: {}, added: {}, deleted: {}, evidence_at: {}, state: 'open', ids_live: false, memory: {}, staging: {} }
}
export function loadBase(ctx: Ctx): Base {
  const b = readJson(ledgerFile(ctx, 'base.json'))
  if (!b) throw new Error(`no base.json in ${ctx.ledger}`)
  return { ...emptyBase(b.commit), ...b }
}
const writeBase = (ctx: Ctx, b: Base) => writeJson(ledgerFile(ctx, 'base.json'), {
  commit: b.commit, rebased: b.rebased, added: b.added, deleted: b.deleted, evidence_at: b.evidence_at, state: b.state, ids_live: b.ids_live, memory: b.memory, staging: b.staging,
})
export function loadRouting(ctx: Ctx): Route[] {
  const r = readJson(ledgerFile(ctx, 'routing.json'))
  if (!r) throw new Error(`no routing.json in ${ctx.ledger}`)
  return Array.isArray(r) ? r : r.entries
}
export function loadScope(ctx: Ctx): ScopeEntry[] | null {
  const s = readJson(ledgerFile(ctx, 'scope.json'))
  return s ? (Array.isArray(s) ? s : s.entries) : null
}
export function loadRows(ctx: Ctx): { rows: Row[]; errors: string[] } {
  const dir = ledgerFile(ctx, 'rows')
  const rows: Row[] = []
  const errors: string[] = []
  if (!existsSync(dir)) return { rows, errors }
  for (const file of readdirSync(dir).filter(f => f.endsWith('.jsonl')).sort()) {
    lf(readFileSync(join(dir, file), 'utf8')).split('\n').forEach((line, i) => {
      if (!line.trim()) return
      try {
        const row = JSON.parse(line)
        if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('not an object')
        rows.push({ ...row, _file: file, _line: i + 1 })
      } catch (e) { errors.push(`rows/${file}:${i + 1}: not a JSON object (${(e as Error).message})`) }
    })
  }
  return { rows, errors }
}

/** The live memory folder of this checkout's main repository (auto memory keys it by the main checkout's path). */
export function defaultMemoryDir(root: string): string | null {
  const r = git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir'])
  if (!r.ok) return null
  const main = dirname(r.out.trim().replace(/[\\/]+$/, ''))
  return join(homedir(), '.claude', 'projects', main.replace(/[^A-Za-z0-9]/g, '-'), 'memory')
}
export function makeCtx(o: Partial<Ctx> = {}): Ctx {
  const root = o.root ?? REPO_ROOT
  const ledger = o.ledger ?? join(root, LEDGER_REL)
  let state = o.state
  if (!state) { try { state = loadBase({ ledger } as Ctx).state } catch { state = 'open' } }
  const live = o.liveMemoryDir !== undefined ? o.liveMemoryDir : defaultMemoryDir(root)
  return {
    root, ledger, memoryDir: o.memoryDir !== undefined ? o.memoryDir : live, memoryDirGiven: o.memoryDirGiven ?? false, liveMemoryDir: live,
    staging: o.staging ?? null, state: state!, stateGiven: o.stateGiven ?? !!o.state, noSkip: o.noSkip ?? false, verbose: o.verbose ?? false,
    src: o.src ?? [], dest: o.dest ?? [], pre: o.pre ?? null, refs: o.refs ?? ['develop', 'origin/develop'],
  }
}
const memDir = (ctx: Ctx) => (ctx.memoryDir && existsSync(ctx.memoryDir) ? ctx.memoryDir : null)
const memNames = (dir: string) => readdirSync(dir).filter(n => n.endsWith('.md') && statSync(join(dir, n)).isFile()).sort()
/** C8.2: where a new `memory:` target is read from. */
export function stagingDir(ctx: Ctx): string | null {
  if (ctx.staging) return existsSync(ctx.staging) ? ctx.staging : null
  const d = join(ctx.root, STAGING_REL)
  if (existsSync(d)) return d
  return ctx.liveMemoryDir && existsSync(ctx.liveMemoryDir) ? ctx.liveMemoryDir : null
}
/** C12: the commit whose text of a path is its old text. */
export function oldCommit(base: Base, path: string): string {
  return base.evidence_at?.[path] || base.added?.[path] || base.rebased?.[path] || base.commit
}
const srcMatch = (ctx: Ctx, p: string) => !ctx.src.length || ctx.src.some(s => (s.includes('*') ? globRe(s).test(p) : s === p))

// ---------------------------------------------------------------------------------------------------------------
// --make-scope (C5.1), --pin-evidence and --init-memory

const stemOf = (p: string) => { const s = p.lastIndexOf('/'); const name = p.slice(s + 1); const d = name.lastIndexOf('.'); return d > 0 ? p.slice(0, s + 1) + name.slice(0, d) : p }
/** C5.1 short names: existing ones stay as they are; each new one is the shortest unique trailing run of its
 * candidate, or the whole candidate. */
export function computeShorts(paths: string[], existing: Map<string, string>): { shorts: Map<string, string>; errors: string[] } {
  const shorts = new Map<string, string>()
  const errors: string[] = []
  const repo = paths.filter(p => !p.startsWith('memory:'))
  const stems = new Map<string, number>()
  for (const p of repo) stems.set(stemOf(p), (stems.get(stemOf(p)) ?? 0) + 1)
  const cand = new Map(repo.map(p => [p, (stems.get(stemOf(p))! > 1 ? p : stemOf(p)).split('/')]))
  const taken = new Set<string>()
  for (const p of paths) if (existing.has(p)) { shorts.set(p, existing.get(p)!); taken.add(existing.get(p)!) }
  for (const p of repo) {
    if (shorts.has(p)) continue
    const parts = cand.get(p)!
    let pick: string | null = null
    for (let k = 1; k <= parts.length && !pick; k++) {
      const run = parts.slice(-k).join('/')
      const clash = repo.some(q => q !== p && cand.get(q)!.length >= k && cand.get(q)!.slice(-k).join('/') === run)
      if (!clash && !taken.has(run)) pick = run
    }
    if (!pick && !taken.has(parts.join('/'))) pick = parts.join('/')
    if (!pick) { errors.push(`${p}: no free short name; write "short" into its routing entry`); continue }
    shorts.set(p, pick)
    taken.add(pick)
  }
  for (const p of paths) if (p.startsWith('memory:') && !shorts.has(p)) shorts.set(p, `mem:${p.slice(7).replace(/\.md$/, '')}`)
  const seen = new Map<string, string>()
  for (const [p, s] of shorts) { if (seen.has(s)) errors.push(`short ${s} is used by ${seen.get(s)} and ${p}`); else seen.set(s, p) }
  return { shorts, errors }
}

export function makeScope(ctx: Ctx): { errors: string[]; notes: string[]; scope: ScopeEntry[]; evidence: Row[] } {
  const errors: string[] = []
  const notes: string[] = []
  const base = loadBase(ctx)
  const routes = loadRouting(ctx)
  const oldShorts = new Map((loadScope(ctx) ?? []).map(e => [e.path, e.short]))
  const full = lsTree(ctx.root, base.commit)
  if (!full) return { errors: [`no git history holding the base commit ${base.commit}`], notes, scope: [], evidence: [] }
  type Cand = { path: string; source: ScopeEntry['source']; commit: string | null; pending?: string }
  const cands = new Map<string, Cand>()
  for (const p of full.filter(p => SCOPE_FILTER.test(p))) cands.set(p, { path: p, source: 'base', commit: base.commit })
  for (const [p, c] of Object.entries(base.added ?? {})) {
    if (!lsTree(ctx.root, c)?.includes(p)) errors.push(`base.json added: ${p} is not in the tree of ${c}`)
    else cands.set(p, { path: p, source: 'added', commit: c })
  }
  for (const [p, c] of Object.entries(base.evidence_at ?? {})) {
    if (!c) cands.set(p, { path: p, source: 'evidence_at', commit: null, pending: 'evidence_at is not pinned: run --pin-evidence <the last commit of step O-0>' })
    else if (!lsTree(ctx.root, c)?.includes(p)) errors.push(`base.json evidence_at: ${p} is not in the tree of ${c}`)
    else cands.set(p, { path: p, source: 'evidence_at', commit: c })
  }
  const baseMem = Object.keys(base.memory ?? {})
  const dir = memDir(ctx)
  const memList = baseMem.length ? baseMem : dir ? memNames(dir) : []
  if (!baseMem.length && !dir) notes.push('no memory folder and base.json memory is empty: no memory entries')
  for (const n of memList) cands.set(`memory:${n}`, { path: `memory:${n}`, source: 'memory', commit: null })

  const exact = new Map<string, Route[]>()
  const patterns: Route[] = []
  const extras: { path: string; route: Route; commit: string }[] = []
  for (const r of routes) {
    const label = r.path ?? r.pattern ?? JSON.stringify(r)
    if (!FILE_FATES.has(r.fate)) errors.push(`routing ${label}: fate "${r.fate}" is not one of ${[...FILE_FATES].join(', ')}`)
    if (!!r.path === !!r.pattern) { errors.push(`routing ${label}: give exactly one of path and pattern`); continue }
    if (r.pattern) { patterns.push(r); continue }
    if (r.fate === 'out-of-scope' || (r.ranges && !SCOPE_FILTER.test(r.path!))) {
      const c = oldCommit(base, r.path!)
      if (!lsTree(ctx.root, c)?.includes(r.path!)) errors.push(`routing ${r.path}: matches nothing (not in the tree of ${c})`)
      else extras.push({ path: r.path!, route: r, commit: c })
    } else exact.set(r.path!, [...(exact.get(r.path!) ?? []), r])
  }
  for (const [p, rs] of exact) {
    if (rs.length > 1) errors.push(`routing ${p}: ${rs.length} entries`)
    const c = cands.get(p)
    if (!c) errors.push(`routing ${p}: matches nothing (not a listed path, an added or evidence_at path, or a memory note)`)
    else if ((rs[0].source === 'evidence_at') !== (c.source === 'evidence_at')) errors.push(`routing ${p}: "source": "evidence_at" must match base.json evidence_at`)
  }
  const assigned: { cand: Cand; route: Route }[] = []
  const used = new Set<Route>()
  for (const c of cands.values()) {
    let r = exact.get(c.path)?.[0]
    if (!r) {
      const ms = patterns.filter(p => globRe(p.pattern!).test(c.path))
      if (ms.length > 1) { errors.push(`${c.path}: matched by ${ms.length} patterns (${ms.map(m => m.pattern).join(', ')})`); continue }
      r = ms[0]
    }
    if (!r) { errors.push(`${c.path}: no routing entry`); continue }
    used.add(r)
    assigned.push({ cand: c, route: r })
  }
  for (const p of patterns) if (!used.has(p)) errors.push(`routing pattern ${p.pattern}: matches nothing`)

  readBlobs(ctx.root, [...assigned.filter(a => a.cand.commit).map(a => [a.cand.commit!, a.cand.path] as [string, string]), ...extras.map(x => [x.commit, x.path] as [string, string])])
  const build = (path: string, route: Route, source: ScopeEntry['source'], commit: string | null, pending?: string): ScopeEntry => {
    const e: ScopeEntry = {
      path, short: '', fate: route.fate, agent: route.agent, new: route.new ?? [], source, commit, line_count: null, lines: null,
      fresh: route.fresh !== false, fresh_limit: route.fresh_limit ?? (route.fate === 'record' || /^docs\/ADR-\d{3}/.test(path) ? 0.4 : 0.3),
    }
    if (route.ranges) e.ranges = route.ranges
    if (route.moved_to) e.moved_to = route.moved_to
    if (route.reason) e.reason = route.reason
    if (pending) { e.pending = pending; errors.push(`${path}: ${pending}`); return e }
    if (route.fate === 'out-of-scope') return e
    let text: string | null
    if (source === 'memory') {
      const name = path.slice(7)
      text = dir && existsSync(join(dir, name)) ? lf(readFileSync(join(dir, name), 'utf8')) : null
      if (text === null && base.memory?.[name]) { e.line_count = base.memory[name].lines; e.lines = e.line_count ? `1-${e.line_count}` : ''; return e }
    } else text = show(ctx.root, commit!, path)
    if (text === null) { e.pending = 'missing'; errors.push(`${path}: cannot be read at ${commit ?? 'the memory folder'}`); return e }
    const n = splitLines(text).length
    e.line_count = n
    if (route.ranges) {
      const f = findRanges(text, route.ranges)
      for (const x of f.errors) errors.push(`${path} at ${commit}: ${x}`)
      e.range_lines = f.ranges
      e.lines = formatSpec(f.ranges.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)))
    } else e.lines = n ? `1-${n}` : ''
    if (route.fresh_exempt) {
      const x = exemptLines(text, route.fresh_exempt)
      for (const m of x.errors) errors.push(`${path} fresh_exempt: ${m}`)
      e.fresh_exempt = formatSpec(x.lines)
    }
    return e
  }
  const scope = [
    ...assigned.map(({ cand, route }) => build(cand.path, route, cand.source, cand.commit, cand.pending)),
    ...extras.map(x => build(x.path, x.route, 'outside-filter', x.commit)),
  ].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  const forced = new Map(oldShorts)
  for (const { cand, route } of assigned) if (route.short && !forced.has(cand.path)) forced.set(cand.path, route.short)
  for (const x of extras) if (x.route.short && !forced.has(x.path)) forced.set(x.path, x.route.short)
  const sh = computeShorts(scope.map(e => e.path), forced)
  errors.push(...sh.errors)
  for (const e of scope) e.short = sh.shorts.get(e.path) ?? ''
  const evidence: Row[] = scope.filter(e => e.fate === 'evidence' && !e.pending && e.lines).map(e => ({
    id: `O:${e.short}#1`, old: e.path, lines: e.lines!, kind: 'history', fate: 'evidence',
    text: 'Evidence of the docs rework: its body is kept; a record header may be added (D2, C5.2)', keep: false,
  }))
  return { errors, notes, scope, evidence }
}
export function writeScope(ctx: Ctx, scope: ScopeEntry[], evidence: Row[]): void {
  const base = loadBase(ctx)
  writeJson(ledgerFile(ctx, 'scope.json'), {
    _about: 'Generated by `bun scripts/docs/ledger.ts --make-scope` from routing.json, git and base.json. Do not edit; a short, once written, never changes (C5.1).',
    base: base.commit, entries: scope.map(e => Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined))),
  })
  mkdirSync(ledgerFile(ctx, 'rows'), { recursive: true })
  writeFileSync(join(ledgerFile(ctx, 'rows'), 'O-evidence.jsonl'), evidence.map(r => JSON.stringify(r)).join('\n') + (evidence.length ? '\n' : ''))
}
/** Sets base.json evidence_at of every routing entry with "source": "evidence_at" to one commit (C5.2). */
export function pinEvidence(ctx: Ctx, commit: string): string[] {
  const full = revParse(ctx.root, commit)
  if (!full) return [`${commit}: no such commit`]
  const base = loadBase(ctx)
  const paths = loadRouting(ctx).filter(r => r.source === 'evidence_at' && r.path).map(r => r.path!)
  const tree = lsTree(ctx.root, full) ?? []
  const missing = paths.filter(p => !tree.includes(p))
  if (missing.length) return missing.map(p => `${p} is not in the tree of ${full}: pin the commit that holds all ${paths.length}`)
  base.evidence_at = Object.fromEntries(paths.map(p => [p, full]))
  writeBase(ctx, base)
  return []
}
/** Writes base.json memory (sha256 of the bytes, line count) from the memory folder, once. No body is printed. */
export function initMemory(ctx: Ctx): { errors: string[]; count: number } {
  const base = loadBase(ctx)
  if (Object.keys(base.memory ?? {}).length) return { errors: ['base.json memory is already set; it changes only by re-extraction (C12)'], count: 0 }
  const dir = memDir(ctx)
  if (!dir) return { errors: [`no memory folder at ${ctx.memoryDir}`], count: 0 }
  base.memory = Object.fromEntries(memNames(dir).map(n => {
    const bytes = readFileSync(join(dir, n))
    return [n, { sha256: sha256(bytes), lines: splitLines(lf(dec.decode(bytes))).length }]
  }))
  writeBase(ctx, base)
  return { errors: [], count: Object.keys(base.memory).length }
}

// ---------------------------------------------------------------------------------------------------------------
// The run: what every part shares

type Target = { path: string; exists: boolean; prose: boolean; skipped?: string; blocks: (Block & { norm: string })[]; whole: string }
type Env = {
  ctx: Ctx; base: Base; scope: ScopeEntry[]; smap: Map<string, ScopeEntry>; rows: Row[]; rowErrors: string[]; byId: Map<string, Row>
  byOld: Map<string, Row[]>; hasBase: boolean; noteNames: string[]; targets: Map<string, Target>; live: Map<string, string> | null
}
function loadEnv(ctx: Ctx): Env {
  const base = loadBase(ctx)
  const scope = loadScope(ctx) ?? []
  const { rows, errors } = loadRows(ctx)
  const byOld = new Map<string, Row[]>()
  for (const r of rows) byOld.set(r.old, [...(byOld.get(r.old) ?? []), r])
  const env: Env = {
    ctx, base, scope, smap: new Map(scope.map(e => [e.path, e])), rows, rowErrors: errors, byId: new Map(rows.map(r => [r.id, r])), byOld,
    hasBase: hasCommit(ctx.root, base.commit), noteNames: Object.keys(base.memory ?? {}).filter(n => n !== 'MEMORY.md').map(n => n.replace(/\.md$/, '')),
    targets: new Map(), live: null,
  }
  if (!loadScope(ctx)) env.rowErrors.push('no scope.json: run --make-scope')
  if (env.hasBase) {
    const specs: [string, string][] = []
    for (const e of scope) if (!e.path.startsWith('memory:') && !e.pending && e.fate !== 'out-of-scope') specs.push([oldCommit(base, e.path), e.path])
    readBlobs(ctx.root, specs.filter(([c]) => isHash(c)))
  }
  return env
}
const result = (part: string): PartResult => ({ part, status: 'pass', errors: [], warnings: [], notes: [], skips: [] })
function oldText(env: Env, e: ScopeEntry): string | null {
  if (e.path.startsWith('memory:')) {
    const d = memDir(env.ctx)
    const f = d && join(d, e.path.slice(7))
    return f && existsSync(f) ? lf(readFileSync(f, 'utf8')) : null
  }
  return show(env.ctx.root, oldCommit(env.base, e.path), e.path)
}
function rowSelected(env: Env, r: Row): boolean {
  const { ctx } = env
  if (ctx.state === 'landed' && r.keep !== true) return false
  if (ctx.src.length && !srcMatch(ctx, r.old)) return false
  if (ctx.dest.length && !(r.new ?? []).some(t => ctx.dest.includes(t))) return false
  return true
}
function target(env: Env, t: string): Target {
  if (env.targets.has(t)) return env.targets.get(t)!
  const info: Target = { path: t, exists: false, prose: /\.(md|txt)$/i.test(t) || t.startsWith('memory:'), blocks: [], whole: '' }
  let file: string | null
  if (t.startsWith('memory:')) {
    const d = stagingDir(env.ctx)
    if (!d) info.skipped = 'no staging folder and no memory folder here'
    file = d && join(d, t.slice(7))
  } else file = join(env.ctx.root, t)
  if (file && existsSync(file) && statSync(file).isFile()) {
    info.exists = true
    const text = lf(readFileSync(file, 'utf8'))
    info.whole = normAnchor(text)
    if (info.prose) info.blocks = proseBlocks(text, /\.txt$/i.test(t)).map(b => ({ ...b, norm: normAnchor(b.text) }))
    else {
      const e = env.smap.get(t)
      if (e?.ranges) {
        const f = findRanges(text, e.ranges)
        const L = splitLines(text)
        info.blocks = f.ranges.map(([a, b]) => { const s = L.slice(a - 1, b).join('\n'); return { start: a, end: b, text: s, norm: normAnchor(s) } })
        if (f.errors.length) info.skipped = `its ranges are not found in the working file: ${f.errors.join('; ')}`
      } else info.blocks = [{ start: 1, end: splitLines(text).length, text, norm: info.whole }]
    }
  }
  env.targets.set(t, info)
  return info
}
/** docs.test change 1's live set: the documents a session or the bot reads. */
export function liveSet(root: string): string[] {
  const out = new Set<string>()
  const walk = (rel: string, keep: (p: string) => boolean) => {
    const abs = join(root, rel)
    if (!existsSync(abs)) return
    for (const n of readdirSync(abs)) {
      const p = `${rel}/${n}`
      if (statSync(join(root, p)).isDirectory()) walk(p, keep)
      else if (keep(p)) out.add(p)
    }
  }
  const md = (p: string) => p.endsWith('.md')
  walk('docs', p => md(p) && !/^docs\/(archive|review|research)\//.test(p))
  walk('.claude/skills', md)
  walk('.claude/output-styles', () => true)
  walk('worker-kit', md)
  for (const p of ['README.md', '.claude/hooks/session-start.txt', 'settings-app/CLAUDE.md', 'settings-app/web/CLAUDE.md', 'tests/CLAUDE.md', 'bot/CLAUDE.md', 'bot/.claude/progress-record.md']) {
    if (existsSync(join(root, p))) out.add(p)
  }
  return [...out].sort()
}
function liveCount(env: Env, anchor: string): number {
  if (!env.live) env.live = new Map(liveSet(env.ctx.root).map(p => [p, normAnchor(lf(readFileSync(join(env.ctx.root, p), 'utf8')))]))
  let n = 0
  for (const t of env.live.values()) if (t.includes(anchor)) n++
  return n
}
const windowHashes = new Map<string, Set<string>>()
function hasWindow(norm: string, len: number, hash: string): boolean {
  const k = `${len}\u0000${norm}`
  if (!windowHashes.has(k)) {
    const cs = Array.from(norm)
    const set = new Set<string>()
    for (let i = 0; i + len <= cs.length; i++) set.add(sha256(cs.slice(i, i + len).join('')))
    windowHashes.set(k, set)
  }
  return windowHashes.get(k)!.has(hash)
}

// ---------------------------------------------------------------------------------------------------------------
// Parts

function partFields(env: Env): PartResult {
  const r = result('fields')
  r.errors.push(...env.rowErrors)
  const seen = new Map<string, Row>()
  for (const row of env.rows) {
    if (typeof row.id !== 'string') continue
    const other = seen.get(row.id)
    if (other && (rowSelected(env, row) || rowSelected(env, other))) r.errors.push(`${row.id}: the id is used twice (rows/${other._file}:${other._line} and rows/${row._file}:${row._line})`)
    else seen.set(row.id, row)
  }
  const itemKeys = new Map<string, Row>()
  for (const row of env.rows.filter(x => rowSelected(env, x))) {
    const err = (m: string) => r.errors.push(`${row.id ?? '(no id)'} (rows/${row._file}:${row._line}): ${m}`)
    for (const f of ['id', 'old', 'lines', 'kind', 'fate', 'text'] as const) if (typeof row[f] !== 'string') err(`no "${f}"`)
    if (typeof row.id !== 'string' || typeof row.old !== 'string' || typeof row.fate !== 'string') continue
    if (!KINDS.has(row.kind)) err(`kind "${row.kind}" is not one of ${[...KINDS].join(', ')}`)
    if (!ROW_FATES.has(row.fate)) err(`fate "${row.fate}" is not one of ${[...ROW_FATES].join(', ')}`)
    const m = /^([A-Z][A-Z0-9]*):(.+)#(\d+)$/.exec(row.id)
    const prefix = (row._file ?? '').split('-')[0].replace(/\.jsonl$/, '')
    const entry = env.smap.get(row.old)
    if (!m) err('the id is not <agent>:<short>#<n> (C5.3)')
    else {
      if (m[1] !== prefix) err(`the id's agent ${m[1]} does not match its rows file ${row._file} (${prefix}:)`)
      if (entry && m[2] !== entry.short) err(`the id's short "${m[2]}" is not the short of ${row.old} in scope.json ("${entry.short}")`)
    }
    if (!entry) err(`old ${row.old} is not in scope.json`)
    else if (entry.fate === 'out-of-scope') err(`old ${row.old} is out of scope: it takes no rows`)
    if (typeof row.lines === 'string' && !parseSpec(row.lines)) err(`lines "${row.lines}" is not like "12", "12-20" or "3,7-9"`)
    if (row.keep !== undefined && typeof row.keep !== 'boolean') err('keep is not true or false')
    const anchors = row.anchors ?? []
    if (row.anchors !== undefined && (!Array.isArray(row.anchors) || row.anchors.some(a => typeof a !== 'string' || !a.trim()))) err('anchors is not a list of non-empty strings')
    if (NEEDS_NEW.has(row.fate)) {
      if (!Array.isArray(row.new) || !row.new.length || row.new.some(t => typeof t !== 'string' || !t)) err(`fate ${row.fate} needs "new", a list of target paths`)
      else if (row.new.includes('?')) {
        if (env.ctx.state === 'open') r.warnings.push(`${row.id}: "new" is ["?"]: the orchestrator routes it before W1`)
        else err('"new" still holds "?"')
      }
    }
    if (LIVE.has(row.fate) && !anchors.length) err(`fate ${row.fate} needs at least one anchor`)
    for (const a of anchors) {
      const n = normAnchor(a)
      if (cps(n) < 6 && !isShortId(a)) err(`anchor "${a}" is weak: under 6 characters`)
      else if (WEAK_WORDS.has(n)) err(`anchor "${a}" is weak: a stoplist word`)
    }
    // C4.2 applies to a row with a prose target (or one not routed yet); a row whose every target is code or data
    // (the entries of .claude/settings.json) needs only its identifier.
    const proseTarget = (row.new ?? []).some(t => t === '?' || t.startsWith('memory:') || /\.(md|txt)$/i.test(t))
    if ((row.fate === 'carried' || row.fate === 'merged') && ['rule', 'decision', 'fact', 'status'].includes(row.kind) && proseTarget) {
      if (anchors.length < 2) err(`a ${row.fate} ${row.kind} row needs two anchors, one of them not an identifier (C4.2)`)
      else if (!anchors.some(isPlainWords)) err(`every anchor is an identifier; add one with plain words beside it (C4.2): ${anchors.map(a => `"${a}"`).join(', ')}`)
    }
    if ((row.fate === 'carried' || row.fate === 'merged') && ['owner-quote', 'rule', 'decision'].includes(row.kind) && row.keep !== true) err(`a ${row.fate} ${row.kind} row is pinned after landing: keep must be true (§7.2)`)
    const named = [...new Set(anchors.flatMap(a => oldNamesIn(normAnchor(a), env.noteNames)))]
    if (named.length && !(row.new ?? []).every(isExceptionFile)) err(`an anchor names ${named.join(', ')}, allowed only when every target is ADR-012, ADR-014, VERSIONS, FEEDBACK or a record folder (C13)`)
    if (row.fate === 'stale') {
      if (typeof row.evidence !== 'string' || !row.evidence.trim()) err('a stale row needs "evidence"')
      if (row.kind === 'owner-quote') err('an owner-quote row is never stale: the owner\'s words are carried (§7.2)')
    }
    if (row.fate === 'duplicate') {
      const to = row.same_as && env.byId.get(row.same_as)
      if (!row.same_as) err('a duplicate row needs "same_as"')
      else if (!to) err(`same_as ${row.same_as} is not a row`)
      else if (to.fate !== 'carried' && to.fate !== 'merged') err(`same_as ${row.same_as} is ${to.fate}, not carried or merged (C4.3)`)
      else if (to.old === row.old && parseSpec(to.lines) && parseSpec(row.lines) && parseSpec(to.lines)!.some(n => parseSpec(row.lines)!.includes(n))) err(`same_as ${row.same_as} covers some of the same lines of the same file (C4.3)`)
    }
    if (row.fate === 'pc-only') {
      if (anchors.length) err('a pc-only row keeps its anchors as hashes only: no plain "anchors" (C8.3)')
      if (!Array.isArray(row.anchors_sha256) || !row.anchors_sha256.length || row.anchors_sha256.some(h => !Number.isInteger(h?.len) || h.len < 1 || !/^[0-9a-f]{64}$/.test(h?.sha256 ?? ''))) err('a pc-only row needs "anchors_sha256": [{"len", "sha256"}] made with --hash-anchor')
      if (row.keep === true) err('a pc-only row is never keep: true')
      if ((row.new ?? []).some(t => !t.startsWith('memory:'))) err('a pc-only row lands only in memory: targets')
    }
    if (row.fate === 'unchanged') {
      if (row.kind !== 'code') err('an unchanged row has kind "code"')
      if (!/^[0-9a-f]{64}$/.test(row.sha256 ?? '')) err('an unchanged row needs "sha256" from --hash-unchanged')
      if (row.keep === true) err('an unchanged row is keep: false')
    }
    if (row.item !== undefined) {
      const it = row.item
      if (!it || !['W', 'GAP', 'N', 'T', 'PC'].includes(it.family)) err('item.family is not W, GAP, N, T or PC (C1.1)')
      if (!/^[a-z0-9][a-z0-9-]*$/.test(it?.key ?? '')) err('item.key is not a lowercase slug')
      if (typeof it?.title !== 'string' || !it.title.trim()) err('item.title is missing')
      if (!['open', 'closed'].includes(it?.status)) err('item.status is not open or closed')
      if (it?.family === 'GAP' && !GAP_AREAS.includes(it.area)) err(`item.area is not one of ${GAP_AREAS.join(', ')}`)
      const k = `${m?.[1]}\u0000${it?.key}`
      if (itemKeys.has(k)) err(`item.key ${it.key} is used twice by ${m?.[1]} (also ${itemKeys.get(k)!.id})`)
      else itemKeys.set(k, row)
    }
  }
  return done(r)
}

function partAnchors(env: Env): PartResult {
  const r = result('anchors')
  const { ctx } = env
  const counts = ctx.state !== 'landed' && !ctx.memoryDirGiven
  const fates = new Set(['carried', 'merged', 'pc-only', ...(ctx.memoryDirGiven || ctx.state === 'landed' ? [] : ['snapshot'])])
  const grouped: { row: Row; cands: string[]; anchors: string[] }[] = []
  for (const row of env.rows.filter(x => fates.has(x.fate) && rowSelected(env, x))) {
    const news = (row.new ?? []).filter(t => t !== '?')
    if ((row.new ?? []).includes('?')) { r.errors.push(`${row.id}: not routed yet ("new" holds "?")`); continue }
    if (!news.length) continue
    const infos = news.map(t => target(env, t))
    if (infos.every(i => i.skipped && !i.exists)) { r.skips.push(`${row.id}: ${infos[0].skipped}`); continue }
    for (const i of infos) if (i.exists && i.skipped) r.errors.push(`${row.id}: target ${i.path}: ${i.skipped}`)
    const absent = infos.filter(i => !i.exists && !i.skipped)
    const hasProse = infos.some(i => i.prose)
    const pool = infos.filter(i => i.exists && (!hasProse || i.prose))
    const hashed = row.fate === 'pc-only'
    const plain = (row.anchors ?? []).map(normAnchor)
    const hs = row.anchors_sha256 ?? []
    const holds = (b: { norm: string }, k: number) => (hashed ? hasWindow(b.norm, hs[k].len, hs[k].sha256) : b.norm.includes(plain[k]))
    const n = hashed ? hs.length : plain.length
    if (!n) continue
    const cands = pool.flatMap(i => i.blocks.filter(b => Array.from({ length: n }, (_, k) => k).every(k => holds(b, k))).map(b => `${i.path}:${b.start}`))
    const where = news.join(', ')
    if (!cands.length) {
      const lost = Array.from({ length: n }, (_, k) => k).filter(k => !pool.some(i => i.blocks.some(b => holds(b, k))))
      const say = (k: number) => (hashed ? `hashed anchor ${k + 1} (${hs[k].len} code points)` : `"${row.anchors![k]}"`)
      if (absent.length && ctx.dest.length) r.warnings.push(`${row.id}: pending: ${lost.length ? lost.map(say).join(', ') : 'its anchors'} not in ${ctx.dest.join(', ')}; ${absent.map(i => i.path).join(', ')} not written yet`)
      else if (lost.length) for (const k of lost) r.errors.push(`${row.id}: missing anchor ${say(k)} in ${where}${absent.length ? ` (missing: ${absent.map(i => i.path).join(', ')})` : ''}${hashed ? '' : hint(pool, plain[k])}`)
      else r.errors.push(`${row.id}: anchors split across blocks: no one block of ${pool.map(i => i.path).join(', ')} holds ${plain.map(a => `"${a}"`).join(' and ')}`)
      continue
    }
    if (absent.length) {
      if (ctx.dest.length) r.warnings.push(`${row.id}: ${absent.map(i => i.path).join(', ')} not written yet`)
      else r.errors.push(`${row.id}: target ${absent.map(i => i.path).join(', ')} does not exist`)
    }
    if (!counts || !hasProse || hashed) continue
    if (plain.length === 1) {
      const c = liveCount(env, plain[0])
      if (c > 3) r.errors.push(`${row.id}: its one anchor "${row.anchors![0]}" is in ${c} files of the live set; add a second anchor in the same block (C4.2)`)
    }
    grouped.push({ row, cands, anchors: plain })
  }
  if (counts) {
    // C4.2 shared anchors: rows with the same sole anchor, the same anchor set, or one same plain-word anchor.
    const parent = grouped.map((_, i) => i)
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
    const byKey = new Map<string, number>()
    grouped.forEach((g, i) => {
      const keys = [`set:${[...new Set(g.anchors)].sort().join('\u0001')}`, ...g.anchors.filter(isPlainWords).map(a => `plain:${a}`)]
      for (const k of keys) { if (byKey.has(k)) parent[find(i)] = find(byKey.get(k)!); else byKey.set(k, i) }
    })
    const groups = new Map<number, number[]>()
    grouped.forEach((_, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), i]))
    for (const ids of groups.values()) {
      if (ids.length < 2) continue
      const members = ids.map(i => grouped[i])
      if (!assignable(members.map(m => ({ cands: m.cands, merged: m.row.fate === 'merged' })))) {
        r.errors.push(`rows ${members.map(m => m.row.id).join(', ')} share anchors (${[...new Set(members.flatMap(m => m.anchors))].map(a => `"${a}"`).join(', ')}) and cannot each have a block of their own: add an anchor of its own to each, or make them merged or duplicate (C4.2)`)
      }
    }
  }
  return done(r)
}
function hint(pool: Target[], anchor: string): string {
  for (let k = anchor.length - 1; k >= 6; k--) {
    const pre = anchor.slice(0, k)
    for (const i of pool) {
      const at = i.whole.indexOf(pre)
      if (at >= 0) return `; nearest: ${i.path} has "${i.whole.slice(at, at + anchor.length + 10)}"`
    }
  }
  return ''
}
/** A one-to-one choice of blocks: a merged row may share a block with other merged rows only. */
export function assignable(members: { cands: string[]; merged: boolean }[]): boolean {
  const nm = members.filter(m => !m.merged).sort((a, b) => a.cands.length - b.cands.length)
  const mg = members.filter(m => m.merged)
  const used = new Set<string>()
  let steps = 0
  const dfs = (i: number): boolean => {
    if (++steps > 200000) return false
    if (i === nm.length) return mg.every(m => m.cands.some(c => !used.has(c)))
    for (const c of nm[i].cands) {
      if (used.has(c)) continue
      used.add(c)
      if (dfs(i + 1)) return true
      used.delete(c)
    }
    return false
  }
  return dfs(0)
}

function partUnchanged(env: Env): PartResult {
  const r = result('unchanged')
  const { ctx } = env
  for (const row of env.rows.filter(x => x.fate === 'unchanged' && srcMatch(ctx, x.old) && (!ctx.dest.length || ctx.dest.includes(x.old)))) {
    const file = join(ctx.root, row.old)
    if (!existsSync(file)) { r.errors.push(`${row.id}: ${row.old} does not exist`); continue }
    const text = lf(readFileSync(file, 'utf8'))
    const entry = env.smap.get(row.old)
    let ok = false
    if (entry?.ranges) {
      const n = parseSpec(row.lines)?.length ?? 0
      const L = splitLines(text)
      for (let i = 0; i + n <= L.length && !ok; i++) ok = sha256(L.slice(i, i + n).map(l => `${l}\n`).join('')) === row.sha256
    } else ok = sha256(text) === row.sha256
    if (!ok) r.errors.push(`${row.id}: ${row.old}${entry?.ranges ? ` has no run of ${parseSpec(row.lines)?.length} lines` : ''} with the row's sha256: it changed (C5.2)`)
  }
  return done(r)
}

function partFresh(env: Env): PartResult {
  const r = result('fresh')
  const { ctx } = env
  if (!env.hasBase) return skipAll(r, `no git history holding ${env.base.commit}`)
  for (const e of env.scope) {
    if (!['rewritten', 'record', 'moved'].includes(e.fate) || e.pending) continue
    const newPath = e.fate === 'moved' ? e.moved_to ?? '' : e.path
    if (!srcMatch(ctx, e.path) || (ctx.dest.length && !ctx.dest.includes(newPath))) continue
    const oldT = oldText(env, e)
    if (oldT === null) { if (e.path.startsWith('memory:')) r.skips.push(`${e.path}: no memory folder`); else r.errors.push(`${e.path}: its old text cannot be read`); continue }
    let newT: string | null
    if (newPath.startsWith('memory:')) {
      const d = stagingDir(ctx)
      if (!d) { r.skips.push(`${newPath}: no staging folder`); continue }
      newT = existsSync(join(d, newPath.slice(7))) ? lf(readFileSync(join(d, newPath.slice(7)), 'utf8')) : null
    } else newT = existsSync(join(ctx.root, newPath)) ? lf(readFileSync(join(ctx.root, newPath), 'utf8')) : null
    if (newT === null) { r.errors.push(`${e.path}: ${newPath} does not exist`); continue }
    if (newT === oldT) { r.errors.push(`${e.path}: untouched${newPath === e.path ? '' : ` (${newPath} holds the base text)`}: the new file must differ from the base text (C4.1)`); continue }
    if (!e.fresh) continue
    const L = splitLines(oldT)
    const fm = fenceMask(L)
    const exempt = new Set([...(parseSpec(e.fresh_exempt ?? '') ?? []), ...(env.byOld.get(e.path) ?? []).filter(x => x.kind === 'owner-quote').flatMap(x => parseSpec(x.lines) ?? [])])
    const newSet = new Set(splitLines(newT).map(freshNorm).filter(Boolean))
    const counted: number[] = []
    const survivors: number[] = []
    for (const n of parseSpec(e.lines ?? '') ?? []) {
      const raw = L[n - 1]
      if (raw === undefined || !raw.trim() || fm[n - 1] || isTableRule(raw) || exempt.has(n)) continue
      const norm = freshNorm(raw)
      if (cps(norm) < 20) continue
      const rest = freshNorm(raw.replace(/`[^`]*`/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/\S*[/\\]\S*/g, ' '))
      if (cps(rest.replace(/\s/g, '')) < 12) continue
      if (raw.trim().startsWith('|') && norm.split('|').every(c => cps(c) <= 16)) continue
      counted.push(n)
      if (newSet.has(norm)) survivors.push(n)
    }
    const share = counted.length ? survivors.length / counted.length : 0
    const msg = `${e.path}: ${survivors.length} of ${counted.length} counted lines survive (${(share * 100).toFixed(0)}%, limit ${(e.fresh_limit * 100).toFixed(0)}%)`
    if (counted.length >= 5 && share > e.fresh_limit) r.errors.push(`${msg}; first: ${survivors.slice(0, 10).map(n => `${n}: ${L[n - 1].trim().slice(0, 60)}`).join(' | ')}`)
    else if (ctx.verbose) r.notes.push(msg)
  }
  return done(r)
}

function partEvidence(env: Env): PartResult {
  const r = result('evidence')
  const { ctx } = env
  if (!env.hasBase) return skipAll(r, `no git history holding ${env.base.commit}`)
  let checked = 0
  for (const row of env.rows.filter(x => x.fate === 'evidence' && srcMatch(ctx, x.old) && (!ctx.dest.length || ctx.dest.includes(x.old)))) {
    const e = env.smap.get(row.old)
    if (e?.pending) { r.errors.push(`${row.id}: ${row.old}: ${e.pending}`); continue }
    const c = oldCommit(env.base, row.old)
    const oldT = show(ctx.root, c, row.old)
    if (oldT === null) { r.errors.push(`${row.id}: ${row.old} is not in ${c}`); continue }
    const file = join(ctx.root, row.old)
    if (!existsSync(file)) { r.errors.push(`${row.id}: ${row.old} does not exist`); continue }
    const now = splitLines(lf(readFileSync(file, 'utf8')))
    let j = 0
    const old = splitLines(oldT)
    for (let i = 0; i < old.length; i++) {
      if (!old[i].trim()) continue
      while (j < now.length && now[j] !== old[i]) j++
      if (j === now.length) { r.errors.push(`${row.id}: ${row.old}: line ${i + 1} of its text at ${c.slice(0, 7)} is not in the file in order (edited or moved): "${old[i].trim().slice(0, 80)}"`); break }
      j++
    }
    checked++
  }
  r.notes.push(`${checked} evidence files checked`)
  return done(r)
}

function partCoverage(env: Env): PartResult {
  const r = result('coverage')
  const { ctx } = env
  if (ctx.dest.length) { r.notes.push('not applicable with --dest'); return done(r) }
  const dir = memDir(ctx)
  const uncovered: string[] = []
  const missing: string[] = []
  let total = 0, full = 0, partly = 0, skippedRepo = 0
  for (const e of env.scope) {
    if (e.fate === 'out-of-scope' || !srcMatch(ctx, e.path)) continue
    total++
    const mem = e.path.startsWith('memory:')
    if (e.pending) { missing.push(`${e.path} (${e.pending})`); continue }
    if (!mem && !env.hasBase) { skippedRepo++; continue }
    if (mem) {
      if (!dir) { r.skips.push(`${e.path}: no memory folder at ${ctx.memoryDir}`); continue }
      const name = e.path.slice(7)
      if (!existsSync(join(dir, name))) { missing.push(e.path); continue }
      const want = env.base.memory?.[name]
      if (!want) r.errors.push(`${e.path}: not in base.json memory`)
      else if (sha256(readFileSync(join(dir, name))) !== want.sha256) { r.errors.push(`${e.path}: changed since the base (sha256 differs from base.json; re-extract it, C12)`); continue }
    }
    const text = oldText(env, e)
    if (text === null) { missing.push(e.path); continue }
    const L = splitLines(text)
    const scopeNums = parseSpec(e.lines ?? '') ?? []
    const inScope = new Set(scopeNums)
    const rows = env.byOld.get(e.path) ?? []
    const covered = new Set<number>()
    const nonHeading = new Set<number>()
    for (const row of rows) {
      const nums = parseSpec(row.lines)
      if (!nums) continue
      const out = nums.filter(n => n > L.length)
      const off = nums.filter(n => n <= L.length && !inScope.has(n))
      if (out.length) r.errors.push(`${row.id}: lines ${formatSpec(out)} are past the end of ${e.path} (${L.length} lines)`)
      if (off.length) r.errors.push(`${row.id}: lines ${formatSpec(off)} are outside the scope lines of ${e.path} (${e.lines})`)
      for (const n of nums) { covered.add(n); if (row.fate !== 'heading') nonHeading.add(n) }
    }
    if (!rows.length) { uncovered.push(e.path); continue }
    const fm = fenceMask(L)
    const cm = commentMask(L)
    const gaps = scopeNums.filter(n => n <= L.length && !exemptForCoverage(L[n - 1]) && !covered.has(n))
    if (gaps.length) { partly++; r.errors.push(`${e.path}: lines ${formatSpec(gaps)} are covered by no row`) } else full++
    // In a code or data file a line of brackets alone (`{`, `],`) is structure too.
    const codeFile = !mem && !/\.(md|txt)$/i.test(e.path)
    for (const row of rows.filter(x => x.fate === 'heading')) {
      const bad = (parseSpec(row.lines) ?? []).filter(n => {
        const l = L[n - 1]
        if (l === undefined || (codeFile && /^[\s{}[\](),;]*$/.test(l))) return false
        if (fm[n - 1]) return !isFenceLine(l) && !/^[\s*_=~#>-]*$/.test(l)
        return !(isHeadingLine(l) || !l.trim() || isTableRule(l) || /^(---|\*\*\*)\s*$/.test(l) || isComment(l) || cm[n - 1] || /^[\s*_=~#>-]*$/.test(l))
      })
      if (bad.length) r.errors.push(`${row.id}: a heading row covers line${bad.length > 1 ? 's' : ''} ${formatSpec(bad)} of ${e.path}, which ${bad.length > 1 ? 'are' : 'is'} not a heading or decoration (C4.3)`)
    }
    for (const n of scopeNums) {
      const l = L[n - 1]
      if (l === undefined || fm[n - 1] || !isHeadingLine(l) || nonHeading.has(n)) continue
      const toks = collectTokens(e.path, l, env.noteNames).concat(/\d{4}-\d{2}-\d{2}/.test(l) ? [l.match(/\d{4}-\d{2}-\d{2}/)![0]] : [])
      if (toks.length && covered.has(n)) r.errors.push(`${e.path}:${n}: the heading holds ${toks.slice(0, 3).join(', ')}, so a row that is not "heading" must cover it (C4.3)`)
    }
    for (const row of rows.filter(x => x.fate === 'unchanged')) {
      const nums = parseSpec(row.lines) ?? []
      const want = e.ranges ? sha256(nums.map(n => `${L[n - 1] ?? ''}\n`).join('')) : sha256(text)
      if (e.ranges && !(e.range_lines ?? []).some(([a, b]) => formatSpec(nums) === `${a}-${b}`)) r.errors.push(`${row.id}: lines ${row.lines} are not one of the ranges of ${e.path} (${e.lines})`)
      else if (row.sha256 !== want) r.errors.push(`${row.id}: its sha256 is not the hash of ${e.path} ${row.lines} at ${e.path.startsWith('memory:') ? 'the base' : oldCommit(env.base, e.path).slice(0, 7)}, with CRLF turned to LF (use --hash-unchanged, C5.2)`)
    }
  }
  if (skippedRepo) r.skips.push(`${skippedRepo} repository files: no git history holding ${env.base.commit}`)
  for (const p of uncovered) r.errors.push(`uncovered: ${p}`)
  for (const p of missing) r.errors.push(`missing: ${p}`)
  const memUnc = uncovered.filter(p => p.startsWith('memory:')).length
  r.notes.unshift(`${full} of ${total} old files and notes fully covered · uncovered (no rows): ${uncovered.length} (${uncovered.length - memUnc} repository paths, ${memUnc} memory notes) · partly covered: ${partly} · missing: ${missing.length}`)
  return done(r)
}

function partScope(env: Env): PartResult {
  const r = result('scope')
  const { ctx, base } = env
  if (ctx.dest.length) { r.notes.push('not applicable with --dest'); return done(r) }
  if (env.hasBase) {
    const full = lsTree(ctx.root, base.commit) ?? []
    const want = [...full.filter(p => SCOPE_FILTER.test(p)), ...Object.keys(base.added ?? {}), ...Object.keys(base.evidence_at ?? {})]
    for (const p of want) if (!env.smap.has(p) && srcMatch(ctx, p)) r.errors.push(`${p}: listed, but not in scope.json (run --make-scope)`)
  } else r.skips.push(`the base listing: no git history holding ${base.commit}`)
  let without = 0
  for (const e of env.scope) {
    if (e.fate === 'out-of-scope' || !srcMatch(ctx, e.path)) continue
    if (e.pending) r.errors.push(`${e.path}: ${e.pending}`)
    else if (!(env.byOld.get(e.path) ?? []).length) { without++; if (ctx.verbose) r.errors.push(`no rows: ${e.path}`) }
  }
  if (without) r.errors.push(`${without} scope entries have no rows${ctx.verbose ? '' : ' (coverage lists them; --verbose here too)'}`)
  const dir = memDir(ctx)
  if (!dir) r.skips.push(`the memory notes: no memory folder at ${ctx.memoryDir}`)
  else if (srcMatch(ctx, 'memory:x.md') || ctx.src.some(s => s.startsWith('memory:'))) {
    const names = memNames(dir)
    const known = Object.keys(base.memory ?? {})
    for (const n of names) if (!known.includes(n) && srcMatch(ctx, `memory:${n}`)) r.errors.push(`memory:${n}: a note added since the base; extract it and add it to base.json memory (C12)`)
    for (const n of known) if (!names.includes(n) && srcMatch(ctx, `memory:${n}`)) r.errors.push(`memory:${n}: in base.json memory but not in ${dir}`)
    for (const n of known) if (!env.smap.has(`memory:${n}`) && srcMatch(ctx, `memory:${n}`)) r.errors.push(`memory:${n}: no scope entry (run --make-scope)`)
  }
  return done(r)
}

function partIds(env: Env): PartResult {
  const r = result('ids')
  const { ctx } = env
  if (!env.hasBase) return skipAll(r, `no git history holding ${env.base.commit}`)
  const inTarget = (t: string, tok: string) => { const i = target(env, t); return i.exists && i.whole.includes(normAnchor(tok)) }
  for (const e of env.scope) {
    if (['evidence', 'unchanged', 'out-of-scope'].includes(e.fate) || e.pending || !srcMatch(ctx, e.path)) continue
    const rows = env.byOld.get(e.path) ?? []
    if (!rows.length) continue
    const text = oldText(env, e)
    if (text === null) continue
    const L = splitLines(text)
    const onLine = new Map<number, Row[]>()
    for (const row of rows) for (const n of parseSpec(row.lines) ?? []) onLine.set(n, [...(onLine.get(n) ?? []), row])
    const union = [...new Set(rows.filter(x => LIVE.has(x.fate)).flatMap(x => x.new ?? []).filter(t => t !== '?'))]
    const lost = new Map<string, { lines: number[]; targets: string[]; pending: boolean }>()
    for (const n of parseSpec(e.lines ?? '') ?? []) {
      const here = onLine.get(n)
      if (!here || L[n - 1] === undefined) continue
      const live = here.filter(x => LIVE.has(x.fate))
      let targets: string[]
      if (ctx.dest.length) {
        if (!live.some(x => (x.new ?? []).some(t => ctx.dest.includes(t)))) continue
        targets = [...new Set(live.flatMap(x => x.new ?? []).filter(t => t !== '?'))]
      } else if (live.length) targets = union
      else {
        const dups = here.filter(x => x.fate === 'duplicate').map(x => env.byId.get(x.same_as ?? '')).filter(Boolean) as Row[]
        if (!dups.length) continue
        targets = [...new Set(dups.flatMap(x => x.new ?? []).filter(t => t !== '?'))]
      }
      for (const tok of collectTokens(e.path, L[n - 1], env.noteNames)) {
        if (targets.some(t => inTarget(t, tok))) continue
        const k = `${tok}\u0000${targets.join(',')}`
        const pending = targets.some(t => !target(env, t).exists)
        const cur = lost.get(k) ?? { lines: [], targets, pending }
        cur.lines.push(n)
        lost.set(k, cur)
      }
    }
    for (const [k, v] of lost) {
      const msg = `${e.path}:${formatSpec(v.lines)}: "${k.split('\u0000')[0]}" is in none of ${v.targets.join(', ') || '(no targets)'}`
      if (v.pending && ctx.dest.length) r.warnings.push(`pending: ${msg} (a target is not written yet)`)
      else r.errors.push(msg)
    }
  }
  return done(r)
}

function partIdmap(env: Env): PartResult {
  const r = result('idmap')
  const { ctx, base } = env
  if (ctx.state === 'open' && !base.ids_live) return skipAll(r, 'base.json ids_live is false: the home files are not written from ids.json yet (C1.4)')
  if (!base.ids_live) r.errors.push('base.json ids_live is false in state landing (C1.4)')
  const ids = readJson(ledgerFile(ctx, 'ids.json'))
  if (!ids) { r.errors.push('no ids.json'); return done(r) }
  const fams: Record<string, { home: string; pattern: string }> = ids.families ?? {}
  const familyOf = (id: string) => Object.keys(fams).find(f => new RegExp(`^(?:${fams[f].pattern.replace(/^\\b|\\b$/g, '')})$`).test(id))
  const defined = new Map<string, Set<string>>()
  for (const [f, def] of Object.entries(fams)) {
    const file = join(ctx.root, def.home)
    const set = new Set<string>()
    defined.set(f, set)
    if (!existsSync(file)) { r.errors.push(`${f}: its home ${def.home} does not exist`); continue }
    const L = splitLines(lf(readFileSync(file, 'utf8')))
    const fm = fenceMask(L)
    const exact = (s: string) => familyOf(s) === f
    L.forEach((l, i) => {
      if (fm[i]) return
      const cell = /^\s*\|\s*([^|]*?)\s*\|/.exec(l)?.[1]?.replace(/`/g, '').trim()
      if (cell && exact(cell) && !isTableRule(l)) set.add(cell)
      if (f === 'W') { const m = /^- (W-\d{2,3}) /.exec(l); if (m) set.add(m[1]) }
      if (f === 'S') { const m = /^### (S-\d{2}) /.exec(l); if (m) set.add(m[1]) }
    })
  }
  const listed = new Set<string>()
  for (const it of ids.ids ?? []) {
    listed.add(it.id)
    const f = familyOf(it.id)
    if (!f) { r.errors.push(`ids.json ${it.id}: no family pattern matches it`); continue }
    if (it.status === 'open' && !defined.get(f)!.has(it.id)) r.errors.push(`${it.id}: open in ids.json but not defined in ${fams[f].home}`)
  }
  for (const [f, set] of defined) for (const id of set) if (!listed.has(id)) r.errors.push(`${id}: defined in ${fams[f].home} but not in ids.json`)
  return done(r)
}

function partGone(env: Env): PartResult {
  const r = result('gone')
  const { ctx, base } = env
  const dir = memDir(ctx)
  for (const e of env.scope) {
    if (e.fate === 'out-of-scope' || !srcMatch(ctx, e.path)) continue
    if (e.path.startsWith('memory:')) {
      if (e.fate === 'deleted' && dir && existsSync(join(dir, e.path.slice(7)))) r.notes.push(`still in the live memory folder (moved at §11 step 13): ${e.path.slice(7)}`)
      continue
    }
    const here = existsSync(join(ctx.root, e.path))
    if (e.fate === 'deleted' || e.fate === 'moved') {
      if (here) r.errors.push(`${e.path}: fate ${e.fate}, but it is still there`)
      if (e.fate === 'moved' && !existsSync(join(ctx.root, e.moved_to ?? ''))) r.errors.push(`${e.path}: moved to ${e.moved_to}, which does not exist`)
    } else if (!here) r.errors.push(`${e.path}: fate ${e.fate}, but it is gone`)
  }
  for (const p of Object.keys(base.deleted ?? {})) if (existsSync(join(ctx.root, p))) r.errors.push(`${p}: in base.json deleted, but still there`)
  return done(r)
}

function partMemoryCompare(env: Env): PartResult {
  const r = result('memory-compare')
  const dir = memDir(env.ctx)
  if (!dir) return skipAll(r, `no memory folder at ${env.ctx.memoryDir}`)
  const names = memNames(dir)
  const known = env.base.memory ?? {}
  for (const n of names) {
    if (!known[n]) r.errors.push(`added: ${n}`)
    else if (sha256(readFileSync(join(dir, n))) !== known[n].sha256) r.errors.push(`changed: ${n}`)
  }
  for (const n of Object.keys(known)) if (!names.includes(n)) r.errors.push(`removed: ${n}`)
  r.notes.push(`${names.length} notes in ${dir}, ${Object.keys(known).length} in base.json`)
  return done(r)
}

function partDrift(env: Env): PartResult {
  const r = result('drift')
  const { ctx, base } = env
  if (!env.hasBase) return skipAll(r, `no git history holding ${base.commit}`)
  const refs = ctx.refs.map(ref => [ref, revParse(ctx.root, ref)] as const).filter(([, h]) => h) as [string, string][]
  if (!refs.length) return skipAll(r, `none of ${ctx.refs.join(', ')} exists`)
  const tipRef = refs.find(([ref]) => ref === 'develop') ?? refs[0]
  const tip = tipRef[1]
  if (refs.length > 1 && ctx.refs.includes('origin/develop') && ctx.refs.includes('develop') && refs.some(([x]) => x === 'origin/develop') && refs.some(([x]) => x === 'develop')
    && !git(ctx.root, ['merge-base', '--is-ancestor', 'origin/develop', 'develop']).ok) r.errors.push('develop does not contain origin/develop: pushed commits are not in local develop (C12); the creator decides')
  const rangePaths = new Set(env.scope.filter(e => e.ranges).map(e => e.path))
  const inScope = (p: string) => SCOPE_FILTER.test(p) || env.smap.has(p) || rangePaths.has(p)
  const changes = new Map<string, Set<string>>()
  const add = (p: string, s: string) => { if (inScope(p)) changes.set(p, new Set([...(changes.get(p) ?? []), s])) }
  for (const [ref, h] of refs) {
    const d = git(ctx.root, ['diff', '--name-status', '-z', '-M', `${base.commit}...${h}`])
    if (!d.ok) { r.errors.push(`git diff ${base.commit}...${ref}: ${d.err.trim()}`); continue }
    const t = d.out.split('\0')
    for (let i = 0; i < t.length - 1;) {
      const st = t[i]
      if (!st) { i++; continue }
      if (/^[RC]/.test(st)) { if (st[0] === 'R') add(t[i + 1], 'D'); add(t[i + 2], 'A'); i += 3 } else { add(t[i + 1], st[0]); i += 2 }
    }
  }
  const mb = git(ctx.root, ['merge-base', base.commit, tip]).out.trim()
  const drRows = (p: string) => (env.byOld.get(p) ?? []).some(x => x.id.startsWith('DR:'))
  const sameAsTip = (p: string, c: string) => show(ctx.root, c, p) === show(ctx.root, tip, p)
  for (const [p, sts] of [...changes].sort()) {
    for (const st of sts) {
      if (st === 'M' || st === 'T') {
        if (!base.rebased?.[p]) r.errors.push(`M ${p}: changed on develop; set rebased[${p}] to the tip of develop and re-extract its rows (DR:)`)
        else if (!sameAsTip(p, base.rebased[p])) r.errors.push(`M ${p}: its text at rebased ${base.rebased[p].slice(0, 7)} is not develop's text now`)
        else if (!drRows(p)) r.errors.push(`M ${p}: no re-extracted (DR:) rows`)
      } else if (st === 'A') {
        if (!base.added?.[p]) r.errors.push(`A ${p}: added on develop; give it a routing entry and set added[${p}] (C12)`)
        else if (!sameAsTip(p, base.added[p])) r.errors.push(`A ${p}: its text at added ${base.added[p].slice(0, 7)} is not develop's text now`)
        else if (!env.smap.has(p)) r.errors.push(`A ${p}: no scope entry (run --make-scope)`)
        else if (!drRows(p)) r.errors.push(`A ${p}: no extracted (DR:) rows`)
      } else if (st === 'D') {
        const del = git(ctx.root, ['log', '--diff-filter=D', '--format=%H', '-1', `${mb}..${tip}`, '--', p]).out.trim()
        if (!del) { r.errors.push(`D ${p}: no deleting commit found on ${tipRef[0]}`); continue }
        const parent = revParse(ctx.root, `${del}^1`)!
        if (!base.deleted?.[p] || !del.startsWith(base.deleted[p])) r.errors.push(`D ${p}: deleted on develop by ${del.slice(0, 7)}; record it in deleted[${p}]`)
        const before = show(ctx.root, parent, p)
        const now = show(ctx.root, base.rebased?.[p] || base.commit, p)
        if (before !== now) {
          if (!base.rebased?.[p] || !parent.startsWith(base.rebased[p])) r.errors.push(`D ${p}: develop changed it before deleting it; set rebased[${p}] to ${parent} (the deleting commit's first parent) and re-extract its rows`)
          else if (!drRows(p)) r.errors.push(`D ${p}: no re-extracted (DR:) rows`)
        }
      }
    }
  }
  if (!changes.size) r.notes.push(`nothing in scope changed on ${refs.map(([x]) => x).join(' or ')} since the fork`)
  if (git(ctx.root, ['merge-base', '--is-ancestor', tip, 'HEAD']).ok && tip !== git(ctx.root, ['merge-base', base.commit, tip]).out.trim()) {
    const pre = ctx.pre ? revParse(ctx.root, ctx.pre) : detectPre(ctx.root, tip)
    if (!pre) r.errors.push('HEAD contains develop, but no merge of it was found to give PRE; pass --pre <commit>')
    else {
      for (const e of env.scope.filter(x => x.ranges)) {
        const dev = show(ctx.root, tip, e.path)
        const pt = show(ctx.root, pre, e.path)
        const file = join(ctx.root, e.path)
        if (dev === null || pt === null || !existsSync(file)) continue
        for (const x of rangeCheck(readFileSync(file, 'utf8'), dev, pt, e.ranges!)) r.errors.push(`${e.path}: ${x}`)
      }
      for (const [p, sts] of changes) {
        const e = env.smap.get(p)
        if (!sts.has('M') || !e || e.ranges || !/\.(md|txt)$/.test(p) || !['rewritten', 'record', 'edited'].includes(e.fate)) continue
        const file = join(ctx.root, p)
        if (existsSync(file) && lf(readFileSync(file, 'utf8')) !== show(ctx.root, pre, p)) r.errors.push(`${p}: whole-file prose that develop changed must keep the branch's text (git diff ${pre.slice(0, 7)} HEAD -- ${p} is not empty)`)
      }
    }
  }
  return done(r)
}
function detectPre(root: string, tip: string): string | null {
  const merges = git(root, ['rev-list', '--first-parent', '--merges', '-n', '50', 'HEAD']).out.split('\n').filter(Boolean)
  for (const m of merges) {
    const ps = git(root, ['rev-list', '--parents', '-n', '1', m]).out.trim().split(' ').slice(1)
    if (ps.slice(1).some(p => git(root, ['merge-base', '--is-ancestor', tip, p]).ok)) return ps[0]
  }
  return null
}

function partReport(env: Env, others: PartResult[]): PartResult {
  const r = result('report')
  const retired: Record<string, string> = {}
  for (const e of env.scope) {
    if (e.path.startsWith('memory:') || (e.fate !== 'deleted' && e.fate !== 'moved')) continue
    const home = e.moved_to ?? e.new.find(n => n !== e.path && n !== '?' && !n.startsWith('memory:'))
    if (!home) r.errors.push(`${e.path}: fate ${e.fate} but no new home to put in retired.json`)
    else retired[e.path] = home
  }
  const count = (rows: Row[], f: string) => rows.filter(x => x.fate === f).length
  const lines = [
    '# รายงานบัญชีข้อเท็จจริง (ledger) ของงานรื้อเอกสาร',
    '',
    `สร้างโดย \`bun run docs:ledger --only report\` · สถานะ ${env.ctx.state} · ฐาน \`${env.base.commit}\` · แถวทั้งหมด ${env.rows.length}`,
    '',
    '## ผลตรวจแต่ละส่วน',
    '',
    '| ส่วน | ผล | ข้อผิดพลาด | คำเตือน |',
    '|---|---|---|---|',
    ...others.map(o => `| ${o.part} | ${o.status === 'pass' ? 'ผ่าน' : o.status === 'skip' ? 'ข้าม' : 'ไม่ผ่าน'} | ${o.errors.length} | ${o.warnings.length} |`),
    '',
    '## ต่อไฟล์เดิม',
    '',
    '| ไฟล์เดิม | ชะตาไฟล์ | แถว | carried | merged | stale | duplicate | heading | อื่น |',
    '|---|---|---|---|---|---|---|---|---|',
    ...env.scope.filter(e => e.fate !== 'out-of-scope').map(e => {
      const rows = env.byOld.get(e.path) ?? []
      const known = ['carried', 'merged', 'stale', 'duplicate', 'heading'].reduce((s, f) => s + count(rows, f), 0)
      return `| \`${e.path}\` | ${e.fate} | ${rows.length} | ${count(rows, 'carried')} | ${count(rows, 'merged')} | ${count(rows, 'stale')} | ${count(rows, 'duplicate')} | ${count(rows, 'heading')} | ${rows.length - known} |`
    }),
    '',
    '## แถว stale ที่ควรดู',
    '',
    ...env.rows.filter(x => x.fate === 'stale').map(x => `- \`${x.id}\` ${x.text.replace(/\|/g, '/')} · หลักฐาน: ${x.evidence ?? ''}`),
    '',
  ]
  if (!r.errors.length) {
    writeJson(ledgerFile(env.ctx, 'retired.json'), retired)
    writeFileSync(ledgerFile(env.ctx, 'REPORT-th.md'), lines.join('\n'))
    r.notes.push(`wrote REPORT-th.md and retired.json (${Object.keys(retired).length} paths)`)
  }
  return done(r)
}

function done(r: PartResult): PartResult {
  r.status = r.errors.length ? 'fail' : r.status
  return r
}
function skipAll(r: PartResult, why: string): PartResult {
  r.status = 'skip'
  r.skips.push(why)
  return r
}
const PART_FN: Record<Exclude<Part, 'report'>, (env: Env) => PartResult> = {
  fields: partFields, anchors: partAnchors, unchanged: partUnchanged, fresh: partFresh, evidence: partEvidence, coverage: partCoverage,
  scope: partScope, ids: partIds, idmap: partIdmap, gone: partGone, 'memory-compare': partMemoryCompare, drift: partDrift,
}

/** One run of the checker: a bare run takes its state's column; --only names parts, never one its state does not run. */
export function run(ctx: Ctx, only?: string[]): { results: PartResult[]; exit: number; refusal?: string } {
  if (only) {
    const unknown = only.filter(p => !(PARTS as readonly string[]).includes(p))
    if (unknown.length) return { results: [], exit: 1, refusal: `no part named ${unknown.join(', ')}; the parts are ${PARTS.join(', ')}` }
    const no = only.filter(p => RUNS[p as Part][ctx.state] === 'no')
    if (no.length) return { results: [], exit: 1, refusal: `part ${no.join(', ')} does not run in state ${ctx.state} (C17 item 5)${ctx.stateGiven ? '' : '; the state comes from base.json, and --state <state> sets another'}` }
  }
  const env = loadEnv(ctx)
  const parts = (only ?? PARTS.filter(p => RUNS[p][ctx.state] === 'run')) as Part[]
  const results: PartResult[] = []
  for (const p of parts) {
    if (p === 'report') {
      const others = PARTS.filter(x => RUNS[x][ctx.state] === 'run').map(x => PART_FN[x as Exclude<Part, 'report'>](env))
      results.push(partReport(env, others))
    } else results.push(PART_FN[p](env))
  }
  if (ctx.noSkip) for (const r of results) if (r.skips.length) { r.errors.push(...r.skips.map(s => `skipped under --no-skip: ${s}`)); r.status = 'fail' }
  return { results, exit: results.some(r => r.status === 'fail') ? 1 : 0 }
}

// ---------------------------------------------------------------------------------------------------------------
// --hash-unchanged, --rows-for, --packet

export function hashUnchanged(ctx: Ctx, path: string): { lines: string; sha256: string }[] | string {
  const base = loadBase(ctx)
  const e = (loadScope(ctx) ?? []).find(x => x.path === path)
  if (!e) return `${path} is not in scope.json`
  const c = oldCommit(base, path)
  const text = show(ctx.root, c, path)
  if (text === null) return `${path} is not in ${c}`
  if (!e.ranges) return [{ lines: `1-${splitLines(text).length}`, sha256: sha256(text) }]
  const f = findRanges(text, e.ranges)
  if (f.errors.length) return f.errors.join('; ')
  const L = splitLines(text)
  return f.ranges.map(([a, b]) => ({ lines: `${a}-${b}`, sha256: sha256(L.slice(a - 1, b).map(l => `${l}\n`).join('')) }))
}
/** C9.4: one packet for the meaning sample, from a list of row ids and `cite <path>:<line> <ID>` lines. */
export function buildPacket(ctx: Ctx, list: string[]): { packet: any; errors: string[] } {
  const env = loadEnv(ctx)
  const errors: string[] = []
  const ids = readJson(ledgerFile(ctx, 'ids.json'))
  const packet: any = { base: env.base.commit, rows: [], citations: [] }
  for (const raw of list.map(l => l.trim()).filter(l => l && !l.startsWith('#'))) {
    const cite = /^cite\s+(.+):(\d+)\s+(\S+)$/.exec(raw)
    if (cite) {
      const [, p, n, id] = cite
      const file = join(ctx.root, p)
      if (!existsSync(file)) { errors.push(`${raw}: ${p} does not exist`); continue }
      const text = lf(readFileSync(file, 'utf8'))
      const block = proseBlocks(text, p.endsWith('.txt')).find(b => b.start <= Number(n) && Number(n) <= b.end)
      const title = (ids?.ids ?? []).find((x: any) => x.id === id)?.title ?? null
      if (!title) errors.push(`${raw}: ${id} is not in ids.json`)
      packet.citations.push({ path: p, line: Number(n), id, sentence: block?.text ?? splitLines(text)[Number(n) - 1] ?? '', title })
      continue
    }
    const row = env.byId.get(raw)
    if (!row) { errors.push(`${raw}: no such row`); continue }
    if (row.fate === 'pc-only') { errors.push(`${raw}: a pc-only row never goes into a packet (C8.3)`); continue }
    const e = env.smap.get(row.old)
    const text = e ? oldText(env, e) : null
    const L = text === null ? [] : splitLines(text)
    const anchors = (row.anchors ?? []).map(normAnchor)
    const blocks: any[] = []
    for (const t of (row.new ?? []).filter(x => x !== '?')) {
      const i = target(env, t)
      if (!i.exists) { blocks.push({ target: t, missing: true }); continue }
      const all = i.blocks.filter(b => anchors.length && anchors.every(a => b.norm.includes(a)))
      const any = all.length ? all : i.blocks.filter(b => anchors.some(a => b.norm.includes(a)))
      for (const b of any) blocks.push({ target: t, lines: `${b.start}-${b.end}`, holds_all_anchors: all.length > 0, text: b.text })
    }
    const item: any = { row: Object.fromEntries(Object.entries(row).filter(([k]) => !k.startsWith('_'))), old_lines: (parseSpec(row.lines) ?? []).map(n => ({ n, text: L[n - 1] ?? null })), blocks }
    if (row.fate === 'stale' && row.evidence) {
      item.evidence = []
      for (const m of row.evidence.matchAll(/([\w./-]+\.\w+):(\d+)(?:-(\d+))?/g)) {
        const f = join(ctx.root, m[1])
        if (existsSync(f)) item.evidence.push({ cite: m[0], text: splitLines(lf(readFileSync(f, 'utf8'))).slice(Number(m[2]) - 1, Number(m[3] ?? m[2])).join('\n') })
      }
      for (const m of row.evidence.matchAll(/\b[0-9a-f]{7,40}\b/g)) {
        const s = git(ctx.root, ['show', '--stat', '--format=%H%n%B', m[0]])
        if (s.ok) item.evidence.push({ cite: m[0], text: s.out })
      }
    }
    packet.rows.push(item)
  }
  return { packet, errors }
}

// ---------------------------------------------------------------------------------------------------------------
// The command line

const VALUE_FLAGS = ['--only', '--src', '--dest', '--rows-for', '--state', '--memory-dir', '--memory-staging', '--hash-anchor', '--hash-unchanged', '--packet', '--out', '--root', '--ledger', '--pre', '--pin-evidence', '--refs']
const BOOL_FLAGS = ['--make-scope', '--no-skip', '--verbose', '--init-memory', '--help']
const USAGE = `bun run docs:ledger [--only a,b] [--src <old path>|memory:*] [--dest <new path>] [--state open|landing|landed] [--no-skip] [--verbose]
  --make-scope                 scope.json and rows/O-evidence.jsonl from routing.json, git and base.json
  --pin-evidence <commit>      set base.json evidence_at of the ten files of this round (C5.2), then --make-scope
  --init-memory                fill base.json memory (sha256 and line count) from the memory folder, once
  --rows-for <new path>        the rows a writer of that path must carry
  --hash-anchor "<text>"       {"len", "sha256"} of one anchor (C8.3)
  --hash-unchanged <path>      the sha256 of an unchanged row (C5.2)
  --packet <list> [--out f]    the meaning-sample packet (C9.4)
  --memory-dir <dir>  --memory-staging <dir>  --pre <commit>  --root <dir>  --ledger <dir>
Parts: ${PARTS.join(', ')}. ledger/README.md has the rest.`

export function parseArgs(argv: string[]): { values: Map<string, string[]>; flags: Set<string>; errors: string[] } {
  const values = new Map<string, string[]>()
  const flags = new Set<string>()
  const errors: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const [k, inline] = argv[i].startsWith('--') && argv[i].includes('=') ? [argv[i].slice(0, argv[i].indexOf('=')), argv[i].slice(argv[i].indexOf('=') + 1)] : [argv[i], undefined]
    if (VALUE_FLAGS.includes(k)) {
      const v = inline ?? argv[++i]
      if (v === undefined) errors.push(`${k} needs a value`)
      else values.set(k, [...(values.get(k) ?? []), v])
    } else if (BOOL_FLAGS.includes(k)) flags.add(k)
    else errors.push(`unknown argument ${argv[i]}`)
  }
  return { values, flags, errors }
}

export function main(argv: string[], print: (s: string) => void = s => console.log(s)): number {
  const a = parseArgs(argv)
  if (a.flags.has('--help')) { print(USAGE); return 0 }
  if (a.errors.length) { print(a.errors.join('\n')); print(USAGE); return 1 }
  const one = (k: string) => a.values.get(k)?.at(-1)
  const list = (k: string) => (a.values.get(k) ?? []).flatMap(v => (k === '--only' || k === '--refs' ? v.split(',') : [v])).map(s => s.trim()).filter(Boolean)
  if (a.values.has('--hash-anchor')) { print(JSON.stringify(hashAnchor(one('--hash-anchor')!))); return 0 }
  const state = one('--state')
  if (state && !STATES.includes(state as State)) { print(`--state must be one of ${STATES.join(', ')}`); return 1 }
  const root = one('--root') ? resolve(one('--root')!) : REPO_ROOT
  const ctx = makeCtx({
    root, ledger: one('--ledger') ? resolve(one('--ledger')!) : undefined, state: state as State | undefined, stateGiven: !!state,
    memoryDir: one('--memory-dir') ? resolve(one('--memory-dir')!) : undefined, memoryDirGiven: a.values.has('--memory-dir'),
    staging: one('--memory-staging') ? resolve(one('--memory-staging')!) : null, noSkip: a.flags.has('--no-skip'), verbose: a.flags.has('--verbose'),
    src: list('--src'), dest: list('--dest'), pre: one('--pre') ?? null, refs: a.values.has('--refs') ? list('--refs') : undefined,
  })
  try {
    if (a.flags.has('--init-memory')) {
      const m = initMemory(ctx)
      print(m.errors.length ? m.errors.join('\n') : `base.json memory: ${m.count} notes (sha256 and line counts only)`)
      return m.errors.length ? 1 : 0
    }
    if (a.values.has('--pin-evidence')) {
      const errs = pinEvidence(ctx, one('--pin-evidence')!)
      print(errs.length ? errs.join('\n') : `base.json evidence_at pinned to ${revParse(ctx.root, one('--pin-evidence')!)}; now run --make-scope`)
      return errs.length ? 1 : 0
    }
    if (a.flags.has('--make-scope')) {
      const m = makeScope(ctx)
      writeScope(ctx, m.scope, m.evidence)
      const by = (s: string) => m.scope.filter(e => e.source === s).length
      print(`scope.json: ${m.scope.length} entries · base listing ${by('base')} · added ${by('added')} · evidence_at ${by('evidence_at')} (${m.scope.filter(e => e.source === 'evidence_at' && e.pending).length} not pinned) · memory ${by('memory')} · outside the filter ${by('outside-filter')} (code ranges ${m.scope.filter(e => e.source === 'outside-filter' && e.ranges).length}, out of scope ${m.scope.filter(e => e.fate === 'out-of-scope').length})`)
      print(`rows/O-evidence.jsonl: ${m.evidence.length} rows`)
      for (const n of m.notes) print(`note: ${n}`)
      for (const e of m.errors) print(`ERROR ${e}`)
      return m.errors.length ? 1 : 0
    }
    if (a.values.has('--hash-unchanged')) {
      const h = hashUnchanged(ctx, one('--hash-unchanged')!)
      if (typeof h === 'string') { print(h); return 1 }
      for (const x of h) print(JSON.stringify({ path: one('--hash-unchanged'), ...x }))
      return 0
    }
    if (a.values.has('--rows-for')) {
      const p = one('--rows-for')!
      const rows = loadRows(ctx).rows.filter(r => (r.new ?? []).includes(p))
      for (const r of rows) print(JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('_')))))
      print(`${rows.length} rows for ${p}`)
      return 0
    }
    if (a.values.has('--packet')) {
      const src = one('--packet')!
      const { packet, errors } = buildPacket(ctx, readFileSync(src, 'utf8').split(/\r?\n/))
      const out = one('--out') ?? `${src}.packet.json`
      writeJson(out, packet)
      print(`${out}: ${packet.rows.length} rows, ${packet.citations.length} citations`)
      for (const e of errors) print(`ERROR ${e}`)
      return errors.length ? 1 : 0
    }
    const res = run(ctx, a.values.has('--only') ? list('--only') : undefined)
    if (res.refusal) { print(res.refusal); return 1 }
    printResults(res.results, ctx, print)
    return res.exit
  } catch (e) {
    print(`ERROR ${(e as Error).message}`)
    return 1
  }
}

function printResults(results: PartResult[], ctx: Ctx, print: (s: string) => void): void {
  const cap = ctx.verbose ? Infinity : 15
  const wrap = (label: string, items: string[]) => {
    if (!items.length) return
    print(`  ${label} (${items.length}):`)
    let line = '   '
    for (const it of items) { if (line.length + it.length > 150) { print(line); line = '   ' } line += ` ${it}` }
    if (line.trim()) print(line)
  }
  print(`ledger · state ${ctx.state}${ctx.src.length ? ` · src ${ctx.src.join(', ')}` : ''}${ctx.dest.length ? ` · dest ${ctx.dest.join(', ')}` : ''}`)
  for (const r of results) {
    print(`${r.part.padEnd(15)} ${r.status.toUpperCase()}${r.errors.length ? ` · ${r.errors.length} errors` : ''}${r.warnings.length ? ` · ${r.warnings.length} warnings` : ''}`)
    for (const n of r.notes.slice(0, ctx.verbose ? Infinity : 5)) print(`  ${n}`)
    for (const s of r.skips.slice(0, cap)) print(`  SKIP ${s}`)
    const listed = r.errors.filter(e => /^(uncovered|missing): /.test(e))
    const rest = r.errors.filter(e => !/^(uncovered|missing): /.test(e))
    wrap('uncovered', listed.filter(e => e.startsWith('uncovered: ')).map(e => e.slice(11)))
    wrap('missing', listed.filter(e => e.startsWith('missing: ')).map(e => e.slice(9)))
    for (const e of rest.slice(0, cap)) print(`  ERROR ${e}`)
    if (rest.length > cap) print(`  … and ${rest.length - cap} more errors (--verbose)`)
    for (const w of r.warnings.slice(0, ctx.verbose ? Infinity : 5)) print(`  warn ${w}`)
    if (r.warnings.length > 5 && !ctx.verbose) print(`  … and ${r.warnings.length - 5} more warnings (--verbose)`)
  }
  const failed = results.filter(r => r.status === 'fail').map(r => r.part)
  print(failed.length ? `FAIL: ${failed.join(', ')}` : 'PASS')
}

if (import.meta.main) process.exit(main(process.argv.slice(2)))
