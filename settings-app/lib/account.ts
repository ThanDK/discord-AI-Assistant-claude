// The Claude account the bot runs on, for the bot page's card and the overview's warning (ADR-003 #5,
// ADR-018 cases 1 to 3, ADR-019 A1 and A2). `discord-bot.ps1 auth-status` runs `claude auth status` the
// way the bot's start check does (the bot's clean environment, the folder in use) and prints only the
// fields below. The e-mail and the organization leave the script masked (k***h@gmail.com): ADR-019 A1
// reversed the earlier "never the e-mail", because two accounts on the same plan could not be told apart.
// The full address never reaches this app; what is not in the masked shape is dropped here as well.
// Switching opens setup-claude-login.cmd in a window on this PC (switchAccount below): signing in needs that
// PC's browser, so it is never done from anywhere else.
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { runScript, childEnv } from './script'
import { botConfigDir, refreshGuardPolicies } from './store'
import { CODE_ROOT } from './infra/paths'
import { HttpError } from './infra/http-error'
import { LOGIN_CMD } from './contract/app'
import { advisorsFrom, modelsFrom, unknownAdvisors, type AdvisorFacts, type ClaudeModel } from './sources/claude-code/models'
import { rememberModels, standInAnswer } from './sources/claude-code/info'

export { LOGIN_CMD }

export type ClaudeAccount = {
  installed: boolean // the claude command was found
  readable: boolean // `claude auth status` answered with JSON
  loggedIn: boolean
  authMethod: string // 'claude.ai' = the subscription; anything else stops the bot's start
  apiProvider: string
  // No plan here: `claude auth status` named an Ultra account "max" (2026-11-16). The plan is claudeInfo's below.
  subscription: boolean // what discord-bot.ps1 requires before it starts the bot
  account: string // the e-mail as the script masked it, or ''
  org: string // the organization's name, any address in it masked, or ''
  checkedAt: number
  // 'shared': the bot has no Claude Code folder of its own (bot.claudeConfigDir is empty), so it is signed in
  // as this Windows user's own Claude Code, and changing its account changes that one too (ADR-018 case 2).
  folder?: 'own' | 'shared'
}

// One short word or nothing: these values are shown as they are.
const word = (v: unknown) => (typeof v === 'string' && /^[A-Za-z0-9._-]{1,40}$/.test(v) ? v : '')
// The script's masked shape only (Get-MaskedEmail): one character, ***, at most one more, then the domain.
// Anything else, a full address included, is dropped rather than shown.
export const MASKED = /^[^\s@*]\*{3}[^\s@*]?@[A-Za-z0-9.-]{1,80}$/
const masked = (v: unknown) => (typeof v === 'string' && MASKED.test(v) ? v : '')
// 60: the most the script passes on (Get-MaskedOrg). One plain line: no control or line-breaking character.
const ORG_MAX = 60
// eslint-disable-next-line no-control-regex
const line = (v: unknown) => (typeof v === 'string' && v.length <= ORG_MAX && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(v) ? v.trim() : '')
// Belt and braces: an org that still holds an address the script did not mask is dropped.
const orgOf = (v: unknown) => { const o = line(v); return /[^\s@*]{2,}@/.test(o) ? '' : o }

export function accountFrom(raw: any, now = Date.now()): ClaudeAccount {
  const installed = raw?.installed === true
  const readable = installed && raw?.readable === true
  const loggedIn = readable && raw?.loggedIn === true
  const authMethod = readable ? word(raw?.authMethod) : ''
  return {
    installed, readable, loggedIn, authMethod,
    apiProvider: readable ? word(raw?.apiProvider) : '',
    subscription: loggedIn && authMethod === 'claude.ai',
    account: loggedIn ? masked(raw?.account) : '',
    org: loggedIn ? orgOf(raw?.org) : '',
    checkedAt: now,
  }
}

// Each check starts PowerShell and the CLI (about 0.8 s), so an answer is reused for 30 s; a failure is not.
// After that the last good answer is given at once while a fresh one is fetched, so the overview does not
// wait on the CLI (docs/ADR-006). A failed check forgets it, so the next visit waits and the failure is shown.
// The first check after the app starts still waits. `fresh` (the card's "check again", and after a switch)
// skips both, and waits for the new answer.
const TTL_MS = 30_000
let cached: { at: number; p: Promise<ClaudeAccount> } | null = null
let lastGood: ClaudeAccount | null = null

