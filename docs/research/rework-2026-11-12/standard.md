# Standard for AI-facing documents and skills (rework 2026-11-12)

Reader report for the docs rework. It answers five questions, then sets out the standard (36 rules and a checklist). The repo's current skills (`writing-docs`, `best-practice-first` and the rest) were not invoked and are not used as sources. The guidance comes only from the sources the owner sent, plus the official Claude Code docs for mechanics.

**Why this exists.** The creator's words, from the message that started the rework (session transcript `C:\Users\potat\.claude\projects\C--Discord-Project\bac8d6ce-66f2-4331-8bf2-834afd45711c.jsonl`, the user message that carries both articles):

> "ai ทำงานที่ fix จนไม่สามารถคุยปัญหาได้เช่น หลักการคิด quality of life หรือ หลักการออกแบบ case ที่ user จริงใช้ไม่เคยคิดได้ เลยไม่เคยมีแผน และทำให้งานออกมาต้องสั่งใหม่จนทำให้เปลืองโควต้าและ การใช้ สกิล ที่บางครั้งไม่เปน จริง หรือ stritct the rules ในเอกสาร เช่น openclaw"

And for this round: "รอบนี้ห้ามใช้สกิลเดิม rework doc นะ ควรอิงที่ส่งเท่านั้น".

## Sources and versions

| Source | Version read | Where |
|---|---|---|
| mattpocock skills | commit `4ae2317` (2026-10-31) | `C:\Skill\mattpocock-skills` |
| Anthropic skills (`skill-creator`, `doc-coauthoring`) | commit `2c5958e` (2026-11-06) | `C:\Skill\anthropic-skills` |
| Skill authoring best practices ("best practices" below) | fetched 2026-11-12 as Markdown | https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices |
| Claude Code docs, fetched 2026-11-12 (the `.md` form of each page). Cited below as "skills page", "memory page" and so on, always with the heading | | https://code.claude.com/docs/en/skills · https://code.claude.com/docs/en/memory · https://code.claude.com/docs/en/hooks · https://code.claude.com/docs/en/settings · https://code.claude.com/docs/en/output-styles · https://code.claude.com/docs/en/context-window · https://code.claude.com/docs/en/large-codebases · https://code.claude.com/docs/en/features-overview |
| Anthropic engineering, "Demystifying evals for AI agents" | fetched 2026-11-12 | https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents |
| Article 1, "Claude Code's skillListingBudgetFraction: The Undocumented Setting Silently Killing Half Your Skills" (dev.to, written against Claude Code 2.1.129) | the text the owner pasted. No URL was given, so none is made up here | same transcript as above |
| Article 2, an eval write-up of an `@ngrx/signals` skill (text starts "Markdown and Hope", TL;DR "lifts pass rate from 84% to 100%") | the text the owner pasted. No URL | same transcript |
| Local Claude Code binary | `claude.exe --version` → `2.1.302 (Claude Code)`. Embedded `BUILD_TIME:"2026-10-16T15:52:41Z"` | `C:\Users\potat\AppData\Local\Microsoft\WinGet\Packages\Anthropic.ClaudeCode_Microsoft.Winget.Source_8wekyb3d8bbwe\claude.exe` |

**Version gate.** The docs describe features up to v2.1.319. This PC runs 2.1.302. Every sentence below that depends on a later version is tagged **[needs ≥ v2.1.xxx]**.

