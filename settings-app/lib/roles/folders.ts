// Folders a role may not name. The guard refuses the protected ones whatever a role lists, so this is
// for telling the owner at once, and for what Claude Code's own settings would open for the bot.
import { statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { roleDefs } from '../store'
import { INBOX_DIR, LOCAL_DIR, ROOT } from '../infra/paths'

const clean = (p: string) => resolve(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
const within = (p: string, dir: string) => p === dir || p.startsWith(dir + '/')

export function foldersRoleMayNotList(folders: string[]): string[] {
  const home = clean(homedir())
  const checkout = clean(ROOT)
  const keepOut = [join(homedir(), '.claude'), join(homedir(), '.ssh'), join(homedir(), 'AppData'), LOCAL_DIR].map(clean)
  return folders.filter(raw => {
    const p = clean(raw)
    // The home folder and what holds it reach everything below. So does this checkout: its bot/ folder
    // is the bot's own already, and the rest is the app.
    return within(home, p) || within(p, checkout) || within(checkout, p) || keepOut.some(d => within(p, d))
  })
}

// What the role page shows about folders. The inbox is where the plugin saves Discord attachments:
// every sender may read it and nobody may write it, whatever the roles say. `missing` are the folders
// in any role that the bot's launcher will not open (discord-bot.ps1 Get-ReadDirs): not there, or
// with a % in the name, which a command line could take another way.
export function foldersView(): { inbox: string; missing: string[] } {
  const isDir = (p: string) => { try { return statSync(p).isDirectory() } catch { return false } }
  const all = [...new Set(Object.values(roleDefs()).flatMap(d => [...d.read, ...d.write]))]
  return { inbox: INBOX_DIR.replace(/\\/g, '/'), missing: all.filter(d => d.includes('%') || !isDir(d)) }
}