// `run` is the script runner; a test passes its own, so this rule can be tested without PowerShell.
export function claudeAccount(now = Date.now(), run: (command: string) => Promise<string> = runScript, fresh = false): Promise<ClaudeAccount> {
  if (!fresh && cached && now - cached.at < TTL_MS) return cached.p
  const p = run('auth-status').then(out => {
    let raw: unknown
    try { raw = JSON.parse(out) } catch { throw new HttpError(502, 'อ่านสถานะบัญชี Claude ไม่ได้') }
    return { ...accountFrom(raw, now), folder: botConfigDir() ? 'own' as const : 'shared' as const }
  })
  const entry = { at: now, p }
  cached = entry
  // Only the newest check may set or clear what is remembered: one started before a switch (forgetAccount)
  // and answering after it would otherwise bring the old account back (audit B3).
  p.then(a => { if (cached === entry) lastGood = a }, () => { if (cached === entry) { lastGood = null; cached = null } })
  return lastGood && !fresh ? Promise.resolve(lastGood) : p
}

// docs/ADR-021: the plan, Claude Code's version, its models and its advisor as Claude Code itself says them at the
// start of a session (`discord-bot.ps1 claude-info`: no prompt, no quota, no hook, no plugin server, nothing of the
// e-mail). lib/contract/app.ts ClaudeInfo is what the route sends of it.
export type ClaudeInfo = {
  installed: boolean
  answered: boolean // Claude Code gave its answer
  plan: string // e.g. "Claude Ultra", or '' when it did not say
  version: string // e.g. "2.1.302"
  problem: string // why there is no answer: 'timeout', 'no answer', 'refused', 'failed', or ''
  models: ClaudeModel[] // the models as `/model` lists them (lib/sources/claude-code/models.ts)
  advisors: AdvisorFacts // what its /advisor command takes, or why that is not known (the same file)
  checkedAt: number
}
// The same rules as the script's, again here: anything else is dropped rather than shown.
const PLAN = /^[A-Za-z0-9][A-Za-z0-9 ._+()-]{0,39}$/
const VERSION = /^\d{1,4}(\.\d{1,6}){1,3}([.+-][0-9A-Za-z.-]{1,30})?$/
const PROBLEMS = new Set(['timeout', 'no answer', 'refused', 'failed'])
const fits = (v: unknown, rule: RegExp) => (typeof v === 'string' && rule.test(v) ? v : '')

export function infoFrom(raw: any, now = Date.now()): ClaudeInfo {
  const installed = raw?.installed === true
  const answered = installed && raw?.answered === true
  const models = answered ? modelsFrom(raw?.models) : []
  return {
    installed, answered,
    plan: answered ? fits(raw?.plan, PLAN) : '',
    version: answered ? fits(raw?.version, VERSION) : '',
    problem: installed && !answered ? (PROBLEMS.has(raw?.problem) ? raw.problem : 'no answer') : '',
    models,
    advisors: answered ? advisorsFrom(raw?.advisor, models) : unknownAdvisors(),
    checkedAt: now,
  }
}

// Asking starts PowerShell and Claude Code (about 2.3 s, measured 2026-11-16), and neither the plan nor the version
// changes often: an answer is reused for 10 minutes, then the last good one is given at once while a new one is
// fetched, as for the account above. A failed ask is not kept. `fresh` (the card's "check again", and after a
// switch) waits for a new answer.
const INFO_TTL_MS = 10 * 60_000
let infoCached: { at: number; p: Promise<ClaudeInfo> } | null = null
let infoGood: ClaudeInfo | null = null

