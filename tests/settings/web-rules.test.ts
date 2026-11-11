// What keeps the web pages from filling up with hard-coded values (docs/ADR-005-roles-and-angular-web.md).
// A framework only helps with part of this, so these fail the build for the rest.
import { describe, expect, test } from 'bun:test'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { GROUP_IDS } from '../../settings-app/hooks/guard-rules'
import { NAV } from '../../settings-app/web/src/app/core/i18n/text'
import { GROUP_TEXT } from '../../settings-app/web/src/app/core/i18n/roles'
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
  test('colours live in one file', () => expect(offenders(/#[0-9a-fA-F]{3,8}\b|\brgba?\(/, p => p === 'styles/_tokens.scss')).toEqual([]))
  test('no way around the type checks', () => expect(offenders(/\bas any\b|:\s*any\b|@ts-ignore|@ts-nocheck/)).toEqual([]))
  test('no way around Angular\'s escaping', () => expect(offenders(/innerHTML|outerHTML|bypassSecurityTrust|document\.write/)).toEqual([]))
  test('no browser dialog: they cannot show the server\'s reasons', () => expect(offenders(/window\.(confirm|alert|prompt)\(/)).toEqual([]))
})

// One look for every page (docs/ADR-007-ui-rework.md). The owner found the pages hard to read because each
// had grown its own parts: these keep a new page from doing that again.
describe('one look for every page', () => {
  const inPages = (pattern: RegExp, allowed: (path: string) => boolean = () => false) =>
    files.filter(f => f.path.startsWith('app/') && !allowed(f.path) && pattern.test(f.text)).map(f => f.path)
  const text = (path: string) => files.find(f => f.path === path)!.text

  // The shared look is one set of files. What only one page has lives beside that page, where Angular keeps
  // it to that page (docs/ADR-009-look-check-and-styles.md). The four tests below hold that split to its
  // purpose: a page gets room for its own parts, and no way to grow a look of its own.
  const SHARED = ['styles.scss', 'styles/_base.scss', 'styles/_fields.scss', 'styles/_login.scss', 'styles/_overlays.scss', 'styles/_pieces.scss', 'styles/_shell.scss', 'styles/_tokens.scss']
  const styleFiles = files.filter(f => /\.(css|scss)$/.test(f.path))
  const shared = styleFiles.filter(f => !f.path.startsWith('app/')).map(f => f.text).join('\n')
  const own = styleFiles.filter(f => f.path.startsWith('app/'))
  const classesOf = (css: string) => new Set([...css.replace(/\/\/.*$/gm, '').replace(/@(use|import)[^;]*;/g, '').matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)].map(m => m[1]))

  test('the shared style files are the agreed parts, and a page\'s own file is named by the page beside it', () => {
    expect(styleFiles.filter(f => !f.path.startsWith('app/')).map(f => f.path).sort()).toEqual(SHARED)
    expect(own.length).toBeGreaterThan(0)
    for (const f of own) {
      const name = f.path.split('/').pop()!
      const page = files.find(x => x.path === f.path.replace(/\.scss$/, '.ts'))
      expect([f.path, !!page?.text.includes(`styleUrl: './${name}'`)]).toEqual([f.path, true])
    }
    // Styles written into a component's code are out of sight of the tests here.
    expect(inPages(/\bstyleUrls\s*:|\bstyles\s*:\s*[[`'"]/)).toEqual([])
  })
  test('a page\'s own file brings no colour, no typeface, and no way around the shared look', () => {
    for (const f of own) {
      const css = f.text.replace(/\/\/.*$/gm, '')
      expect([f.path, css.match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|font-family|--mat-[\w-]+\s*:|--app-[\w-]+\s*:|::ng-deep|!important|ViewEncapsulation/)?.[0] ?? null]).toEqual([f.path, null])
    }
    expect(inPages(/ViewEncapsulation/)).toEqual([])
  })
  // On 2026-11-11 a date label got the class "narrow", which the shared files already used for a width:
  // every label came out 110px wide. A name a page styles for itself must be its own. A page may still
  // restyle a shared piece inside one of its own parts, and then it says so here.
  const RESTYLED: Record<string, string[]> = {
    'app/features/roles/roles-page.scss': ['title', 'sub', 'active', 'help-text', 'plain-input', 'ok'],
    'app/features/access/access-page.scss': ['who'],
    'app/features/usage/usage-page.scss': ['on'],
  }
  test('a class a page styles for itself is not one the shared files style', () => {
    const taken = classesOf(shared)
    for (const f of own) {
      const meant = RESTYLED[f.path] ?? []
      expect([f.path, [...classesOf(f.text)].filter(c => taken.has(c) && !meant.includes(c))]).toEqual([f.path, []])
      // And the list does not outlive what it lists.
      expect([f.path, meant.filter(c => !classesOf(f.text).has(c) || !taken.has(c))]).toEqual([f.path, []])
    }
    expect(Object.keys(RESTYLED).filter(p => !own.some(f => f.path === p))).toEqual([])
  })
  test('the shared parts apply in one fixed order', () => {
    expect([...text('styles.scss').matchAll(/^@use 'styles\/(\w+)';$/gm)].map(m => m[1])).toEqual(['tokens', 'base', 'pieces', 'fields', 'shell', 'login', 'overlays'])
  })
  test('the frame puts no bar above the pages: a waiting restart is said by the restart button', () => {
    const shell = text('app/shell/shell.html')
    const abovePage = shell.slice(shell.indexOf('<header class="topbar">'), shell.indexOf('<router-outlet'))
    expect(abovePage.length).toBeGreaterThan(200)
    expect(abovePage).not.toContain('class="notice')
    expect(shell).toMatch(/@if \(s\.needsRestart\) \{\s*<button[^>]*\(click\)="app\.bot\('restart'\)">\{\{ t\.restartNow \}\}/)
  })
  test('cards, lists and parts that open are the shared ones, not Material\'s own', () => {
    expect(inPages(/<mat-card|<mat-expansion-panel|<mat-accordion|<mat-nav-list|<mat-list/)).toEqual([])
  })
  test('"nothing here yet" is the shared piece, which says what to do next', () => {
    expect(inPages(/class="empty"/, p => p === 'app/core/ui/pieces.ts')).toEqual([])
  })
  test('every pop-up has the same head: an icon square that says what kind of question it is', () => {
    const titles = files.filter(f => f.path.startsWith('app/')).flatMap(f => [...f.text.matchAll(/<h2 mat-dialog-title[^>]*>.{0,40}/g)].map(m => `${f.path}: ${m[0]}`))
    expect(titles.length).toBeGreaterThanOrEqual(7)
    expect(titles.filter(t => !/<h2 mat-dialog-title class="dialog-title"><app-chip /.test(t))).toEqual([])
  })
  test('the palette is set once, for light and dark together', () => {
    const css = shared
    for (const token of ['--mat-sys-surface:', '--mat-sys-surface-container-low:', '--mat-sys-primary:', '--mat-sys-on-surface:', '--mat-sys-outline-variant:']) {
      expect(css.split(token).length - 1).toBe(1)
      expect(css).toMatch(new RegExp(`${token} light-dark\\(#[0-9a-f]{6}, #[0-9a-f]{6}\\)`))
    }
  })
  test('one typeface, shipped with the app and named first, with the system\'s fonts behind it', () => {
    const css = shared
    expect(css).toContain("@import '@fontsource-variable/noto-sans-thai/wght.css';")
    expect(css).toMatch(/typography: "'Noto Sans Thai Variable', system-ui, /)
    expect(JSON.parse(readFileSync(join(WEB, 'package.json'), 'utf8')).dependencies['@fontsource-variable/noto-sans-thai']).toMatch(/^\d+\.\d+\.\d+$/)
  })
  // Keyboard and screen reader (docs/ADR-007, stage 3).
  test('the frame has a way past the menu, one main landmark, and Escape closes the phone menu', () => {
    const shell = text('app/shell/shell.html')
    expect(shell).toMatch(/<button type="button" class="skip-link" \(click\)="main\.focus\(\)">/)
    expect(shell.indexOf('class="skip-link"')).toBeLessThan(shell.indexOf('<aside'))
    expect(shell).toContain('<main #main class="content page" tabindex="-1">')
    expect(shell).toContain('(keydown.escape)="navOpen.set(false)"')
  })
  test('a grid that is a table to a screen reader has rows that hold its cells', () => {
    for (const f of files.filter(x => x.path.startsWith('app/') && x.text.includes('role="table"'))) {
      expect([f.path, f.text.includes('role="row"')]).toEqual([f.path, true])
    }
  })
  test('a button that shows only an icon says what it does', () => {
    const bare = files.filter(f => f.path.startsWith('app/')).flatMap(f => [...f.text.matchAll(/<(?:button|a)\b[^>]*class="icon-action[^"]*"[^>]*>/g)].filter(m => !/aria-label/.test(m[0])).map(m => `${f.path}: ${m[0].slice(0, 80)}`))
    expect(bare).toEqual([])
  })
  test('every control has one size and one corner, set once', () => {
    const css = shared
    for (const token of ['--app-control: 40px', '--app-control-width:', '--mat-button-toggle-shape: var(--app-radius-small)', '--mat-button-toggle-height:', '--mat-button-filled-container-shape: var(--app-radius-small)', '--mat-dialog-container-shape: var(--app-radius)']) expect(css).toContain(token)
    expect(css).toMatch(/mat-select\.plain-select[^{]*\{[^}]*width: var\(--app-control-width\)/)
  })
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
  // Raising this hid a 1 MB file on 2026-11-06 until the owner felt it through Funnel.
  test('the size limit stays where it is: over it, find what grew', () => {
    expect(json('angular.json').projects.web.architect.build.configurations.production.budgets).toEqual([{ type: 'initial', maximumWarning: '800kB', maximumError: '1MB' }])
  })
})

describe('text for what the guard knows', () => {
  test('every group has a label and help', () => {
    for (const g of GROUP_IDS) {
      expect(GROUP_TEXT[g].label).toMatch(/[฀-๿]/)
      expect(GROUP_TEXT[g].help).toMatch(/[฀-๿]/)
    }
  })
  test('the contract accepts a real group list', () => {
    expect(RolesView.shape.groups.safeParse(GROUP_IDS.map(id => ({ id, risk: 'high', rules: [] }))).success).toBe(true)
  })
})

// Every page's words: text.ts and one file per page (docs/ADR-006). th.ts, roles.ts (checked against the guard's
// catalog below) and checks.ts are not lists of this kind.
const I18N = join(SRC, 'app', 'core', 'i18n')
const WORDS: Record<string, unknown> = Object.assign({}, ...(await Promise.all(readdirSync(I18N).filter(f => f.endsWith('.ts') && !['th.ts', 'roles.ts', 'checks.ts'].includes(f)).map(f => import(join(I18N, f))))))

// The owner's question on 2026-11-06: is everything still there? A word no page reads means something
// left the screen.
describe('no word is left unread', () => {
  const code = files.filter(f => /\.(ts|html)$/.test(f.path) && f.path.startsWith('app/'))
  const sibling = (f: { path: string }) => files.find(x => x.path === f.path.replace(/\.html$/, '.ts'))?.text ?? ''
  for (const [name, words] of Object.entries(WORDS)) {
    if (!words || typeof words !== 'object' || Array.isArray(words)) continue
    test(`every word of ${name} is read somewhere`, () => {
      const unread = Object.keys(words).filter(key => !code.some(f => {
        const names = [name, ...[...sibling(f).matchAll(new RegExp(`(\\w+)\\s*=\\s*${name}\\b`, 'g'))].map(m => m[1])]
        return names.some(a => new RegExp(`\\b${a}\\??\\.${key}\\b`).test(f.text))
      }))
      expect(unread).toEqual([])
    })
  }
})

describe('the menu and the routes', () => {
  const routes = files.find(f => f.path === 'app/app.config.ts')?.text ?? ''
  test('the menu is exactly the agreed pages', () => {
    expect(NAV.map(n => n.id)).toEqual(['overview', 'bot', 'workspaces', 'usage', 'people', 'roles', 'channels', 'permissions', 'access', 'logs', 'director', 'workers'])
  })
  test('the address of a page that is gone opens the overview', () => {
    expect(routes).toContain("{ path: '**', redirectTo: 'overview' }")
  })
  test('every menu entry has a page', () => {
    for (const n of NAV) expect(routes).toContain(`path: '${n.id}'`)
  })
  test('every entry says when to come to its page', () => {
    for (const n of NAV) expect(n.lead.length).toBeGreaterThan(20)
  })
})
