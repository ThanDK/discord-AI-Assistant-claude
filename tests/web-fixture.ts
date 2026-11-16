// The real settings app in safe mode on made-up data in a temp folder: nothing reaches Discord, no bot
// starts, no tunnel opens, and it answers on this PC only. tests/web-preview.ts looks at it with a browser,
// and tests/settings/web-contract.test.ts holds the shared contract to what it really sends.
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { remove } from './settings/temp'
import { infoFileText, standInText } from './claude-models-fixture'

const REPO = resolve(import.meta.dir, '..')
const OWNER = '100000000000000001'
const FRIEND = '100000000000000002'
const NEWBIE = '100000000000000003'
const STRANGER = '100000000000000004'

// Made-up Discord (lib/discord.ts reads this in safe mode in place of Discord): the bot is in three servers.
// HOME is chosen and readable. ART is chosen and cannot be read just now. ELSE is a server someone else added the
// public bot to, which nobody chose. Without this the pages were only looked at with one server, or none
// (docs/ADR-019).
export const BOT = '900000000000000042'
export const HOME = '900000000000000001'
export const ART = '900000000000000002'
export const ELSE = '900000000000000003'
export const ROOM = { general: '320000000000000001', dev: '320000000000000002', secret: '320000000000000003', forum: '320000000000000004', voice: '320000000000000005', news: '320000000000000006', deleted: '320000000000000007', inArt: '320000000000000008', inElse: '320000000000000009' }
const READ = String((1n << 10n) | (1n << 16n))
const HIDE = String(1n << 10n)
export const DISCORD: Record<string, unknown> = {
  '/users/@me': { id: BOT, username: 'preview-bot', global_name: 'บอตตัวอย่าง', avatar: null },
  // The people of the preview have names, as real people do: a page was only ever looked at with bare ids.
  [`/users/${OWNER}`]: { id: OWNER, username: 'owner.one', global_name: 'เจ้าของ', avatar: null },
  [`/users/${FRIEND}`]: { id: FRIEND, username: 'friend.dev', global_name: 'เพื่อนนักพัฒนา', avatar: null },
  [`/users/${NEWBIE}`]: { id: NEWBIE, username: 'newbie', global_name: null, avatar: null },
  '/users/@me/guilds?limit=200': [
    { id: HOME, name: 'IT LEARNING (ตัวอย่าง)', icon: null }, { id: ART, name: 'Art Team', icon: null }, { id: ELSE, name: 'เซิร์ฟเวอร์ของคนอื่น', icon: null },
  ],
  [`/guilds/${HOME}/roles`]: [{ id: HOME, permissions: READ }],
  [`/guilds/${HOME}/members/${BOT}`]: { roles: [] },
  [`/guilds/${HOME}/channels`]: [
    { id: '310000000000000001', type: 4, name: 'งาน', position: 1 }, { id: '310000000000000002', type: 4, name: 'ศิลป์', position: 2 },
    { id: ROOM.general, type: 0, name: 'general', position: 0, permission_overwrites: [] },
    { id: ROOM.news, type: 5, name: 'ประกาศ', position: 1, permission_overwrites: [] },
    { id: ROOM.dev, type: 0, name: 'dev-room', parent_id: '310000000000000001', position: 0, permission_overwrites: [] },
    { id: ROOM.voice, type: 2, name: 'ห้องประชุม', parent_id: '310000000000000001', position: 1, permission_overwrites: [] },
    { id: ROOM.forum, type: 15, name: 'share-zone', parent_id: '310000000000000002', position: 0, permission_overwrites: [] },
    { id: ROOM.secret, type: 0, name: 'private-art', parent_id: '310000000000000002', position: 1, permission_overwrites: [{ id: HOME, type: 0, allow: '0', deny: HIDE }] },
  ],
  [`/guilds/${ART}/channels`]: { error: 503 },
}

