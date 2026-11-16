// discord-bot.ps1 dm-clean [-Apply]: the system DMs left in each owner's and DM-listed person's
// history (docs/ADR-004). By default only counts them, per person. Deletes only with --apply.
// --removed=<user id>: one person who is no longer in the app. The app clears a DM when it removes
// someone; this is for the people removed before it did. Every system notice there counts as due.
import { SAFE } from '../lib/infra/paths'
import { botToken, botUser, discord } from '../lib/discord'
import { cleanDm, dmPeople } from '../lib/system-dm'

const apply = process.argv.includes('--apply')
const removed = process.argv.find(a => a.startsWith('--removed='))?.slice('--removed='.length)
if (SAFE) { console.error('dm-clean: refused in safe mode (SETTINGS_SAFE=1): it never reaches Discord'); process.exit(1) }
if (removed !== undefined && !/^\d{17,20}$/.test(removed)) { console.error('dm-clean: -Removed takes a Discord user ID (17 to 20 digits)'); process.exit(1) }
if (removed !== undefined && dmPeople().includes(removed)) { console.error('dm-clean: that person is still an owner or on the DM list, so their newest notices are theirs to keep: run dm-clean without -Removed'); process.exit(1) }
if (!botToken()) { console.error('dm-clean: no bot token on this PC (setup-token.cmd)'); process.exit(1) }
const botId = (await botUser())?.id
if (!botId) { console.error('dm-clean: could not read the bot from Discord'); process.exit(1) }

let failed = 0
for (const user of removed !== undefined ? [removed] : dmPeople()) {
  try {
    const r = await cleanDm(user, botId, discord, { apply, everything: removed !== undefined })
    const kinds = Object.entries(r.byKind).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'
    console.log(`${user}: read ${r.read}, system messages to delete ${r.found} (${kinds})${apply ? `, deleted ${r.deleted}, failed ${r.failed}` : ''}`)
    failed += r.failed
  } catch (e) {
    console.error(`${user}: ${(e as Error).message}`)
    failed++
  }
}
if (!apply) console.log('Nothing was deleted. Add -Apply to delete them.')
process.exit(failed ? 1 : 0)
