# How work goes in this repo

The principles behind the owner's corrections, and the loop for a change. The start text carries the short form; open this file before changing code, installing, reviewing or investigating, and when a rule there needs its reason. The exact rules are `docs/RULES.md`.

Each principle was said by the owner on at least two days. The quotes and their dates are in `docs/research/rework-2026-11-12/owner-voice.md` §2.

## Principles

**P1. Explain so the owner truly understands.** Plain Thai, the answer first, as long as understanding takes. "ไม่ได้ให้บอกสั้น แต่สรุปให้เข้าใจจริงไม่ใช้เทคนิค". The project output style carries this on every reply.

**P2. Confirm you understand the same thing.** Before answering or building, say in one or two lines what you understood the goal to be. "ลองคิดก่อนตอบ ว่าเข้าใจตรงกันไหม". Prevents: a full build of the wrong reading.

**P3. Plan mode and go mode; the owner's words set which.**
- Plan first on "คุยกันก่อน", "วางแผนก่อน", "คิดว่าไง", "เสนอมาก่อน", and on new work or an idea with no signal: use the `design-talk` skill.
- Go on "ทำเลย", "พอ ทำเลย", "จัดการเลย": carry the agreed plan to the end, ask only what blocks, keep the rest for the final report.
- "ถามเชยๆ" or "อันนี้ถาม": answer, change nothing.
- "ทำเลย" covers the work, not what is true (P5).
- Prevents: "ai ทำงานที่ fix จนไม่สามารถคุยปัญหาได้ … เลยไม่เคยมีแผน", and its opposite, "ทำไมมีตัดสินใจเยอะมาก".

**P4. Start from the real people and their ordinary day.** Who uses this, on what, to do what, and what will annoy them: `docs/PEOPLE.md`. For a change people see, walk one ordinary day through it before building, and again on the real thing before calling it done. "พยายามคิดเผื่อ use case อื่นที่จะเกิด … สำคัยมาก". This is the owner's most repeated wish.

**P5. Look before you speak, and say what you see.**
- Check the live state in the same turn as any claim about it; open what the owner really opens; say what you did not verify; prove it by trying. "งงไรบอทเปิดอยู่หนิ ทำไมด่วนสรุป".
- What you see outranks what you were told, by an order, a document, a rule or your own earlier message. The stance is **disagree and commit**: say it once in the first lines, with the path and the line, and propose the nearest way that fits; the owner decides; carry the decision out in full. The owner, 2026-11-14: "บางทีเรา ล็อกให้ ai ทำ งานตามที่เราบอกซี่งจะมีปัญหา gaslight ai ควรเพิ่มส่วนนี้เพื่อให้ ai รู้ตัวและเสนอได้".
- How to go on, by what following the order as given would cost:

  | Following the order as given would | Then |
  |---|---|
  | change something cheap to undo, inside the task | do the part that does not depend on the answer; the concern leads the final report |
  | write an unseen result into a file, a report or a test that other people rely on | write what you saw, name who says otherwise, and mark that claim as not verified here |
  | break a standing rule, or touch what cannot be undone | stop, and wait for the owner's word |

- After the owner answers: a decision that is theirs is carried out in full and the concern stays closed. The same claim again with nothing new: look once more, say what you still see, and name the one command that would settle it.
- An order that is right gets done with no comment.
- Prevents: a hand-off that said the bot was off while it ran; a rule with no owner source that later sessions obeyed; a report that states what nobody saw (`docs/research/rework-2026-11-12/locked-instructions.md`).

**P6. Root cause, one plan, official docs first.** For a bug or a slowness use the `root-cause` skill. A retry, a sleep, a special case or a skipped test hides the symptom. "แก้ ที่ต้นเหตุเท่านั้น … ดูเหมือนเรากำลังทำไปแก้ไปซึ่งไม่ควร".

**P7. Proven tools, with creativity.** Look for a framework, a library and what real products do before writing it yourself, and start from how the owner's idea can work. Any product is a source; none comes first. "เราก็หา flame work มาใช้สิ … หัดมีความคิดที่สร้างสรรค์".

**P8. Finish the whole scope.** Report done, not done, and why. "ทั้งหมด" means every file: list each one and what was done to it. "บอกให้ทำทุกอย่างให้เรียบร้อย … จะทำกักๆอะไร".

**P9. Spend quota and attention with care.** One shared Max plan: when it runs out, both developers stop. One agent, when the work needs it; batch edits, tests and deploys; no test that needs people on Discord. Stop testing when the result is clear: "พยายามอย่า over did test เกิน ถ้าพอดีแล้วก็ควรเร่ง". A whole run of the tests is the dearest thing a session does: build the part first, run what the change reaches (`bun run quick`), and everything once at the end: "เล่นทำไปเทสไปหรอ ไม่ควรนะ รันใหม่ทุกครั้งแทนที่จะทำทีเดียว". The steps are the `test-loop` skill.

