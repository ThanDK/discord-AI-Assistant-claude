# ADR-001 to ADR-013: what each one means for the reworked docs

Reader: one session, read only, 2026-11-12. All 13 ADRs read in full (1,765 lines). The repo's existing skills were not used, per the owner's instruction for this round. The claims were checked against the code with `graphify query`, Grep, `wc -l`, the tests, and three read-only `discord-bot.ps1` commands (`state`, `funnel-status`, `tunnel-status`). Two Claude Code doc pages were also checked (skills, hooks). The first review (`docs/research/docs-rework-review-2026-11-12.md`) was treated as a set of claims to test.

Labels used below:
- **Built**: the code does what the ADR says.
- **Decided, not built**: the ADR records a decision that the code does not carry out.
- **False now**: a present-tense sentence that the code or another primary source contradicts.
- **UNVERIFIED**: could not be confirmed this round.

Commands run, with their output:
- `discord-bot.ps1 state` → `{"running":true,...,"since":"2026-11-12T07:36:14.6221920+07:00","tokenSet":true}`
- `discord-bot.ps1 funnel-status` → `{"installed":true,"backend":"Running","dnsName":"sonyae.tail90a0b5.ts.net",...,"target":"http://127.0.0.1:7879",...,"public":true}`
- `discord-bot.ps1 tunnel-status` → `{"pid":null,"alive":false,"running":[]}` (no Cloudflare tunnel is running)
- `git --version` → `git version 2.56.0.windows.4`

---

## 1. Findings that cut across all ADRs (read these first)

### 1.1 ADRs are edited in place, even though the index calls them records

`docs/INDEX.md:41` says: "ADR คือบันทึกของวันที่ตัดสิน: เพิ่มผลที่ตามมาได้ แต่ไม่แก้เหตุผลเดิม". ADR-012 says the same at L69 and L164. In practice, eight ADRs have been changed after their decision date:

- **ADR-002.** The status line (L3) has been rewritten. Counts are restated at L155. The decision table carries later notes (L125).
- **ADR-003.** "แก้เพิ่ม 2026-11-05" at L3. A status note at L23.
- **ADR-004.** Sections added on 2026-11-10 and 2026-11-11 (L98, L100, L102, L104, L215–217, L219–221). The original design was changed in place: "เดิมเอกสารนี้มีสองชั้น..." (L104).
- **ADR-005.** Status at L3. A 2026-11-11 owner-role change written into the "data and service" list (L164). Test results at L252–255.
- **ADR-009.** A strikethrough at L73.
- **ADR-010.** A strikethrough at L85.
- **ADR-011.** A strikethrough at L41.
- **ADR-013.** Written as a live spec from the start, with the line "**อ่านเมื่อ:** จะแก้ `/progress-record`..." (L5).

So ADR-002, -004, -005 and -013 work as **living design specs** that sessions are told to open "เมื่อจะแตะ" a subject (INDEX.md:45–57). They are not frozen records. The rework has to pick one model and say so:

- **Option A: freeze them.** Every live fact then has to be lifted out, and each ADR gets a "superseded by / current place" line.
- **Option B: keep them as living specs.** The stale lines listed below must then be fixed.

The mixed state is how stale sentences survive. One example: ADR-004 L3 still reads "**ยังไม่เคยทดสอบกับ Discord จริง**", while L102 of the same file records a live trial ("หลังลองแล้วเห็นบรรทัดของ plugin 2 ถึง 3 วินาที").

### 1.2 Keep the ADR file names: 94 code and test files cite them

`grep -rhoE "ADR-0[0-9]{2}"` over `settings-app/{lib,routes,hooks,server.ts,web/src}`, `tests`, `scripts`, `discord-bot.ps1` and `.claude` finds:

| ADR | 002 | 003 | 004 | 005 | 006 | 007 | 008 | 009 | 010 | 011 | 012 | 013 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| References | 23 | 16 | 23 | 23 | 31 | 6 | 3 | 4 | 15 | 12 | 2 | 1 |

They sit in 94 files. Some examples: `lib/project.ts:1` ("ADR-002 §2"), `scripts/ci/checks.ps1:79` and `:98`, `hooks/guard-rules.ts:1`. Markdown outside `docs/` cites them too (that grep left `.md` out), e.g. `settings-app/web/CLAUDE.md` (ADR-005, -006, -007, -009, -010). Renaming or merging the ADR files would break every one of these pointers. They can be moved only if all of these files are updated in the same change.

### 1.3 Two test files fail `checks.ps1` if the docs change shape without them

- **`tests/tools/docs.test.ts`**
  - It counts every `.md` under `docs/` as "live", except `archive/`, `review/` and `research/` (L13–16). The ADRs in `docs/` are therefore live.
  - Every relative link in a live doc must resolve (L20–31).
  - Every `` `docs/....md` `` written in backticks must exist (L33–42).
  - `INDEX.md` must name every file and folder in `docs/` and nothing that is gone (L44–51).
  - Consequence: ADR-012 names 20 docs in backticks (L9, L116, L123, L149–163), including `docs/PROGRESS.md`, `docs/TRAPS.md`, `docs/SYSTEM-MAP.md` and `docs/gaps/testing.md`. The first review proposes merging PROGRESS into HANDOFF (review L149, L216). Deleting `docs/PROGRESS.md` would fail this test unless ADR-012 is edited or the ADRs are exempted (moved into an exempt folder, or added to `RECORDS`).
  - The ADR link targets that must keep existing:
    - ADR-002 → `LOCAL-RUN.md`, `PRODUCTION-CHECK.md`, `ROADMAP.md`, `VERSIONS.md`, `research/{claude-code-settings,panel-architecture,settings-catalogue}.md`
    - ADR-003 → `VISION.md`
    - ADR-004 → `LOCAL-RUN.md`, `ROADMAP.md`, `VERSIONS.md`, `research/bot-persona.md`
    - ADR-005 → `HANDOFF.md`, `VISION.md`, `gaps/roles-and-web.md`, `research/attachment-inbox-2026-11-10.md`, `research/director-architecture-2026-11-05.md`, `research/panel-architecture.md`
    - ADR-012 → `GLOSSARY.md`, `INDEX.md`
    - ADR-013 → `HANDOFF-progress-settings.md`, `gaps/director-memory.md`
- **`tests/tools/claude-settings.test.ts`** fixes in place the skill set that ADR-012 built:
  - `ALWAYS = ['best-practice-first', 'coordinator-working-style', 'project-handoff']` and `ON_REQUEST = [...5 names]` (L39–40).
  - The start text must hold exactly three `call the Skill tool with "<name>"` lines (L50–60).
  - It must contain `After a compaction` (L62).
  - It must be under 2,500 characters (L47).
  - Each description must be 700 characters or fewer and contain no `": "` (L66–72).
  - `pre-release-audit` must stay model-invocable (L76–80).
  - Replacing the skills means rewriting this test in the same change.

### 1.4 Three kinds of drift, kept apart

