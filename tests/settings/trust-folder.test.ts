// Trusting a workspace folder (docs/ADR-020 E3). The app told the owner to "open claude in this folder": that
// folder's settings turn the Discord plugin on, whose server connects in every session, so a second connection
// was made on the bot's token; and a bot with a Claude folder of its own never saw the trust, which went into
// the person's own folder. Now there is a command for it. It cannot be walked here (it needs the bot stopped
// and a person at the PC), so what is held is: what it refuses, how it starts Claude Code, and that every place
// that tells the owner what to do names the command and warns against the old way.
import './setup'
import { beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ROOT, seed } from './setup'
import { tempDir } from './temp'
import { writeJson } from '../../settings-app/lib/infra/json-file'
import { TRUST_CMD, TRUST_TEXT, createWorkspace } from '../../settings-app/lib/workspaces'
import { preflight } from '../../settings-app/lib/domain/switch'
import { WORKSPACES } from '../../settings-app/web/src/app/core/i18n/workspaces'
import { RUN_LIMIT_MS, pool, run } from '../pool'

const REPO = resolve(import.meta.dir, '..', '..')
const script = readFileSync(join(REPO, 'discord-bot.ps1'), 'utf8').replaceAll('\r\n', '\n')
// One function of the script, from its first line to the line that closes it.
const fn = (name: string) => {
  const from = script.indexOf(`function ${name} {`)
  expect(from).toBeGreaterThan(-1)
  return script.slice(from, script.indexOf('\n}\n', from))
}

describe('the command', () => {
  test('it stops before anything else while the bot runs', () => {
    const body = fn('Set-FolderTrust')
    const refuse = body.indexOf("if ($procs.Roots.Count) { throw 'The bot is running")
    expect(refuse).toBeGreaterThan(-1)
    for (const later of ['Get-TrustFolders', 'Read-Host', 'New-CleanStartInfo']) expect(body.indexOf(later)).toBeGreaterThan(refuse)
  })

  test('Claude Code starts in the folder, in the bot\'s own environment, with no plugin server', () => {
    const body = fn('Set-FolderTrust')
    expect(body).toContain("New-CleanStartInfo $claude '--strict-mcp-config' $w.Dir $botEnv")
    expect(body).toContain('$botEnv = Get-BotEnv')
    // Never in this shell's environment, where a CLAUDE_CONFIG_DIR of the Windows user would send the trust elsewhere.
    expect(body).not.toMatch(/&\s*\$claude/)
  })

  test('only folders the app made are offered, checked by the rule a start uses; the bot folder of the checkout is not', () => {
    const body = fn('Get-TrustFolders')
    expect(body).toContain('(Test-WorkspaceDir $dir) -or -not (Test-WorkspaceHome $p.Name $dir)')
    expect(body).toContain('Test-Path -LiteralPath $full -PathType Container')
  })

  test('the launcher is the same as the login one, for this command', () => {
    const cmd = readFileSync(join(REPO, TRUST_CMD), 'utf8')
    expect(cmd).toBe(readFileSync(join(REPO, 'setup-claude-login.cmd'), 'utf8').replace(' claude-login', ' trust-folder'))
    expect(cmd).toContain('\r\n')
    expect(script).toContain("'trust-folder'   { Set-FolderTrust }")
  })

  // A real run, on a made-up folder with no workspace of the app's making. On a PC where a bot runs it refuses;
  // elsewhere it says there is nothing to trust. Either way it asks nothing and starts nothing.
  const jobs = pool()
  beforeAll(jobs.run, RUN_LIMIT_MS)
  const ran = jobs.add(async () => {
    const root = tempDir('trust-folder-')
    try {
      const p = await run(['powershell', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(REPO, 'discord-bot.ps1'), 'trust-folder'], { env: { ...process.env, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: root } })
      return { code: p.code, text: p.out + p.err }
    } finally { rmSync(root, { recursive: true, force: true }) }
  })
  test('with nothing to trust it ends by itself, or refuses because a bot is running', () => {
    const r = ran()
    if (r.code === 0) expect(r.text).toContain('No workspace folder needs this')
    else expect(r.text).toContain('The bot is running')
  })
})

describe('what the owner is told', () => {
  test('before a switch: the command, with the bot stopped, and never "open claude" by hand', () => {
    seed({ config: { $schemaVersion: 6, owners: ['100000000000000001'], workspaces: { coordinator: { label: 'Coordinator', template: 'coordinator', home: 'bot' } }, activeWorkspace: 'coordinator' } })
    writeJson(join(ROOT, 'bot', '.claude', 'settings.json'), { permissions: { allow: [], ask: [], deny: [] }, hooks: {} })
    createWorkspace({ id: 'art', template: 'blank' })
    const trust = (id: string) => preflight(id).checks.find(c => c.id === 'trust')!
    expect(trust('art')).toEqual({ id: 'trust', ok: null, text: TRUST_TEXT })
    expect(TRUST_TEXT).toContain(TRUST_CMD)
    expect(TRUST_TEXT).toContain('ปิดบอต')
    expect(TRUST_TEXT).toContain('อย่าเปิด claude ในโฟลเดอร์นี้เอง')
    // The bot folder of the checkout needs nothing.
    expect(trust('coordinator').ok).toBe(true)
  })

  test('the page\'s own words say the same: the switch note, and the note of moving the coordinator out of the repo', () => {
    expect(WORKSPACES.trust).toBe(TRUST_TEXT)
    const move = WORKSPACES.moveText('C:\\repo\\bot', 'C:\\Users\\x\\DiscordBotWorkspaces', 'coordinator')
    expect(move).toContain(TRUST_CMD)
    expect(move).not.toContain('trust โฟลเดอร์ใหม่ใน Claude Code บนคอม')
  })
})
