# Why the bot could not read Discord attachments (2026-11-10)

Measured on Claude Code 2.1.302, Windows. Written by an AI at the creator's request.

## What happened

On the real bot at 09:51 the plugin downloaded an image to its inbox
(`~/.claude/channels/discord/inbox`) and the Read tool answered:
"... is outside C:\Discord Project\bot; the permissions.blockReadsOutsideWorkingDirectories setting
blocks reads outside the working directories." The guard had allowed the read. The inbox was listed
under `permissions.additionalDirectories` in `bot/.claude/settings.json`, and the folder is trusted.
After an Admin role was set and the bot restarted, the app wrote the limit as `false` and the same
read worked, which is why it looked like an image problem. Every attachment was affected, for as
long as nobody held a role that reads the whole disk: the default.

## Measurements

Each row is one `claude -p` run on the small model that calls Read once. "Limit" is
`blockReadsOutsideWorkingDirectories: true`.

| Limit set in | Folder added by | Folder | Result |
|---|---|---|---|
| `--settings` file | `additionalDirectories` in the same file, forward slashes | scratch | read |
| `--settings` file | same, backslashes | scratch | read |
| `--settings` file | same | the real inbox | read |
| `--settings` file | `--add-dir` | scratch | read |
| project `.claude/settings.json`, folder not trusted | `additionalDirectories` there | scratch | refused, with "Ignoring 1 permissions.additionalDirectories entry ... this workspace has not been trusted" |
| project `.claude/settings.json`, trusted (under the project root) | `additionalDirectories` there | scratch | refused, no warning |
| same | same | the real inbox | refused, no warning |
| same | `--add-dir` the inbox | the real inbox | read |
| same | `--add-dir` the inbox | another outside folder | refused, and the message lists the inbox as a working directory |

## Conclusion

While the limit is on, a folder listed under `additionalDirectories` in the project's own
settings file does not count as a working directory, trusted or not. The same list from `--settings`
or a folder named with `--add-dir` does. The official pages (permissions, settings, changelog) do not
say this either way: checked by a docs agent, 7 lookups, about 56,000 tokens.

## How to hand the folders over: more measurements

| Way | Counts for the read limit | Loads skills, commands and agents from the folder |
|---|---|---|
| `--add-dir <folder>` | yes | **yes**: a probe skill, a probe command and a probe agent in the folder's `.claude` were all listed in the session |
| `--settings <file>` with `permissions.additionalDirectories` | yes, also when the limit itself is set in the project's own file | no: none of the three was listed |
| the project's `.claude/settings.json` | no | not reached |

The file exactly as Windows PowerShell 5.1 writes it (no BOM, with one folder and with two) was
accepted, and the inbox was read through it. A folder that is not in the file stayed refused.

## Fix

One list for every layer, set once in a role:

- **Source.** A role's `read` and `write` folders (settings, page `/app/roles`). The app compiles them
  into the guard's policy file, `.local/workspaces/<id>/guard.json`, out of the bot's reach.
- **Guard** (`settings-app/hooks/guard.ts`). Reads each person's folders from that file, as before.
- **Claude Code's own limit.** `discord-bot.ps1` `Get-ReadDirs` reads the same file, puts the plugin's
  inbox first (from the state folder, as the guard does), and `Start-Bot` writes
  `.local/launch-dirs.json` with the one key `permissions.additionalDirectories`, passed as
  `--settings`. No `--add-dir`. `launch-args` shows the list as `readDirs` and writes nothing.
- The launcher reads the people the way the guard's `readPeople` does: one field of another shape and
  nobody unlocks anything, so then only the inbox is opened. A folder that is missing, or holds a
  character a command line could take another way, is left out with a warning.

What the guard gained on the way:

- **Nothing a tool loads or runs by itself may be written, in any folder** (rule `write.protected`,
  which only a role with the system-files group unlocks): `CLAUDE.md`, `CLAUDE.local.md`,
  `AGENTS.md`, `.mcp.json`, `.gitmodules`, `*.code-workspace`, and anything under `.claude`,
  `.claude-plugin`, `.git`, `.githooks`, `.husky`, `.vscode`, `.github/workflows`,
  `.github/actions`. Before, this held only for the first five inside the bot's folder, so a role
  with a write folder could plant a skill or a hook in a project. Reads did not change.
- **Every path name a tool can carry is checked.** A notebook edit with both `file_path` and
  `notebook_path` was checked on the first only.
- **A role folder is spelled one way only** (app schema, guard, launcher hold the same rule): not a
  drive, no `.` or `..` part, no name ending in a dot or space, no colon past the drive. `C:/.` and
  `C:/:$I30:$INDEX_ALLOCATION` are the whole drive, and `C:/Windows.` is `C:/Windows`.
- **A folder whose real path is a whole drive opens nothing** (a junction to `C:\`). Probed by hand;
  there is no test, because a test that leaves a link to `C:\` in a temp folder is one careless
  recursive delete away from the drive.
- `discord-bot.ps1 logs` now lists the passes a role gave (time, tool, rules, role), next to the refusals.

## What the verifiers found

Three verifier agents, each with a call budget. None found a way to inject an argument or to forge a
digest line.

1. On the first version (`--add-dir` for every listed folder): skills load from such a folder, and
   the guard's config rule covered only the bot's folder. That is why the design moved to `--settings`.
2. On the one-list version: the digest dropped passes whose rule name has a space (`named tool`);
   `C:\.` passed as "not a whole drive" in the app, the guard and the launcher; a notebook edit was
   checked on one of its two names; the launcher took shapes of the policy that the guard refuses.
   All fixed, each with a test that fails without the fix.
3. On those fixes: the drive could still be named as a stream or reached through a junction, and
   `.githooks`, GitHub workflows, `AGENTS.md` and `*.code-workspace` were still writable. Fixed.

## Still open

- **The real bot with the new launch line.** Deployed and started on 2026-11-10; see HANDOFF for what
  was checked. A read of an attachment while nobody holds a role that reads the whole disk has not
  been tried on Discord yet.
- **Source code is code that runs later.** A role that may write in a project can change a script the
  owner later runs, or `package.json`. The rule covers only what a tool loads or runs by itself.
- **git brings the same files in.** `git pull` or `git switch` checks out whatever the remote holds,
  `CLAUDE.md` and `.claude` included. It needs push access to that remote.
- **A custom hooks folder.** A repository whose `core.hooksPath` names a folder other than
  `.githooks` or `.husky` is not covered by name (the git commands have their own hook checks).
- **A folder inside a `.claude` folder** (a Claude Code worktree) can be read through a role but not
  written without the system-files group: the rule cannot tell it from that folder's config.
- **Inside the bot's own folder** a project's `.vscode`, `.husky`, `.githooks`, `.gitmodules`,
  `AGENTS.md` and workflows now need the system-files group too.
- A folder added to a role while the bot runs is opened by the guard at once and by Claude Code at
  the next bot start (the roles page says so).
- The plugin writes flat files named `<time>-<id>.<ext>` into the inbox (seen in the folder, not read
  from its source).

## Cost

Docs lookups about 56,000 and 42,000 tokens; verifiers about 116,000, 138,000 and 148,000; and 19
one-line runs on the small model for the measurements.
