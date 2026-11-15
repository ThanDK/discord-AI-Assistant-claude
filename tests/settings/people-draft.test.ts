// The people page's "ใช้ตาม role" (ADR-020 C2): a list of commands of a person's own wins over their role (the
// bot reads it first, bot/CLAUDE.md), so the page shows it and sends the person back to the role's commands.
// What the page sends is held here, and what the server does with it is run through the real saveUser.
import { seed } from './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { saveUser } from '../../settings-app/lib/people'
import { readAccess, readConfig, readRoles } from '../../settings-app/lib/store'
import { roleCommandsBody } from '../../settings-app/web/src/app/features/people/people-draft'

const OWNER = '100000000000000001'
const DEV = '100000000000000003'
const person = (over: Record<string, unknown> = {}) => ({ id: DEV, role: 'dev', owner: false, dm: false, commands: ['chat'], topics: ['api'], ...over })

beforeEach(() => seed({
  config: { $schemaVersion: 6, owners: [OWNER], roomAccess: {} },
  access: { dmPolicy: 'pairing', allowFrom: [OWNER, DEV], groups: {}, pending: {} },
  roles: { users: { [OWNER]: { role: 'owner', commands: null, topics: [] }, [DEV]: { role: 'dev', commands: ['chat'], topics: ['api'] } } },
}))

describe('"ใช้ตาม role" on the people page', () => {
  test('sends no list of the person\'s own, and the rest as it is', () => {
    expect(roleCommandsBody(person({ dm: true }))).toEqual({ role: 'dev', dm: true, commands: null, topics: ['api'] })
    // A role from the Roles page is sent as the plain role under it; the server keeps the real one.
    expect(roleCommandsBody(person({ role: 'reviewer' }))).toEqual({ role: 'dev', dm: false, commands: null, topics: ['api'] })
    expect(roleCommandsBody(person({ role: 'admin', owner: true }))).toEqual({ role: 'owner', dm: true, commands: null, topics: ['api'] })
  })

  test('through the real save: the list is gone, and the role, the DM list, the owners and the topics are as they were', () => {
    saveUser(DEV, roleCommandsBody(person({ dm: true })), { local: false })
    expect(readRoles().users[DEV]).toEqual({ role: 'dev', commands: null, topics: ['api'] })
    expect(readAccess().allowFrom).toEqual([OWNER, DEV])
    expect(readConfig().owners).toEqual([OWNER])
  })

  test('a role from the Roles page stays a role from the Roles page', () => {
    seed({
      config: { $schemaVersion: 6, owners: [OWNER], roomAccess: {} },
      access: { dmPolicy: 'pairing', allowFrom: [OWNER], groups: {}, pending: {} },
      roles: { users: { [OWNER]: { role: 'owner', commands: null, topics: [] }, [DEV]: { role: 'reviewer', commands: [], topics: [] } } },
    })
    saveUser(DEV, roleCommandsBody(person({ role: 'reviewer', commands: [], topics: [] })), { local: false })
    expect(readRoles().users[DEV]).toEqual({ role: 'reviewer', commands: null, topics: [] })
  })

  test('the page shows the list under its label, [] included, with the button that asks first', () => {
    const page = readFileSync(join(import.meta.dir, '../../settings-app/web/src/app/features/people/people-page.ts'), 'utf8')
    expect(page).toContain('@if (u.commands || u.topics.length) {')
    expect(page).toContain('@if (u.commands; as c) {')
    expect(page).toContain('(click)="useRole(u)"')
    expect(page).toContain('if (!(await this.dialogs.ask({ title: PEOPLE.useRoleTitle')
    expect(page).toContain('{{ t.topicsLine(u.topics.join(\', \')) }}')
  })
})
