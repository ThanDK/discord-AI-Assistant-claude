// Folders a role may not name. The guard refuses the protected ones whatever a role lists, so this is
// for telling the owner at once, and for what Claude Code's own settings would open for the bot.
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { LOCAL_DIR, ROOT } from '../store'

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
