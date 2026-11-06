// The Angular pages against the real role service, on made-up data in a temp folder: no token, no
// login, nothing reaches Discord, and this PC only. For looking at a page while building it.
// bun tests/web-preview.ts           as if on this PC
// PREVIEW_INTERNET=1 bun ...         as if from the internet (critical rights are refused)
// Build the pages first: in settings-app/web, node node_modules/@angular/cli/bin/ng.js build
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const TMP = mkdtempSync(join(tmpdir(), 'web-preview-'))
const ROOT = join(TMP, 'root')
const STATE = join(TMP, 'state')
mkdirSync(join(ROOT, 'bot'), { recursive: true })
mkdirSync(join(ROOT, '.local'), { recursive: true })
mkdirSync(STATE, { recursive: true })
process.env.SETTINGS_ROOT = ROOT
process.env.DISCORD_STATE_DIR = STATE
process.env.SETTINGS_SAFE = '1'

const OWNER = '100000000000000001'
const FRIEND = '100000000000000002'
const NEWBIE = '100000000000000003'
writeFileSync(join(ROOT, 'bot.config.json'), JSON.stringify({
  $schemaVersion: 6, owners: [OWNER], model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'preview', settingsPort: 7980,
  remoteAccess: false, autoStartBot: false, workspace: 'bot', clientId: '42', roomAccess: {}, notify: { online: true, offline: true, url: true },
  workspaces: { coordinator: { label: 'Coordinator', home: 'bot' } }, activeWorkspace: 'coordinator',
}))
writeFileSync(join(ROOT, 'bot', 'roles.json'), JSON.stringify({ users: { [OWNER]: { role: 'owner', commands: null, topics: [] }, [FRIEND]: { role: 'dev', commands: null, topics: [] } } }))
writeFileSync(join(STATE, 'access.json'), JSON.stringify({ dmPolicy: 'allowlist', allowFrom: [OWNER], groups: {}, pending: {} }))

// After the environment above: lib/store.ts reads it when it is first imported.
const { Hono } = await import('../settings-app/node_modules/hono/dist/index.js')
const { HttpError } = await import('../settings-app/lib/store')
const { registerRoleRoutes } = await import('../settings-app/lib/roles/routes')

const local = process.env.PREVIEW_INTERNET !== '1'
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
const app = new Hono()
app.onError((e: Error) => (e instanceof HttpError ? json({ error: e.message, ...(e as any).extra }, (e as any).status) : json({ error: e.message }, 500)))
app.get('/api/state', () => json({
  me: { local },
  users: [
    { id: OWNER, name: 'เจ้าของ', username: 'owner', owner: true },
    { id: FRIEND, name: 'เพื่อน dev', username: 'friend', owner: false },
    { id: NEWBIE, name: null, username: null, owner: false },
  ],
}))
registerRoleRoutes((method, path, fn) => {
  app.on(method, `/api/${path}`, async (c: any) => {
    const body = method === 'GET' || !c.req.raw.body ? {} : await c.req.json()
    return fn({ ctx: { local }, body, id: c.req.param('id') ?? '', actor: 'preview', log: () => {} })
  })
}, json)

const DIST = resolve(import.meta.dir, '..', 'settings-app', 'web', 'dist', 'browser')
if (!existsSync(DIST)) throw new Error('build the pages first')
app.get('/', (c: any) => c.redirect('/app/roles'))
app.get('/app/*', (c: any) => {
  const name = new URL(c.req.url).pathname.slice('/app/'.length)
  const file = join(DIST, name)
  return new Response(Bun.file(name && existsSync(file) ? file : join(DIST, 'index.html')))
})

const port = Number(process.env.PREVIEW_PORT ?? 7980)
Bun.serve({ port, hostname: '127.0.0.1', fetch: app.fetch })
console.log(`preview on http://localhost:${port}/app/roles, data in ${TMP}, ${local ? 'as this PC' : 'as from the internet'}`)
