# Writing for the next session

Rules for anything an AI session reads here: a document in `docs/`, a skill, the start text, a memory note. Open this file before creating or editing one. The method is `writing-for-agents` of https://github.com/mattpocock/skills (MIT), with Anthropic's skill authoring guide; the reasoning is there.

## The ten checks

1. **A pointer says what the target is and when to open it.** A skill's `description` and a row of `docs/INDEX.md` are pointers. One trigger per case; the Thai words the owner really types stay.
2. **What loads every time is as short as it can be.** The start text, the output style, skill descriptions and `MEMORY.md` cost context on every turn.
3. **Steps on top, reference behind a pointer.** What every reader needs is in the file; what one case needs sits in its own file.
4. **Not too long, and one subject under one heading.**
5. **Each step ends on a check** the session can see, asking for all of it ("every route", "each row").
6. **Say what to do.** A ban stays only as a hard rule, beside the action that replaces it.
7. **One meaning, one place.** A second copy becomes a pointer.
8. **Leave to the machine what the machine can tell:** a commit number, a line count, whether the bot is on. Write what cannot be looked up: the reason, the trap, the owner's decision.
9. **No sediment, no no-ops.** A line that is stale, or that the model obeys anyway, is cut whole. Settle a doubt by running the document, not by debate.
10. **The form of its kind.** A skill: a short third-person description, model-invoked only when the session must reach it on its own, other skills called with "call the Skill tool with …". An ADR: the decision and its reason in a few sentences, for a choice that is hard to undo, surprising later, and made over a real alternative. A glossary entry: one or two sentences, and the words to avoid.

**How exact to be:** exact wording for what breaks when done wrong (a deploy, Discord, secrets, money); direction and reasons for what has many right answers (design, discussion). Give the reason behind a rule: the model generalises from it.

## Where each kind of fact lives

| What you have | Where it goes |
|---|---|
| Where things stand now, who does what next, what waits on an owner | `docs/HANDOFF.md`, above its marker |
| A rule to follow exactly | `docs/RULES.md` |
| A principle or a way of working | `docs/WORKING.md` |
| Who uses the system, and a real scenario | `docs/PEOPLE.md` |
| A correction or praise from the owner | `docs/FEEDBACK.md` |
| A decision that is hard to undo | a new `docs/ADR-0NN-*.md` |
| Something missing or deferred | its topic file in `docs/gaps/` |
| A trap: what broke, why, the right way | a row in `docs/TRAPS.md` |
| A version's notes and real test numbers | `docs/VERSIONS.md` |
| A dependency that passed its checks | `docs/DEPENDENCIES.md` |
| Research, and a review's findings | `docs/research/<topic>.md`, `docs/review/` |

A new document gets a row in `docs/INDEX.md`. Words: `docs/GLOSSARY.md`; when a word in use clashes with it, say so and settle it in the same edit.

## A new rule

When the owner corrects you, fix the work, then log the row in `docs/FEEDBACK.md`. It becomes written guidance only when all three hold:

- **A real failure:** it happened, with a quote and a date.
- **It fits a principle:** edit the text of that principle in `docs/WORKING.md`, or of that rule in `docs/RULES.md`, so it covers the case. An incident does not get a rule of its own.
- **It is not covered already:** if it is, the failure was one of reach, so fix the pointer.

A mechanical mistake gets a test, a hook or a deny rule before any sentence. A one-off preference is logged and left.

## Moving or cutting

- Move whole sections unchanged, leave a pointer, and check against git that every old line is in the new place or the archive.
- Before moving or renaming a file, search the whole repo for its name and open every hit, `.ps1` suites included.
- The owner's own wording, ANKIDUN's documents and what runs on Discord (`bot/CLAUDE.md`, `bot/.claude/*.md`, `worker-kit/`) change on the owner's word (RULES 13).

## After writing

Run `bun test ./tests/tools/`: links resolve, every document has its index row, skill descriptions parse and stay short, the start text stays under its cap. In the report, list every file touched and what was done to it.
