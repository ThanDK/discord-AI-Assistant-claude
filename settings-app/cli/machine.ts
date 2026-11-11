// scripts\machine.ps1 runs this (docs/ADR-008-new-machine.md):
//   export <folder>   copy this PC's settings into <folder>, ready to be zipped. No secret goes in.
//   import <folder>   put a bundle's settings on this PC, fitted to it. What was here is kept in a backup.
//   doctor [--json]   what is ready on this PC and what is left to do. Reads only; exit 1 on a `fail`.
// It imports nothing that opens the app's own files at load, so it runs on a PC with no settings yet.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { BUNDLE_VERSION, NOTE_TEXT, accessForBundle, bundleEntry, fitConfig, machineRows, namedFolders, settingsForBundle, settingsOnImport, type Facts, type Manifest, type Place, type Tool } from '../lib/machine'

// A test names its own folders. Only in safe mode: a variable left in a normal shell never moves the real ones.
const SAFE = process.env.SETTINGS_SAFE === '1'
const REPO = resolve(SAFE && process.env.MACHINE_ROOT ? process.env.MACHINE_ROOT : join(import.meta.dir, '..', '..'))
const HOME = resolve(SAFE && process.env.MACHINE_HOME ? process.env.MACHINE_HOME : homedir())
const STATE = join(HOME, '.claude', 'channels', 'discord')
const HERE: Place = { repo: REPO, home: HOME, workspacesRoot: join(HOME, 'DiscordBotWorkspaces') }
// The bot's notes are worth carrying; a huge folder is not what a settings file is for.
const MAX_FILE = 5 * 1024 * 1024
const MAX_TOTAL = 60 * 1024 * 1024

const json = (file: string) => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
const tryJson = (file: string) => { try { return json(file) } catch { return null } }
const put = (file: string, body: string | Uint8Array) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, body) }
const say = (line = '') => console.log(line)
const fail = (line: string): never => { console.error(line); process.exit(1) }

// Where a bundle name lives on this PC.
function placeOf(name: string): string | null {
  const e = bundleEntry(name)
  if (!e) return null
  if (e.kind === 'notes') return join(REPO, 'bot', ...e.rel.split('/'))
  if (e.kind === 'workspace') return join(HERE.workspacesRoot, e.id, ...e.rel.split('/'))
  return { config: join(REPO, 'bot.config.json'), roles: join(REPO, 'bot', 'roles.json'), botSettings: join(REPO, 'bot', '.claude', 'settings.json'), access: join(STATE, 'access.json') }[e.kind]
}

function filesUnder(dir: string, prefix: string): string[] {
  if (!existsSync(dir)) return []
  const out: string[] = []
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (d.isSymbolicLink()) continue
    if (d.isDirectory()) out.push(...filesUnder(join(dir, d.name), `${prefix}${d.name}/`))
    else if (d.isFile()) out.push(`${prefix}${d.name}`)
  }
  return out
}

