# S3 read: the owner's three complaints on the overview and the model dropdowns (read-only, worktree C:\Users\potat\DiscordBotRework at b3b5dfd)

No file in the worktree was edited. No app, bot, test or `claude` command was run. Evidence comes from reading code, plus the look pictures already on disk (`tests/look/shots/wide/*.png`, made 2026-11-16 15:02 from the made-up preview data).

## 0. Readings and assumptions

- **Where the complaints are written down.** The only record I found is ADR-022:68: `ป้ายโควตาซ้ำสองที่ · คำว่า "ของ Sonnet" กำกวม · การ์ดภาพรวมขึ้นชื่อดิบ "opus"`. I searched `docs/` and the memory notes and found nothing longer, so the readings below are mine.
- **"ป้ายโควตาซ้ำสองที่" (quota label twice).**
  - The only quota badge in the web app is `t.quota(...)`, which renders as "โควตา ~N×" at `web/src/app/core/settings/setting-field.html:41`.
  - In the same dropdown option, the help line under the name says the same ratio again in words (`costWords`, `lib/settings/live-options.ts:33` and `:80`).
  - The closed field repeats it a third time: the chosen option's help shows under the field title (`setting-field.html:24`).
  - The picture `tests/look/shots/wide/bot-models-open.png` shows this. For example, "Opus 5.5 [โควตา ~2×]" sits above "For complex work and everyday tasks · ประมาณ 2× ของ Sonnet", and "Most efficient for simpler tasks · กินโควตาเท่า Sonnet" sits under the title "โมเดล".
- **The usage page has no quota label.** Its only quota word is in the help note (`core/i18n/usage.ts:6` "แอปมองไม่เห็นโควตาที่เหลือ"). The usage page's link to the complaints is only the raw model id in its "ตามโมเดล" table (section 2). I did not force a usage-page reading.
- **"ชื่อรุ่นเต็ม" (full model name)** is read as Claude Code's own display name with its version, for example "Sonnet 5.5". It is not the id "claude-sonnet-5-5". This is an assumption.
- **The owner's reason for "ambiguous"** in section 3 is my inference from the code and the pictures.

## 1. The three complaints, traced from the page to the data

### 1a. Quota said twice (bot page "โมเดล" field; the director page's round model field uses the same component)

| What a person sees | Where it renders | Where it comes from |
|---|---|---|
| Badge "โควตา ~2×" / "~1×" / "~1/20×" beside each option name | `setting-field.html:41` `@if (c.cost !== undefined) { <span class="badge">{{ t.quota(costLabel(c.cost)) }}</span> }` | Words: `core/i18n/text.ts:13` `quota: (c) => \`โควตา ~${c}\``. Number format: `core/settings/schema.ts:150` `costLabel`. Number: `Choice.cost` from `schema.ts:115-117`, which is `meta.options[id].cost` or, through `costFrom`, the other setting's option cost. |
| Line under each option: "<Claude Code's about line> · ประมาณ 2× ของ Sonnet" | `setting-field.html:44` `{{ c.help }}` | `live-options.ts:33` `help: [m.about, costWords(ratio)]` for `bot.model`, and `live-options.ts:80` for `director.progress.model` |
| The same line under the closed field's title | `setting-field.html:24` `v.picked?.help` | The same `help` as the row above |
| The round's "ตามบอต" option: badge with the bot model's number, plus help "… · กินโควตาตามโมเดลของบอต" | `setting-field.html:41`, `:44` | `costFrom: 'bot.model'` at `lib/settings/schema/director.ts:48`, resolved on the page at `schema.ts:115-116` |

How the data reaches the page:
1. `lib/settings/live-options.ts:53-85` builds the options.
2. `lib/settings/service.ts:174-181` writes them into the JSON schema as `x-options`.
3. `routes/app.ts:69-74` serves `GET /api/schema`.
4. The page copies `x-*` into `meta` (`web/.../core/settings/schema.ts:45-48`) and builds choices (`schema.ts:109-124`).

