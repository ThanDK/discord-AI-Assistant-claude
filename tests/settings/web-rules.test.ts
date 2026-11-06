// What keeps the web pages from filling up with hard-coded values (docs/ADR-005-roles-and-angular-web.md).
// A framework only helps with part of this, so these fail the build for the rest.
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { GROUP_IDS } from '../../settings-app/hooks/guard-rules'
import * as Text from '../../settings-app/web/src/app/core/i18n/text'
import { TH } from '../../settings-app/web/src/app/core/i18n/th'
import { API, AUTH } from '../../settings-app/lib/contract/app'
import { RolesView } from '../../settings-app/lib/contract/roles'

const { NAV } = Text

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

// A deploy builds from what is committed. A folder named logs/ matched the repo's rule for real logs, so
// the page was never committed: every test here passed on this PC, and the deploy could not build.
describe('what git will carry', () => {
  test('no source file of the pages is ignored', () => {
    const paths = ['src', 'public'].flatMap(dir => [...new Bun.Glob('**/*').scanSync(join(WEB, dir))].map(p => join(dir, p)))
    expect(paths.length).toBeGreaterThan(20)
    const r = Bun.spawnSync(['git', 'check-ignore', '--stdin'], { cwd: WEB, stdin: Buffer.from(paths.join('\n')) })
    expect(r.stdout.toString().trim()).toBe('')
  })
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

// The owner's question on 2026-11-06: is everything still there? A word no page reads means something
// left the screen, and a server call only the old pages make means a button did not move.
describe('nothing lost in the move from the old pages', () => {
  const code = files.filter(f => /\.(ts|html)$/.test(f.path) && f.path.startsWith('app/'))
  const sibling = (f: { path: string }) => files.find(x => x.path === f.path.replace(/\.html$/, '.ts'))?.text ?? ''
  for (const [name, words] of Object.entries(Text)) {
    if (!words || typeof words !== 'object' || Array.isArray(words)) continue
    test(`every word of ${name} is read somewhere`, () => {
      const unread = Object.keys(words).filter(key => !code.some(f => {
        const names = [name, ...[...sibling(f).matchAll(new RegExp(`(\\w+)\\s*=\\s*${name}\\b`, 'g'))].map(m => m[1])]
        return names.some(a => new RegExp(`\\b${a}\\??\\.${key}\\b`).test(f.text))
      }))
      expect(unread).toEqual([])
    })
  }
  test('every server call of the old pages is made by the new ones', () => {
    const made = new Set<string>()
    for (const f of code) {
      for (const m of f.text.matchAll(/'(GET|PUT|POST|PATCH|DELETE)',\s*(API|AUTH)\.(\w+)/g)) {
        const entry = (m[2] === 'API' ? API : AUTH)[m[3] as never] as string | ((...a: string[]) => string)
        const url = typeof entry === 'function' ? entry('x', 'x', 'x') : entry
        made.add(`${m[1]} ${url.split('?')[0].replace(/\/x(?=\/|$)/g, '/:x')}`)
      }
    }
    const old = [...new Bun.Glob('**/*.js').scanSync(join(WEB, '..', 'public', 'js'))].flatMap(f =>
      [...readFileSync(join(WEB, '..', 'public', 'js', f), 'utf8').matchAll(/(?:api|withConfirm|withCutoffConfirm)\('(\w+)',\s*[`'"](\/(?:api|auth)\/[^`'"]*)/g)]
        .map(m => `${m[1]} ${m[2].replace(/\$\{[^}]*\}/g, ':x').split('?')[0]}`))
    expect(old.length).toBeGreaterThan(30)
    expect([...new Set(old)].filter(call => !made.has(call))).toEqual([])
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
