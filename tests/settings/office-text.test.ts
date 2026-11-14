// The text of a Word or PowerPoint file from the game's repository (settings-app/lib/office-text.ts,
// docs/ADR-015-game-repo-for-progress.md). Every .docx and .pptx here is built byte by byte with the small
// ZIP writer below, whose checksum is worked out here and not by the code under test. A file from the
// repository is not trusted, so many of these are files that must be refused, each for its own reason.
import './setup'
import { describe, expect, test } from 'bun:test'
import { deflateRawSync } from 'node:zlib'
import { MAX_ENTRY_BYTES, MAX_TEXT, officeText } from '../../settings-app/lib/office-text'

// ---------- a ZIP writer (PKWARE's APPNOTE.TXT, 4.3) ----------

// One entry. `method` 8 (the default) deflates the bytes, 0 stores them, any other number stores them under
// that method. The rest make a broken or hostile file: a size, checksum, flag or packed data that lies, an
// extra block, another name in the local header.
type Item = { name: string; data: string | Uint8Array; method?: number; size?: number; crc?: number; flags?: number; extra?: Uint8Array; localName?: string; packed?: Uint8Array }

const encode = (s: string) => new TextEncoder().encode(s)
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

function zip(items: Item[]): Uint8Array {
  const locals: Uint8Array[] = []
  const directory: Uint8Array[] = []
  let offset = 0
  for (const item of items) {
    const raw = typeof item.data === 'string' ? encode(item.data) : item.data
    const method = item.method ?? 8
    const packed = item.packed ?? (method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw)
    const name = encode(item.name)
    const localName = encode(item.localName ?? item.name)
    const extra = item.extra ?? new Uint8Array(0)
    const crc = item.crc ?? crc32(raw)
    const size = item.size ?? raw.length

    const local = new Uint8Array(30 + localName.length + packed.length)
    const l = new DataView(local.buffer)
    l.setUint32(0, 0x04034b50, true)
    l.setUint16(4, 20, true)
    l.setUint16(6, item.flags ?? 0, true)
    l.setUint16(8, method, true)
    l.setUint32(14, crc, true)
    l.setUint32(18, packed.length, true)
    l.setUint32(22, size, true)
    l.setUint16(26, localName.length, true)
    local.set(localName, 30)
    local.set(packed, 30 + localName.length)

    const entry = new Uint8Array(46 + name.length + extra.length)
    const d = new DataView(entry.buffer)
    d.setUint32(0, 0x02014b50, true)
    d.setUint16(4, 20, true)
    d.setUint16(6, 20, true)
    d.setUint16(8, item.flags ?? 0, true)
    d.setUint16(10, method, true)
    d.setUint32(16, crc, true)
    d.setUint32(20, packed.length, true)
    d.setUint32(24, size, true)
    d.setUint16(28, name.length, true)
    d.setUint16(30, extra.length, true)
    d.setUint32(42, offset, true)
    entry.set(name, 46)
    entry.set(extra, 46 + name.length)

    locals.push(local)
    directory.push(entry)
    offset += local.length
  }
  const end = new Uint8Array(22)
  const e = new DataView(end.buffer)
  e.setUint32(0, 0x06054b50, true)
  e.setUint16(8, items.length, true)
  e.setUint16(10, items.length, true)
  e.setUint32(12, directory.reduce((n, entry) => n + entry.length, 0), true)
  e.setUint32(16, offset, true)
  return concat([...locals, ...directory, end])
}

// The end record is the last 22 bytes of these files (they have no comment); the directory starts where it says.
const endOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset + bytes.length - 22, 22)
const firstEntryOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset + endOf(bytes).getUint32(16, true))
// An extra block: an id, a length and that many bytes.
function block(id: number, length: number): Uint8Array {
  const b = new Uint8Array(4 + length)
  const v = new DataView(b.buffer)
  v.setUint16(0, id, true)
  v.setUint16(2, length, true)
  return b
}

