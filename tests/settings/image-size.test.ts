// The size of a picture from the first bytes of its file (settings-app/lib/image-size.ts, docs/ADR-015).
// Every header here is built by hand from the formats' own layouts (PNG: the W3C spec; GIF89a; WebP: the
// RIFF container and RFC 9649; JPEG: ITU T.81), so no image library stands between the test and the bytes.
import './setup'
import { describe, expect, test } from 'bun:test'
import { IMAGE_HEAD_BYTES, imageSize } from '../../settings-app/lib/image-size'

// ---------- writing the bytes ----------

type Part = number | number[] | Uint8Array | string
// Numbers are bytes, strings are their characters one byte each. One byte at a time, because a part
// can be 64 KB long, more than a spread into push() is sure to take.
function bytes(...parts: Part[]): Uint8Array {
  const out: number[] = []
  for (const p of parts) {
    if (typeof p === 'number') out.push(p)
    else if (typeof p === 'string') for (const c of p) out.push(c.charCodeAt(0))
    else for (const b of p) out.push(b)
  }
  return new Uint8Array(out)
}
const be16 = (n: number) => [(n >>> 8) & 0xff, n & 0xff]
const le16 = (n: number) => [n & 0xff, (n >>> 8) & 0xff]
const le24 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff]
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]
const le32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff]

// PNG: signature, then IHDR (length 13, name, width, height, bit depth 8, colour type 6 = RGBA,
// compression, filter, interlace), then the chunk's CRC over its name and data.
function png(width: number, height: number, o: { ihdrLength?: number; name?: string } = {}): Uint8Array {
  const data = bytes(o.name ?? 'IHDR', be32(width), be32(height), 8, 6, 0, 0, 0)
  return bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], be32(o.ihdrLength ?? 13), [...data], be32(Bun.hash.crc32(data)))
}
// GIF: version, logical screen width and height, packed flags, background colour, aspect ratio.
const gif = (width: number, height: number, version = 'GIF89a') => bytes(version, le16(width), le16(height), 0xf7, 0, 0)
// WebP: "RIFF", the size of what follows, "WEBP", then one chunk: its name, its size, its data.
function riff(chunk: string, data: Uint8Array): Uint8Array {
  return bytes('RIFF', le32(4 + 8 + data.length), 'WEBP', chunk, le32(data.length), [...data])
}
// Lossy: frame tag (key frame, version 0, shown, first partition 16 bytes), start code, then width and
// height in 14 bits each with a 2-bit scale on top.
function vp8(width: number, height: number, o: { tag?: number[]; start?: number[]; scale?: number } = {}): Uint8Array {
  const scale = (o.scale ?? 0) << 14
  return riff('VP8 ', bytes(o.tag ?? le24((16 << 5) | (1 << 4)), o.start ?? [0x9d, 0x01, 0x2a], le16(width | scale), le16(height | scale)))
}
// Lossless: 0x2F, then width - 1 and height - 1 in 14 bits each, the alpha bit and a 3-bit version.
function vp8l(width: number, height: number, o: { signature?: number; version?: number } = {}): Uint8Array {
  const bits = ((width - 1) | ((height - 1) << 14) | (1 << 28) | ((o.version ?? 0) << 29)) >>> 0
  return riff('VP8L', bytes(o.signature ?? 0x2f, le32(bits)))
}
// Extended: flags (alpha), 3 reserved bytes, canvas width - 1 and height - 1 in 24 bits each.
const vp8x = (width: number, height: number) => riff('VP8X', bytes(0x10, 0, 0, 0, le24(width - 1), le24(height - 1)))

