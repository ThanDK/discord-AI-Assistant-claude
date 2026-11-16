// One made-up app for one group of flow tests (pages.flow.ts, freshApp). The flow check runs in Node, and the
// fixture starts the app with Bun's own calls, so each group starts this with bun. It prints the line FLOW_READY
// names once the app answers, and ends the app and removes its folder when its input closes: when the group is
// done, and also when the test process is ended from outside, so no app is left holding the port.
//   PREVIEW_PORT, PREVIEW_KEY, PREVIEW_CONFIG: as for tests/web-preview.ts.
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { startFixture } from '../web-fixture'

if (!existsSync(join(resolve(import.meta.dir, '..', '..'), 'settings-app', 'web', 'dist', 'browser'))) throw new Error('build the pages first')

const app = startFixture(Number(process.env.PREVIEW_PORT), 'inherit', JSON.parse(process.env.PREVIEW_CONFIG ?? '{}'), {}, process.env.PREVIEW_KEY)
let stopping = false
// An app that ends on its own (a start that fails) ends this too: the group then fails at once, not at its time limit.
void app.server.exited.then(code => {
  if (!stopping) {
    console.error(`the made-up app ended by itself (code ${code})`)
    process.exit(1)
  }
})
for (let tries = 0; ; tries++) {
  try { if ((await fetch(`${app.base}/health`)).ok) break } catch { /* not up yet */ }
  if (tries === 300) {
    stopping = true
    await app.stop()
    console.error('the made-up app did not answer in 30 s')
    process.exit(1)
  }
  await Bun.sleep(100)
}
console.log(process.env.FLOW_READY ?? 'ready')

// Nothing is sent on the input: it only closes.
await Bun.stdin.text()
stopping = true
await app.stop()
process.exit(0)
