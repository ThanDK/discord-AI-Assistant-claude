// The commit a clone is at, read from its .git folder and never through git: git obeys whatever the
// clone's config says, and this is asked of folders the bot can write beside.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export function headOf(dir: string): string | null {
  try {
    const head = readFileSync(join(dir, '.git', 'HEAD'), 'utf8').trim()
    if (/^[0-9a-f]{40,64}$/.test(head)) return head.slice(0, 7)
    const ref = /^ref: (refs\/[\w./-]+)$/.exec(head)?.[1]
    if (!ref) return null
    try { return readFileSync(join(dir, '.git', ...ref.split('/')), 'utf8').trim().slice(0, 7) } catch { /* packed */ }
    const line = readFileSync(join(dir, '.git', 'packed-refs'), 'utf8').split('\n').find(l => l.endsWith(` ${ref}`))
    return line ? line.slice(0, 7) : null
  } catch { return null }
}