// A preview that is ended from outside cannot remove its folder: Playwright ends the one it started for the
// look and flow checks without a signal on Windows, so each run left one (182 had piled up in TEMP by
// 2026-11-15). Each folder names the process that made it, and every start removes the folders of processes
// that are gone: the last run's can be left, and they no longer pile up.
const OWNER_FILE = 'owner.pid'
function sweepPreviews(parent: string): void {
  const alive = (pid: number): boolean => {
    try { process.kill(pid, 0); return true } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM' }
  }
  for (const name of readdirSync(parent)) {
    if (!name.startsWith('web-preview-')) continue
    const dir = join(parent, name)
    try {
      let owner = 0
      try { owner = Number(readFileSync(join(dir, OWNER_FILE), 'utf8')) } catch { /* none: made before folders were named, or being made this moment */ }
      if (owner > 0 ? alive(owner) : Date.now() - statSync(dir).mtimeMs < 60_000) continue
      remove(dir, 500)
    } catch { /* gone meanwhile, or a program still holds it: the next start looks again */ }
  }
}

// `env` adds to the app's environment, for a test that stands in for a program the app starts. `key` is for
// a caller that must know the key before the app prints it (tests/look): 48 hex digits, or one is made up.
export function startFixture(port: number, output: 'inherit' | 'ignore' = 'inherit', config: Record<string, unknown> = {}, env: Record<string, string> = {}, wantedKey?: string) {
  // The real path, as in tests/settings/setup.ts: on a GitHub runner TEMP is spelled with an 8.3 name
  // (RUNNER~1), and the app refuses a workspace home whose real path is spelled another way. The flow
  // check's first run there showed it: the page could not make a workspace (docs/ADR-010).
  const parent = realpathSync.native(tmpdir())
  sweepPreviews(parent)
  const tmp = mkdtempSync(join(parent, 'web-preview-'))
  writeFileSync(join(tmp, OWNER_FILE), String(process.pid))
  const root = join(tmp, 'root')
  const state = join(tmp, 'state')
  for (const dir of [join(root, 'bot'), join(root, '.local'), join(root, 'logs'), state]) mkdirSync(dir, { recursive: true })

  writeFileSync(join(root, 'bot.config.json'), JSON.stringify({
    $schemaVersion: 6, owners: [OWNER], model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'preview', settingsPort: port,
    remoteAccess: false, autoStartBot: false, workspace: 'bot', clientId: '42', notify: { online: true, offline: true, url: true },
    // Two chosen servers, and a listed room of each kind the page must tell apart: one that is there, one that
    // was deleted, one whose server cannot be read just now, and one in a server that is not chosen.
    guildIds: [HOME, ART],
    roomAccess: {
      [ROOM.dev]: { allowFrom: [OWNER, FRIEND], guild: HOME }, [ROOM.deleted]: { allowFrom: [OWNER], guild: HOME },
      [ROOM.inArt]: { allowFrom: [OWNER], guild: ART }, [ROOM.inElse]: { allowFrom: [OWNER], guild: ELSE },
    },
    workspaces: { coordinator: { label: 'Coordinator', home: 'bot' } }, activeWorkspace: 'coordinator', ...config,
  }))
  writeFileSync(join(root, '.local', 'discord-stand-in.json'), JSON.stringify(DISCORD))
  // ADR-021: Claude Code's answer, made up the same way: the bot page's choices of model, the plan and the version.
  // The app is never let ask this PC's Claude Code from a test.
  writeFileSync(join(root, '.local', 'claude-stand-in.json'), standInText())
  writeFileSync(join(root, '.local', 'claude-info.json'), infoFileText())
  writeFileSync(join(root, 'bot', 'roles.json'), JSON.stringify({ users: { [OWNER]: { role: 'owner', commands: null, topics: [] }, [FRIEND]: { role: 'dev', commands: ['chat', '/status'], topics: ['art'] } } }))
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
