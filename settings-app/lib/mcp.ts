// ROADMAP 2.3: the MCP catalog page, read-only. For each listed workspace, the MCP servers its
// folder declares (<home>/.mcp.json: names and transport only, never the command, arguments or
// environment, which can hold keys) and the MCP tools its guard policy lets through. Nothing is
// added here: each server needs vetting first (ADR-002 #5, ROADMAP decision 1.4).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { guardPolicyFile, readJson, workspaceHomePath, workspaceProfiles } from './store'

export type McpServer = { name: string; transport: 'stdio' | 'http' | 'sse' | 'unknown' }
export type McpWorkspace = { id: string; label: string; active: boolean; servers: McpServer[]; allowedTools: string[]; error?: string }

const transportOf = (s: any): McpServer['transport'] => (s?.type === 'http' || s?.type === 'sse' ? s.type : s?.type === 'stdio' || typeof s?.command === 'string' ? 'stdio' : 'unknown')

export function mcpCatalog(): McpWorkspace[] {
  const { active, profiles } = workspaceProfiles()
  return Object.entries(profiles).map(([id, p]) => {
    const policy = readJson<{ tools?: unknown } | null>(guardPolicyFile(id), null)
    const out: McpWorkspace = {
      id, label: p.label, active: id === active, servers: [],
      allowedTools: Array.isArray(policy?.tools) ? policy.tools.filter((t): t is string => typeof t === 'string') : [],
    }
    if (!p.valid) return { ...out, error: 'โฟลเดอร์ของ workspace นี้ไม่ถูกต้อง' }
    const file = join(workspaceHomePath(p.home), '.mcp.json')
    if (!existsSync(file)) return out
    try {
      const servers = JSON.parse(readFileSync(file, 'utf8'))?.mcpServers
      if (servers && typeof servers === 'object' && !Array.isArray(servers)) {
        out.servers = Object.entries(servers).map(([name, s]) => ({ name: name.slice(0, 80), transport: transportOf(s) }))
      }
    } catch {
      out.error = '.mcp.json ของ workspace นี้อ่านไม่ได้'
    }
    return out
  })
}
