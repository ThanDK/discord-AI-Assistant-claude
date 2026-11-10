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

## Fix

`discord-bot.ps1` `Get-LaunchSpec` names the plugin's inbox at launch: `--add-dir "<state folder>\inbox"`.
The path comes from the state folder the launcher already knows, not from a file, so a hand edit of
`settings.json` cannot widen it. `start` creates the inbox first, because the plugin makes it only at
the first download. The guard is unchanged: it already allows reads from the inbox and refuses
writes there (`tests/guard-test.ts`, two cases added to pin that).

## What the verifier found, and what was dropped

The first version read the whole `additionalDirectories` list and named every folder, role folders
included. One verifier agent (17 lookups, about 116,000 tokens) found no way to inject an argument,
and one real risk: Claude Code loads `.claude/skills` from a folder named with `--add-dir`
(changelog 2.1.309), and the guard's config rule covers `.claude` only inside the bot's folder. A
person whose role may write in a folder could put a skill there, and the shared session would load
it for everyone. Not run against real Claude Code, but not ruled out. So role folders are not named.

## Still open

- **A role's folders cannot be read while the limit is on.** Same fault as the inbox. They become
  readable only when a role in use turns the limit off. The fix needs the guard to refuse writes to
  `.claude` inside role folders first, and guard edits wait for the bot to be off.
- The real bot with the new launch line: it needs a deploy and a bot restart.
- The plugin writes flat files named `<time>-<id>.<ext>` into the inbox (seen in the folder, not read
  from its source), so a sender cannot create a `.claude` subfolder there.
