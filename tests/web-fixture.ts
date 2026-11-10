// The real settings app in safe mode on made-up data in a temp folder: nothing reaches Discord, no bot
// starts, no tunnel opens, and it answers on this PC only. tests/web-preview.ts looks at it with a browser,
// and tests/settings/web-contract.test.ts holds the shared contract to what it really sends.
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const REPO = resolve(import.meta.dir, '..')
const OWNER = '100000000000000001'
const FRIEND = '100000000000000002'
const NEWBIE = '100000000000000003'
const STRANGER = '100000000000000004'

// `env` adds to the app's environment, for a test that stands in for a program the app starts.
export function startFixture(port: number, output: 'inherit' | 'ignore' = 'inherit', config: Record<string, unknown> = {}, env: Record<string, string> = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'web-preview-'))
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

  const key = randomBytes(24).toString('hex')
  writeFileSync(join(root, '.local', 'settings.key'), key)

  const server = Bun.spawn(['bun', join(REPO, 'settings-app', 'server.ts')], {
    cwd: join(REPO, 'settings-app'),
    env: { ...process.env, ...env, SETTINGS_SAFE: '1', SETTINGS_ROOT: root, DISCORD_STATE_DIR: state, SETTINGS_PORT: String(port) },
    stdout: output,
    stderr: output,
  })
  const stop = () => {
    server.kill()
    try {
      rmSync(tmp, { recursive: true, force: true })
    } catch { /* the server may still hold a file: the temp folder goes with the next clean-up */ }
  }
  return { key, server, stop, base: `http://localhost:${port}` }
}
