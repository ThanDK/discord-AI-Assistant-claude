# Owner voice: what the creator has asked for about how the AI should work

Reader report for the 2026-11-12 docs rework. Read-only research. Nothing here changes a document, skill or memory note.

## Scope, sources and method

- **Whose voice.** Every project transcript is the creator's (ThanDK). None of them holds a message from ANKIDUN, so this report is the creator's voice only. ANKIDUN's view appears only where the creator relays it.
- **Primary sources.** These are the typed user messages in the 16 `*.jsonl` files directly under `C:\Users\potat\.claude\projects\C--Discord-Project\`, plus messages the owner typed while the AI was working (`queue-operation` enqueue entries and `queued_command` attachments). Coverage runs from **2026-11-05 11:40 to 2026-11-12 08:28** local time. The sessions of 11-03 and 11-04 left only `*.desktop-released.json` stubs, so quotes from those days come from memory notes or docs. They are marked **(secondary)**, and their exact wording is UNVERIFIED.
- **Memory.** All 32 files in `...\memory\` were read: the 31 named in the task, plus `rework-keeps-everything.md`, written at 08:29 on 11-12 while this run was going.
- **Extraction.** A one-off `python -I -` over the jsonl selected `type=user` entries that are not `isMeta`, `isSidechain` or `isCompactSummary`, that have string or text content and no `tool_result`, with system reminders stripped and slash-command and task-notification lines skipped. Entries were deduplicated by `uuid`, because forked sessions share prefixes. The result was **221 typed messages**. The queued-message pass added the mid-turn messages listed with "(queued)". Times are the `timestamp` field + 7 h (Asia/Bangkok). A citation `c92b8d59:2967` means line 2967 of that file.
- **Not the owner's voice.** Some user messages are AI text the owner pasted back with a short note after it (`c6bfab37:9341`, `f8f0e1b7:8404`, `f8f0e1b7:8435`, `d1e03568:1222`, `ff9791dc:2070`, `53f65195:2952`). Only the owner's note is quoted. Button replies such as "Yes, push" and "Yes to all 12" are labels the AI wrote, so they count as consent, not as the owner's words.
- **Elided.** The tailnet address, pairing codes and the removed test account's name are replaced by `[...]`.

Transcript key (all under `C:\Users\potat\.claude\projects\C--Discord-Project\`): `890e41ca-f086-…`, `9b6b2640-8144-…`, `7fe153ff-a1d9-…`, `c92b8d59-5d6f-…`, `3a7fbc8b-41b5-…`, `149e49c6-9665-…`, `c6bfab37-ec29-…`, `f8f0e1b7-a6ee-…`, `c2e97f9d-8762-…`, `f333c900-51dd-…`, `d1e03568-0c88-…`, `ff9791dc-e7e3-…`, `e33dfa04-4ece-…`, `53f65195-28ab-…`, `bac8d6ce-66f2-…` (this rework's orchestrating session). `e2b8b91e` has no typed message.

---

## 1. Every correction, complaint and standing wish

"What the AI had done" comes from the AI reply just before the message in the same file, unless it says *(memory account)*. "→" names the rule or note it turned into.

"none" means nothing expressing it was found in the memory notes, skills and docs that were read. Some of these were also confirmed by grepping the memory folder, `docs/`, `.claude/skills/`, `.claude/hooks/`, `settings-app/web/CLAUDE.md` and `bot/CLAUDE.md`:
- Thai: "use case", "คิดเผื่อ", "คนใช้จริง", "ถามเฉย", "ถามเชย", "hardcode", "langgraph", "ไม่ควรยาก", "quality of life", "ห้วน", "ลองคิดก่อนตอบ", "เข้าใจตรงกัน", "วางแผนก่อน", "ถามความชัว", "มั่นใจแค่ไหน", "test โหด", "ตั้งระดับ", "folder ที่บอททำงาน", "nestjs", "practical";
- English, over the skills, the session-start text, `web/CLAUDE.md` and `bot/CLAUDE.md`: plan, agree, understand, real use, who uses, use case, user, question.

### Before the transcripts (secondary)

| # | Date | Owner's words | Source | What the AI had done | → became |
|---|---|---|---|---|---|
| S1 | 11-03 | "พูดไทยเวลาพิมคุย" | memory `reply-in-thai.md:13` | Replied in English | `reply-in-thai`; HANDOFF §2 rule 1; `session-start.txt:5` |
| S2 | 11-03 | "ไม่ต้อง spam ส่ง นุ้นนี้ test ดีๆ ก่อนลงมือ" | memory `no-discord-side-effects-in-tests.md:13` | Repeated restarts and login tests flooded both owners with DMs | `no-discord-side-effects-in-tests`; HANDOFF §2 rule 5; session-start hard rule 1 |
| S3 | 11-04 | "ไม่ควรใช้ agent เยอะเกินไปในการ audit แต่สร้างหรือหา preset full audit ของสกิลมา ... ใช้ sub agent พอประมาณ" | memory `testing-and-audit-policy.md:17` | Audits used 12-angle fleets with one verifier per finding | `testing-and-audit-policy`; `pre-release-audit` (8 agents); HANDOFF §2 rule 14 |
| S4 | 11-04 | "optimize ผลงานดีเหมือนเดิม แต่ต้องกำจัดขั้นตอนที่ไม่จำเป็นหรือเอาไว้ส่วนท้าย" | `docs/HANDOFF.md:106` | (standing wish) | HANDOFF rule 13; `coordinator-working-style` "Token budget" |
| S5 | date UNVERIFIED | "ขอข้อมูลจากฉันเพียง Bot Token และ Client ID เท่านั้น" | `docs/HANDOFF.md:79` | (standing wish: the AI handles everything else itself) | HANDOFF rule 2 |
| S6 | date UNVERIFIED | "ใช้เอกสาร Anthropic อย่างเป็นทางการล่าสุด ห้ามใช้ Plugin ปลอม ห้ามเปิดเผย Token และห้ามข้ามระบบความปลอดภัย" | `docs/HANDOFF.md:82` | (standing wish) | HANDOFF rule 3 |
| S7 | 11-04 | "บอทตัวอื่นทำ อย่ายึดมาก" (about a ChatGPT sketch) | `docs/VISION.md:59` | (standing wish) | VISION note |
| S8 | UNVERIFIED | "fully audit all code grapify + manual review deep before start". HANDOFF calls it the earlier rule; whose words and what date are not shown | `docs/HANDOFF.md:113` | (replaced by "one audit at pre-release") | HANDOFF rule 14 |

### 2026-11-05

| # | Time | Owner's words | Source | What the AI had done | → became |
|---|---|---|---|---|---|
| 1 | 12:00 | "เอาภาาาคนสรุปให้เข้าใจ" | `890e41ca:481` | Reported the merge in jargon (worktree, `.claude/settings.json`, deny under `.local`) | `plain-language-replies` |
| 2 | 12:01 | "โอเคหมดบอกว่าดึงมา เลยแล้วทำ brach develop" | `890e41ca:494` | Asked again whether to push `develop` and to answer "แก้เลย", after the owner had already said to pull ANKIDUN's work into `develop` (`890e41ca:116`) | Part of `plain-language-replies:11` ("Don't ask the same question again after the owner has answered") |
| 3 | 12:09 | "ต่อจากนนี้พูดให้รู้เรื่อง และหลักๆ ปัญหาอะไร แค่สั่งทำเมื้อกี้ยากหรอ หรือมีปัญหาไร" | `890e41ca:615` | Pushed from a worktree it had chosen; a test then broke `core.bare` in the real repo | `plain-language-replies`. The AI's own diagnosis at `890e41ca:642`: "ผมพูดเยอะและใช้ศัพท์เทคนิคเกินไป ... ผมถามกลับหลายรอบ ทั้งที่คุณบอกชัดแล้ว" |
| 4 | 12:10 | "ไม่ได้ให้บอกสั้น แต่สรุปให้เข้าใจจริงไม่ใช้เทคนิค" | `890e41ca:642`, `9b6b2640:368` | Promised "ต่อจากนี้ผมจะตอบสั้นๆ" | `plain-language-replies` |
| 5 | 12:12 | "แก้แล้ว ทำเลย งงนานมากและะ" | `9b6b2640:460` | Re-explained everything from the start | none |
| 6 | 12:20 | "คือ งงอะไร ทำไมต้องเอามาไว้ ใน ไฟล์ develop หรือ ยังไง ที่บอกคือ เอา เข้ามา merg งานหลักหนิ จะทำแยกทำไม" | `9b6b2640:612` | Kept `develop` in a separate worktree folder to protect the bot | `develop-branch.md:29` (no separate worktrees unless asked) |
| 7 | 12:33 | "แก้มั่วบอกละ อะไรไม่เกี่ยวหยุดเดา" / "เอกสารก็ไม่อ่าน" (queued) | `9b6b2640:931`, `:932` | *(memory account, `docs-not-current-optimize-first.md:13`)* Trusted an old note and skipped the docs: skipped backup B1, called the running app closed, told the owner to reset the token | `docs-not-current-optimize-first` |
| 8 | 12:38 | "เอ้าอะไรอีกหนิ งงงไรน้อ คือ งานตอนนี้รุ่นเก่า อะไปแล้วให้ anikun พัมนา ต่อเลยดึงงานของ anikun พัฒนาต่อจาก app เดิม งงไรไม่เข้าใจ" | `9b6b2640:1060` | Listed cautions about old app vs new pages: "ยังไม่ควรกดเปิดบอต" | none |
| 9 | 12:57 | "คือไรแค่จะเปิด app เช็คว่า anikun อัพเดตไรมาบ้างรอ 1 ชมละทำไมไม่ได้สักที" | `9b6b2640:1341` | Test runner hung for 14 minutes on a trap HANDOFF §9 describes; 7 suites were missing | `docs-not-current-optimize-first.md:15` |
| 10 | 13:10 | "เช็ค hook .claude อ่าน doc ทั้งหมดพร้อมโค้ดทั้งหมดก่อนเปนอันดับแรกเพื่อเข้าใจงานเชิงลึก" | `7fe153ff:4` | (standing wish: deep understanding first) | `full-read-2026-11-05` (15 agents, 2.65M tokens) |
| 11 | 13:29 | "ขอสอบถาม agent ตอนนี้ได้ใช้ tools ที่ลงไหม" | `7fe153ff:328` | Launched the full-read workflow | `local-claude-hooks.md:21` (name the tools in an agent's prompt) |
| 12 | 14:20 | "งงไรบอทเปิดอยู่หนิ ทำไมด่วนสรุป เอาใหม่ตอบอีกรอบและเปนอะไร กับ guard ทำไมต้องแก้" | `c92b8d59:510` | Recommended guard work first "because the bot is off", from a check 15 minutes old | `check-live-state-first` |
| 13 | 14:25, 14:30 | "รุ้ได้ไงเรื่องguard นี้กู้หลายครั้งแล้วนะ" / "สรุปมันเปนอะไรกับอันนี้แก้ทั้งวัน guard มีเหตุผลอะไร ขอที่ทำให้เข้าใจว่าทำไมต้องเก็นด้วย" | `c92b8d59:596`, `:665` | Claimed a guard gap, then admitted the key part came from docs, not from what it had seen | none |
| 14 | 14:33 | "อะทำขอครั้งสุดท้ายต้องเรียบร้อยเรื่องนี้ห้ามขาดตกบกพร่องมี tools hook ไรนำมาใช้ให้หมด" | `c92b8d59:713` | (standing wish) | `guard-fail-closed-2026-11-05` |
| 15 | 16:34 | "อธิบายเป้าหมายใหม่ ... บอท discord เปน director ... อันนี้เป็นเป้าหมาย แต่ phase แรก แค่จะทำให้ มันค่อยขยาย หาก มี guard เยอะ บอท ตัวนี้จะทำอะไรม่ได้ ... ลองคิดก่อนตอบ ว่าเข้าใจตรงกันไหม ไม่งั้นงานไม่เดิน แก้ guard ทั้งวัน" | `c92b8d59:2967` | Answered "who edits code where" instead of how the bot works for people with rights | `director-goal-before-guard` holds the goal half. "ลองคิดก่อนตอบ ว่าเข้าใจตรงกันไหม": none |
| 16 | 16:39 | "ควร หา ทางออกก่อน คิดว่าแบบไหนดีสุดและ ปลอดภัยเสนอมาก่อนและที่คนใช้จริงจะทำ" | `c92b8d59:3047` | Agreed and listed what is blocked | none ("คนใช้จริง" appears nowhere in memory or docs) |
| 17 | 16:49 | "งงมากเอาสรุปให้เข้าใจหน่อย" | `c92b8d59:3204` | Gave a Meta / Copilot / Anthropic comparison | none |
| 18 | 16:52 | "เรากำหนดแค่ folder ที่บอททำงานไม่ได้หรอ??" | `c92b8d59:3220` | Proposed a "director without shell plus workers" redesign | none. Role folders came on 11-10 (`role-system-proposal.md:11`) |
| 19 | 17:49 | "ไอ้ optimizee tools กับdependabot คือไรมาจากไหน ไว้ทำไรถ้าไม่ใช้ก็ลบ" | `c92b8d59:4228` | (standing wish: remove what isn't used) | `typescript-7-waits-for-eslint` (as an event only) |

### 2026-11-06

| # | Time | Owner's words | Source | What the AI had done | → became |
|---|---|---|---|---|---|
| 20 | 08:37 | "เรื่อง guard ได้ ไอเดียบรรเจิดแทนที่ เรา จะทำแบบส่งๆ แบบนี้ ... ออกแบบ ระบบ roleใหม่เลย ... คิดว่าไงถามความเหน" | `149e49c6:13` | (owner's design idea) | `role-system-proposal` |
| 21 | 08:49 | "เราก็หา flame work มาใช้สิจะยากอะไร งง ทำไมเราไม่รู้จักใช้เครื่องมือ ออีกอย่างหัดมีความคิดที่สร้างสรรค์คิดหา best practice และ anikun เปนอะไรกับคนดี เปน dev ด้วยกัน ... มัน จะิธิบายไรให้มากความละสรุปมาว่าได้ไม่ได้ดีไม่ไดีให้รู้เรื่อง" | `149e49c6:276` | Said from reasoning alone "อย่าลอก Spring ตรง ๆ ควรผูก role กับ session", and made ANKIDUN's agreement a condition | `find-tools-before-answering`; `ankidun-equal-dev`; skill `best-practice-first`. The owner then ran `/anthropic-skills:skill-creator` (`149e49c6:286`) and picked "หาเครื่องมือก่อนตอบ (Recommended)" (`149e49c6:447`), the only AskUserQuestion answer in all transcripts |
| 22 | 10:12 | "ที่ถามคือ แผนนี้ดีไหมจะใช้อะไรบ้างในการทำ บอกชื่อ flamework หรือบอกว่า มันจะใช้ได้ดีแค่ไหน" | `149e49c6:1427` | Answered "ได้ และดี แต่ขอแก้ 3 จุด" without naming the tools | none |
| 23 | 10:16, 10:17 | "ทำไมต้องทำ /admin ในเมื่อ เราจะทำระบบ role ใหม่หนิ ... จะทำ /slash discord command เพิ่มทำไมหรอ?" / "ในเมื่อ สิทธิคือ authen เข้า appอะการสั่งก็แค่เช็คdiscord user" (queued) | `149e49c6:1486`, `:1496` | Added an `/admin` command to the plan | `role-system-proposal.md:23` (owner's decision) |
| 24 | 10:22 | "แล้วแผนคือจะทำยัไงอธิบายปกติไม่ต้องเทคนิค" | `149e49c6:1577` | — | none (covered by `plain-language-replies`) |
| 25 | 10:25 | "เราก็แค่ทำ git ignore token หนิ antropic ก็ กันให้อยุ่แล้วหรือเปล่า ai ก็ไม่อ่านยุแล้ว" | `149e49c6:1638` | Warned the bot could read the token file | none |
| 26 | 10:27 | "คือตอนนี้เข้าใจโปรเจคว่ายังไงอธิบายก่อน" | `149e49c6:1668` | Listed 6 problems of the plan | none |
| 27 | 10:30 | "... ควรมีระบบตรวจเพื่อบางที admin อยากรันสองพร้อมกัน ได้คิดกรณีลองรับไว้ไหม" | `149e49c6:1683` | Restated its understanding of the project | `one-bot-two-machines` |
| 28 | 10:38 | "หรือ ยังไม่ต้องคิด กรณี แค่มารคไว้ ให้ anikun ตัดสินใจก็ได้ ... ทำให้ เปน service ดีๆ ... redesign ... ให้ใช้ angular เพื่อจัดการ เสตจป้องกันข้อผิดพลาดของ ai ด้วยจัดการให้ดีคิดเผื่อหหลายๆ กรณี" | `149e49c6:1830` | (standing wish) | ADR-005 (Angular; "กันไม่ให้ AI hardcode" at `ADR-005:224`). "คิดเผื่อหลายๆ กรณี": no memory note |
| 29 | 10:42 | "เอางี้คิดว่าอะไรดีและเอกสารเยอะสุดและ ai จะไม่ hardcode ใช้อันนั้นแหละมา re engineer appweb" (queued) | `149e49c6:1926` | (criterion for choosing a framework) | `ADR-005:15` |
| 30 | 10:50 | "old ui ใช้ไรอะถามเชยๆ" (queued) | `149e49c6:2035` | (marks a plain question) | none |
| 31 | 12:14 | "เรื่อง angular อะทำเสร็จหมดยัง rework อะถามเชยๆ" | `c6bfab37:3532` | (marks a plain question; the AI answered with status) | none |
| 32 | 13:03 | "อยากจะบอกว่าเปลี่ยนแต่ ดุตัวหนังสือรกตา และ ดูไม่สวยเลย หรือ อันนี้แค่ลองก่อน" (queued) | `c6bfab37:4961` | *(memory account, `web-pages-less-text.md:13`)* The first Angular port carried over every old sentence | `web-pages-less-text`; `settings-app/web/CLAUDE.md:6` |
| 33 | 14:15 | "เสร็จยังนานมาก" | `c6bfab37:6002` | Waiting on a staging deploy test | none |
| 34 | 14:44, 14:46 | "มันยังเว้บแบบเดิมหนิ?" / "[tailnet URL] ทำไมไม่เช้คให้เรียบร้อย" | `c6bfab37:6402`, `:6471` | Called the deploy done because `/app/` answered; `settings.cmd` still opened the old page | `check-what-the-owner-will-see` |
| 35 | 14:54 | "ทำไมยังมีหน้าเก่าอยุ่" (queued) | `c6bfab37:6602` | Kept the old pages as a fallback | `ADR-005:213`; `check-what-the-owner-will-see.md:17` |
| 36 | 16:35, 16:40 | "ทำไมมันช้าจังเว้บรอบนี้เกิดไรขึ้น" / "เดี๋ยวทำไมปัยหานี้เกิดแค่บอกเปลี่ยนเปน angular นะ" | `c6bfab37:7829`, `:7940` | The new pages were 5× larger, with no compression or caching set | `web-page-size-root-cause` |
| 37 | 16:47 | "หาที่ต้นเหตุก่อนเลย" | `c6bfab37:8076` | A one-line fix failed; it then proposed compression plus caching | `plan-before-fixing` (with row 38) |

### 2026-11-10

| # | Time | Owner's words | Source | What the AI had done | → became |
|---|---|---|---|---|---|
| 38 | 08:06 | "ตรวจสอบทุกอย่างเชิงลึก และเลือก optmized ให้ถูกจุด แก้ ที่ต้นเหตุเท่านั้น ไม่แก้ที่ปลายไม่ว่ากรณีใดๆ ... ควรอ่านเอกสาร optmize for tailis และอื่น best suit ... ดูเหมือนเรากำลังทำไปแก้ไปซึ่งไม่ควร" | `c6bfab37:8360` | On 11-06 fixed the slowness in steps (just before: "You've hit your weekly limit") | `plan-before-fixing`; `docs/ADR-006:3` |
| 39 | 08:48 | (pasted AI list +) "ทำเลย" | `c6bfab37:9341` | (consent) | — |
| 40 | 09:10 | "Pairing required — run in Claude Code: /discord:access pair [code] ขึ้นงี้ แถมเว็บก็ใช่ไม่ได้ที่บอทส่งให้" | `f8f0e1b7:1302` | (bug report) | `check-what-the-owner-will-see.md:21` |
| 41 | 09:24 | "แก้บัคทั้งหมดที่เคยผิดพลาด ดูทรงแล้วมันต้องมีไรแน่ตรวจสอบให้แน่ใจด้วย / ไปตรวจว่า ai ตัวการทำอะไรผิดไปบ้างและแก้แต่ต้นให้เรียบร้อยไม่งั้นไม่เสร็จ" | `f8f0e1b7:1735` | Was still finding the cause; had changed nothing yet | none as a rule |
| 42 | 10:25, 10:28 | "ทางแก้ เสนอว่าควรทำระบบสิทธิให้จบ ... ทำระบบการ์ดให้ ลองรับ use once everywhere ไหมลองคุยกันก่อน" → 3 minutes later "ได้ ทำระบบrole ระบบการ์ดให้หนาที่สุดและปลอดภัยและครอบคลุมทุก use case ที่เจอวันนี้จัดการเลยให้เสร็จรวดเดียว" | `f8f0e1b7:2674`, `:2710` | (talk first, then go) | `role-system-proposal.md:11` (the work). The "talk first" mode: none |
| 43 | 11:20 | "บอกให้ทำทุกอย่างให้เรียบร้อยเข้าใจไหมหนิจะทำกักๆอะไร" | `f8f0e1b7:3314` | Did the back end only; the roles page changed only an error text | none (11-11's `all-means-all` is the same lesson) |
| 44 | 11:43 | "หน้า roles ui อัพเดตให้ปรับละเอียดขึ้นได้ยัง?หมายถึงคำนึงถึงหลายๆ use ccase" | `f8f0e1b7:3751` | — | none |
| 45 | 11:58 | "... Pairing required — ... pair [code] 3. Paired! Say hi to Claude. แก้ตรงนี้ด้วย ไม่ใช่ขึ้นแบบนี้กับคนที่ร้องจับคุ่ควรคิดแจ้งอีกแบบ" (queued) | `f8f0e1b7:3943` | The plugin's default text was shown to a person asking to pair | Built (the app handles requests, `develop-branch.md:67`); the final wording was not checked |
| 46 | 13:41 | "เยอะเกินเทสเอง เลยหาวิธีจะได้รู้ไม่ต้องทดจริงจากคนขกหาคน" | `f8f0e1b7:4666` | Handed the owner a 5-item manual test list | `test-without-people` |
| 47 | 14:31 | "แก้เรื่องระบบแจ้งเตือนบอทหน่อย จะได้ตั้งเปนรายคนได้บางที owner แต่ละคนก็อยากให้บอทแจ็งเตือนแต่ละเรื่องต่างกันไป" (queued) | `f8f0e1b7:5058` | — | Built (per-person notices, `develop-branch.md:61`) |
| 48 | 14:44 | "... ปรับหน้า ui ใหม่หมดให้ใช้งานง่าย clean ตามหลักการใช้จริงตอนนี้หลายจุด มันดูแปลก ไม่หน้า practical และดุยาก ... ใช้ tools ข้างนอกมาเสริมได้" | `f8f0e1b7:5250` | — | `docs/ADR-007:3` |
| 49 | 15:22–15:24 | "คือควรเช็คทุก ui ทุก pop up ที่อยากให้ทำคือทำให้สวยเลยจะทำใหม่ก้ได้" / "ทุกอย่างต้อง light weight และสวย clean practical โดยไม่ทำมั่วๆหรือสุ่มลบต้องทำอย่างระวัง" / "แต่ให้ rework เลย เพิ่ม library ไม่ว่า" | `f8f0e1b7:6274`, `:6344`, `:6365` | Tidied all 12 pages and called it done; this was not the redesign the owner meant | `docs/ADR-007:82` |
| 50 | 15:56 | "... แล้วถ้ามีวันที่เราเปลี่ยนละ จะทำไงแล้ว app นี้ลองรับเปลี่ยนเครื่องไหมไม่ใช้ยากไปหมดหรอตรวจสอบ" (queued) | `f8f0e1b7:7130` | — | `docs/ADR-008:3`; `new-machine-command` |
| 51 | 16:02 | "คุยกับบอตทาง DM ได้ ... ได้ปุ่มอนุมัติคำสั่งของบอตด้วย ... ทำไมส่วนนี้ไม่ทำแยกกันหรอ?" (queued) | `f8f0e1b7:7221` | The user page couples DM with the approve button | Explained in the UI (`docs/archive/HANDOFF-2026-11-05-to-11-10.md:65`); not separated. Whether separating them was considered is UNVERIFIED |
| 52 | 16:21 | "เครดูยากแต่ ไม่ควรยากแบบนี้แต่เอาเถอะเราเหลือไรต้องทำอีำกไหม" | `f8f0e1b7:7568` | Explained 3 kinds of token in a table | none (the AI offered a guided script, `f8f0e1b7:7590`) |
| 53 | 18:08 | "อย่าให้หลายตัว audit" / "มันกินเยอะเกิน" (queued) | `f8f0e1b7:8042`, `:8056` | An 8-agent audit plus a reviewer were running; the 5-hour limit had cut the session | `review-workflows-cost`; `coordinator-working-style:46` |
| 54 | 18:28 | "คิดว่ามั่นใจหรือเคลียงานครบยังถ้ามั่นใจเราจะคุยเรื่องถัดไปละถามความชัว" | `f8f0e1b7:8385` | — | none |
| 55 | 18:30 | (pasted AI line +) "ตรวจเองเลยแบบระเอียดจะได้ จบและ wrap up" | `f8f0e1b7:8404` | Said 3 audit angles were left unfinished | `review-workflows-cost` (audit alone) |
| 56 | 18:50 | "ลองทำเจาะดูไหมลองดูจะได้ชัว" | `f8f0e1b7:8799` | Graded its confidence by level | Attack suites (`develop-branch.md:59`); "prove it by trying" is not written as a principle |
| 57 | 19:36 | "อะไรเต็มไปหมดเลยหนิงง" (queued) | `c2e97f9d:531` | Long v0.6.0 CI-failure report | none |
| 58 | 19:40 | "เราเขียน test โหดยุนะแปลว่าเขียน test ค่อนข้างดี" | `f8f0e1b7:10009` | (praise) | none |
| 59 | 20:08, 20:09 | "เครเรามาเริ่มคุยเรื่อง /slashcommand ดีกว่าควรวางแผนก่อนจะให้บอทตัวต่อไปมาทำคิดว่าไงเริ่มตัวไหนก่อนแผน" / "วางแผนก่อนยังไม่ทำ" (queued) | `f8f0e1b7:10452`, `c2e97f9d:781` | Answered with the five-row `best-practice-first` verdict: "ได้ และดี: เริ่มจาก ... `/status`" (`c2e97f9d:794`) | none |
| 60 | 20:12 | "/progress-record /status ควรโฟกัสสองอันนี้ถ้างั้นบอกมาก่อนว่าเข้าใจขั้นตอนการทำงาน 2 อันนี้แค่ไหน" | `f8f0e1b7:10528` | (same) | none |
| 61 | 20:17 | "/progress-record เราเปลี่ยนแแผนการหน่อย ขั้นตอนมันคือ ... ลองเสนอไอเดียได้ เรามาคุยกันก่อนว่ายังไง" | `c2e97f9d:819` | — | `docs/HANDOFF-progress-record.md:20-37` (owner's words table) |
| 62 | 20:20 | "คือคิดว่าไงอะมันดูแปลกขอสรุปสั้นเหมือนเราเข้าใจไม่ตรงกัน" | `c2e97f9d:952` | Answered in the five-row table: "ได้ และดี แต่ควรแยกงานเป็น 2 ส่วน" | none |
| 63 | 20:23–20:31 | "... จะคายคำถาม ออกมาให้ก่อนตรงไหนที่งงๆจาดฝุ่งบอทถ้าไม่งงก็ไม่ถาม ..." / "ซึ่งต้อง design ดีมากและ ล็อกเลยว่าขั้นเปนไง ลองเขียนไอเดียมาเชิงลึก" / "ควร fix stlye คำตอบที่ต้องการว่าจะรายงานแบบไหนทุกครั้งที่เข้าใจง่ายทั้งcoder non coder" | `c2e97f9d:967`, `:982`, `:1034` | (design of the bot's `/progress-record`) | `HANDOFF-progress-record.md:30,32,33` |
| 64 | 20:37 | "... บันทึก เปน ว่าต้องทำอะไรบ้างให้ครบต้องเชิงลึก ขนาดที่ บอกบอทต่อไปมาทำงานนี้แล้วจะไม่งงจะไม่แก้มั่ว ... เอกสาร ที่ เก่าของเราข้อความยืดหรือ เก่าแล้วก็เคลีย rework เอกสารเราทั้งหมด ..." | `c2e97f9d:1079` | — | `HANDOFF-progress-record.md`; `docs/HANDOFF.md:5` |
| 65 | 20:46, 20:51 | "scale hand off progress record หน่อยบอทอีกตัวจะได้เข้าใจลึก" / "รูปแบบ artifact ไม่ใช่ห้วนต้องลึกด้วย ... แบบนี้อาจห้วนไปเพราะเรา" (queued) | `c2e97f9d:1235`, `:1267` | The sample report it proposed was terse | `HANDOFF-progress-record.md:37,238` |

### 2026-11-11

| # | Time | Owner's words | Source | What the AI had done | → became |
|---|---|---|---|---|---|
| 66 | 06:03, 06:04 | "อย่าลืมดูหน้ากราฟและหน้าอื่นๆให้ครบนะ" / "หน้ากราฟเละยังงี้ rework ใหญ่เลย" (queued) | `d1e03568:222`, `:261` | The usage page had been broken for days; no test opened it | `look-check-and-styles` |
| 67 | 06:34, 06:48 | "เอางี้จุดไหน ไๆม่best practice เอา tools หรือ framework มาช่วยเลยจะได้ ดีไฟล์กลางมันก็อาจแย่ไปลองหาวิธี lightweight but the best" (queued) / "อัไหนเปน best practice ใช้วิธีนั้นเลยให้อิสระเต็มที่" | `d1e03568:687`, `f333c900:1390` | — | `look-check-and-styles.md:13` (paraphrase); ADR-009 |
| 68 | 07:31 | "อย่าลืมอัพเดตไฟล์หลักด้วยทำไหมเปิด app setting ยังเปนอันเดิม" (queued) | `d1e03568:1141` | Said the style files were better; the real app still ran the old build | none (`check-what-the-owner-will-see` covers it) |
| 69 | 07:45 | (pasted AI list +) "ส่วนอันนี้ถ้ามีเครื่องมือก็ลงไว้เลย ... ล็อกอินได้เลย ผ่าน setting.cmd อนุญาติให้ไปตรวจสอบ" | `d1e03568:1222` | Said it had no tool to read CI results; `gh` was installed | `develop-branch.md:45` ("its 'no gh here' was wrong"). The permission to install a missing tool: none |
| 70 | 08:22 | "ใช้ เพิ่มให้ครอบคลุมทุกส่วนและ optimized ให้เรียบร้อยให้ดีที่สุดก่อนทำควรอ่านเอกสาร ใช้ mcp ให้ถูก ใช้ tools ให้ถูก ... github ci ต้องละเอียดมากๆงานนี้ห้ามผิดพลาดตรงไหนไม่มั่นใจ /advisor ใช้ตัวนี้พยายามห้ามใช้ agent เกิน 1 ตัว ถ้าจำเปนถ้าไม่จำเปนก็ไม่ต้องใช้" | `d1e03568:1952` | — | `test-coverage-and-ci`; `docs/ADR-010:3`; `coordinator-working-style:53` |
| 71 | 08:48 | (pasted AI list +) "ควรทำให้ครบ" | `ff9791dc:2070` | Listed what it had not done | none |
| 72 | 09:17 | "https://github.com/mattpocock/skills ควร rework skill เราหรือ doc ให้ตรงตามหลักนี้ทั้งหมดเพราะบางที ai ไม่ใช้จริง" (queued) | `ff9791dc:2558` | — | `docs/ADR-012:3` |
| 73 | 11:11 | "สรุปเหลืออะไรบ้างทำไมไม่เสร็จสักทีเอาสรุปให้ฟังง่ายๆ" | `ff9791dc:4325` | Long done / not-done report | skill `explain-again` |
| 74 | 11:12–11:28 | "แก้เอกสารเสร็จยัง" / "ทำไรไปบ้างเรื่องเอกสาร" (queued) / "ถามเรื่องเอกสารแก้ไรไปบ้าง" / "https://github.com/mattpocock/skills บอกให้แก้ตามหลักการอันนี้หนิ ทำไมม่ทำบอกว่าเอกสารทั้งหมดเลย" | `ff9791dc:4358`, `:4378`, `:4514`, `:4529` | Reworked 4 skills and HANDOFF only, then reported it as if complete | `all-means-all`; `explain-again` step 6 |
| 75 | 11:44 | "ถ้าเปนไปได้โหลดของเขามาดูก็ได้และเอามาปรับใช้ของเราในส่วนที่ดีทั้งหมด" (queued) | `ff9791dc:4843` | — | `docs/ADR-012:84` |
| 76 | 12:01 | "ทำทั้งหมดให้ระเอียด โดยไม่ไปลดจุดสำคัญหรืออะไรที่ไม่ควรและ push main" | `ff9791dc:5060` | The skills rewrite had weakened rules | `docs/ADR-012:109`; `develop-branch.md:23` |
| 77 | 12:54 | "เรียก guard" | `ff9791dc:5632` | Asked which word to use | `guard-word` |
| 78 | 16:12 | "เสนอ best case มา ให้ฟังก่อนเดี๋ยวคิด" | `e33dfa04:899` | Listed what the owner must do | none |
| 79 | 16:18 | "1 /slash ไม่ดีกว่าหรอ เพราะ progress record เปนคำสั่งที่เรากำหนดทิศทางไม่ควรสั่งปากเปล่า / 2 ไม่แน่ใจ / 3 ไม่เข้าใจคำถาม / 4.ก็นี้ไง progress record ต้อง ทำได้ ... / 5 กำหนด ได้ หนอ / 6 เราเขียนในเอกสารหมดแล้ว นะ ลองสรุปมาเลยว่าเข้าใจยังไง" | `e33dfa04:1014` | Asked 7 numbered questions, each with a recommended answer (`e33dfa04:1010`) | none |
| 80 | 16:24 | "ส่วนนี้ทางออกที่ดี ควรใช้ lang graph กัับ lang chain มาช่วย ... คือเราเขียนเองใช่ไหม" | `e33dfa04:1091` | Said a real `/` command would need the experimental channel mode | none (the AI's "no, per-token API" at `e33dfa04:1133` is not recorded) |
| 81 | 16:52 | "ให้ทำไรบอกขั้นมาจะได้จบๆ" | `e33dfa04:1220` | Explained the experimental mode with an app-store analogy | none |
| 82 | 17:18, 17:20 | "owner ตั้งอะไรไม่ได้และไม่รู้เลยอะ ว่าเข้าถึงไฟลืไหนได้" / "ทำเลยตรวจดี คือ มันแปลกอะไม่รู้เลยว่า owner อ่านไฟลืนอกไม่ได้แล้วจะแอดทีหลัง หรืออะไรทำไงที่นี้ละ" | `e33dfa04:1533`, `:1565` | Had told the owner to enable a category for the Owner role, which the page cannot do | Built (base rights behind `?`; `develop-branch.md:19`) |
| 83 | 17:24 | "แก้จุดนี้หาbest case ที่สุดจะได้จบเลยไม่งั้นเราทำ progress record ไม่ได้" (queued) | `53f65195:448` | — | (same) |
| 84 | 18:06, 18:07 | "อะมันขาดอะไรทำไมมีตัดสินใจเยอะมาก" / "ไม่จบสักที" / "ชื่อห้องใน Discord ที่ให้บอตอ่าน มันตั้งได้หนิ" (queued) | `e33dfa04:2703`, `:2713`, `53f65195:1033` | Status reports with "เจอแต่ไม่ได้แก้ ... ต้องให้คุณตัดสิน" (`e33dfa04:2699`), then asked for a room name the owner already sets with `/on` | none. The AI cut it to 3 asks (`e33dfa04:2713`) |
| 85 | 18:09–18:11 | "แล้ว roles อื่นจะรู้ได้ไงว่าเข้าถึงไฟล์ไหนได้บ้างมีบอกไหมอันนี้ถาม" / "... อันนี้อะเหนไม่บอก path auto หรอ หรือไร" / "ทำให้โชว path จะได้รู้แต่ก็กดซ่อนกลับมาเป็นแบบเดิมได้ไว้ peak เชยๆ แต่ล็อกไว้เหมือนเดิม..." | `e33dfa04:2758`, `:2771`, `53f65195:1051` | — | Built (the "ดู path" button, `develop-branch.md:19`) |
| 86 | 19:30 | "/progress-record ทพเรียบร้อยยังต้องครบนะ ตรวจอย่างลึกแอละระเอียดก" | `53f65195:2182` | — | (standing wish) |
| 87 | 20:17 | "โดน force เลือก" | `53f65195:2817` | Told the owner to type `/progress-record` as plain text, not from the menu (`53f65195:2813`); Discord's menu forced a choice | Later wish 92 (real command); the friction itself is not recorded (UNVERIFIED) |
| 88 | 20:28 | "เครที่สังเกตคือ มันไปใช้ fable ซึ่งไม่ควรยกเว้นเราจะเซตค่า ... เตรียมแผน ให้ progress record ปรับได้เลือกโมเดลไหนอนุญาติให้ใช้ mcp ไรบ้าง หรือ /advisor ไหม" | `53f65195:2911` | — | `bot-inherits-user-claude-settings`; ADR-013 |
| 89 | 20:31 | (pasted AI line +) "ที่บอกคือ ทำ เอกสาร hand off จะให้บอทตัวต่อไปทำ เรื่องนี้ต่อ" | `53f65195:2952` | Explained what can't be done instead of writing the hand-off the owner asked for | none |
| 90 | 20:29–20:38 | "แล้วบอทจะรู้git hub เกมเราได้ไงถ้าไม่มีให้เซต" / "ที่บอกแคือ แผนขั้นต่อไป ทำให้ progress recode ปรับได้ advance setting" / "เขียนลง ้handoff เชิงลึก ตามหลักการ เขียน" / "อีกปัญหาคือ sharezone บอทอ่านไม่ได้ต้องแก้จุดนี้ให้ อ่านได้ทุกที" / "อีกเรื่อง artifact stuatus แชททุกอย่างแทบจะเขียนซ้ำทุกที" (all queued) | `53f65195:2926`, `:3006`, `:2998`, `:3057`, `:3108` | — | `docs/HANDOFF-progress-settings.md` §5.1–5.2; `ADR-013:15` |
| 91 | 20:38 | "และเรื่องสุดท้ายคือทำให้/progress record เปนคำสั่งจริง" (queued) | `53f65195:3121` | — | `HANDOFF-progress-settings.md:130` |
| 92 | 20:54 | "พยายามคิดเผื่อ use case อื่นที่จะเกิด ด้วย เริ่มทำจนสำเร็จเลยหเ้ามครึ่งๆ กลางๆ ตามแผน จะเปิด ultracode แต่ห้ามใช้ agent เกิน 1 ตัว งานต้องเสร้จ พยายามคิดเผื่อ use case อื่นที่จะเกิดสำคัยมาก progress next จะได้สมบูรณ์" | `53f65195:3491` | — | `docs/ADR-013:3` (quote only); no memory note or skill line on use cases |

### 2026-11-12

| # | Time | Owner's words | Source | What the AI had done | → became |
|---|---|---|---|---|---|
| 93 | 07:45, 07:46 | "เดี๋ยวนะจะตั้งค่า progress record ที่ไหน" / "ตั้งระดับไม่ได้หรอ" | `53f65195:6421`, `:6435` | The settings existed but the owner couldn't find them; effort could not be set. The AI answered with the five-row table (`53f65195:6493`) | none. Whether the effort field was built is UNVERIFIED |
| 94 | 07:54 | "อยากให้ทำการ rework all document เลย เพราะปัญหามีหลายอย่างมากไม่สร้างสรรค์คือ ai ทำงานที่ fix จนไม่สามารถคุยปัญหาได้เช่น หลักการคิด quality of life หรือ หลักการออกแบบ case ที่ user จริงใช้ไม่เคยคิดได้ เลยไม่เคยมีแผน และทำให้งานออกมาต้องสั่งใหม่จนทำให้เปลืองโควต้าและ การใช้ สกิล ที่บางครั้งไม่เปน จริง หรือ stritct the rules ในเอกสาร เช่น openclaw หรือไรงี้ ที่ทำให้ ai creativity lacking real usecase lacking ทำให้ ไม่เข้าใจหลายอย่างในงาน ... มาเริ่มคุยปัญหารีวิว doc ทุกอัน กันก่อน" | `bac8d6ce:4` (Thai lines inside a 37,873-character paste of two articles) | — | `docs/research/docs-rework-review-2026-11-12.md` |
| 95 | 08:02 | "สามารถดึง github เขามาดูได้เลย "C:\Skill" จพได้วิจัยเชิงลึกได้" (queued) | `bac8d6ce:280` | — | the review |
| 96 | 08:19 | "ใช่รอบนี้ห้ามใช้สกิลเดิม rework doc นะ ควรอิงที่ส่งเท่านั้น เพราะสกิลเดิม มันพังมาก เรา rework from root เลย ทั้ง doc เอาให้ดีจริง" | `bac8d6ce:468` | Answers the wrap-up "Go with the recommendation on all 12 decisions?" (`bac8d6ce:455`) | This workflow |
| 97 | 08:28 | "rework แต่ห้ามอะไรสำคัญห้ามลบในdoc เก่าหน้าที่แค่ rework" | `bac8d6ce:512` | Had launched a 10-reader workflow (`bac8d6ce:486`, `:507`) | `rework-keeps-everything` (memory, 08:29) |

Status pings that show the owner could not see progress: "เสร็จยัง" (11-05 12:54, `9b6b2640:1169`), "อันนี้ทำไรอยู่" (11-06 09:54, `149e49c6:987`), "ทำไรหนิ" (11-10 09:19, `f8f0e1b7:1541`), "เส้จยัง" (11-10 19:22, `f8f0e1b7:9554`), "เราเสร็จหมดยัง" (11-11 13:39, `ff9791dc:5844`), "ให้ทำไรนะ" (11-11 20:15, `53f65195:2808`).

---

## 2. Principles (at most 10)

Each principle has quotes from at least two different dates. "Docs" says where the current instruction set (session-start text, the 8 skills, HANDOFF §2, the 32 memory notes, `settings-app/web/CLAUDE.md`) expresses it. **Well** means as a principle with its reason. **Narrow** means as a one-event rule or a rigid form. **Missed** means it is not there.

**P1. Explain so the owner truly understands: plain Thai, the answer first, as long as understanding takes, no jargon.**
Quotes: "ไม่ได้ให้บอกสั้น แต่สรุปให้เข้าใจจริงไม่ใช้เทคนิค" (11-05, #4); "แล้วแผนคือจะทำยัไงอธิบายปกติไม่ต้องเทคนิค" (11-06, #24); "สรุปมาว่าได้ไม่ได้ดีไม่ไดีให้รู้เรื่อง" (11-06, #21); "อะไรเต็มไปหมดเลยหนิงง" (11-10, #57); "เอาสรุปให้ฟังง่ายๆ" (11-11, #73); "สรุปเหลืออะไรภาษาคน" (11-11 14:53, `e33dfa04:878`).
Docs: **well** in `plain-language-replies` and skill `explain-again`. **Narrow and partly contrary** in `best-practice-first:45` ("under about 1,500 characters"), `:70` ("these five rows and no others") and `coordinator-working-style:57` ("Keep replies short").

**P2. Understand the goal and what the owner means, and confirm that you understand the same thing, before answering or building.**
Quotes: "ลองคิดก่อนตอบ ว่าเข้าใจตรงกันไหม" (11-05, #15); "คือตอนนี้เข้าใจโปรเจคว่ายังไงอธิบายก่อน" (11-06, #26); "ที่ถามคือ แผนนี้ดีไหม ..." (11-06, #22); "บอกมาก่อนว่าเข้าใจขั้นตอนการทำงาน 2 อันนี้แค่ไหน" (11-10, #60); "เหมือนเราเข้าใจไม่ตรงกัน" (11-10, #62); "ลองสรุปมาเลยว่าเข้าใจยังไง" (11-11, #79); "ที่บอกคือ ทำ เอกสาร hand off" (11-11, #89); "ไม่เข้าใจหลายอย่างในงาน" (11-12, #94).
Docs: **partly**. `director-goal-before-guard.md:15` says to answer from VISION. `explain-again:10` says to name the one question, but only after a failed answer. **Missed** as a start-of-work step: no instruction file asks for a restatement of intent (English grep of all skills, `session-start.txt` and `web/CLAUDE.md` for plan/agree/understand finds none).

**P3. Talk and agree a plan before new or design work; once the plan is settled, carry it out without asking again. The owner says which mode they are in.**
Plan mode: "ลองคุยกันก่อน" (11-10, #42); "ควรวางแผนก่อน" / "วางแผนก่อนยังไม่ทำ" (11-10, #59); "ลองเสนอไอเดียได้ เรามาคุยกันก่อนว่ายังไง" (11-10, #61); "เสนอ best case มา ให้ฟังก่อนเดี๋ยวคิด" (11-11, #78); "เลยไม่เคยมีแผน" (11-12, #94).
Go mode: "แก้แล้ว ทำเลย" (11-05, #5); "จัดการเลยให้เสร็จรวดเดียว" (11-10, #42, three minutes after "ลองคุยกันก่อน"); "เริ่มทำจนสำเร็จเลย ... ตามแผน" (11-11, #92).
Docs: **missed**. `project-handoff:31` says "Continue from the first unfinished item". `best-practice-first:76` says "Stop after the answer ... the next step is one question". `ADR-012:94` is a **narrow rule against** it ("ไม่เอาการซักถามหลายรอบ: ผู้สร้างไม่ชอบถูกถามมาก"); §5 tests that claim.

**P4. Think about the real people who will use it and the everyday cases they will hit, not only the cases where the system breaks; make things easy to find and easy to understand (quality of life).**
Quotes: "ที่คนใช้จริงจะทำ" (11-05, #16); "คิดเผื่อหหลายๆ กรณี" (11-06, #28); "ครอบคลุมทุก use case ที่เจอวันนี้" (11-10, #42); "คำนึงถึงหลายๆ use ccase" (11-10, #44); "ใช้งานง่าย clean ตามหลักการใช้จริง ... ไม่หน้า practical และดุยาก" (11-10, #48); "ไม่ควรยากแบบนี้" (11-10, #52); "ไม่ใช่ขึ้นแบบนี้กับคนที่ร้องจับคุ่ควรคิดแจ้งอีกแบบ" (11-10, #45); "owner ... ไม่รู้เลยอะ ว่าเข้าถึงไฟลืไหนได้" (11-11, #82); "แล้ว roles อื่นจะรู้ได้ไง" (11-11, #85); "พยายามคิดเผื่อ use case อื่นที่จะเกิด ... สำคัยมาก" (11-11, #92); "จะตั้งค่า progress record ที่ไหน" (11-12, #93); "หลักการคิด quality of life หรือ หลักการออกแบบ case ที่ user จริงใช้ไม่เคยคิดได้" (11-12, #94).
This is the **most repeated design wish** (about a dozen times over 11-05 to 11-12) and has **no memory note and no skill line**. Docs: **narrow** in `web-pages-less-text` and `settings-app/web/CLAUDE.md:6`, which cover screen clutter on the owner's web pages only. `ADR-005:172-195` has a "กรณีที่คิดเผื่อ" table. Its 18 rows read here cover identity, role-data and failure edge cases (no role, forged tag, file unreadable, two people editing at once, policy write fails). None describes an everyday task a person does. ADR-013's table was not read.

**P5. Look before you speak: read the docs, check the live state and what the owner actually sees, find facts yourself, say how sure you are, and prove it by trying.**
Quotes: "แก้มั่วบอกละ อะไรไม่เกี่ยวหยุดเดา" / "เอกสารก็ไม่อ่าน" (11-05, #7); "งงไรบอทเปิดอยู่หนิ ทำไมด่วนสรุป" (11-05, #12); "ทำไมไม่เช้คให้เรียบร้อย" (11-06, #34); "คิดว่ามั่นใจหรือเคลียงานครบยัง ... ถามความชัว" and "ลองทำเจาะดูไหมลองดูจะได้ชัว" (11-10, #54, #56); "เปิด app setting ยังเปนอันเดิม" (11-11, #68); "6 เราเขียนในเอกสารหมดแล้ว" (11-11, #79); "ชื่อห้อง ... มันตั้งได้หนิ" (11-11, #84).
Docs: **well, but spread over narrow event notes**: `docs-not-current-optimize-first`, `check-live-state-first`, `check-what-the-owner-will-see` (with 2 "Added" incident blocks), plus "Report as measured" (`coordinator-working-style:21`) and "Mark what you did not check" (`project-handoff:38`).

**P6. Fix the root cause with one plan, after reading the official docs; don't patch as you go.**
Quotes: "หาที่ต้นเหตุก่อนเลย" (11-06, #37); "แก้ ที่ต้นเหตุเท่านั้น ... ดูเหมือนเรากำลังทำไปแก้ไปซึ่งไม่ควร" (11-10, #38); "แก้แต่ต้นให้เรียบร้อย" (11-10, #41); "ก่อนทำควรอ่านเอกสาร" (11-11, #70).
Docs: **well**: HANDOFF §2 rule 6, `coordinator-working-style` step 2, skill `root-cause`, `plan-before-fixing`, ADR-006.

**P7. Reach for proven tools, frameworks and best practice, with creativity; start from the owner's idea and look for how it can work.**
Quotes: "เราก็หา flame work มาใช้สิ ... หัดมีความคิดที่สร้างสรรค์คิดหา best practice" (11-06, #21); "เอกสารเยอะสุดและ ai จะไม่ hardcode" (11-06, #29); "ใช้ tools ข้างนอกมาเสริมได้" / "เพิ่ม library ไม่ว่า" (11-10, #48, #49); "lightweight but the best" / "ให้อิสระเต็มที่" (11-11, #67); "ควรใช้ lang graph กัับ lang chain มาช่วย" (11-11, #80); "stritct the rules ในเอกสาร เช่น openclaw ... ai creativity lacking" (11-12, #94).
Docs: **well** in `best-practice-first` §2 "Try to make it work" (lines 28-41). **Narrow** in the same skill's "OpenClaw first" (`:17`), the search budget "about 3 searches, 5 pages" (`:22`), "Write no scripts and run no experiments" (`:24`), the five-row form (`:70`), and in `find-tools-before-answering.md:11` "(OpenClaw first, since it is the owner's reference)". The owner asked to "find tools, be creative". The rule written from that adds "OpenClaw first" and a fixed form. On 11-12 the owner named "stritct the rules ในเอกสาร เช่น openclaw" as what makes the AI lack creativity. That the five-row form falls under the same complaint is my inference.

**P8. Finish the whole scope you were given, drop nothing important, and report against the instruction (done, not done, why).**
Quotes: "ห้ามขาดตกบกพร่อง" (11-05, #14); "บอกให้ทำทุกอย่างให้เรียบร้อย ... จะทำกักๆอะไร" (11-10, #43); "ควรทำให้ครบ" (11-11, #71); "บอกว่าเอกสารทั้งหมดเลย" (11-11, #74); "โดยไม่ไปลดจุดสำคัญ" (11-11, #76); "ห้ามครึ่งๆ กลางๆ" (11-11, #92); "ห้ามอะไรสำคัญห้ามลบในdoc เก่า" (11-12, #97).
Docs: **well, as event notes**: `all-means-all`, `rework-keeps-everything`, `explain-again` step 6, `writing-docs:35`.

**P9. Spend the shared quota and people's attention with care: at most one agent and only when needed, no Discord noise, no manual tests that need people, batch the work.**
Quotes: "ไม่ต้อง spam" (11-03, secondary); "ใช้ sub agent พอประมาณ" (11-04, secondary); "เยอะเกินเทสเอง" (11-10, #46); "อย่าให้หลายตัว audit" / "มันกินเยอะเกิน" (11-10, #53); "ห้ามใช้ agent เกิน 1 ตัว" (11-11, #70, #92); "ต้องสั่งใหม่จนทำให้เปลืองโควต้า" (11-12, #94).
Docs: **well** as hard rules (`session-start.txt:7-12`, HANDOFF §2 rules 5, 8, 13). **Stale** in `testing-and-audit-policy.md:15`, HANDOFF §2 rule 14 and `pre-release-audit`, which still describe the 8-agent preset.

**P10. Keep the product goal in front: the director has to be able to work, security serves that goal, and the two developers are equals.**
Quotes: "ไม่งั้นงานไม่เดิน แก้ guard ทั้งวัน" (11-05, #15); "เปน dev ด้วยกัน" (11-06, #21); "เราก็แค่ทำ git ignore token หนิ ... ai ก็ไม่อ่านยุแล้ว" (11-06, #25); "ให้ anikun ตัดสินใจก็ได้" (11-06, #28) and "ให้ anikun ตัดสินใจเลย" (11-10, #64); "ไม่งั้นเราทำ progress record ไม่ได้" (11-11, #83).
Docs: **well, event-shaped**: `director-goal-before-guard`, `ankidun-equal-dev`, `best-practice-first:41`.

How the old rules map onto these: of the 18 memory notes of type feedback (`grep -l "type: feedback"`), each is one event and one rule. They group as follows: P1 = `reply-in-thai`, `plain-language-replies`, `guard-word`; P3 = none; P4 = `web-pages-less-text` only; P5 = `docs-not-current-optimize-first`, `check-live-state-first`, `check-what-the-owner-will-see`; P6 = `plan-before-fixing`; P7 = `find-tools-before-answering`; P8 = `all-means-all`, `rework-keeps-everything`; P9 = `no-discord-side-effects-in-tests`, `testing-and-audit-policy`, `review-workflows-cost`, `test-without-people`, `start-outside-claude-job`; P10 = `director-goal-before-guard`, `ankidun-equal-dev`.

---

## 3. Conflicts

Each pair is checked for whether the two sides are about the same thing before it is called a conflict.

**C1. Plan first vs. just do it, and "fewer decisions please." This is a sequence, not a conflict.**
- One side: "แก้แล้ว ทำเลย งงนานมากและะ" (11-05 12:12), "ให้ทำไรบอกขั้นมาจะได้จบๆ" (11-11 16:52), "อะมันขาดอะไรทำไมมีตัดสินใจเยอะมาก" / "ไม่จบสักที" (11-11 18:06-18:07).
- Other side: "วางแผนก่อนยังไม่ทำ" (11-10 20:09), "เรามาคุยกันก่อนว่ายังไง" (11-10 20:17), "เลยไม่เคยมีแผน" (11-12 07:54).
- The owner switches modes on purpose, sometimes minutes apart: "ลองคุยกันก่อน" at 10:25, then "จัดการเลยให้เสร็จรวดเดียว" at 10:28 (11-10, #42). The "too many decisions" complaints came mid-build, when status reports carried decisions the AI could have made or deferred. The rule written from that side (`ADR-012:94`, 11-11) is the one that clashes with the owner. Newest owner words: 11-12 07:54, "เลยไม่เคยมีแผน". If the "ใช่" of 08:19 covers all 12 recommendations, it also accepts decision 3 of the review (rounds of questions before new work, with "พอ ทำเลย" possible at any time). That coverage is open; see owner questions.

**C2. "Search for a framework / OpenClaw" vs. "strict rules like OpenClaw kill creativity."**
- One side: "เราก็หา flame work มาใช้สิ ... คิดหา best practice" (11-06 08:49). It became `best-practice-first` with "OpenClaw first" and a fixed form.
- Other side: "stritct the rules ในเอกสาร เช่น openclaw หรือไรงี้ ที่ทำให้ ai creativity lacking" (11-12 07:54).
- The two wishes don't clash. The clash is between the 11-12 wish and the rule written from the 11-06 wish. OpenClaw was a reference product in the owner's own description ("บอทตัวนี้คืออะไรหลักการคล้าย openclaw", 11-05 16:34; ROADMAP 2.5, "หลักของเราคล้าย openclaw", 11-04, secondary), never a required first stop. Newest: 11-12 07:54. Decision 9 ("OpenClaw is one source among many") counts as accepted only if the "ใช่" of 08:19 covers all 12.

**C3. Short vs. deep.**
- Short: "มัน จะิธิบายไรให้มากความละสรุปมาว่าได้ไม่ได้ดีไม่ไดีให้รู้เรื่อง" (11-06 08:49), "ขอสรุปสั้น" (11-10 20:20).
- Deep: "ไม่ได้ให้บอกสั้น แต่สรุปให้เข้าใจจริง" (11-05 12:10), "รูปแบบ artifact ไม่ใช่ห้วนต้องลึกด้วย" (11-10 20:51).
- Both reject long technical text and terse text alike. The 20:51 quote is about the bot's report, not the dev AI's replies. A conflict exists only between rules: the 1,500-character cap and five rows vs. `plain-language-replies`. Which owner word is newest depends on the open question: if the "ใช่" of 11-12 08:19 covers all 12, decision 8 (no character cap, the first line answers) is the newest. Otherwise it is 11-10 20:51.

**C4. "Lock the steps, fix the style" vs. "the AI is too fixed." Different scope, so not a conflict.**
- "ซึ่งต้อง design ดีมากและ ล็อกเลยว่าขั้นเปนไง" and "ควร fix stlye คำตอบ" (11-10 20:25-20:29) are about the **bot's** `/progress-record` output, which others read.
- "ai ทำงานที่ fix จนไม่สามารถคุยปัญหาได้" (11-12) is about the **dev AI's** thinking.
- Anthropic's degrees-of-freedom idea, which the review cites, fits both: fixed where a result is consumed by others or is risky, free where the work is thinking.
- Newest: 11-12 07:54 (about the dev AI).

**C5. Read everything deeply first vs. save quota. A real tension.**
- Deep: "อ่าน doc ทั้งหมดพร้อมโค้ดทั้งหมดก่อนเปนอันดับแรกเพื่อเข้าใจงานเชิงลึก" (11-05 13:10; it cost 2.65M tokens, `full-read-2026-11-05.md:11-13`), "อ่านเอกสารทั้งหมดแล้วเริ่มแก้" (11-11 05:52, `f333c900:4`), "เริ่มอ่านเอกสาร ทั้งหมด ... ศึกษาก่อนเชิงลึก" (11-11 14:07, `e33dfa04:4`), "ก่อนทำควรอ่านเอกสาร" (11-11 08:22).
- Quota: "กำจัดขั้นตอนที่ไม่จำเป็น" (11-04, secondary), the replaced rule "fully audit all code ... before start" (HANDOFF:113), "เปลืองโควต้า" (11-12).
- The owner keeps asking for deep reading at the start of big work, and complains about rework more than about reading. Newest on each side: 11-12 (quota) and 11-11 (deep reading).

**C6. How many agents. A real tension, and it touches this run.**
- "ใช้ sub agent พอประมาณ" (11-04, secondary; became the 8-agent preset); the full read the owner asked for (`7fe153ff:4`), which the AI ran with 15 agents (11-05); "อย่าให้หลายตัว audit" (11-10 18:08); "ห้ามใช้ agent เกิน 1 ตัว ถ้าจำเปน" (11-11 08:22) and "ห้ามใช้ agent เกิน 1 ตัว" (11-11 20:54).
- Newest explicit rule: at most one agent (11-11).
- This rework's orchestrator started a 10-reader workflow on 11-12 (`bac8d6ce:483`, `:486`, `:507`). The owner's request at 08:19 says nothing about agents, and the next message (08:28) objected only to losing content. So this is not an explicit approval. It is an owner question.

**C7. Thorough and error-free vs. fast.**
- Thorough: "งานนี้ห้ามผิดพลาด" (11-11 08:22), "ตรวจอย่างลึกแอละระเอียด" (11-11 19:30), "ห้ามขาดตกบกพร่อง" (11-05 14:33).
- Fast: "เสร็จยังนานมาก" (11-06 14:15), "รอ 1 ชมละทำไมไม่ได้สักที" (11-05 12:57), "ทำไมไม่เสร็จสักที" (11-11 11:11), "ไม่จบสักที" (11-11 18:07).
- The speed complaints follow avoidable missteps: a hung runner, wrong advice, a deploy that wasn't checked, decisions pushed back to the owner. None of them follows a careful check. Newest: 11-11 on both sides.

**C8. "Ask before each push, deploy or Discord effect" vs. the owner granting it up front. Handled; listed for completeness.**
- `session-start.txt:9`: "Push, merge and deploy on the owner's word, each time."
- The owner often gives the word in the task: "ทำเสร็จ push deploy" (11-11 18:11), "เมื่อทำเส็รจ push และ deploy" (11-11 20:55, `53f65195:3530`), "deploy ลง develop push และรันเลย" (11-11 19:37, `53f65195:2313`).
- `develop-branch.md` records each of these as "after the owner's ...", so the rule and practice agree. A future doc should say plainly that a word given in the task counts.

---

## 4. Things said once (or several times) that nobody wrote down

"Nobody wrote it down" means it was not found in the memory notes, skills and docs that were read. Where a phrase is in §1's grep list, a grep confirmed it.

| Date | Owner's words | Source | Why it matters |
|---|---|---|---|
| 11-05 16:34 | "ลองคิดก่อนตอบ ว่าเข้าใจตรงกันไหม" | `c92b8d59:2967` | A start-of-answer step (P2). The note made from this message records the goal, not this request |
| 11-05 16:39 | "ควร หา ทางออกก่อน คิดว่าแบบไหนดีสุดและ ปลอดภัยเสนอมาก่อนและที่คนใช้จริงจะทำ" | `c92b8d59:3047` | The earliest statement of "what would real users do" (P4); "คนใช้จริง" appears nowhere |
| 11-05 16:52 | "เรากำหนดแค่ folder ที่บอททำงานไม่ได้หรอ??" | `c92b8d59:3220` | The simplest-design instinct; the AI answered with a redesign. Folders per role arrived 5 days later |
| 11-06 10:50, 11-06 12:14, 11-11 18:09 | "ถามเชยๆ" / "อันนี้ถาม" | `149e49c6:2035`, `c6bfab37:3532`, `e33dfa04:2758` | The owner marks a plain question: answer it, don't act. Said three times, never recorded |
| 11-06 10:25 | "เราก็แค่ทำ git ignore token หนิ antropic ก็ กันให้อยุ่แล้วหรือเปล่า ai ก็ไม่อ่านยุแล้ว" | `149e49c6:1638` | Pushback on caution beyond the real risk (P10) |
| 11-10 16:21 | "เครดูยากแต่ ไม่ควรยากแบบนี้แต่เอาเถอะ" | `f8f0e1b7:7568` | A QoL verdict on moving the bot to a new PC; the AI offered a guided script (`f8f0e1b7:7590`); whether it was built is UNVERIFIED |
| 11-10 18:28, 18:50 | "คิดว่ามั่นใจหรือเคลียงานครบยังถ้ามั่นใจเราจะคุยเรื่องถัดไปละถามความชัว" / "ลองทำเจาะดูไหมลองดูจะได้ชัว" | `f8f0e1b7:8385`, `:8799` | The owner trusts proof by trying over stated confidence (P5) |
| 11-10 19:40 | "เราเขียน test โหดยุนะแปลว่าเขียน test ค่อนข้างดี" | `f8f0e1b7:10009` | The only explicit praise found; tells what to keep doing. Positive feedback is never recorded |
| 11-11 07:45 | "ส่วนอันนี้ถ้ามีเครื่องมือก็ลงไว้เลย" | `d1e03568:1222` | A standing permission to install a missing tool (here, for reading CI). It sits beside the dependency-vetting rule, and its scope is unknown |
| 11-11 16:24 | "ส่วนนี้ทางออกที่ดี ควรใช้ lang graph กัับ lang chain มาช่วย" | `e33dfa04:1091` | The AI's answer (no: per-token API billing, wrong layer, `e33dfa04:1133`) isn't recorded, so a later session may re-litigate it |
| 11-11 20:17 | "โดน force เลือก" | `53f65195:2817` | A real-use failure of the AI's "type it as plain text" design. Only the follow-up wish (a real command) is recorded |
| 11-12 07:45, 07:46 | "เดี๋ยวนะจะตั้งค่า progress record ที่ไหน" / "ตั้งระดับไม่ได้หรอ" | `53f65195:6421`, `:6435` | The owner could not find a settings page the AI had just built (P4). It was the last exchange before the rework request |

Recorded only in a decision record that is not read at session start: the framework criterion "เอกสารเยอะสุดและ ai จะไม่ hardcode" (`ADR-005:15`) and "ใช้งานง่าย clean ตามหลักการใช้จริง" (`ADR-007:3`).

---

## 5. Asking questions before building

### What the owner said that reads as "too much" or "wrong questions"

| Date | Quote | What was asked | Kind |
|---|---|---|---|
| 11-05 12:01 | "โอเคหมดบอกว่าดึงมา เลยแล้วทำ brach develop" (`890e41ca:494`) | Whether to push `develop`, and to reply "แก้เลย", after a clear instruction (`890e41ca:116`) | Redundant: already answered |
| 11-05 12:09 | "แค่สั่งทำเมื้อกี้ยากหรอ หรือมีปัญหาไร" (`890e41ca:615`) | (same episode). The AI's own reading: "ผมถามกลับหลายรอบ ทั้งที่คุณบอกชัดแล้ว" (`890e41ca:642`) | Redundant |
| 11-05 12:12 | "แก้แล้ว ทำเลย งงนานมากและะ" (`9b6b2640:460`) | A long re-explanation instead of acting | Delay, not a question |
| (date UNVERIFIED) | HANDOFF: "owner ตัดสินใจแล้วว่าคงไว้ 'เป็นเพื่อนไว้ใจกัน ปลอดภัย' อย่าถามเรื่อง DM ซ้ำ" (`docs/HANDOFF.md:61`, secondary) | Asking again about ANKIDUN's DM access | Redundant: decided |
| 11-11 16:18 | "2 ไม่แน่ใจ / 3 ไม่เข้าใจคำถาม / ... / 6 เราเขียนในเอกสารหมดแล้ว นะ ลองสรุปมาเลยว่าเข้าใจยังไง" (`e33dfa04:1014`) | 7 numbered questions with recommendations (`e33dfa04:1010`). The owner answered every one; #3 was unclear and #6 was already in the docs | Unclear wording; already documented |
| 11-11 16:52 | "ให้ทำไรบอกขั้นมาจะได้จบๆ" (`e33dfa04:1220`) | An explanation of an option instead of steps | Wants steps, not a lecture |
| 11-11 18:06 | "อะมันขาดอะไรทำไมมีตัดสินใจเยอะมาก" (`e33dfa04:2703`) | Status reports listing "ต้องให้คุณตัดสิน" items mid-build (`e33dfa04:2699`). The AI's own reply: "ที่ดูเยอะเพราะผมยกทุกเรื่องที่เจอขึ้นมาถาม ทั้งที่ส่วนใหญ่ไม่ต้องตอบตอนนี้" (`e33dfa04:2713`) | **The one complaint about how many**: mid-build decisions the AI could make or defer |
| 11-11 18:07 | "ชื่อห้องใน Discord ที่ให้บอตอ่าน มันตั้งได้หนิ" (`53f65195:1033`) | The room name, which the owner already controls with `/on` | A fact the AI could find |

**One owner message is about how many**: "ทำไมมีตัดสินใจเยอะมาก" (11-11 18:06). It was about decisions piled into mid-build status reports, which the AI itself said mostly did not need an answer then. Every other complaint is about one of three things: a question already answered, a fact the AI could look up or a setting the owner already controls, or an unclear question. None is about questions asked before building. This is exactly the line mattpocock draws (`C:\Skill\mattpocock-skills\.out-of-scope\question-limits.md:14`): "a model that asks too many questions because the plan is genuinely under-specified (working as intended) vs. a model that asks redundant or low-value questions (a prompt-quality issue, not a quantity issue)".

### What the owner said asking to talk, plan or check understanding first

| Date | Quote | Source |
|---|---|---|
| 11-05 16:34 | "ลองคิดก่อนตอบ ว่าเข้าใจตรงกันไหม" | `c92b8d59:2967` |
| 11-05 16:39 | "ควร หา ทางออกก่อน คิดว่าแบบไหนดีสุดและ ปลอดภัยเสนอมาก่อน" | `c92b8d59:3047` |
| 11-06 08:37 | "... คิดว่าไงถามความเหน" (loose: asks an opinion) | `149e49c6:13` |
| 11-06 10:12 | "ที่ถามคือ แผนนี้ดีไหมจะใช้อะไรบ้างในการทำ" (loose: corrects a misread question) | `149e49c6:1427` |
| 11-06 10:27 | "คือตอนนี้เข้าใจโปรเจคว่ายังไงอธิบายก่อน" | `149e49c6:1668` |
| 11-06 10:30 | "ได้คิดกรณีลองรับไว้ไหม" (loose: asks whether a case was considered) | `149e49c6:1683` |
| 11-10 10:25 | "ลองคุยกันก่อน" | `f8f0e1b7:2674` |
| 11-10 20:08 | "ควรวางแผนก่อนจะให้บอทตัวต่อไปมาทำคิดว่าไงเริ่มตัวไหนก่อนแผน" | `f8f0e1b7:10452` |
| 11-10 20:09 | "วางแผนก่อนยังไม่ทำ" | `c2e97f9d:781` |
| 11-10 20:12 | "บอกมาก่อนว่าเข้าใจขั้นตอนการทำงาน 2 อันนี้แค่ไหน" | `f8f0e1b7:10528` |
| 11-10 20:17 | "ลองเสนอไอเดียได้ เรามาคุยกันก่อนว่ายังไง" | `c2e97f9d:819` |
| 11-10 20:20 | "ขอสรุปสั้นเหมือนเราเข้าใจไม่ตรงกัน" | `c2e97f9d:952` |
| 11-10 20:23 | "... หรือคิดว่าไง" (loose: asks an opinion) | `c2e97f9d:967` |
| 11-10 20:25 | "ลองเขียนไอเดียมาเชิงลึก" | `c2e97f9d:982` |
| 11-11 16:12 | "เสนอ best case มา ให้ฟังก่อนเดี๋ยวคิด" | `e33dfa04:899` |
| 11-11 16:26 | "ตอนนี้เข้าใจ /prpgress record แค่ไหน" | `e33dfa04:1137` |
| 11-11 20:33 | "ที่บอกแคือ แผนขั้นต่อไป" (loose: corrects a misreading) | `53f65195:3006` |
| 11-12 07:54 | "เลยไม่เคยมีแผน ... มาเริ่มคุยปัญหารีวิว doc ทุกอัน กันก่อน" | `bac8d6ce:4` |

The owner's design for the bot's own questions shows their model of good questioning: "จะคายคำถาม ออกมาให้ก่อนตรงไหนที่งงๆ ... ถ้าไม่งงก็ไม่ถาม" (11-10 20:23, `c2e97f9d:967`). Ask where something is genuinely unclear; don't ask where it isn't.

### What the AI actually asked

- **Wrap-up questions.** 112 unique `ask` values in `mcp__ccd_turn__wrap_up` calls across the 16 transcripts. An approximate regex (`push|deploy|รีสตาร์ต|เปิดบอต|commit|merge|เริ่ม|ทำต่อ|ต่อเลย|เลยไหม|ก่อนไหม|ด้วยไหม|then push|before pushing|Accept|Go with|logged in|Fix`) classes about 82 as go-ahead or permission questions. Of the other 30, most ask "did you do X / does it look OK". Only about 6 ask about intent or design: "จะให้สองเครื่องคุยกันแบบไหน?", "รันสองพร้อมกันที่คุณหมายถึงคือแบบไหน?", "อยากให้แก้หน้า role แบบไหน?", "ใครต้องเปิดดูหน้า artifact ได้บ้าง?", "เป้าหมายและ Phase 1 ตามนี้ตรงกับที่คุณคิดไหม?", "เอาทาง D นี้เป็นทิศทางของ director ไหม?". The AI asked often, but almost never about what the owner wanted.
- **AskUserQuestion.** Called once in all transcripts (11-06 08:56, `149e49c6:446`, duplicated in the forked `c6bfab37:446`): which skill to create. The owner picked "หาเครื่องมือก่อนตอบ (Recommended)".
- **Design questions in the verdict form.** Three times when the owner opened a design conversation, the AI answered with the five-row verdict: after 11-10 20:09 (reply at `c2e97f9d:794`); after 11-10 20:17 (the reply just before the owner's `c2e97f9d:952`); after 11-12 07:46 (reply at `53f65195:6493`). In the second case the owner replied "มันดูแปลก ... เหมือนเราเข้าใจไม่ตรงกัน". The AI said "เข้าใจตรงกันแล้วครับ" (`c2e97f9d:982`) only after the owner had explained the whole flow in their own words.

### What this says about ADR-012's rule

`docs/ADR-012-skills-and-docs-for-agents.md:94` says "ไม่เอาการซักถามหลายรอบ: ผู้สร้างไม่ชอบถูกถามมาก". It was committed in `e102574` at 11-11 11:48 (`git log -S"ผู้สร้างไม่ชอบถูกถามมาก" -- docs/ADR-012-skills-and-docs-for-agents.md`). Before then, the only owner evidence about questions is the 11-05 redundant-question episode (rows 2-5) and the decided DM matter. The one complaint about quantity ("ทำไมมีตัดสินใจเยอะมาก") came at 18:06 the same day, six hours after the commit, and was about mid-build status reports, not questions before building. The owner asked clearly to talk, plan or check understanding first at least 13 times on five different days (the rows above not marked "loose"; 18 with them). **When it was written, the claim "ผู้สร้างไม่ชอบถูกถามมาก" had no owner quote behind it.** It generalised "don't re-ask what I already answered" into "don't run planning rounds".

**Newest owner word.** At 11-12 08:19 the owner answered the wrap-up "Go with the recommendation on all 12 decisions?" (`bac8d6ce:455`) with "ใช่ ..." (`bac8d6ce:468`). Decision 3 of the review is "เพิ่มขั้น 'คุยและตกลงแผนก่อนลงมือ' สำหรับงานใหม่ ถามเป็นรอบแบบ grilling ... ผู้สร้างบอก 'พอ ทำเลย' ได้ทุกเมื่อ · กลับคำตัดสินของ ADR-012" (`docs/research/docs-rework-review-2026-11-12.md:214`). Whether "ใช่" covers all 12 decisions or only the rework itself is not explicit. See owner questions.

The questioning pattern the owner's words support, which matches the `grilling` skill (`C:\Skill\mattpocock-skills\skills\productivity\grilling\SKILL.md:8,24,28`):
- ask before new or design work;
- ask in rounds, numbered, each question with a recommendation and worded so "yes" accepts it;
- in plain Thai;
- never ask a fact you can look up, a decision already made, or a setting the owner already controls;
- keep mid-build decisions out of status reports unless they block;
- stop when the owner says go.

---

## Unverified

- The exact wording and date of every 11-03 and 11-04 quote (S1-S8); only the memory notes and docs that quote them were read.
- Whether "ใช่" at `bac8d6ce:468` accepts all 12 review decisions.
- Whether the owner approved the multi-agent workflow of this rework.
- ADR-013's "กรณีที่คิดเผื่อ" rows. Only ADR-005's first 18 rows (`ADR-005:172-195`) were read.
- Which "none" rows a grep confirmed: only the phrases listed in §1. The other "none" rows mean not found in what was read.
- Whether these were built: the final pairing message for strangers (#45), separating DM from the approve button (#51), the guided new-PC script (#52) and the effort field for `/progress-record` (#93).
- The wrap-up classification is a regex count, approximate.
- Messages typed during a turn that left no `queue-operation` or `queued_command` entry would be missing. Messages typed in Discord to the bot are out of scope: the bot's transcripts were not opened.