// JPEG segments: a marker and, for most, a big-endian length that counts itself.
const segment = (code: number, ...data: Part[]) => {
  const body = bytes(...data)
  return [0xff, code, ...be16(body.length + 2), ...body]
}
const SOI = [0xff, 0xd8]
const APP0 = segment(0xe0, 'JFIF', 0, 1, 1, 0, be16(1), be16(1), 0, 0)
const APP1 = segment(0xe1, 'Exif', 0, 0, 'MM', 0, 42, be32(8), be16(0))
const DQT = segment(0xdb, 0, Array.from({ length: 64 }, (_, i) => i + 1))
// A Huffman table whose counts, read as if it were a frame header, would give 1281 x 1: a parser that
// takes it for one returns that, not the real size.
const DHT = segment(0xc4, 0x00, [0, 1, 5, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 2, 3, 4, 5, 6, 7])
// Arithmetic coding conditions (three of them): read as a frame header, 1296 x 4097.
const DAC = segment(0xcc, 0x00, 0x10, 0x01, 0x05, 0x10, 0x10)
// JPG, reserved: read as a frame header, 2049 x 1537.
const JPG = segment(0xc8, 0x08, 0x06, 0x01, 0x08, 0x01, 0x00, 0x00)
// A frame header: precision 8, height, width, three components (Y, Cb, Cr).
const sof = (width: number, height: number, code = 0xc0) => segment(code, 8, be16(height), be16(width), 3, [1, 0x22, 0], [2, 0x11, 1], [3, 0x11, 1])
const SOS = segment(0xda, 3, [1, 0x00], [2, 0x11], [3, 0x11], 0, 63, 0)
const jpeg = (...parts: Part[]) => bytes(SOI, ...parts)

