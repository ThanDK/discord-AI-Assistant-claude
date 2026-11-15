// The commit a clone is at, read from its .git folder and never through git: git obeys whatever the
// clone's config says, and this is asked of folders the bot can write beside. What comes back goes
// into a file the bot reads, so it is seven hex digits or nothing.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const short = (text: string): string | null => (/^[0-9a-f]{40,64}$/.test(text.trim()) ? text.trim().slice(0, 7) : null)

const whole = (text: string): string | null => (/^[0-9a-f]{40,64}$/.test(text.trim()) ? text.trim() : null)
// The commit a ref of the clone names, from its own file or from packed-refs.
function refOf(dir: string, ref: string): string | null {
  if (!/^refs\/[\w./-]+$/.test(ref) || ref.split('/').includes('..')) return null
  try { const own = whole(readFileSync(join(dir, '.git', ...ref.split('/')), 'utf8')); if (own) return own } catch { /* only in packed-refs */ }
  try {
    const line = readFileSync(join(dir, '.git', 'packed-refs'), 'utf8').split('\n').find(l => l.endsWith(` ${ref}`))
    return line ? whole(line.split(' ')[0]) : null
  } catch { return null }
}
// The whole commit the clone is at, for telling that it moved.
export function headFull(dir: string): string | null {
  try {
    const head = readFileSync(join(dir, '.git', 'HEAD'), 'utf8').trim()
    const ref = /^ref: (refs\/[\w./-]+)$/.exec(head)?.[1]
    return ref ? refOf(dir, ref) : whole(head)
  } catch { return null }
}
// Whether the branch the clone is on is at the commit its origin had when the clone last heard from it
// (a pull or a push): false while a commit waits to be pushed, null when it cannot be told.
export function pushedOf(dir: string): boolean | null {
  try {
    const branch = /^ref: refs\/heads\/([\w./-]+)$/.exec(readFileSync(join(dir, '.git', 'HEAD'), 'utf8').trim())?.[1]
    if (!branch) return null
    const local = refOf(dir, `refs/heads/${branch}`)
    const remote = refOf(dir, `refs/remotes/origin/${branch}`)
    return local && remote ? local === remote : null
  } catch { return null }
}

export function headOf(dir: string): string | null {
  try {
    const head = readFileSync(join(dir, '.git', 'HEAD'), 'utf8').trim()
    if (short(head)) return short(head)
    // A ref is a path under .git/refs and never climbs out of it.
    const ref = /^ref: (refs\/[\w./-]+)$/.exec(head)?.[1]
    if (!ref || ref.split('/').includes('..')) return null
    try { return short(readFileSync(join(dir, '.git', ...ref.split('/')), 'utf8')) } catch { /* only in packed-refs */ }
    const line = readFileSync(join(dir, '.git', 'packed-refs'), 'utf8').split('\n').find(l => l.endsWith(` ${ref}`))
    return line ? short(line.split(' ')[0]) : null
  } catch { return null }
}