**Other writes.** Besides this file, the doc pages and the owner's pasted message were saved as working copies in this session's scratchpad (`C:\Users\potat\AppData\Local\Temp\claude\8ed7e052097e4c24\bac8d6ce-66f2-4331-8bf2-834afd45711c\scratchpad\`). Nothing in the repo was changed.

---

## 1. Principles, with quotes

### 1.1 Degrees of freedom: exact steps on a narrow bridge, direction in an open field

- Best practices, "Set appropriate degrees of freedom": "Match the level of specificity to the task's fragility and variability." High freedom fits when: "Multiple approaches are valid", "Decisions depend on context", "Heuristics guide the approach". Low freedom fits when: "Operations are fragile and error-prone", "Consistency is critical", "A specific sequence must be followed". The analogy: "**Narrow bridge with cliffs on both sides:** There's only one safe way forward. Provide specific guardrails and exact instructions (low freedom)… **Open field with no hazards:** Many paths lead to success. Give general direction and trust Claude to find the best route (high freedom). Example: code reviews where context determines the best approach."
- Template strictness follows the same split (best practices, "Template pattern"): "For strict requirements … ALWAYS use this exact template structure". For flexible guidance: "Here is a sensible default format, but use your best judgment".
- Avoid menus. Give one default with an escape hatch (best practices, "Avoid offering too many options"). Its good example is labelled "Provide a default".

**Applied here.** Deploys, Discord side effects, secrets, tokens and cost are narrow bridges. Design, ideas, quality of life and explaining are open fields. The first review (`docs/research/docs-rework-review-2026-11-12.md` L11, L52-56) diagnoses the current skills as treating everything as a narrow bridge. The primary sources above support the principle behind that diagnosis. This reader did not open the current skills, so the diagnosis itself rests on the review.

### 1.2 Conciseness: add only what Claude does not already have

- Best practices, "Concise is key": "The context window is a public good." "**Default assumption:** Claude is already very smart" … "Only add context Claude doesn't already have. Challenge each piece of information: 'Does Claude really need this explanation?' … 'Does this paragraph justify its token cost?'"
- Claude Code skills page, "Types of skill content": "Once a skill loads, its content stays in context across turns, so every line is a recurring token cost. State what to do rather than narrating how or why."
- Memory page, "Write effective instructions": "target under 200 lines per CLAUDE.md file. Longer files consume more context and reduce adherence." Imports "don't reduce its context cost".
- `writing-for-agents/SKILL.md` L43 calls the failure **sprawl**: "a document simply too long, even when every line is live and unique. Attention thins across the excess".

### 1.3 Explain the why instead of MUST/NEVER, and how that squares with "state what to do"

- `skill-creator/SKILL.md` L139: "Try to explain to the model why things are important in lieu of heavy-handed musty MUSTs." L302: "If you find yourself writing ALWAYS or NEVER in all caps, or using super rigid structures, that's a yellow flag — if possible, reframe and explain the reasoning so that the model understands why the thing you're asking for is important."
- These seem to conflict with the Claude Code skills page ("State what to do rather than narrating how or why") and with no-op pruning (`writing-for-agents` L81). The conflict resolves by freedom level. On a narrow bridge, state the exact what, and a one-clause reason is enough. In an open field the reason *is* the instruction, because Claude has to make a judgment call and the why is what it judges by. Narration (an account of what was tried on which day) belongs in neither. Best practices also shows strong words where they belong: "ALWAYS use this exact template" for strict formats. Its Claude A/B example even has Claude suggest "MUST filter" when a rule was missed ("Develop Skills iteratively with Claude", step 4). So capitals are a narrow-bridge tool, not a style.

### 1.4 Positive phrasing

`writing-for-agents/SKILL.md` L74: "steering by prohibition drags the forbidden behaviour into context and makes it _more_ available, not less … Prompt the **positive**: state the target behaviour … A prohibition earns its place only as a hard guardrail you cannot phrase positively; even then, pair it with the positive target so attention lands on what to do."

### 1.5 Completion criteria

- `writing-for-agents/SKILL.md` L45-52: "Every step ends on a **completion criterion** … **Clarity**: can the agent tell done from not-done? A vague bound ('understanding reached') invites **premature completion** … **Demand**: … 'Every modified model accounted for' forces thorough work where 'produce a change list' does not … The strongest criteria are both checkable and exhaustive."
- Worked examples. `diagnosing-bugs/SKILL.md` L57-66: "Phase 1 is done when … you can name **one command** … that you have **already run at least once**". `to-questionnaire/SKILL.md` L12-16 ends each step on "Done when …". `.agents/writing-docs.md` L81-96 has a "Done when" checklist.
- Best practices, "Use workflows for complex tasks": "provide a checklist that Claude can copy into its response and check off as it progresses."

### 1.6 Progressive disclosure

- `writing-for-agents/SKILL.md` L39: "Branching is the cleanest disclosure test: inline what every branch needs, and push behind a pointer what only some branches reach." L41 (co-location): "Keep a concept's definition, rules, and caveats under one heading rather than scattered, so reading one part brings its neighbours with it."
- Best practices, "Progressive disclosure patterns": "Keep the `SKILL.md` body under 500 lines". "Avoid deeply nested references": "**Keep references one level deep from `SKILL.md`**", because Claude "might use commands such as `head -100` to preview content". "Structure longer reference files with a table of contents": "For reference files longer than 100 lines, include a table of contents at the top."
- `skill-creator/SKILL.md` L88-91 lists three levels: metadata (~100 words, always loaded), body (<500 lines, loaded on trigger), resources (as needed).

### 1.7 One source of truth

- `writing-for-agents/SKILL.md` L78: "Keep each meaning in a **single source of truth** … **Duplication** … costs maintenance and tokens, and inflates a meaning's prominence on the ladder past its real rank." L79: "The **environment** is a source of truth too (`package.json` scripts, config files, the directory layout, `--help` output), and a document that restates it is a **cache** … Cache what the agent cannot find by looking: the unwritten convention, the reason behind a choice, the gotcha no config confesses."
- `handoff/SKILL.md` L12: "Do not duplicate content already captured in other artifacts … Reference them by path or URL instead." `wayfinder/SKILL.md` L23: "The map is an **index**, not a store."

### 1.8 Leading words and context pointers

- `writing-for-agents/SKILL.md` L63: "A **leading word** is a compact concept already living in the model's pretraining … reach for an existing word first." L72: "Assume every document is carrying restatements that leading words retire."
- L12-18: a skill description or a line naming a doc is a **context pointer**. "The pointer's _wording_, not its target, decides when the agent reaches the material … Front-load the leading word … One trigger per branch. Synonyms that rename a single branch are one branch written twice".
- Best practices, "Use consistent terminology": "Choose one term and use it throughout the Skill".

### 1.9 Pruning

- `writing-for-agents/SKILL.md` L80: "Without a pruning discipline the default fate is **sediment**: stale layers that settle because adding feels safe and removing feels risky". L81: "Hunt **no-ops** sentence by sentence … The test (does it change behaviour versus the default?) is model-relative … settle it by running the document, not by debate. When a sentence fails, delete the whole sentence rather than trim words from it."
- `skill-creator/SKILL.md` L300: "**Keep the prompt lean.** … read the transcripts, not just the final outputs".
- `doc-coauthoring/SKILL.md` L217: "After 3 consecutive iterations with no substantial changes, ask if anything can be removed". L225-229: check for "slop", and "Whether every sentence carries weight".
- Best practices, "Avoid time-sensitive information": move old material into an "Old patterns" section.
- Claude Code has a built-in audit. Memory page, "Audit your instruction files": "`/doctor prompt-audit` … looks for problems such as instructions written for older models, references to files or commands that don't exist, and files that contradict each other" **[needs ≥ v2.1.283; this PC has 2.1.302, so available]**.

### 1.10 Generalizing from feedback (stopping every correction from becoming a rule)

- `skill-creator/SKILL.md` L298: "**Generalize from the feedback.** … if the skill … works only for those examples, it's useless. Rather than put in fiddly overfitty changes, or oppressively constrictive MUSTs, if there's some stubborn issue, you might try branching out and using different metaphors".
- mattpocock `SCOPE.md` L7-12 sets a two-part bar: "**Observed failure.** It describes something that went wrong in a real session … A hypothetical improvement … does not clear this part. **Fits the philosophy.** It does not match anything in `.out-of-scope/` or a past rejection, and it is not … a tweak to suit one person's workflow."
- Rejected ideas are kept with their reasons in `.out-of-scope/*.md`. For example, `question-limits.md` L14 separates a model that asks many questions because the plan is under-specified ("working as intended") from one that asks low-value questions ("a prompt-quality issue … The fix … belongs in the skill prompt, not in a counter").
- `retro/SKILL.md` L19: "a **mechanical** one … gets a deterministic check, full stop … Default to building the check over writing the rule."
- Claude Code features overview, "Build your setup over time": "A repeated mistake or a recurring review comment is a CLAUDE.md edit, not a one-off correction in chat."

### 1.11 Other principles the sources share

- **Concrete, verifiable wording.** Memory page, "Write effective instructions": "'Run `npm test` before committing' instead of 'Test your changes'."
- **No contradictions.** Same section: "if two instructions contradict each other, Claude may pick one arbitrarily."
- **Rules that must hold go to a hook.** Memory page, "CLAUDE.md vs auto memory": "To block an action regardless of what Claude decides, use a PreToolUse hook instead." Skills page, "Claude stops following a skill": "Claude skipped a rule that must hold every time: move the rule into a hook."
- **Skill dependencies are explicit tool calls.** `.agents/invocation.md` L16: "Call the Skill tool with 'grilling'", not a bare `/name`. L20 notes that the Skill tool takes one skill per call.
- **Subagents get a fresh context.** mattpocock `CLAUDE.md` L27: "Every skill that dispatches a subagent says to start it with a fresh context window."

---

## 2. Mechanisms and loading behaviour, and what reaches the bot

**The hard constraint.** The bot is a Claude Code session started in `C:\Discord Project\bot\`. `git -C "C:\Discord Project\bot" rev-parse --show-toplevel` → `C:/Discord Project`, so the bot sits *inside* the developers' git repo. Developer guidance must not reach it.

### 2.1 Table

"Reaches bot?" means: would a file placed at the repo root load into a session started in `bot/`?

| Mechanism | When it loads | Limits | After compaction | Reaches bot from root? | Always-on for root dev sessions without the bot? |
|---|---|---|---|---|---|
| `CLAUDE.md`, `.claude/CLAUDE.md` at root | At launch, from the cwd and **every directory above it** | Whole file up to 4 MiB. Target <200 lines | Project-root CLAUDE.md is re-read from disk | **Yes.** Memory page, "How CLAUDE.md files load": "Claude Code loads `CLAUDE.md` and `CLAUDE.local.md` from your current working directory and every directory above it." The 2.1.302 binary walks every ancestor up to the filesystem root (code quoted in 2.3) | No |
| `CLAUDE.local.md` at root | Same walk, appended after CLAUDE.md in each directory | Same | Same | **Yes.** Same sentence ("and any `CLAUDE.local.md` files alongside them"). Binary: `localFile` is set for every ancestor directory | No |
| `@path` imports | Expanded together with the file that imports them. Max depth 4 hops. External imports need one approval | Count as context. "don't reduce its context cost" | Follow their parent file | **Only if the importing file reaches the bot**. Memory page, "Import additional files": "Imported files are expanded and loaded into context alongside the CLAUDE.md that references them" | Only through a file that is itself dev-only |
| `.claude/rules/*.md` **without** `paths:` at root | At launch, "with the same priority as `.claude/CLAUDE.md`" (memory page, "Set up rules") | Like CLAUDE.md | "Project-root CLAUDE.md and unscoped rules: Re-injected from disk" (context-window page, "What survives compaction") | **Yes, by code. The docs are silent.** The docs never say that ancestor `.claude/rules/` load. The 2.1.302 binary builds `rulesDir: sh(wo,".claude","rules")` for every ancestor `wo` in the same loop as CLAUDE.md (2.3). The only doc hint is the `claudeMdExcludes` example, which "excludes a top-level CLAUDE.md and a rules directory from a parent folder" | No |
| `.claude/rules/*.md` **with** `paths:` at root | When Claude reads, writes or edits a matching file. Memory page, "Path-specific rules": "Each pattern is relative to the rule's base directory", which for project rules is "the directory that contains the rule's `.claude` folder" | 40,000 chars per file on a 200K window, 150,000-200,000 on 1M **[limit applied from v2.1.309; this PC has 2.1.302]** | Not re-injected: "Claude Code reloads them on demand" (context-window page) | **Only if the bot touches a matching file.** The bot's guard keeps its reads inside `bot/` (plus attachments), so globs such as `settings-app/**` or `docs/**` never match there. A glob such as `**/*.md` would match bot files | No: loads on demand, not always on |
| Nested `CLAUDE.md` in a developer-only folder (`settings-app/`, `docs/`) | "once Claude reads, writes, or edits another file in that subdirectory" | Same per-file on-demand limit | Reload on demand | **No.** Only subdirectories of the *session's* cwd load this way. `settings-app/` is not under `bot/` | No: on demand only. Good for per-area conventions (`settings-app/web/CLAUDE.md` already works this way) |
| Project skills `.claude/skills/` at root | **Description** at launch. Body when invoked | Listing budget: 1% of the context window in characters (§5). Each description+`when_to_use` capped at 1,536 chars | Invoked bodies re-attached, first 5,000 tokens each, 25,000 total. Listing "Rebuilt … and re-injected" **[needs ≥ v2.1.304]** | **Yes, for model-invoked skills.** Skills page, "Load skills in monorepos and subdirectories": "Claude Code loads project skills from `.claude/skills/` in the directory where you start it and in every parent directory up to the repository root". Already recorded in `docs/ADR-012-skills-and-docs-for-agents.md` L31 and `docs/DEVOPS.md` L107. The bot's guard denies the Skill tool, but the descriptions still use the bot's context. **No for `disable-model-invocation: true`**: "Description not in context" (skills page, "Control who invokes a skill"). The binary filters `!Se.disableModelInvocation` before building the listing (2.3) | Only as user-invoked skills (zero cost until typed). Not an always-on channel |
| SessionStart hook in root `.claude/settings.json` (current mechanism: `.claude/settings.json` L18-25 prints git status and `.claude/hooks/session-start.txt`, 1,860 chars) | Every `startup`, `resume`, `clear`, `compact`, `fork` when the matcher is omitted (hooks page, "Matcher patterns": "`*`, `""`, or omitted: Match all") | `additionalContext` and plain stdout are each capped at 10,000 chars. "Over the limit … Claude Code saves the output to a file … and a preview of up to the first 2,000 characters" with "no setting or environment variable to raise it" | Runs again on `compact` and adds its output to the compacted context | **No.** Settings page, "Where Claude Code keeps the local file in a git repository": "Claude Code reads the shared `.claude/settings.json` from the session's primary working directory, so to use a file committed at the repository root, start Claude Code there." Large-codebases page: "that file isn't inherited from parent directories." | **Yes.** It misses developer sessions started in a subdirectory, and it needs workspace trust in interactive sessions (hooks page, "Workspace trust") |
| Root `.claude/settings.local.json` | Read from the repo root when started in a subdirectory, **except on Windows** | | | **No on this PC.** Settings page: "When the file stays with `.claude/settings.json` instead: outside a git repository, when the repository root is your home directory, on Windows, …". A second machine on Linux or macOS would behave differently | Personal only |
| Output style (`.claude/output-styles/*.md` + `outputStyle` key) | Style files: "Project output styles load from every `.claude/output-styles/` between the working directory and the repository root." Active style: the `outputStyle` key | Sent "with every request". A custom style drops Claude Code's built-in coding instructions unless `keep-coding-instructions: true`. Edits need a restart | "System prompt and output style: Both still apply" | **The style file is visible to the bot, but it is not applied.** The selection comes from `outputStyle`, and project settings are read only from the start folder. The bot pins its own: `bot/.claude/settings.json` L107 `"outputStyle": "default"`. Note `~/.claude/settings.json` L11 has `"outputStyle": "Explanatory"`, the leak recorded in memory `bot-inherits-user-claude-settings`. Shared project settings outrank user settings (settings page, "Settings precedence") | **Yes**, for voice, language and length (reply in Thai, plain language). Output styles page, "Choose between an output style and other features": "Every response in a certain voice, length, or format" |
| Auto memory (`~/.claude/projects/<project>/memory/MEMORY.md`) | First 200 lines or 25KB at every session start. Topic files on demand | 200 lines / 25KB | "Auto memory: Re-injected from disk" | **Yes, by doc and code. Not observed live.** Memory page, "Storage location": "The `<project>` path is derived from the git repository, so all worktrees and subdirectories within the same repo share one auto memory directory." Binary `resolveEntry` uses the git root (`{base:r,via:"git"}`), so the path is `projects/C--Discord-Project/memory`. No opt-out was found: `bot/.claude/settings.json` has no `autoMemoryEnabled`, `~/.claude/settings.json` has none, and the launch args (`discord-bot.ps1` L814-829) set no `CLAUDE_CODE_DISABLE_AUTO_MEMORY`. **Counter-evidence (see 2.3):** the binary also has a cwd-keyed path (`resolveOwnProjectDir`), which matches the folder `C:\Users\potat\.claude\projects\C--Discord-Project-bot\memory`. That folder exists but is empty (listing only, never opened). There are also gates this reader did not trace | No. It is also machine-local, so ANKIDUN's machine never has it |
| User level (`~/.claude/CLAUDE.md`, `~/.claude/rules/`, `~/.claude/skills/`, `~/.claude/settings.json` hooks) | Every session of this OS user | | | **Yes.** The bot runs as the same Windows user. Memory page: user instructions are "Personal preferences for all projects". Live state (`Test-Path`, 2026-11-12): no `~\.claude\CLAUDE.md`, no `~\.claude\rules`, no `~\.claude\output-styles`. `~\.claude\skills` holds only `synced` (claude.ai skills, which load in any session signed in with that account). Nothing at `C:\CLAUDE.md`, `C:\CLAUDE.local.md`, `C:\.claude` or `C:\AGENTS.md` above the repo | No |
| `AGENTS.md` at root | Read **only when no `CLAUDE.md`, `.claude/CLAUDE.md` or `CLAUDE.local.md` sits in the working directory or above** (default `claude-md-or-agents-md`) **[needs ≥ v2.1.277]** | Like CLAUDE.md | Not stated for AGENTS.md | **No, while two things hold.** The bot has `bot/CLAUDE.md`, and memory page, "AGENTS.md", says: "An `AGENTS.md` and a `CLAUDE.md` … in your working directory or above it → Your `CLAUDE.md` files only". The project-instructions setting must also stay at its default. Changing it to `claude-md-and-agents-md` (read only from `~/.claude/settings.json`, `--settings` or managed) would make the bot read it | **Yes, but fragile.** Root sessions have no CLAUDE.md at or above the root (`~/.claude/CLAUDE.md` "doesn't count"). Untested here |
| `claudeMdExcludes` in the bot's settings | Settings key at any layer. "Arrays merge across layers" | | | A way to *let* root CLAUDE.md or rules exist while the bot skips them. This is the documented use: "This example excludes a top-level CLAUDE.md and a rules directory from a parent folder." The bot already uses it for `bot/repos/**` (`bot/.claude/settings.json` L108-113) | Possible, but **fail-open**: a missing or mistyped glob, or a new workspace, leaks everything. The 2.1.302 binary also lists `claudeMdExcludes`, `autoMemoryDirectory` and `disableAllHooks` among keys it can strip from launch-folder settings (`CKs=[…"claudeMdExcludes"…]`, function `nk`), presumably a workspace-trust rule. When that applies is UNVERIFIED |
| `skillOverrides: {"<name>":"off"}` in the bot's settings | Settings key, honored in project and local settings (skills page, "Override skill visibility from settings") | | | A bot-side way to drop root skill descriptions. Fail-open in the same way | n/a |
| `--append-system-prompt` | Launch flag | | | Only where it is passed | Not practical for desktop-app sessions |

### 2.2 Verdict for question 2

Three mechanisms can carry always-on guidance to developer sessions at the root without reaching the bot:

1. **The SessionStart hook in root `.claude/settings.json`** (the current choice). It is documented as read only from the start folder, it re-runs after compaction, and it must stay under 10,000 chars. The hooks page asks for "factual statements rather than imperative system instructions" because "Text framed as out-of-band system commands can trigger Claude's prompt-injection defenses". The hooks page also says "For instructions that never change, prefer CLAUDE.md". That advice cannot be followed here because of the bot, so the hook stays.
2. **An output style selected in root `.claude/settings.json`** for voice, language and length. It applies on every request and survives compaction. Set `keep-coding-instructions: true`.
3. **A root `AGENTS.md`.** It works only because `bot/CLAUDE.md` exists and the default setting holds, so treat it as fragile and untested.

Not usable: root `CLAUDE.md`, `.claude/CLAUDE.md`, `CLAUDE.local.md`, unscoped root rules, model-invoked root skills, auto memory, and anything under `~/.claude/`.

**Headline risk found while answering.** By the docs and by the 2.1.302 resolver code, the bot's auto memory folder is the developers' folder (`projects/C--Discord-Project/memory`). That means the bot probably loads the developers' `MEMORY.md` (Thai-reply rules, owner preferences, and pointers to internal notes). This was not confirmed on the running bot, and there is counter-evidence: a second, cwd-keyed path in the code and the empty `C--Discord-Project-bot\memory` folder. Section 2.3 lists the gates that were not traced. Typing `/memory` in the bot's terminal window would confirm it. The documented fix is `"autoMemoryEnabled": false` in the bot workspace's settings (memory page: "To turn it off for a single project, set `autoMemoryEnabled` in that project's settings"). This is an owner decision, because the bot workspace files are generated by the settings app.

### 2.3 Binary evidence (2.1.302)

How to find each snippet: `grep -a -o '.\{0,400\}<search string>.\{0,700\}' claude.exe` with the search string named in each bullet. Each found snippet was read as text and quoted here. Function names are minified and differ between builds.

- **CLAUDE.md walk** (search string `"CLAUDE.local.md")`, the memory-file loader): `for(let wo=Xe;wo!==void 0&&wo!==xLo(wo).root;wo=pC(wo))kt.unshift(wo);let rt=kt.map((wo)=>{… projectFiles:qo?[sh(wo,"CLAUDE.md"),sh(wo,".claude","CLAUDE.md")]…, rulesDir:qo?sh(wo,".claude","rules"):void 0, localFile:… sh(wo,"CLAUDE.local.md")…})`. The only ancestors skipped are those between a linked worktree root and the main repo root (`function axt(e,n){return n!==null&&Du(e,n.mainRepoRoot)&&!Du(e,n.worktreeRoot)}`).
- **Auto memory path** (search strings `[,(]Jg[,)]` and `function Zg(){return Tu(nm().dir,!0)}`): `defaultKey(e){let n=this.canonicalWcRootForProject(e);if(n!=null)return{base:n,via:"working_copy"};let r=Js(e);return r!==null?{base:r,via:"git"}:{base:e,via:"project_root"}}` and `resolveEntry … path:(xo(y,"projects",S,Jg)+Fr)` where `Jg="memory"`. Off switches: `CLAUDE_CODE_DISABLE_AUTO_MEMORY`, or the `autoMemoryEnabled` setting (`function ZR(){let e=ut();if(e.autoMemoryEnabled!==void 0)return e.autoMemoryEnabled;return!0}`).
  - **Counter-evidence and untraced gates.** The same class has `resolveOwnProjectDir=eo(()=>{if(fs()??Zg())return;if(SMe()!==Pe())return;return(xo(iS(ke()),Jg)+Fr)…})`. That is a memory path keyed on the cwd (`ke()`), which matches the empty `C--Discord-Project-bot\memory` folder. What uses it was not traced. `function em(){if(vr())return"off";if(_v())return"off";if(de())return"off";…` has three gates (`vr`, `_v`, `de`) whose meaning was not traced. `s5()` returns false when `Bht()` holds, and `Bht()` reads feature flags (`tengu_sepia_cormorant`, `tengu_umber_petrel`). The memory-file loader only adds auto memory under `if(rp()&&!wX()){… let wo=wX(),ko=HLo();if(!wo&&ko!==""){…`, and `wX` and `HLo` were not traced. So the docs and the main resolver point to sharing, but the live result is UNVERIFIED.
- **Skill listing excludes user-invoked skills** (search string `Sending ${q.length} skills via attachment`): `s=Jwe().filter((Se)=>!Se.disableModelInvocation&&!X8(Se))`.

---

## 3. Planning with the user before building, and prototyping a design question

### 3.1 Grilling (mattpocock `skills/productivity/grilling/SKILL.md`)

- **Shape.** L6: "Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it."
- **Rounds and frontier.** L8: "The **frontier** is every decision whose prerequisites are already settled … Ask the whole frontier in one round: number each question and give your recommended answer. Then wait for the user's answers before the next round." L26: "A question whose answer depends on another question still open in this round belongs to a _later_ round".
- **Recommendations.** L24: "Word each question so 'yes' accepts your recommended answer." Format at L10-22: `Q1 - title: body` followed by `➡️ recommended answer`.
- **Facts versus decisions.** L28: "Finding _facts_ is your job, never the user's … dispatch a sub-agent with a fresh context window … Don't block on it … The _decisions_ are the user's".
- **When done.** L30: "The session is done when the frontier is empty: every branch of the design tree visited, nothing left silently assumed. Do not act on it until the user confirms you have reached a shared understanding."
- **No question cap, by design.** `.out-of-scope/question-limits.md` L9-12: "The user can stop the session at any time and accept the current state of the plan … tell the model to wrap up, summarise, and move on, since natural-language steering is the intended control surface". Plain chat, not a picker. `.out-of-scope/native-question-tool.md` L9: "Structured pickers push the model towards multiple-choice questions with pre-baked answers, which is the opposite of what grilling is for".
- **What this repo did with it.** `docs/ADR-012-skills-and-docs-for-agents.md` L94 kept the one-message part (in summary: every question in one message, numbered, with a recommendation, answerable with "yes") but dropped rounds: "ไม่เอาการซักถามหลายรอบ: ผู้สร้างไม่ชอบถูกถามมาก". L84 and L101 show that `wayfinder`, `to-spec` and others were judged from their descriptions only. The first review's claim (L13, L43) is confirmed by these lines.

### 3.2 Other planning patterns in the sent sources

- **Scope the destination first, then go breadth-first** (`wayfinder/SKILL.md` L111-112): "Name the destination … Grill again, **breadth-first** this time". L11-13: "Plan, don't do … The pull to just do the work is usually the signal you've reached the edge of the map". L84-93 (**fog of war**): "don't chart what you can't yet see … The test is whether you can state the question precisely now".
- **The user's problem in the user's words** (`to-spec/SKILL.md` L23-41). Under the heading "Problem Statement": "The problem that the user is facing, from the user's perspective." Under "User Stories": "A LONG, numbered list of user stories", each "As an <actor>, I want a <feature>, so that <benefit>".
- **Mission** (`teach/SKILL.md` L75-77): "If the user is unclear about the mission … your first job should be to question the user on why … Failing to understand the mission will mean … You will have no way of judging what the user should do next." `MISSION-FORMAT.md` L10-16 has "## Why … ## Success looks like … ## Out of scope", and L29: "Push back on vagueness … A bad mission is worse than no mission."
- **Context gathering for a document** (`doc-coauthoring/SKILL.md` L36-40): "What type of document is this?" … "Who's the primary audience?" … "What's the desired impact when someone reads this?" L92-97: "Generate 5-10 numbered questions … Sufficient context has been gathered when questions show understanding - when edge cases and trade-offs can be asked about without needing basics explained."
- **Skill intent** (`skill-creator/SKILL.md` L49-58): "extract answers from the conversation history first … The user may need to fill the gaps, and should confirm before proceeding … Proactively ask questions about edge cases, input/output formats, example files, success criteria".
- **Invented scenarios** (`domain-modeling/SKILL.md` L52-54): "stress-test them with specific scenarios. Invent scenarios that probe edge cases and force the user to be precise".
- **Cheap checkpoints mid-work.** `diagnosing-bugs/SKILL.md` L98: "**Show the ranked list to the user before testing.** … Cheap checkpoint, big time saver. Don't block on it". `tdd/SKILL.md` L22: "Before writing any test, write down the seams under test and confirm them with the user."
- **When the answer sits with someone else** (`to-questionnaire/SKILL.md` L7-9): "a Markdown document they hand to one person to fill in async … **Grill the send, not the subject.**" This fits questions for ANKIDUN.

### 3.3 Prototyping a design question (`skills/engineering/prototype/`)

- `SKILL.md` L8: "A prototype is **throwaway code that answers a question**. The question decides the shape." There are two branches (L14-15): "Does this logic / state model feel right?" → one shareable HTML file. "What should this look like?" → several radically different variants on one route.
- Rules for both (L21-26): mark it as throwaway, make it trivial to run, no persistence, skip the polish, show the state after every action, and "Capture it when done … the verdict and the question it settled".
- `UI.md` L38: "Default to **3 variants**. More than 5 stops being radically different". L54: "Variants must be **structurally different** … Three slightly-tweaked card grids isn't a UI prototype, it's wallpaper." L16: prefer the real page ("A throwaway route on its own is a vacuum"). L96: "The interesting feedback is usually '**I want the header from B with the sidebar from C**'".
- `LOGIC.md` L20: "write down what state model and what question you're prototyping … at the top of the demo". L39: "Write it for a non-developer. Every label is in **domain language**". L48: scenarios cover "the happy path, a tricky edge case, an attempt at something that should be illegal". L54: "the interesting moments are when they say 'wait, that shouldn't be possible' … those are the bugs in the _idea_".
- Fit with this repo: settings-app pages and Discord-bot flows (the `/progress-record` round, for example) are exactly "what should this look like" and "does this flow feel right" questions.

---

## 4. Testing documents and skills

### 4.1 Reader testing with a fresh agent (`doc-coauthoring/SKILL.md` Stage 3, L242-331)

- Goal (L244): "Test the document with a fresh Claude (no context bleed) to verify it works for readers."
- Steps: predict 5-10 realistic reader questions (L255-259). "For each question, invoke a sub-agent with just the document content and the question" (L265). Run extra checks "for ambiguity, false assumptions, contradictions" (L273). Fix and loop (L277-286).
- Exit (L331): "When Reader Claude consistently answers questions correctly and doesn't surface new gaps or ambiguities, the doc is ready."
- Best practices, "Develop Skills iteratively with Claude", uses the same idea for skills. "Claude A" writes, "Claude B (a fresh instance with the Skill loaded)" tests on real tasks, and you "Iterate based on observation".

### 4.2 With-skill versus without-skill (`skill-creator`)

- L171: "For each test case, spawn two subagents in the same turn — one with the skill, one without … Launch everything at once". The baseline (L184-186) is no skill for a new skill, or the old version (a snapshot) when improving.
- Claude Code docs, skills page, "Evaluate and iterate on a skill": "Seeing a skill trigger tells you Claude found it, not that it did what you intended … run each one in a fresh session with the skill available and again with it turned off … A fresh session matters because leftover context from authoring the skill will mask gaps". To turn a project skill off for the baseline, use `skillOverrides` `"off"`.
- Best practices, "Build evaluations first": "**Create evaluations BEFORE writing extensive documentation.** … Run Claude on representative tasks without a Skill. Document specific failures … Build three scenarios … Write minimal instructions … compare against baseline".
- **Assertions.** `skill-creator/SKILL.md` L203: "Good assertions are objectively verifiable … Subjective skills (writing style, design quality) are better evaluated qualitatively — don't force assertions onto things that need human judgment." `agents/grader.md` L9: "A passing grade on a weak assertion is worse than useless — it creates false confidence." L72: "*discriminating*: it passes when the skill genuinely succeeds and fails when it doesn't." `agents/analyzer.md` L214: an assertion that passes "in both configurations … may not differentiate skill value".
- **Blind comparison** (`agents/comparator.md` L196): "Stay blind … Judge purely on output quality."
- **When to stop** (`skill-creator/SKILL.md` L318-321). Keep going until "The user says they're happy", "The feedback is all empty (everything looks good)", or "You're not making meaningful progress". L26 allows a light mode: "just vibe with me".
- **This repo today.** The first review (L28) found that the only eval (`best-practice-first`, 34 graders) checks format only. That fails the "discriminating" bar above (UNVERIFIED by this reader; the eval files were not opened).

### 4.3 Trigger tests

- `skill-creator/SKILL.md` L339-358: 20 queries, 8-10 should-trigger and 8-10 should-not. The queries must be realistic, with "file paths, personal context … typos or casual speech". "the most valuable ones are the near-misses … don't make should-not-trigger queries obviously irrelevant."
- `scripts/run_loop.py` L252-254: `--runs-per-query` defaults to 3 and `--holdout` to 0.4. `run_eval.py` L192 and L231-234: trigger threshold 0.5. `run_loop` picks the best description "by test score rather than train score to avoid overfitting" (SKILL.md L394). `improve_description.py` L132: "about 100-200 words … hard limit of 1024 characters".
- **What triggering can and cannot do** (L398): "Claude only consults skills for tasks it can't easily handle on its own — simple, one-step queries … may not trigger a skill even if the description matches perfectly". Article 2 measured this as a recall ceiling: three description variants all scored "6/13 = 46.2%" train and "3/7 = 42.9%" test, with "Precision was already 100%". It also cites a Vercel benchmark ("uninvoked in 56% of cases") and Anthropic's "5 out of 6". Both are second-hand and UNVERIFIED here.
- **Consequence for this repo.** A skill the session *must* use (session start, Discord safety) should not depend on auto-triggering. Put its core in the always-on channel (SessionStart text) or make it a hook.

### 4.4 Saturation

- Anthropic, "Demystifying evals for AI agents" (verified on the page): "An eval at 100% tracks regressions but provides no signal for improvement."
- Article 2: "100% pass rate is a saturation signal. Time to add harder evals, not to declare victory."

### 4.5 Cost

Article 2 measured +13.7s and +12,416 tokens per run with the skill, and 84% → 100% pass rate (one run per cell, which it calls "directional signal, not … p-values"). Eval runs here spend the shared Max subscription. Scale is the owner's decision (see owner questions).

---

## 5. Skill listing budget: facts

### 5.1 What the docs say (skills page, "Skill descriptions are cut short")

- "The listing always contains every skill name, but if you have many skills, Claude Code drops some descriptions to fit the listing's character budget … The budget scales at 1% of the model's context window. When the listing overflows, Claude Code drops descriptions starting with the skills you invoke least, so the skills you use most keep their full text."
- "To raise the budget, set the `skillListingBudgetFraction` setting (for example, `0.02` = 2%) or the `SLASH_COMMAND_TOOL_CHAR_BUDGET` environment variable to a fixed character count … each entry's combined text is capped at 1,536 characters regardless of budget. The cap is configurable with `skillListingMaxDescChars`."
- "When the listing exceeds its budget, Claude Code also writes a warning to the debug log, visible with `--debug`." "The Skills row in `/context` reports the size of the listing after the budget is applied" **[since v2.1.196]**. `/skill-doctor` shows each skill's cost and use **[needs ≥ v2.1.252]**. `/doctor` gives an estimate.
- Frontmatter reference: `description` plus `when_to_use` "is truncated at 1,536 characters in the skill listing". `when_to_use` is "Appended to `description` in the skill listing".
- `disable-model-invocation: true`: "Description not in context". `skillOverrides` can set `"name-only"` (listed without description) or `"off"`.

### 5.2 What the 2.1.302 binary does

Search strings: `skillListingBudgetFraction` (schema and budget function), `Skill listing over budget: ${e.length}` (the overflow function, at byte offset 251,109,590, read with `dd … skip=$((OFF-3500)) count=6000`), and `function fPt(` (the score).

- Setting schema: `skillListingBudgetFraction:()=>v().gt(0).lte(1).optional().describe("Fraction of the context window (in characters) reserved for the skill listing sent to Claude (default: 0.01 = 1%)…")`. `skillListingMaxDescChars` default 1536.
- Budget: `var opr=0.01,pfn=4,rpr=200000; … function dlt(e,n=pfn){let r=ZW(process.env.SLASH_COMMAND_TOOL_CHAR_BUDGET);if(r)return r;let s=ipr(),h=(e??rpr)*n*s;return Math.max(1,Math.floor(h))}`. The listing call passes `yh(mainLoopModel)` as `n`, and `yh` returns 4 or 3 chars per token depending on the model. So the budget is **context window × 3 or 4 × 0.01 characters**: 6,000-8,000 chars on a 200K window, 30,000-40,000 on 1M. It does not depend on how long the conversation is. The first review's "× 4" (L22) is right only for the models where `yh` returns 4.
- Entry text: `- name: description - when_to_use`, cut at 1,536 with `…`.
- Overflow (function `gfn`): it logs `Skill listing over budget: ${e.length} skills, ${D} chars > ${y} budget — descriptions will be truncated…` at level `warn`. Bundled skills and `name-only` entries are fixed. Every other skill starts as name-only. Then the remaining skills are sorted by score, highest first, and get their full description back greedily while it fits. In other words, the lowest-scoring skills lose their **whole description**, not just a trimmed tail.
- Score: `function fPt(e){let n=no(ue().skillUsage??{},e);if(!n)return 0;let r=(Date.now()-n.lastUsedAt)/86400000,s=Math.pow(0.5,r/7);return n.usageCount*Math.max(s,0.1)}`. This is use count weighted by recency (7-day half-life, floor 0.1). A never-used skill scores 0. The tie order among zero-score skills is UNVERIFIED (JavaScript sort is stable, so probably listing order).

### 5.3 Article 1's claims against 2.1.302

| Claim (article 1, written for 2.1.129) | 2.1.302 | Evidence |
|---|---|---|
| Default fraction is 0.04 | Not true of 2.1.302: 0.01 | binary `opr=0.01`, schema text, docs "1%" |
| Fraction of the *remaining* context, so it shrinks in long sessions | Not true of 2.1.302 | `dlt` uses the full window × chars-per-token × fraction |
| Skills at the bottom of the (alphabetical) order are dropped, so prefix names with `a-`, `b-` | Not true of 2.1.302: names always stay, descriptions are dropped by least recent use | `gfn`, `fPt`, docs |
| No warning | Not true of 2.1.302 | debug-log warn string above |
| `claude --verbose` prints `[skills] budget=… dropped=…` | String absent from the 2.1.302 binary | `grep -a -c "\[skills\] budget"` → `0` |
| `trigger:` frontmatter field | Not a Claude Code field. Unknown fields are ignored | frontmatter reference: "Claude Code ignores a field it doesn't recognize without reporting an error" |
| The fraction is not validated | Not true of 2.1.302: `>0` and `≤1` | schema `gt(0).lte(1)` |
| 2.1.129 behaviour | UNVERIFIED (that binary was not tested) | |

**For this repo now.** There are 8 root skills (`.claude/skills/`). The first review estimated about 2,800 chars of descriptions, plus plugin and bundled skills in developer sessions. Run `/context` (Skills row) or `/skill-doctor` before touching the fraction. A separate hypothesis: on 2.1.302 the skill *listing* may not be re-sent after compaction, because the docs gate that on v2.1.304. That could explain skills going unused in long sessions. UNVERIFIED.

---

## Unverified

- That the running bot loads the developers' `MEMORY.md`. This is from the docs and the main resolver only. Against it: the cwd-keyed `resolveOwnProjectDir`, the empty `C--Discord-Project-bot\memory` folder, and the untraced gates `vr`, `_v`, `de`, `Bht`, `wX` and `HLo`. Confirming it needs `/memory` in the bot's window.
- That unscoped root `.claude/rules/` reach the bot. This is from 2.1.302 code reading. The docs are silent.
- The tie order among never-used skills when the listing overflows. The bytes-per-token value (3 or 4) for the models in use.
- Whether 2.1.302 re-sends the skill listing after compaction (the docs gate it on v2.1.304). This is a hypothesis for "skills not used" in long sessions.
- When the binary strips `claudeMdExcludes` or `autoMemoryDirectory` from launch-folder settings (the `CKs` list).
- The root `AGENTS.md` separation (documented, not tried).
- Article 1's statements about 2.1.129. Article 2's second-hand Vercel and "5 out of 6" figures.
- Whether any developer starts sessions in a subdirectory (they would miss the root SessionStart hook).
- The current `best-practice-first` eval graders' content (taken from the first review, not opened).

## Decisions waiting for the owner

1. Turn auto memory off in the bot workspace (`"autoMemoryEnabled": false` in the settings the app writes for `bot/`)? Recommended: yes, at the next planned restart. Checking `/memory` in the bot window first is optional.
2. Replace ADR-012 L94 ("ไม่เอาการซักถามหลายรอบ") with round-based planning (rule 22) for new work and design questions, where "พอ ทำเลย" stops it at any time? Recommended: yes.
3. Which always-on channel carries developer guidance: the SessionStart text alone, the SessionStart text plus an output style for voice and language, or a root `AGENTS.md` (fragile), or a root `CLAUDE.md` with a bot-side `claudeMdExcludes` (fail-open)? Recommended: SessionStart text plus an output style.
4. How much shared quota testing may spend: one fresh-reader test per rewritten document, plus one with/without comparison of the new design-discussion skill on three real past questions? Recommended: yes, once, after writing.
5. Who the real users are, for the users-and-use-cases document (rule 21): who is in the Discord server, what devices they use, what a normal day with the bot looks like, and what annoys them. Only the owners know this.

---

## 6. The standard

Each rule says what to do and why. **[bridge]** means exact, fixed wording is wanted. **[field]** means the writer uses judgment. The source follows each rule. The owner's four complaints map to these rules: no plan → 21-24. No real-user cases → 21, 23. Skills not really used → 3, 4, 18, 31-34. Strict rules that kill creativity → 9, 10, 26, 27.

### A. Where each kind of knowledge lives

1. **[bridge]** Keep the repo root free of `CLAUDE.md`, `.claude/CLAUDE.md`, `CLAUDE.local.md` and unscoped `.claude/rules/*.md`. A session started in `bot/` loads every one of them. *(memory: "How CLAUDE.md files load"; binary walk §2.3)*
2. **[bridge]** Put the developers' always-on guidance in the root SessionStart text. Keep it far under 10,000 characters and write it as facts about the project. It is read only from the start folder, so the bot never gets it. Over the cap, Claude sees only a 2,000-character preview. *(settings page; hooks "Add context for Claude", "JSON output")*
3. **[bridge]** Give each root skill that a human starts `disable-model-invocation: true`. Its description then costs nothing in the bot's context or in developer sessions. *(skills "Control who invokes a skill"; ADR-012 L31)*
4. **[field]** Make a skill model-invoked only when Claude must reach it on its own, at a moment a person would forget to call it. *(SKILL-MECHANICS.md L12)*
5. **[bridge]** Move a rule that must hold every time into a hook, a test or the guard, and keep only the reason in prose. Instruction files are context, not enforcement. *(memory "CLAUDE.md vs auto memory"; skills "Claude stops following a skill"; retro L19)*
6. **[field]** Put per-area conventions in a `CLAUDE.md` inside that developer-only folder (`settings-app/`, `docs/`). It loads when work reaches the folder and never reaches the bot. *(memory "How CLAUDE.md files load"; `settings-app/web/CLAUDE.md` already works this way)*
7. **[bridge]** Keep project guidance out of auto memory and `~/.claude/`. Auto memory exists only on one machine, and by the docs and the resolver code it is shared with the bot through the git root (not confirmed live). User files reach every session of this Windows user. *(memory "Storage location"; binary `resolveEntry`, §2.3)*
8. **[field]** Give each fact one home and point to it. Leave lookups to the environment (scripts, config, `--help`) and write down only what looking cannot find: the reason, the unwritten convention, the gotcha. *(writing-for-agents L78-79; handoff L12)*

### B. How to write

9. **[both]** Decide the freedom level of each section before writing it. Narrow bridges (deploy, Discord side effects, secrets, cost) get exact steps and commands. Open fields (design, ideas, quality of life, explaining) get the goal, the user, the trade-offs and one default. *(best practices "Set appropriate degrees of freedom")*
10. **[field]** In open-field sections, give the reason in a clause and let Claude judge. Keep capitals and "exactly" for narrow-bridge guardrails, each paired with its target. *(skill-creator L139, L302; best practices "Template pattern")*
11. **[field]** Write the behaviour you want, not the one you fear. Naming the forbidden act makes it more available. *(writing-for-agents L74)*
12. **[field]** Keep a sentence only if it changes what Claude would do without it. When it fails, delete the whole sentence. *(best practices "Concise is key"; writing-for-agents L81)*
13. **[bridge]** End every step with a checkable "done when", demanding enough to force the legwork. A vague end invites premature completion. *(writing-for-agents L45-52; diagnosing-bugs L57-66)*
14. **[field]** Use one word per concept in every file and record it in `docs/GLOSSARY.md`. Reach for an existing, widely known word before coining one. *(best practices "Use consistent terminology"; writing-for-agents L63; domain-modeling GLOSSARY-FORMAT.md)*
15. **[bridge]** Keep files small enough to be read whole. Session-start text and CLAUDE.md-type files stay under 200 lines, `SKILL.md` under 500 lines, and references go one level deep. Any reference file over 100 lines opens with a contents list. *(memory "Write effective instructions"; best practices "Progressive disclosure patterns", "Structure longer reference files")*
16. **[field]** Inline what every branch needs. Put what only some branches need behind a pointer that says when to open it. *(writing-for-agents L39; best practices "Pattern 3")*
17. **[field]** Keep the present and the past in separate places. Instructions describe the current method, and history goes to `archive/` or an "old patterns" section. *(best practices "Avoid time-sensitive information"; writing-for-agents L80)*
18. **[bridge]** Write each model-invoked description as what it does plus when to use it, in the third person, with the key case first. Give one trigger per distinct situation, phrased in the words the owners really type (Thai and English). Stay far under 1,536 characters. Be specific about the situation, not padded with synonyms. *(best practices "Writing effective descriptions"; skills frontmatter reference; writing-for-agents L14-18; skill-creator L67 "a little bit 'pushy'")*
19. **[bridge]** Put the most important instructions at the top of `SKILL.md`, and word lasting guidance for the whole task ("after every edit"). After compaction only the first 5,000 tokens come back. *(skills "Skill content lifecycle", "Claude stops following a skill")*
20. **[bridge]** Name a dependency as "Call the Skill tool with X", one skill per call. Start every dispatched subagent with a fresh context. *(.agents/invocation.md L16-20; mattpocock CLAUDE.md L27)*

### C. The user, and planning before building

21. **[field]** Keep one document that says who uses the system and how in real life: the people, their devices, their day, and what annoys them. Every design discussion starts from it. *(to-spec L23-41; teach MISSION-FORMAT.md L10-31; doc-coauthoring L36-40)*
22. **[field]** Start new work and design questions with a planning conversation. Ask the whole frontier each round, numbered, each question with a recommendation and worded so "yes" accepts it. Look facts up yourself. Stop when the frontier is empty and the owner confirms. The owner can say "พอ ทำเลย" at any time. *(grilling L6-30; question-limits.md L9-14)*
23. **[field]** Invent concrete scenarios before building: an ordinary day, a tricky edge, something that should be impossible. Test the design against them, not only against failure cases. *(domain-modeling L52-54; prototype LOGIC.md L48)*
24. **[field]** Answer "what should this look like" or "does this flow feel right" with a throwaway prototype the owner can click: three structurally different variants, or one HTML file in domain words. Record the verdict. *(prototype SKILL.md L8-26, UI.md L38-54, LOGIC.md L20-54)*
25. **[field]** When a decision needs knowledge only the other developer has, write a questionnaire for them instead of guessing. *(to-questionnaire L7-16)*
26. **[field]** Treat other products, OpenClaw included, as options to compare from primary sources, each with its trade-off. They are not a required first step or a verdict. *(research/SKILL.md L10; best practices "Avoid offering too many options"; owner's message quoted above)*

### D. Feedback and pruning

27. **[bridge]** Let a correction become a written rule only when it describes a real failure *and* fits the principles already written. Otherwise fold it into an existing principle, or record it as rejected along with the reason. *(SCOPE.md L7-12; skill-creator L298; .out-of-scope/*.md)*
28. **[bridge]** Send a mechanical mistake to a check (test, lint, hook) and a judgment mistake to one line in a document. *(retro L19)*
29. **[field]** Settle a conflict between two rules by deciding and deleting one. Contradictions make Claude pick at random. *(memory "Write effective instructions")*
30. **[field]** Once per version, prune every AI-facing file for stale lines, no-ops and conflicts (`/doctor prompt-audit`, then read). Removing is the default move. *(memory "Audit your instruction files"; writing-for-agents L80-81; skill-creator L300)*

### E. Testing

31. **[bridge]** Before a document is done, give it to a fresh agent together with the 5-10 questions its readers will ask, and fix what it gets wrong. *(doc-coauthoring Stage 3, L242-331)*
32. **[bridge]** Test a skill in fresh sessions against the same realistic prompts run without it (for a new skill) or with the old version (for a changed one). Keep a change only if it beats that baseline. *(skills "Evaluate and iterate on a skill"; skill-creator L171-186; best practices "Build evaluations first")*
33. **[field]** Write assertions that a wrong answer would fail, checking substance over format. Judge open-field skills with the owner by reading outputs. *(grader.md L9, L72; skill-creator L203)*
34. **[bridge]** Test triggering with realistic should and should-not prompts, including near-misses and the owners' own phrasing, three runs each. If recall stays low, move the essential part into an always-on channel instead of rewording again. *(skill-creator L339-358, L398; run_loop.py L252-254; article 2)*
35. **[field]** Treat a 100% pass rate as a sign the test set is too easy, and add harder cases. *("Demystifying evals for AI agents"; article 2)*
36. **[field]** Read the transcripts, not just the answers, and cut the parts of a document that make the model waste time or never get opened. *(skill-creator L300; best practices "Observe how Claude navigates Skills")*

### Checklist before calling a document or skill done

- [ ] Where it lives was checked against §2: it reaches developer sessions and not the bot (no new root CLAUDE.md, rules or local file; skill invocation chosen on purpose).
- [ ] Each section is marked in your head as bridge or field, and written at that freedom level.
- [ ] Every step ends on a checkable "done when".
- [ ] No sentence restates what Claude does by default, the environment already says, or another file owns. Pointers replace copies.
- [ ] Prohibitions are rare and each has its positive target and a one-clause reason.
- [ ] Terms match `docs/GLOSSARY.md`, and new terms were added there.
- [ ] Size: session-start text under 10,000 characters (aim far below). CLAUDE.md-type file under 200 lines. `SKILL.md` under 500 lines. References one level deep, with a contents list over 100 lines.
- [ ] Description: what plus when, third person, key case first, the owners' real phrasing, far under 1,536 characters.
- [ ] Most important instructions are at the top. Lasting guidance is worded for the whole task.
- [ ] Design or new-work documents cite the users-and-use-cases document and contain at least one ordinary-day scenario.
- [ ] Any new rule cleared the two-part bar (real failure, fits the principles). Mechanical rules went to a check instead.
- [ ] No dates as conditions. History moved to the archive.
- [ ] A fresh agent answered the 5-10 reader questions correctly (rule 31).
- [ ] For a skill: a with/without (or old/new) comparison and a trigger check were run at the scale the owner approved, and a 100% score led to harder cases.
- [ ] Nothing in it contradicts another AI-facing file, checked by searching for the topic across `.claude/`, `docs/` and the hook text.

