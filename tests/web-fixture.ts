// The real settings app in safe mode on made-up data in a temp folder: nothing reaches Discord, no bot
// starts, no tunnel opens, and it answers on this PC only. tests/web-preview.ts looks at it with a browser,
// and tests/settings/web-contract.test.ts holds the shared contract to what it really sends.
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { remove } from './settings/temp'

const REPO = resolve(import.meta.dir, '..')
const OWNER = '100000000000000001'
const FRIEND = '100000000000000002'
const NEWBIE = '100000000000000003'
const STRANGER = '100000000000000004'

// `env` adds to the app's environment, for a test that stands in for a program the app starts. `key` is for
// a caller that must know the key before the app prints it (tests/look): 48 hex digits, or one is made up.
export function startFixture(port: number, output: 'inherit' | 'ignore' = 'inherit', config: Record<string, unknown> = {}, env: Record<string, string> = {}, wantedKey?: string) {
  // The real path, as in tests/settings/setup.ts: on a GitHub runner TEMP is spelled with an 8.3 name
  // (RUNNER~1), and the app refuses a workspace home whose real path is spelled another way. The flow
  // check's first run there showed it: the page could not make a workspace (docs/ADR-010).
  const tmp = mkdtempSync(join(realpathSync.native(tmpdir()), 'web-preview-'))
  const root = join(tmp, 'root')
  const state = join(tmp, 'state')
  for (const dir of [join(root, 'bot'), join(root, '.local'), join(root, 'logs'), state]) mkdirSync(dir, { recursive: true })

  writeFileSync(join(root, 'bot.config.json'), JSON.stringify({
    $schemaVersion: 6, owners: [OWNER], model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'preview', settingsPort: port,
    remoteAccess: false, autoStartBot: false, workspace: 'bot', clientId: '42', roomAccess: {}, notify: { online: true, offline: true, url: true },
    workspaces: { coordinator: { label: 'Coordinator', home: 'bot' } }, activeWorkspace: 'coordinator', ...config,
  }))
  writeFileSync(join(root, 'bot', 'roles.json'), JSON.stringify({ users: { [OWNER]: { role: 'owner', commands: null, topics: [] }, [FRIEND]: { role: 'dev', commands: null, topics: ['art'] } } }))
  writeFileSync(join(root, 'bot', 'CLAUDE.md'), '# Made-up instructions for the preview\n')
  writeFileSync(join(state, 'access.json'), JSON.stringify({
    dmPolicy: 'allowlist', allowFrom: [OWNER, FRIEND, NEWBIE], groups: {},
    pending: { abc123: { senderId: STRANGER, chatId: STRANGER, createdAt: Date.now() - 300_000, expiresAt: Date.now() + 3_000_000, replies: 1 } },
  }))

  // A few lines of each log, so the tables have rows.
  const now = new Date()
  const at = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString()
  const lines = (rows: unknown[]) => rows.map(r => JSON.stringify(r)).join('\n') + '\n'
  writeFileSync(join(root, 'logs', `audit-${now.toISOString().slice(0, 10)}.jsonl`), lines([
    { ts: at(9), tool: 'mcp__plugin_discord_discord__reply', input: 'made-up reply', resultChars: 42 },
    { ts: at(3), tool: 'Read', input: 'docs/plan.md', resultChars: 1234 },
  ]))
  writeFileSync(join(root, 'logs', `admin-${now.toISOString().slice(0, 7)}.jsonl`), lines([{ ts: at(20), actor: 'local', action: 'บันทึกผู้ใช้', detail: `${FRIEND} → dev` }]))

  // What the usage page counts (lib/usage.ts): made-up answers over the last two weeks, a few of them from
  // subagents, with two days of nothing. Without these the page showed "nothing yet" in every preview, and
  // its chart and tables were never looked at.
  const home = join(root, 'bot')
  const sessions = join(root, 'claude-projects', resolve(home).replace(/[^A-Za-z0-9]/g, '-'))
  mkdirSync(sessions, { recursive: true })
  const busy = [4, 18, 0, 32, 21, 7, 56, 44, 2, 11, 29, 0, 63, 38]
  writeFileSync(join(sessions, 'made-up.jsonl'), lines(busy.flatMap((n, day) => Array.from({ length: Math.ceil(n / 8) }, (_, k) => ({
    type: 'assistant', timestamp: at((busy.length - 1 - day) * 1440 + k), sessionId: `made-up-${day}`, isSidechain: k % 4 === 3, cwd: home,
    message: {
      id: `made-up-${day}-${k}`, model: 'claude-sonnet-5-5', content: [{ type: 'text', text: 'made-up' }],
      usage: { input_tokens: 900 * n, output_tokens: 600 * n, cache_read_input_tokens: 70_000 * n, cache_creation_input_tokens: 4_000 * n, cache_creation: { ephemeral_5m_input_tokens: 4_000 * n, ephemeral_1h_input_tokens: 0 } },
    },
  })))))

  const key = wantedKey && /^[0-9a-f]{48}$/.test(wantedKey) ? wantedKey : randomBytes(24).toString('hex')
  writeFileSync(join(root, '.local', 'settings.key'), key)

  const server = Bun.spawn(['bun', join(REPO, 'settings-app', 'server.ts')], {
    cwd: join(REPO, 'settings-app'),
    env: { ...process.env, ...env, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: state, SETTINGS_PORT: String(port) },
    stdout: output,
    stderr: output,
  })
  // Ends the app, waits until it is gone, then removes its folder. Removing at once, as this did before, failed
  // whenever the app still held a file, and no next clean-up ever came: the folder stayed in TEMP.
  const stop = async (): Promise<void> => {
    server.kill()
    await server.exited
    try { remove(tmp) } catch { /* a program the app started is still in the folder after five seconds */ }
  }
  return { key, server, stop, root, base: `http://localhost:${port}` }
}
