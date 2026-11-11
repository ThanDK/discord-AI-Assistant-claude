# Which file holds what

Reached from the `project-handoff` and `coordinator-working-style` skills. One home for each kind of fact, so a change is one edit.

| What you have | Where it goes |
|---|---|
| A decision, with its options, costs and owner steps | `docs/ADR-00N-*.md` |
| Something missing or deferred | the file of its topic in `docs/gaps/` (`docs/GAPS.md` lists them); an item tagged [รอ owner] waits on the owner |
| A dependency that passed its checks | `docs/DEPENDENCIES.md` |
| A version's notes and its real test numbers | `docs/VERSIONS.md`, one row per version |
| A trap: what broke, why, and the right way | a row in `docs/TRAPS.md` |
| A review finding and its status (fixed, skipped and why, gap) | `docs/review/` |
| Research | `docs/research/<topic>.md` |

Every document, with when to open it: `docs/INDEX.md`. The words the docs use: `docs/GLOSSARY.md`. A new document gets a row in the index.