// ---------- Word and PowerPoint files ----------

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"'
const wordXml = (body: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${W}><w:body>${body}<w:sectPr w:rsidR="00A1"/></w:body></w:document>`
const p = (...runs: string[]) => `<w:p w:rsidR="00A1" w:rsidRDefault="00B2"><w:pPr><w:pStyle w:val="Normal"/></w:pPr>${runs.join('')}</w:p>`
const r = (text: string) => `<w:r><w:rPr><w:b/><w:lang w:val="th-TH"/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`
// A .docx: its body, other entries, and changes to the entry of word/document.xml.
const docx = (body: string, more: Item[] = [], main: Partial<Item> = {}) => zip([
  { name: '[Content_Types].xml', data: '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>' },
  { name: 'word/document.xml', data: wordXml(body), ...main },
  ...more,
])
const notesPart = (kind: 'footnote' | 'endnote', ...texts: string[]) => `<w:${kind}s ${W}>`
  + `<w:${kind} w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:${kind}>`
  + `<w:${kind} w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:${kind}>`
  + texts.map((t, i) => `<w:${kind} w:id="${i + 1}"><w:p><w:r><w:${kind}Ref/></w:r>${r(` ${t}`)}</w:p></w:${kind}>`).join('')
  + `</w:${kind}s>`

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"'
const a = (text: string) => `<a:r><a:rPr lang="en-US" dirty="0"/><a:t>${text}</a:t></a:r>`
// A shape with a text box, as PowerPoint writes one: each string is a paragraph's inner markup.
const shape = (placeholder: string, ...paragraphs: string[]) => `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Shape 1"/><p:cNvSpPr/><p:nvPr><p:ph type="${placeholder}"/></p:nvPr></p:nvSpPr>`
  + `<p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs.map(x => `<a:p>${x}<a:endParaRPr lang="en-US"/></a:p>`).join('')}</p:txBody></p:sp>`
const slideXml = (...shapes: string[]) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld ${NS}><p:cSld><p:spTree>${shapes.join('')}</p:spTree></p:cSld></p:sld>`
const slide = (n: number, ...texts: string[]): Item => ({ name: `ppt/slides/slide${n}.xml`, data: slideXml(shape('body', ...texts.map(a))) })
// A notes page as PowerPoint writes it: the slide's picture, the notes, and the slide's number as a field.
const notesXml = (...texts: string[]) => `<p:notes ${NS}><p:cSld><p:spTree>${shape('sldImg')}${shape('body', ...texts.map(a))}`
  + `${shape('sldNum', '<a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="en-US"/><a:t>7</a:t></a:fld>')}</p:spTree></p:cSld></p:notes>`
const notes = (n: number, ...texts: string[]): Item => ({ name: `ppt/notesSlides/notesSlide${n}.xml`, data: notesXml(...texts) })
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
// A slide's relationships: its layout, and its notes when a target is given.
const rels = (n: number, notesTarget?: string): Item => ({
  name: `ppt/slides/_rels/slide${n}.xml.rels`,
  data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout2.xml"/>`
    + (notesTarget ? `<Relationship Id="rId2" Type="${REL}/notesSlide" Target="${notesTarget}"/>` : '')
    + '</Relationships>',
})
const pptx = (items: Item[]) => zip([{ name: 'ppt/presentation.xml', data: `<p:presentation ${NS}/>` }, ...items])

// ---------- reading ----------

function read(bytes: Uint8Array, kind: 'docx' | 'pptx' = 'docx') {
  const out = officeText(bytes, kind)
  if ('why' in out) throw new Error(out.why)
  return out
}
const textOf = (bytes: Uint8Array, kind: 'docx' | 'pptx' = 'docx') => read(bytes, kind).text
function why(bytes: Uint8Array, kind: 'docx' | 'pptx' = 'docx'): string {
  const out = officeText(bytes, kind)
  return 'why' in out ? out.why : '(read, not refused)'
}

test('the limits are the ones agreed: 8 MB unpacked per entry, 200,000 characters of text', () => {
  expect(MAX_ENTRY_BYTES).toBe(8 * 1024 * 1024)
  expect(MAX_TEXT).toBe(200_000)
})

