// S3 projectors (ROADMAP 1.2, ADR-002 §2): what the bot's generated files must say, as pure
// functions of the settings and the folders involved. lib/store.ts writes them and is their only
// writer; tests/settings/s3.test.ts holds them to golden values.

// The guard's view of one workspace (hooks/guard.ts --policy, stored at
// .local/workspaces/<id>/guard.json): the bot's home folder, the log folder its refusals go to,
// and the MCP tools allowed in that workspace on top of the guard's own list (none until W2 adds
// per-workspace MCP servers). The attachment inbox is always the plugin's own.
export type GuardPolicy = { v: 1; home: string; logs: string; tools: string[] }
export function guardPolicy(home: string, logs: string, tools: string[] = []): GuardPolicy {
  return { v: 1, home, logs, tools: [...new Set(tools)].sort() }
}

// The hook commands Claude Code runs through its shell: quoted, forward slashes. The guard gets
// the policy file of the workspace whose settings.json holds the command. A character that bash,
// PowerShell or cmd would still expand inside double quotes is refused: a mangled guard.ts path
// makes bun exit 1, which Claude Code treats as "allow" (fail open).
const SHELL_SPECIAL = /[$`"%!\r\n]/
export function hookCommands(hooksDir: string, policyFile: string): Record<'notify' | 'guard' | 'audit', string> {
  for (const p of [hooksDir, policyFile]) {
    if (SHELL_SPECIAL.test(p)) throw new Error(`hook path ${p} contains a character a shell would expand ($ \` " % !); move the folder`)
  }
  const fwd = (p: string) => p.replace(/\\/g, '/')
  const run = (file: string, args = '') => `bun "${fwd(hooksDir)}/${file}"${args ? ` ${args}` : ''}`
  return { notify: run('notify.ts', 'online'), guard: run('guard.ts', `--policy "${fwd(policyFile)}"`), audit: run('audit.ts') }
}