### 1b. The words "ของ Sonnet"

- Text: `lib/contract/models.ts:70-74` `costWords`. It returns 'ยังไม่รู้ราคา' (:71), 'กินโควตาเท่า Sonnet' (:72), or `ประมาณ ${ratio}× ของ Sonnet` / `ประมาณ 1/${n} ของ Sonnet` (:73).
- "Sonnet" there is a fixed word in the source. It is not Claude Code's name.
- The cost unit underneath it is the alias 'sonnet': `live-options.ts:25` `unitOf = list => list.find(m => m.value === 'sonnet')?.resolved`. The arch gate counts this literal: `tests/arch/baseline.literals.json`, model-names, `live-options.ts: 1`.
- The same bare word also appears in the round's hand-written confirm texts:
  - `schema/director.ts:52` "…ซึ่งกินโควตามากกว่า Sonnet ยืนยันหรือไม่"
  - `schema/director.ts:53` "…ใช้ Fable ซึ่งกินโควตามากกว่า Sonnet หลายเท่า…"
- It also appears in the advisor options: `schema/bot.ts:53-55`, labels 'Sonnet'/'Opus'/'Fable', and help "ได้ผลเมื่อบอตหรือผู้ช่วยย่อยใช้ Haiku หรือ Sonnet".

### 1c. The overview card shows the raw "opus"

- The hero card renders `overview-page.html:9` `<span class="badge">{{ state.config.model }}</span>`. That is the stored value as it is: "opus" on the real PC, "sonnet" in the preview (`tests/web-fixture.ts:87` `model: 'sonnet'`). The picture `tests/look/shots/wide/overview.png` shows the badges "sonnet", "effort medium" and "ถามก่อนทุกครั้ง".
- The data comes from `GET /api/state` (`routes/app.ts:41`), then `server.ts:378` `fullState`, then `server.ts:415` `config: { model: cfg.model, effort: cfg.effort, … }`. The contract is `lib/contract/app.ts:77` `config: z.looseObject({ model: z.string(), effort: z.string(), permissionMode: z.string() })`.
- No step on that path looks up Claude Code's name.
- The two badges beside it are rendered differently:
  - Effort `overview-page.html:10` → `core/i18n/overview.ts:6` gives "effort medium". This is also a raw id inside a word from i18n.
  - Mode `overview-page.html:11` → `overview.ts:7` gives Thai words.
- The surveys already flagged this (`docs/review/architecture-2026-11-16/surveys.json`): "The overview shows the raw model and effort ids while the bot page shows Claude Code's labels from the schema options: two renderings of one value."
- **The page already holds Claude Code's name for that value:**
  - `core/state/app.store.ts:51` loads the settings schema together with the state.
  - The overview's own check reads it: `core/i18n/checks.ts:112-115` `model.meta.options?.[S.config.model]` and `m.label ?? S.config.model` gives "บอตใช้ Opus 5.5 ระดับ สูงสุด".

## 2. Every place a page shows a model name

Source column: **CC** is Claude Code's display name. It comes from `displayName` (`discord-bot.ps1:466` `name = (Get-PlainLine "$($x.displayName)" 60)`), kept in `lib/claude-models.ts:14` and offered through `modelOf` (`:90`) or the schema labels (`live-options.ts:32`, `:80`). **raw** is an alias or id as stored. **hand** is a word written in the app's code.

