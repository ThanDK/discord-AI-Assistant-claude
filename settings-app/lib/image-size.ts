// The width and height of a picture, read from the first bytes of its file without decoding it
// (docs/ADR-015, decision 4: the asset ledger in memory records each picture's size). The settings app
// reads the first IMAGE_HEAD_BYTES of a file and passes them here. Pure: nothing here reads a file, so
// every rule runs in a unit test.
// The bytes come from a game repository other people push to, so they are data from outside: anything
// that is not exactly one of the four layouts below comes back null, nothing is read past the end of
// the array, and nothing throws. Null means "size unknown", not "not a picture".

// Enough for every PNG, GIF and WebP (their size sits in the first 30 bytes) and for a JPEG whose
// metadata before the frame header fits in 64 KB, which covers the usual EXIF block. A JPEG with more
// metadata in front (a large colour profile, a Photoshop block) comes back null.
export const IMAGE_HEAD_BYTES = 65536

// No picture in a game is this big on a side; a header that says so is broken or made up.
const MAX_SIDE = 100_000

type ImageType = 'png' | 'jpeg' | 'gif' | 'webp'
type ImageSize = { type: ImageType; width: number; height: number }

const ascii = (text: string) => [...text].map(c => c.charCodeAt(0))
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const IHDR = ascii('IHDR')
const GIF87 = ascii('GIF87a')
const GIF89 = ascii('GIF89a')
const RIFF = ascii('RIFF')
const WEBP = ascii('WEBP')
// The lossy chunk's name ends in a space: four characters, like every chunk name.
const VP8 = ascii('VP8 ')
const VP8L = ascii('VP8L')
const VP8X = ascii('VP8X')
const VP8_START_CODE = [0x9d, 0x01, 0x2a]

function startsWith(head: Uint8Array, at: number, bytes: number[]): boolean {
  if (at + bytes.length > head.length) return false
  return bytes.every((b, i) => head[at + i] === b)
}

// The numbers in the headers. Callers check the length first: a byte past the end reads as undefined,
// which these would quietly turn into 0. `>>> 0` keeps a top byte of 0x80 or more from making the
// 32-bit number negative.
const u16be = (head: Uint8Array, at: number) => (head[at] << 8) | head[at + 1]
const u16le = (head: Uint8Array, at: number) => head[at] | (head[at + 1] << 8)
const u24le = (head: Uint8Array, at: number) => head[at] | (head[at + 1] << 8) | (head[at + 2] << 16)
const u32be = (head: Uint8Array, at: number) => ((head[at] << 24) | (head[at + 1] << 16) | (head[at + 2] << 8) | head[at + 3]) >>> 0
const u32le = (head: Uint8Array, at: number) => (head[at] | (head[at + 1] << 8) | (head[at + 2] << 16) | (head[at + 3] << 24)) >>> 0

// A side of zero or over MAX_SIDE is a broken or made-up header. Written as "inside the range", so a
// number that is not one (NaN) is refused as well.
function sized(type: ImageType, width: number, height: number): ImageSize | null {
  const fits = (side: number) => side >= 1 && side <= MAX_SIDE
  if (fits(width) && fits(height)) return { type, width, height }
  return null
}

// PNG: the signature, then the IHDR chunk, which the format puts first: its length (always 13), its
// name, then width and height as big-endian 32-bit numbers.
function png(head: Uint8Array): ImageSize | null {
  if (head.length < 24) return null
  if (u32be(head, 8) !== 13 || !startsWith(head, 12, IHDR)) return null
  return sized('png', u32be(head, 16), u32be(head, 20))
}

// GIF: the version, then the logical screen's width and height as little-endian 16-bit numbers.
function gif(head: Uint8Array): ImageSize | null {
  if (head.length < 10) return null
  return sized('gif', u16le(head, 6), u16le(head, 8))
}

