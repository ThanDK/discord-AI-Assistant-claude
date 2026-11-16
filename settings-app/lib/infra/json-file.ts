// Reading and writing the app's JSON files so that a locked, half-written or damaged file never wipes what it holds.
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { HttpError } from './http-error'

const pause = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

// A missing file means "use the defaults". A file that exists but can't be read (locked by
// the plugin or antivirus, half-written, hand-edited into invalid JSON) is an error: callers
// write what they read back, and writing defaults over it would wipe owners and access.
export function readJson<T>(file: string, fallback: T): T {
  for (let attempt = 0; ; attempt++) {
    if (!existsSync(file)) return fallback
    try {
      return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    } catch (e) {
      if (attempt >= 2) throw new HttpError(503, `อ่านไฟล์ ${file} ไม่ได้ (${(e as Error).message}) แก้ไฟล์ให้เป็น JSON ที่ถูกต้องแล้วลองใหม่`)
      pause(50 * (attempt + 1))
    }
  }
}

// For files the app can rebuild (sessions, room times, tunnel records): a damaged one,
// e.g. after a power cut, must not stop the app from starting.
export function readCache<T>(file: string, fallback: T): T {
  try { return readJson(file, fallback) } catch { return fallback }
}

// Write-then-rename: the channel server re-reads access.json on every message and moves a
// half-written (unparseable) file aside as corrupt. The temp name is unique because the
// plugin writes its own access.json.tmp, and Windows rename fails briefly while another
// process has the target open, so it is retried.
// The temp file is flushed to disk before the rename (R-17): after a power cut the rename may
// have reached the disk while the data had not, leaving an empty or truncated file in place.
export function writeJson(file: string, data: unknown): void { writeFileAtomic(file, JSON.stringify(data, null, 2) + '\n') }
export function writeFileAtomic(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  const fd = openSync(tmp, 'w')
  try {
    writeSync(fd, text)
    fsyncSync(fd)
  } finally { closeSync(fd) }
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(tmp, file)
      return
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      if (attempt >= 4 || !['EPERM', 'EBUSY', 'EACCES'].includes(code ?? '')) {
        try { unlinkSync(tmp) } catch {}
        throw e
      }
      pause(30 * (attempt + 1))
    }
  }
}

const ME = () => `${process.env.USERDOMAIN}\\${process.env.USERNAME}`

export function restrictToOwner(file: string): void {
  // chmod is a no-op on Windows; an ACL with only the current user is the equivalent.
  spawnSync('icacls.exe', [file, '/inheritance:r', '/grant:r', `${ME()}:(F)`])
}

// Lock a whole folder to the current user. Files written later inherit this ACL, which
// matters because writeJson replaces files by rename: a per-file ACL would be lost on the
// next write, an inherited one is not.
export function restrictDirToOwner(dir: string): void {
  mkdirSync(dir, { recursive: true })
  // Folder only: (OI)(CI) is meaningless on files, and /T would strip their inherited ACEs.
  spawnSync('icacls.exe', [dir, '/inheritance:r', '/grant:r', `${ME()}:(OI)(CI)F`, '/Q'])
  // Existing files drop explicit ACLs and inherit the folder's owner-only one.
  spawnSync('icacls.exe', [join(dir, '*'), '/reset', '/T', '/Q'])
}
