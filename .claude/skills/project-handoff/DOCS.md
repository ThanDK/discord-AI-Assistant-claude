# Which file holds what

Reached from the `project-handoff` and `coordinator-working-style` skills. One home for each kind of fact, so a change is one edit.

| What you have | Where it goes |
|---|---|
| A decision, with its options, costs and owner steps | `docs/ADR-00N-*.md` |
| Something missing or deferred | `docs/GAPS.md`; an item tagged [รอ owner] waits on the owner |
| A version's notes and its real test numbers | `docs/VERSIONS.md`, one row per version |
| A trap: what broke, why, and the right way | a row in `docs/TRAPS.md` |
| A review finding and its status (fixed, skipped and why, gap) | `docs/review/` |
| Research | `docs/research/<topic>.md` |

| File | What it holds |
|---|---|
| `docs/HANDOFF.md` | The hand-off: the current state, who does what next, the hard rules (§2), owner steps (§5), tasks (§6), and pointers to the files below |
| `docs/SYSTEM-MAP.md` | What the system is made of, the trust model, where files and data live |
| `docs/TESTING.md` | Every test command with its latest numbers, and the deploy steps |
| `docs/TRAPS.md` | What already broke here and the right way. Search it by keyword |
| `docs/HANDOFF-progress-record.md` | The whole brief for `/progress-record` and `/status`: decided, limits, locked steps, build order, open questions |
| `docs/ROADMAP.md` | The agreed task order; the next step is here |
| `docs/PROGRESS.md` | Where to resume, and the next steps |
| `docs/FEATURES.md` | Every capability: done, partial or missing, with its next ROADMAP step. The status artifact is built from it |
| `docs/DEVOPS.md` | The developer tools and CI: what each is for and how it is set up |
| `docs/archive/` | History moved out of HANDOFF and PROGRESS on 2026-11-10. It is the past |
