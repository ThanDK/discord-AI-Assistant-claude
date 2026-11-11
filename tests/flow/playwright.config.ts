// The flow check (docs/ADR-010, stage 3): a real browser uses the pages of the made-up preview the way a
// person does (changes a setting and saves, cancels, confirms a risky choice, adds and removes a person) and
// each test reads the result back from the app. Run it with `bun run flow` after a build of the pages.
// Its preview is its own (port 7986), so what these tests change never shows in the look check's pictures.
import { defineConfig } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'

const PORT = 7986
process.env.LOOK_KEY ??= randomBytes(24).toString('hex')

export default defineConfig({
  testDir: '.',
  testMatch: '*.flow.ts',
  outputDir: 'results',
  reporter: [['list']],
  // One browser at a time against one app: the tests change that app's data.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  use: { baseURL: `http://localhost:${PORT}`, browserName: 'chromium', colorScheme: 'dark', locale: 'th-TH', reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } },
  webServer: {
    command: 'bun tests/web-preview.ts',
    cwd: resolve(__dirname, '..', '..'),
    // A room kept for one person, which the made-up Discord does not have: the rooms page lists it as gone.
    env: { PREVIEW_PORT: String(PORT), PREVIEW_KEY: process.env.LOOK_KEY, PREVIEW_CONFIG: JSON.stringify({ roomAccess: { '300000000000000001': { allowFrom: ['100000000000000002'] } } }) },
    url: `http://localhost:${PORT}/health`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