describe('Word', () => {
  test('paragraphs in order, one a line, the runs of one paragraph joined', () => {
    expect(read(docx(p(r('first')) + p(r('second'), r(' part'))))).toEqual({ ok: true, text: 'first\nsecond part', cut: false })
  })

  test('a tab, a line break and a carriage return inside a paragraph; the tab stops of a paragraph are not tabs', () => {
    // Not the first line: the trim at the very start would hide tabs that should not be there.
    const body = p(r('first')) + '<w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="720"/><w:tab w:val="right" w:pos="9000"/></w:tabs></w:pPr>'
      + '<w:r><w:t>name</w:t><w:tab/><w:t>value</w:t><w:br/><w:t>next line</w:t><w:cr/><w:t>last</w:t>'
      + '<w:ptab w:relativeTo="margin" w:alignment="right" w:leader="none"/><w:t>end</w:t></w:r></w:p>'
    expect(textOf(docx(body))).toBe('first\nname\tvalue\nnext line\nlast\tend')
  })

  test('a table: its cells joined by " | ", a row a line, the paragraphs of one cell joined by " / "', () => {
    const cell = (...paragraphs: string[]) => `<w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr>${paragraphs.join('')}</w:tc>`
    const table = '<w:tbl><w:tblPr><w:tblStyle w:val="Grid"/></w:tblPr><w:tblGrid><w:gridCol w:w="2000"/></w:tblGrid>'
      + `<w:tr>${cell(p(r('A')))}${cell(p(r('B')))}</w:tr>`
      + `<w:tr>${cell(p(r('C1')), p(), p(r('C2')))}<w:tc/>${cell(p(r('D')))}</w:tr></w:tbl>`
    expect(textOf(docx(p(r('before')) + table + p(r('after'))))).toBe('before\nA | B\nC1 / C2 |  | D\nafter')
    // A carriage return ends a line in a cell as a new line does, by reference or as written, alone or before a
    // new line: the row still stays one line.
    const returns = `<w:tbl><w:tr>${cell(p(r('E1&#13;E2')))}${cell(p(r('F1\r\nF2')), p(r('F3&#13;&#10;F4')))}</w:tr></w:tbl>`
    expect(textOf(docx(p(r('before')) + returns))).toBe('before\nE1 / E2 | F1 / F2 / F3 / F4')
  })

  test('the five named entities and characters by number, each decoded once', () => {
    expect(textOf(docx(p(r('&amp; &lt;b&gt; &quot;q&quot; &apos;s&apos; &#65;&#x42; &amp;lt; &#x1F600; &nbsp;'))))).toBe('& <b> "q" \'s\' AB &lt; \u{1F600} &nbsp;')
    // Zero, half a surrogate pair and past the last character are no character.
    expect(textOf(docx(p(r('[&#0;][&#xD800;][&#x110000;][&#99999999999;]'))))).toBe('[�][�][�][�]')
  })

  test('a CDATA section is text as written; comments, processing instructions and declarations are not text', () => {
    const body = '<!DOCTYPE x [<!ENTITY e "SECRET1">]><w:p><w:r><w:t><![CDATA[a &amp; <b>]]></w:t></w:r></w:p>'
      + '<!-- <w:p><w:r><w:t>SECRET2</w:t></w:r></w:p> --><?pi <w:t>SECRET3</w:t>?>' + p(r('after'))
    const text = textOf(docx(body))
    expect(text).toBe('a &amp; <b>\nafter')
  })

  test('a declaration ends at its own ">", not at one in its quoted values, its comments and processing instructions, or its [ ] list', () => {
    // A DOCTYPE in front of the root, where XML allows one. Word never shows what it holds, so none of it may
    // come out, though some of it is written to look like the document's text.
    const declared = (doctype: string) => docx('', [], { data: wordXml(p(r('visible'))).replace('\n<w:document', `\n${doctype}<w:document`) })
    const hidden = (n: number) => `<w:p><w:r><w:t>HIDDEN${n}</w:t></w:r></w:p>`
    // A ">" in an entity's value, quoted either way, and in the declaration's own system identifier.
    expect(textOf(declared(`<!DOCTYPE w:document [<!ENTITY e "${hidden(1)}"><!ENTITY f '${hidden(2)}'>]>`))).toBe('visible')
    expect(textOf(declared(`<!DOCTYPE w:document SYSTEM "${hidden(3)}">`))).toBe('visible')
    // A quote in a comment or a processing instruction in the list opens no value. If it did, that value would
    // close at the entity's first quote, and the "]" inside the entity's value would close the list.
    expect(textOf(declared(`<!DOCTYPE w:document [<!-- don't --><!ENTITY e '] ${hidden(4)}'>]>`))).toBe('visible')
    expect(textOf(declared(`<!DOCTYPE w:document [<?pi don't ?><!ENTITY e '] ${hidden(5)}'>]>`))).toBe('visible')
    // Markup no parser would take in the list is still the declaration's, up to the "]" that closes the list;
    // a stray "]" in front of the list does not close a list that has not opened.
    expect(textOf(declared(`<!DOCTYPE w:document [<!ELEMENT e ANY>${hidden(6)}]>`))).toBe('visible')
    expect(textOf(declared(`<!DOCTYPE w:document ] [<!ELEMENT e ANY>${hidden(7)}]>`))).toBe('visible')
    // A "]" inside a comment does not close the list.
    expect(textOf(declared(`<!DOCTYPE w:document [<!-- ] --><!ENTITY e "${hidden(9)}">]>`))).toBe('visible')
    // A declaration whose value, comment, instruction or list never closes ends the scan; the text before it is kept.
    const before = (rest: string) => docx('', [], { data: `<w:document ${W}><w:body>${p(r('before'))}${rest}` })
    for (const rest of ['<!DOCTYPE x SYSTEM "open', '<!DOCTYPE x [<!-- open', '<!DOCTYPE x [<?pi open', `<!DOCTYPE x [<!ENTITY e "v">${hidden(10)}`]) {
      expect(textOf(before(rest))).toBe('before')
    }
    // A slide is read the same way.
    const slideData = slideXml(shape('body', a('visible'))).replace('\n<p:sld', `\n<!DOCTYPE p:sld [<!ENTITY e "<a:p>${a('HIDDEN8')}</a:p>">]><p:sld`)
    expect(textOf(pptx([{ name: 'ppt/slides/slide1.xml', data: slideData }]), 'pptx')).toBe('--- slide 1 ---\nvisible')
  })

  test('only the text of text elements comes out: attributes, field codes, deleted text and stray markup do not', () => {
    const body = '<w:p w:rsidR="SECRET1"><w:r><w:rPr><w:rFonts w:ascii="SECRET2"/></w:rPr>'
      + '<w:t xml:space="preserve" w:x="SECRET3 > not text" w:y=\'SECRET4 > "nor this"\'>shown</w:t>SECRET12</w:r>'
      + '<w:r><w:instrText xml:space="preserve"> PAGE SECRET5 </w:instrText></w:r>'
      + '<w:del w:id="1" w:author="SECRET6"><w:r><w:delText>SECRET7</w:delText></w:r><w:r><w:t>SECRET8</w:t></w:r></w:del>'
      + 'stray SECRET9<w:r><w:t/>SECRET10</w:r><w:r><w:t>, and<w:x/>SECRET11</w:t></w:r><w:r><w:t> more</w:t></w:r></w:p>'
    const text = textOf(docx(body))
    expect(text).toBe('shown, and more')
    expect(text).not.toContain('SECRET')
  })

  test('a text box Word writes twice is read once, and text moved with changes tracked is read where it went', () => {
    const box = '<mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wps:txbx><w:txbxContent><w:p><w:r><w:t>box</w:t></w:r></w:p></w:txbxContent></wps:txbx></w:drawing></mc:Choice>'
      + '<mc:Fallback><w:pict><mc:AlternateContent><mc:Fallback>inner</mc:Fallback></mc:AlternateContent>'
      + '<v:textbox><w:txbxContent><w:p><w:r><w:t>box</w:t></w:r></w:p></w:txbxContent></v:textbox></w:pict></mc:Fallback></mc:AlternateContent>'
    const moved = '<w:moveFrom w:id="1" w:author="A"><w:r><w:t>moved </w:t></w:r></w:moveFrom><w:r><w:t>stays </w:t></w:r>'
      + '<w:moveTo w:id="2" w:author="A"><w:r><w:t>moved</w:t></w:r></w:moveTo>'
    // The box's own paragraph ends, then the paragraph it sits in: a blank line between.
    expect(textOf(docx(`<w:p><w:r>${box}</w:r></w:p><w:p>${moved}</w:p>`))).toBe('box\n\nstays moved')
  })

  test('a run of blank lines is one blank line; spaces at line ends and control characters go; line ends are plain', () => {
    const body = p(r('a')) + p() + p() + p(r('   ')) + p() + `${p(r('b  '))}<w:p/><w:p/>${p(r('c&#7;d&#x1B;[31me&#x9F;'))}${p(r('g&#13;&#10;h&#13;i'))}`
    expect(textOf(docx(body))).toBe('a\n\nb\n\ncd[31me\ng\nh\ni')
  })

  test('footnotes and endnotes follow the body under "--- notes ---"; a notes file of separators alone adds nothing', () => {
    const both = docx(p(r('body')), [
      { name: 'word/footnotes.xml', data: notesPart('footnote', 'A footnote.') },
      { name: 'word/endnotes.xml', data: notesPart('endnote', 'An endnote.', 'Another.') },
    ])
    expect(textOf(both)).toBe('body\n--- notes ---\nA footnote.\nAn endnote.\nAnother.')
    expect(textOf(docx(p(r('body')), [{ name: 'word/footnotes.xml', data: notesPart('footnote') }]))).toBe('body')
    expect(textOf(docx(p(r('body')), [{ name: 'word/endnotes.xml', data: notesPart('endnote', 'Only an endnote.') }]))).toBe('body\n--- notes ---\nOnly an endnote.')
  })

  test('tables inside tables keep their shape; past ten deep a cell\'s text stays in the cell around it', () => {
    const nested = (levels: number, inner: string): string => (levels === 0 ? inner : `<w:tbl><w:tr><w:tc>${nested(levels - 1, inner)}</w:tc></w:tr></w:tbl>`)
    const outer = (inner: string) => `<w:tbl><w:tr><w:tc>${inner}</w:tc><w:tc>${p(r('side'))}</w:tc></w:tr></w:tbl>`
    expect(textOf(docx(outer(nested(2, p(r('deep'))))))).toBe('deep | side')
    expect(textOf(docx(outer(nested(12, p(r('deep')) + p(r('deeper'))))))).toBe('deep / deeper | side')
    // Two deep cells with no paragraph of their own still do not run together.
    expect(textOf(docx(outer(nested(12, '<w:tc><w:r><w:t>a</w:t></w:r></w:tc><w:tc><w:r><w:t>b</w:t></w:r></w:tc>'))))).toBe('a / b | side')
  })

  test('a part cut off inside a table, or a cell outside any row, keeps its text', () => {
    const cutOff = `<w:document ${W}><w:body><w:tbl><w:tr><w:tc><w:p><w:r><w:t>first</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>left open`
    expect(textOf(docx('', [], { data: cutOff }))).toBe('first | left open')
    expect(textOf(docx(`<w:tc>${p(r('lone'))}</w:tc>${p(r('after'))}`))).toBe('lone\nafter')
  })

  test('a damaged notes part refuses the file: what is wrong is not passed over', () => {
    expect(why(docx(p(r('body')), [{ name: 'word/footnotes.xml', data: notesPart('footnote', 'x'), crc: 1 }]))).toBe('word/footnotes.xml is damaged: its checksum does not match')
  })

  test('UTF-16 with a byte order mark is read as well as UTF-8', () => {
    const xml = wordXml(p(r('สวัสดี UTF-16')))
    const little = concat([new Uint8Array([0xff, 0xfe]), new Uint8Array(Buffer.from(xml, 'utf16le'))])
    const big = concat([new Uint8Array([0xfe, 0xff]), new Uint8Array(Buffer.from(xml, 'utf16le').swap16())])
    expect(textOf(docx('', [], { data: little }))).toBe('สวัสดี UTF-16')
    expect(textOf(docx('', [], { data: big }))).toBe('สวัสดี UTF-16')
    expect(textOf(docx('', [], { data: concat([new Uint8Array([0xef, 0xbb, 0xbf]), encode(xml)]) }))).toBe('สวัสดี UTF-16')
  })

  test('a .docx with no word/document.xml is refused, and so is a .pptx read as a .docx', () => {
    expect(why(zip([{ name: 'word/styles.xml', data: '<w:styles/>' }]))).toBe('there is no word/document.xml in it, so it is not a Word document')
    expect(why(pptx([slide(1, 'x')]))).toContain('no word/document.xml')
  })
})

