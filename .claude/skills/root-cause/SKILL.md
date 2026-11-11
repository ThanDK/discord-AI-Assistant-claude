---
name: root-cause
description: Finding why something is broken, failing or slow before changing anything. Use when the owner reports a bug or slowness (พัง, ไม่ทำงาน, เพี้ยน, ช้า, error) or a check fails for a reason you cannot yet name.
---

# Root cause

The owner's rule is root causes only, measured, changed once. The method is the one of `diagnosing-bugs` in https://github.com/mattpocock/skills (MIT), in this repo's terms.

1. **Make one command that goes red on this bug.** A unit test, a call to the made-up app (`tests/web-fixture.ts`), a browser check (`tests/look`, `tests/flow`), or a timing script like `scripts/ci/measure.ps1`. It must show the owner's exact symptom, give the same answer each run, and take seconds.
   Done when you have run it and seen it red. Reading code to form a theory before this exists is the mistake this skill is for. When no such command can be built, say what you tried and ask the owner for what is missing.
2. **Make it small.** Take away inputs and steps one at a time while it stays red.
   Done when removing any remaining piece turns it green.
3. **Write three to five causes, each with what it predicts.** "If X is the cause, changing Y makes it go away." A cause with no prediction is dropped. Show the owner the list in one message and go on.
4. **Test one prediction at a time.** Change one thing. Prefer comparing two runs (with and without, old and new) over adding logs; mark any temporary log line so one search removes them all.
5. **Fix the mechanism, with a test that would have caught it.** Write the failing test first, at a place that reaches the real path. Then prove it with `bun run mutate`. When no test can reach the path, record that as a gap in `docs/gaps/`.
6. **Clean up and write it down.** The command from step 1 is green on the original case, temporary lines are gone, the commit message names the cause, and a trap worth knowing is a row in `docs/TRAPS.md`.

Secrets stay out of what you show: `<REDACTED>` in their place.
