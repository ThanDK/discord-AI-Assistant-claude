// Schema-lint: the metadata contract every setting must keep (docs/ADR-002 §1). Bun does not
// type-check, so this is what catches a field the page could not render or risk-check, and a
// zod upgrade that changes what z.toJSONSchema emits.
import './setup'
import { describe, expect, test } from 'bun:test'
import { GROUPS, Root } from '../../settings-app/lib/settings/schema'
import { BUILTIN_ROLES } from '../../settings-app/lib/settings/schema/roles'
import { LEAVES, defaults } from '../../settings-app/lib/settings/leaves'
import { RESTARTS, RISKS, SCOPES, STORES } from '../../settings-app/lib/settings/meta'
import { CONFIG_DEFAULTS } from '../../settings-app/lib/store'
import { schemaInfo } from '../../settings-app/lib/settings/service'

const THAI = /[฀-๿]/
const groupIds = new Set(GROUPS.map(g => g.id))

describe('every setting carries complete metadata', () => {
  test('there are settings at all', () => expect(LEAVES.length).toBeGreaterThan(30))
  for (const leaf of LEAVES) {
    test(leaf.path, () => {
      const m = leaf.meta
      expect(m.title).toMatch(THAI)
      expect(m.description).toMatch(THAI)
      expect(groupIds.has(m.group as any)).toBe(true)
      expect(SCOPES).toContain(m.scope)
      expect(RESTARTS).toContain(m.restart)
      expect(RISKS).toContain(m.risk)
      expect(STORES).toContain(m.store)
      expect(m.since).toMatch(/^\d+\.\d+\.\d+$/)
      if (m.locked !== undefined) expect(m.locked).toMatch(THAI)
      // The default parses, and an enum has a label for every value.
      expect(leaf.schema.safeParse(leaf.default).success).toBe(true)
      const values = (leaf.schema as any).unwrap?.()?.options as string[] | undefined
      if (Array.isArray(values)) for (const v of values) expect(m.options?.[v]?.label).toBeTruthy()
      if (m.options) for (const o of Object.values(m.options)) if (o.risk === 'high' || o.risk === 'critical') expect(o.confirm).toMatch(THAI)
      if (m.risk === 'high' || m.risk === 'critical') expect(m.confirm ?? m.locked).toMatch(THAI)
    })
  }
})

test('no two settings write the same place in the same file', () => {
  const where = LEAVES.map(l => `${l.meta.store}:${l.meta.at}`)
  expect(new Set(where).size).toBe(where.length)
})

test('every group is used and has a Thai title', () => {
  for (const g of GROUPS) {
    expect(g.title.length).toBeGreaterThan(0)
    expect(LEAVES.some(l => l.meta.group === g.id)).toBe(true)
  }
})

test('JSON Schema keeps the x-* metadata (catches a zod upgrade that drops it)', () => {
  const js = schemaInfo().jsonSchema as any
  const bot = js.properties.bot.properties
  expect(bot.model.title).toBe('โมเดล')
  expect(bot.model['x-risk']).toBe('medium')
  expect(bot.model['x-options'].fable.risk).toBe('high')
  expect(bot.model.enum).toContain('sonnet')
  expect(js.properties.security.properties.rateLimits.properties.dmPerIp['x-tightenOnly']).toBe(true)
  expect(js.properties.system.properties.settingsPort['x-locked']).toMatch(THAI)
  expect(js.properties.listen.properties.defaultMinutes['x-internal']).toBe(true)
  expect(js.properties.bot.properties.model['x-internal']).toBeUndefined()
})

