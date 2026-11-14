// The text of a Word (.docx) or PowerPoint (.pptx) file in the game's repository, so the bot can read
// what the team wrote in Office (docs/ADR-015-game-repo-for-progress.md: the app copies documents for
// the bot to read, and these two kinds are turned into text with our own code, no new dependency).
//
// Both kinds are ZIP files of XML. This reads the ZIP's directory itself and unpacks only the few
// entries that hold the text. Pure: it is given the file's bytes and gives text back, nothing is read
// from disk or the network, so every rule runs in a unit test.
//
// The file comes from a repository anyone in the team can push to, so nothing in it is trusted. A size
// the file states is checked against what really unpacks, and unpacking stops at the stated size, so a
// small file cannot unpack to gigabytes (a "zip bomb"). What is not a plain ZIP this code understands
// is refused, with the reason in plain words. And the text that comes back is data to read: whoever
// gets it never runs it or follows what it says.
import { crc32, inflateRawSync } from 'node:zlib'

// The most one entry that is read may unpack to. The text part of a long design document is a few
// hundred kilobytes; 8 MB is a book with all its formatting.
export const MAX_ENTRY_BYTES = 8 * 1024 * 1024
// The most text given back, in characters: more than the bot reads of one document in a round.
export const MAX_TEXT = 200_000
// The most entries the ZIP's directory may list. An Office file has tens; a big deck a few thousand.
const MAX_ENTRIES = 5000
// All that is unpacked from one file together. A deck can hold thousands of slides, each up to the limit
// of one entry, so that limit alone would still let one small file make this unpack gigabytes. Past it no
// more slides are read and the text is marked cut.
const MAX_TOTAL_BYTES = 64 * 1024 * 1024

type Result = { ok: true; text: string; cut: boolean } | { ok: false; why: string }
type Refused = { ok: false; why: string }
const refuse = (why: string): Refused => ({ ok: false, why })

export function officeText(bytes: Uint8Array, kind: 'docx' | 'pptx'): Result {
  const zip = readZip(bytes)
  if ('why' in zip) return zip
  return kind === 'docx' ? wordText(zip.zip) : slidesText(zip.zip)
}

// ---------- the ZIP container (PKWARE's APPNOTE.TXT, sections 4.3.7, 4.3.12 and 4.3.16) ----------

const LOCAL_HEADER = 0x04034b50
const DIRECTORY_ENTRY = 0x02014b50
const END_OF_DIRECTORY = 0x06054b50
const ZIP64_LOCATOR = 0x07064b50
const ZIP64_EXTRA = 0x0001
// Bit 0: encrypted. Bit 6: "strong" encryption.
const ENCRYPTED = 0x41
const STORED = 0
const DEFLATED = 8
// The first bytes of an OLE file: an old .doc or .ppt, or a .docx or .pptx saved with a password, which
// Office wraps in OLE instead of ZIP.
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]

type Entry = { name: string; nameBytes: Uint8Array; flags: number; method: number; crc: number; packed: number; size: number; at: number }
// Entries by their name in lower case: Office compares part names without case (ECMA-376 Part 2).
type Zip = { bytes: Uint8Array; view: DataView; entries: Map<string, Entry> }

const DAMAGED = 'the ZIP\'s directory is damaged'
const ZIP64 = 'this is a ZIP64 file, which is not read'