| Kind | Items |
|---|---|
| **Decided, not built** | `reconcile()`, and the hash-based restart badge in `.local/launched.json` (ADR-002 L35–37). Budgets (ADR-002 #2), idle-reset (#6) and phase H hardening (L113). Blender MCP (#5). Moving the coordinator out of the repo: built as a button, never carried out (#4). Per-workspace model and effort. Scheduled reports (ADR-003 #7). The real `/progress-record` slash command (ADR-013 #9). |
| **False now** | ADR-001 L44, "คงแบบไม่ต้อง build". ADR-002 L90, `disableBypassPermissionsMode` "เสมอ". ADR-002 L144–155, the page and field counts. ADR-002 L180 and L200, `renderGroup`. ADR-004 L3, "never tested on real Discord". ADR-004 L15, the command list, which now also has `/status`. ADR-007 L16, design values "in one file". ADR-007 L171, lint at 46 findings. ADR-008 L62, "three `setup-*.cmd`". ADR-008 L69, git 2.55. ADR-010 L42, no advisor tool. ADR-010 L76, "ESLint ยังไม่เป็นด่าน". ADR-011 L11–17, the line counts. |
| **Built as written** | Everything else that I checked. The details are in section 3. |

### 1.5 Owner decisions that wait only inside ADRs

Checked against `HANDOFF.md` §5 (L125–151), `ANKIDUN.md` and `docs/gaps/`.

| Waiting item | Where | Also in a live doc? |
|---|---|---|
| ANKIDUN's cut of the web pages and fields: "**ผู้สร้างยังไม่ได้ตรวจ**" | ADR-002 L3, L134 · ADR-003 L103 | No |
| The whole ADR-004 slash/DM design: "**ผู้สร้างยังไม่ได้ตรวจ**" | ADR-004 L3–4 | No (VERSIONS.md:12 repeats it as history) |
| 21 + 15 values that the implementing session picked, "ให้ owner ทบทวน" | ADR-004 L152–178, L182–200 | No |
| The login-link / key / token refusal can never be unlocked: "**ผู้สร้างยังไม่ได้ยืนยันข้อนี้**" | ADR-005 L55 | No |
| One bot controlling two machines | ADR-005 L17 | Yes, `ANKIDUN.md:14` |
| Admin log kept 365 days (proposal) | ADR-002 L130 | Yes, `gaps/operations.md:5` |
| Memory-repo token in the bot's environment, "ผู้สร้างตัดสินว่ารับได้หรือไม่" | ADR-003 L23 | Yes, `gaps/director-memory.md:7` |
| Move the coordinator out of `bot/` (needs a restart and a folder trust) | ADR-002 L126 | Built as a button. Recorded as not done in `archive/ROADMAP-autonomous-run-2026-11-04.md:89` |
| ANKIDUN's access to the web app: share the machine or use Funnel | ADR-006 L55 | Not checked elsewhere |
| A bundled Thai font (decided since) | ADR-007 L106 | Resolved at ADR-007 L120 |

### 1.6 "ผู้สร้างไม่ชอบถูกถามมาก" has no primary source

ADR-012 L94 drops multi-round questioning with the sentence: "ไม่เอาการซักถามหลายรอบ: ผู้สร้างไม่ชอบถูกถามมาก". It has no quote marks, no date and no source. I grepped `docs/`, `.claude/skills`, `.claude/hooks` and the memory folder for `ถามมาก|ไม่ชอบถูกถาม|ถามเยอะ|too many questions`. The only hits are this line and the first review, which quotes it. The first review's root cause 3 rests on this decision (review L13, L43, L69, L90). Only the owner can say whether they ever said it.

### 1.7 The bot reads the repo-root skill descriptions

This is still true and matters for the new skills. ADR-012 L31 says sessions started in `bot/` load `.claude/skills/` from the repo root. The official skills page confirms it: project skills load from the start folder and from each parent folder up to the repository root (https://code.claude.com/docs/en/skills).

- The guard refuses the `Skill` tool for the bot (`tests/guard-test.ts:267`, `['R-8 Skill', 'Skill', { skill: 'x' }, 'block']`). So the bot cannot run a skill.
- But every new skill description still takes space in the bot's context on every turn.
- `lib/store.ts` sets no `skillOverrides` for the bot.
- The same page documents `skillOverrides` with `"name-only"` and the 1% listing budget. Whether a project-level override in `bot/.claude/settings.json` would hide root skills from the bot is UNVERIFIED.

---

## 2. Users, real use and "cases thought ahead" in the ADRs

**Answer.** No ADR says who uses the bot day to day. The people who appear are:

- the two owners, through the settings web app;
- "คนในห้อง" (room members);
- strangers asking to pair;
- people who hold a role but have DMs off;
- "dev" as a worker.

No ADR describes a game-studio member's day or a goal such as "find out what happened last night". **Almost every scenario that starts from a person traces back to a dated owner quote.** The few that an AI session thought of without being asked are small interface choices in ADR-004's "values the session picked" table.

### 2.1 Table by table: the "กรณีที่คิดเผื่อ" rows

The first review says every row is a case of the system breaking (review L62). **That is overstated.** Several rows start from a person's action. But each of those rows asks how the system stays safe or consistent, never what the person is trying to get done.

**ADR-005 L172–208 (29 rows)**

| Kind | Rows | Count |
|---|---|---|
| Starts from a person's ordinary action (owner on the page, or a Discord user) | 3 (several people send at once), 6 (a new message while the bot works), 9 (someone types in the bot's terminal), 10, 11, 12, 13, 16, 20, 25, 26, 27 (owner actions on the Roles and web pages), 29 ("ใช้จากมือถือ") | 13 |
| Attack or permission default | 1, 4, 5, 24 | 4 |
| System, failure or operations | 2, 7, 8, 14, 15, 17, 18, 19, 21, 22, 23, 28 | 12 |

Only row 29 is about the setting a person uses the system in (a phone), and its answer is one line: "ต้องใช้งานได้ เพราะเข้าผ่าน Funnel ได้" (L208).

**ADR-013 L54–86 (29 rows), written after the creator asked "พยายามคิดเผื่อ use case อื่นที่จะเกิด" (L3)**

| Kind | Rows (by line) | Count |
|---|---|---|
| A person's action or behaviour | L60 (owner sets a model above the bot's), L63 (asks for a round over the daily limit), L64 (nobody answers a question, then someone starts a new round), L65 (a non-Admin starts a round), L67 (private repo with no token yet), L70 (a repo added mid-round), L79 (moving to a new PC) | 7 |
| Volume from real activity | L73 (more than 400 messages, 100 forum posts or 300 KB), L83 (forum over the cap) | 2 |
| Attack or security | L69, L74, L75, L76, L77, L80, L82, L85 | 8 |
| Failure or system | L58, L59, L61, L62, L66, L68, L71, L72, L78, L81, L84, L86 | 12 |

No row asks who reads the summary, when, on what device, or what they do next. The creator asked for use cases and got mostly failure cases. That is the complaint in this round, shown in one table.

### 2.2 Other places where an ADR talks about people

**ADR-001**
- L4. A real pain, from the owner's quote: "ไม่ควรมานั่งก๊อบไอดีใส่ ล็อกอินด้วย discord จริงๆ".

**ADR-002**
- L4. A use goal, from the owner's quote: "สลับ session หลักไปทำ Blender ได้". It was never carried out: Blender is deferred in `archive/ROADMAP-autonomous-run-2026-11-04.md:92`.
- L14. Two owners editing at the same time. Source: GAPS UI #2.
- L136, L138. ANKIDUN's reasoning about use: "ค่าตั้งค่าเยอะจนซับซ้อนและทำให้คนใช้สับสน ... ฟีเจอร์บางอย่างจะไม่ได้ถูกใช้ตลอด". His rule: "ช่องจะอยู่บนเว็บได้ต่อเมื่อ owner ต้องตัดสินใจเองในการใช้งานปกติ". **This is the one usage test in all the ADRs that is still enforced in code** (`tests/settings/settings-fields.test.ts:72–74`).
- L170. A trade-off from a person's point of view, written by the AI: "owner ที่อยู่นอกบ้านปรับ 34 ค่านี้จากหน้าเว็บไม่ได้".

**ADR-003**
- L13. The worker flow, which is a real dev workflow: the dev runs `/director-inbox`, picks a task and confirms each step. Reasons given: "ไม่มีอะไรรันบนเครื่อง dev โดยไม่มีคนเห็น ไม่กินโควตาเบื้องหลัง". This came from the ANKIDUN decision of 2026-11-04.
- L17. "owner ขอให้ DM น้อยที่สุด" (owner-originated).

