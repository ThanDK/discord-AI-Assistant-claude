# The Angular pages

Rules for changing anything under `settings-app/web`. `tests/settings/web-rules.test.ts` fails the build for most of them. The design is in `docs/ADR-005-roles-and-angular-web.md`.

- **Thai text:** only in `src/app/core/i18n/`.
- **Less on the screen (the owner, 2026-11-06: "ตัวหนังสือรกตา"):** a page shows names, values and what needs doing now. Explanations go behind `<app-help>`, long lists in a `details`, a note like "needs a restart" only once the field is changed. Say each thing once, in one short line. Nothing is deleted, it waits until someone asks.
- **Server calls:** only through `ApiClient` in `src/app/core/api/api-client.ts`. Paths and answer shapes live in `settings-app/lib/contract/`, which the server imports too. Add a path or a shape there first.
- **State:** a page's state lives in one store (`*.store.ts`) with signals. What a form does to its data goes in a plain file with no Angular in it (like `role-draft.ts`), with its tests in `tests/settings/`.
- **Rules live on the server.** A page may warn early, but the service decides. Never add a rule only here.
- **Design values:** every colour, and the sizes pages share, are CSS variables in `src/styles/_tokens.scss`. Pages use those and Material's `--mat-sys-*` tokens.
- **Where a style goes (docs/ADR-009):** what two or more pages use is a shared piece, in one of the parts under `src/styles/` (`_pieces`, `_fields`, `_shell`, `_login`, `_overlays`; `styles.scss` only lists them in order). What only one page has goes in that page's own file beside it (`usage-page.scss`, named by `styleUrl`), which Angular keeps to that page. Never write `styles:` into a component, never turn encapsulation off, never `::ng-deep`. Reach for a shared piece first: a page's own file is for a part no other page has, not for a second look.
- **A new class name is the page's own.** Grep the name in `src/styles/` before using it: a label called `narrow` once took a width from a shared class of that name. A page that means to restyle a shared piece inside one of its own parts lists that class in `RESTYLED` in `web-rules.test.ts`.
- **A page's own file cannot reach into a child component.** Angular scopes it to the elements of that page's template, so `.hero .avatar` would not reach the `<span>` inside `<app-avatar>`. A rule like that stays in the shared parts.
- **Nothing from outside the app at run time.** The app's CSP blocks it: no font or icon font from another site, no CDN. The app's own typeface (Noto Sans Thai, docs/ADR-007) is a pinned package whose two files the build puts in `media/` with a hash in their names; a page never waits for it. Icons are in `src/app/core/ui/icons.svg`, imported through the build (`loader` in `angular.json`) so the file name holds a hash and browsers keep it.
- **Nothing inline.** The same CSP blocks inline scripts, and that includes the `onload` of Angular's critical CSS, so `inlineCritical` stays off.
- **No folder named `logs`, `data` or anything else `.gitignore` names.** Git skips it without a word, every test passes here, and the deploy, which builds from what is committed, cannot build. `web-rules.test.ts` checks this.
- **An `effect()` never reads the signal it sets.** Read it inside `untracked()`, or it runs for ever and hangs the tab.
- **Page size is a limit, not a number to raise.** Through Funnel the login page's files are the slowest part of the app. `web-contract.test.ts` fails above 200 KB compressed, and `web-rules.test.ts` holds the budget in `angular.json`. Over the limit, find what grew; don't move the limit.
- **Import Zod as `import * as z from 'zod'` in anything the pages load, including `lib/` files they import.** One `import { z }` used as a value makes the bundler keep all 63 of Zod's languages, about 330 KB.
- **What a browser may keep is decided in one place: the `/app/*` route in `server.ts` (docs/ADR-006).** A file named by its content is kept a year, `main-*.js` and `favicon.svg` are checked with their ETag, the schema, the same for everyone, is checked with its ETag too, and the page itself and every other answer are never kept. A new kind of built file must fit one of these, or `web-contract.test.ts` fails.
- **Each page's words are in their own file in `core/i18n/`.** `text.ts` holds only what every page shares, so editing one page's words does not change the file every page loads.
- **Opening the app is one round trip.** `AppStore.open()` loads the state and the settings together. Each request the frame waits for adds about 0.25 s through Funnel.
- **Dependencies:** exact versions, and `bunfig.toml` enforces the 14-day rule. Vet anything new as rule 8 of `docs/RULES.md` says, and record it in `docs/DEPENDENCIES.md`.

## Commands

Run the first from this folder and the others from the repo root.

```
node node_modules/@angular/cli/bin/ng.js build
bun test ./tests/settings/web-rules.test.ts
bun run look
bun run flow
bun tests/web-preview.ts
```

`bun run look` is the look check (`tests/look/`, docs/ADR-009): after a build, a real browser opens every page, two pop-ups and the sign-in page of the made-up preview at a phone's width (375 px), a window's (900 px) and a wide screen's (1280 px), and fails on what a person would see as broken (words out of their card, squeezed, cut off or over each other, a button off the screen, a page wider than the screen). It takes about 20 seconds and leaves a full-length picture of every page in `tests/look/shots/`: read those pictures instead of judging a page from a small browser pane. Run it after any change to a page or a style, and give a new page or pop-up a line in `tests/look/pages.look.ts`. A page that shows nothing without data must get made-up data in `tests/web-fixture.ts` (the usage page was broken for days because the preview showed it empty). It needs Playwright's own browser once: `node node_modules/@playwright/test/cli.js install --only-shell chromium` from the repo root.

`bun run flow` is the flow check (`tests/flow/`, docs/ADR-010): the same browser uses the pages the way a person does (changes a setting and saves, cancels, confirms a risky choice, adds and removes a person) and reads each result back from the app. Give a new button that saves or deletes a test there, and a line in `tests/mutations/pages-*.json` that breaks it.

`bun tests/web-preview.ts` runs the real settings app in safe mode on made-up data and prints an address that signs you in. It needs no token and sends nothing to Discord. Restart it after a build, because the app lists the built files when it starts. Look at a page in the browser before calling it done: the type checks cannot see a dropdown showing a value that is not true. `tests/settings/web-contract.test.ts` holds the contract to what that same app really sends.

Read the current Angular docs through Context7 (`/websites/angular_dev`) before using an API you have not checked. Angular moves quickly.