function readZip(bytes: Uint8Array): { ok: true; zip: Zip } | Refused {
  if (bytes.length >= OLE.length && OLE.every((b, i) => bytes[i] === b)) {
    return refuse('this is an old Office file (.doc or .ppt) or one saved with a password: only a plain .docx or .pptx is read')
  }
  // The bytes may be a view into a bigger buffer, as a Node Buffer often is.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // The end record is the last 22 bytes, unless a comment of up to 65535 bytes follows it. Its comment
  // length must reach exactly to the end of the file, so a signature inside a comment is not taken for it.
  let end = -1
  for (let at = bytes.length - 22; at >= 0 && at >= bytes.length - 22 - 0xffff; at--) {
    if (view.getUint32(at, true) === END_OF_DIRECTORY && at + 22 + view.getUint16(at + 20, true) === bytes.length) {
      end = at
      break
    }
  }
  if (end < 0) return refuse('this is not a ZIP file, so it is not a .docx or .pptx')

  const count = view.getUint16(end + 10, true)
  const size = view.getUint32(end + 12, true)
  const start = view.getUint32(end + 16, true)
  // ZIP64 keeps the real numbers elsewhere and leaves these at their highest values, or adds a locator
  // just before the end record.
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff || (end >= 20 && view.getUint32(end - 20, true) === ZIP64_LOCATOR)) return refuse(ZIP64)
  if (view.getUint16(end + 4, true) !== 0 || view.getUint16(end + 6, true) !== 0 || view.getUint16(end + 8, true) !== count) {
    return refuse('this ZIP is split across several files')
  }
  if (count > MAX_ENTRIES) return refuse(`this ZIP lists ${count} entries, more than the ${MAX_ENTRIES} that are looked at`)
  if (start + size > end) return refuse('the ZIP\'s directory points outside the file')

  const entries = new Map<string, Entry>()
  const names = new TextDecoder('utf-8')
  let p = start
  for (let i = 0; i < count; i++) {
    if (p + 46 > start + size || view.getUint32(p, true) !== DIRECTORY_ENTRY) return refuse(DAMAGED)
    const nameLength = view.getUint16(p + 28, true)
    const extraLength = view.getUint16(p + 30, true)
    const next = p + 46 + nameLength + extraLength + view.getUint16(p + 32, true)
    if (next > start + size) return refuse(DAMAGED)
    const nameBytes = bytes.subarray(p + 46, p + 46 + nameLength)
    const entry: Entry = {
      name: names.decode(nameBytes), nameBytes,
      flags: view.getUint16(p + 8, true), method: view.getUint16(p + 10, true), crc: view.getUint32(p + 16, true),
      packed: view.getUint32(p + 20, true), size: view.getUint32(p + 24, true), at: view.getUint32(p + 42, true),
    }
    const zip64 = entry.packed === 0xffffffff || entry.size === 0xffffffff || entry.at === 0xffffffff || view.getUint16(p + 34, true) === 0xffff
    if (zip64 || hasZip64Extra(view, p + 46 + nameLength, extraLength)) return refuse(ZIP64)
    const key = entry.name.toLowerCase()
    // Two entries with one name: two programs could each read a different one.
    if (entries.has(key)) return refuse('this ZIP has two entries with the same name')
    entries.set(key, entry)
    p = next
  }
  if (p !== start + size) return refuse(DAMAGED)
  return { ok: true, zip: { bytes, view, entries } }
}

// The extra field is a list of blocks, each an id and a length; id 1 holds ZIP64 sizes.
function hasZip64Extra(view: DataView, at: number, length: number): boolean {
  for (let q = at; q + 4 <= at + length; q += 4 + view.getUint16(q + 2, true)) {
    if (view.getUint16(q, true) === ZIP64_EXTRA) return true
  }
  return false
}