| Page and spot | File:line | What shows (preview) | Source |
|---|---|---|---|
| Overview hero badge | `overview-page.html:9` | "sonnet" (real PC: "opus") | **raw** (`server.ts:415`) |
| Overview hero effort badge | `overview-page.html:10`, `overview.ts:6` | "effort medium" | **raw** id inside a hand word |
| Overview check "model not in Claude Code's list" | `checks.ts:111` | `โมเดลที่ตั้งไว้ (opus) ไม่อยู่ในรายการ…` | **raw** on purpose: an unlisted value has no name |
| Overview check "dear model + high effort" | `checks.ts:115` | `บอตใช้ Opus 5.5 ระดับ สูงสุด` | **CC** (schema label), raw fallback |
| Bot page "โมเดล": trigger and option names | `setting-field.html:37`, `:40` | "Sonnet 5.5", "Opus 5.5"… | **CC** (`live-options.ts:32`) |
| Bot page "โมเดล": option help and closed hint | `setting-field.html:44`, `:24` | "… · ประมาณ 2× ของ Sonnet" | about line **CC**, "Sonnet" **hand** (`contract/models.ts:72-73`) |
| Bot page "โมเดล": quota badge | `setting-field.html:41` | "โควตา ~2×" | number from the price table, no name |
| Reset tooltip, "saved meanwhile" note, conflict dialog | `setting-field.ts:53-54`, `setting-field.html:20`, `:141`, `settings-save.ts:132` (all through `show()`, `schema.ts:139-148`) | "คืนค่าเริ่มต้น (Sonnet 5.5)" | **CC** label, **raw** fallback when there is no list or the value is unlisted (`schema.ts:147`) |
| Option that is no longer offered | `schema.ts:119-121` | raw value + "ไม่มีในรายการแล้ว" | **raw** (no name exists) |
| Bot page "ที่ปรึกษา (advisor)" and the same field on the director page (`director-page.ts:46`) | `schema/bot.ts:51-56` | "Sonnet", "Opus", "Fable" | **hand** (S3 replaces these with `/advisor`) |
| Director "โมเดลที่ใช้บันทึก", with a list | `live-options.ts:71-83` | "Sonnet 5.5" + "สมดุล · กินโควตาเท่า Sonnet" (`tests/look/shots/wide/director.png`) | name **CC**, cost word **hand** |
| Director "โมเดลที่ใช้บันทึก", no list | `live-options.ts:74` returns null, so `schema/director.ts:50-53` | "Haiku", "Sonnet", "Opus", "Fable" | **hand** |
| Director round confirm dialogs | `schema/director.ts:52-53` | "…มากกว่า Sonnet", "…ใช้ Fable…" | **hand** |
| Director readiness "model-capped" line | `director-ready.ts:80`, `core/i18n/director.ts:77`, data `lib/progress-app.ts:88-94` | "โมเดลของรอบตั้งเป็น Fable 5.1 … ใช้ Sonnet 5.5 แทน" | **CC** (`progress-app.ts:92` `modelOf(v)?.name ?? v`) |
| Director "รอบล่าสุด · ใครทำรอบ" | `progress-cards.ts:452`, `core/i18n/director.ts:33` `` `ผู้ช่วยย่อย ${w}` `` | "ผู้ช่วยย่อย sonnet" (`director.png`) | **raw** alias from the round's settings file (`progress-app.ts:117`) |
| Usage page "ตามโมเดล" table | `usage-page.html:63` `{{ m.model }}` (mono) | "claude-sonnet-5-5" (`usage.png`) | **raw** full id from the session files (`lib/usage.ts:101`, `:46` drops `[1m]`, `:241`, `:262`) |
| Account card | `account-card.ts:31-34` | plan "Claude Ultra", version | **CC** (no model names) |
| Discord "online" DM (not a page) | `lib/notices.ts:77` `${bot.model} · effort ${bot.effort}` | "opus · effort high" | **raw**. ADR-022:154 says notices stay the same in every stage. |

The claude-info route (`routes/workspaces.ts:119`) sends `models` (`lib/account.ts:97`, `:114`), but the contract `ClaudeInfo` (`lib/contract/app.ts:143`) does not declare them. Only the bot page's account card asks for that answer. The overview does not.

## 3. The quota line in the model dropdown (ADR-021 2a: "บรรทัดโควตาเทียบกับรุ่นที่ Claude Code เรียกว่า sonnet", ADR-021:49)

