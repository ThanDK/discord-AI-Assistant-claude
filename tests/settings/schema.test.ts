// Schema-lint: the metadata contract every setting must keep (docs/ADR-002 §1). Bun does not
// type-check, so this is what catches a field the page could not render or risk-check, and a
// zod upgrade that changes what z.toJSONSchema emits.
import './setup'
import { describe, expect, test } from 'bun:test'
import { GROUPS, Root } from '../../settings-app/lib/settings/schema'
import { LEAVES, defaults } from '../../settings-app/lib/settings/leaves'
import { RESTARTS, RISKS, SCOPES, STORES } from '../../settings-app/lib/settings/meta'
import { CONFIG_DEFAULTS, triggerPatterns } from '../../settings-app/lib/store'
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
  expect(js.properties.listen.properties.pollSeconds['x-internal']).toBe(true)
  expect(js.properties.bot.properties.model['x-internal']).toBeUndefined()
})

test('defaults are exactly the values the app used before settings existed', () => {
  expect(defaults()).toEqual({
    // resumePolicy 'fresh' is what every start did before W2 (ROADMAP 1.4); the two limits only
    // apply once an owner picks 'auto'.
    bot: {
      model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'discord-coordinator',
      resumePolicy: 'fresh', resumeMaxAgeHours: 24, resumeMaxContextTokens: 60_000, autoStartBot: false, claudeConfigDir: '',
    },
    access: { dmPolicy: 'pairing' },
    delivery: { ackReaction: '', replyToMode: 'first', textChunkLimit: 2000, chunkMode: 'length' },
    triggers: { slash: false, bang: false, keywords: [], custom: [] },
    listen: { defaultMinutes: 60, pollSeconds: 3, activeDefault: 15, activeMax: 120 },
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
    director: { memoryRepo: 'ThanDK/memory', workers: {} },
  })
})

test('the keys discord-bot.ps1 reads keep the old CONFIG_DEFAULTS', () => {
  expect(CONFIG_DEFAULTS).toEqual({
    model: 'sonnet', effort: 'medium', permissionMode: 'manual', sessionName: 'discord-coordinator',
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
  expect(Root.safeParse({ ...base, listen: { ...base.listen, activeDefault: 200, activeMax: 100 } }).success).toBe(false)
  expect(Root.safeParse({ ...base, security: { ...base.security, sessionTtlDays: 1, idleTtlHours: 48 } }).success).toBe(false)
})

test('value rules carried over from the old endpoints', () => {
  const t = Root.shape.triggers.shape
  expect(t.custom.safeParse(['.*']).success).toBe(false) // wakes on everything
  expect(t.custom.safeParse(['(a+)+$']).success).toBe(false) // nested quantifier
  expect(t.custom.safeParse(['[']).success).toBe(false) // not a regex
  expect(t.custom.safeParse(['^deploy\\b']).success).toBe(true)
  // Audit E-2 (match almost everything) and E-3 (catastrophic backtracking): all accepted by the
  // old sample-sentence check, all refused by the subset.
  for (const bad of ['..', '.{2}', '\\S\\S', '[^]{2}', '[\\s\\S]{2}', '[ก-๙]', '\\w', '((a+))+$', '((a)+)+$', '(a|aa)+$', '(a|a)*b', 'a*a*a*a*a*a*b', 'ab', 'abc|x', '^$', '(?:(?:abc))', '^\\s*hey', '(?:deploy)?'])
    expect(t.custom.safeParse([bad]).success).toBe(false)
  for (const good of ['^deploy\\b', '\\bstatus\\b', '^(?:deploy|ship)\\b', 'colou?r please', 'สรุปงาน', '^\\s?hey\\s?bot', 'v1\\.2\\.3'])
    expect(t.custom.safeParse([good]).success).toBe(true)
  expect(t.keywords.safeParse(['x']).success).toBe(false) // too short
  expect(t.keywords.safeParse(Array.from({ length: 11 }, (_, i) => `kw${i}`)).success).toBe(false)
  const r = Root.shape.remote.shape
  expect(r.emails.parse([' A@Example.COM '])).toEqual(['a@example.com'])
  expect(r.emails.safeParse(['not-an-email']).success).toBe(false)
  expect(r.oauthBaseUrl.safeParse('https://pc.tail1.ts.net').success).toBe(true)
  expect(r.oauthBaseUrl.safeParse('https://pc.tail1.ts.net/x').success).toBe(false)
  expect(r.oauthBaseUrl.safeParse('http://pc.tail1.ts.net').success).toBe(false)
  expect(r.oauthBaseUrl.safeParse('https://a-b.trycloudflare.com').success).toBe(false)
  expect(Root.shape.bot.shape.sessionName.safeParse('a b').success).toBe(false)
  expect(Root.shape.delivery.shape.textChunkLimit.safeParse(199).success).toBe(false)
  const keep = Root.shape.logs.shape.auditRetentionDays
  for (const ok of [0, 7, 90, 365]) expect(keep.safeParse(ok).success).toBe(true)
  for (const bad of [1, 6, 366, -1, 30.5]) expect(keep.safeParse(bad).success).toBe(false)
})

test('hand-written config values that break the rules never reach the plugin', () => {
  const p = triggerPatterns({ slash: true, bang: false, keywords: ['Claude', 'x', ' '], custom: ['..', '^deploy\\b', '((a+))+$'] })
  expect(p).toEqual(['^\\s*/\\S', 'Claude', '^deploy\\b'])
})

test('error messages are Thai (service.ts sets the locale when it loads)', () => {
  const r = Root.shape.bot.shape.model.safeParse('gpt-5')
  expect(r.success).toBe(false)
  expect(r.error!.issues[0].message).toMatch(THAI)
})