function runExport(target: string): void {
  if (!existsSync(join(REPO, 'bot.config.json'))) fail('ยังไม่มีค่าตั้งบนเครื่องนี้ (bot.config.json) จึงไม่มีอะไรให้เก็บ')
  if (existsSync(target) && readdirSync(target).length) fail(`โฟลเดอร์ปลายทางต้องว่าง: ${target}`)
  const config = json(join(REPO, 'bot.config.json'))
  const names = ['bot.config.json', 'bot/roles.json', 'bot/.claude/settings.json', 'plugin/access.json',
    ...filesUnder(join(REPO, 'bot', 'progress'), 'bot/progress/'), ...filesUnder(join(REPO, 'bot', 'data'), 'bot/data/')]
  for (const [id, w] of Object.entries((config.workspaces ?? {}) as Record<string, { home?: unknown }>)) {
    const home = typeof w?.home === 'string' && /^[A-Za-z]:[\\/]/.test(w.home) ? w.home : null
    if (!home || resolve(home).toLowerCase() !== join(HERE.workspacesRoot, id).toLowerCase()) continue
    names.push(`workspaces/${id}/CLAUDE.md`, `workspaces/${id}/.claude/settings.json`, ...filesUnder(join(home, 'progress'), `workspaces/${id}/progress/`), ...filesUnder(join(home, 'data'), `workspaces/${id}/data/`))
  }
  const files: string[] = []
  const skipped: string[] = []
  let total = 0
  for (const name of names) {
    const from = placeOf(name)
    if (!from || !existsSync(from)) { if (from === null) skipped.push(`${name} (ชื่อไฟล์ที่ไม่รับ)`); continue }
    const size = statSync(from).size
    if (size > MAX_FILE || total + size > MAX_TOTAL) { skipped.push(`${name} (ใหญ่เกิน)`); continue }
    total += size
    if (name === 'plugin/access.json') put(join(target, name), JSON.stringify(accessForBundle(json(from)), null, 2))
    else if (name.endsWith('.claude/settings.json')) put(join(target, name), JSON.stringify(settingsForBundle(json(from)), null, 2))
    else { mkdirSync(dirname(join(target, name)), { recursive: true }); copyFileSync(from, join(target, name)) }
    files.push(name)
  }
  const commit = Bun.spawnSync(['git', 'rev-parse', 'HEAD'], { cwd: REPO }).stdout.toString().trim()
  const manifest: Manifest = { v: BUNDLE_VERSION, made: new Date().toISOString(), commit, from: HERE, files, skipped }
  put(join(target, 'manifest.json'), JSON.stringify(manifest, null, 2))
  say(`เก็บค่าตั้งแล้ว ${files.length} ไฟล์ (${(total / 1024).toFixed(0)} KB)`)
  for (const s of skipped) say(`  ข้าม: ${s}`)
  say('ไม่มี token หรือรหัสใดอยู่ในไฟล์นี้ · ข้างในมี Discord ID ของคนในรายชื่อและค่าตั้งของบอต จึงไม่ควรแชร์ในที่สาธารณะ')
  say('ไฟล์นี้คือค่าตั้งของบอต: ใครแก้ไฟล์นี้ได้ก็ตั้ง owner ได้ · วางลงเครื่องใหม่เฉพาะไฟล์ที่คุณสร้างเอง ไม่รับจากคนอื่น')
  say('ไม่ได้เก็บ: โฟลเดอร์ repos ของบอต (clone ใหม่ได้) และโฟลเดอร์งานที่ role ชี้ไป (ก๊อปเองถ้าต้องใช้)')
}

async function running(): Promise<string | null> {
  const port = Number(tryJson(join(REPO, 'bot.config.json'))?.settingsPort) || 7878
  try { if ((await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1500) })).ok) return 'แอปตั้งค่ากำลังทำงานอยู่ ปิดก่อน (discord-bot.ps1 settings-stop) แล้วลองใหม่' } catch { /* not running */ }
  if (existsSync(join(REPO, 'bot', '.bot.pid'))) {
    const pid = Number(readFileSync(join(REPO, 'bot', '.bot.pid'), 'utf8').trim())
    try { if (pid > 0) { process.kill(pid, 0); return 'บอตกำลังทำงานอยู่ ปิดก่อน (stop-bot.cmd) แล้วลองใหม่' } } catch { /* the pid is gone */ }
  }
  return null
}

