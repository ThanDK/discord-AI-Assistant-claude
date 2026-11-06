// What keeps the web pages from filling up with hard-coded values (docs/ADR-005-roles-and-angular-web.md).
// A framework only helps with part of this, so these fail the build for the rest.
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { GROUP_IDS } from '../../settings-app/hooks/guard-rules'
import { NAV } from '../../settings-app/web/src/app/core/i18n/text'
import { TH } from '../../settings-app/web/src/app/core/i18n/th'
import { RolesView } from '../../settings-app/lib/contract/roles'

const WEB = resolve(import.meta.dir, '..', '..', 'settings-app', 'web')
const SRC = join(WEB, 'src')
const files = [...new Bun.Glob('**/*.{ts,html,css,scss}').scanSync(SRC)].map(f => ({
  path: f.replace(/\\/g, '/'),
  text: readFileSync(join(SRC, f), 'utf8'),
}))
const offenders = (pattern: RegExp, allowed: (path: string) => boolean = () => false) =>
  files.filter(f => !allowed(f.path) && pattern.test(f.text)).map(f => f.path)
const inI18n = (path: string) => path.startsWith('app/core/i18n/')

describe('hard-coded values in the pages', () => {
  test('there are pages to check', () => expect(files.length).toBeGreaterThan(20))
  test('Thai lives in one folder', () => expect(offenders(/[฀-๿]/, inI18n)).toEqual([]))
  test('only the API client talks to the server', () => {
    expect(offenders(/\bHttpClient\b|\bfetch\(|XMLHttpRequest|\bWebSocket\b/, p => p === 'app/core/api/api-client.ts')).toEqual([])
  })
  test('no API or login path: they live in the shared contract', () => expect(offenders(/['"`]\/(api|auth)\//)).toEqual([]))
  test('no Discord id', () => expect(offenders(/\b\d{17,20}\b/)).toEqual([]))
  test('no address or port', () => expect(offenders(/https?:\/\/|\blocalhost\b|127\.0\.0\.1|:78\d\d\b/)).toEqual([]))
  test('no Windows path', () => expect(offenders(/\b[A-Za-z]:[\\/]/)).toEqual([]))
  test('colours live in one file', () => expect(offenders(/#[0-9a-fA-F]{3,8}\b|\brgba?\(/, p => p === 'styles.scss')).toEqual([]))
  test('no way around the type checks', () => expect(offenders(/\bas any\b|:\s*any\b|@ts-ignore|@ts-nocheck/)).toEqual([]))
  test('no way around Angular\'s escaping', () => expect(offenders(/innerHTML|outerHTML|bypassSecurityTrust|document\.write/)).toEqual([]))
  test('no browser dialog: they cannot show the server\'s reasons', () => expect(offenders(/window\.(confirm|alert|prompt)\(/)).toEqual([]))
})

describe('the settings that make those checks mean something', () => {
  const json = (name: string) => JSON.parse(readFileSync(join(WEB, name), 'utf8'))
  test('strict TypeScript and strict templates stay on', () => {
    const c = json('tsconfig.json')
    expect(c.compilerOptions.strict).toBe(true)
    expect(c.angularCompilerOptions.strictTemplates).toBe(true)
    expect(c.angularCompilerOptions.strictInjectionParameters).toBe(true)
  })
  test('every package is pinned to one exact version', () => {
    const p = json('package.json')
    for (const [name, version] of Object.entries({ ...p.dependencies, ...p.devDependencies })) expect(`${name} ${version}`).toMatch(/ \d+\.\d+\.\d+$/)
  })
  test('the installer keeps to the 14-day rule', () => expect(readFileSync(join(WEB, 'bunfig.toml'), 'utf8')).toContain('minimumReleaseAge = 1209600'))
  test('the build tool sends no usage data', () => expect(json('angular.json').cli.analytics).toBe(false))
  // Critical CSS loads the rest with an onload handler, which the app's CSP blocks: the pages would have no
  // styles on the real server and look fine on any server without that header.
  test('the build leaves nothing inline for the CSP to block', () => {
    expect(json('angular.json').projects.web.architect.build.configurations.production.optimization.styles.inlineCritical).toBe(false)
  })
})

describe('text for what the guard knows', () => {
  test('every group has a label and help', () => {
    for (const g of GROUP_IDS) {
      expect(TH.groups[g].label).toMatch(/[฀-๿]/)
      expect(TH.groups[g].help).toMatch(/[฀-๿]/)
    }
  })
  test('the contract accepts a real group list', () => {
    expect(RolesView.shape.groups.safeParse(GROUP_IDS.map(id => ({ id, risk: 'high', rules: [] }))).success).toBe(true)
  })
})

describe('the menu and the routes', () => {
  const routes = files.find(f => f.path === 'app/app.config.ts')?.text ?? ''
  test('every menu entry has a page', () => {
    for (const n of NAV) expect(routes).toContain(`path: '${n.id}'`)
  })
  test('every entry says when to come to its page', () => {
    for (const n of NAV) expect(n.lead.length).toBeGreaterThan(20)
  })
})