describe('PowerPoint', () => {
  test('slides in the order of their numbers, 1, 2, 10 and not 1, 10, 2, each under its own heading', () => {
    const deck = pptx([slide(10, 'ten'), slide(1, 'one'), slide(2, 'two', 'two again')])
    expect(read(deck, 'pptx')).toEqual({ ok: true, text: '--- slide 1 ---\none\n--- slide 2 ---\ntwo\ntwo again\n--- slide 10 ---\nten', cut: false })
  })

  test('a slide\'s notes are the part its relationships name; without that file, the notes part with its number', () => {
    // As PowerPoint numbers them: slide 2 has the first notes page. Slide 1's relationships name none, so
    // notesSlide1.xml is not slide 1's. Slide 3 has no relationships file. Slide 4's point outside the notes.
    const deck = pptx([
      slide(1, 'one'), rels(1),
      slide(2, 'two'), rels(2, '../notesSlides/notesSlide1.xml'), notes(1, 'notes of two', 'more of two'),
      slide(3, 'three'), notes(3, 'notes of three'),
      slide(4, 'four'), rels(4, '../slides/slide1.xml'),
      slide(5, 'five'), rels(5, '/ppt/notesSlides/notesSlide5.xml'), notes(5, 'notes of five'),
    ])
    expect(textOf(deck, 'pptx')).toBe([
      '--- slide 1 ---', 'one',
      '--- slide 2 ---', 'two', 'notes:', 'notes of two', 'more of two',
      '--- slide 3 ---', 'three', 'notes:', 'notes of three',
      '--- slide 4 ---', 'four',
      '--- slide 5 ---', 'five', 'notes:', 'notes of five',
    ].join('\n'))
  })

  test('the slide number and date fields, the notes page\'s picture of the slide and notes left blank add nothing', () => {
    const title = shape('title', a('Title'), `${a('Made ')}<a:fld id="{1}" type="datetime1"><a:rPr lang="en-US"/><a:t>11/14/2026</a:t></a:fld>`)
    const number = shape('sldNum', '<a:fld id="{2}" type="slidenum"><a:rPr lang="en-US"/><a:t>1</a:t></a:fld>')
    const deck = pptx([{ name: 'ppt/slides/slide1.xml', data: slideXml(title, number) }, notes(1, ' ')])
    expect(textOf(deck, 'pptx')).toBe('--- slide 1 ---\nTitle\nMade')
    // A field that is not a number or a date is text someone chose.
    const other = shape('body', '<a:fld id="{3}" type="other"><a:t>kept</a:t></a:fld>')
    expect(textOf(pptx([{ name: 'ppt/slides/slide1.xml', data: slideXml(other) }]), 'pptx')).toBe('--- slide 1 ---\nkept')
  })

  test('a line break, a table, and a shape the deck writes twice', () => {
    const lines = shape('body', `${a('line one')}<a:br><a:rPr lang="en-US"/></a:br>${a('line two')}`)
    const tc = (text: string) => `<a:tc><a:txBody><a:bodyPr/><a:p>${a(text)}</a:p></a:txBody><a:tcPr/></a:tc>`
    const table = `<p:graphicFrame><a:graphic><a:graphicData><a:tbl><a:tblGrid><a:gridCol w="100"/></a:tblGrid><a:tr h="370">${tc('key')}${tc('value')}</a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>`
    const twice = `<mc:AlternateContent><mc:Choice Requires="p14">${shape('body', a('choice'))}</mc:Choice><mc:Fallback>${shape('body', a('choice'))}</mc:Fallback></mc:AlternateContent>`
    expect(textOf(pptx([{ name: 'ppt/slides/slide1.xml', data: slideXml(lines, table, twice) }]), 'pptx')).toBe('--- slide 1 ---\nline one\nline two\nkey | value\nchoice')
  })

  test('a deck with no slides is an empty text; a file with no ppt/presentation.xml is not a deck', () => {
    expect(read(pptx([]), 'pptx')).toEqual({ ok: true, text: '', cut: false })
    expect(why(zip([slide(1, 'x')]), 'pptx')).toBe('there is no ppt/presentation.xml in it, so it is not a PowerPoint file')
    expect(why(docx(p(r('x'))), 'pptx')).toContain('no ppt/presentation.xml')
  })

  test('a damaged slide, relationships file or notes page refuses the deck', () => {
    expect(why(pptx([{ ...slide(1, 'x'), crc: 1 }]), 'pptx')).toBe('ppt/slides/slide1.xml is damaged: its checksum does not match')
    expect(why(pptx([slide(1, 'x'), { ...rels(1), crc: 1 }]), 'pptx')).toBe('ppt/slides/_rels/slide1.xml.rels is damaged: its checksum does not match')
    expect(why(pptx([slide(1, 'x'), { ...notes(1, 'y'), crc: 1 }]), 'pptx')).toBe('ppt/notesSlides/notesSlide1.xml is damaged: its checksum does not match')
  })

  test('past 64 MB of XML from one deck no more slides are read, and the text is marked cut', () => {
    // Nine slides of 7.5 MB each: eight fit in 64 MB, the ninth does not. The filler is a comment, which holds no text.
    const filler = `<!--${' '.repeat(7.5 * 1024 * 1024)}-->`
    const data = encode(slideXml(filler, shape('body', a('big'))))
    const crc = crc32(data)
    const deck = pptx(Array.from({ length: 9 }, (_, i) => ({ name: `ppt/slides/slide${i + 1}.xml`, data, crc })))
    const out = read(deck, 'pptx')
    expect(out.cut).toBe(true)
    expect(out.text).toContain('--- slide 8 ---\nbig')
    expect(out.text).not.toContain('--- slide 9 ---')
  })

  test('the same counts the relationships and notes of a slide: a notes page past the 64 MB is not read', () => {
    // Eight slides of 7.5 MB are 60 MB; the eighth slide's notes page of 7.5 MB more would pass 64 MB.
    const filler = `<!--${' '.repeat(7.5 * 1024 * 1024)}-->`
    const data = encode(slideXml(filler, shape('body', a('big'))))
    const crc = crc32(data)
    const slides = Array.from({ length: 8 }, (_, i): Item => ({ name: `ppt/slides/slide${i + 1}.xml`, data, crc }))
    const bigNotes: Item = { name: 'ppt/notesSlides/notesSlide8.xml', data, crc }
    const out = read(pptx([...slides, rels(8, '../notesSlides/notesSlide8.xml'), bigNotes]), 'pptx')
    expect(out.cut).toBe(true)
    expect(out.text).toContain('--- slide 7 ---')
    expect(out.text).not.toContain('--- slide 8 ---')
  })
})