async function runImport(source: string): Promise<void> {
  const manifest = tryJson(join(source, 'manifest.json')) as Manifest | null
  if (!manifest || manifest.v !== BUNDLE_VERSION || !Array.isArray(manifest.files) || typeof manifest.from?.home !== 'string' || typeof manifest.from?.workspacesRoot !== 'string') fail('ไฟล์นี้ไม่ใช่ไฟล์ค่าตั้งของบอต หรือมาจากรุ่นที่ใหม่กว่าโค้ดบนเครื่องนี้')
  const busy = SAFE ? null : await running()
  if (busy) fail(busy)
  const m = manifest as Manifest
  // Only names this version knows, and only files that are really in the folder.
  const names = m.files.filter(n => typeof n === 'string' && placeOf(n) && existsSync(join(source, n)))
  const config = names.includes('bot.config.json') ? tryJson(join(source, 'bot.config.json')) : null
  if (!config || typeof config !== 'object' || !Array.isArray(config.owners)) fail('ไฟล์ค่าตั้งข้างใน (bot.config.json) อ่านไม่ได้: ไม่ได้เปลี่ยนอะไรบนเครื่องนี้')
  for (const n of names.filter(n => n.endsWith('.json'))) if (tryJson(join(source, n)) === null) fail(`ไฟล์ ${n} ข้างในอ่านไม่ได้: ไม่ได้เปลี่ยนอะไรบนเครื่องนี้`)

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backup = join(HOME, 'DiscordBotBackups', `before-import-${stamp}`)
  let kept = 0
  for (const n of names) {
    const to = placeOf(n)!
    if (!existsSync(to)) continue
    mkdirSync(dirname(join(backup, n)), { recursive: true })
    copyFileSync(to, join(backup, n))
    kept++
  }
  const fitted = fitConfig(config, m.from, HERE)
  for (const n of names) {
    const to = placeOf(n)!
    if (n === 'bot.config.json') put(to, JSON.stringify(fitted.config, null, 2) + '\n')
    // Only the permission rules come out of a bundle's Claude Code settings, into what this PC already has.
    else if (n.endsWith('.claude/settings.json')) put(to, JSON.stringify(settingsOnImport(existsSync(to) ? tryJson(to) : null, json(join(source, n))), null, 2) + '\n')
    else { mkdirSync(dirname(to), { recursive: true }); copyFileSync(join(source, n), to) }
  }
  say(`วางค่าตั้งแล้ว ${names.length} ไฟล์ (จากเครื่องเดิมเมื่อ ${m.made.slice(0, 10)})`)
  // What the owner should recognise: a file that was changed on the way shows here.
  const owners = Array.isArray(fitted.config.owners) ? fitted.config.owners.map(String) : []
  say(`  owner ${owners.length} คน: ${owners.join(', ')}`)
  if (kept) say(`ของเดิมบนเครื่องนี้ ${kept} ไฟล์ เก็บไว้ที่ ${backup}`)
  for (const note of fitted.notes) say(`  ปรับให้เข้าเครื่องนี้: ${NOTE_TEXT[note.code](note)}`)
  const left = m.files.length - names.length
  if (left > 0) say(`  ข้าม ${left} ชื่อที่โค้ดรุ่นนี้ไม่รับ`)
  say('ความลับไม่ได้อยู่ในไฟล์ค่าตั้ง: ใส่ token และรหัสใหม่ตามที่ตารางตรวจเครื่องบอก')
}

// ---------- doctor ----------