**How it is computed** (`live-options.ts:25-37`):
1. unit = `resolved` of the list entry whose `value === 'sonnet'` (today `claude-sonnet-5-5`, fixture `tests/claude-models-fixture.ts:12`).
2. For each model: `ratio = costRatio(m.resolved || m.value, unit)`. That is the ratio of *input* list prices from the hand table `PRICES` (`contract/models.ts:30-44`, `inputPrice` :59, `costRatio` :63-67), rounded to 2 places.
3. `help = about + costWords(ratio)` (:33). `cost = ratio` (:34). Ratio ≥ 2 or unknown asks first (:35).
4. The page draws `costLabel(cost)` as the badge (`schema.ts:150`: `${c}×` or `1/${round(1/c)}×`).

**Where "Sonnet" comes from:** the fixed word in `contract/models.ts:72-73`. It was written in commit 6168807 (2026-11-15), when the app offered only the four aliases haiku/sonnet/opus/fable. "Sonnet" then meant exactly one choice. ADR-021 2a (2026-11-16) put Claude Code's whole list of 14 models in the dropdown, and the word stayed.

**What each row says.** Five rows are verified in the picture (`bot-models-open.png`, wide). The rest I computed by hand from `PRICES` and the fixture; they were not run.

| Row (CC name) | resolved | input $/MTok | ratio | badge | line | Seen |
|---|---|---|---|---|---|---|
| Default (recommended) | claude-opus-5-5 | 4 | 2 | โควตา ~2× | ประมาณ 2× ของ Sonnet | picture |
| Opus 5.5 | claude-opus-5-5 | 4 | 2 | ~2× | ประมาณ 2× ของ Sonnet | picture |
| Fable 5.2 | claude-fable-5-2 | 8 | 4 | ~4× | ประมาณ 4× ของ Sonnet | picture |
| Sonnet 5.5 | claude-sonnet-5-5 | 2 | 1 | ~1× | กินโควตาเท่า Sonnet | picture |
| Haiku 5.5 | claude-haiku-5-5 | 0.1 | 0.05 | ~1/20× | ประมาณ 1/20 ของ Sonnet | picture |
| Fable 5.1 | claude-fable-5-1 | 10 | 5 | ~5× | ประมาณ 5× ของ Sonnet | by hand |
| Haiku 4.5 | claude-haiku-4-5-20251001 | 1 | 0.5 | ~1/2× | ประมาณ 1/2 ของ Sonnet | by hand |
| **Sonnet 5** | claude-sonnet-5 | 2 | 1 | ~1× | **กินโควตาเท่า Sonnet** | by hand |
| Opus 5, Opus 4.8, 4.7, 4.6 | … | 5 | 2.5 | ~2.5× | ประมาณ 2.5× ของ Sonnet | by hand |
| Fable 5 | claude-fable-5 | 10 | 5 | ~5× | ประมาณ 5× ของ Sonnet | by hand |
| **Sonnet 4.6** | claude-sonnet-4-6 | 3 | 1.5 | ~1.5× | **ประมาณ 1.5× ของ Sonnet** | by hand |

**Why the owner finds it ambiguous** (my inference):
1. The list holds three Sonnets (Sonnet 5.5, Sonnet 5, Sonnet 4.6), and "Sonnet" alone does not say which.
2. The row "Sonnet 4.6" says it costs "1.5× of Sonnet", and the row "Sonnet 5" says "same as Sonnet". A Sonnet is measured against an unnamed Sonnet.
3. The badge "โควตา ~2×" names no reference at all, and the same number is said twice per row (complaint 1a).
4. The unit follows whatever the alias `sonnet` means today in Claude Code. When Claude Code moves the alias, every row changes meaning silently.

