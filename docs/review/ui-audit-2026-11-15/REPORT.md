# ผลตรวจลึกทุกหน้าของแอปตั้งค่า (2026-11-15)

รายงานนี้บอกสิ่งที่พบ ไม่ใช่กฎ · ผู้ช่วย 12 ตัว (ผู้หา 6 กลุ่ม แต่ละกลุ่มมีผู้คัดค้าน 1 ตัว) อ่านโค้ดที่ deploy เมื่อ `72b2836` และรูปของ `bun run look` · ไม่มีใครรันแอป เทสต์ หรือ Discord จริง ทุกข้อจึงมาจากการอ่านโค้ด ยังไม่ได้ทำซ้ำ · ใช้ 1584K token

ข้อที่แก้แล้วและข้อที่ยังรอ อยู่ใน [ADR-019](../../ADR-019-servers-accounts-no-fixed-values.md)

## สรุป

พบ 53 ข้อ: หนัก 4 · กลาง 21 · เบา 28 · ผู้คัดค้านตีตก 1 ข้อ

## กลุ่ม A: director and workers pages

| ข้อ | หนักแค่ไหน | หน้า | สิ่งที่พบ | ที่ไหน |
|---|---|---|---|---|
| A1 | medium | ตั้งค่า director / เตรียม repo memory | Changing the memory repository moves the old clone first, then a failed clone hides that it was moved | settings-app/lib/memory.ts:207,215,218,239; settings-app/web/src/app/features/director/director.store.ts:58 |
| A2 | medium | ตั้งค่า director / ห้องที่อ่านทุกรอบ | If Discord cannot be asked (wrong bot token, Discord down, another server), the room list hides the error and shows bare ids | settings-app/lib/progress-app.ts:40,44; settings-app/web/src/app/features/director/progress-cards.ts:276-305 |
| A5 | medium | ตั้งค่า director / ฟอรัม (เลือกเอง) | A forum with 300 posts and no tags can only be picked from one long list of checkboxes | settings-app/web/src/app/features/director/forum-picker.ts:37-41; settings-app/lib/progress-rooms.ts:308,316 |
| A3 | low | ตั้งค่า director / พร้อมใช้ /progress-record ไหม | A room deleted after it was told is called a passing failure that will clear by itself | settings-app/lib/progress-rooms.ts:394; settings-app/web/src/app/core/i18n/director.ts:64 |
| A4 | low | ตั้งค่า director / ฟอรัม (เลือกโพสต์ที่อ่าน) | A forum can be saved so that a round reads none of its posts, and the page still says ready | settings-app/lib/settings/schema/director.ts:96-100; settings-app/web/src/app/features/director/forum-picker.ts:26-36; settings-app/web/src/app/features/director/progress-cards.ts:360-363; settings-app/web/src/app/features/director/director-ready.ts:73-81 |
| A6 | low | ตั้งค่า director / เตรียม repo ของเกม | One game token for every game repository, so private repos under two owners cannot both be read | settings-app/lib/game-repos.ts:23,29-35; discord-bot.ps1:465-478; settings-app/lib/settings/schema/director.ts:147-156 |
| A7 | low | ตั้งค่า director / เตรียม repo ของเกม | A repository whose last pull failed shows a red pill that reads "พร้อม" | settings-app/web/src/app/features/director/progress-cards.ts:223 |

**A1** ใครเจอ: The creator names a new private memory repo and presses "เตรียม repo memory" before replacing the token. Step 2 of the card tells him to make a token for that one repo only, so the token he has does not open the new repo. The app checks only that a token file exists (207), moves the old clone into memory-previous (215), and then the clone fails (218). The exception skips `return {...moved}` (239), so he sees only "GitHub ไม่รับ token...". Nothing tells him his old clone is gone from the bot folder or where it went. The press has no confirmation (store uses api.send, not withConfirm), and the setting's confirm only says Issues will be pushed there.

ทางแก้ที่เสนอ: Ask GitHub about the new remote with git ls-remote and the current token before setAside, and stop without moving anything if it refuses. If the move has already happened, put the memory-previous path in the error text. Also add a withConfirm on the button, saying that the old clone will be moved and where.

**A2** ใครเจอ: The owner opens the page while the bot token is wrong or Discord is failing, with rooms already ticked. guildRooms throws, the error goes into `error`, and every listed room becomes a row named by its 17-digit id with kind 'text' (44). The card shows `error()` only in the empty state (305), so he sees a list of numbers and no reason. A room deleted in Discord looks the same and has no "deleted" label. A listed forum shows a ticked "แจ้งในห้องนี้ว่าบอตอ่าน", because it is taken for a text room (wantsNotice(undefined,false) = true).

ทางแก้ที่เสนอ: When `error` is set, show it as a warn notice above the list. Mark a listed row that is missing from guildRooms with "ไม่พบใน Discord แล้ว: เอาติ๊กออกแล้วบันทึก", and hide its notice and forum controls.

**A5** ใครเจอ: The creator wants a handful of posts from a 300-post share-zone, on his phone. He gets 300 checkboxes with only the post title. There is no search box, no date, no author, no select-all or clear, and no count of how many are ticked. Artists often give posts similar names. The listing sends name, tags and archived only (308), so the page has nothing else it could show.

ทางแก้ที่เสนอ: Add a filter box above the list, a ticked-count with select-all and clear, and the last-activity date, which postsOf already has as `last`. A filterable mat-selection-list would cover this.

**A3** ใครเจอ: Someone deletes a listed, already-told room in Discord. Every round then gets the error "ไม่พบห้องนี้แล้ว" with no next step (394). The readiness card says "ข้อนี้หายเองเมื่อรอบถัดไปอ่านห้องนั้นได้" (64), which will never happen, so the yellow line stays for good. For the same 404 on a notice, noticeWhy (line 146) does say "เอาติ๊กออกแล้วกดบันทึก".

ทางแก้ที่เสนอ: For a 403 or 404 reading, use the same wording as noticeWhy (what to do, for example untick). Have readiness word a 404 room as "ห้องถูกลบ: เอาติ๊กออก" and not as something that will clear itself.

**A4** ใครเจอ: The owner picks "ตามแท็ก" on share-zone, which has no tags, or ticks no tag. Or he picks "เลือกเอง" and the chosen posts are later deleted. The schema accepts tags mode with an empty list, and chosenPosts then matches nothing. The line under the forum says "อ่านตามแท็ก 0 แท็ก", or "อ่าน 3 โพสต์ที่เลือก" because forumSize counts the saved ids, deleted ones included. The readiness card has no line for this. Rounds then skip the artists' work in that forum.

ทางแก้ที่เสนอ: Have the server refuse tags mode with no tags and posts mode with no posts, and add a readiness line "ฟอรัม X จะไม่ถูกอ่านเลย". Count only posts that still exist, using the picker's readCount.

**A6** ใครเจอ: The owner lists two private game repos with different owners, for example one under his own account and one under the studio's organization. GitHub fine-grained tokens have a single resource owner, and setup-game-token.cmd asks for exactly that (465). Its loop keeps refusing every token until all repos pass (472-478), so he can never save one. If he edits the list after saving, the page instead shows "GitHub ไม่ให้อ่าน repo นี้" for one repo and tells him to replace the token, which would break the other. The field lets him list up to 5 repos from any owners and never says they must share an owner.

ทางแก้ที่เสนอ: Keep one token per owner (for example .local/game-token-<owner>) and pick it by the repo's owner. At minimum, the field's help and the script should say that private repos must share one owner.