**ADR-004**
- L9. ANKIDUN's reason: "อยากได้ระบบคำสั่งเดียวที่ใช้ง่ายกว่าการปรับทุกอย่างบนเว็บ".
- L49. People on phones with embeds turned off. Source: "ตามที่ ANKIDUN สั่ง".
- L88 and L167. Room members should know when the bot is reading: "คนในห้องควรรู้ว่าบอตกำลังอ่าน" (no named source). It is carried into L221 and ADR-013 L20 as "หลักที่ยังอยู่คือคนในห้องต้องรู้". This is a real people principle, and the only live copy outside ADRs is in `HANDOFF-progress-settings.md`.
- L100. A stranger gets the plugin's English pairing text telling them to run a Claude Code command they cannot run. The creator found this on 2026-11-10 after trying it.
- L158, L164, L191. Choices the AI made on its own initiative:
  - "owner ที่สั่ง `/on` แล้วพูดแล้วบอตไม่ได้ยินจะไม่รู้ว่าทำไม"
  - "ตรงกับสิ่งที่คนเห็นตอนสั่ง"
  - "คนที่ปิด embed ต้องรู้เหตุผลว่าทำไมถูกปฏิเสธ"
- L215–217. People who hold a role but have DMs off kept being counted as new pairing requests. Creator order, 2026-11-10.

**ADR-005**
- L164. A real complaint: "owner ตั้งอะไรไม่ได้และไม่รู้เลยว่าเข้าถึงไฟล์ไหนได้" (creator, 2026-11-11).
- L215. "ตัวหนังสือรกตา ดูไม่สวย" (creator, 2026-11-06).
- L252. A real trial with ANKIDUN on 2026-11-10.

**ADR-006**
- L26, L54, L61. The owner's phone over Funnel. The measurement step asks the creator to "เปิดจากมือถือจริง ... แล้วเล่าว่ารู้สึกอย่างไร". This is the only step in any ADR that measures how something feels to use.

**ADR-007**
- L3. "ตามหลักการใช้จริง ... ไม่ practical" (creator).
- L20. Eye travel of about 1,000 px between a setting's name and its control.
- L133. A keyboard user should not have to tab through 12 menu items. AI-originated, from accessibility practice.
- L146. The creator asked why DM access and the approve button cannot be separated.
- L78, L112. All checks ran on made-up data: "ยังไม่ได้ ... ดูบนข้อมูลจริงของผู้สร้าง".

**ADR-008**
- L3. "ไม่ใช้ยากไปหมดหรอ" (creator).

**ADR-009**
- L27. The real window width (about 890 px) was found only after the owner opened the app in the browser pane. The ADR's own lesson: "ขนาดที่ตรวจต้องรวมขนาดที่ owner ใช้จริง".

**ADR-013**
- L15. "ทุกอย่างแทบจะเขียนซ้ำทุกที" (creator).
- L20. "sharezone บอทอ่านไม่ได้ ต้องแก้ให้อ่านได้ทุกที่" (creator). This is a real team habit: the team posts in a forum channel.

**ADR-010, ADR-011, ADR-012**
- No end users. ADR-012 treats the creator as the reader of AI docs: "บางที ai ไม่ใช้จริง" (L3).

**Pattern.** Each time the docs got closer to real use, it was because the owner reported something from real use: the 890 px window, the forum, the pairing text, DM-off members, "รกตา". There is no place to write these down as standing knowledge about users, so each one stays as an incident inside one ADR.

---

## 3. One section per ADR

### ADR-001 — Login with Discord, and the start of the settings-app rework

- **Decided:** option A, Tailscale Funnel plus Discord OAuth2 with PKCE through `oauth4webapi`. The owner approved it on 2026-11-04 (L3). P1 (`39a371a`), P2 Hono (`1403354`) and P3 Funnel (`12c7b1b`) are done, and Cloudflare is off (L3).
- **In force: yes.** Checked against:
  - `settings-app/lib/oauth.ts:1` (PKCE S256), `:49` (`scope identify`), `:51–52` (S256 challenge), `:63` (`oauth.ClientSecretBasic`);
  - `settings-app/package.json:7–8` (`hono` 4.13.16, `oauth4webapi` 3.8.8);
  - `funnel-status` shows Funnel running in front of `127.0.0.1:7879`;
  - `tunnel-status` shows no Cloudflare tunnel.
  - The Cloudflare quick tunnel is **still in the code** as an opt-in web field (`lib/settings/schema/remote.ts:23–25`, `remote.enabled`, "เข้าถึงจากทุกที่ (Cloudflare)"). So "Cloudflare ปิดแล้ว" describes the current state, not the code.
- **Facts a session still needs:**
  - L11: "Quick Tunnel เปลี่ยน URL ทุกครั้งที่เริ่มใหม่ **จึงทำ OAuth จริงบน Quick Tunnel ไม่ได้**". The schema repeats this to users (`remote.ts:18`). It also lives in HANDOFF, RESEARCH and SYSTEM-MAP (grep `trycloudflare|Quick Tunnel`).
  - L35: trust comes from the socket, not a header. A local key works only on the local listener. Code holds this; not grepped as prose in live docs.
  - L80: Discord's public client (PKCE without a secret) is still unverified, so P1 uses the client secret. This is also in HANDOFF (grep `Public Client`).
- **History only:** the options table (L15–19); Arctic's deprecation (L21); the owner's manual steps (L53–61), done on 2026-11-04 (L55) and repeated for a new PC in ADR-008 L61–63; the pros and cons (L63–73).
- **False now:**
  - L44, "หน้าเว็บ: คงแบบไม่ต้อง build". ADR-005 replaced it with an Angular build (ADR-005 L4, L15, L212).
  - L45, `public/js/`. That vanilla-JS split was deleted with the old pages (ADR-005 L214).
- **Users:** L4 (see §2.2).

### ADR-002 — One schema, projector, botctl, workspaces (plus ANKIDUN's cut of the web pages)

