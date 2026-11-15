// ADR-003 #5: the Claude account the bot runs on, read-only, for the overview's warning (the page
// of its own is gone: ADR-002, owner ANKIDUN 2026-11-05). `discord-bot.ps1 auth-status` runs
// `claude auth status` the way the bot's start check does (the bot's clean environment, the folder
// in use) and prints only the fields below, never the e-mail or the organization. Switching
// accounts waits until it is checked against the official docs and a real bot restart.
import { runScript } from './script'
import { HttpError, botConfigDir } from './store'

export type ClaudeAccount = {
  installed: boolean // the claude command was found
  readable: boolean // `claude auth status` answered with JSON
  loggedIn: boolean
  authMethod: string // 'claude.ai' = the subscription; anything else stops the bot's start
  apiProvider: string
  subscriptionType: string
  subscription: boolean // what discord-bot.ps1 requires before it starts the bot
  checkedAt: number
  // 'shared': the bot has no Claude Code folder of its own (bot.claudeConfigDir is empty), so it is signed in
  // as this Windows user's own Claude Code, and changing its account changes that one too (ADR-018 case 2).
  folder?: 'own' | 'shared'
}

// One short word or nothing: these values are shown as they are.
const word = (v: unknown) => (typeof v === 'string' && /^[A-Za-z0-9._-]{1,40}$/.test(v) ? v : '')

export function accountFrom(raw: any, now = Date.now()): ClaudeAccount {
  const installed = raw?.installed === true
  const readable = installed && raw?.readable === true
  const loggedIn = readable && raw?.loggedIn === true
  const authMethod = readable ? word(raw?.authMethod) : ''
  return {
    installed, readable, loggedIn, authMethod,
    apiProvider: readable ? word(raw?.apiProvider) : '',
    subscriptionType: readable ? word(raw?.subscriptionType) : '',
    subscription: loggedIn && authMethod === 'claude.ai',
    checkedAt: now,
  }
}

// Each check starts PowerShell and the CLI (about 0.8 s), so an answer is reused for 30 s; a failure is not.
// After that the last good answer is given at once while a fresh one is fetched, so the overview does not
// wait on the CLI (docs/ADR-006). A failed check forgets it, so the next visit waits and the failure is shown.
// The first check after the app starts still waits.
const TTL_MS = 30_000
let cached: { at: number; p: Promise<ClaudeAccount> } | null = null
let lastGood: ClaudeAccount | null = null

// `run` is the script runner; a test passes its own, so this rule can be tested without PowerShell.
export function claudeAccount(now = Date.now(), run: (command: string) => Promise<string> = runScript): Promise<ClaudeAccount> {
  if (cached && now - cached.at < TTL_MS) return cached.p
  const p = run('auth-status').then(out => {
    let raw: unknown
    try { raw = JSON.parse(out) } catch { throw new HttpError(502, 'อ่านสถานะบัญชี Claude ไม่ได้') }
    return { ...accountFrom(raw), folder: botConfigDir() ? 'own' as const : 'shared' as const }
  })
  const entry = { at: now, p }
  cached = entry
  p.then(a => { lastGood = a }, () => { lastGood = null; if (cached === entry) cached = null })
  return lastGood ? Promise.resolve(lastGood) : p
}