**Side observations, not part of the complaints:**
- The ratio uses input price only. The bot's traffic is mostly cache reads (`usage.png`: 122.2M cache read of 131.8M). The table's cache-read ratios differ from the input ratios for some rows. For example, Sonnet 5 has cacheRead 0.2 against 0.1, which is 2×, but the row says "เท่า". Fable 5 has 1.0 against 0.1, which is 10×, but the row says 5×.
- The comment at `contract/models.ts:61` assumes the subscription quota falls "in about the same proportion" as API prices. I did not verify that against an official source.
- If Claude Code ever drops the alias `sonnet`, unit becomes undefined. Every model then shows "ยังไม่รู้ราคา" and asks first (`live-options.ts:30-35`). That is today's behaviour too.

## 4. Tests and pictures that pin these texts

**Pictures pin nothing.** `tests/look/shots/` is gitignored (`.gitignore:22`). The pictures are rewritten each run and nothing compares them. `tests/look/pages.look.ts` checks layout (`lint.ts`, `check()` :134-143) and counts: 14 model options and 5 effort options at :207-208. Its rule that each option's words wrap inside the list (:201) would catch longer lines that get cut off.

Pictures that will look different, in all three sizes (`wide`, `middle`, `phone`):

| Picture | Changes with |
|---|---|
| `bot-models-open.png` | 1a (badge gone) and 1b ("ของ Sonnet 5.5"). This is the only picture with an open model list. |
| `bot.png`, `bot-open.png` | 1b: the hint under "โมเดล" ("…กินโควตาเท่า Sonnet 5.5") |
| `director.png`, `director-open.png`, `director-forum.png`, `director-bot-running.png` | 1b: the round model hint ("สมดุล · กินโควตาเท่า Sonnet 5.5"). Also "ผู้ช่วยย่อย sonnet" if that adjacent fix is done (look stand-in `worker: 'sonnet'`, `pages.look.ts:114`). |
| `overview.png`, `overview-open.png` | 1c: the hero badge "sonnet" becomes "Sonnet 5.5". Also the effort badge if the adjacent fix is done. |
| `usage.png`, `usage-open.png`, `usage-90-days.png` | Only if the adjacent usage-name fix is done |
| `bot-efforts-open.png` | No change (effort options have `rank`, no `cost`, so no badge) |

**Unit tests that pin the texts or data:**
- `tests/settings/models.test.ts`:
  - :67-70 pin the `costWords` strings ("ประมาณ 2× ของ Sonnet", "ประมาณ 1/20 ของ Sonnet", "กินโควตาเท่า Sonnet", "ยังไม่รู้ราคา").
  - :114-115 pin the whole option, including help "…· ประมาณ 2× ของ Sonnet" / "…· กินโควตาเท่า Sonnet" and `cost`.
  - :116-120 pin `cost` values.
  - :126 pins "New · ยังไม่รู้ราคา".
  - :157 pins the round option "ละเอียดที่สุด · ประมาณ 5× ของ Sonnet".
- `tests/settings/web-settings.test.ts:72` pins the `Choice` shape including `cost: undefined`. :79-86 pin `costFrom` resolution. Both change only if `Choice.cost` / `costFrom` are removed.
- Kept as they are:
  - `config.model` stays the raw value: `tests/settings-api-test.ps1:92` (`$st.config.model -eq 'fable'`) and `checks.ts:111`.
  - `byModel.model` stays the id: `tests/settings/usage.test.ts:113`, :135, :143 and `tests/usage-test.ps1:79`.

**Overview hero badge:** no test pins it (grep across `tests/` found none). A fix needs a new assertion.

**Flow** (`tests/flow/pages.flow.ts`):
- `pickAnother` (:122-130) chooses options by `.badge.warn`, and :770 checks the not-offered `.badge.warn`. The quota badge is a plain `.badge`, so removing it changes neither.
- The model-list test (:732-740) reads `mat-option b`, the names, so it is unaffected.
- The director stand-in `worker: 'sonnet'` is at :664.

**Planted bugs** (exact source lines; must be edited in the same commit if these lines change):
- `tests/mutations/live-options.json:38` (the `unitOf` line) and :42 (`return [id, { ...o, label: m.name,`).
- `tests/mutations/pages-models.json:21`, :25, :29 hold `schema.ts` lines that are not touched by the proposals below.

