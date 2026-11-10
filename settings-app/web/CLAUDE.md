# The Angular pages

Rules for changing anything under `settings-app/web`. `tests/settings/web-rules.test.ts` fails the build for most of them. The design is in `docs/ADR-005-roles-and-angular-web.md`.

- **Thai text:** only in `src/app/core/i18n/`.
- **Less on the screen (the owner, 2026-11-06: "ตัวหนังสือรกตา"):** a page shows names, values and what needs doing now. Explanations go behind `<app-help>`, long lists in a `details`, a note like "needs a restart" only once the field is changed. Say each thing once, in one short line. Nothing is deleted, it waits until someone asks.
- **Server calls:** only through `ApiClient` in `src/app/core/api/api-client.ts`. Paths and answer shapes live in `settings-app/lib/contract/`, which the server imports too. Add a path or a shape there first.
- **State:** a page's state lives in one store (`*.store.ts`) with signals. What a form does to its data goes in a plain file with no Angular in it (like `role-draft.ts`), with its tests in `tests/settings/`.
- **Rules live on the server.** A page may warn early, but the service decides. Never add a rule only here.
- **Design values:** colours and sizes only in `src/styles.scss`, as CSS variables. Pages use those and Material's `--mat-sys-*` tokens.
- **Nothing from outside the app at run time.** The app's CSP blocks it: no font or icon font from another site, no CDN. The app's own typeface (Noto Sans Thai, docs/ADR-007) is a pinned package whose two files the build puts in `media/` with a hash in their names; a page never waits for it. Icons are in `src/app/core/ui/icons.svg`, imported through the build (`loader` in `angular.json`) so the file name holds a hash and browsers keep it.
- **Nothing inline.** The same CSP blocks inline scripts, and that includes the `onload` of Angular's critical CSS, so `inlineCritical` stays off.
- **No folder named `logs`, `data` or anything else `.gitignore` names.** Git skips it without a word, every test passes here, and the deploy, which builds from what is committed, cannot build. `web-rules.test.ts` checks this.
- **An `effect()` never reads the signal it sets.** Read it inside `untracked()`, or it runs for ever and hangs the tab.
- **Page size is a limit, not a number to raise.** Through Funnel the login page's files are the slowest part of the app. `web-contract.test.ts` fails above 200 KB compressed, and `web-rules.test.ts` holds the budget in `angular.json`. Over the limit, find what grew; don't move the limit.
- **Import Zod as `import * as z from 'zod'` in anything the pages load, including `lib/` files they import.** One `import { z }` used as a value makes the bundler keep all 63 of Zod's languages, about 330 KB.
- **What a browser may keep is decided in one place: the `/app/*` route in `server.ts` (docs/ADR-006).** A file named by its content is kept a year, `main-*.js` and `favicon.svg` are checked with their ETag, the schema, the same for everyone, is checked with its ETag too, and the page itself and every other answer are never kept. A new kind of built file must fit one of these, or `web-contract.test.ts` fails.
- **Each page's words are in their own file in `core/i18n/`.** `text.ts` holds only what every page shares, so editing one page's words does not change the file every page loads.
- **Opening the app is one round trip.** `AppStore.open()` loads the state and the settings together. Each request the frame waits for adds about 0.25 s through Funnel.
- **Dependencies:** exact versions, and `bunfig.toml` enforces the 14-day rule. Vet anything new as the `coordinator-working-style` skill says.

## Commands

Run the first from this folder and the others from the repo root.

```
node node_modules/@angular/cli/bin/ng.js build
bun test ./tests/settings/web-rules.test.ts
bun tests/web-preview.ts
```

The last one runs the real settings app in safe mode on made-up data and prints an address that signs you in. It needs no token and sends nothing to Discord. Restart it after a build, because the app lists the built files when it starts. Look at a page in the browser before calling it done: the type checks cannot see a dropdown showing a value that is not true. `tests/settings/web-contract.test.ts` holds the contract to what that same app really sends.

Read the current Angular docs through Context7 (`/websites/angular_dev`) before using an API you have not checked. Angular moves quickly.
