// The flow check (docs/ADR-010, stage 3): a real browser uses the pages of the made-up preview the way a
// person does (changes a setting and saves, cancels, confirms a risky choice, adds and removes a person) and
// each test reads the result back from the app. Run it with `bun run flow` after a build of the pages.
// Its preview is its own (port 7987), so what these tests change never shows in the look check's pictures.
import { defineConfig } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'

// Under the mutation tool (scripts/mutate.ts) several copies of the project can run this check on one PC: each
// worker's preview has a port of its own (clear of tests/port.ts, which ends below 28200), the run stops at its
// first failing test (one is enough to say a change was noticed), and the report is the JUnit file the tool reads.
const worker = process.env.MUTATE_WORKER
// 7987, not 7986: the app also listens on the port after its own, so the look check's preview (7985) holds
// 7986 as well. With this check on 7986 and the two run side by side (scripts/ci/checks.ps1), its requests
// went to the look check's second listener and were refused until that check ended (measured 2026-11-15: 48 s
// in place of 30).
const PORT = worker === undefined || worker === '' ? 7987 : 28200 + ((Number(worker) || 0) % 64) * 4
const junit = process.env.MUTATE_JUNIT
process.env.LOOK_KEY ??= randomBytes(24).toString('hex')

export default defineConfig({
  testDir: '.',
  testMatch: '*.flow.ts',
  outputDir: 'results',
  // A line a test for a person; for an AI agent or CI a dot a test, and what failed in full (docs/ADR-016).
  reporter: junit ? [['junit', { outputFile: junit }]] : process.env.CLAUDECODE || process.env.AGENT || process.env.CI ? [['dot']] : [['list']],
  maxFailures: junit ? 1 : 0,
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
    env: { PREVIEW_PORT: String(PORT), PREVIEW_KEY: process.env.LOOK_KEY, PREVIEW_CONFIG: JSON.stringify({ roomAccess: { '300000000000000001': { allowFrom: ['100000000000000002'], guild: '900000000000000001' } } }) },
    url: `http://localhost:${PORT}/health`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
