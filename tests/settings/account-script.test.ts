// ADR-019 A1: discord-bot.ps1 masks the Claude account's e-mail before anything leaves it, and the full address
// never reaches the app. Run on made-up addresses only: the masking functions cut out of the script, and the
// whole `auth-status` with a fake `claude` that answers like `claude auth status`. Nothing real is signed in,
// out or started. Also the parts of Set-ClaudeLogin, Invoke-Check and the invite link that cannot be run here
// (they sign out this PC's Claude Code or read the bot's token), held by their text.
// First, before any app module: lib/store.ts fixes its folders when it is first imported (./setup.ts).
import './setup'
import { beforeAll, describe, expect, test } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tempDir } from './temp'
import { accountFrom } from '../../settings-app/lib/account'
import { RUN_LIMIT_MS, pool, run } from '../pool'

const REPO = resolve(import.meta.dir, '..', '..')
const SRC = readFileSync(join(REPO, 'discord-bot.ps1'), 'utf8')
const fn = (name: string, next: string) => SRC.slice(SRC.indexOf(`function ${name}`), SRC.indexOf(next, SRC.indexOf(`function ${name}`)))
const jobs = pool()
beforeAll(jobs.run, RUN_LIMIT_MS)
const ps = ['powershell', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass']

// The two functions alone, on a table of made-up addresses.
const MASKING = fn('Get-MaskedEmail', '# The Claude account the bot would use')
const EMAILS: [string, string][] = [
  ['kenneth@gmail.com', 'k***h@gmail.com'], ['ab@example.com', 'a***@example.com'], ['a@example.com', 'a***@example.com'],
  ['abc@example.com', 'a***c@example.com'], ['', ''], ['no-at-sign', ''], ['@example.com', ''], ['name@', ''],
]
// The functions and a few lines that call them, in a script file of their own (no quoting through a command line),
// the made-up values in a JSON file beside it.
const cut = (call: string, values: unknown) => jobs.add(() => {
  const d = tempDir('mask-')
  writeFileSync(join(d, 'v.json'), JSON.stringify(values))
  writeFileSync(join(d, 'try.ps1'), `${MASKING}\n$v = [IO.File]::ReadAllText($env:VECTORS) | ConvertFrom-Json\nConvertTo-Json -Compress @(@($v) | ForEach-Object { ${call} })\n`)
  return run([...ps, '-File', join(d, 'try.ps1')], { env: { ...process.env, VECTORS: join(d, 'v.json') } })
})
const masked = cut('Get-MaskedEmail $_', EMAILS.map(e => e[0]))
const ORGS: [string, string, string][] = [
  ["KENNETH@gmail.com's Organization", 'kenneth@gmail.com', "k***h@gmail.com's Organization"],
  ["someone.else@corp.example's Organization", '', "s***e@corp.example's Organization"],
  ['Team $1 of x', 'p$1@x.example', 'Team $1 of x'],
  ['x'.repeat(70), '', 'x'.repeat(60)],
]
const orgs = cut('Get-MaskedOrg $_[0] $_[1]', ORGS.map(o => [o[0], o[1]]))

describe('the masking functions', () => {
  test('first and last character of the name, *** between, the domain in full', () => {
    const r = masked()
    expect(r.err).toBe('')
    expect(JSON.parse(r.out)).toEqual(EMAILS.map(e => e[1]))
  })
  test('the organization: the address masked in any case, every other address too, then cut to 60', () => {
    const r = orgs()
    expect(r.err).toBe('')
    expect(JSON.parse(r.out)).toEqual(ORGS.map(o => o[2]))
  })
  test('every masked address is one the app keeps', () => {
    for (const [, m] of EMAILS.filter(e => e[1])) expect(accountFrom({ installed: true, readable: true, loggedIn: true, account: m }).account).toBe(m)
  })
})

// The whole command, as the app runs it (safe mode, a throwaway data folder), with a fake `claude` on the path.
const EMAIL = 'Kenneth.Made-Up@example.com'
const authStatus = (answer: Record<string, unknown>) => jobs.add(async () => {
  const root = tempDir('auth-status-')
  for (const d of ['bot', '.local', 'state', 'fake']) mkdirSync(join(root, d), { recursive: true })
  writeFileSync(join(root, 'bot.config.json'), JSON.stringify({ $schemaVersion: 6, workspace: 'bot', model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'x' }))
  writeFileSync(join(root, 'fake', 'claude.cmd'), `@echo off\r\necho ${JSON.stringify(answer)}\r\n`)
  const env: Record<string, string | undefined> = { ...process.env }
  const pathKey = Object.keys(env).find(k => k.toLowerCase() === 'path') ?? 'Path'
  const path = env[pathKey]
  for (const k of Object.keys(env)) if (k.toLowerCase() === 'path') delete env[k]
  return run([...ps, '-File', join(REPO, 'discord-bot.ps1'), 'auth-status'], {
    env: { ...env, Path: `${join(root, 'fake')};${path}`, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: join(root, 'state') },
  })
})
const withEmail = authStatus({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max', email: EMAIL, orgName: `${EMAIL.toUpperCase()}'s Organization`, orgId: 'org-made-up' })
const withoutEmail = authStatus({ loggedIn: false, authMethod: 'none' })

describe('auth-status, really run', () => {
  test('the account and the organization leave masked, and the full address in no case and nowhere', () => {
    const r = withEmail()
    expect(r.code).toBe(0)
    const answer = JSON.parse(r.out)
    expect(answer).toMatchObject({ installed: true, readable: true, loggedIn: true, authMethod: 'claude.ai', account: 'K***p@example.com', org: "K***p@example.com's Organization" })
    // Nothing of the name between its first and last character, in the output, the errors, or what the app keeps.
    const kept = JSON.stringify(accountFrom(answer))
    for (const text of [r.out, r.err, kept]) {
      expect(text.toLowerCase()).not.toContain('kenneth')
      expect(text.toLowerCase()).not.toContain('made-up@')
      expect(text).not.toContain('org-made-up')
    }
    expect(JSON.parse(kept)).toMatchObject({ account: 'K***p@example.com', org: "K***p@example.com's Organization" })
  })
  test('no e-mail: empty fields', () => {
    const r = withoutEmail()
    expect(r.code).toBe(0)
    expect(JSON.parse(r.out)).toMatchObject({ loggedIn: false, account: '', org: '' })
  })
})

describe('what cannot be run here, by its text', () => {
  const login = fn('Set-ClaudeLogin', 'function Get-BotProcesses')
  test('Set-ClaudeLogin: both steps in the bot\'s clean environment, shared folder or not (audit F8)', () => {
    expect(login).toContain("New-CleanStartInfo $claude 'auth logout' $dir $botEnv")
    expect(login).toContain("New-CleanStartInfo $claude 'auth login' $dir $botEnv")
    expect(login).not.toMatch(/&\s*\$claude\b/)
  })
  test('Set-ClaudeLogin: each step\'s exit code is read, and "not signed in" is said as such (audit F7)', () => {
    expect(login).toContain('$out.ExitCode')
    expect(login).toContain('$in.ExitCode')
    expect(login).toContain('Not signed in: run setup-claude-login.cmd again.')
    expect(login.indexOf('Not signed in')).toBeLessThan(login.indexOf('not a claude.ai subscription'))
  })
  test('Set-ClaudeLogin prints the account only masked', () => {
    expect(login).toContain('Get-MaskedEmail "$($A.email)"')
    expect(login).not.toMatch(/Write-Host[^\n]*\$(now|after)\.email/)
    expect(login).not.toMatch(/Write-Host \$(now|after)\b/)
  })
  test('the invite link lets Discord show its own server picker', () => {
    const invite = fn('Get-InviteUrl', 'function Get-GuildIds')
    expect(invite).not.toContain('guild_id=')
    expect(invite).not.toContain('disable_guild_select')
    const link = /"(https:\/\/discord\.com\/oauth2\/authorize\?[^"]+)"/.exec(invite)![1].replace('$clientId', '123456789012345678').replace('$Permissions', '274877983808')
    expect(link).toMatch(/^https:\/\/discord\.com\/oauth2\/authorize\?[\w=&%.+-]+$/)
  })
  test('check reports every listed server, and keeps the old fields for the first', () => {
    const check = fn('Invoke-Check', 'function Get-InviteUrl')
    expect(check).toContain('$ids = @(Get-GuildIds)')
    expect(check).toContain('guilds               = $servers')
    expect(check).toContain('guildId              = $firstId')
  })
})
