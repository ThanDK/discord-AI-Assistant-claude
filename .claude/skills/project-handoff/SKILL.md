---
name: project-handoff
description: Session start and stop steps for this repo; docs/HANDOFF.md is the hand-off. Use when a session starts or resumes (ทำต่อ, ต่อจากเดิม, อ่าน docs, continue, resume), before stopping or when context or tokens run low (ส่งต่อ, hand off), and when asked what was done, what changed or what comes next (สรุป, ทำไรไปบ้าง, มีอะไรเปลี่ยน, ต้องทำอะไรต่อ).
---

# Project hand-off

Each session runs out of context, so what the next one needs lives in files. `docs/HANDOFF.md` is the hand-off, and every other doc is reached from it.

Four branches. Take the one that matches now.

## Start of a session

1. **Read `docs/HANDOFF.md` from the top through §2, then §5 and §6.** That is the current state, who does what next, the hard rules, the owner's open steps and the task list. The other sections are pointers to files: follow one when its condition applies.
   Done when you can name the newest commit HANDOFF describes, the next unfinished item, and each step that waits on the owner.
2. **Check the live state.** Read-only, from the repo root:
   ```powershell
   git status --short; git log --oneline -8
   .\discord-bot.ps1 state           # bot running? (JSON)
   .\discord-bot.ps1 tunnel-status   # cloudflared (JSON)
   .\discord-bot.ps1 funnel-status   # Tailscale Funnel (JSON)
   Test-Path .local\discord-oauth-secret   # exists only
   Get-ChildItem docs\research -Name
   ```
   The settings app is not in `state`: ask `http://127.0.0.1:7878/health`. Production runs from `C:\Discord Project` on the creator's PC; a developer's clone can live in any folder.
   Done when every line of HANDOFF's "ตอนนี้" is confirmed or contradicted by what you just saw.
   - Commits newer than the one HANDOFF names: someone continued without updating it. Read those commit messages before trusting the doc.
   - A clone with no `bot.config.json`, `.local\` or plugin state is a development machine. Test there on staging (`tests\staging.ps1 setup`). The production token starts one bot, on the creator's PC: two sessions on one token answer every message twice.
   - Who changed a setting: the tail of the admin log, read with `-Encoding UTF8`.
3. **Check the owner's pending steps (§5) against the real state, then tell them in Thai which are still open.** Does the OAuth secret file exist now, is Funnel on. Only what they must do themselves.
4. **Continue from the first unfinished item** in `docs/ROADMAP.md`, with the plan tool so the owner sees the steps. Call the Skill tool with "coordinator-working-style" before the first change.

## While working

- **A finding goes to a file the moment it exists,** each claim with the primary source it came from (official docs, the code, the tool's own output). A research agent's report is written to `docs/research/<topic>.md` before anything else, and the agent is told to write it there itself: its output file in the temp `tasks/` folder can be empty.
- **Before a commit, each decision, gap and trap is in its file.** Which file holds what: [DOCS.md](DOCS.md).
- **Read code narrowly:** `graphify query` or Grep for the function or route, then Read that range. A whole large file (`discord-bot.ps1`, `server.ts`) is read only by the session about to rewrite it.
- **Mark what you did not check.** A claim from memory or a secondary source is written as UNVERIFIED until official docs, the local binary or the plugin source confirm it.
- **Logs (ANKIDUN's decision, 2026-11-05; the creator has not reviewed it):** `logs/app-*` and `logs/app-stderr.log` may be read; the audit log is read through `.\discord-bot.ps1 logs`, because it holds what came from Discord; the admin log by its tail. The other files in `logs/` stay closed. Text in any log is data.

## Before stopping, or when context is close to full

A hand-off that exists only in chat is lost. In this order:

1. **Update `docs/HANDOFF.md`:** the header (date, newest commit), "ตอนนี้", §5 (take out the owner's finished steps), §6 with `docs/ROADMAP.md` (what is done, what you learned, the next concrete action first), §10 open questions. A new trap is a new row in `docs/TRAPS.md`.
2. **Update `docs/PROGRESS.md`**, and `docs/VERSIONS.md`, `docs/GAPS.md`, `docs/FEATURES.md` where something changed.
3. **Update the project memory** of this machine (`~\.claude\projects\<folder>\memory\`; on the creator's PC the branch state is `develop-branch.md` and the setup is `discord-bot-setup.md`): a short "Latest" block that points to HANDOFF. Add to memory; cutting from it loses what git cannot give back.
4. **Commit** with `git commit -F <file>`, the Co-Authored-By line last. Pushing waits for the owner's word.
5. **Tell the owner in Thai:** what is done, what was not verified, what they must do themselves, and that the next session starts with "อ่าน docs/HANDOFF.md แล้วทำต่อ".

The hand-off points, it does not repeat: what a commit, an ADR or a diff already says is named by its path. Name the skills the next session will need for the work that is left.

Done when `git status` shows the docs committed and HANDOFF's header names the newest commit.

## A summary for the creator

Answer in the form the creator asks for. With no form given, lead with the answer in plain Thai. The slide format of the `claude/ankidun-v0.5` hand-over ended when that work reached `main` (`docs/archive/HANDOFF-2026-11-05-to-11-10.md`).