- **Decided:** the owner answered "Accept all" to 6 recommendations on 2026-11-04 (L3, L119). ANKIDUN amended it on 2026-11-05: 11 pages, settings marked `internal` (L132–173), and "**ผู้สร้างยังไม่ได้ตรวจ**" (L134).
- **In force: partly.**
  - **Built:**
    - one zod schema with `.meta()` in `lib/settings/schema/*.ts`;
    - `$schemaVersion`, now **6** (`lib/settings/meta.ts:8`; the ADR says v1–v5 at L29, and ADR-004 L145 moved it to 6);
    - botctl with a journal in `.local/botctl.json` and 6 switches an hour (`lib/botctl.ts:3`, `:25`, `:30`);
    - `workspacesRoot = %USERPROFILE%\DiscordBotWorkspaces` (`lib/store.ts:286`);
    - audit retention of 90 days (`lib/settings/schema/logs.ts:12`);
    - the `internal` flag with a test-held field list (`tests/settings/settings-fields.test.ts:75–86`);
    - projectors as pure functions, in one file `lib/project.ts` (header L1–3), not in the `lib/project/*` folder the ADR names.
  - **Decided, not built:**
    - `reconcile()` replacing `ensureLockdown`/`syncHooks`/`syncOwners`/`applyTriggers` (L35). All three surviving functions are still in `lib/store.ts:393`, `:558` and `:633`.
    - The restart badge comparing hashes in `.local/launched.json` (L37). The code still compares times (`server.ts:252–256`, `lib/store.ts:546` `markRestartNeeded`). Recorded as "Not done; the time-based badge stays" in `archive/ROADMAP-autonomous-run-2026-11-04.md:80`.
    - Budgets (#2) and idle-reset (#6). No such keys exist in `lib/settings/schema/*.ts` (grep `budget|idleReset|idle-reset`).
    - Phase H. `discord-bot.ps1:814` adds only `--no-chrome`. There is no `--strict-mcp-config`, no `--setting-sources` and no `blockWritesOutsideWorkingDirectories`.
    - Blender MCP (#5): deferred (`archive/...:92`).
    - Moving the coordinator out of the repo (#4): built as a button, not done (`archive/...:89`). The bot still writes into the repo's `bot/.claude/` (git status shows `bot/.claude/progress-settings.json` untracked there).
    - Per-workspace model and effort: not built (`archive/...:93`).
    - Untracking `bot/.claude/settings.json` (S3, L107): not done (`archive/...:79`).
- **Facts a session still needs that live nowhere else** (grepped across live docs: `docs/*.md` without the ADRs, `docs/gaps/`, `.claude/skills/`, `settings-app/web/CLAUDE.md`, `bot/CLAUDE.md`):
  - L27–28. The PATCH contract: "PATCH ส่ง `{path, from, to}` ต่อช่อง: ปฏิเสธเฉพาะช่องที่ค่าปัจจุบัน ≠ `from` (409)" and "ความเสี่ยง `high` ต้องยืนยัน (428 ...) · `critical` ต้องมาจากคอมนี้ (listener local) เท่านั้น". Code holds it. Prose: not checked elsewhere.
  - L38 and L84. "`access.json` ยังมี 2 ผู้เขียน (plugin + แอป) เป็นข้อยกเว้นที่รู้อยู่" with "write-then-rename". Not found in live docs.
  - L43. The "quiet token" mutes DMs during switches. Not found in live docs.
  - L44. Resume uses the transcript path only, "เพราะ `--resume <id>` ค้นทุกโปรเจกต์ในเครื่อง". Not found in live docs.
  - L69. One Discord token must never run two Claude sessions ("token เดียวกันเปิด gateway ซ้อน ตอบซ้ำและกินโควตาซ้ำ"). The same rule is in ADR-003 L5, ADR-004 L55 and ADR-008 L64, and only partly in HANDOFF:171. This rule is the key constraint on the open "one bot, two machines" goal (ANKIDUN.md:14), so a live doc should hold it once.
  - L86–96. **The security floors list.** It is the only list of its kind; grep for `disableBypassPermissionsMode` finds only this ADR and two research files. **It is partly false (see below) and should be lifted only after correction.**
  - L123. Why the workspaces root sits in the user profile: "`C:\Discord Project` สืบทอดสิทธิ์ "Authenticated Users: Modify" จาก `C:\`". Not found in live docs.
  - L136–138 and L175–180. The usage rule for web fields. It lives in the test comment (`settings-fields.test.ts:72–74`) and HANDOFF:160. Keep it, because it is a real "think about the person" test.
  - L182–196. Where each internal setting is stored. The code holds it in `.meta({store, at})`, e.g. `remote.ts:25`. A table is optional.
- **History only:** the options table (L61–71); the phase plan and its test counts (L98–115); the rollback commit list (L198–214), useful only to whoever reverts.
- **False now:**
  - L90: "`disableBypassPermissionsMode: "disable"` เสมอ". It is not set anywhere: no hit in `settings-app/lib`, `hooks`, `discord-bot.ps1` or the bot's two settings files. The floor exists in another form: the permission-mode enum in `lib/settings/schema/bot.ts:10`, `:63`, plus the allowlist check in `discord-bot.ps1:809`.
  - L92: "`enabledPlugins` = Discord เท่านั้น". This is set only in the template for a new workspace (`lib/workspaces.ts:64`). `applyLockdown` (`lib/store.ts:494`) does not re-apply it. The current bot file does contain the key.
  - L37: the hash badge (decided, not built; see above).
  - L144–155: "11 หน้า", "17 ช่อง", "บนเว็บ 14 ค่า และ `internal` 32 ค่า รวม 46 ค่า". The test now holds **21 on the web and 34 internal, 55 in all** (`settings-fields.test.ts:76–86`). New fields include `bot.advisor` and the `director.progress.*` group.
  - L180 and L200: the recipe "`PAGE_OF_GROUP` + `renderGroup` หรือ `store.leaf`". `renderGroup` is gone; it was the vanilla-JS renderer. `PAGE_OF_GROUP` survives in `web/src/app/core/settings/schema.ts:127`.
  - L115: "W1 ... W2 ... ทำบนเครื่อง dev แล้ว ยังไม่ deploy". This is out of date: v0.6.0 merged everything (VERSIONS.md:13).
  - L100: "deploy ด้วย `tests\restart-check.ps1`". Still the command, but HANDOFF §2 rule 10 says Claude may not run it, while memory says Claude deploys through `tests\detached.ps1`. That conflict belongs to the HANDOFF review; noted here only.
- **Users:** L4, L14, L136–138, L170 (see §2.2).

### ADR-003 — Director ↔ worker channel, the `memory` repo, the director admin pages

- **Decided:** by ANKIDUN as owner on 2026-11-04 (L3). Design written for ROADMAP 2.1 on 2026-11-05 (L26). Admin pages reduced on 2026-11-05 by ANKIDUN, "ผู้สร้างยังไม่ได้ตรวจ" (L103).
- **In force: yes, for the queue and the worker kit.**
  - `worker-kit/skills/director-inbox/SKILL.md:5` has `disable-model-invocation: true` and `:6` has `allowed-tools: Bash(gh issue list:*), Bash(gh issue view:*)`, matching L61–62.
  - `worker-kit/memory-repo/` has `.github/`, `templates/`, `notes/` and `README.md`, matching L91.
  - Guard: `git add` only under `notes/` (`hooks/guard.ts:166`, `:726`); `git commit -m <one word>` (`:720`).
  - `GH_TOKEN` reaches the bot through its environment (`discord-bot.ps1:774–777`; `lib/child-env.json` "about").
  - `director.memoryRepo` and `director.workers` are still web fields (`settings-fields.test.ts:77`).
  - **Decided, not built:** scheduled reports to one owner-chosen channel, off by default (#7, L17). The director schema has no such key (`lib/settings/schema/director.ts`).
- **Facts a session still needs:**
  - L5. "ห้ามมีพอร์ตของ worker เปิดสู่ internet". This is a design constraint for the director goal; not checked elsewhere.
  - L11 and L13. Why there is a GitHub-Issue queue and no auto-polling: "ทำตามข้อความใน Issue โดยไม่มีคนดู = เสี่ยง prompt injection". This shapes every future "director hands work to devs" design, and ANKIDUN.md:20 offers it as option A against OpenClaw nodes (L21).
  - L14 and L70. Report size limits (5 MB per image) and the plugin's limit of 25 MiB and 10 files per message.
  - L23. The token "ยังไม่ตรงข้อนี้", still true and still open (also `gaps/director-memory.md:7`).
  - L85. "เมื่อบอตมี `GH_TOKEN` ของ `memory` แล้ว gh ใน repo โปรเจกต์ที่เป็น private จะอ่านไม่ได้". This has a consequence for game repos; ADR-013 #6 then gave game repos their own token, held by the app.
- **History only:** the 2.1 design detail now carried by `worker-kit/` (L30–72); the admin-page table (L101–112).
- **False now / out of date:**
  - L99: "สั่งงานจาก Discord (`/progress-*`, dispatch: Stage 3)". `/progress-record` now exists as a bot procedure (`bot/.claude/progress-record.md`), and the real slash command is "ยังไม่ทำ" (ADR-013 L24).
  - L15 and L110: the Claude-account page. Gone from the menu; `lib/account.ts` remains for an overview warning. This is accurate.
- **Users:** L13 (the dev workflow) and L17 (fewest DMs). These are the closest any ADR comes to a user workflow, and both came from owner decisions.

### ADR-004 — One slash-command system, rooms that are really closed, two-layer notices, cards, log summary

- **Decided:** 2026-11-05 by ANKIDUN (L3–4). Extended by the creator on 2026-11-10 (L98, L100, L102, L104, L215) and on 2026-11-11 (L219).
- **In force: yes, with additions.**
  - Commands `on`, `off`, `clear`, `help` (`lib/slash.ts:42–57`), **plus `/status`** (`:56`), which the ADR does not list.
  - 60 minutes by default, 1–480 (`lib/settings/schema/listen.ts:5`, `:8`).
  - `$Permissions = 274878016576` (`discord-bot.ps1:192`).
  - IDENTIFY ceiling 100 with a reserve of 200 (`lib/gateway.ts:23–26`).
  - Sweep of 50 messages every 5 minutes, first after 60 s (`lib/system-dm.ts:22–24`).
  - `noticeAllowed` and then `noticeRecipients` (`lib/notices.ts:101`, `:111`).
  - `knownAsks` (`lib/pairing.ts:115`).
- **Facts a session still needs** (live-doc grep results in brackets):
  - L39: "plugin ทิ้งข้อความจากบอต และไม่ส่ง slash ให้ Claude ... **คำสั่ง slash ปลุก Claude ไม่ได้**". [Also SYSTEM-MAP.] This is the root of ADR-013 #9.
  - L40–42: closed room = no entry in `access.groups`; threads count as their parent room; the plugin re-reads `access.json` on every message. [`requireMention`, the grace period: SYSTEM-MAP, LOCAL-RUN.]
  - L43 and L61: Discord's limit of 1000 IDENTIFY in 24 h resets the token; our ceiling is 100. [`IDENTIFY`: SYSTEM-MAP, LOCAL-RUN, PRODUCTION-CHECK, DEPENDENCIES.]
  - L46: flags 4 = `SUPPRESS_EMBEDS`; cards drop it, while plain login links keep it. [`SUPPRESS_EMBEDS` not found in live docs; `flags 4` only in PRODUCTION-CHECK.]
  - L49: no official doc covers mobile notifications for embed messages, so the content must make sense on its own. [Not found elsewhere.]
  - L64: "`dmPolicy` เป็น `disabled` ... **ไม่ใช่ปุ่มหยุดบอตฉุกเฉิน** ... ปุ่มฉุกเฉินจริงคือการปิดบอต". [Not checked elsewhere.]
  - L85: the room's source of truth is `roomAccess` plus `.local/rooms.json`, and the app overwrites other writers of `groups` within 5 s. [Not checked elsewhere.]
  - L88, L167, L221: the people principle "คนในห้องต้องรู้" (§2.2).
  - L96 and L106: when a system DM may be deleted, and the exception that AI-copied pairing text gets deleted too.
  - L131: plugin state always stays in `~/.claude/channels/discord`, even when `bot.claudeConfigDir` is set.
  - L219–221: the exception for `/progress-record` read rooms, with the reason in ADR-013 #7.
- **History only:** the v0.5.6 merge (L26); the verifier passes (L129, L180); the rollback table (L202–213), which only helps someone reverting; layout v6 migration details (L143–150).
- **False now:**
  - L3: "**ยังไม่เคยทดสอบกับ Discord จริง**". Partly false:
    - the intents-0 gateway reached `ready` and the DM sweep deleted 30 real messages (`gaps/slash-and-dm.md:5`);
    - the creator tried pairing live (L102);
    - the Allow button worked live (ADR-005 L255).
    - Whether `/on`, `/off`, `/clear` or `/help` were ever used is UNVERIFIED: the last record says nobody had used them (`gaps/slash-and-dm.md:5`, as of 2026-11-05).
  - L15 and L23: the command list leaves out `/status` (`lib/slash.ts:56`).
  - L67, L129, L180 cite "กฎข้อ 7 ของ HANDOFF" and "กฎข้อ 13". L211 cites "HANDOFF ข้อ 4". These point at HANDOFF §2 numbering (today rule 7 = dependencies, rule 4 = secrets and logs, matching). **Renumbering HANDOFF §2 in the rework breaks these pointers silently.** The verifier rule cited as "ข้อ 13" now sits inside rule 13 ("Token budget"), HANDOFF.md:106–112.
- **Users:** L9, L49, L88, L100, L158, L164, L191, L215–217. This is the ADR with the most Discord-side people thinking.

### ADR-005 — Roles, named guard rules, Angular web

- **Decided:** by the creator on 2026-11-06 (L3, L9–17). R0–R3 deployed and tried on the real bot on 2026-11-10, part of v0.6.0 (L3). Owner-role change on 2026-11-11 (L164).
- **In force: yes.**
  - The 10 groups and risk levels match `hooks/guard-rules.ts:11–22` exactly. The test fixes the count of 10 (`tests/settings/guard-roles.test.ts:489–491`).
  - `approval: 'ask' | 'auto'` (`lib/settings/schema/roles.ts:36`, `lib/roles/compile.ts:21`).
  - `gateRoleGain` on all three paths (`lib/roles/service.ts:41`, `lib/people.ts:37`, `:91`).
  - Angular `22.2.3` (`web/package.json:12`); Material is now `22.2.4` (`:14`, not 22.2.3).
  - The attachment fix uses `--settings`, not `--add-dir` (`discord-bot.ps1:819–829`).
- **Facts a session still needs that live nowhere else:**
  - L80–87 and L102. How the guard finds the sender: `transcript_path`, entries with `origin.kind = channel`, **all** `user_id`s, the intersection of rights, keyed by `prompt_id`. If no Discord message started the turn, everything stays locked. [`prompt_id` and `files.protected` not found in live docs.] Whoever works on the guard or on director dispatch needs this.
  - L98–100. Measured on Claude Code: deny rules run before the hook, so a hook's `allow` cannot open them; `blockReadsOutsideWorkingDirectories` blocks reads even when the hook allows; a hook's `allow` works in `dontAsk`, untested in `manual`.
  - L106. Why `files.protected` counts as Admin: a role that can write anywhere could rewrite the transcript or policy and make itself Admin.
  - L129. The design's known limit: "สิทธิ์ตามรอบ ไม่ใช่ตามประโยค". A non-entitled person's message stays in context when an Admin speaks next.
  - L161. Raising rights to the critical level only from this PC: "ANKIDUN ตั้งจากเครื่องตัวเองไม่ได้ ต้องให้ผู้สร้างตั้ง หรือแก้กฎนี้". This affects the second owner.
  - L162. Opening the second gate (`blockReadsOutsideWorkingDirectories`) needs a bot restart (confirmed at L253).
  - L222. "**เครื่องที่ deploy ต้องมี Node**" (`toolchain.json:42`, min 22.22.3).
  - L256. The transcript format is internal to Claude Code and may change. That is the risk under the whole role system.
- **History only:** the measurements behind the Angular choice (L21–34); the verifier rounds and token costs (L108–141); the work order (L238–248); the 2026-11-06 strangler migration notes (L212–214).
- **False now / out of date:**
  - L51: "54 จุด นับ 2026-11-06". The current count is UNVERIFIED. The test asserts only that more than 10 named `block()` calls exist (`guard-roles.test.ts:475–485`). My `grep -c "block("` = 18 counts lines, not refusals.
  - L217: "ไม่ใส่ angular-eslint". Still true, but the repo root now has ESLint with typescript-eslint (`package.json:6`, `:22`, `:26`) as a gate (`scripts/ci/checks.ps1:59–63`).
  - L218: the `web/bunfig.toml` exception "เอาออกได้ตั้งแต่ 2026-11-11". Still present (`settings-app/web/bunfig.toml:6–9`). A small cleanup is due.
  - L236: "โค้ดเก่าตั้ง `strict: false`". Not re-checked.
  - L17: item 6 is "รอ ANKIDUN ตัดสินใจ". Still open (ANKIDUN.md:14).
- **Users:** the 29 cases (§2.1), and L164, L215 and L252 (§2.2). The facts from L215 and L224–236 about the web already live in `settings-app/web/CLAUDE.md` ("Less on the screen", "Thai text", "Server calls", "Rules live on the server").

### ADR-006 — Web speed over Tailscale

- **Decided:** 2026-11-10, after the creator said "แก้ที่ต้นเหตุเท่านั้น ไม่แก้ที่ปลาย" and "อ่านเอกสารก่อน ดูเหมือนเรากำลังทำไปแก้ไป" (L3). Deployed in `c02def7` (L78).
- **In force: yes.**
  - `hono/compress` (`server.ts:10`, with the secret-answer exclusion at `:556`).
  - Weak ETag (`server.ts:104`).
  - Budget `800kB`/`1MB` (`web/angular.json:28`).
  - Per-page i18n files (`web/src/app/core/i18n/`, 15 files).
  - `withPreloading(PreloadAllModules)`, `withNavigationErrorHandler`, `withEnabledBlockingInitialNavigation` (`web/src/app/app.config.ts:4`, `:59`).
  - The 200 KB compressed login-page limit is a test (`tests/settings/web-contract.test.ts:144`).
- **Already lifted** into `settings-app/web/CLAUDE.md`: caching classes, the one-round-trip open, the Zod import, the page-size limit and per-page words.
- **Facts a session still needs:**
  - L11–14, L20 and L84–91. Funnel is rate-limited by Tailscale itself and varies 3–10× from day to day. Most of the remaining time is connection setup and round trips through the relay, which our code cannot reduce. Official quote cited: "Traffic sent over a Funnel is subject to non-configurable bandwidth limits".
  - L26 and L54. The real fix is for the owner's phone to join the tailnet (TLS 0.02 s against 0.6 s). "ยังไม่ได้ลองจากมือถือจริง".
  - L59. The measuring method (`nslookup ... 8.8.8.8` + `curl --resolve`).
  - L93. Node's HTTP/2 client gets 421, while browsers do not.
  - The Funnel host `sonyae.tail90a0b5.ts.net` (L54) is confirmed by `funnel-status`.
- **History only:** the before and after numbers (L16–18, L76); the pre-commit verifier table (L63–74).
- **False now:** none found.
- **Users:** L26, L54, L61. The phone-over-Funnel scenario is real, and the step "the creator says how it feels" is unique among the ADRs.

### ADR-007 — UI rework

- **Decided / done:** creator order on 2026-11-10 (L3). Phases 1–3 done 2026-11-10 (L44–46). Font, keyboard and screen-reader work on 2026-11-10 (L116–146). Fixes after the font change on 2026-11-11 (L148–187).
- **In force: partly.** Superseded on style placement by ADR-009, as the note at L173 says. Noto Sans Thai variable `5.3.0` is pinned (`web/package.json:17`).
- **Facts a session still needs:**
  - L29–34. The layout principles: one column of at most 920 px; type sizes 22/16.5/15/13 px; 40 px controls; mobile with no sideways scroll. Partly held by `web-rules.test.ts` "one look for every page" (L77) and the look check. Not checked as prose elsewhere.
  - L125. The browser breaks the word "บอต" wrongly ("ขอ|งบอต") because the word is missing from its dictionary.
  - L142. Not tried with a real screen reader. Facts moved into tooltips cannot be reached by keyboard.
  - L146. The plugin uses one list for DMs, buttons and who may press them, so the page cannot separate DM access from the approve button. ADR-004 L217 has the related rule.
- **History only:** the inventory with its sizes (L7–16); the per-phase change tables (L61–72, L86–102, L154–167, L179–185).
- **False now:**
  - L16 and L44: "ค่าออกแบบทั้งหมดอยู่ไฟล์เดียวคือ `settings-app/web/src/styles.scss`". Now split under `src/styles/` (7 files: `_tokens.scss`, `_base.scss`, ...), per ADR-009 L45–48.
  - L171: "`bun run lint` รายงาน 46 ข้อ". Lint is now a gate (`scripts/ci/checks.ps1:59–63`). `tests/tools/claude-settings.test.ts:201–202` says "the linter became a gate and they were fixed".
  - L13: "12 หน้า". `web/src/app/features/` has 12 folders including `login`. Page counting differs between ADRs (ADR-002 says 11 menu pages), so a live doc should hold one number. Not resolved here.
- **Users:** L3, L20, L133, L146, L78/L112 (made-up data only).

### ADR-008 — Moving to a new PC with one command

- **Decided / done:** creator order on 2026-11-10 (L3). Fixes after the large audit on 2026-11-10 (L79–85).
- **In force: yes.** `scripts/machine.ps1`, `export-settings.cmd`, `setup-new-pc.cmd` and `check-machine.cmd` all exist. `bundleEntry` is at `settings-app/lib/machine.ts:31`. Node's minimum is in `toolchain.json:42`, git's at `:43`.
- **Facts a session still needs:**
  - L11–18. Why Docker was rejected:
    - the guard is written for Windows paths;
    - the bot must reach real folders;
    - the bot runs on PowerShell 5.1, Startup and Funnel;
    - Docker needs WSL2.
    - The ADR adds: "การประเมินนี้มาจากการอ่านโค้ดของเรา ไม่ได้ลองรันใน Docker จริง". [`Docker` not found in live docs.] This reasoning matters for the open "one bot, two machines" question.
  - L36–43. Secrets never go into the bundle, and why: a bundle someone carries around can leak, and a token inside it gives control of the bot.
  - L47–53. Import rules: the bundle is untrusted data from another machine.
  - L64. "**ปิดบอตที่เครื่องเก่าก่อนเปิดที่เครื่องใหม่** token เดียวสองเครื่อง บอตจะตอบซ้ำสองรอบ".
  - L74. "**ยังไม่เคยย้ายเครื่องจริง**". Still true (HANDOFF.md:36).
- **History only:** the eight manual steps before this work (L7); the test counts (L68).
- **False now:**
  - L62: "ใส่ความลับด้วย `setup-token.cmd`, `setup-discord-login.cmd`, `setup-memory-token.cmd`" (three). There is now a fourth, `setup-game-token.cmd` (it exists at the repo root; ADR-013 L17, L79).
  - L69: "git 2.55.0.5 ต่ำกว่ารุ่นขั้นต่ำ 2.56.0.4". Resolved: `git --version` gives 2.56.0.windows.4, and HANDOFF.md:150 says "Git for Windows ถึงขั้นต่ำ (2.56.0.4)".
- **Users:** L3 (the owner's ease of moving).

### ADR-009 — The look check, and where styles go

- **Decided:** 2026-11-11, creator: "อันไหนเป็น best practice ใช้วิธีนั้นเลย ให้อิสระเต็มที่" (L3). It replaced one rule of ADR-007 (L53).
- **In force: yes.**
  - `@playwright/test` 1.64.1 (`package.json:19`).
  - `look` and `flow` scripts (`package.json:9–10`).
  - `tests/look/lint.ts`.
  - Seven files under `web/src/styles/`.
  - `RESTYLED` (`tests/settings/web-rules.test.ts:75`).
  - In `checks.ps1` (L79–85 of that script).
  - CI runs it (amended at L73).
- **Already lifted** into `settings-app/web/CLAUDE.md`: where styles go, the class-name collision rule, `RESTYLED`, the three viewport sizes and the commands.
- **Facts a session still needs:**
  - L27. The lesson "ขนาดที่ตรวจต้องรวมขนาดที่ owner ใช้จริง". The 900 px size came from the owner's real browser-pane width. This is a principle about people, not only about testing.
  - L34–39. One-time install per machine: 277 MB of browser in `%LOCALAPPDATA%\ms-playwright`, without touching Edge or Chrome.
  - L77. "เครื่องของ ANKIDUN ต้องติดตั้งครั้งแรก ... ไม่อย่างนั้นข้อนี้จะ SKIP ตอนเขา push". Not checked elsewhere.
  - L16. Edge headless was rejected because it logs the owner's Microsoft account into a new profile (it cites HANDOFF §9, now TRAPS).
- **History only:** the proof runs (L32); the move verification "10,822 ชิ้น ... ต่างกัน 0" (L50); the real-data figures (L65).
- **False now:** none. The open items at L74–76 are still open: six pop-ups, light mode and pixel diffs are not in the check (not re-verified).
- **Users:** L27, L63 (real data, in the creator's own browser).

### ADR-010 — Test coverage and CI

- **Decided:** 2026-11-11, creator: "github ci ต้องละเอียดมากๆ งานนี้ห้ามผิดพลาด", and "ให้ใช้ agent ไม่เกิน 1 ตัว" (L3).
- **In force: yes.**
  - `scripts/ci/coverage.ts`, `tests/coverage.json`.
  - 32 files in `tests/mutations/`.
  - `bun run mutate` (`package.json:11`).
  - `tests/flow/`.
  - `PSModuleAnalysisCachePath` in `lib/child-env.json`.
- **Facts a session still needs:**
  - L33. Bun's `--coverage` counts only files a test opens, so the project has its own gate with per-file floors that may only rise.
  - L34. On CI, Playwright runs with one worker and the browser is not cached.
  - L36. "เทสต์ใหม่ทุกกลุ่มต้องเคยล้มกับโค้ดที่ผิดอย่างน้อยหนึ่งแบบ". Already in skills, TESTING.md and DEVOPS (grep `mutate`).
  - L70–72. The GitHub slowness root cause (`PSModuleAnalysisCachePath`). Already in DEVOPS, TRAPS and VERSIONS.
  - L74. `RUNNER~1` short paths on CI. In TRAPS.
  - L86. `oauth.test.ts` pins `oauth4webapi` 3.8.8 behaviour: read the changelog before changing the test.
- **History only:** the baseline (L5–19); the plan (L21–29); the per-phase results (L44–81).
- **False now:**
  - L42: "`/advisor` เป็นคำสั่งที่ผู้ใช้เปิดเอง AI เรียกเองไม่ได้". The sentence is scoped to "ในรอบนี้", but read as a general fact it is false today. This session has an advisor tool, and ADR-013 L30 records the bot calling the advisor tool 4 times.
  - L76: "ESLint ยังไม่เป็นด่าน". It is a gate now (`scripts/ci/checks.ps1:59–63`). The ADR never recorded the change.
  - L61: thresholds "ยังต่ำกว่า 90". Superseded inside the same file at L75.
- **Users:** none.

### ADR-011 — Splitting `server.ts`

- **Decided:** 2026-11-11, creator asked about "ไฟล์อัดแน่น" (L3). Deployed from `eae8e64` (L41).
- **In force: yes.** `settings-app/routes/{app,access,remote,workspaces,types}.ts`, `lib/people.ts` and `lib/requests.ts` all exist. Route files do not import `server.ts` (L20; not re-grepped).
- **Facts a session still needs:**
  - L7 and L20. The pattern: `server.ts` builds one `api` router and passes server-only things into the route files as values.
  - L26 and L39. Why `fullState` and the HTTP gate stayed: moving them changes the start order. Also in `gaps/testing.md` (grep `fullState`).
  - L31. `server-routes.test.ts` reads every file in `routes/`, so a new route file is tested without adding names.
  - L41. "เส้นทางเขียนยังไม่ได้ลองบนแอปจริง".
- **History only:** the move method (L24); the checks (L28–35).
- **False now:** the line counts at L11–17. `wc -l` now gives:

  | File | ADR says | Now |
  |---|---|---|
  | `server.ts` | 779 / 774 | 793 |
  | `routes/access.ts` | 99 | 100 |
  | `routes/workspaces.ts` | 74 | 95 |
  | `routes/types.ts` | 15 | 16 |
  | `lib/people.ts` | 108 | 127 |

  `routes/app.ts` (114), `routes/remote.ts` (108) and `lib/requests.ts` (55) still match.
- **Users:** none.

### ADR-012 — Skills and docs reorganised for AI sessions (the regime this rework replaces)

- **Decided / done:** creator order on 2026-11-11, "ควร rework skill เราหรือ doc ให้ตรงตามหลักนี้ทั้งหมด เพราะบางที ai ไม่ใช้จริง" (L3). There were four rounds that day (L46, L82, L107), plus the guard-word decision (L170–172).
- **In force: yes, today.** It is what this rework replaces.
  - `.claude/hooks/session-start.txt` is 1,860 bytes (`wc -c`).
  - The `SessionStart` hook prints it (`.claude/settings.json:18–24`).
  - 8 skills sit in `.claude/skills/`.
  - `INDEX.md`, `GLOSSARY.md`, `tests/tools/docs.test.ts` and `tests/tools/claude-settings.test.ts` hold the structure (§1.3).
- **Facts a session still needs (official-doc facts, checked again this round):**
  - L31. Root skills load into the bot's session. Confirmed on the skills page: project skills load from the start folder and every parent folder up to the repository root (https://code.claude.com/docs/en/skills). This applies to every new skill (§1.7).
  - L34. `disable-model-invocation: true` takes the description out of context, and descriptions are cut at 1,536 characters. Confirmed on the same page: the listing cuts the combined `description` + `when_to_use` text at 1,536 characters. The listing budget is 1% of the context window, and when over budget the least-invoked skills lose their descriptions first; this is configurable with `skillListingBudgetFraction`, `skillOverrides` and `skillListingMaxDescChars`.
  - L33. SessionStart output goes into context and is cut above 10,000 characters. Confirmed on the hooks page (https://code.claude.com/docs/en/hooks), with one correction: above 10,000 characters the output is saved to a file and replaced with its path plus a preview of up to 2,000 characters. It is not simply truncated. The hook also runs on `compact`, `resume`, `clear` and `fork`.
  - L20. Making `pre-release-audit` owner-only (`disable-model-invocation: true`) caused the saved workflow `.claude/workflows/pre-release-audit.js` of the same name to appear in the listing with its old text. **Any new owner-only skill that shares a name with a workflow will hit the same thing.** [`disable-model-invocation` not found in live docs.]
  - L32. Whether the root `SessionStart` hook runs for the bot is "**ยังไม่ได้ทดลองกับบอตจริง**". Still UNVERIFIED.
- **History only:** the before figures (L7–10); the move logs and the per-file tables (L36–168). ADR-012 L84 itself notes that commit `e102574` overstated "อ่านครบ 40 ตัว": 12 were read in full.
- **False now / to reverse:**
  - L94: "ไม่เอาการซักถามหลายรอบ: ผู้สร้างไม่ชอบถูกถามมาก". No primary source (§1.6). It contradicts the owner's complaint in this round.
  - L102: `prototype` rejected as "ไม่ตรงกับงานของโปรเจกต์". The first review (L44) argues it fits design questions. That is a judgement for the owner, not a fact.
  - L176: "ว่า AI เรียก skill บ่อยขึ้นจริงหรือไม่ ยังไม่รู้". Still unknown. The first review counted 2 sessions only (review L39).
- **Users:** the creator as the reader of AI docs (L3, L48).

### ADR-013 — `/progress-record` settings, and what the app does for the bot

- **Decided:** creator order after the first real round, "เริ่มทำจนสำเร็จเลย ห้ามครึ่ง ๆ กลาง ๆ ตามแผน ... พยายามคิดเผื่อ use case อื่นที่จะเกิด" (L3). Written as a living spec ("**อ่านเมื่อ:**", L5). Deployed on 2026-11-12 from `9116176` (HANDOFF.md:12), "**ยังไม่เคยรันกับบอตจริง**" (HANDOFF.md:19).
- **In force: yes (built).**
  - Advisor off by default via `env.CLAUDE_CODE_DISABLE_ADVISOR_TOOL = '1'` (`lib/store.ts:493`, `:508–509`).
  - `outputStyle` defaults to `'default'` (`:516`).
  - `claudeMdExcludes` for `repos/**` (`:491`, `:523–525`).
  - `setup-game-token.cmd` exists.
  - `lib/progress-files.ts`, `progress-report.ts`, `progress-rooms.ts`, `game-repos.ts` and `progress-app.ts` exist.
  - `director.progress.*` fields are on the web (`settings-fields.test.ts:77`).
  - App-written files `bot/.claude/progress-settings.json` and `progress-report.md` exist (untracked, per git status).
- **Facts a session still needs** (most are already in HANDOFF-progress-settings, TRAPS and gaps):
  - L11–12, L30–31. **The bot inherits the PC user's `~/.claude/settings.json`**: `advisorModel: fable` and `outputStyle: Explanatory` leaked into the bot. A project file cannot unset a user key, so the env switch is used. [`advisorModel`/`outputStyle`: also HANDOFF, TRAPS; memory note "bot-inherits-user-claude-settings".]
  - L14, L34. A subagent's shell does not keep its `cd`, so every shell command of a round belongs to the main bot.
  - L20. **The one exception to ADR-004's "closed room = bot sees nothing"**: listed rooms are read by the app after it has posted one notice in the room.
  - L36. "ทุกคนที่บอตตอบอ่านได้ทุกไฟล์ในโฟลเดอร์บอต ไม่มีที่ที่ "เฉพาะคนสั่ง" อ่านได้". This is a design constraint for any per-person feature.
  - L39 and L108–113. The real slash command needs two things the session cannot do alone: the guard must trust a sender from another path (and the guard is paused), and development channels ask for confirmation at start. The plugin drops bot-authored messages.
  - L43–50. What the app writes for the bot, and what the bot does when a file is missing.
- **History only:** the reviewer table (L88–106); the measurement details (L28–39) once lifted.
- **False now:** none found. The "not tried on the real bot" list (L115–126) is still accurate per HANDOFF.md:19.
- **Users:** the cases table (§2.1); L15 and L20 (§2.2). This ADR is the clearest example of the gap the owner complains about: asked for use cases, it produced 29 rows of which 7 start from a person's action and none from a person's goal.

---

## 4. Summary table

| ADR | In force | Facts to lift into live docs | Can stay untouched as a record? | Stale lines |
|---|---|---|---|---|
| 001 Login | Yes (Cloudflare still in code as an opt-in) | Little: L11 and L80 are already in HANDOFF. L35 (socket trust) | **Yes** | L44, L45 |
| 002 Schema, botctl, workspaces | Partly: `reconcile`, hash badge, budgets, idle-reset, H, Blender, coordinator move and per-workspace model decided but not built | L69 one token = one Claude session · corrected L86–96 floors · L38/84 `access.json` two writers · L43 quiet token · L44 resume by path · L123 why the profile folder · L138/177 usage rule for fields (already in test and HANDOFF) | **No**, unless a status line says what was not built and what superseded it | L3 (status), L29 (v1–v5), L35–37, L90, L92, L115, L144–155, L180, L200 |
| 003 Director, workers, memory | Yes for the queue and kit · #7 scheduled reports not built | L5 no worker port · L13 why no auto-polling (needed for the director goal) · L85 GH_TOKEN side effect · L23 token-in-env decision (also in gaps) | **Yes** (add one line: #7 not built; `/progress-*` superseded by ADR-013) | L99 |
| 004 Slash, rooms, notices | Yes, plus `/status` and later additions | L39 slash cannot wake Claude · L46 flags 4 · L49 embeds on phones · L64 not an emergency stop · L85 room source of truth · L88/167/221 "คนในห้องต้องรู้" · the creator-review queue (L3, L152–200) into a "waiting for owner" list | **No**: it is amended in place and cites HANDOFF rule numbers | L3, L15/23, L67/129/180/211 (HANDOFF rule numbers) |
| 005 Roles, guard rules, Angular | Yes | L80–87/102 sender identification · L98–100 hook vs deny facts · L106 · L129 per-turn limit · L161 critical only from this PC · L222 Node on deploy · L256 transcript-format risk · L55 open owner confirmation | **No**: living spec (L164 edited 2026-11-11) | L51 (54, unverified), L218 (bunfig exception past due; "@angular/* 22.2.3" while Material is now 22.2.4 per `web/package.json:14`) |
| 006 Web speed | Yes | L11–14/84–91 Funnel limits, phone on tailnet as the real fix (L26), L59 method, L93 · rest already in `web/CLAUDE.md` | **Yes** | None found |
| 007 UI rework | Partly (style placement superseded by 009) | L29–34 layout principles · L125 "บอต" line-break · L142 no real screen reader · L146 DM = approve button (plugin) | **Yes**, with the existing L173 note | L13 (page count; "Angular Material 22.2.3", now 22.2.4), L16/L44, L171 |
| 008 New machine | Yes | L11–18 why not Docker · L36–43 no secrets in the bundle · L64 shut the old bot first · L74 never done for real | **Yes** | L62 (three → four setup cmds), L69 (git resolved) |
| 009 Look check, styles | Yes | L27 test at the sizes the owner really uses · L34–39 install · L77 ANKIDUN's machine · rest already in `web/CLAUDE.md` | **Yes** | None found |
| 010 Coverage and CI | Yes | Mostly already in TESTING, DEVOPS, TRAPS · L33 own gate · L86 oauth4webapi pin | **Yes** | L42 (advisor), L61, L76 (ESLint) |
| 011 server.ts split | Yes | L7/20 route pattern · L31 test reads `routes/` · L41 write routes untried live | **Yes** | L11–17 (line counts) |
| 012 Skills and docs | Yes today; **superseded by this rework** once it lands | L31, L33 (corrected), L34 official-doc facts · L20 workflow name clash · L32 untested hook-for-bot · the two tests that pin the structure (§1.3) | **Yes**, as the record of the regime being replaced (the rework's own ADR should say it supersedes 012, especially L94) | L94 (unsourced premise), L102 (judgement), backtick names (L9, L116, L123, L149–163) that tie it to files the rework may delete |
| 013 Progress settings | Yes (built, not run on the real bot) | L11–12/30–31 user settings leak into the bot · L14/34 subagent shell · L20 read-room exception · L36 no private place in the bot folder · L108–113 real-slash blockers | **No**: living spec by design ("อ่านเมื่อ") | None found |

---

## 5. What stayed UNVERIFIED

- Whether `/on`, `/off`, `/clear` or `/help` have ever been used on the real server since 2026-11-05. I did not open `logs/`, by rule.
- The current number of named refusal points in `guard.ts` (ADR-005 L51 says 54).
- Whether a project-level `skillOverrides` in the bot's settings would hide the repo-root skills from the bot.
- Whether the repo-root `SessionStart` hook runs in the bot's session (ADR-012 L32).
- Whether the owner's phone was ever put on the tailnet (ADR-006 L54).
- Whether ADR-005 L236 ("old code `strict: false`") is still true.
- Whether route files still do not import `server.ts` (ADR-011 L20).
- The open items of ADR-009 L74–76.
- "Not checked elsewhere" in §3 means I did not grep for that fact in live docs. "Not found in live docs" means I grepped and found nothing.
- Who first wrote "คนในห้องควรรู้ว่าบอตกำลังอ่าน" (ADR-004 L88): ANKIDUN or the implementing session.

