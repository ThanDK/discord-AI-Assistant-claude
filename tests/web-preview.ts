// For looking at a page while building it (the fixture says what this is and what it cannot reach).
// bun tests/web-preview.ts, then open the address it prints: it signs you in with a key made for this run.
// Build the pages first: in settings-app/web, node node_modules/@angular/cli/bin/ng.js build. Restart this
// after a build, because the app lists the built files when it starts.
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { startFixture } from './web-fixture'

if (!existsSync(join(resolve(import.meta.dir, '..'), 'settings-app', 'web', 'dist', 'browser'))) throw new Error('build the pages first')

// PREVIEW_CONFIG: keys of bot.config.json a caller wants on top of the fixture's own (tests/flow adds a room).
const app = startFixture(Number(process.env.PREVIEW_PORT ?? 7980), 'inherit', JSON.parse(process.env.PREVIEW_CONFIG ?? '{}'), {}, process.env.PREVIEW_KEY)
// The fixture's stop waits for the app to be gone before it removes the folder.
const stop = () => { void app.stop().then(() => process.exit(0)) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
console.log(`preview on ${app.base}/app/#k=${app.key}`)
await app.server.exited