const POWERSHELL = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
// One of the launcher's read-only JSON commands. null: it did not answer.
function launcher(command: string): any {
  if (SAFE) return null
  try {
    const p = Bun.spawnSync([POWERSHELL, '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(REPO, 'discord-bot.ps1'), command], { cwd: REPO, timeout: 60_000 })
    const line = p.stdout.toString().split(/\r?\n/).map(l => l.trim()).filter(l => l.startsWith('{')).pop()
    return line ? JSON.parse(line) : null
  } catch { return null }
}
function version(exe: string, args: string[], extra: string[] = []): string | null {
  for (const candidate of [exe, ...extra]) {
    try {
      const p = Bun.spawnSync([candidate, ...args], { timeout: 15_000 })
      const m = /(\d+\.\d+\.\d+)(?:\.windows\.(\d+))?/.exec(p.stdout.toString() + p.stderr.toString())
      if (p.exitCode === 0 && m) return m[2] ? `${m[1]}.${m[2]}` : m[1]
    } catch { /* not on this PC under that name */ }
  }
  return null
}

function facts(): Facts {
  const floors = (tryJson(join(REPO, 'toolchain.json'))?.local ?? {}) as Record<string, { min?: string }>
  const pf = process.env.ProgramFiles ?? 'C:\\Program Files'
  const tool = (name: string, args: string[], needed: boolean, extra: string[] = []): Tool => ({ name, installed: version(name, args, extra), min: floors[name]?.min ?? null, needed })
  const tools = [
    tool('git', ['--version'], true), tool('bun', ['--version'], true), tool('node', ['--version'], true), tool('claude', ['--version'], true),
    tool('tailscale', ['version'], false, [join(pf, 'Tailscale', 'tailscale.exe')]),
    tool('cloudflared', ['--version'], false, [join(pf, 'cloudflared', 'cloudflared.exe'), join(process.env['ProgramFiles(x86)'] ?? '', 'cloudflared', 'cloudflared.exe')]),
  ]
  const config = tryJson(join(REPO, 'bot.config.json')) as Record<string, any> | null
  const auth = launcher('auth-status')
  const guard = launcher('guard-check')
  const funnel = launcher('funnel-status')
  const state = launcher('state')
  const configDir = typeof config?.bot?.claudeConfigDir === 'string' && config.bot.claudeConfigDir ? config.bot.claudeConfigDir : join(HOME, '.claude')
  const port = Number(config?.settingsPort) || 7878
  const app = (() => {
    try { return Bun.spawnSync(['curl', '-s', '-m', '3', '-o', 'NUL', '-w', '%{http_code}', `http://127.0.0.1:${port}/health`]).stdout.toString().trim() === '200' } catch { return false }
  })()
  return {
    tools,
    packages: { root: existsSync(join(REPO, 'node_modules')), app: existsSync(join(REPO, 'settings-app', 'node_modules')), web: existsSync(join(REPO, 'settings-app', 'web', 'node_modules')) },
    claude: auth ? { installed: auth.installed !== false, loggedIn: !!auth.loggedIn, subscription: auth.authMethod === 'claude.ai' } : null,
    plugin: existsSync(join(configDir, 'plugins', 'cache', 'claude-plugins-official', 'discord')),
    // Whether each is there, never what it holds.
    secrets: { token: existsSync(join(STATE, '.env')), oauth: existsSync(join(REPO, '.local', 'discord-oauth-secret')), memory: existsSync(join(REPO, '.local', 'memory-token')), game: existsSync(join(REPO, '.local', 'game-token')) },
    gameRepos: Array.isArray(config?.director?.gameRepos) && config.director.gameRepos.length > 0,
    files: { config: !!config, roles: existsSync(join(REPO, 'bot', 'roles.json')), access: existsSync(join(STATE, 'access.json')) },
    owners: Array.isArray(config?.owners) ? config.owners.length : 0,
    director: typeof config?.director?.memoryRepo === 'string' && !!config.director.memoryRepo,
    folders: config ? namedFolders(config, REPO).map(d => ({ ...d, exists: existsSync(d.path) })) : [],
    guard: guard ? { ok: !!guard.ok, problems: Array.isArray(guard.problems) ? guard.problems.map(String) : [] } : null,
    funnel: funnel ? { installed: funnel.installed !== false, running: !!funnel.public && !!funnel.ours, url: typeof funnel.url === 'string' ? funnel.url : null, saved: typeof config?.oauthBaseUrl === 'string' && config.oauthBaseUrl ? config.oauthBaseUrl : null } : null,
    app,
    bot: !!state?.running,
  }
}

function runDoctor(asJson: boolean): void {
  const rows = machineRows(facts())
  if (asJson) { say(JSON.stringify(rows)); process.exit(rows.some(r => r.state === 'fail') ? 1 : 0) }
  const mark = { ok: '[พร้อม]  ', todo: '[ต้องทำ] ', fail: '[ขาด]    ', info: '[รู้ไว้]  ' }
  for (const r of rows) {
    say(`${mark[r.state]} ${r.text}`)
    if (r.fix && r.state !== 'ok') say(`            → ${r.fix}`)
  }
  const count = (s: string) => rows.filter(r => r.state === s).length
  say()
  say(count('fail') + count('todo') === 0 ? 'เครื่องนี้พร้อมใช้งาน' : `เหลือ ${count('fail')} อย่างที่ขาด และ ${count('todo')} อย่างที่ต้องทำเอง`)
  process.exit(count('fail') ? 1 : 0)
}

const [command, arg] = process.argv.slice(2)
if (command === 'export' && arg) runExport(resolve(arg))
else if (command === 'import' && arg) await runImport(resolve(arg))
else if (command === 'doctor') runDoctor(arg === '--json')
else fail('usage: machine.ts export <folder> | import <folder> | doctor [--json]')
