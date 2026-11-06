# The Angular pages

Rules for changing anything under `settings-app/web`. `tests/settings/web-rules.test.ts` fails the build for most of them. The design is in `docs/ADR-005-roles-and-angular-web.md`.

- **Thai text:** only in `src/app/core/i18n/th.ts`.
- **Server calls:** only through `ApiClient` in `src/app/core/api/api-client.ts`. Paths and answer shapes live in `settings-app/lib/contract/`, which the server imports too. Add a path or a shape there first.
- **State:** a page's state lives in one store (`*.store.ts`) with signals. What a form does to its data goes in a plain file with no Angular in it (like `role-draft.ts`), with its tests in `tests/settings/`.
- **Rules live on the server.** A page may warn early, but the service decides. Never add a rule only here.
- **Design values:** colours and sizes only in `src/styles.css`, as CSS variables. Pages use those and Material's `--mat-sys-*` tokens.
- **Nothing from outside the app at run time.** The app's CSP blocks it: no web fonts, no icon fonts, no CDN.
- **Dependencies:** exact versions, and `bunfig.toml` enforces the 14-day rule. Vet anything new as the `coordinator-working-style` skill says.

## Commands

Run the first from this folder and the others from the repo root.

```
node node_modules/@angular/cli/bin/ng.js build
bun test ./tests/settings/web-rules.test.ts
bun tests/web-preview.ts
```

The last one serves the built pages against the real role service, on made-up data, at `http://localhost:7980/app/roles`. It needs no token and reaches nothing outside this PC. Set `PREVIEW_INTERNET=1` to see what someone gets from the internet. Look at a page in the browser before calling it done: the type checks cannot see a dropdown showing a value that is not true.

Read the current Angular docs through Context7 (`/websites/angular_dev`) before using an API you have not checked. Angular moves quickly.
