# The fact ledger of the docs rework

For each line of each old file: where did its information go, or why was it knowingly dropped? `scripts/docs/ledger.ts` checks the answer against git and the working tree. Anchors are chosen from the old text before anything is written, so a lost fact fails the check without trusting the writer.

The design is `../design.md` §7, as changed by `../design-amendments.md` C1 to C17. Where this file and those differ, they win. This folder is exempt from the record header (docs.test change 5).

## Files

| File | Content | Written by |
|---|---|---|
| `routing.json` | One entry per old path, path pattern (the eval files) or memory note: file fate, agent, new homes, and the settings `ranges`, `fresh`, `fresh_limit`, `fresh_exempt`, `moved_to`, `reason`, `source`, `short` | 0a by hand from §6 and C4, C5, C7, C8; then the orchestrator |
| `scope.json` | One entry per old path or note, with its `short`, the commit its old text is read at, its `lines` as numbers, its ranges and fresh settings | `--make-scope` only; never by hand |
| `base.json` | `commit`, `rebased`, `added`, `deleted`, `evidence_at`, `state`, `ids_live`, `memory` (sha256 and line count per note, never content), `staging` | 0a; then the orchestrator |
| `rows/<agent>-<name>.jsonl` | One JSON row per line. Only that agent writes it in phase E; only the orchestrator after | E1 to E12; `O-evidence.jsonl` by `--make-scope`; `DR-*.jsonl` by the orchestrator |
| `requests/<agent>.jsonl` | A writer's `reroute`, `anchor`, `add-fact`, `new-id` and `fresh-exempt` requests (C4.4) | that writer |
| `ids.json` | W-, GAP-, N-, T-, S- and PC-IDs with their families and bounded patterns (C1.2) | the orchestrator at step O-ids |
| `removed.jsonl` | Rows removed by a re-extraction, with the reason (C12) | the orchestrator |
| `cited.json` | The citations in code at the base (C2) | 0b |
| `retired.json`, `REPORT-th.md` | Each deleted or moved path with its new home; the Thai summary for the owner | `--only report` in state `landing` |

## The old-text commit (C12)

A path's old text is read at `evidence_at[path]`, else `added[path]`, else `rebased[path]`, else `commit` (`10af44e`). A memory note is read from `--memory-dir` when given, else from the live memory folder of this checkout's main repository (`~/.claude/projects/C--Discord-Project/memory/`).