// An entry's bytes, unpacked and checked. Sizes, method and checksum come from the directory: the
// local header in front of the data may leave them at zero (bit 3), so only its own lengths are used.
function unpack(zip: Zip, entry: Entry): { ok: true; data: Uint8Array } | Refused {
  const name = entry.name
  if (entry.flags & ENCRYPTED) return refuse(`${name} is encrypted`)
  if (entry.method !== STORED && entry.method !== DEFLATED) return refuse(`${name} is packed with method ${entry.method}: only stored (0) and deflate (8) are read`)
  if (entry.size > MAX_ENTRY_BYTES) return refuse(`${name} says it unpacks to ${entry.size} bytes, more than the ${MAX_ENTRY_BYTES / 1024 / 1024} MB that is read`)

  const { bytes, view } = zip
  const p = entry.at
  if (p + 30 > bytes.length || view.getUint32(p, true) !== LOCAL_HEADER) return refuse(`${name} is not where the ZIP's directory says it is`)
  const nameLength = view.getUint16(p + 26, true)
  // The local header names the entry again. One that names something else would let two programs
  // read two different files from the same bytes.
  if (!sameBytes(bytes.subarray(p + 30, p + 30 + nameLength), entry.nameBytes)) return refuse(`${name} has another name in its own header`)
  const from = p + 30 + nameLength + view.getUint16(p + 28, true)
  if (from + entry.packed > bytes.length) return refuse(`${name} runs past the end of the file`)
  const packed = bytes.subarray(from, from + entry.packed)

  let data: Uint8Array = packed
  if (entry.method === DEFLATED) {
    // Unpacking stops at the size the directory states (at least one byte, which zlib needs), so what is
    // made in memory is never more than that, and that is never more than MAX_ENTRY_BYTES.
    try {
      data = inflateRawSync(packed, { maxOutputLength: Math.max(1, entry.size) })
    } catch (err) {
      const tooBig = (err as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE'
      return refuse(tooBig ? `${name} unpacks to more than the ${entry.size} bytes it says` : `${name} is damaged: it does not unpack`)
    }
  }
  if (data.length !== entry.size) return refuse(`${name} is ${data.length} bytes, not the ${entry.size} it says`)
  if ((crc32(data) >>> 0) !== entry.crc) return refuse(`${name} is damaged: its checksum does not match`)
  return { ok: true, data }
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

function xmlOf(zip: Zip, entry: Entry): { ok: true; xml: string } | Refused {
  const unpacked = unpack(zip, entry)
  if ('why' in unpacked) return unpacked
  const data = unpacked.data
  // Office writes UTF-8. XML also allows UTF-16, which then starts with a byte order mark.
  const encoding = data[0] === 0xff && data[1] === 0xfe ? 'utf-16le' : data[0] === 0xfe && data[1] === 0xff ? 'utf-16be' : 'utf-8'
  return { ok: true, xml: new TextDecoder(encoding).decode(data) }
}

// ---------- the XML (ECMA-376 Part 1: WordprocessingML for Word, DrawingML for slides) ----------

// The elements that make the text. Everything else is markup: its attributes, and any text it holds,
// is never part of what comes back.
type Markup = {
  paragraph: string
  text: string
  tabs: string[]
  breaks: string[]
  cell: string
  row: string
  // Left out with all it holds.
  skip: (name: string, attrs: string) => boolean
}

const WORD: Markup = {
  paragraph: 'w:p', text: 'w:t', tabs: ['w:tab', 'w:ptab'], breaks: ['w:br', 'w:cr'], cell: 'w:tc', row: 'w:tr',
  // mc:Fallback: Word writes a text box twice, the second copy for old versions of Word.
  // w:tabs: a paragraph's tab stops are <w:tab> elements too, and are not tabs in the text.
  // w:del and w:moveFrom: text deleted, or moved away, while changes were tracked.
  skip: name => name === 'mc:Fallback' || name === 'w:tabs' || name === 'w:del' || name === 'w:moveFrom',
}

const SLIDE: Markup = {
  paragraph: 'a:p', text: 'a:t', tabs: [], breaks: ['a:br'], cell: 'a:tc', row: 'a:tr',
  // A slide number or a date is a field PowerPoint fills in by itself: the same on every slide, and not
  // something anyone wrote. The slide's number is in its heading already.
  skip: (name, attrs) => {
    if (name === 'mc:Fallback') return true
    if (name !== 'a:fld') return false
    const type = /\btype\s*=\s*(["'])(.*?)\1/.exec(attrs)?.[2] ?? ''
    return type === 'slidenum' || type.startsWith('datetime')
  },
}

type Token =
  | { kind: 'open'; name: string; attrs: string; empty: boolean }
  | { kind: 'close'; name: string }
  | { kind: 'text'; text: string; cdata: boolean }

// The tags and the text between them, in order. A ">" inside an attribute's quoted value does not end the
// tag, so no part of an attribute can be taken for text. Comments, processing instructions and
// declarations hold no text, and a declaration ends only at its own ">" (declarationEnd). A tag that
// never closes ends the scan.
function* tokens(xml: string): Generator<Token> {
  let at = 0
  while (at < xml.length) {
    const lt = xml.indexOf('<', at)
    if (lt < 0) {
      yield { kind: 'text', text: xml.slice(at), cdata: false }
      return
    }
    if (lt > at) yield { kind: 'text', text: xml.slice(at, lt), cdata: false }

    if (xml.startsWith('<![CDATA[', lt)) {
      const close = xml.indexOf(']]>', lt + 9)
      if (close < 0) return
      yield { kind: 'text', text: xml.slice(lt + 9, close), cdata: true }
      at = close + 3
      continue
    }
    let mark = ''
    let from = lt
    if (xml.startsWith('<!--', lt)) {
      mark = '-->'
      from = lt + 4
    } else if (xml.startsWith('<?', lt)) {
      mark = '?>'
      from = lt + 2
    } else if (xml.startsWith('<!', lt)) {
      const end = declarationEnd(xml, lt + 2)
      if (end < 0) return
      at = end
      continue
    }
    if (mark) {
      const close = xml.indexOf(mark, from)
      if (close < 0) return
      at = close + mark.length
      continue
    }

    let gt = lt + 1
    let quote = ''
    for (; gt < xml.length; gt++) {
      const c = xml[gt]
      if (quote) {
        if (c === quote) quote = ''
      } else if (c === '"' || c === '\'') quote = c
      else if (c === '>') break
    }
    if (gt >= xml.length) return
    const body = xml.slice(lt + 1, gt)
    at = gt + 1
    if (body.startsWith('/')) {
      yield { kind: 'close', name: body.slice(1).trim() }
      continue
    }
    const empty = body.endsWith('/')
    const inner = empty ? body.slice(0, -1) : body
    const space = inner.search(/\s/)
    yield { kind: 'open', name: space < 0 ? inner : inner.slice(0, space), attrs: space < 0 ? '' : inner.slice(space), empty }
  }
}

// Where a declaration such as <!DOCTYPE ...> ends: just past its own ">", or -1 when it never does. A ">"
// can also sit in its quoted values, in the comments and processing instructions of its [ ] list, or
// anywhere inside that list, and none of those end it. Ended at the first ">", the rest of an entity's
// value, which Word never shows, would be read as tags and its text taken for the document's. Each
// comment, instruction and value is stepped over whole, as a quote inside one of them opens no value.
// Inside the list, even markup no parser would take is the declaration's, up to the "]" that closes it.
function declarationEnd(xml: string, from: number): number {
  // How many "[" are open. A "]" with none open closes nothing.
  let depth = 0
  // A value, comment or instruction that never closes: nor does the declaration.
  for (let q = from; q < xml.length; q++) {
    const c = xml[q]
    if (c === '"' || c === '\'') {
      const close = xml.indexOf(c, q + 1)
      if (close < 0) return -1
      q = close
    } else if (xml.startsWith('<!--', q)) {
      const close = xml.indexOf('-->', q + 4)
      if (close < 0) return -1
      q = close + 2
    } else if (xml.startsWith('<?', q)) {
      const close = xml.indexOf('?>', q + 2)
      if (close < 0) return -1
      q = close + 1
    } else if (c === '[') depth++
    else if (c === ']' && depth > 0) depth--
    else if (c === '>' && depth === 0) return q + 1
  }
  return -1
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' }
// The five named entities XML has and characters by number. One pass, so "&amp;lt;" stays "&lt;" as
// written. Any other name is left as it is: XML without a DTD has no others.
function entities(s: string): string {
  if (!s.includes('&')) return s
  return s.replace(/&(?:#x([0-9a-fA-F]+)|#([0-9]+)|(amp|lt|gt|quot|apos));/g, (_, hex: string, decimal: string, name: string) => {
    if (name) return NAMED[name]
    const code = hex ? parseInt(hex, 16) : parseInt(decimal, 10)
    // Zero, half of a surrogate pair, or past the last character Unicode has: no character, so the
    // replacement mark (String.fromCodePoint would throw on the last).
    const valid = code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
    return valid ? String.fromCodePoint(code) : '�'
  })
}

// Tables inside tables keep their shape this many cells deep. Closing a cell goes over all the text inside
// it again, so with no bound a small file of a hundred thousand cells, one inside the next, would take
// minutes. A cell deeper than this is read as lines of the cell around it: its text is kept.
const MAX_NESTED_CELLS = 10

// The text of one XML part. A paragraph ends with a new line; a table's cells are joined by " | " and each
// row is a line; the paragraphs inside one cell are joined by " / " so the row stays one line.
function textOf(xml: string, m: Markup): string {
  // What is written goes to the innermost table cell open now, or to the document when none is.
  const sinks = ['']
  // The cells of each table row open now.
  const rows: string[][] = []
  // Cells open now past MAX_NESTED_CELLS, whose text goes to the cell around them.
  let deepCells = 0
  const write = (s: string) => { sinks[sinks.length - 1] += s }
  const endCell = (cell: string) => {
    // A line ends where tidy() ends one: at a new line, a carriage return, or the two together. A carriage
    // return left in the cell would become a new line in tidy(), after the row is joined, and split it.
    const lines = cell.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean)
    if (rows.length) rows[rows.length - 1].push(lines.join(' / '))
    else write(`${lines.join(' / ')}\n`)
  }
  const openCell = () => {
    if (sinks.length > MAX_NESTED_CELLS) deepCells++
    else sinks.push('')
  }
  const closeCell = () => {
    if (deepCells) {
      deepCells--
      write('\n')
    } else if (sinks.length > 1) endCell(sinks.pop()!)
  }
  const endRow = () => {
    const cells = rows.pop()
    if (cells) write(`${cells.join(' | ')}\n`)
  }

  // Text counts only right inside a text element, up to the next tag of any kind.
  let inText = false
  // The element being left out, and how deep inside it the scan is.
  let skipping = ''
  let depth = 0
  for (const t of tokens(xml)) {
    if (depth) {
      if (t.kind === 'open' && !t.empty && t.name === skipping) depth++
      else if (t.kind === 'close' && t.name === skipping) depth--
      continue
    }
    if (t.kind === 'text') {
      if (inText) write(t.cdata ? t.text : entities(t.text))
      continue
    }
    inText = t.kind === 'open' && t.name === m.text && !t.empty
    if (t.kind === 'close') {
      if (t.name === m.paragraph) write('\n')
      else if (t.name === m.cell) closeCell()
      else if (t.name === m.row) endRow()
      continue
    }
    if (m.skip(t.name, t.attrs)) {
      if (!t.empty) {
        skipping = t.name
        depth = 1
      }
      continue
    }
    if (m.tabs.includes(t.name)) write('\t')
    else if (m.breaks.includes(t.name)) write('\n')
    else if (t.name === m.paragraph && t.empty) write('\n')
    else if (t.name === m.cell) {
      if (t.empty) endCell('')
      else openCell()
    } else if (t.name === m.row && !t.empty) rows.push([])
  }
  // A damaged part may leave cells and rows open: their text is kept.
  while (sinks.length > 1) endCell(sinks.pop()!)
  while (rows.length) endRow()
  return sinks[0]
}

// Line ends made plain, control characters other than tab and new line dropped (the text goes into logs
// and a model's prompt, where they could hide or rewrite what is shown), spaces at line ends dropped, a
// run of blank lines made one, and the ends trimmed.
function tidy(s: string): string {
  const lines = s.replace(/\r\n?/g, '\n')
    .replace(/\p{Cc}/gu, c => (c === '\t' || c === '\n' ? c : ''))
    .split('\n')
    // trimEnd and not /[ \t]+$/gm: that expression goes over a run of spaces again from each of its
    // characters, so a small file with a long run of spaces before a letter would take minutes.
    .map(line => line.trimEnd())
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

function finish(text: string, cut: boolean): Result {
  if (text.length <= MAX_TEXT) return { ok: true, text, cut }
  // Not between the two halves of a character outside the first 65536, such as an emoji.
  const last = text.charCodeAt(MAX_TEXT - 1)
  const end = last >= 0xd800 && last <= 0xdbff ? MAX_TEXT - 1 : MAX_TEXT
  return { ok: true, text: text.slice(0, end), cut: true }
}

// ---------- Word ----------

function wordText(zip: Zip): Result {
  const main = zip.entries.get('word/document.xml')
  if (!main) return refuse('there is no word/document.xml in it, so it is not a Word document')
  const body = xmlOf(zip, main)
  if ('why' in body) return body

  // Footnotes and endnotes, after the body. Word keeps a file of them with only its separator lines in many
  // documents, so the heading is written only when there is text under it.
  const notes: string[] = []
  for (const key of ['word/footnotes.xml', 'word/endnotes.xml']) {
    const entry = zip.entries.get(key)
    if (!entry) continue
    const part = xmlOf(zip, entry)
    if ('why' in part) return part
    // Word puts a space after each note's number mark, which is not written here: so no note starts with one.
    const text = tidy(textOf(part.xml, WORD)).split('\n').map(line => line.trimStart()).join('\n')
    if (text) notes.push(text)
  }
  const parts = [tidy(textOf(body.xml, WORD)), ...(notes.length ? ['--- notes ---', ...notes] : [])]
  return finish(tidy(parts.join('\n')), false)
}

// ---------- PowerPoint ----------

// The notes part a slide's relationships name, as a key of the entries; null when they name none. Only
// the form PowerPoint writes is followed, and only into ppt/notesSlides/.
function notesTarget(rels: string): string | null {
  for (const t of tokens(rels)) {
    if (t.kind !== 'open' || t.name !== 'Relationship') continue
    if (!/\bType\s*=\s*["'][^"']*\/notesSlide["']/.test(t.attrs)) continue
    const target = /\bTarget\s*=\s*["'](?:\.\.\/|\/ppt\/)notesSlides\/notesSlide(\d+)\.xml["']/i.exec(t.attrs)
    return target ? `ppt/notesslides/notesslide${target[1]}.xml` : null
  }
  return null
}

function slidesText(zip: Zip): Result {
  if (!zip.entries.has('ppt/presentation.xml')) return refuse('there is no ppt/presentation.xml in it, so it is not a PowerPoint file')
  // By number, so slide 10 comes after slide 2 and not after slide 1.
  const slides = [...zip.entries.keys()]
    .map(key => /^ppt\/slides\/slide(\d+)\.xml$/.exec(key))
    .filter(match => match !== null)
    .map(match => ({ key: match[0], digits: match[1], number: Number(match[1]) }))
    .sort((a, b) => a.number - b.number || (a.key < b.key ? -1 : 1))

  let spent = 0
  // True when slides are left unread: the text is then not all there, whatever its length.
  let stopped = false
  // Unpacks one entry, unless that would pass MAX_TOTAL_BYTES for this file: then null, and nothing more is read.
  const take = (entry: Entry) => {
    if (spent + entry.size > MAX_TOTAL_BYTES) {
      stopped = true
      return null
    }
    spent += entry.size
    return xmlOf(zip, entry)
  }

  const parts: string[] = []
  // The length of the text so far, as the parts joined by new lines.
  let length = 0
  for (const slide of slides) {
    // MAX_TEXT is reached: the next slide's heading alone would pass it.
    if (length >= MAX_TEXT) {
      stopped = true
      break
    }
    const xml = take(zip.entries.get(slide.key)!)
    if (!xml) break
    if ('why' in xml) return xml

    // PowerPoint numbers notes parts on their own: slide 3's notes can be notesSlide1.xml. The slide's
    // relationships say which is its own; without that file, the one with the slide's number.
    let notesKey: string | null = `ppt/notesslides/notesslide${slide.digits}.xml`
    const relsEntry = zip.entries.get(`ppt/slides/_rels/slide${slide.digits}.xml.rels`)
    if (relsEntry) {
      const rels = take(relsEntry)
      if (!rels) break
      if ('why' in rels) return rels
      notesKey = notesTarget(rels.xml)
    }
    let notes = ''
    const notesEntry = notesKey ? zip.entries.get(notesKey) : undefined
    if (notesEntry) {
      const part = take(notesEntry)
      if (!part) break
      if ('why' in part) return part
      notes = tidy(textOf(part.xml, SLIDE))
    }

    const text = tidy(textOf(xml.xml, SLIDE))
    const part = [`--- slide ${slide.number} ---`, ...(text ? [text] : []), ...(notes ? ['notes:', notes] : [])].join('\n')
    length += (parts.length ? 1 : 0) + part.length
    parts.push(part)
  }
  return finish(tidy(parts.join('\n')), stopped)
}
