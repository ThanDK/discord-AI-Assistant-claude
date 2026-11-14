---
name: fable-audit
description: Having the Fable advisor audit complex work at set points, and acting on what it finds until the work is right. Use before building complex work, for a page or form (its list before, its pictures after), for the bot's steps or a round's process, for whether the use cases are covered, and for a real round's report (ตรวจด้วย Fable, ให้ Fable audit, ถามบอทรุ่นพี่, use case ครอบคลุมไหม, result น่าพอใจไหม, มีซ้ำ มีแปลก).
---

# Fable audit

The owner, 2026-11-14: "หากงานซับซ้อนควรถาม fable ให้ audit ทุกครั้งจากงาน ui และ process ของบอท … รวมไปถึงผลลัพธ์ว่า Result น่าพอใจแค่ไหน มีซ้ำไหม มีแปลกไหม", "หาก audit พบว่าคำตอบหรือขั้นตอน missing ควรเริ่มถามการแก้ไขที่ดีจากบอทรุ่นพี่จนกว่างานจะสำเร็จ", and "ห้ามปลายเหตุ ปรับคำ". A stronger reviewer that sees the whole conversation catches what the builder anchored on; it is worth one call at each point below, not one per edit.

**What it is.** The `advisor` tool of the main session, set by the owner with `/advisor fable`. It takes no input: it reads the whole conversation, so it judges only what is in it. Subagents and workflows cannot call it. It is not the bot's own advisor (`bot.advisor`, ADR-013), which is a setting of the bot. Each call costs quota on the shared plan (RULES 6). No `advisor` tool in this session: say so to the owner in one line (they set it with `/advisor fable`), and go on with the checks you can run yourself.

## When

| Point | Put in the conversation first | Ask it to judge |
|---|---|---|
| 1. Before complex work | what you read and the plan in a few lines | the approach, before the first edit |
| 2. A page or form | the list of what the page shows, from where a person can get stuck; after building, the `bun run look` pictures you opened | what is missing for the person of `docs/PEOPLE.md`; what reads wrong in the pictures |
| 3. The bot's steps or a round's process | the diff of the steps, the dry-run commands and files (`bun tests/progress-dry-run.ts`) | missing steps, steps the model will misread, a check that should be in code |
| 4. Use cases | the PEOPLE scenarios walked: an ordinary day, a tricky real case, one that must be impossible | which case is not covered |
| 5. A real round's result | the report text, and the checks you ran on it first: one fact under two headings, numbers equal across the summary, the deep version, the page and `/status`, every item with its source | is it satisfying, what repeats, what is odd |
| 6. Stuck, or about to change approach | the same failure twice, or the two approaches | which way, and why |
| 7. Before calling the work done | the work committed or written to a file first | whether it is done |

Done when every point the task touches has had its call, and you said in one line before each call what you are asking.

## After each call

1. **Follow it**, unless a primary source you have read says otherwise (the file, the doc, a run). Then make one more call that states both, and let it break the tie.
2. **Something missing or wrong in a step or an answer: fix the cause.** A check in code that names the field, a contract the files and the steps share, a test that goes red first (the `root-cause` skill). Rewording a sentence alone does not fix it, nor does a special case that hides the input.
3. **Call again on the fix** until it finds nothing new. After three rounds on the same point with no progress, stop and put the point to the owner with what was tried.
4. **Report to the owner** in one table: what Fable found, what you changed, what you left and why.

Done when each finding is fixed and checked, or reported to the owner as open.