**Step O-0 pins the files of this round: the ten of 2026-11-12 and `locked-instructions.md`, added on 2026-11-14 with `design-amendments.md` G (eleven; "ten" below and in the tool's help text means these).** `base.json` `evidence_at` holds the ten paths with `null` until the orchestrator has made step O-0's last commit, the first commit that holds all ten. Then:

```text
bun scripts/docs/ledger.ts --pin-evidence <that commit>
bun scripts/docs/ledger.ts --make-scope
```

Until then `--make-scope` exits 1 naming the ten paths, and `coverage` lists them as missing.

## Scope (C5.1)

`--make-scope` lists `git ls-tree -r --name-only <commit>` filtered by `\.md$`, `(^|/)CLAUDE[^/]*$`, `^\.claude/`, `^bot/`, `^worker-kit/` and `^docs/graphify-requirements\.lock\.txt$` (162 paths at `10af44e`), every `added` and `evidence_at` path at its commit, and every note of `base.json` `memory`. It fails on a listed path with no routing entry, on an entry that matches nothing, and on a path two patterns match (an exact entry wins over a pattern).

- An `out-of-scope` entry, and an entry with `ranges` outside the filter (the two `.ts` files), matches when its path is in the full listing.
- `ranges` are found by named anchors (`line`, `after`, `before`, `comments_above`, `next`, and `must_contain`), in the text at the old-text commit, and written as numbers. At `10af44e`: `workspaces.ts` 24-31, `progress-files.ts` 124-144, `pre-release-audit.js` 1-9, 11-13, 17-30, 32-57, 109.
- `fresh_exempt` takes selectors that `--make-scope` turns into line numbers: `{"front_matter": true}`, `{"section": "<heading regex>"}` (the heading down to the next heading of the same or a higher level), `{"headings": true}`, `{"table_headers": true}`, and `{"from": <edge>, "to": <edge>}`.
- `short` is the shortest unique trailing run of the path without its extension, or the whole of it. A short once in `scope.json` never changes; a new entry gets one that is free. A memory note is `mem:<name>`.

## Rows (§7.2 as changed by C1, C4, C5, C8)

```json
{"id": "E1:HANDOFF#14", "old": "docs/HANDOFF.md", "lines": "12", "kind": "rule", "rule": "D4",
 "text": "Deploy through tests\\detached.ps1 tests\\restart-check.ps1; the deploy ships HEAD",
 "fate": "carried", "new": ["docs/RELEASE.md", ".claude/hooks/session-start.txt"],
 "anchors": ["tests\\detached.ps1 tests\\restart-check.ps1", "deploy ships HEAD"], "keep": true}
```

- `id`: `<agent>:<short>#<n>`. The agent is the rows file's prefix (`rows/E3-adr.jsonl` holds `E3:` ids); the short is the old path's short in `scope.json`.
- `kind`: `rule`, `fact`, `decision`, `owner-quote`, `number`, `id`, `pointer`, `status`, `history`, `heading`, `code`.
- `fate`: `carried`, `merged`, `stale` (needs `evidence`; never an `owner-quote`), `duplicate` (needs `same_as`, a carried or merged row of another file or of other lines), `heading` (structure lines only), `snapshot`, `pc-only`, `unchanged` (kind `code`, a `sha256` from `--hash-unchanged`, `keep: false`), `evidence` (made by `--make-scope`).
- `keep: true` on every carried or merged `owner-quote`, `rule` and `decision` row, and on rows anchored on a defined ID or a cited number. State `landed` checks only these.
- `item`: `{"family", "key", "title", "status", "old_ref"}`, with `area` for GAP (C1.1).
- **Anchors.** At least one for `carried`, `merged`, `snapshot`. A `carried` or `merged` row of kind `rule`, `decision`, `fact` or `status` needs two, one not an identifier: Thai with at least 12 Thai code points left after `THAI_STOPLIST`, a date or a number with a word, or three plain words that do not start with a command name (C4.2). An anchor under 6 characters, or one stoplist word, is weak. An anchor that names a memory note or a retired skill is allowed only when every target is ADR-012, ADR-014, VERSIONS, FEEDBACK or a record folder (C13).
- **pc-only.** No plain `anchors`; `anchors_sha256` entries made with `--hash-anchor`; targets `memory:` only; never `keep: true` (C8.3).

## Parts and states (C17 item 5)

| Part | `open` | `landing` | `landed` |
|---|---|---|---|
| `fields` | all rows | all rows | `keep: true` rows |
| `anchors` | carried, merged, snapshot, pc-only; count rules for rows with a prose target | the same | `keep: true` rows: presence and one block, no counts |
| `unchanged` | every `unchanged` row (working tree only) | the same | not run |
| `fresh`, `evidence` | yes (needs history) | yes | not run |
| `coverage`, `scope`, `ids` | yes (needs history; notes where the memory folder exists) | the same | not run |
| `idmap` | only when `ids_live` is true, else skipped | always | not run |
| `gone` | not run | yes | not run |
| `drift`, `memory-compare`, `report` | not run | only by `--only` | not run |

A bare run takes its state's column except `drift`, `memory-compare` and `report`. `--only` naming a part the state does not run exits 1 and names the part and the state. The state comes from `--state`, else `base.json`. `--no-skip` turns every skip into an error.

The count rules (C4.2): a row with one anchor fails when that anchor is in more than three files of the live set; rows sharing a sole anchor, an anchor set or a plain-word anchor each need a block of their own (merged rows may share). They run only in `open` and `landing`, never with `--memory-dir`, and never for a row whose every target is non-prose.

## Commands

```text
bun run docs:ledger                                    the bare run of the state
bun run docs:ledger --only fields,coverage --src <old path>     an extractor's check (E.3)
bun run docs:ledger --dest <new path>                  a writer's check (E.1)
bun run docs:ledger --rows-for <new path>              the rows a writer must carry
bun run docs:ledger --src "memory:*" ...               the rows of the 32 old memory files
bun run docs:ledger --make-scope                       scope.json and rows/O-evidence.jsonl
bun run docs:ledger --pin-evidence <commit>            evidence_at of the ten files of this round
bun run docs:ledger --init-memory                      base.json memory from the live folder, once
bun run docs:ledger --hash-anchor "<text>"             {"len", "sha256"} of one anchor
bun run docs:ledger --hash-unchanged <path>            the sha256 of an unchanged row (file or each range)
bun run docs:ledger --packet <list> [--out <file>]     the meaning-sample packet (C9.4)
bun run docs:ledger --state landing --only drift --no-skip [--pre <commit>]
```

Other flags: `--memory-dir <dir>` (old notes from another folder, such as the archive), `--memory-staging <dir>` (new memory files), `--verbose`, `--root <dir>`, `--ledger <dir>`, `--refs develop,origin/develop`.

A `--packet` list has one entry per line: a row id, or `cite <path>:<line> <ID>` for an ID citation. A pc-only row never goes into a packet.

## Choices the design left to the checker

- A nested list item is a block of its own as well as part of its parent's block.
- In a code or data file, a `heading` row may cover a line of brackets alone (`{`, `],`).
- The count rules skip `pc-only` rows: their anchors are hashes, and a count would hash every live file.
- With `--dest`, a missing anchor or ID whose other targets are not written yet is a `pending` warning, not an error.
- `drift` finds PRE as the first parent of the merge that brought develop in, unless `--pre` names it. It also fails when local `develop` does not contain `origin/develop`.
- A memory note's sha256 is of its bytes as they are on disk.
- `MEMORY.md` is `rewritten` with `fresh: false`; the 31 other notes are `deleted` (moved to the archive at landing, deleted for good on the creator's yes, C8.1). `gone` lists notes still in the live folder and does not fail on them.

## What it cannot prove (§7.7)

- That a new sentence means what the old one meant: anchors prove presence. The meaning sample (§10.3) covers that on a sample.
- That every fact was extracted well: coverage proves each line was accounted for, not that a careless row kept every nuance.
- The not-an-identifier test is mechanical: three plain English words can still be a code name.