**Arch gates:**
- model-names: `live-options.ts: 1` (the 'sonnet' unit), `schema/bot.ts: 3`, `schema/director.ts: 4`, `hooks/guard.ts: 4`.
- model-defaults: `schema/bot.ts:36`, `schema/director.ts:44` (`.default('sonnet')`).
- knip: the baseline is a list that fails when it changes in either direction (ADR-022:39). Removing the badge must also remove `costLabel`, otherwise it becomes a new unused export. `quota` is an object key, which knip does not list. `costLabel`, `costWords`, `costRatio` and `FIELD_TEXT` are not in `tests/arch/baseline.knip.json` today.

## 5. Smallest change per complaint, and the data each needs

**Constraints kept:**
- Each option's numeric `cost` stays. `riskGate` uses it as rank (`service.ts:293`), the overview check uses it (`checks.ts:114` `m.cost >= 2`), and the ask-first threshold uses it (`live-options.ts:35`).
- The unit stays "the model Claude Code calls sonnet", because that was the owner's choice (ADR-021:49).
- `config.model` and `byModel.model` stay raw on the wire.

### P1. Quota said once (complaint 1a)

Keep the line under each option, which states the reference, and drop the badge.
- `setting-field.html:41`: delete the badge line.
- `setting-field.ts:11`, `:33`: drop the `costLabel` import and field.
- `schema.ts:150`: delete `costLabel` (needed for knip).
- `text.ts:13`: delete `quota`.

Data needed: none.

Result: each option says the cost once. The closed field still says the chosen model's cost through its help (`setting-field.html:24`).

The round's "ตามบอต" option loses its only dynamic number. Its help already says "กินโควตาตามโมเดลของบอต" (`schema/director.ts:48`), which is said once and is true. After that, `Choice.cost` and the `costFrom` resolution (`schema.ts:108`, `:115-117`, `meta.ts:28-30`, `schema/director.ts:48`, web `schema.ts:5`) feed nothing. I recommend removing them in the same commit, with `web-settings.test.ts:72` and `:79-86`, so no dead path stays.

Alternative, if the owner prefers the at-a-glance badge: keep the badge, drop `costWords` from the help, and make the badge say "โควตา ~2× ของ Sonnet 5.5". This is larger:
- The page needs the unit's name (a new schema meta field, or a text per option).
- The "ตามบอต" badge needs it too.
- The closed field would no longer show any cost.

### P2. Compare against the full model name (complaint 1b)

Data needed: the unit model's Claude Code name. It is already stored: the `name` of the list entry whose `value` is the unit alias, in `.local/claude-info.json` (`claude-models.ts:11-18`, from `displayName`).

Change:
- The Claude Code adapter (`sources/claude-code/info` in PLAN §2) returns the unit entry `{ resolved, name }`. It becomes the one place the alias 'sonnet' is written, which takes `live-options.ts` model-names from 1 to 0.
- `costWords(ratio, unitName)` gives "ประมาณ 2× ของ Sonnet 5.5" / "กินโควตาเท่า Sonnet 5.5" / "ประมาณ 1/20 ของ Sonnet 5.5".
- `live-options.ts:33` and `:80` pass `unit.name`.
- The round's confirm texts (`schema/director.ts:52-53`) either use the same unit name or say it generically. S3's helper field replaces these hand options anyway.

Optional: the unit's own row could say it is the reference, instead of the tautology "Sonnet 5.5 … กินโควตาเท่า Sonnet 5.5".

Edit `models.test.ts:67-70`, `:114-115`, `:157` and `tests/mutations/live-options.json:38` and `:42`. Expected words should come from the fixture's name (`CLAUDE_MODELS` value 'sonnet', name 'Sonnet 5.5'), not a new literal.

### P3. Overview card shows Claude Code's name (complaint 1c)