**A7** ใครเจอ: With two game repos, one fails its pull (network, token expired, history rewritten). Its state is still 'ready', so the pill text is t.repoState.ready ("พร้อม") while its class is 'off' (red). The owner sees "ready" in red next to an error line and cannot tell whether rounds use this repo or an old copy.

ทางแก้ที่เสนอ: When state is 'ready' and there is an error, show the pill text "ดึงไม่ได้ · ใช้รุ่นเดิม".

สิ่งที่ตรวจแล้วถูกต้อง:

- settings-app/lib/game-prepare.ts:247-254: when a game repo is taken off the list, its copy is removed from the bot folder, so a round never reads a repo the owner dropped.
- settings-app/lib/progress-rooms.ts:360-381: one forum post that cannot be read is named and the rest are still read. Three failures in a row stop the forum, and every post keeps its own read point, so nothing is skipped for good.
- settings-app/lib/memory.ts:185-197: setAside refuses to move the old memory clone while it holds uncommitted or unpushed work, and never deletes anything.
- settings-app/web/src/app/features/director/director.store.ts:32-47: the three status calls use Promise.allSettled, so one failing GitHub or Discord answer leaves the other cards intact and shows its own 'อ่านไม่ได้' line.
- settings-app/web/src/app/features/director/director-ready.ts:65-69: a public game repo is not asked for a token, and a token that is present but refused is reported as refused, not as missing.

สิ่งที่ไม่ได้ดู:

- The phone pictures (director-forum.png is 375x5510, director.png and director-open.png similar) come back too small to read text, so the findings rely on the templates and i18n; the middle pictures were read only at a glance.
- Did not run the app, tests or preview (read-only audit), so the Discord and GitHub failure paths are traced from the code, not observed.
- Did not read lib/discord.ts canRead/permissionsIn (the D7 permission math) or lib/memory-git.ts cloneState in depth.
- Workers page: checked the template and the worker-kit skill name only. Did not check whether worker labels or collaborators exist in the memory repo, which the app does not check by design (schema description says so).

## กลุ่ม B: bot, overview and usage pages

| ข้อ | หนักแค่ไหน | หน้า | สิ่งที่พบ | ที่ไหน |
|---|---|---|---|---|
| B1 | medium | การใช้งาน | Answers from Fable 5.2 count as $0. The headline tile, the chart, the workspace table and the daily table look as if nothing was spent. | settings-app/lib/usage.ts:19 (only 'claude-fable-5-1'), usage.ts:207-209, usage-page.html:22 and 51, usage-chart.ts:40, usage-page.ts:45 |
| B3 | medium | บอต · บัญชี Claude ของบอต | Step 3 of 'เปลี่ยนบัญชี' says to check the card for the new account. The card shows no account identity and can serve an old cached answer. | settings-app/web/src/app/core/i18n/bot.ts:39 (step 3); account-card.ts:16-21; lib/account.ts:24-37 (no account field), 59 (lastGood returned at once) |
| B-M1 | medium | Header bot buttons on every page (shown on ภาพรวม / บอต / การใช้งาน) | Restart has no confirmation, and neither stop nor restart says that a /progress-record round in progress will be cut off | settings-app/web/src/app/core/state/app.store.ts:108; settings-app/web/src/app/core/i18n/text.ts:101; settings-app/routes/app.ts:102-106 |
| B2 | low | การใช้งาน | On a subscription, the page leads with a dollar figure and a USD-only chart. The words 'บอตใช้ subscription Max' are fixed in the text and sit behind the ?. | settings-app/web/src/app/core/i18n/usage.ts:6, 11-12; usage-page.html:14 (note only when h.open()), 22, 27; lib/usage.ts:5 |
| B4 | low | ภาพรวม | A crashed bot looks the same as one that was never started: 'ยังไม่ได้เปิด' and 'บอตออฟไลน์อยู่', with no stop time or reason. | settings-app/web/src/app/features/overview/overview-page.html:6; core/i18n/overview.ts:6; core/i18n/checks.ts:93; discord-bot.ps1:1027-1035 (since is null when no process); lib/contract/app.ts:46 |
| B5 | low | ภาพรวม | The overview's bot card shows the saved model and effort as if the bot runs them. It never shows the advisor, and the cost warning ignores the advisor. | settings-app/web/src/app/features/overview/overview-page.html:9-11; server.ts:398 (config has no advisor); core/i18n/checks.ts:108 |
| B6 | low | การใช้งาน | Usage of a workspace that was removed or became invalid drops out of every total and from the 90-day history. | settings-app/lib/usage.ts:138-140 (only listed, valid profiles), 158 (forgets files not seen) |
| B7 | low | ภาพรวม / บอต | For 'not logged in', the overview and the bot page give two different ways to fix it. | settings-app/web/src/app/core/i18n/checks.ts:58 ('เปิด start-bot.cmd … เพื่อ login'); core/i18n/bot.ts:30 and 39 (setup-claude-login.cmd) |
| B8 | low | การใช้งาน | On a phone, the money column of 'ตามโมเดล' is cut off at the card edge. | tests/look/shots/phone/usage-open.png (by-model table: 'ค่าประม', '$55.' cut); usage-page.html:58-63 |
| B-M2 | low | การใช้งาน | The owner wants to see how much quota is left, and the page only says it cannot show that, with no next step | settings-app/web/src/app/core/i18n/usage.ts:6 ('แอปมองไม่เห็นโควตาที่เหลือ', shown only behind ? at usage-page.html:14) |
| B-M3 | low | บอต · บัญชี Claude ของบอต | The account card fetches once and never refreshes, so following the switch steps on an open page shows the old account | settings-app/web/src/app/features/bot/account-card.ts:42-45; settings-app/lib/account.ts:59 |

