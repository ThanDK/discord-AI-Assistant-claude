# People and real use cases: the fact base (2026-11-12)

Reader report for the docs rework. It answers one question: who really uses this system, and what do they use it for? Everything here is a claim with its source. Each line is marked **EVIDENCED** (primary source given), **INFERRED** (my reading) or **UNVERIFIED**.

Times from session transcripts are UTC (`Z`). Thai time (ICT) is UTC+7, so a message at 22:52Z falls on the next calendar day in Thailand. Repo docs use ICT.

## Coverage and method

- **Configuration read:** `bot.config.json`, `bot/roles.json`, `bot/.claude/progress-settings.json`, a summary of the plugin's `~/.claude/channels/discord/access.json` (keys, ids and counts only; command below), `settings-app/lib/{store,rooms,slash,pairing,people}.ts` (the parts that decide who can reach the bot), and `server.ts:141`.
- **Live state, read-only:** `discord-bot.ps1 state` and `discord-bot.ps1 funnel-status`.
- **Team activity:** `bot/repos/memory` (3 commits; `notes/` written by the bot in round 1). All of it was read as data.
- **Docs:** read in full: `VISION.md`, `HANDOFF-progress-record.md`, `research/bot-persona.md`, `gaps/ui.md`, `ANKIDUN.md`. Read in part: `ADR-007-ui-rework.md` (lines 1–60 plus a grep), `HANDOFF.md` (lines 1–80), `HANDOFF-progress-settings.md` (lines 1–80 plus a grep), `ROADMAP.md` (lines 48–69), and the "กรณีที่คิดเผื่อ" tables of `ADR-005` (172–208) and `ADR-013` (54–80). Six auto-memory notes under `C:\Users\potat\.claude\projects\C--Discord-Project\memory\` were also read.
- **Owner's own words:** I read every human-typed message in the 16 `*.jsonl` files directly under `C:\Users\potat\.claude\projects\C--Discord-Project\` (2026-11-05 to 2026-11-12). That is 224 unique typed messages, plus 63 more typed while the AI was busy (Claude Code stores those as `queued_command` / `queue-operation` lines). Messages that only paste AI or UI text back were checked, and I quote only the owner's own part of them. One multiple-choice answer was found in a format I could parse.
- **Limits of this coverage:**
  - All transcripts come from the creator's PC. **ANKIDUN has no first-hand voice here.** Everything about him comes from docs.
  - The transcripts start on 2026-11-05. Owner quotes dated 2026-11-04 exist only as copies in the docs (for example `VISION.md:5,19`).
  - Not searched: the sibling folders `C--Discord-Project--claude-worktrees-optimize-tools-setup-00d2ce` and `C--Discord-Project-bot-data-*` (dry runs), as well as `logs/`, `.local/`, and the bot's own transcripts (`C--Discord-Project-bot`), which were off limits.
  - Images in owner messages (screenshots) were not viewed.
- **Transcript file legend.** Quotes cite the first 8 characters of the file name. All files are directly under `C:\Users\potat\.claude\projects\C--Discord-Project\`. A message can appear in several files, because a forked session copies its parent's history; the earliest file is cited.

  | Prefix | Full file name |
  |---|---|
  | `e2b8b91e` | `e2b8b91e-f7a2-4cb8-9bbf-7aec810f65c5.jsonl` (no typed messages) |
  | `890e41ca` | `890e41ca-f086-4259-b4d7-08bf884886fc.jsonl` |
  | `9b6b2640` | `9b6b2640-8144-47a8-9835-5d348e36980f.jsonl` |
  | `7fe153ff` | `7fe153ff-a1d9-4248-856c-36b19877cb8b.jsonl` |
  | `c92b8d59` | `c92b8d59-5d6f-408d-a738-753915a58c8e.jsonl` |
  | `3a7fbc8b` | `3a7fbc8b-41b5-45d1-8609-dd14cb241c52.jsonl` |
  | `149e49c6` | `149e49c6-9665-478c-ba66-103851bf7087.jsonl` |
  | `c6bfab37` | `c6bfab37-ec29-469e-80ff-340b9186cb21.jsonl` |
  | `f8f0e1b7` | `f8f0e1b7-a6ee-4bdc-adb7-97978349fee6.jsonl` |
  | `c2e97f9d` | `c2e97f9d-8762-43bc-a3b9-51ce8f4e6d29.jsonl` |
  | `f333c900` | `f333c900-51dd-40b3-9875-a19c6ab46e80.jsonl` |
  | `d1e03568` | `d1e03568-0c88-4d9d-ba94-7c0de1839b73.jsonl` |
  | `ff9791dc` | `ff9791dc-e7e3-4351-8e5c-16722787033c.jsonl` |
  | `e33dfa04` | `e33dfa04-4ece-433f-873c-47a5168cc7fb.jsonl` |
  | `53f65195` | `53f65195-28ab-4d8c-8f66-3ef53fd5459a.jsonl` |
  | `bac8d6ce` | `bac8d6ce-66f2-4331-8bf2-834afd45711c.jsonl` (the 2026-11-12 rework session) |

- **Scratch files I created** (beyond this report, to extract messages): `C:\Users\potat\AppData\Local\Temp\claude\8ed7e052097e4c24\bac8d6ce-66f2-4331-8bf2-834afd45711c\scratchpad\` holding `extract.js`, `extract2.js`, `usermsgs.jsonl`, `uniq.jsonl`, `queued.jsonl`, `queued-human.jsonl` and `all-human.jsonl`. The `.jsonl` files hold the creator's typed message text. They are in the session scratchpad and nothing in the repo points to them.

## Headline findings

1. **Exactly two people can be heard by the bot today, and only they can open the settings page.** EVIDENCED: see section 0.
2. **In the one room the bot has read, the team has barely talked.**
   - EVIDENCED: round 1 read room `1269292307157356633`, the only room any round has read. It found 38 messages from 2026-06-25 to 2026-11-11 (`bot/repos/memory/notes/progress/log/2026-11-11-0001.md:3-4`). Those are dates typed without context, bot tests and greetings, a request to delete chat, and one `.md` attachment (same file, lines 42, 45–47).
   - Not covered: room `…629` was never read, other rooms in the server are unknown, and `/clear` exists, so 38 may not be the room's whole history.
   - Second-hand: the team shares work in a forum room, `share-zone` (character art, "cards", backgrounds, documents, a GitHub link), which the bot cannot read. This is an AI's account of the creator's screenshot (`docs/HANDOFF-progress-settings.md:25,41`).
   - INFERRED: the team's work talk happens in `share-zone` or outside the rooms the bot sees.
3. **No document names any person besides the two owners and one test account.**
   - The owners never describe the other members, their roles or their day in 8 days of transcripts.
   - They name kinds of reader only: "coder non coder" (2026-11-10T13:29Z), "คนอื่น" (13:37Z), "คนที่ร้องจับคู่" (04:58Z). **This is the main gap, and only the owners can fill it** (section 5).
4. **The game's real stage is unknown.**
   - The creator agreed the list of six stages, not where the game stands.
   - Round 1 put the game at stage 1 only because it found no evidence, and filed the real stage under `unclear` (`notes/progress/status.json` `unclear[0]`; `log/2026-11-11-0001.md`).
   - No design doc, no game repo connected, no assets counted (`bot/.claude/progress-settings.json` has `"repos": []`). Yet the `share-zone` art suggests assets do exist.
5. **The creator asked the AI to think of real use cases at least four times in 7 days.** Each request was a separate prompt (section 3B). This confirms the review's root cause 2.
6. **There is a standing reason to keep users few:** a multi-person bot on one Max subscription. This is an open question in the docs, not a decision (`docs/ROADMAP.md:68`, `docs/ANKIDUN.md:36`).

## 0. Who can reach the system today (configuration facts)

| Fact | Source | Mark |
|---|---|---|
| Owners: `300861432600330240` (the creator) and `421631328803356672` (ANKIDUN) | `bot.config.json:13-16` | EVIDENCED |
| `bot/roles.json` lists 3 people: `300861432600330240` role `admin`, `421631328803356672` role `owner`, `667670291333382145` role `dev`. Role defaults: admin and owner `*`; dev = chat, /help, /status, /progress-record, /next, /conflicts, /docs, /diff, /graph, /skills; viewer = chat, /help, /status, /docs | `cat bot/roles.json` (lines 28–41); file mtime 2026-11-11 13:46 | EVIDENCED |
| `667670291333382145` is called "Muedutun", a test account the owner removed on purpose | `docs/HANDOFF.md:59` | EVIDENCED (doc) |
| It is back in the live `roles.json` as `dev`, but it is in no DM or room list. **The doc and the live file disagree.** Whose account it is and why it came back: only the owner knows | `cat bot/roles.json`; access summary below | EVIDENCED conflict |
| The `dev` entry probably dates from the 2026-11-10 pairing test: the creator's paste of that DM ends "Paired! Say hi to Claude." The account is no longer on the DM list | `f8f0e1b7-…` 2026-11-10T04:58Z (queued) | INFERRED |
| DM: policy `allowlist`; `allowFrom` = the two owners; no open room groups; 0 pending requests | `node -e` summary of `access.json`: `dmPolicy: allowlist`, `allowFrom: ['300861432600330240','421631328803356672']`, `groups: {}`, `pending count: 0` | EVIDENCED |
| A stranger who DMs gets the app's Thai card with a code. The owners are told and approve or refuse on the People page (`dmRequests: true`) | `bot.config.json:46`; `settings-app/lib/pairing.ts:1-12` | EVIDENCED |
| Two rooms are configured (`1269292307157356629`, `1269292307157356633`). Both list only the two owners. When a room is open, its list plus the owners can talk; an empty list would mean everyone | `bot.config.json:32-45`; `settings-app/lib/rooms.ts:48-62` | EVIDENCED |
| `/help` works for anyone. `/on`, `/off`, `/clear` and `/status` work only for owners and people on that room's list | `settings-app/lib/slash.ts:39,57,79-106`; `rooms.ts` `canControl` | EVIDENCED |
| The bot's instructions: "Senders missing from `roles.json` get no action". That says no action, not no reply. In practice a person outside a room's list is not heard at all, because the plugin's list filters them first | `bot/CLAUDE.md:9`; `rooms.ts:48-62` | EVIDENCED |
| The bot is told it serves "a two-developer game project" | `bot/CLAUDE.md:3` | EVIDENCED |
| Settings page login: owners only | `settings-app/server.ts:141` (`readConfig().owners.includes(s.userId)`); `docs/research/bot-persona.md:42` | EVIDENCED |
| Server: "IT LEARNING" `1269292306285203537`, created 2024-08-03 (decoded from the id). The bot is called ClaudeAI in old docs and ClaudeChan by ANKIDUN | `docs/HANDOFF.md:56-58`; snowflake decode command, output `2024-08-03T13:54:28Z` | EVIDENCED |
| Bot running since 2026-11-12 07:36 ICT. The Funnel public address is on, so the settings page can be reached from outside the PC | `discord-bot.ps1 state` → `"running":true,...,"since":"2026-11-12T07:36:14+07:00"`; `funnel-status` → `"public":true` | EVIDENCED |
| Per-person notification settings exist but are empty (`notifyFor: {}`). Online and offline DMs are off; new-address DMs are on | `bot.config.json:17-21,47` | EVIDENCED |

**What this means for the rework (INFERRED):** today the system is a tool for its two builders. Other server members fall into a third group: **read, but not heard.** A `/progress-record` round reads everyone's messages in a room (`HANDOFF-progress-record.md:107`). The planned room reader sends "ข้อความของทุกคนในห้องนั้น" to Claude (`HANDOFF-progress-settings.md:59`). Those members cannot talk to the bot, and if they try, they get no answer.

## 1. People

### 1.1 The creator (ThanDK, `300861432600330240`)

| What | Detail | Mark and source |
|---|---|---|
| Role in the system | Owner and the only Admin. Runs production on this PC. Orders the progress rounds | EVIDENCED: `bot/roles.json`; `HANDOFF.md:18` (round 1 ordered by the creator in a real room) |
| Discord display name | Probably "manonno": round 1 credits the stage agreement to "manonno", and the answer came from `300861432600330240` | INFERRED from `notes/progress/log/2026-11-11-0001.md:16` and `status.json` `qa[0].by` |
| What they want from the system | (a) A director that hands work to other AI sessions, including image and 3D specialists. Phase one is small and grows later: "บอทตัวนี้คืออะไรหลักการคล้าย openclaw มีหน้าที่เปนsoftware house ให้ developer … หรืองาน 3d ครอบคลุมหลาย use case อันนี้เป็นเป้าหมาย แต่ phase แรก แค่จะทำให้ มันค่อยขยาย". (b) One place that says where the game stands and how many assets exist: "บอกว่าเกมเรายุขั้นไหนในการทำ ได้ assest กี่อย่าง monster etc". (c) Reports that coders and non-coders both understand | EVIDENCED: `c92b8d59-5d6f-408d-a738-753915a58c8e.jsonl` 2026-11-05T09:34Z; `c2e97f9d-8762-43bc-a3b9-51ce8f4e6d29.jsonl` 2026-11-10T13:17Z and 13:29Z |
| How they reach it | The settings page by several doors: the usual address on this PC, the public address, `settings.cmd`, Discord login and a DM link. They read the AI's browser pane while it works. Discord: DM and room `…633`. **Phone use is a design requirement (VISION, ADR-005 row 29). Actual phone use is not shown in any owner message.** The only phone mention on the owner side is an AI list pasted back with the owner tail "ทำเลย" (2026-11-10T01:48Z). ADR-006 still says "ยังไม่ได้ลองจากมือถือจริง" | EVIDENCED: memory note `check-what-the-owner-will-see.md` ("each way they really come in"); `c6bfab37-ec29-469e-80ff-340b9186cb21.jsonl` 2026-11-06T07:46Z (the creator pastes the public address); memory note `web-pages-less-text.md` ("They read in the browser pane"); `VISION.md:63,106`; `ADR-005:208`; `ADR-006:54`. Phone use: UNVERIFIED |
| How technical | High. Thinks in Spring Security terms ("java userdetail หรือ role ใน springbootfilter chain authen"), proposes Angular, NestJS with Bun, LangGraph, Docker. **But asks for explanations without jargon:** "ไม่ได้ให้บอกสั้น แต่สรุปให้เข้าใจจริงไม่ใช้เทคนิค". Writes short, informal Thai with typos, often a single command ("push เลย") | EVIDENCED: `149e49c6-9665-478c-ba66-103851bf7087.jsonl` 2026-11-06T01:37Z, 03:38Z (Angular) and 03:58Z (NestJS, queued); `53f65195-28ab-4d8c-8f66-3ef53fd5459a.jsonl` 2026-11-11T09:24Z; `f8f0e1b7-a6ee-4bdc-adb7-97978349fee6.jsonl` 2026-11-10T09:01Z; `9b6b2640-8144-47a8-9835-5d348e36980f.jsonl` 2026-11-05T05:10Z |
| Time and patience | Will not gather people to test: "เยอะเกินเทสเอง เลยหาวิธีจะได้รู้ไม่ต้องทดจริงจากคนขกหาคน". Dislikes many decisions ("ทำไมมีตัดสินใจเยอะมาก", "ไม่จบสักที") yet wants a plan first ("วางแผนก่อนยังไม่ทำ") | EVIDENCED: `f8f0e1b7-…` 2026-11-10T06:41Z; `53f65195-…` 2026-11-11T11:06Z, 11:07Z; `c2e97f9d-…` 2026-11-10T13:09Z (queued) |

### 1.2 ANKIDUN (`421631328803356672`)

| What | Detail | Mark and source |
|---|---|---|
| Relation | Fellow developer with equal say. A trusted friend ("เป็นเพื่อนไว้ใจกัน ปลอดภัย"). The creator: "เปน dev ด้วยกัน" | EVIDENCED: `HANDOFF.md:61`; `149e49c6-…` 2026-11-06T01:49Z; memory `ankidun-equal-dev.md` |
| Role in the system | Owner. The `owner` role unlocks no guard rules by default, so he cannot run a progress round until Owner gets the git rule or he becomes Admin. In the 2026-11-10 test, his request to read a file was refused right after an Admin's request passed | EVIDENCED: `ANKIDUN.md:11`; `HANDOFF.md:20`; `ADR-005-roles-and-angular-web.md:252` |
| What he wants (from his decisions, not his words) | Slash commands with readable plain-text content (no reliance on embeds, which phones may hide); `/clear`; a persona preview with "my settings" per person; no multi-agent reviews; the web log page kept. He owns bot persona since 2026-11-10 | EVIDENCED: `ADR-004:49`; `docs/archive/HANDOFF-2026-11-05-to-11-10.md:222`; `research/bot-persona.md:9-17`; `PRODUCTION-CHECK.md:51`; `gaps/slash-and-dm.md:24`; `HANDOFF.md:31` |
| How he reaches it | Discord on his own account (he can test `/on`, `/off` and Allow/Deny without running anything). His dev PC has no production data, no `claude` on PATH and no Tailscale, so he has never run the bot or opened the real page over HTTPS from there (as of the v0.5.6 docs) | EVIDENCED: `ANKIDUN.md:47`; `PRODUCTION-CHECK.md:7` |
| How technical | High: authored ADR-002/003/004 decisions and an autonomous build run | EVIDENCED: `ROADMAP.md:70`; `gaps/ui.md:13` |
| Day-to-day use of the bot | Unknown. No transcript or note shows him using it after 2026-11-10 | UNVERIFIED |

### 1.3 The test account "Muedutun" (`667670291333382145`)

- Used on 2026-11-10 to test the stranger pairing flow. The creator pasted the DM ("Muedutun — 11:44 dd\" followed by the plugin's English "Pairing required" line) and asked for a better message (`f8f0e1b7-…` 2026-11-10T04:58Z, queued). EVIDENCED.
- It now holds role `dev` in `roles.json` but is in no DM or room list. Its purpose is UNVERIFIED (section 0 conflict).

### 1.4 Other members of the Discord server

| What | Detail | Mark and source |
|---|---|---|
| They exist | Docs ask the creator to "บอกคนในเซิร์ฟเวอร์" before command changes and to re-invite the bot. Room `…633` shows people typing dates and times between June and August 2026 (authors not recorded). Someone asked to delete chat. The server has the Wordle app, whose `/status` clashes with ours | EVIDENCED: `PRODUCTION-CHECK.md:48`; `ANKIDUN.md:49`; `notes/progress/log/2026-11-11-0001.md:42,45`; `HANDOFF-progress-settings.md:188` |
| How many, who, which are on the game team | Unknown | UNVERIFIED (owner question 1) |
| What they post | In `share-zone`: character pictures, "cards", backgrounds, documents, and a "GitHub" post pointing at `NEJGameStudio/prototype-game` | EVIDENCED second-hand: `HANDOFF-progress-settings.md:25,41` (an AI describing the creator's screenshot) |
| What they can do with the bot | `/help` only. Their DMs become pairing requests. In open rooms the bot does not hear them, but progress rounds read their messages | EVIDENCED (section 0) |
| What they would want | Probably: see where the game stands without asking a dev, get their art counted, get replies in Thai that a non-coder understands. The creator's wording "coder non coder" and "คนอื่นก็เปิดได้ไม่ห้าม" points this way | INFERRED from `c2e97f9d-…` 2026-11-10T13:29Z, 13:37Z |
| The server's nature | "IT LEARNING", created in 2024, older than the studio repo, with Wordle installed: likely a friends or study server reused for the game | INFERRED |

### 1.5 Game team roles (NEJGameStudio)

- **The game's stage:** unknown.
  - The creator accepted the bot's list of six stages: idea, playable prototype, vertical slice, content, polish, release (`notes/progress/stages.json`). EVIDENCED.
  - Stage 1 "วางแนวคิด" is the bot's placeholder for lack of evidence, not a finding (`status.json` `unclear`). EVIDENCED.
- **Asset kinds:** the creator's examples are "monster" (`c2e97f9d-…` 2026-11-10T13:17Z). The `share-zone` description adds characters, cards and backgrounds. `assets.json` has no kinds yet. EVIDENCED, partly second-hand.
- **Roles:** someone makes 2D art (characters, cards, backgrounds); at least two people code (the owners as dev A and dev B, `VISION.md:8,23`; `HANDOFF-progress-record.md:16` "dev สองคนทำงานคู่กันคนละเครื่อง"). VISION's sketch names Blender and Roblox as worker tools (`VISION.md:75`). Whether an artist, designer or Roblox builder exists as a separate person: INFERRED and UNVERIFIED.
- **Game repo:** the task brief says `NEJGameStudio/prototype-game` is "in settings". **It is not.** `bot.config.json` has no `director.gameRepos`, `progress-settings.json` has `"repos": []`, and only `memory` is under `bot/repos/`. The name comes from the screenshot (`HANDOFF-progress-settings.md:41,186`). EVIDENCED conflict.

### 1.6 Strangers who can reach the bot

- **Anyone in the server:** can run `/help` and gets refused on the other commands with "คุณไม่มีสิทธิ์ใช้คำสั่งนี้ในห้องนี้" (`slash.ts:106`). Their messages in an open room go unanswered, and the bot's rule is to let people's conversation pass (`bot/CLAUDE.md:13`). EVIDENCED.
- **Anyone who can DM the bot:** gets a Thai card with a code. The owners are notified, and the request expires in an hour (`pairing.ts:1-12`; `settings-app/web/src/app/core/i18n/people.ts:6`). EVIDENCED.
- **Hostile senders:** a sender with no role, or one the guard cannot identify, gets every guard rule locked. A forged tag can only lower rights (`ADR-005:177-178,180`). EVIDENCED.
- **Strangers on the internet:** can reach only the Funnel login page, which accepts Discord sign-in by owners only (`server.ts:141`). EVIDENCED.

### 1.7 Readers of the progress page, and the workers

- **Progress page readers:** the creator decided "คนอื่นก็ดเปิดได้ไม่ห้าม" (`c2e97f9d-…` 2026-11-10T13:37Z). The page is private to the bot's Claude account until someone presses Share (`HANDOFF-progress-settings.md:200,209`). Who is meant to read it: UNVERIFIED.
- **Workers** (each developer's own Claude Code, taking tasks from the director): PLANNED (`VISION.md:21-24,36-41`; ADR-003). No evidence of any task handed over yet: UNVERIFIED (Issues in `ThanDK/memory` were not checked).

## 2. Real scenarios

Each scenario is tagged by tense: **HAPPENED** (date and source), **BUILT-NOT-YET-USED**, **PLANNED** or **INFERRED**.

1. **Recording progress in the room. HAPPENED 2026-11-11, 20:20–20:25 ICT.**
   - The creator types `/progress-record` as a plain message in room `…633`. The bot reads 38 messages and asks one question: which stages does the game have? The creator answers "ก". The bot pushes `progress-0001` and posts the report (`HANDOFF.md:18`; `notes/progress/log/2026-11-11-0001.md`).
   - **Needs:** a report both coders and non-coders understand, deep rather than curt ("รูปแบบ artifact ไม่ใช่ห้วนต้องลึกด้วย", `c2e97f9d-…` 2026-11-10T13:51Z).
   - **Annoyances:** typing it by hand ("ไม่ควรสั่งปากเปล่า", `53f65195-…` 2026-11-11T09:18Z); the wrong model ("มันไปใช้ fable ซึ่งไม่ควร", 13:28Z); the same content written three times ("artifact stuatus แชททุกอย่างแทบจะเขียนซ้ำทุกที", 13:37Z).
2. **The team's art lives where the bot cannot look. HAPPENED (discovered) 2026-11-11; fix BUILT-NOT-YET-USED.**
   - Members post characters, cards and backgrounds in the `share-zone` forum. The round could not read it, so no asset was counted. The creator: "อีกปัญหาคือ sharezone บอทอ่านไม่ได้ต้องแก้จุดนี้ให้ อ่านได้ทุกที" (`53f65195-…` 2026-11-11T13:35Z, queued).
   - The app can now read forums for a round (`ADR-013`). Not yet run, and the members have not been told the bot reads their room (`HANDOFF-progress-settings.md:191`).
3. **A stranger asks to talk to the bot. HAPPENED 2026-11-10** (tested with the test account).
   - The plugin answered in English with a Claude Code instruction. The creator: "ไม่ใช่ขึ้นแบบนี้กับคนที่ร้องจับคุ่ควรคิดแจ้งอีกแบบ" (`f8f0e1b7-…` 2026-11-10T04:58Z). Now the app sends a Thai card (`pairing.ts:1-12`).
   - Still missing: what the person should do next while waiting, and a reply when they are refused. INFERRED.
4. **Sending a picture to the bot. HAPPENED 2026-11-10.**
   - The bot could not read an image sent on Discord: "กรณีอ่านไฟล์รูปภาพในdis ไม่ได้ซึ่งแปลก" (`f8f0e1b7-…` 03:01Z), and "ถ้าส่งไฟลืเข้า แชทกลุ่มละ?" (08:48Z).
   - **Needs:** the bot sees what people attach, in DMs and in rooms. Later work made Discord attachments readable for every role (owner reading the Roles page on 2026-11-11T11:10Z).
5. **A second developer asks the bot for the same thing. HAPPENED 2026-11-10.**
   - The Admin's file read passed. ANKIDUN (role Owner) asked for the same file right after and was refused (`ADR-005:252`).
   - The creator reported the test in his own words: "ลองทั้งสองละ ลองตรวจสอบข้อผิดพลาด ให้ anikun เปนคนเหลี่ยมให้บอทไปอ่าน และ admin ที่ตั้งก็อ่านไฟล์ข้างนอกได้แล้ว" (`f8f0e1b7-…` 03:01Z). "เหลี่ยม" is probably a typo for "เรียก" (UNVERIFIED).
   - **Annoyance:** neither owner could tell from the page what each role may touch: "owner ตั้งอะไรไม่ได้และไม่รู้เลยอะ ว่าเข้าถึงไฟลืไหนได้" (`53f65195-…` 2026-11-11T10:18Z); "แล้ว roles อื่นจะรู้ได้ไงว่าเข้าถึงไฟล์ไหนได้บ้าง" (11:09Z).
6. **Checking the page after an update. HAPPENED 2026-11-06 and 2026-11-10.**
   - The creator opens the public address and still sees the old page: "มันยังเว้บแบบเดิมหนิ?" (`c6bfab37-…` 2026-11-06T07:44Z). It is slow: "ทำไมมันช้าจังเว้บรอบนี้" (09:35Z). The old page flashes first: "มันขึ้นแบบเดิม 2-3วิอะก่อนขึ้นใหม่" (`f8f0e1b7-…` 2026-11-10T05:19Z).
   - **Needs:** what he opens is what was shipped, and it loads fast.
7. **Two owners want different alerts. HAPPENED 2026-11-10; BUILT.**
   - "บางที owner แต่ละคนก็อยากให้บอทแจ็งเตือนแต่ละเรื่องต่างกันไป" (`f8f0e1b7-…` 07:31Z, queued). Per-person switches were built the same day (`ROADMAP.md:66`). Both owners still have defaults (`notifyFor: {}`).
8. **Wanting chat without the approve button. HAPPENED 2026-11-10** (a request).
   - Reading the People page, the creator asks why "คุยกับบอตทาง DM ได้" and "ได้ปุ่มอนุมัติคำสั่ง" are one switch: "ทำไมส่วนนี้ไม่ทำแยกกันหรอ?" (`f8f0e1b7-…` 09:02Z, queued).
   - INFERRED need: trusted friends could chat in DM without being able to approve the bot's tools. The plugin sends Allow buttons to everyone on the DM list (`VISION.md:106`).
9. **Setting up a token by hand. HAPPENED 2026-11-11.**
   - The GitHub token for `memory` was refused three times (HTTP 404), and the creator could not find the Issues permission: "ได้แค่ contents metadata เลือกม่ได้" (`53f65195-…` 10:01Z, 10:06Z).
   - **Annoyance:** setup steps that fail without saying which step was wrong.
10. **Finding where a setting lives. HAPPENED 2026-11-12, 07:45 ICT.**
    - "เดี๋ยวนะจะตั้งค่า progress record ที่ไหน" (`53f65195-…` 2026-11-12T00:45Z). The AI had to point him to the Director page and to the Bot page for the advisor (assistant reply at 00:45:25Z; `HANDOFF.md:19`).
    - With a screenshot of that page he asked "ตั้งระดับไม่ได้หรอ" (00:46Z). The AI's reply (00:47:47Z) took it as the round's thinking level (effort), which had no field yet.
    - **Needs:** settings found without asking, and a thinking-level choice per round.
11. **"Is the bot on?" HAPPENED 2026-11-05.**
    - "ขึ้นออนตอบได้แต่ถานะใน dis ขึ้น offline" (`7fe153ff-a1d9-4248-856c-36b19877cb8b.jsonl` 07:17Z). Members judge the bot by its Discord status dot, so a wrong dot reads as "broken".
12. **What did my partner change? HAPPENED 2026-11-05.**
    - "คือไรแค่จะเปิด app เช็คว่า anikun อัพเดตไรมาบ้างรอ 1 ชมละทำไมไม่ได้สักที" (`9b6b2640-…` 05:57Z). The real need is seeing a teammate's changes quickly. This is the same need `/status` and the round report answer for the game.
13. **Moving the bot to another PC. HAPPENED (asked) 2026-11-10; BUILT-NOT-YET-USED.**
    - "ทำสำเร็จรูปอะคล้ายๆdocker จะได้ไม่มีปัญหาเพื่อเข้าเครื่องใหม่" (`f8f0e1b7-…` 09:01Z); after reading the steps: "เครดูยากแต่ ไม่ควรยากแบบนี้" (09:21Z). Never done for real (memory note `new-machine-command`).
14. **A teammate checks the game's stage. BUILT-NOT-YET-USED.**
    - Someone types `/status` in a room and sees stage, assets and who is doing what, privately, without waking Claude (`HANDOFF-progress-record.md:311-318`). Today only the owners pass `canControl`. A non-owner member gets "คุณไม่มีสิทธิ์" (`slash.ts:106`). INFERRED: the people who most need it are the ones refused.
15. **One bot for two PCs. PLANNED** (the creator, 2026-11-06).
    - "สองที่เปิด appbot และ claude code สองเครื่องอะจะ design ไงให้ bot discord ตัวนี้จัดการได้สองเครื่อง" (`149e49c6-…` 03:31Z). Undecided; left to ANKIDUN (`ANKIDUN.md:14-23`).
16. **A developer hands a Blender task to the director. PLANNED.**
    - "หาก dev ต้องการ สั่งงานผ่าน director จะตรวจสอบและส่งงานต่อ เช่น ทำ blender หรือ code ต่อ และส่งรูปกลับมา" (owner, 2026-11-04, copied in `VISION.md:19`; flow at `VISION.md:36-41`). Renders come back to Discord, limited to 25 MiB and 10 files per reply.
17. **The morning check. INFERRED** (the review's own example).
    - A developer wakes and wants to know what changed overnight. Today they would type `/status` (owners only) or read the last report. Nothing pushes a summary; scheduled reports are built but switched off (`ROADMAP.md:42`).
18. **An artist posts and asks. INFERRED.**
    - A non-coder posts a new character in `share-zone`, then @-mentions the bot in Thai on a phone with something like "นับตัวนี้ยัง" (an invented example).
    - Nothing happens. First the plugin's room list (owners only) filters them out. Even if it let them through, they are not in `roles.json`, so the bot's instructions say "no action" (`rooms.ts:48-62`; `bot/CLAUDE.md:9`).
    - **Annoyance:** silence with no reason given, or English or technical text if it does answer.
19. **The owner away from the PC. INFERRED** (the design assumes it).
    - An Allow button arrives in a DM while the owner is out, or the bot needs a restart. The Funnel address is public and phone layouts were checked at 375 px (`ADR-007:34,54`). Whether either owner has done this from a phone: UNVERIFIED.
20. **The shared quota. INFERRED.**
    - Both developers' own Claude Code use and the bot share one Max plan ("Shared quota is a shared budget", `VISION.md:119`). A round or a long bot conversation in the evening can leave ANKIDUN or the creator short for their own coding. Rounds per day and the round model are capped for this reason (`progress-settings.json`: `roundsPerDay: 5`).

## 3. Quality-of-life problems

### 3A. With the product (bot, page, setup), seen

| # | Problem | Owner's words, file, time (UTC) | Where it stands (doc) |
|---|---|---|---|
| 1 | Strangers saw English Claude Code instructions | "ไม่ใช่ขึ้นแบบนี้กับคนที่ร้องจับคุ่ควรคิดแจ้งอีกแบบ", `f8f0e1b7-…` 2026-11-10T04:58Z | App card in Thai (`pairing.ts:1-12`) |
| 2 | The pairing prompt showed up again and the bot's link did not work | "Pairing required … ขึ้นงี้ แถมเว็บก็ใช่ไม่ได้ที่บอทส่งให้", `f8f0e1b7-…` 2026-11-10T02:10Z | Cause was the removed test account (memory `check-what-the-owner-will-see.md`, "Added 2026-11-10") |
| 3 | Bot could not read images from Discord | "กรณีอ่านไฟล์รูปภาพในdis ไม่ได้ซึ่งแปลก", `f8f0e1b7-…` 2026-11-10T03:01Z | Attachments readable by all roles (UI text the owner pasted, `53f65195-…` 2026-11-11T11:10Z) |
| 4 | Forum room unreadable | "sharezone บอทอ่านไม่ได้", `53f65195-…` 2026-11-11T13:35Z | Built, not run (`HANDOFF.md:19`) |
| 5 | Progress round is typed text, not a menu command | "ไม่ควรสั่งปากเปล่า", `53f65195-…` 2026-11-11T09:18Z | Open: needs a guard change (`HANDOFF.md:19`) |
| 6 | Wrong model burned quota | "มันไปใช้ fable ซึ่งไม่ควร", `53f65195-…` 2026-11-11T13:28Z | Cause found and closed; takes effect from the next bot start (`HANDOFF.md:19`) |
| 7 | Same content written three times | "แชททุกอย่างแทบจะเขียนซ้ำทุกที", `53f65195-…` 2026-11-11T13:37Z (queued) | Report built by code (`HANDOFF.md:19`) |
| 8 | Pages cluttered and ugly | "ดุตัวหนังสือรกตา และ ดูไม่สวยเลย", `c6bfab37-…` 2026-11-06T06:03Z (queued); "มันดูแปลก ไม่หน้า practical และดุยาก", `f8f0e1b7-…` 2026-11-10T07:44Z; "บาง ui ค่อนข้างจะแย่หลังเปลี่ยน font ไทย", `d1e03568-…` 2026-11-10T22:52Z (05:52 ICT 11-11); "หน้ากราฟเละยังงี้ rework ใหญ่เลย", `d1e03568-…` 2026-11-10T23:04Z (queued) | ADR-007, ADR-009 |
| 9 | Old page shown after deploy; slow over Funnel; old page flashes | `c6bfab37-…` 2026-11-06T07:44Z, 09:35Z; `f8f0e1b7-…` 2026-11-10T05:19Z (quotes in scenario 6) | ADR-006 (Tailscale on the phone advised; not tried from a real phone) |
| 10 | Cannot tell what a role may access | "งงว่าเปน admin ตั้ง ได้แค่อ่านไฟล์งง", `f8f0e1b7-…` 2026-11-10T08:53Z (queued); `53f65195-…` 2026-11-11T10:18Z, 11:09Z and 11:10Z ("อันนี้อะเหนไม่บอก path auto หรอ") | `?` and a "ดู path" button (`HANDOFF.md:17`) |
| 11 | DM chat and approval rights are one switch | "ทำไมส่วนนี้ไม่ทำแยกกันหรอ?", `f8f0e1b7-…` 2026-11-10T09:02Z (queued) | Not found as built. UNVERIFIED |
| 12 | Same alerts for both owners | "owner แต่ละคนก็อยากให้บอทแจ็งเตือนแต่ละเรื่องต่างกันไป", `f8f0e1b7-…` 2026-11-10T07:31Z (queued) | Per-person switches built (`ROADMAP.md:66`) |
| 13 | Bot answers but shows offline | "ขึ้นออนตอบได้แต่ถานะใน dis ขึ้น offline", `7fe153ff-…` 2026-11-05T07:17Z | Not traced in this read. UNVERIFIED |
| 14 | Setup steps fail without a clear reason (Discord token 401 ×3, GitHub token 404 ×3, missing permission) | `9b6b2640-…` 2026-11-05T05:29Z (paste); `53f65195-…` 2026-11-11T10:01Z, 10:06Z | — |
| 15 | Moving PCs is too hard | "เครดูยากแต่ ไม่ควรยากแบบนี้", `f8f0e1b7-…` 2026-11-10T09:21Z | `new-machine` command exists, never run for real |
| 16 | Cannot find where to set the round; no thinking-level choice | "เดี๋ยวนะจะตั้งค่า progress record ที่ไหน", "ตั้งระดับไม่ได้หรอ", `53f65195-…` 2026-11-12T00:45Z, 00:46Z | — |
| 17 | Our `/status` has the same name as Wordle's in the menu | AI's question at `HANDOFF-progress-settings.md:188`; no owner answer found | Open |

### 3B. With working through the AI session, seen

These belong in the planning and design docs, not the product docs. They are kept apart on purpose.

| # | Problem | Owner's words |
|---|---|---|
| 1 | No plan, so work is redone and quota wasted | "ไม่เคยมีแผน และทำให้งานออกมาต้องสั่งใหม่จนทำให้เปลืองโควต้า" (`bac8d6ce-66f2-4331-8bf2-834afd45711c.jsonl` 2026-11-12T00:54Z) |
| 2 | The AI does not think of real users unless told. **Asked four times in 7 days** | "ที่คนใช้จริงจะทำ" (`c92b8d59-…` 2026-11-05T09:39Z) · "คิดเผื่อหหลายๆ กรณี" (`149e49c6-…` 2026-11-06T03:38Z) · "คำนึงถึงหลายๆ use ccase" (`f8f0e1b7-…` 2026-11-10T04:43Z) · "พยายามคิดเผื่อ use case อื่นที่จะเกิด … สำคัยมาก" (`53f65195-…` 2026-11-11T13:54Z) |
| 3 | Too many decisions handed back, yet a plan is wanted first | "ทำไมมีตัดสินใจเยอะมาก" and "ไม่จบสักที" (`53f65195-…` 2026-11-11T11:06Z, 11:07Z) vs "ควรวางแผนก่อน" (`c2e97f9d-…` 2026-11-10T13:08Z) and "วางแผนก่อนยังไม่ทำ" (`c2e97f9d-…` 13:09Z, queued) |
| 4 | Explanations too technical; short is not the goal | "ไม่ได้ให้บอกสั้น แต่สรุปให้เข้าใจจริงไม่ใช้เทคนิค" (`9b6b2640-…` 2026-11-05T05:10Z) |
| 5 | Rigid rules kill creativity; skills not really used | "stritct the rules ในเอกสาร เช่น openclaw … ทำให้ ai creativity lacking real usecase lacking" (`bac8d6ce-…` 2026-11-12T00:54Z); "บางที ai ไม่ใช้จริง" (`ff9791dc-…` 2026-11-11T02:17Z, queued) |
| 6 | Guessing and not reading docs | "แก้มั่วบอกละ อะไรไม่เกี่ยวหยุดเดา" and "เอกสารก็ไม่อ่าน" (`9b6b2640-…` 2026-11-05T05:33Z, queued) |
| 7 | Long waits for simple asks | "รอ 1 ชมละทำไมไม่ได้สักที" (`9b6b2640-…` 2026-11-05T05:57Z); "เสร็จยังนานมาก" (`c6bfab37-…` 2026-11-06T07:15Z) |
| 8 | Saying "done" without checking what the owner sees | "ทำไมไม่เช้คให้เรียบร้อย" (`c6bfab37-…` 2026-11-06T07:46Z) |
| 9 | Testing needs people the owner will not find | "เยอะเกินเทสเอง เลยหาวิธีจะได้รู้ไม่ต้องทดจริงจากคนขกหาคน" (`f8f0e1b7-…` 2026-11-10T06:41Z) |

### 3C. Likely problems for people not yet using it (INFERRED)

1. **Silent refusal.** In an open room the plugin drops messages from people outside the room's list, and the bot's own rule gives no action to anyone missing from `roles.json` (`rooms.ts:48-62`; `bot/CLAUDE.md:9`). They cannot tell "the bot is off" from "I am not allowed". A short Thai reply that says why and who to ask would fix it.
2. **Being read without knowing.** Rounds read everyone's messages, and soon whole listed rooms including forums. The docs already flag that members must be told (`HANDOFF-progress-settings.md:191`), but no notice wording or channel is decided.
3. **Reports name people.** The round report has "ใครทำอะไรอยู่" and "ติด: …". A member may not like being listed as blocked in a page others can open. INFERRED from `HANDOFF-progress-record.md:266-268`.
4. **Phone readers.** Discord does not show tables, and embeds may be hidden on phones (`ADR-004:49`; `HANDOFF-progress-record.md:294`). The report must read well as plain lines on a small screen.
5. **Two kinds of "card".** The docs use "การ์ด" for a box on a page (memory `guard-word.md`), and the team posts game "cards" in `share-zone`. Reports for the team should say "การ์ดในเกม" or similar.
6. **Quota surprises.** A member asking the bot many questions spends the owners' own coding quota. Nothing tells the asker that.
7. **One approval list.** Allow buttons go to everyone on the DM list (`VISION.md:106`). Adding a trusted friend to DM also gives them approval power (ties to 3A #11).
8. **Status dot wrong.** As in 3A #13: members judge "on or off" by Discord's dot, not the settings page.
9. **Name clash.** Members will pick Wordle's `/status` by mistake (3A #17).

## 4. Check of the first review's user-related claims

`docs/research/docs-rework-review-2026-11-12.md`:

- **Claim 2, "no single place says who uses this system": confirmed.**
  - Who is configured: `bot.config.json`, `roles.json`, `access.json`.
  - What the team does: `notes/` of `memory` and second-hand screenshots.
  - Wishes for users: scattered across ADR-005, ADR-007 and HANDOFF-progress-record.
  - No document names server members or game roles.
- **"The anticipated cases in ADR-005 and ADR-013 are all system failures": mostly true, slightly overstated.**
  - Some rows do concern people. ADR-005 rows 3 (several senders at once), 13 and 25 (two people editing), 29 (use from a phone). ADR-013 has "a non-Admin orders a round" and "a question nobody answers before the wait ends" (`ADR-005:179,190,204,208`; `ADR-013:54-80`).
  - None of these rows describes a person's goal or day.
- **"The owner had to type 'คิดเผื่อ use case อื่น' himself": confirmed, and it is a pattern.** Four separate prompts (3B #2).

## 5. Questions only the owners can answer

Each can be answered in one line. **Facts** (A) offer choices but no pick, because a guessed fact would end up in the people document. **Decisions** (B) carry my recommendation; reply "ใช่" to accept it.

**A. Facts only you know**

1. Who is in the IT LEARNING server besides you two, and roughly how many? (names, or a number)
2. Which of them work on the game, and on what? (for each: art / code / game design / Blender / Roblox / sound / not on the game)
3. `667670291333382145` ("Muedutun") is `dev` in the live `roles.json`, but HANDOFF says it was removed. Whose account is it? (your test account / someone else's / not sure)
4. What kind of game is it? (one line, for example "card battler with monsters")
5. Which Discord rooms carry real work? (`share-zone` / room `…633` / room `…629` / others: name them)
6. Where do you each mostly use the system? (for each person: phone or PC; Discord or the settings page)
7. Does ANKIDUN use the bot day to day now? (often / sometimes / rarely / not at all), and for what?
8. Has either of you asked Anthropic Support about a bot that several people use on one Max plan? (yes, and the answer / no)
9. Is the game repo `NEJGameStudio/prototype-game`, and is it private? (yes, private / yes, public / another repo) (already asked at `HANDOFF-progress-settings.md:186`)
10. What annoys you most in daily use right now? (up to three)

**B. Decisions**

11. Should anyone other than you two talk to the bot in the next month, while question 8 is open? [Recommend: not yet. Members get `/status` and the reports only]
12. Who should open the progress page? [Recommend: the whole team, through a Share link]
13. When the bot gets a message from someone not allowed, should it reply? [Recommend: yes, once, in Thai, saying who to ask]
14. Which asset kinds should a round count? [Recommend: the kinds you name in question 4, starting with characters, cards and backgrounds]
15. How often should progress be recorded, and by whom? [Recommend: once a day, by either owner]

## 6. Unverified

- That "manonno" is the creator's Discord display name. Inferred from round 1 crediting the answer from `300861432600330240` to "manonno".
- The number, names and roles of server members. Also who wrote the June–August messages and the `share-zone` posts.
- What `share-zone` contains. Second-hand: an AI's account of a screenshot I did not view.
- Whether either owner uses the phone for Discord or the settings page.
- Whether ANKIDUN uses the bot day to day.
- The names of rooms `1269292307157356629` and `…633`. They are only in `.local/` or Discord, which I did not open or call.
- Why the test account is back as `dev`. The pairing approval of 2026-11-10 is only my guess.
- What "ตั้งระดับ" meant (2026-11-12T00:46Z). The AI read it as the thinking level and the owner did not correct it, but the owner never confirmed it either.
- What the team says in room `…629` or other rooms, and whether `/clear` removed older history from room `…633`.
- Whether the "offline while answering" issue (2026-11-05) and the "DM vs approval switch" request (2026-11-10) were ever handled.
- Owner quotes dated 2026-11-04 exist only as copies in the docs.
- Images in owner messages were not viewed. Only one multiple-choice answer was found in a parseable format.
- Not searched: sibling Claude project folders (`C--Discord-Project--claude-worktrees-optimize-tools-setup-00d2ce`, `C--Discord-Project-bot-data-*`), Issues in `ThanDK/memory`, and who commits to the game repo (`gh api repos/NEJGameStudio/prototype-game/contributors` would answer it; not run, as it is outside the listed sources).
- Partly read: `ADR-007` (to line 60), `HANDOFF.md` (to line 80) and `HANDOFF-progress-settings.md` (lines 1–80 plus a grep).
- Scratch files created outside this report, holding owner message text: `C:\Users\potat\AppData\Local\Temp\claude\8ed7e052097e4c24\bac8d6ce-66f2-4331-8bf2-834afd45711c\scratchpad\` (`extract.js`, `extract2.js`, `usermsgs.jsonl`, `uniq.jsonl`, `queued.jsonl`, `queued-human.jsonl`, `all-human.jsonl`).