Data needed: none new. The page already holds `x-options[value].label = m.name` for `bot.model` (`service.ts:174-181`), loaded at app open (`app.store.ts:51`).

Change:
- `overview-page.html:9` renders a computed value. It reads `settings.rev()`, then calls `show(state.config.model, settings.draft.leaf('bot.model'))`, the existing helper at `schema.ts:139-148`.
- That is the same rendering as the bot page and as `checks.ts:112-115`. Better: one small function in the root model service that R7/S3 creates, used by the badge and by `checks.ts:112-115`. Today `checks.ts:112-115` does the same lookup by hand.

What shows in each case:

| Value | Shows |
|---|---|
| A listed alias | Claude Code's name ("Opus 5.5") |
| `default` | "Default (recommended)", Claude Code's own name for that entry. If the owner wants "Opus 5.5" here, that is a decision: use the entry that has the same `resolved` id. |
| A value Claude Code no longer lists | The raw value (`schema.ts:147`). The danger check `checks.ts:111` already says why. |
| No list yet, or settings not loaded | The raw value, as today |

Add a flow assertion: the hero badge equals the fixture's name for the preview's `model: 'sonnet'` (`web-fixture.ts:87`). Nothing pins the badge today.

A server-side alternative (`modelName: modelOf(cfg.model)?.name` at `server.ts:415` plus `lib/contract/app.ts:77`) also works. It would be a second way to name the same value, against the direction of PLAN R7. I do not recommend it.

### Same raw-name pattern, not among the three complaints (flagged separately)

- **Overview effort badge** "effort medium" (`overview.ts:6`, `overview-page.html:10`): `show(config.effort, leaf('bot.effort'))` gives "กลาง". The wrapper word should become Thai.
- **Director "ผู้ช่วยย่อย sonnet"** (`core/i18n/director.ts:33`, data `progress-app.ts:117`):
  - Name it server-side with `modelOf`, as `cappedOf` already does (`progress-app.ts:92`), or through PLAN §4's `subagentChoice`.
  - Keep 'inherit' and 'progress-recorder' as they are.
  - The look and flow stand-ins use `worker: 'sonnet'` (`pages.look.ts:114`, `pages.flow.ts:664`).
- **Usage table id** "claude-sonnet-5-5" (`usage-page.html:63`):
  - Keep `model` as the id (tests pin it). Add an optional name from Claude Code's list by `resolved`, and show the id as a tooltip, as ADR-007:185 did for tool names.
  - This needs a rule, because `default` and `opus` share `claude-opus-5-5`: prefer an entry whose `value` is the id, else the alias entry.
  - Ids not in the list (older sessions) stay raw.
  - ADR-018:48 had already listed "ชื่อโมเดลแบบเต็ม" as not done.
- **Discord "online" DM** `${bot.model} · effort ${bot.effort}` (`lib/notices.ts:77`): leave it. ADR-022:154 keeps notice texts the same in every stage.
- **Advisor labels** "Sonnet", "Opus", "Fable" (`schema/bot.ts:51-56`): hand words. S3 rebuilds this field from `/advisor`.

## 6. Not verified

- The owner's exact meaning of all three complaints beyond ADR-022:68 (section 0).
- Every row marked "by hand" in the section 3 table. I ran no app code or tests: `knownModels` reads `.local`, and the worktree is read-only.
- Whether viewers other than owners load `/api/schema` (P3 falls back to the raw value if not). I did not read the access rules for that route.
- Whether the subscription quota really falls in proportion to API input prices.
- How the pictures look after the changes. I did not run look or flow.

## Official source

- code.claude.com/docs/en/agent-sdk/typescript, read 2026-11-16:

  ```ts
  type ModelInfo = { value: string; resolvedModel?: string; displayName: string; description: string; supportsEffort?: boolean; supportedEffortLevels?: (...)[]; … }
  ```

  `displayName` is described as "Human-readable display name", and `supportedModels()` "Returns available models with display info". This is the field the app keeps as `name`.