**B1** ใครเจอ: The creator, whose bot uses Fable as a model or advisor (ADR-013 counted Fable turns in the bot's files). Every claude-fable-5-2 answer adds to `unpriced` and adds nothing to usd. The 'ค่าประมาณเทียบ API' tile and the workspace row show the Sonnet money only. A day with only Fable answers has a zero-height bar, and the readout skips it as a quiet day (shown() picks the newest bar with height > 0). The by-model row says 'ไม่มีราคา', and one plain notice gives the count. The most expensive model looks the cheapest. ADR-018 marks case 4 'done, no fix needed', but a new version (not only a new family) leaves every money figure short. models.ts:3-4 says a new version needs nothing, which is not true for the usage page. The look fixture (tests/web-fixture.ts:83) has only claude-sonnet-5-5, so the look check never shows this case.

ทางแก้ที่เสนอ: Price by family (match 'claude-<family>-' against MODELS) with the dated table as an override. Show 'ขาด N คำตอบ' on the cost tile and the chart readout when unpriced > 0. Add one Fable 5.2 answer to the fixture.

**B3** ใครเจอ: The creator, after running setup-claude-login.cmd with a second Claude account. The card shows only the login method, the plan label and the folder. Two accounts on the same plan ('max') look the same, so step 3 cannot be done. The first visit after the switch also gets lastGood, the account from before the switch, because account.ts:59 returns it before the new check finishes.

ทางแก้ที่เสนอ: Show something that tells accounts apart without the e-mail (organization name, or a masked e-mail like t***@g***), plus 'ตรวจเมื่อ' from checkedAt. Clear lastGood when claude-login runs.

**B-M1** ใครเจอ: An owner on a phone who taps 'รีสตาร์ตเพื่อใช้ค่าใหม่' after changing a setting while a member's round is running. The bot restarts at once with no dialog. The stop dialog says only 'บอตจะออฟไลน์ใน Discord…'. The app already checks for a running round before changing the memory repository (ADR-018 case 12), but it does not check here.

ทางแก้ที่เสนอ: Use the same running-round check as the memory-repository change: when a round is running, ask before stop or restart and say which round will be cut off.

**B2** ใครเจอ: Both owners on a phone or a PC. The first big number is '$55.52' (usage-open.png), and the only chart is 'ค่าประมาณต่อวัน (USD)'. Nothing visible says the amount was not paid. That is only behind the ?. The note says 'Max' as a fixed word, while the account card reads subscriptionType live and ADR-018 notes the plan app says 'Ultra'. After a plan change the usage page still says Max. The chart cannot show tokens or answers, which are what a quota is used in.

ทางแก้ที่เสนอ: Put a short visible label on the cost tile such as 'ไม่ได้จ่ายจริง (subscription)', and take the plan word from GET claudeAccount instead of the fixed 'Max'. Optionally let the chart switch to tokens.

**B4** ใครเจอ: The owner who opens the app on a phone after the bot died at night. The hero says 'ยังไม่ได้เปิด', which is wrong for a bot that ran until 03:00. The check gives only 'เปิดบอต'. It does not say when it stopped, whether an owner stopped it, or that it crashed, though lib/devlog.ts:284-286 already records the stop reason. Pressing 'เปิดบอต' on a bot that crashes at start just repeats.

ทางแก้ที่เสนอ: Have the status carry the last stop time and reason that devlog records. Show 'หยุดเมื่อ … (owner ปิด / หยุดเอง)' in the hero and the check.

**B5** ใครเจอ: An owner who saved Opus and has not restarted yet. The hero badge says the new model while the bot still runs the old one; overview.png shows 'sonnet' beside 'รีสตาร์ตเพื่อใช้ค่าใหม่'. An owner with advisor = Fable on a Sonnet bot gets no badge and no warning. The 'กินโควตามากที่สุด' check looks only at model plus effort.

ทางแก้ที่เสนอ: Add advisor to the state config and to a hero badge. Mark the badges 'หลังรีสตาร์ต' when needsRestart is true. Count advisor fable or opus in the cost check.

**B6** ใครเจอ: An owner who removes a workspace, or whose workspace folder moved. Its past answers and money disappear from 'ตาม workspace', the totals and the chart for days already shown before. The page says nothing.

ทางแก้ที่เสนอ: Keep the turns already read for a workspace no longer listed and show them as 'workspace ที่ลบแล้ว', or show a notice that N workspaces are no longer counted.

**B7** ใครเจอ: The creator, whose Claude Code login has expired. The overview says to open start-bot.cmd. The bot page's card says only 'ยังไม่ได้ login' and offers setup-claude-login.cmd in its steps. Two scripts are written in two places for one job, and they can drift apart.

ทางแก้ที่เสนอ: Keep one Thai sentence for the login fix in a shared i18n entry, used by both checks.ts and the account card's not-logged-in row.

**B8** ใครเจอ: An owner reading usage on a phone. The column that says 'ไม่มีราคา' for an unpriced model is the one hidden, so the Fable gap in B1 is the part they cannot see without scrolling the table sideways.

ทางแก้ที่เสนอ: On a narrow screen, drop the token column or shorten the long model id (claude-sonnet-5-5 to Sonnet 5.5) so the money column fits.

**B-M2** ใครเจอ: The creator after a plan change. The page gives no pointer to where the quota really shows (Claude Code's /usage, or the usage page of the Claude app), and the sentence is hidden behind the ?.

ทางแก้ที่เสนอ: Add one short visible line next to the cost tile that says where to see the quota left: /usage in Claude Code on the PC, or the Claude app's usage page.

**B-M3** ใครเจอ: The creator, who keeps the bot page open, runs setup-claude-login.cmd, starts the bot and looks at the card as step 3 says. The card still shows the first answer, and even a reload can serve lastGood from before the switch.

ทางแก้ที่เสนอ: Fetch the card again when the bot's status changes to running, and clear lastGood when the claude-login command runs.

สิ่งที่ตรวจแล้วถูกต้อง:

- The account card never signs anything out and labels the plan honestly as 'ป้ายที่ Claude Code บอก' (settings-app/web/src/app/core/i18n/bot.ts:34, 41).
- accountWarning never reads an unknown state as fine: no CLI, unreadable output, no login and non-subscription are each said (settings-app/web/src/app/core/i18n/checks.ts:52-61).
- Usage counts unpriced answers instead of dropping them, and warns when a session file's format is not understood (settings-app/lib/usage.ts:208, 239; usage-page.html:15-16).
- The restart-needed sign compares the settings change time with the bot's real start time, and the shell's button says so (settings-app/server.ts:253-256; shell.html:46-47).
- One model list with costs, used by the schema and the checks (settings-app/lib/contract/models.ts:8-10, 35).

สิ่งที่ไม่ได้ดู:

- The phone picture of bot-open.png (375x3223) came back shrunk. The persona and switch text were read from the template and bot.ts instead.
- The middle-width pictures of the bot and overview pages were not opened. Only usage at middle width and all three pages at phone width were opened.
- How Notify.error words a failed usage load. The core/ui/notify code was not read, so I do not know whether a raw error shows.
- The real status script output when the bot crashes. Only discord-bot.ps1:1027-1035 was read, and nothing was run.
- Whether Claude Code supports every effort level on Haiku. That needs the official docs, which I did not check.

## กลุ่ม C: people, roles and permissions pages

| ข้อ | หนักแค่ไหน | หน้า | สิ่งที่พบ | ที่ไหน |
|---|---|---|---|---|
| C9 | high | สิทธิ์ (permissions) | An allow or ask Bash rule saved from a phone or over Tailscale becomes a right for every person of every role, and the app does not keep it to the PC | settings-app/routes/access.ts:82-93; settings-app/hooks/guard.ts:584-586; settings-app/lib/roles/service.ts:32 |
| C1 | medium | สิทธิ์ (permissions) | Two owners editing permissions: the second save silently wipes the first owner's saved rules | settings-app/routes/access.ts:82-93; settings-app/web/src/app/features/permissions/permissions-page.ts:108-117,153 |
| C2 | medium | ผู้ใช้ / Roles | A per-person command list overrides the role, but no page shows it or can clear it | bot/CLAUDE.md:7; settings-app/lib/roles/service.ts:114; settings-app/web/src/app/features/people/people-draft.ts:21; people-page.ts:57; dialog removed in commit ed8cedc |
| C3 | medium | ผู้ใช้ (dialog) / Roles | The Dev help says /progress-record is not enabled. It is enabled, and the real blocker (git group) is not named on the Roles page | settings-app/web/src/app/core/i18n/people.ts:15; settings-app/lib/settings/schema/roles.ts:50; settings-app/lib/progress-app.ts:18-24; bot/.claude/progress-record.md:9 |
| C10 | medium | Roles | The Roles editor offers commands the bot does not have, so ticking them only looks like giving something | settings-app/lib/settings/schema/roles.ts:9-10; bot/CLAUDE.md:10-12 |
| C4 | low | ผู้ใช้ | A person who left the Discord server looks the same as everyone else and keeps DM and the approve buttons | settings-app/lib/discord.ts:78-90 (GET /users/{id}, not guild membership); settings-app/server.ts:402-418; people-page.ts:46-55 |
| C5 | low | Roles | On a phone, people without a name are identical rows: the id is only in a hover title | settings-app/web/src/app/features/roles/roles-page.html:157-158; tests/look/shots/phone/roles.png |
| C6 | low | ผู้ใช้ (pending requests) | Deny is one tap with no confirmation, blocks the person for a day, and the page doesn't say so | settings-app/web/src/app/features/people/people-page.ts:32,120-126; settings-app/lib/people.ts:106-114; settings-app/lib/pairing.ts:131,149-153 |
| C7 | low | ผู้ใช้ (approve) | The approve confirmation says 'บทบาท viewer', but someone who already holds a role keeps it, and the role can't be chosen | settings-app/lib/notices.ts:121-128; settings-app/lib/people.ts:90; settings-app/web/src/app/features/people/people-page.ts:113; settings-app/routes/access.ts:51 |
| C8 | low | สิทธิ์ (permissions) | A mistyped rule is saved without a warning and never matches anything | settings-app/lib/store.ts:601-610; settings-app/web/src/app/features/permissions/permissions-page.ts:128-139 |

**C9** ใครเจอ: An owner (or someone who took his login) on a phone adds 'Bash(node:*)' to อนุญาต. He confirms the 428 once and it saves. The guard then passes that command for anyone who may talk to the bot, a Viewer included, because guard.ts:586 adds the settings.json allow and ask lists to every person's shell check. The Roles page refuses a right of the same strength from the web ('แก้ได้เฉพาะบนคอมที่รันบอต', service.ts:32), so the same power is guarded in one place and open in the other.

ทางแก้ที่เสนอ: In PUT /permissions, refuse a newly added rule that broadRules marks when !ctx.local, using the same 403 text as the Roles gate

**C1** ใครเจอ: The creator adds a deny rule on his PC and saves. ANKIDUN already had the page open on his phone with an edit of his own, so his draft is kept (line 114) and he presses บันทึกสิทธิ์. His request sends the whole allow/ask/deny lists without a 'from', and the route checks nothing, so the creator's deny rule is removed with no message to either owner. The Roles page refuses the same race with a 409 (lib/roles/service.ts:57-59).

ทางแก้ที่เสนอ: Send the saved lists as `from` and reuse checkFrom's 409 with 'โหลดค่าล่าสุด', as the roles service already does

**C2** ใครเจอ: Anyone whose commands were set in the old person dialog (before 2026-11-05) still has users[id].commands, and the bot reads that list before the role's. The owner moves them to Dev on the Roles page, sees '/progress-record' ticked for Dev, and the bot still says their role doesn't include it. assignRole and the people-page save both copy the old list forward. The page shows a 'N หัวข้อ' badge for topics, but topics can't be seen or edited anywhere.

ทางแก้ที่เสนอ: Show a 'คำสั่งเฉพาะคน' badge with a 'ใช้ตาม role' reset, or set commands to null when a role is assigned

**C3** ใครเจอ: The owner adds an artist or ANKIDUN as Dev and reads 'คำสั่งทีม เช่น /progress-record ยังไม่เปิดใช้'. That text is left over from PLANNED_COMMANDS, removed in ed8cedc. The Dev role does list /progress-record, but the guard refuses the round unless the role holds 'git ใน repo โปรเจกต์'. Only the director page says so; the Roles editor doesn't (PEOPLE row 5 is this exact case). The same texts also say 'การ์ด' for the guard (people.ts:18, i18n/roles.ts:44,52,97), against the owner's 2026-11-11 word rule.

ทางแก้ที่เสนอ: Replace the line; in the Roles editor, show whoCanRecord's 'missing git.projects' line when a role ticks /progress-record; use 'guard'

**C10** ใครเจอ: The owner makes a 'Lead' role and ticks /progress-next, /replan, /pause, /resume, /resolve and /approve. Each one saves as if it worked. When a teammate types one, the bot answers that it is 'not built yet' (CLAUDE.md:12), because only /progress-record and /status exist. Nothing on the page marks these commands as planned.

ทางแก้ที่เสนอ: Mark the commands in ROLE_COMMANDS as built or planned, and show planned ones disabled with 'ยังไม่มีคำสั่งนี้' (or hide them)

**C4** ใครเจอ: An artist leaves the server. The people page still shows their name and avatar with 'กดอนุมัติได้', and nothing says they are no longer a member. They stay on the DM allowlist, so they keep the Allow/Deny buttons for the bot's tools. Separately, 'ไม่พบชื่อ' appears both for a deleted account and when every Discord call fails (wrong token, 429), and the owner can't tell which.

ทางแก้ที่เสนอ: Check membership with GET /guilds/{guild}/members/{id} and show a 'ไม่อยู่ในเซิร์ฟเวอร์แล้ว' badge; show channelError-style text when the lookup itself failed

**C5** ใครเจอ: The owner on his phone sees three rows reading 'ไม่ทราบชื่อ', each with a role dropdown, and can't tell which person he is changing. There is no hover on a phone. The people page shows the id when there is no handle (people-page.ts:50), and calls the same state 'ไม่พบชื่อ' instead of 'ไม่ทราบชื่อ'.

ทางแก้ที่เสนอ: Show the id (or @handle) as the sub line, as the people page does, and use one word for 'no name'

**C6** ใครเจอ: The owner, on his phone, has ปฏิเสธ right beside อนุมัติ. One mis-tap refuses a real teammate. noteDenied then ignores that person's DMs for 24 hours, and the person is told nothing. The owner sees only 'ปฏิเสธแล้ว' and has no undo.

ทางแก้ที่เสนอ: Ask first ('ปฏิเสธ X? เขาจะขอใหม่ไม่ได้ 1 วัน'), and give an undo that clears the denied entry

**C7** ใครเจอ: Under DM policy 'pairing', a known Dev or custom-role holder with DM off DMs the bot. The owner approves 'as viewer', but approvePairing keeps their held role (held ?? role), which can carry strong groups, and adds the approve buttons. A real stranger can only be approved as viewer, because the page hard-codes role 'viewer' though the server accepts 'dev'. The text also shows the raw permission mode ('โหมดอนุมัติตอนนี้คือ default').

ทางแก้ที่เสนอ: Have pairingConfirm name the role the person will really end on, add a viewer/dev choice in the approve dialog, and show the mode's Thai label

**C8** ใครเจอ: The owner types 'bash(npm test:*)' or 'Webfetch' into ห้าม. RULE accepts any word, the save succeeds, and the bot still runs npm test. Claude Code tool names are case-sensitive, so the owner believes something is forbidden that is not. When a rule is malformed, the error only comes at save time as a toast, and the bad item isn't marked in the list.

ทางแก้ที่เสนอ: Warn on a tool name outside Claude Code's known tools or mcp__ names (case-sensitive), shown beside the item when it is added

สิ่งที่ตรวจแล้วถูกต้อง:

- Demoting or removing the last owner is refused on the server, with a clear Thai message (settings-app/lib/people.ts:24,59)
- Removing your own owner rights asks first and says you will be signed out (settings-app/web/src/app/features/people/user-dialog.ts:130; i18n/people.ts:24,26)
- Every way of giving a role (people page, approval, Roles page) passes the same gate: strong roles only from the PC, others with a confirmation (settings-app/lib/people.ts:37,91; lib/roles/service.ts:41-49)
- Roles page refuses a concurrent edit with 409 and offers 'โหลดค่าล่าสุด', and redraws the dropdown after a cancelled change (lib/roles/service.ts:57-59; roles.store.ts:128-149; roles-page.html:12)
- A broad allow/ask rule (arbitrary code) needs a confirmation that says who can then use it (settings-app/routes/access.ts:84-89); the lockdown list is read-only and opens itself when something is not locked (permissions-page.ts:62)

สิ่งที่ไม่ได้ดู:

- What a non-owner sees on sign-in (login.png and auth routes): outside these three pages' code, not opened
- Whether a user who left the server can still DM the bot through an existing DM channel: depends on live Discord behaviour, which this read-only audit could not test
- The real bot/roles.json, to see if anyone has a non-null per-person command list today: bot data is off limits
- Wide pictures and the middle pictures of people and permissions: only the phone and middle Roles pictures were opened
- The guard itself (hooks/guard*.ts): parked; read only through the comments that refer to it

## กลุ่ม D: rooms, access, login and logs pages

| ข้อ | หนักแค่ไหน | หน้า | สิ่งที่พบ | ที่ไหน |
|---|---|---|---|---|
| D1 | medium | ห้อง (and the overview's checks) | When Discord's room list cannot be fetched, every listed room is shown as 'deleted' with a red delete button | settings-app/server.ts:377,380,423 (a failed call gives channels=[], so every saved room gets missing:true); features/channels/channels-page.ts:40,49-50; core/i18n/checks.ts:46 |
| D2 | medium | ห้อง: add-room list, and /on in a forum post | Only text and announcement rooms can be added. Forums, forum posts and voice-room chat can never be opened, and the page does not say so | settings-app/lib/discord.ts:105 (filter type 0 or 5); lib/slash.ts:101,119; core/i18n/rooms.ts:20 ('ไม่พบห้องข้อความ' appears only in the empty state) |
| D3 | medium | ห้อง: add-room list | The rooms page has no 'the bot cannot read this room' label. D7 added it only to the director's room list | settings-app/lib/discord.ts:98-110 (guildChannels has no readable flag) vs 118-136 (guildRooms computes readable); features/channels/channels-page.ts:66-70 |
| D4 | medium | login (via Tailscale Funnel) | Through Funnel the login page can show no way in at all, and no next step | settings-app/server.ts:586-590 (discord=false when the address does not equal the saved oauthBaseUrl or the secret is missing; dm=false on Funnel); features/login/login-page.ts:20-39 |
| D5 | medium | การเข้าถึง: อุปกรณ์ที่เข้าสู่ระบบ | 'ออกจากทุกอุปกรณ์อื่น' also signs out the other owner, and the confirmation does not say so | settings-app/lib/auth.ts:131-136 (revokes every session but the caller's, any user); routes/remote.ts:97-101; core/i18n/access.ts othersText 'ทุกอุปกรณ์ยกเว้นเครื่องนี้ต้องเข้าสู่ระบบใหม่' |
| D6 | medium | บันทึก: บอตใช้เครื่องมือ / การแก้ไขในแอป | The tool filter searches only the newest 600 lines. There is no paging, date or text search, and an empty result says 'nothing yet' | settings-app/lib/logs.ts:67-71 (tail(limit*3) then filter); features/log-pages/logs-page.ts:84-86 (fixed 200 rows, admin tab without filter); core/i18n/log-pages.ts none/noneHint |
| D7 | low | ห้อง: room dialog | Owners appear as checkboxes that can be unticked, but unticking an owner changes nothing. Server members not yet known to the app cannot be picked | features/channels/room-dialog.ts:32-41,62; lib/rooms.ts:60 (owners are always added to allowFrom) |
| D8 | low | ห้อง: list | 'ปิดตอนนี้' posts a notice into the Discord room with no confirmation | features/channels/channels-page.ts:48,132-137; routes/access.ts:66-70 (postToChannel offCard) |

**D1** ใครเจอ: The creator opens the page on his phone during a Discord outage, a token problem or a rate limit. He sees a red banner 'อ่านรายชื่อห้องไม่สำเร็จ: <raw error>'. Below it, every room he set up is titled 'ห้องที่ไม่มีแล้ว' / 'ห้องนี้ไม่มีใน Discord แล้ว' and has only a 'ลบ' button. The overview also warns 'ห้อง <id> ไม่มีในเซิร์ฟเวอร์แล้ว' for each one. If he cleans these up, all his rooms are gone.

ทางแก้ที่เสนอ: Set missing only when the Discord list was read successfully (channelError === null). On a failed read, keep the rows as 'unknown' with no delete button.

**D2** ใครเจอ: The creator types /on inside a share-zone post. The thread counts as its forum, the forum is not on the list, and the bot replies 'ห้องนี้ยังไม่อยู่ในรายการ เพิ่มได้ที่หน้าห้องของแอปตั้งค่า'. On that page the forum is missing from 'เพิ่มห้องอื่นในเซิร์ฟเวอร์', and so is the text chat of any voice room. An artist who asks the bot about their picture in share-zone (PEOPLE row 12) can never be heard. The director page does list forums (discord.ts:133), so the two lists disagree.

ทางแก้ที่เสนอ: Decide whether forums and voice chats may be opened. Either list types 2, 15 and 16 in guildChannels, or show them as 'เปิดด้วย /on ไม่ได้' and make /on in a forum post explain why, not point to a page that cannot do it.

**D3** ใครเจอ: An owner adds a private art room the bot's role cannot see. /on succeeds and says the bot is reading. The bot hears nothing there, and the 'opened' card cannot be posted. The page gave no hint, though the app already knows how to compute it (discord-perms.ts).

ทางแก้ที่เสนอ: Reuse the canRead computation from guildRooms in guildChannels. Show the same label on the rooms page and in /on's reply.

**D4** ใครเจอ: The creator is away from home on his phone. The tailnet or machine name changed, or the Client Secret file is gone. He opens the Funnel address and sees only 'แอปตั้งค่าบอต / สำหรับ owner ของบอตเท่านั้น', with no button, no DM form and no reason. He cannot tell whether to use the Cloudflare link from DM or go home. The page knows about the mismatch only on the access page (mismatch line), which he cannot reach.

ทางแก้ที่เสนอ: When both methods are off, show a reason line (for example 'this address is not set for Login with Discord: use the Cloudflare link from your DM, or open the app on the PC').

**D5** ใครเจอ: The creator suspects his phone was lost and presses it. ANKIDUN, signed in on his own device, is cut off in the middle of work without warning. The dialog reads as if it concerns only the creator's own devices.

ทางแก้ที่เสนอ: Either revoke only the caller's own sessions (s.userId === ctx.session.userId) with a separate 'everyone' action, or name the other owners in the dialog text.

**D6** ใครเจอ: An owner wants to see when the bot ran a git push last week, with thousands of audit rows. He types 'Bash' or 'push' in the filter. He gets either nothing or only today's rows, with 'ยังไม่มีรายการ · รายการจะขึ้นเมื่อบอตใช้เครื่องมือ', which wrongly says nothing happened. The admin tab (who changed what) has no filter at all past the newest 200. The devlog tab in contrast searches across all files (devlog.ts:243-265).

ทางแก้ที่เสนอ: Filter while reading through the files, as readDevlog does (with a read budget). Allow matching on input text and a 'load older' or date choice. Use a separate empty text: 'ไม่มีรายการที่ตรงกับตัวกรอง'.

**D7** ใครเจอ: The creator unticks ANKIDUN for #dev-room, saves, and sees 'บันทึกห้องแล้ว มีผลทันที'. ANKIDUN is still heard there. Separately, the creator wants to let an artist use a room. The list offers only people already on the People page. The 'add on the Users page first' hint shows only when the list is completely empty.

ทางแก้ที่เสนอ: Show owners as fixed rows ('owner: ได้เสมอ'), and always show a one-line link to add a person on the People page.

**D8** ใครเจอ: An owner on a phone taps 'ปิดตอนนี้' by mistake next to the edit pencil. Everyone in the room sees the bot announce it is off, and someone has to run /on again in the room.

ทางแก้ที่เสนอ: Use one short dialogs.ask naming the room and saying a notice will be posted there.

สิ่งที่ตรวจแล้วถูกต้อง:

- Each owner's notifications: a row per owner and a switch per kind, under one global switch per kind, with a failed save flipping the switch back (features/access/access-page.html:52-70, access-page.ts:80-95; routes/access.ts:31-37)
- Funnel status covers the real cases: not installed, Tailscale signed out, port 443 used by another proxy (never overwritten), saved address not matching, and a renamed machine confirmed before use (access-page.html:24-48; routes/remote.ts:52-79)
- A login link is spent only when the button is pressed, so Discord's link preview cannot use it up, and only 410/429 abandon it (features/login/link-page.ts:9-10,46-60)
- /on in a thread counts as the parent room, and a thread whose parent cannot be read is refused with a reason (lib/slash.ts:100-105). Removing a person never widens a room: a room left with nobody comes off the list (lib/rooms.ts:151-165)
- The devlog tab filters by level and text across all day files within a read budget, and says when today's file is full or lines were dropped (lib/devlog.ts:243-265; core/i18n/log-pages.ts file())

สิ่งที่ไม่ได้ดู:

- I opened only the phone-width pictures (channels-open, dialog-room, access-open, logs). I did not open the middle-width pictures or login.png, and judged the login page from its template and texts.
- The real bot, Discord and Tailscale were not used (read-only rules). D1 and D4 are traced through the code, not seen on a live outage or a renamed tailnet.
- Whether /auth/dm refuses requests that come through Funnel on the server side (the page hides the form there). I did not trace the public listener's routing.
- The audit log's row contents (which person or room asked) were not checked, because the logs folder is off limits.

## กลุ่ม E: workspace page, hidden settings, and every page on a phone

| ข้อ | หนักแค่ไหน | หน้า | สิ่งที่พบ | ที่ไหน |
|---|---|---|---|---|
| E1 | high | Workspace / Create (template "copy of coordinator") | A 'copy of coordinator' workspace cannot run /progress-record: the steps file is not copied, and the CLAUDE.md copied comes from whichever workspace is active | settings-app/lib/workspaces.ts:85-94 (copies only CLAUDE.md and roles.json; line 86 takes the ACTIVE workspace's CLAUDE.md); bot/CLAUDE.md:10 ("first Read .claude/progress-record.md in this folder"); settings-app/lib/progress-files.ts:11 (the app does not write that file); i18n/workspaces.ts:7 label 'สำเนาของ coordinator (คำสั่ง บทบาท และสิทธิ์)' |
| E3 | high | Workspace (switch dialog, preflight, move dialog) | The 'trust the folder' instruction can start a second Discord bot, and it does not work when the bot has its own Claude folder | i18n/workspaces.ts:18 'trust' and :19 moveText; workspaces.ts:176; workspaces.ts:64 (new folder's settings.json enables discord@claude-plugins-official); docs/LOCAL-RUN.md:78-79 (a session with the plugin on connects to Discord with the token = two bots; trust must be done in the separate config); botctl.ts:261 |
| E9 | high | Workspace (switch) + People/Roles | Who may use the bot is stored per workspace folder, so switching can bring back a person the owner removed, or wipe everyone's commands | settings-app/lib/store.ts:322-329 (rolesFile = active workspace's roles.json), :380-386 (readRoles/writeRoles), :463-472 (every workspace's guard policy compiled from the ACTIVE roles.json); settings-app/lib/workspaces.ts:89 (roles.json copied once, only for the coordinator template) |
| E2 | medium | Workspace (switch) + Director | A second game's workspace shares the first game's memory repo, game repos and rooms, but its clones start empty, and nothing says so | settings-app/lib/settings/schema/director.ts:142-157 and :81-102 (memoryRepo, gameRepos, channels, forums, notify are all scope 'app'); settings-app/lib/memory.ts:18,157-160 (clone is <home>/repos/memory per workspace); workspaces.ts:162-177 (preflight checks no clone and no director setting) |
| E8 | medium | Every page on a phone (375 px) | On a phone the director page is about 6.5 screens long with the rooms card last; wide tables hide their most useful column | tests/look/shots/phone/director.png (5291 px tall), director-open.png (6126 px), director-forum.png (5510 px); settings-app/web/src/app/features/director/director-page.ts:21-39 (readiness card with every item first, rooms card second to last); phone/usage-open.png and usage-page.html:73-78 (10-column daily table, cost is column 8, date column not fixed); phone/logs.png (result column cut); phone/workspaces-open.png and workspaces-page.html:32 (the path's distinguishing tail is cut, full text only in a hover title) |
| E10 | medium | Workspace (create) | A blank or Blender workspace has no rule about who may ask for what | settings-app/lib/workspaces.ts:24-31 (TEMPLATE_TEXT has no roles section) and :89 (roles.json only for coordinator) |
| E4 | low | Hidden settings: bot.claudeConfigDir (ADR-018 'ยังไม่ปิด', described as asked) | What a field for the bot's own Claude folder needs, beyond a text box | settings-app/lib/settings/schema/bot.ts:110-112 (internal, risk critical); settings-app/lib/settings/service.ts:278 (critical = only from this PC); settings-app/server.ts:326 (guard policy rewritten on change); docs/LOCAL-RUN.md:70-79; settings-app/web/src/app/core/i18n/bot.ts:39 (account-switch steps assume one shared login) |
| E5 | low | Workspace (Remove) | Removing a workspace cannot be undone from the app, and the confirmation does not say so | settings-app/lib/workspaces.ts:111-121 (folder kept, guard policy deleted) and :77 (create refuses an existing folder: 'ย้ายหรือลบเองก่อน'); i18n/workspaces.ts:22 removeText |
| E6 | low | Workspace (CLAUDE.md dialog) | A save conflict in CLAUDE.md keeps failing until the dialog is closed, losing the text; the length limit counts characters, but the server counts bytes | settings-app/web/src/app/features/workspaces/workspace-dialogs.ts:42 (from: this.d.md.hash never refreshed) and :23 (maxlength = 20480 characters); settings-app/lib/workspaces.ts:137,140 |
| E7 | low | Hidden settings: delivery.ackReaction, listen.defaultMinutes | Two hidden settings that change what members see in Discord have no field | settings-app/lib/settings/schema/access.ts:27-29 (ackReaction, internal); settings-app/lib/settings/schema/listen.ts:8-10 (defaultMinutes, internal); docs/PEOPLE.md:40 row 12 (artist gets silence with no reason) |

**E1** ใครเจอ: The creator starting a second game: he picks 'copy of coordinator', switches, types /progress-record, and the bot is told to read a .claude/progress-record.md that does not exist. The guard blocks the bot from writing under .claude/, and the page has no editor for that file, so the round cannot start. If the active workspace is 'blender', the 'coordinator copy' gets the Blender CLAUDE.md instead.

ทางแก้ที่เสนอ: In createWorkspace, copy the coordinator profile's whole .claude/progress-record.md (and the other non-generated .claude files) from the 'coordinator' profile's home, not the active one, or make the generate step write the steps file into every workspace.

**E3** ใครเจอ: The creator, from the page's own words: he opens `claude` in the new folder at the PC while the bot runs. The project settings turn the Discord plugin on, and its server logs in with the same token, so two bots run. If bot.claudeConfigDir is set, plain `claude` writes the trust into his own ~/.claude, not the bot's. The switch then rolls back with 'Discord server did not come up (folder not trusted?)' and he does not know why.

ทางแก้ที่เสนอ: Add a trust command to discord-bot.ps1 (a setup-trust.cmd like setup-claude-login.cmd from ADR-018 D3). It refuses while the bot runs, sets the bot's CLAUDE_CONFIG_DIR through Get-BotEnv, and starts claude in the folder with plugins off. The page names that command instead of 'open claude'.

**E9** ใครเจอ: The creator removes a stranger's or ex-member's commands on the People page while 'coordinator' is active, then later switches to a workspace copied earlier: the People page and every guard policy now use that workspace's stale roles.json, so the removed person has their commands back. Switching to a 'blank' or 'blender' workspace has no roles.json at all, so ANKIDUN and the artists lose every command, and nothing on the switch dialog or People page says the list is per workspace.

ทางแก้ที่เสนอ: Keep one roles.json for the app (for example in .local/) that every workspace reads, or at least copy the active roles.json into the target in botctl's generate step and add a preflight line that compares them.

**E2** ใครเจอ: The creator switching to a workspace for game 2: the readiness checks say 'ready'. Afterwards the director page shows 'no memory' and /progress-record stops. If he sets up memory there, it is the same memoryRepo and the same share-zone rooms as game 1, so the round reads game 1's rooms into game 2. If he changes memoryRepo for game 2, switching back to game 1 finds its clone named as a different repo (ADR-018 D6 move).

ทางแก้ที่เสนอ: Either store director.* per workspace profile (workspace.ts Profile is already looseObject) or add a preflight line 'repo memory / game repos are not set up in this folder; the rooms and repos are shared by every workspace' and say it in the switch dialog.

**E8** ใครเจอ: The creator on his phone: to change which rooms a round reads, he scrolls past about 4,000 px of readiness notes, model settings and repo cards to find the rooms card and its save button. In 'Daily' on the usage page he sees date, replies, subagent, input and part of cache, and must swipe sideways to see the cost, losing the date as he does. Two workspaces under the same root show the same cut path.

ทางแก้ที่เสนอ: Fold the readiness card to its first problem, plus an 'N more' details. Put a jump list (anchors) at the top of the director page. In wide tables make the first column sticky and put the cost column second. Cut paths from the start (direction: rtl or a middle ellipsis) so the folder name shows.

**E10** ใครเจอ: A stranger who DMs the bot, or any server member, while the bot runs in a blank or Blender workspace: the CLAUDE.md never tells the bot to look up roles.json, so its soft per-user check is gone and only the guard's limits remain.

ทางแก้ที่เสนอ: Put the coordinator's 'Who may ask for what' section into every template, and write roles.json for every template.

**E4** ใครเจอ: The creator, who wants the bot on a Claude account apart from his own PC login. Today he must edit bot.config.json by hand. A hand edit skips the server's afterChange, so the guard policy is stale until the app restarts (docs/GAPS.md:136, :188).

ทางแก้ที่เสนอ: Show it on the bot account card as local-only (critical). Refuse it while the bot runs. Offer the default path %USERPROFILE%\.claude-bot and create the folder. Then a checklist the app checks: login (setup-claude-login with that dir), trust each workspace folder (E3), install the Discord plugin and copy its token state into that dir, and restart the bot. The account card shows 'own folder' vs 'shared'.

**E5** ใครเจอ: An owner who taps 'เอาออก' on a phone by mistake, for example ANKIDUN, who has no access to the PC. The workspace cannot come back: creating it again with the same name gives 409 'folder exists', and there is no 'add existing folder'. Someone has to delete or rename the folder at the PC, and then the bot's notes in progress/ and data/ are lost or need a manual merge.

ทางแก้ที่เสนอ: Allow re-adding a folder under WORKSPACES_ROOT whose name is free (regenerate its guard policy), or say in the confirmation 'to bring it back, someone must rename or delete the folder on the PC'.

**E6** ใครเจอ: The second owner editing the same CLAUDE.md while the creator saved first: every 'Save' gives 'someone edited it first, reload'. The dialog has no reload or merge, so closing it throws away his edit. Thai text is 3 bytes per character, so a CLAUDE.md written in Thai passes the field's limit and is refused only on Save, after about 6,800 characters.

ทางแก้ที่เสนอ: On 409, use the returned `current` (the server already sends it): show the other text and let the user keep theirs with the new hash. Count bytes (TextEncoder) for the limit shown under the field.

**E7** ใครเจอ: An artist who writes to the bot cannot tell whether the bot received the message: an acknowledgement emoji is the plugin's own answer to that, but the owner can turn it on only by editing access.json on the PC. An owner who always opens rooms for 2 hours must type minutes every time or edit bot.config.json. The rooms page already reads the value (channels-page.ts:105), but nowhere lets him change it.

ทางแก้ที่เสนอ: Remove `internal: true` from these two: ackReaction as a field on the rooms page (the plugin's existing ackReaction), defaultMinutes beside the /on command card.

สิ่งที่ตรวจแล้วถูกต้อง:

- Switch that fails half-way is handled: every step is journaled, a failure rolls back to the old workspace, and an app crash mid-switch shows Continue/Rollback/Dismiss (settings-app/lib/botctl.ts:283-315, :533; workspaces-page.html:7-11).
- Remove keeps the folder, refuses the active and the in-repo workspace, and deletes the guard policy so a hand-started session there is blocked (settings-app/lib/workspaces.ts:111-121).
- Create refuses an existing folder and a junctioned root, and writes the guard policy before the settings.json that names it (settings-app/lib/workspaces.ts:77-92).
- The other hidden settings need no field: login lifetimes and rate limits are tighten-only defaults (security.ts:6-31), caches and timeouts trade freshness only (system.ts:16-20), chunking and reply mode match Discord (access.ts:31-43), sessionName and the resume limits are reasonable defaults behind the visible resume mode (bot.ts:76-102), log retention has sane defaults (logs.ts:12-39), and settingsPort is honestly locked (system.ts:14). The overview names any hidden value that differs from its default and says which file holds it (core/i18n/checks.ts:82-83).
- The /on text on the rooms page and in /help reads listen.defaultMinutes rather than writing 60 (channels-page.ts:105, settings-app/lib/slash.ts:226), so the two cannot disagree.

สิ่งที่ไม่ได้ดู:

- The director pictures at phone width (director, director-open, director-forum, director-bot-running: 5291-6126 px) came back at 122-136 px wide and could not be read. I judged them from director-page.ts and their height.
- The look-check data has only one workspace, so the pictures do not show the switch, remove and rename rows, the switch dialog, or an interrupted-switch notice. I judged those from the template and i18n.
- I read the '-open' phone pictures of overview, bot, access, channels, permissions and usage. I did not open their folded variants (overview.png, bot.png, access.png, channels.png, permissions.png, usage.png, director-bot-running.png) separately.
- Following the trust instruction (E3) and setting bot.claudeConfigDir were not tried against a real bot or Discord, by the read-only rule. E3 rests on workspaces.ts:64 and LOCAL-RUN.md:79, not on a run.

## กลุ่ม F: bug review of the code deployed today

| ข้อ | หนักแค่ไหน | หน้า | สิ่งที่พบ | ที่ไหน |
|---|---|---|---|---|
| F1 | medium | Director / rooms of /progress-record | A room read without a notice, unticked and ticked again, shows as "told" and its notice can never be turned on | settings-app/lib/progress-rooms.ts:199 (silent pruned for unlisted rooms), :164 (state.rooms is never pruned, so the room is skipped), :162 (notice-on only looks in state.silent); progress-cards.ts:281 (label silent ? told : untold) |
| F2 | medium | Director / rooms of /progress-record | Turning a notice on for a room already read silently can stop that room from being read | settings-app/lib/progress-rooms.ts:162 deletes the room from state.rooms before the notice is tried; a failure at :190-194 leaves it untold, and readRooms (:505) skips untold rooms |
| F3 | low | Director / rooms of /progress-record | A room with its notice switched off still asks Discord first, and a failed ask shows as a failed notice and stops the reading | settings-app/lib/progress-rooms.ts:169 (GET /channels before wantsNotice, even when choice[id] is false); noticeWhy :145-148 |
| F5 | low | Director / memory card (set up) | A clone of an empty memory repository can never be set aside, and the message blames unpushed work | settings-app/lib/memory.ts:187 (unpushed === null refuses); lib/memory-git.ts:76-81 (no '# branch.ab' line when the branch follows nothing, as in a clone of an empty repo) |
| F6 | low | Director / rooms of /progress-record | The notice confirmation fires when a notice is turned off or a room is removed, and says notices will be posted | settings-app/lib/settings/schema/director.ts:262-268 (notify is risk high with one confirm text); progress-cards.ts:388-389 (keep() drops a removed room's notify entry, so notify changes); service.ts:276-282 (no downgrade for a record) |
| F7 | low | setup-claude-login.cmd (discord-bot.ps1 claude-login) | A failed sign-in after the sign-out leaves the bot signed out, and the result line names the wrong reason | discord-bot.ps1:604-610 (no exit-code check after 'auth logout' or 'auth login'; only authMethod is tested) |
| F8 | low | setup-claude-login.cmd (discord-bot.ps1 claude-login) | In shared mode the sign-out and sign-in run in the shell's own environment, while the before/after check and the bot use the clean one | discord-bot.ps1:605 ('& $claude $step.Split(...)' when $botEnv is empty) vs Invoke-Clean for status (:599, :607) and Get-CleanEnv :207-218 |

**F1** ใครเจอ: The creator or ANKIDUN takes share-zone out of the list (it was read silently, as a forum is by default), then puts it back. The page now shows share-zone as told although the app never posted there. If he then ticks the notice box and confirms, nothing is ever posted, and the page keeps saying it was told.

ทางแก้ที่เสนอ: Prune silent and rooms together for unlisted ids (or keep silent while the id stays in rooms), so a re-listed silent room stays silent and line 162 still finds it.

**F2** ใครเจอ: The owner turns on the notice for share-zone, which was being read without one. If the forum requires a tag that only moderators may use (NoTag), or the bot may not create posts (403), the notice fails. The room drops out of every round, though the only change asked for was an extra notice.

ทางแก้ที่เสนอ: Keep the room in state.rooms until the notice succeeds: delete it from silent only after a successful post, and on failure record state.notice but leave it read.

**F3** ใครเจอ: The owner adds a room and unticks its notice. If the GET for the room fails (a 5xx, or 403 because the bot cannot view it), the page says "the bot may not post in this room: grant send messages" or "press save again". It is not read, and the reason given is about a notice nobody asked for.

ทางแก้ที่เสนอ: Only fetch the channel when choice[id] is undefined: with an explicit false, mark it silent without asking Discord.

**F5** ใครเจอ: The owner first names a new, empty memory repository by mistake (the app already knows the 'empty' state), then names the right one. Set up refuses with "the clone still has work not on GitHub or its state cannot be read: run /progress-record ...". No round ever ran, and he must move the folder by hand.

ทางแก้ที่เสนอ: Treat a clone with no commits and nothing dirty under notes/ as safe to move, or give that case its own message.

**F6** ใครเจอ: ANKIDUN unticks a notice, or removes a room that had a notice choice. He is asked to confirm that "rooms with notice on get a notice as soon as you save; in a forum a new post everyone sees". Nothing will be posted, so the dialog says the opposite of what happens.

ทางแก้ที่เสนอ: Ask only when some id goes to true that was not true before (a cutoff-style check for this path), and skip the confirmation otherwise.

**F7** ใครเจอ: The creator runs setup-claude-login.cmd, the sign-out succeeds, then he closes the browser or the sign-in fails. The script goes on and prints "This account is not a claude.ai subscription" when the truth is not signed in at all. The bot will not start until he runs it again.

ทางแก้ที่เสนอ: Check $p.ExitCode / $LASTEXITCODE after each step; when loggedIn is false afterward, say 'not signed in: run setup-claude-login.cmd again'.

**F8** ใครเจอ: The creator has CLAUDE_CONFIG_DIR or ANTHROPIC_API_KEY set as a Windows user variable. With a bot that has no folder of its own, the logout and login act on that other folder or key, while the status lines and the bot read ~/.claude. He sees "After" unchanged and the bot still on the old account.

ทางแก้ที่เสนอ: Use the New-CleanStartInfo branch for both cases (it works with an empty $botEnv and still inherits the console).

สิ่งที่ตรวจแล้วถูกต้อง:

- settings-app/lib/discord-perms.ts:21-36 follows Discord's documented order: @everyone role, then member roles, administrator bypass, then the @everyone overwrite, role overwrites together, member overwrite. canRead needs both View Channel and Read Message History.
- settings-app/lib/discord.ts:122-130: a failed roles/member lookup gives readable null instead of a wrong 'cannot read', and the room list still loads.
- settings-app/lib/progress-rooms.ts:339 with commitRead :117: posts left out by a 'tags'/'posts' choice keep their old points in state.posts, so switching a forum from 'posts' back to 'all' reads on from those points. No message is lost or read twice.
- settings-app/lib/progress-files.ts:118-123 and lib/contract/models.ts:108-111: a bot on Fable with the round set to Fable now gets a Fable subagent. The guard pattern (hooks/guard.ts:359) and Get-LaunchSpec (discord-bot.ps1:836) both accept fable, and setup.capped says when the round runs cheaper.
- settings-app/routes/workspaces.ts:97-107: an older page that sends only {channels} leaves notify/forums untouched. A save where only notify changes still runs notifyRooms (effects.rooms is set only when channels change, server.ts:335), so a notice turned on is posted on that save.

สิ่งที่ไม่ได้ดู:

- Screenshots in tests/look/shots: this group was a code-correctness review of the diff, not a page audit.
- Whether Claude Code's Agent/Task tool accepts model 'fable' for a general-purpose subagent: not checked against the official docs here. If it does not, a Fable round fails at the hand-off.
- Nothing was run (no tests, no app, no Discord or GitHub calls), so every finding is from reading the code: none was reproduced.
- Two owners saving the room list at once (last write wins on notify/forums): seen but not traced through the settings service's conflict handling.

ข้อที่ถูกตีตก:

-  : 