describe('the cut at MAX_TEXT', () => {
  test('a text longer than MAX_TEXT is cut there and marked; one of exactly MAX_TEXT is whole', () => {
    const exact = read(docx(p(r('x'.repeat(MAX_TEXT)))))
    expect([exact.text.length, exact.cut]).toEqual([MAX_TEXT, false])
    const long = read(docx(p(r('y'.repeat(MAX_TEXT + 10)))))
    expect([long.text.length, long.cut]).toEqual([MAX_TEXT, true])
  })

  test('the cut does not split a character such as an emoji into two halves', () => {
    const out = read(docx(p(r(`${'x'.repeat(MAX_TEXT - 1)}\u{1F600}tail`))))
    expect([out.text.length, out.cut, out.text.endsWith('x')]).toEqual([MAX_TEXT - 1, true, true])
  })

  test('a deck that reaches MAX_TEXT with slides left stops reading them and is marked cut, also at exactly MAX_TEXT', () => {
    const heading = '--- slide 1 ---\n'
    const deck = pptx([slide(1, 'z'.repeat(MAX_TEXT - heading.length)), slide(2, 'two')])
    const out = read(deck, 'pptx')
    expect([out.text.length, out.cut, out.text.includes('two')]).toEqual([MAX_TEXT, true, false])
  })
})