test('defaults are exactly the values the app used before settings existed', () => {
  expect(defaults()).toEqual({
    // resumePolicy 'fresh' is what every start did before W2 (ROADMAP 1.4); the two limits only
    // apply once an owner picks 'auto'.
    bot: {
      // advisor off: the bot never takes an advisor from the PC user's own Claude settings (2026-11-11).
      // model and effort: Claude Code's own "default" model, and no effort sent so Claude Code chooses (the owner's
      // decision 1 of 2026-11-16, ADR-022; a PC whose file names them keeps its own).
      model: 'default', effort: '', advisor: 'off', permissionMode: 'manual', sessionName: 'discord-coordinator',
      resumePolicy: 'fresh', resumeMaxAgeHours: 24, resumeMaxContextTokens: 60_000, autoStartBot: false, claudeConfigDir: '',
    },
    // requests is off until an owner turns it on: the app then takes a stranger's request itself.
    access: { dmPolicy: 'pairing', requests: false },
    delivery: { ackReaction: '', replyToMode: 'first', textChunkLimit: 2000, chunkMode: 'length' },
    // ADR-004: how long /on opens a room when it names no time.
    listen: { defaultMinutes: 60 },
    notify: { online: true, offline: true, url: true },
    remote: { enabled: false, emails: [], oauthBaseUrl: '' },
    security: {
      sessionTtlDays: 7, idleTtlHours: 72, loginLinkMinutes: 15,
      rateLimits: { oauthPerIp: 20, linkPerIp: 30, keyPerIp: 20, dmPerIp: 5, dmPerOwner: 3, notifyPerHour: 6, notifyUrlPerHour: 6 },
    },
    system: { settingsPort: 7878, statusCacheSec: 8, scriptTimeoutSec: 60, discordTimeoutSec: 15, userCacheMin: 10, channelCacheSec: 60 },
    // New defaults: ADR-002 owner decision 3 (2026-11-04), and the devlog (ROADMAP 1.1): debug
    // off, closing by itself after 4 hours, kept 14 days, at most 20 MB a day.
    logs: { auditRetentionDays: 90, debug: false, debugHours: 4, devlogRetentionDays: 14, devlogMaxMb: 20 },
    workspace: { profiles: {}, active: 'coordinator' },
    // ADR-003 (ROADMAP 2.2): the repository the owners decided on.
    // /progress-record: a round the bot does itself (inherit, the owner's decision 1 of 2026-11-16), a day's wait for an
    // answer, five rounds a day, no room and no game repository listed.
    // ADR-015: of a game repository, the documents, assets and game data under their usual folders; twenty
    // pictures looked at a round; the copy refreshed every quarter of an hour outside rounds.
    director: { memoryRepo: 'ThanDK/memory', gameRepos: [], progress: { model: 'inherit', effort: 'inherit', waitHours: 24, roundsPerDay: 5, channels: [], docFiles: ['docs/**', '*.md', '*.txt'], assetFiles: ['assets/**'], dataFiles: ['data/**'], assetViews: 20, pullMinutes: 15, tools: [], notify: {}, forums: {} }, workers: {} },
    // ADR-005: Admin unlocks every guard group, and the rest unlock nothing until an owner says so.
    roles: { defs: BUILTIN_ROLES },
  })
})

// The model and the effort changed with the owner's decision 1 of 2026-11-16 (ADR-022): Claude Code's "default",
// and '' so that no --effort is sent. A file that holds the keys keeps them (lib/store.ts readConfig).
test('the keys discord-bot.ps1 reads keep their CONFIG_DEFAULTS', () => {
  expect(CONFIG_DEFAULTS).toEqual({
    model: 'default', effort: '', permissionMode: 'manual', sessionName: 'discord-coordinator',
    settingsPort: 7878, remoteAccess: false, autoStartBot: false,
  })
})

test('tighten-only settings cannot go above today', () => {
  const tight = LEAVES.filter(l => l.meta.tightenOnly)
  expect(tight.length).toBeGreaterThanOrEqual(10)
  for (const l of tight) expect(l.schema.safeParse((l.default as number) + 1).success).toBe(false)
})

test('the approval modes never include a bypass', () => {
  const modes = (Root.shape.bot.shape.permissionMode as any).unwrap().options
  expect(modes).toEqual(['manual', 'dontAsk', 'auto'])
  for (const bad of ['bypassPermissions', 'acceptEdits', 'plan', 'default']) expect(Root.shape.bot.shape.permissionMode.safeParse(bad).success).toBe(false)
})

test('cross-field rules', () => {
  const base = defaults()
  expect(Root.safeParse({ ...base, security: { ...base.security, sessionTtlDays: 1, idleTtlHours: 48 } }).success).toBe(false)
})

test('value rules carried over from the old endpoints', () => {
  const r = Root.shape.remote.shape
  expect(r.emails.parse([' A@Example.COM '])).toEqual(['a@example.com'])
  expect(r.emails.safeParse(['not-an-email']).success).toBe(false)
  expect(r.oauthBaseUrl.safeParse('https://pc.tail1.ts.net').success).toBe(true)
  expect(r.oauthBaseUrl.safeParse('https://pc.tail1.ts.net/x').success).toBe(false)
  expect(r.oauthBaseUrl.safeParse('http://pc.tail1.ts.net').success).toBe(false)
  expect(r.oauthBaseUrl.safeParse('https://a-b.trycloudflare.com').success).toBe(false)
  expect(Root.shape.bot.shape.sessionName.safeParse('a b').success).toBe(false)
  expect(Root.shape.delivery.shape.textChunkLimit.safeParse(199).success).toBe(false)
  const mins = Root.shape.listen.shape.defaultMinutes
  for (const ok of [1, 60, 480]) expect(mins.safeParse(ok).success).toBe(true)
  for (const bad of [0, 481, 1.5, '30']) expect(mins.safeParse(bad).success).toBe(false)
  const keep = Root.shape.logs.shape.auditRetentionDays
  for (const ok of [0, 7, 90, 365]) expect(keep.safeParse(ok).success).toBe(true)
  for (const bad of [1, 6, 366, -1, 30.5]) expect(keep.safeParse(bad).success).toBe(false)
})

test('error messages are Thai (service.ts sets the locale when it loads)', () => {
  const r = Root.shape.bot.shape.model.safeParse('gpt 5!')
  expect(r.success).toBe(false)
  expect(r.error!.issues[0].message).toMatch(THAI)
})