// A view of the bytes that throws on any read past its end: "never reads past the array" made testable.
function strict(b: Uint8Array): Uint8Array {
  return new Proxy(b, {
    get(target, key) {
      if (typeof key === 'string' && /^\d+$/.test(key) && Number(key) >= target.length) throw new Error(`read byte ${key} of ${target.length}`)
      const value = Reflect.get(target, key, target)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
}
const size = (b: Uint8Array) => imageSize(strict(b))

// The same bytes every run, so a failure can be run again.
function noise(seed: number, length: number): Uint8Array {
  let state = seed >>> 0
  const out = new Uint8Array(length)
  for (let i = 0; i < length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    out[i] = state >>> 24
  }
  return out
}
// Whatever comes back is null or a size that could be real.
function plausible(r: ReturnType<typeof imageSize>): boolean {
  if (r === null) return true
  const side = (n: number) => Number.isInteger(n) && n >= 1 && n <= 100_000
  return ['png', 'jpeg', 'gif', 'webp'].includes(r.type) && side(r.width) && side(r.height)
}

// ---------- the four kinds ----------

describe('the size of each kind, from its header', () => {
  test('PNG: width and height from IHDR', () => {
    expect(size(png(640, 320))).toEqual({ type: 'png', width: 640, height: 320 })
  })

  test('GIF: both versions, width and height of the logical screen', () => {
    expect(size(gif(300, 260))).toEqual({ type: 'gif', width: 300, height: 260 })
    expect(size(gif(300, 260, 'GIF87a'))).toEqual({ type: 'gif', width: 300, height: 260 })
  })

  test('WebP: lossy (VP8), lossless (VP8L) and extended (VP8X)', () => {
    expect(size(vp8(400, 300))).toEqual({ type: 'webp', width: 400, height: 300 })
    expect(size(vp8l(500, 200))).toEqual({ type: 'webp', width: 500, height: 200 })
    expect(size(vp8x(2000, 1000))).toEqual({ type: 'webp', width: 2000, height: 1000 })
  })

  test('WebP: the largest each lossy and lossless header can say, and a side of 1 in the minus-one forms', () => {
    expect(size(vp8(16383, 16383))).toEqual({ type: 'webp', width: 16383, height: 16383 })
    expect(size(vp8l(16384, 16384))).toEqual({ type: 'webp', width: 16384, height: 16384 })
    expect(size(vp8l(1, 1))).toEqual({ type: 'webp', width: 1, height: 1 })
    expect(size(vp8x(1, 1))).toEqual({ type: 'webp', width: 1, height: 1 })
  })

  test('WebP lossy: the scale bits on top of width and height are not part of the size', () => {
    expect(size(vp8(400, 300, { scale: 3 }))).toEqual({ type: 'webp', width: 400, height: 300 })
    expect(size(vp8(400, 300, { scale: 1 }))).toEqual({ type: 'webp', width: 400, height: 300 })
  })

  test('JPEG: height then width from the frame header, which is not square so the order shows', () => {
    expect(size(jpeg(APP0, sof(1200, 675)))).toEqual({ type: 'jpeg', width: 1200, height: 675 })
    expect(size(jpeg(sof(1200, 675)))).toEqual({ type: 'jpeg', width: 1200, height: 675 })
  })

  test('JPEG: a frame header of 8 bytes, which lists no components after the size, still gives the size', () => {
    expect(size(jpeg([0xff, 0xc0, 0x00, 0x08, 8], be16(675), be16(1200), 0))).toEqual({ type: 'jpeg', width: 1200, height: 675 })
  })

  test('JPEG: every frame header SOF0 to SOF15 holds the size (progressive is SOF2)', () => {
    for (const code of [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]) {
      expect(`${code.toString(16)}: ${JSON.stringify(size(jpeg(APP0, sof(1200, 675, code))))}`).toBe(`${code.toString(16)}: {"type":"jpeg","width":1200,"height":675}`)
    }
  })

  test('JPEG: APP0, APP1 (Exif), a quantisation table and a Huffman table before the frame header are walked past', () => {
    expect(size(jpeg(APP0, APP1, DQT, DHT, sof(1200, 675)))).toEqual({ type: 'jpeg', width: 1200, height: 675 })
  })

  test('JPEG: DHT, JPG and DAC sit among the frame-header codes but are none, and are walked past', () => {
    expect(size(jpeg(DHT, sof(1200, 675)))).toEqual({ type: 'jpeg', width: 1200, height: 675 })
    expect(size(jpeg(JPG, sof(1200, 675)))).toEqual({ type: 'jpeg', width: 1200, height: 675 })
    expect(size(jpeg(DAC, sof(1200, 675)))).toEqual({ type: 'jpeg', width: 1200, height: 675 })
  })

  test('JPEG: a reserved marker just below the frame-header codes (0xBF) is walked past', () => {
    // Read as a frame header it would give 9 x 7.
    expect(size(jpeg(segment(0xbf, 8, be16(7), be16(9), 1, [1, 0x11, 0]), sof(1200, 675)))).toEqual({ type: 'jpeg', width: 1200, height: 675 })
  })

  test('JPEG: fill bytes before a marker, and markers with no length (restart, TEM), are walked past', () => {
    expect(size(jpeg(0xff, 0xff, APP0, 0xff, 0xff, 0xff, sof(1200, 675)))).toEqual({ type: 'jpeg', width: 1200, height: 675 })
    expect(size(jpeg(APP0, [0xff, 0xd0], [0xff, 0xd7], [0xff, 0x01], sof(1200, 675)))).toEqual({ type: 'jpeg', width: 1200, height: 675 })
  })

  test('a view into a bigger array, and a Buffer, read the same as a plain array', () => {
    const file = jpeg(APP0, DHT, sof(1200, 675))
    const big = new Uint8Array(file.length + 74)
    big.set(file, 37)
    expect(imageSize(big.subarray(37, 37 + file.length))).toEqual({ type: 'jpeg', width: 1200, height: 675 })
    expect(imageSize(Buffer.from(png(640, 320)))).toEqual({ type: 'png', width: 640, height: 320 })
  })
})

// ---------- cut off, broken, or not a picture ----------

describe('what has no size to give comes back null, and nothing is read past the end', () => {
  const whole = {
    png: png(640, 320).subarray(0, 24),
    gif: gif(300, 260).subarray(0, 10),
    vp8: vp8(400, 300),
    vp8l: vp8l(500, 200),
    vp8x: vp8x(2000, 1000),
    jpeg: jpeg(APP0, APP1, DHT, 0xff, sof(1200, 675)),
  }

  test('each header cut one byte shorter, and every length below that: null, and no read past the end', () => {
    for (const [name, file] of Object.entries(whole)) {
      expect(`${name}: ${size(file) !== null}`).toBe(`${name}: true`)
      for (let n = 0; n < file.length; n++) {
        expect(`${name} cut to ${n}: ${JSON.stringify(size(file.subarray(0, n)))}`).toBe(`${name} cut to ${n}: null`)
      }
    }
  })

  test('JPEG: a frame header cut inside its list of components is cut off too, although height and width are there', () => {
    const file = jpeg(APP0, sof(1200, 675))
    expect(size(file.subarray(0, file.length - 1))).toBeNull()
    expect(size(file.subarray(0, file.length - 9))).toBeNull()
  })

  test('JPEG: a segment that says it runs past the head', () => {
    expect(size(jpeg([0xff, 0xe1, ...be16(5000)], 'Exif', 0, 0, sof(1200, 675)))).toBeNull()
  })

  test('an empty array and a few bytes of each signature', () => {
    expect(size(new Uint8Array(0))).toBeNull()
    expect(size(bytes(0xff))).toBeNull()
    expect(size(bytes(SOI))).toBeNull()
    expect(size(bytes(0x89, 'PNG'))).toBeNull()
    expect(size(bytes('GIF8'))).toBeNull()
    expect(size(bytes('RIFF', le32(4), 'WEBP'))).toBeNull()
  })

  test('every byte of each signature counts: change any one of them and the file is not that kind', () => {
    // Each file is a whole, valid header, so only the changed byte can make it null. Flipping the lowest
    // bit turns GIF87a into GIF86a and GIF89a into GIF88a, neither of which exists.
    const signed = [
      { name: 'png', file: png(640, 320), at: [0, 1, 2, 3, 4, 5, 6, 7] },
      { name: 'GIF87a', file: gif(300, 260, 'GIF87a'), at: [0, 1, 2, 3, 4, 5] },
      { name: 'GIF89a', file: gif(300, 260), at: [0, 1, 2, 3, 4, 5] },
      // "RIFF" at 0 to 3 and "WEBP" at 8 to 11; the four bytes between are the file's size, which nothing reads.
      { name: 'webp', file: vp8x(2000, 1000), at: [0, 1, 2, 3, 8, 9, 10, 11] },
      { name: 'jpeg', file: jpeg(APP0, sof(1200, 675)), at: [0, 1] },
    ]
    for (const { name, file, at } of signed) {
      expect(`${name}: ${size(file) !== null}`).toBe(`${name}: true`)
      for (const i of at) {
        const changed = file.slice()
        changed[i] ^= 0x01
        expect(`${name} byte ${i} changed: ${JSON.stringify(size(changed))}`).toBe(`${name} byte ${i} changed: null`)
      }
    }
  })

  test('every byte of the first chunk name counts: IHDR in a PNG, and each of the three WebP chunks', () => {
    // The name sits at bytes 12 to 15 in both. Flipping the lowest bit of a name's last byte never turns
    // one WebP chunk into another (space, L and X become !, M and Y).
    for (const [name, file] of Object.entries({ png: png(640, 320), vp8: vp8(400, 300), vp8l: vp8l(500, 200), vp8x: vp8x(2000, 1000) })) {
      expect(`${name}: ${size(file) !== null}`).toBe(`${name}: true`)
      for (const i of [12, 13, 14, 15]) {
        const changed = file.slice()
        changed[i] ^= 0x01
        expect(`${name} byte ${i} changed: ${JSON.stringify(size(changed))}`).toBe(`${name} byte ${i} changed: null`)
      }
    }
  })

  test('a side of 0: PNG, GIF, lossy WebP, and a JPEG whose height comes later (DNL)', () => {
    expect(size(png(0, 0))).toBeNull()
    expect(size(png(10, 0))).toBeNull()
    expect(size(png(0, 10))).toBeNull()
    expect(size(gif(0, 0))).toBeNull()
    expect(size(gif(300, 0))).toBeNull()
    expect(size(vp8(0, 0))).toBeNull()
    expect(size(vp8(400, 0))).toBeNull()
    expect(size(jpeg(APP0, sof(1200, 0)))).toBeNull()
    expect(size(jpeg(APP0, sof(0, 675)))).toBeNull()
  })

  test('over 100000 on a side is refused; 100000 itself is not', () => {
    expect(size(png(100_000, 100_000))).toEqual({ type: 'png', width: 100_000, height: 100_000 })
    expect(size(png(100_001, 10))).toBeNull()
    expect(size(png(10, 100_001))).toBeNull()
    expect(size(png(0x80000001, 10))).toBeNull()
    expect(size(png(0xffffffff, 0xffffffff))).toBeNull()
    expect(size(vp8x(100_000, 100_000))).toEqual({ type: 'webp', width: 100_000, height: 100_000 })
    expect(size(vp8x(100_001, 10))).toBeNull()
    expect(size(vp8x(10, 100_001))).toBeNull()
    expect(size(vp8x(1 << 24, 1 << 24))).toBeNull()
  })

  test('PNG: a first chunk that is not IHDR, or an IHDR that is not 13 bytes', () => {
    expect(size(png(640, 320, { name: 'CgBI' }))).toBeNull()
    expect(size(png(640, 320, { ihdrLength: 12 }))).toBeNull()
    expect(size(png(640, 320, { ihdrLength: 0x0100000d }))).toBeNull()
  })

  test('WebP: a frame that is not a key frame, a wrong start code, a wrong lossless signature or version, a first chunk of another kind', () => {
    expect(size(vp8(400, 300, { tag: le24((16 << 5) | (1 << 4) | 1) }))).toBeNull()
    expect(size(vp8(400, 300, { start: [0x9d, 0x01, 0x2b] }))).toBeNull()
    expect(size(vp8l(500, 200, { signature: 0x2e }))).toBeNull()
    expect(size(vp8l(500, 200, { version: 1 }))).toBeNull()
    expect(size(vp8l(500, 200, { version: 4 }))).toBeNull()
    expect(size(riff('ALPH', bytes(0x10, 0, 0, 0, le24(1999), le24(999))))).toBeNull()
    expect(size(bytes('RIFF', le32(30), 'WAVE', 'fmt ', le32(16), noise(1, 16)))).toBeNull()
  })

  test('JPEG: the end of the image, the scan data, a second SOI or a stuffed 0x00 before any frame header', () => {
    // Each is followed by bytes that a parser walking on would take as a 2-byte segment, then a frame header.
    for (const code of [0xd9, 0xda, 0xd8, 0x00]) {
      expect(`${code.toString(16)}: ${JSON.stringify(size(jpeg(APP0, [0xff, code, 0x00, 0x02], sof(1200, 675))))}`).toBe(`${code.toString(16)}: null`)
    }
    expect(size(jpeg(APP0, SOS, sof(1200, 675)))).toBeNull()
  })

  test('JPEG: a byte that is not 0xFF where a marker should be, a length under 2, a frame header too short to hold the size', () => {
    // 0x12 then 00 02 would read as a 2-byte segment to a parser that did not want 0xFF first.
    expect(size(jpeg(0x00, APP0, sof(1200, 675)))).toBeNull()
    expect(size(jpeg(APP0, 0x12, 0x00, 0x02, sof(1200, 675)))).toBeNull()
    expect(size(jpeg([0xff, 0xe0, 0x00, 0x00], sof(1200, 675)))).toBeNull()
    expect(size(jpeg([0xff, 0xe0, 0x00, 0x01], sof(1200, 675)))).toBeNull()
    expect(size(jpeg([0xff, 0xc0, 0x00, 0x07, 8], be16(675), be16(1200)))).toBeNull()
    expect(size(jpeg(APP0, 0xff, 0xff, 0xff))).toBeNull()
  })

  test('not one of the four: BMP, SVG, plain text, a GIF version that does not exist', () => {
    expect(size(bytes('BM', le32(70), 0, 0, 0, 0, le32(54), le32(40), le32(640), le32(320)))).toBeNull()
    expect(size(bytes('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"></svg>'))).toBeNull()
    expect(size(bytes('# Game design\nThe first stage has 3 maps.\n'))).toBeNull()
    expect(size(gif(300, 260, 'GIF88a'))).toBeNull()
    expect(size(gif(300, 260, 'GIF89b'))).toBeNull()
    expect(size(gif(300, 260, 'GIF87b'))).toBeNull()
  })

  test('near misses of whole signatures: the right bytes in front of a valid header are not enough', () => {
    // PNG with its last four signature bytes zeroed, a RIFF tag that is not "RIFF", a RIFF that is not
    // WebP, and FF then APP0 with no D8 (no SOI): each is followed by a header that would give a size.
    expect(size(bytes(0x89, 'PNG', 0, 0, 0, 0, be32(13), 'IHDR', be32(640), be32(320), 8, 6, 0, 0, 0))).toBeNull()
    expect(size(bytes('XXXX', le32(22), 'WEBP', 'VP8X', le32(10), 0x10, 0, 0, 0, le24(1999), le24(999)))).toBeNull()
    expect(size(bytes('RIFF', le32(22), 'WAVE', 'VP8X', le32(10), 0x10, 0, 0, 0, le24(1999), le24(999)))).toBeNull()
    expect(size(bytes(0xff, 0xe0, sof(1200, 675)))).toBeNull()
  })
})

describe('bytes nobody chose', () => {
  test('random arrays of every short length never throw, never read past the end, and give null or a size that could be real', () => {
    for (let seed = 1; seed <= 3000; seed++) {
      const r = size(noise(seed, seed % 97))
      expect(`seed ${seed}: ${plausible(r)}`).toBe(`seed ${seed}: true`)
    }
  })

  // Pure noise never gets past the signatures, so the noise also goes after each real one.
  test('each real signature followed by noise, and real headers with bytes changed at random', () => {
    const starts = [bytes(SOI), bytes(SOI, 0xff), bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, be32(13), 'IHDR'), bytes('GIF89a'), bytes('RIFF', le32(100), 'WEBP', 'VP8 '), bytes('RIFF', le32(100), 'WEBP', 'VP8L', le32(5), 0x2f), bytes('RIFF', le32(100), 'WEBP', 'VP8X')]
    const headers = [png(640, 320), gif(300, 260), vp8(400, 300), vp8l(500, 200), vp8x(2000, 1000), jpeg(APP0, APP1, DQT, DHT, sof(1200, 675))]
    for (let seed = 1; seed <= 400; seed++) {
      for (const start of starts) {
        const file = bytes([...start], [...noise(seed, seed % 61)])
        expect(`${[...start.subarray(0, 4)]} seed ${seed}: ${plausible(size(file))}`).toBe(`${[...start.subarray(0, 4)]} seed ${seed}: true`)
      }
      for (const header of headers) {
        const file = header.slice()
        const changes = noise(seed * 7919, 6)
        for (let i = 0; i < changes.length; i += 2) file[changes[i] % file.length] = changes[i + 1]
        expect(`${[...header.subarray(0, 4)]} seed ${seed}: ${plausible(size(file))}`).toBe(`${[...header.subarray(0, 4)]} seed ${seed}: true`)
      }
    }
  })
})

describe('how much of a file the caller reads', () => {
  test('64 KB: enough for a JPEG with 65000 bytes of metadata before its frame header', () => {
    expect(IMAGE_HEAD_BYTES).toBe(65536)
    const file = jpeg([0xff, 0xe1, ...be16(65000)], new Uint8Array(64998).fill(0x20), sof(1200, 675), SOS, noise(5, 50_000))
    expect(size(file.subarray(0, IMAGE_HEAD_BYTES))).toEqual({ type: 'jpeg', width: 1200, height: 675 })
  })

  test('a JPEG with a full 64 KB segment and more before its frame header: the head is too short, so the size is unknown', () => {
    const big = [0xff, 0xe2, ...be16(65535), ...new Uint8Array(65533).fill(0x20)]
    const file = jpeg(big, sof(1200, 675), SOS, noise(6, 1000))
    expect(size(file.subarray(0, IMAGE_HEAD_BYTES))).toBeNull()
    expect(size(file)).toEqual({ type: 'jpeg', width: 1200, height: 675 })
  })
})
