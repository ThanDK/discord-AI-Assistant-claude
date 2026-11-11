---
name: writing-docs
description: Rules for anything an AI session reads in this repo. Use when creating or editing a skill, a file in docs/, the session-start text or a memory note, and when a word in use clashes with docs/GLOSSARY.md.
---

# Writing for the next session

A document here is read by an AI session with a limited window. These rules decide whether it gets read and followed. They are this repo's short form of the `writing-for-agents` skill in https://github.com/mattpocock/skills (MIT); the reasoning is there, and what was done here is `docs/ADR-012-skills-and-docs-for-agents.md`.

## Before writing

1. **Find the one home.** Search for where this fact already lives (`docs/INDEX.md` lists every document). An existing home gets the edit. A new document needs a reason the index row can state.
   Done when you can name the single file a later change to this fact would touch.
2. **Decide who needs it and when.** Needed in every session: a line in `.claude/hooks/session-start.txt`, which costs context every time, so one line. Needed for one kind of work: a document or a skill reached by a pointer.

## While writing

- **A pointer says what the target is and when to open it.** A skill's `description` and a row in `docs/INDEX.md` are pointers. One trigger per case; the Thai words the owner really types stay.
- **Steps first, reference behind.** What every reader needs is in the file. What one case needs sits in its own file behind a pointer that names the case.
- **Each step ends on a check.** "Done when ..." names something the session can see, and asks for all of it ("every route", "each row").
- **Say what to do.** A ban stays only as a hard rule, next to the action that replaces it.
- **One meaning, one place.** A second copy becomes a pointer. What a command, a config file or `git log` already tells is left to them; write down what cannot be looked up: the reason, the trap, the owner's decision.
- **Use the words of `docs/GLOSSARY.md`** (the guard is "guard": the owner, 2026-11-11). When the owner or a document uses a word against it, say so and settle it; a settled word goes into the glossary in the same edit.
- **A sentence that changes nothing is cut whole.** The test: would a session act differently without it.
- **An ADR is for a decision that is hard to undo, surprising later, and chosen over a real alternative.** Results may be added to one; its reasons stay as written.

## Moving or cutting

- Move whole sections unchanged, leave the heading with a pointer, and verify against git: every line of the old version is in the new file or the moved one (`docs/ADR-012` has the check).
- Before moving or renaming a file, search the whole repo for its name and open every hit, `.ps1` suites included.
- The owner's own wording (HANDOFF §2), ANKIDUN's documents and what runs on Discord (`bot/CLAUDE.md`, `worker-kit/`) change on the owner's word.

## After writing

Run `bun test ./tests/tools/`: links resolve, every document has its index row, skill descriptions parse and stay short. In the report, list every file touched with what was done to it, and every file in scope that was left, with the reason.