describe('the ZIP', () => {
  test('an entry stored and an entry deflated are both read, as is a byte view into a bigger buffer', () => {
    expect(textOf(docx(p(r('stored')), [], { method: 0 }))).toBe('stored')
    expect(textOf(docx(p(r('deflated')), [], { method: 8 }))).toBe('deflated')
    const file = docx(p(r('in a view')))
    expect(textOf(new Uint8Array(Buffer.concat([Buffer.alloc(100, 7), file]).subarray(100)))).toBe('in a view')
  })

  test('an empty entry, deflated or stored, is read as no text', () => {
    // zlib will not unpack into no room at all, so an entry that says it holds nothing is still read.
    expect(read(docx('', [], { data: new Uint8Array(0) }))).toEqual({ ok: true, text: '', cut: false })
    expect(read(docx('', [], { data: new Uint8Array(0), method: 0 }))).toEqual({ ok: true, text: '', cut: false })
  })

  test('a comment after the end record and extra blocks other than ZIP64 are allowed', () => {
    const file = docx(p(r('with comment')))
    endOf(file).setUint16(20, 5, true)
    expect(textOf(concat([file, encode('hello')]))).toBe('with comment')
    expect(textOf(docx(p(r('with extras')), [], { extra: concat([block(0x5455, 5), block(0x7875, 11)]) }))).toBe('with extras')
  })

  test('the zip bomb: an entry that says it is small but unpacks past MAX_ENTRY_BYTES is stopped at what it says', () => {
    const bomb = new Uint8Array(MAX_ENTRY_BYTES + 1024 * 1024)
    expect(why(docx('', [], { data: bomb, size: 100, crc: 0 }))).toBe('word/document.xml unpacks to more than the 100 bytes it says')
  })

  test('an entry that says it unpacks past MAX_ENTRY_BYTES is refused before it is unpacked; one of exactly that is read', () => {
    expect(why(docx(p(r('x')), [], { size: MAX_ENTRY_BYTES + 1 }))).toBe('word/document.xml says it unpacks to 8388609 bytes, more than the 8 MB that is read')
    const xml = wordXml(p(r('at the limit')))
    const padded = xml.replace('<w:document', `<!--${' '.repeat(MAX_ENTRY_BYTES - xml.length - 7)}--><w:document`)
    expect(encode(padded).length).toBe(MAX_ENTRY_BYTES)
    expect(textOf(docx('', [], { data: padded }))).toBe('at the limit')
  })

  test('an entry whose real size is not the size it says is refused, stored or deflated', () => {
    const real = encode(wordXml(p(r('x')))).length
    expect(why(docx(p(r('x')), [], { size: real + 5 }))).toBe(`word/document.xml is ${real} bytes, not the ${real + 5} it says`)
    expect(why(docx(p(r('x')), [], { method: 0, size: real - 1 }))).toBe(`word/document.xml is ${real} bytes, not the ${real - 1} it says`)
    expect(why(docx(p(r('x')), [], { size: real - 1 }))).toBe(`word/document.xml unpacks to more than the ${real - 1} bytes it says`)
  })

  test('a damaged entry is refused: a checksum that does not match, data that does not unpack', () => {
    expect(why(docx(p(r('x')), [], { crc: 12345 }))).toBe('word/document.xml is damaged: its checksum does not match')
    expect(why(docx(p(r('x')), [], { packed: new Uint8Array([1, 2, 3, 4, 5]) }))).toBe('word/document.xml is damaged: it does not unpack')
  })

  test('ZIP64 is refused: by the end record, by a locator in front of it, or by an entry', () => {
    const ZIP64 = 'this is a ZIP64 file, which is not read'
    const counted = docx(p(r('x')))
    endOf(counted).setUint16(8, 0xffff, true)
    endOf(counted).setUint16(10, 0xffff, true)
    expect(why(counted)).toBe(ZIP64)
    const plain = docx(p(r('x')))
    const locator = new Uint8Array(20)
    new DataView(locator.buffer).setUint32(0, 0x07064b50, true)
    expect(why(concat([plain.subarray(0, plain.length - 22), locator, plain.subarray(plain.length - 22)]))).toBe(ZIP64)
    expect(why(docx(p(r('x')), [], { extra: concat([block(0x5455, 5), block(0x0001, 16)]) }))).toBe(ZIP64)
    expect(why(docx(p(r('x')), [], { size: 0xffffffff }))).toBe(ZIP64)
    // An entry's offset, or the number of the disk it starts on, at its highest value: the real one is in ZIP64.
    const offset = docx(p(r('x')))
    firstEntryOf(offset).setUint32(42, 0xffffffff, true)
    expect(why(offset)).toBe(ZIP64)
    const disk = docx(p(r('x')))
    firstEntryOf(disk).setUint16(34, 0xffff, true)
    expect(why(disk)).toBe(ZIP64)
  })

  test('an encrypted entry, or one packed another way, is refused', () => {
    expect(why(docx(p(r('x')), [], { flags: 0x01 }))).toBe('word/document.xml is encrypted')
    expect(why(docx(p(r('x')), [], { flags: 0x40 }))).toBe('word/document.xml is encrypted')
    expect(why(docx(p(r('x')), [], { method: 12 }))).toBe('word/document.xml is packed with method 12: only stored (0) and deflate (8) are read')
  })

  test('what is not a ZIP is refused with the reason', () => {
    const NOT_ZIP = 'this is not a ZIP file, so it is not a .docx or .pptx'
    expect(why(new Uint8Array(0))).toBe(NOT_ZIP)
    expect(why(encode('# a Markdown file, not a ZIP\n'.repeat(20)))).toBe(NOT_ZIP)
    expect(why(Uint8Array.from({ length: 5000 }, (_, i) => (i * 7919) % 251))).toBe(NOT_ZIP)
    // Junk after the end record is not a comment the record names.
    expect(why(concat([docx(p(r('x'))), encode('junk')]))).toBe(NOT_ZIP)
    const ole = concat([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), new Uint8Array(504)])
    expect(why(ole)).toBe('this is an old Office file (.doc or .ppt) or one saved with a password: only a plain .docx or .pptx is read')
  })

  test('a directory that does not hold together is refused', () => {
    const SPLIT = 'this ZIP is split across several files'
    const split = docx(p(r('x')))
    endOf(split).setUint16(4, 1, true)
    expect(why(split)).toBe(SPLIT)
    // The directory starts on another disk, or this disk holds fewer of its entries than there are in all.
    const elsewhere = docx(p(r('x')))
    endOf(elsewhere).setUint16(6, 1, true)
    expect(why(elsewhere)).toBe(SPLIT)
    const part = docx(p(r('x')))
    endOf(part).setUint16(8, 1, true)
    expect(why(part)).toBe(SPLIT)

    const many = docx(p(r('x')))
    endOf(many).setUint16(8, 5001, true)
    endOf(many).setUint16(10, 5001, true)
    expect(why(many)).toBe('this ZIP lists 5001 entries, more than the 5000 that are looked at')
    // 5000 is allowed: this file then has fewer than it says, which is damage, not too many.
    endOf(many).setUint16(8, 5000, true)
    endOf(many).setUint16(10, 5000, true)
    expect(why(many)).toBe('the ZIP\'s directory is damaged')

    const outside = docx(p(r('x')))
    endOf(outside).setUint32(16, outside.length, true)
    expect(why(outside)).toBe('the ZIP\'s directory points outside the file')

    const signature = docx(p(r('x')))
    firstEntryOf(signature).setUint32(0, 0x12345678, true)
    expect(why(signature)).toBe('the ZIP\'s directory is damaged')

    const longName = docx(p(r('x')))
    firstEntryOf(longName).setUint16(28, 0xffff, true)
    expect(why(longName)).toBe('the ZIP\'s directory is damaged')

    const fewer = docx(p(r('x')))
    endOf(fewer).setUint16(8, 1, true)
    endOf(fewer).setUint16(10, 1, true)
    expect(why(fewer)).toBe('the ZIP\'s directory is damaged')
  })

  test('two entries with one name are refused, also when only the case differs', () => {
    expect(why(docx(p(r('x')), [{ name: 'WORD/Document.xml', data: wordXml(p(r('other'))) }]))).toBe('this ZIP has two entries with the same name')
  })

  test('an entry whose own header is missing, names another entry or runs past the end is refused', () => {
    // The second entry is word/document.xml; its header is moved onto the first entry's.
    const moved = docx(p(r('x')))
    const second = new DataView(moved.buffer, endOf(moved).getUint32(16, true) + 46 + '[Content_Types].xml'.length)
    second.setUint32(42, 1, true)
    expect(why(moved)).toBe('word/document.xml is not where the ZIP\'s directory says it is')
    second.setUint32(42, moved.length - 10, true)
    expect(why(moved)).toBe('word/document.xml is not where the ZIP\'s directory says it is')

    expect(why(docx(p(r('x')), [], { localName: 'word/documenX.xml' }))).toBe('word/document.xml has another name in its own header')
    expect(why(docx(p(r('x')), [], { localName: 'word/doc.xml' }))).toBe('word/document.xml has another name in its own header')

    const long = docx(p(r('x')))
    const entry = new DataView(long.buffer, endOf(long).getUint32(16, true) + 46 + '[Content_Types].xml'.length)
    entry.setUint32(20, long.length, true)
    expect(why(long)).toBe('word/document.xml runs past the end of the file')
  })

  test('no byte of a broken file makes it throw: every cut and every changed byte gives text or a reason', () => {
    const files: [Uint8Array, 'docx' | 'pptx'][] = [
      [docx(p(r('hello')) + `<w:tbl><w:tr><w:tc>${p(r('a'))}</w:tc></w:tr></w:tbl>`, [{ name: 'word/footnotes.xml', data: notesPart('footnote', 'n'), method: 0 }]), 'docx'],
      [pptx([slide(2, 'two'), rels(2, '../notesSlides/notesSlide1.xml'), notes(1, 'n')]), 'pptx'],
    ]
    const answers = new Set<string>()
    for (const [file, kind] of files) {
      const tries = [
        ...Array.from({ length: file.length }, (_, n) => file.slice(0, n)),
        ...Array.from({ length: file.length }, (_, i) => {
          const changed = file.slice()
          changed[i] ^= 0xff
          return changed
        }),
      ]
      for (const bytes of tries) {
        const out = officeText(bytes, kind)
        if ('text' in out) expect(typeof out.text).toBe('string')
        else expect(out.why.length).toBeGreaterThan(0)
        answers.add('why' in out ? out.why : 'read')
      }
    }
    // Damage is found for many different reasons, and some changes leave text that still reads.
    expect(answers.size).toBeGreaterThan(8)
    expect(answers.has('read')).toBe(true)
  })
})

// A file of a few kilobytes can unpack to megabytes of one thing repeated. Reading it must take time in
// step with its length, not with its length times itself: these two shapes once took minutes.
describe('time', () => {
  test('a long run of spaces before a letter is read quickly', () => {
    const file = docx(p(r(`${' '.repeat(200_000)}x`)))
    const started = performance.now()
    expect(textOf(file)).toBe('x')
    expect(performance.now() - started).toBeLessThan(1000)
  })

  test('a hundred thousand cells, one inside the next, are read quickly and their text is kept', () => {
    const file = docx(`${'<w:tc>'.repeat(100_000)}${p(r('z'.repeat(1_000_000)))}${'</w:tc>'.repeat(100_000)}`)
    const started = performance.now()
    const out = read(file)
    expect(performance.now() - started).toBeLessThan(2000)
    expect([out.text.length, out.cut, out.text.startsWith('zzz')]).toEqual([MAX_TEXT, true, true])
  })
})