export function claudeInfo(now = Date.now(), run: (command: string) => Promise<string> = runScript, fresh = false): Promise<ClaudeInfo> {
  if (!fresh && infoCached && now - infoCached.at < INFO_TTL_MS) return infoCached.p
  // A test instance answers from its made-up file when there is one (lib/sources/claude-code/info.ts), never this PC's Claude Code.
  const made = standInAnswer()
  const p = (made !== null ? Promise.resolve(made) : run('claude-info')).then(out => {
    let raw: unknown
    try { raw = JSON.parse(out) } catch { throw new HttpError(502, 'อ่านคำตอบของ Claude Code ไม่ได้') }
    return infoFrom(raw, now)
  })
  const entry = { at: now, p }
  infoCached = entry
  // An answer without the plan is not a good one to fall back on: the next ask waits and shows what happened.
  // A good one also becomes the bot page's choices of model and advisor (an empty list never replaces a good one).
  // A new list also writes the guard's policies again: which models a subagent may use is worked out from it
  // (lib/project.ts subagentChoice, subagentEfforts), and the policy written at the app's start may predate the first answer.
  p.then(i => { if (infoCached === entry) { if (i.answered) { infoGood = i; if (rememberModels(i.models, now, i.advisors)) refreshGuardPolicies() } else { infoGood = null; infoCached = null } } }, () => { if (infoCached === entry) { infoGood = null; infoCached = null } })
  return infoGood && !fresh ? Promise.resolve(infoGood) : p
}

// After a switch nothing from before it is served again (audit B-M3): the next ask waits for a new check.
export function forgetAccount(): void {
  cached = null
  lastGood = null
  infoCached = null
  infoGood = null
}

// ADR-019 A2: the "change account" button. Refused unless the request comes from this PC (signing in needs
// its browser, and a sign-out from a phone would leave the bot signed out with nobody there) and while the bot
// runs (the script refuses that too). A test instance (safe mode) opens nothing. `open` starts the window;
// a test passes its own, so these rules are tested without starting anything.
export type SwitchDeps = { local: boolean; safe: boolean; running: () => Promise<boolean>; open: () => void }
export async function switchAccount(d: SwitchDeps): Promise<{ ok: true; opened: boolean }> {
  if (!d.local) throw new HttpError(403, 'เปลี่ยนบัญชีได้เฉพาะที่คอมที่รันบอต: การ login ของ Claude ต้องเปิดเบราว์เซอร์ของคอมนั้น')
  if (await d.running()) throw new HttpError(409, 'ปิดบอตก่อน แล้วค่อยเปลี่ยนบัญชี')
  if (d.safe) return { ok: true, opened: false }
  d.open()
  forgetAccount()
  return { ok: true, opened: true }
}

// A visible console window on this PC's desktop, not waited for. `start` gives it a window of its own: the
// app's own console is hidden, and a child would share it. The command line is written out whole
// (windowsVerbatimArguments) because `start` reads its first quoted word as the window's title. The window
// runs the file through `cmd /c`, so it closes after the file's own pause (`start` alone would keep a prompt
// open). `file` is for a test's stand-in; the app always opens the real one. `start` is what starts the
// program: a test passes its own and reads the command line, so no window opens during a test run.
export type Starter = (cmd: string[], opts: { cwd: string; stdin: 'ignore'; stdout: 'ignore'; stderr: 'ignore'; env: Record<string, string>; windowsVerbatimArguments: true }) => { unref(): void }
export function openLoginWindow(file = join(CODE_ROOT, LOGIN_CMD), start: Starter = (cmd, opts) => Bun.spawn(cmd, opts)): void {
  if (!existsSync(file)) throw new HttpError(500, `ไม่พบ ${LOGIN_CMD} ในโฟลเดอร์ของบอต`)
  // ComSpec is Windows' own path to cmd.exe (found on Path without it); /d skips any AutoRun command of the user.
  const cmd = process.env.ComSpec || 'cmd.exe'
  // A quote or % in a path would end the quoted path early or be expanded by cmd.
  if (/["%]/.test(file + cmd)) throw new HttpError(500, `เปิด ${LOGIN_CMD} จากโฟลเดอร์นี้ไม่ได้: ชื่อโฟลเดอร์มี " หรือ %`)
  const proc = start([cmd, `/d /c start "Claude login" "${cmd}" /d /c "${file}"`], {
    cwd: dirname(file), stdin: 'ignore', stdout: 'ignore', stderr: 'ignore', env: childEnv(), windowsVerbatimArguments: true,
  })
  proc.unref()
}