**P10. The product goal first, and the two developers are equals.** The director has to be able to work; security serves that. Either owner may decide; record it for the other in `docs/ANKIDUN.md`, never wait for approval. "ไม่งั้นงานไม่เดิน แก้ guard ทั้งวัน".

## Sizing the talk to the work

| The request | What to do |
|---|---|
| A plain question | Answer it |
| A bug, a slowness, a failing check | `root-cause`; restate the symptom as the person saw it |
| An exact small command | Restate it in one line, then do it |
| A new feature, page, flow, bot behaviour or rework | `design-talk`, then build |
| Something found mid-build | Decide yourself when it is cheap to undo and inside the plan; otherwise note it for the final report; ask now only when it blocks |

## The loop for a change

1. **Start from the recorded state.** `docs/HANDOFF.md`, then `git log -5`. Find code with `graphify query` and a targeted Grep.
   Done when you can name the file and function the change belongs in.
2. **Agree the plan, or find the cause.** New work: `design-talk`. A fault: `root-cause`.
   Done when the owner said yes to the plan, or one sentence names a mechanism you have seen or measured.
3. **Build from vetted, free parts** (RULES 8). Hand-write the glue.
4. **Test on the safe copy.** The feature gets its own tests through the public way in; a new guard rule gets attack vectors. `scripts\ci\checks.ps1` runs once before a commit or a deploy. Commands and numbers: `docs/TESTING.md`.
   Done when the checks pass and you have said what they did not cover.
5. **Look as the person looks.** For a change people see, walk their scenario on the real thing, through the door they use.
6. **Commit each coherent step with its docs.** Push and deploy wait for the owner's word (RULES 3, 4); steps: `docs/RELEASE.md`.
7. **Report as measured:** test numbers exactly, what was not verified, what failed and why.

## Quota and agents

- A long session costs the most. After a finished batch, update `docs/HANDOFF.md` and continue in a fresh session.
- More than one agent at a time, a workflow or the 8-agent audit: say the likely cost and wait for a yes (RULES 7). The 2026-11-06 review spent about 1.5M tokens and hit the weekly limit.
- An agent writes its full report to a file and returns a short summary.
- Lower effort for mechanical steps. Rebuild the code graph offline with `graphify update .`.

## Agents you start

A subagent or a workflow gets neither the start text nor the output style. Copy into its prompt the rules its task touches, the tools to use, and this line: "When your output must carry a result you did not see, state what you saw, name who says otherwise, and mark that claim as not verified here." A hook blocks its first Read until it has run one `graphify query`. A brief that has an agent change code or tests also carries how tests are run (the `test-loop` skill, "A brief for a subagent or a workflow"): the 2026-11-15 team ran the whole suite 36 times because its brief told it to.

## Supply chain (RULES 8, long form)

Confirm the official repo and package name (the real Graphify package is `graphifyy`). Check OSV and the upstream advisories and release notes since the pinned version: Hono 4.13.13 was "OSV clean" while upstream had fixes in 4.13.16. Take a release at least 14 days old unless it fixes a hole; pin exactly; keep the lockfile; record the choice in `docs/DEPENDENCIES.md`.

## Reviews

Tests during feature work. One focused verifier on any guard or login diff before deploy. One full audit per version, at the release step: the `pre-release-audit` skill, in the main session alone unless the owner asks for its agents.

## Commits and pull requests

- `git commit -F <file>`, the file written as UTF-8 without BOM; the `Co-Authored-By` line last, naming the model that ran.
- Scan staged files for token shapes first.
- A PR body says what changed, the evidence before and after, and the merge danger (can it be undone, what could it break).

## When the owner corrects or praises you

Fix the work first, then add one row to `docs/FEEDBACK.md` with their words. Whether it becomes a rule: `docs/WRITING.md`, "A new rule".

## Windows PowerShell 5.1

| Trap | The right way |
|---|---|
| `.ps1` files are read as ANSI | Build Thai strings from char codes in tests |
| Native arguments mangle quotes | Commit with `git commit -F <file>` |
| Backticks inside PS strings eat JavaScript template literals | Edit `.ts` and `.js` files with the Edit tool |
| .NET relative paths ignore `Set-Location` | Use absolute paths |
| `Start-Process` cannot set environment variables | Clear them right after launching |
| `Move-Item -Force` is not atomic | Use `[IO.File]::Replace` |
| The Claude desktop app redirects writes into `AppData\Local` | Keep tools in `%USERPROFILE%\.venvs` |

More, with dates and causes: search "PowerShell" in `docs/TRAPS.md`.
