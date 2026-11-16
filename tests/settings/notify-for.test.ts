// Notices per owner (settings-app/lib/notices.ts noticeRecipients, lib/store.ts saveNotifyFor): each
// owner switches off what they do not want, on top of the switches for everyone.
import { CONFIG, seed } from './setup'
import { beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { PERSONAL_KINDS, noticeRecipients } from '../../settings-app/lib/notices'
import { notifyForOf, readConfig, saveNotifyFor } from '../../settings-app/lib/store'
import { HttpError } from '../../settings-app/lib/infra/http-error'

const A = '100000000000000001'
const B = '100000000000000002'
const C = '100000000000000003'
const all = { online: true, offline: true, url: true }
const config = (extra: Record<string, unknown> = {}) => ({
  $schemaVersion: 6, owners: [A, B], model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'discord-coordinator',
  settingsPort: 7878, remoteAccess: false, autoStartBot: false, workspace: 'bot', clientId: '42', roomAccess: {},
  notify: { online: true, offline: true, url: true }, workspaces: { coordinator: { label: 'Coordinator', home: 'bot' } }, activeWorkspace: 'coordinator', ...extra,
})
const fails = (fn: () => unknown): HttpError => { try { fn() } catch (e) { return e as HttpError } throw new Error('expected an error') }
const file = () => JSON.parse(readFileSync(CONFIG, 'utf8'))

describe('who gets a notice', () => {
  test('nobody switched anything off: every owner', () => {
    for (const kind of PERSONAL_KINDS) expect(noticeRecipients(kind, [A, B], all, {})).toEqual([A, B])
    expect(noticeRecipients('online', [A, B], all, undefined)).toEqual([A, B])
  })
  test('an owner who switched one kind off misses that kind only', () => {
    const off = { [A]: { online: false } }
    expect(noticeRecipients('online', [A, B], all, off)).toEqual([B])
    expect(noticeRecipients('offline', [A, B], all, off)).toEqual([A, B])
    expect(noticeRecipients('request', [A, B], all, off)).toEqual([A, B])
  })
  test('the switch for everyone comes first: off there means nobody, whatever a person set', () => {
    expect(noticeRecipients('offline', [A, B], { ...all, offline: false }, {})).toEqual([])
    expect(noticeRecipients('offline', [A, B], { ...all, offline: false }, { [A]: { offline: true } })).toEqual([])
  })
  test('a request to talk to the bot has no switch for everyone, only each owner\'s own', () => {
    expect(noticeRecipients('request', [A, B], { online: false, offline: false, url: false }, { [B]: { request: false } })).toEqual([A])
  })
  test('"you are an owner now" cannot be switched off', () => {
    expect(noticeRecipients('paired', [A, B], all, { [A]: { online: false, offline: false, url: false, request: false } })).toEqual([A, B])
  })
  test('someone who is no owner gets nothing by being in the list of switches', () => {
    expect(noticeRecipients('online', [A], all, { [C]: { online: true } })).toEqual([A])
  })
})

describe('what is kept in the file', () => {
  test('only a Discord id, a known kind and "off"', () => {
    expect(notifyForOf({ [A]: { online: false, offline: true, other: false }, someone: { online: false }, [B]: 'x', [C]: { online: 'no' } })).toEqual({ [A]: { online: false } })
    for (const odd of [null, undefined, 7, 'x', []]) expect(notifyForOf(odd)).toEqual({})
  })
})

describe('an owner sets their own', () => {
  beforeEach(() => seed({ config: config(), access: { dmPolicy: 'allowlist', allowFrom: [A, B], groups: {}, pending: {} }, roles: { users: {} } }))
  test('off is written, on takes it out again, and an owner with nothing off leaves no trace', () => {
    expect(saveNotifyFor(A, { online: false, request: false })).toEqual({ [A]: { online: false, request: false } })
    expect(readConfig().notifyFor).toEqual({ [A]: { online: false, request: false } })
    expect(saveNotifyFor(A, { online: true })).toEqual({ [A]: { request: false } })
    expect(saveNotifyFor(A, { request: true })).toEqual({})
    expect(file().notifyFor).toEqual({})
  })
  test('one owner\'s switches do not touch another\'s, or anything else in the file', () => {
    saveNotifyFor(A, { offline: false })
    saveNotifyFor(B, { url: false })
    expect(readConfig().notifyFor).toEqual({ [A]: { offline: false }, [B]: { url: false } })
    expect(file().owners).toEqual([A, B])
    expect(file().notify).toEqual({ online: true, offline: true, url: true })
  })
  test('only for an owner, only known kinds, only on or off', () => {
    expect(fails(() => saveNotifyFor(C, { online: false })).status).toBe(404)
    expect(fails(() => saveNotifyFor('me', { online: false })).status).toBe(400)
    expect(fails(() => saveNotifyFor(A, { paired: false })).status).toBe(400)
    expect(fails(() => saveNotifyFor(A, { online: 'off' })).status).toBe(400)
    expect(fails(() => saveNotifyFor(A, [])).status).toBe(400)
    expect(readConfig().notifyFor).toEqual({})
  })
})