// WebP: a RIFF file whose first chunk, from byte 12, is one of three kinds; its data starts at byte 20.
function webp(head: Uint8Array): ImageSize | null {
  if (startsWith(head, 12, VP8)) {
    // Lossy: a 3-byte frame tag whose lowest bit is 0 on a key frame (a still picture is one), the start
    // code, then width and height in 14 bits each (the top 2 bits are a scale, not part of the size).
    if (head.length < 30) return null
    if ((head[20] & 0x01) !== 0 || !startsWith(head, 23, VP8_START_CODE)) return null
    return sized('webp', u16le(head, 26) & 0x3fff, u16le(head, 28) & 0x3fff)
  }
  if (startsWith(head, 12, VP8L)) {
    // Lossless: the byte 0x2F, then 32 bits: width - 1 (14 bits), height - 1 (14 bits), an alpha bit
    // and a 3-bit version, which is 0 in the only version there is.
    if (head.length < 25) return null
    if (head[20] !== 0x2f) return null
    const bits = u32le(head, 21)
    if (bits >>> 29 !== 0) return null
    return sized('webp', (bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1)
  }
  if (startsWith(head, 12, VP8X)) {
    // Extended (animation, alpha, metadata): flags and 3 reserved bytes, then the canvas's width - 1
    // and height - 1, 24 bits each, little-endian.
    if (head.length < 30) return null
    return sized('webp', u24le(head, 24) + 1, u24le(head, 27) + 1)
  }
  return null
}

// The frame headers that hold the size: SOF0 to SOF15 (0xC0 to 0xCF), except the three codes in that
// range that are something else: DHT (a Huffman table), JPG (reserved) and DAC (arithmetic coding).
function isFrameHeader(code: number): boolean {
  return code >= 0xc0 && code <= 0xcf && code !== 0xc4 && code !== 0xc8 && code !== 0xcc
}

// JPEG: the size has no fixed place. After SOI (FF D8) the file is a run of segments, each a marker
// (0xFF and a code) and, for most, a big-endian length that counts its own two bytes. The size is in
// the first frame header: its length, the sample precision, then height and width.
function jpeg(head: Uint8Array): ImageSize | null {
  let at = 2
  while (at < head.length) {
    if (head[at] !== 0xff) return null
    // Any number of 0xFF may come before a marker's code (fill bytes, ITU T.81 B.1.1.2).
    while (at < head.length && head[at] === 0xff) at++
    if (at >= head.length) return null
    const code = head[at]
    at++
    // Restart markers and TEM stand alone, with no length after them.
    if ((code >= 0xd0 && code <= 0xd7) || code === 0x01) continue
    // 0x00 is no marker (it only follows 0xFF inside scan data); a second SOI, the end of the image or
    // the start of the scan data before any frame header means the file has no size to give.
    if (code === 0x00 || code === 0xd8 || code === 0xd9 || code === 0xda) return null
    if (at + 2 > head.length) return null
    const length = u16be(head, at)
    // A segment that runs past the head is refused whole, the frame header too, even when its height
    // and width are already in the bytes: a cut-off segment is a cut-off file.
    if (length < 2 || at + length > head.length) return null
    if (isFrameHeader(code)) {
      // Length, precision, height, width and the count of components take 8 bytes at least. A header of
      // exactly 8, with no components listed, still gives its size on purpose: ITU T.81 wants at least one
      // component, but the size is whole, and this reads sizes, it does not check that a file decodes.
      if (length < 8) return null
      return sized('jpeg', u16be(head, at + 5), u16be(head, at + 3))
    }
    at += length
  }
  return null
}

export function imageSize(head: Uint8Array): ImageSize | null {
  if (startsWith(head, 0, PNG_SIGNATURE)) return png(head)
  if (startsWith(head, 0, GIF87) || startsWith(head, 0, GIF89)) return gif(head)
  if (startsWith(head, 0, RIFF) && startsWith(head, 8, WEBP)) return webp(head)
  if (startsWith(head, 0, [0xff, 0xd8])) return jpeg(head)
  return null
}
