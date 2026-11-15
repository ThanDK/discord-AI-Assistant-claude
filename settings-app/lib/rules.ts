// Permission rules broad enough to let anyone who can steer the bot run arbitrary code (audit
// R-24, D-6). Computed here once, for the overview warning and the save check, so the page and
// any future client agree. Both lists count: in "ask first" mode one click on the Allow button
// (which reaches everyone on the DM allowlist) gives an `ask` rule the same power as `allow`.
// Pure module.

// Tools whose bare or wildcard form means "anything".
const POWER_TOOLS = new Set(['Bash', 'PowerShell', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'Read', 'WebFetch'])
const SHELLS = new Set(['Bash', 'PowerShell'])
// Command heads that run code they are handed or that a package brings with it: any rule on
// them without a fixed sub-command is arbitrary code (`npm i <pkg>` runs install scripts).
const RUNNERS = new Set([
  'npm', 'pnpm', 'yarn', 'bun', 'node', 'deno', 'python', 'python3', 'py', 'pip', 'pip3', 'uv', 'poetry',
  'ruby', 'gem', 'perl', 'php', 'composer', 'cargo', 'go', 'dotnet', 'java', 'make', 'cmake', 'msbuild',
  'git', 'gh', 'docker', 'winget', 'choco', 'scoop', 'curl', 'wget', 'find', 'xargs', 'env', 'start',
])
// Heads that run whatever follows, whatever the sub-command.
const ALWAYS = new Set(['npx', 'bunx', 'pnpx', 'uvx', 'pipx', 'sh', 'bash', 'zsh', 'cmd', 'pwsh', 'powershell',
  'wsl', 'iex', 'invoke-expression', 'eval', 'exec', 'sudo', 'runas', 'start-process', 'mshta', 'rundll32',
  'regsvr32', 'cscript', 'wscript', 'certutil', 'bitsadmin'])
const WILD = /^(\*|\*\*|\*:\*|)$/

// A tool name, then what it may do in brackets (or nothing): Bash(npm test:*), Write, WebFetch(domain:x).
const SHAPE = /^([A-Za-z]+)(?:\((.*)\))?$/s

export type BroadRule = { rule: string; list: 'allow' | 'ask'; why: string }

// A rule of a shell (Bash, PowerShell), told by its tool. The guard hands every such rule of "allow" and "ask"
// to every person, whatever their role (hooks/guard.ts checkShell; ADR-020 C9).
export const isShellRule = (rule: string): boolean => SHELLS.has(String(rule).trim().match(SHAPE)?.[1] ?? '')

// Why a rule is too broad, or null. `Bash(npm test:*)` is fine; `Bash(npm:*)` is not.
export function broadWhy(rule: string): string | null {
  const r = String(rule).trim()
  const m = r.match(SHAPE)
  if (!m) {
    if (/^mcp__.*\*/.test(r)) return 'wildcard ของเครื่องมือ MCP ให้ทุกเครื่องมือของ server นั้น'
    return null
  }
  const [, tool, spec = ''] = m
  if (POWER_TOOLS.has(tool) && WILD.test(spec.trim())) return `${tool} ทุกอย่างโดยไม่จำกัด`
  if (tool === 'WebFetch' && /^domain:\*/.test(spec.trim())) return 'เปิดเว็บได้ทุกโดเมน'
  if (!SHELLS.has(tool)) return null
  // Bash(npm run build:*) → words before the trailing :* or *
  const words = spec.replace(/(:\*|\s\*|\*)$/, '').trim().split(/\s+/).filter(Boolean)
  const head = (words[0] ?? '').toLowerCase().replace(/\.exe$/, '')
  if (!head) return `${tool} ทุกคำสั่ง`
  if (ALWAYS.has(head)) return `${head} รันคำสั่งหรือโปรแกรมอะไรก็ได้ที่ส่งตามมา`
  if (RUNNERS.has(head) && (words.length === 1 || words[1].startsWith('-'))) return `${head} ทุกคำสั่งย่อย = รันโค้ดอะไรก็ได้ (เช่น ติดตั้งแพ็กเกจที่มีสคริปต์)`
  if (words.length === 1 && /\*$/.test(spec)) return `${head} พร้อมอาร์กิวเมนต์อะไรก็ได้`
  return null
}

export function broadRules(custom: { allow?: string[]; ask?: string[] }): BroadRule[] {
  const out: BroadRule[] = []
  for (const list of ['allow', 'ask'] as const) {
    for (const rule of custom[list] ?? []) {
      const why = broadWhy(rule)
      if (why) out.push({ rule, list, why })
    }
  }
  return out
}
