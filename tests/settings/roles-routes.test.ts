// The HTTP face of the role service, on Hono as the app uses it: the paths in the shared contract reach
// the right rule, and the service's refusals come out as the page expects them.
import { ROOT, seed } from './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Hono } from '../../settings-app/node_modules/hono/dist/index.js'
import { API_PATHS, RightsCheck, RolesView } from '../../settings-app/lib/contract/roles'
import { registerRoleRoutes } from '../../settings-app/lib/roles/routes'
import { HttpError } from '../../settings-app/lib/infra/http-error'

const OWNER = '100000000000000001'
const OTHER = '100000000000000002'
const role = { label: 'Tester', commands: ['chat'], groups: [], rules: [], tools: [], read: [], write: [], approval: 'ask' }
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })

let logged: string[] = []
function appFor(local: boolean) {
  const app = new Hono()
  app.onError((e: Error) => (e instanceof HttpError ? json({ error: e.message, ...(e as any).extra }, (e as any).status) : json({ error: e.message }, 500)))
  registerRoleRoutes((method, path, fn) => {
    app.on(method, `/api/${path}`, async (c: any) => {
      const body = method === 'GET' ? {} : await c.req.json().catch(() => ({}))
      return fn({ ctx: { local }, body, id: c.req.param('id') ?? '', actor: 'test', log: (a: string, d?: string) => logged.push(`${a}: ${d}`) })
    })
  }, json)
  return app
}
const call = async (local: boolean, method: string, path: string, body?: unknown) => {
  const r = await appFor(local).request(path, { method, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: r.status, data: await r.json() as any }
}

beforeEach(() => {
  logged = []
  seed({
    config: { $schemaVersion: 6, owners: [OWNER], model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 's', settingsPort: 7878, remoteAccess: false, autoStartBot: false, workspace: 'bot', clientId: '42', roomAccess: {}, notify: { online: true, offline: true, url: true }, workspaces: { coordinator: { label: 'C', home: 'bot' } }, activeWorkspace: 'coordinator' },
    access: { dmPolicy: 'allowlist', allowFrom: [OWNER], groups: {}, pending: {} },
    roles: { users: { [OWNER]: { role: 'owner', commands: null, topics: [] }, [OTHER]: { role: 'dev', commands: null, topics: [] } } },
  })
})

describe('the routes', () => {
  test('GET gives what the contract says', async () => {
    const r = await call(true, 'GET', API_PATHS.roles)
    expect(r.status).toBe(200)
    expect(RolesView.safeParse(r.data).success).toBe(true)
  })
  test('the view names the attachment inbox, for the first row of the folder list', async () => {
    const r = await call(true, 'GET', API_PATHS.roles)
    expect(r.data.folders.inbox.endsWith('/inbox')).toBe(true)
    expect(r.data.folders.missing).toEqual([])
  })
  test('POST check asks the guard, answers in the contract\'s shape, changes nothing and logs nothing', async () => {
    const r = await call(true, 'POST', API_PATHS.rolesCheck, { userId: OTHER, action: 'read', target: 'C:/somewhere-else/a.txt' })
    expect(r.status).toBe(200)
    expect(RightsCheck.safeParse(r.data).success).toBe(true)
    expect(r.data.allowed).toBe(false)
    expect((await call(true, 'POST', API_PATHS.rolesCheck, { userId: 'me', action: 'read', target: 'x' })).status).toBe(400)
    expect((await call(true, 'POST', API_PATHS.rolesCheck, { userId: OTHER, action: 'delete', target: 'x' })).status).toBe(400)
    expect(logged).toEqual([])
  })
  test('PUT creates, and says so in the log', async () => {
    const r = await call(true, 'PUT', API_PATHS.role('tester'), { role })
    expect(r.status).toBe(200)
    expect(r.data.roles.tester.label).toBe('Tester')
    expect(logged[0]).toContain('tester')
  })
  test('rights ask first, then pass with the path confirmed', async () => {
    const body = { role: { ...role, groups: ['tools.other'] } }
    const first = await call(true, 'PUT', API_PATHS.role('tester'), body)
    expect(first.status).toBe(428)
    expect(first.data.confirm[0].text).toMatch(/[฀-๿]/)
    expect((await call(true, 'PUT', API_PATHS.role('tester'), { ...body, confirm: [first.data.confirm[0].path] })).status).toBe(200)
  })
  test('confirm of another shape counts for nothing', async () => {
    const r = await call(true, 'PUT', API_PATHS.role('tester'), { role: { ...role, groups: ['tools.other'] }, confirm: 'roles.defs.tester' })
    expect(r.status).toBe(428)
  })
  test('critical rights from the internet: refused, confirmed or not', async () => {
    const r = await call(false, 'PUT', API_PATHS.role('tester'), { role: { ...role, groups: ['shell.any'] }, confirm: ['roles.defs.tester'] })
    expect(r.status).toBe(403)
    expect(r.data.error).toMatch(/[฀-๿]/)
  })
  test('giving a role goes to the person path, not to a role called people', async () => {
    const r = await call(true, 'PUT', API_PATHS.personRole(OTHER), { role: 'viewer', from: 'dev' })
    expect(r.status).toBe(200)
    expect(r.data.people[OTHER]).toBe('viewer')
    expect(r.data.roles.people).toBeUndefined()
    expect(JSON.parse(readFileSync(join(ROOT, 'bot', 'roles.json'), 'utf8')).users[OTHER].role).toBe('viewer')
  })
  test('Admin from the internet: refused', async () => {
    expect((await call(false, 'PUT', API_PATHS.personRole(OWNER), { role: 'admin', confirm: [`roles.people.${OWNER}`] })).status).toBe(403)
  })
  test('DELETE removes one nobody holds, and refuses the rest', async () => {
    await call(true, 'PUT', API_PATHS.role('tester'), { role })
    expect((await call(true, 'DELETE', API_PATHS.role('admin'))).status).toBe(400)
    expect((await call(true, 'DELETE', API_PATHS.role('tester'))).status).toBe(200)
    expect((await call(true, 'DELETE', API_PATHS.role('tester'))).status).toBe(404)
  })
  test('a role id in a path cannot walk anywhere', async () => {
    expect((await call(true, 'PUT', API_PATHS.role('../../x'), { role })).status).toBe(400)
    expect((await call(true, 'PUT', API_PATHS.role('__proto__'), { role })).status).toBe(400)
    expect((await call(true, 'DELETE', API_PATHS.role('__proto__'))).status).toBe(404)
  })
  test('a person id that is no id', async () => {
    expect((await call(true, 'PUT', API_PATHS.personRole('__proto__'), { role: 'viewer' })).status).toBe(400)
  })
})
