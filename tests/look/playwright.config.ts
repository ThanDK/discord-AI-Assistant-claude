// The look check (docs/ADR-009-look-check-and-styles.md): a real browser opens every page of the made-up
// preview at a phone's width and a wide screen's, and fails on what a person would see as broken. Run it
// with `bun run look` after a build of the pages. It reaches nothing real: the preview is the settings
// app in safe mode on made-up data (tests/web-fixture.ts), on its own port, with a key made for this run.
import { defineConfig } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'

const PORT = 7985
// Set once, in the process that starts the preview; the workers it starts inherit it.
process.env.LOOK_KEY ??= randomBytes(24).toString('hex')

export default defineConfig({
  testDir: '.',
  testMatch: '*.look.ts',
  outputDir: 'results',
  // A line a test for a person; for an AI agent or CI a dot a test, and what failed in full (docs/ADR-016).
  reporter: process.env.CLAUDECODE || process.env.AGENT || process.env.CI ? [['dot']] : [['list']],
  // One worker for each screen size (the projects below): each test has a browser page of its own (pages.look.ts)
  // and no test changes what the preview holds, so the sizes do not see each other. One sign-in a worker.
  workers: 3,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  // No motion: a colour half-way through a fade, or a pop-up still opening, would be measured as it passes.
  use: { baseURL: `http://localhost:${PORT}`, browserName: 'chromium', colorScheme: 'dark', locale: 'th-TH', reducedMotion: 'reduce' },
  projects: [
    { name: 'phone', use: { viewport: { width: 375, height: 812 }, hasTouch: true } },
    // A window beside another one, or the browser pane of an editor: the menu is still there and the page
    // has little room. Four tiles across were squeezed here while both other sizes looked fine.
    { name: 'middle', use: { viewport: { width: 900, height: 800 } } },
    { name: 'wide', use: { viewport: { width: 1280, height: 900 } } },
  ],
  webServer: {
    command: 'bun tests/web-preview.ts',
    cwd: resolve(__dirname, '..', '..'),
    // The game repositories the director page's made-up answers name (pages.look.ts), so the list setting
    // in that card agrees with the rows under it.
    env: { PREVIEW_PORT: String(PORT), PREVIEW_KEY: process.env.LOOK_KEY, PREVIEW_CONFIG: JSON.stringify({ director: { gameRepos: ['NEJGameStudio/prototype-game', 'NEJGameStudio/another-rather-long-repository-name'] } }) },
    url: `http://localhost:${PORT}/health`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
