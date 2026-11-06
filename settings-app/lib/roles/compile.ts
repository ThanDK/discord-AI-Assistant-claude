// What the roles come to, as pure functions: the guard's view of each person, what Claude Code's own
// settings must open for them, and how risky a change is. No file access, no web framework.
import { GROUP_IDS, GUARD_GROUPS, type GroupId } from '../../hooks/guard-rules'
import { maxRisk, type Risk } from '../settings/meta'
import type { RoleDef } from '../settings/schema/roles'

// One person in the guard's policy file (hooks/guard.ts readPeople).
export type GuardPerson = { role: string; rules: string[]; tools: string[]; read: string[]; write: string[]; auto: boolean }

export function rulesOf(def: Pick<RoleDef, 'groups' | 'rules'>): string[] {
  return [...new Set<string>([...def.groups.flatMap(g => [...GUARD_GROUPS[g].rules]), ...def.rules])]
}

// People who unlock nothing stay out: to the guard that is the same as having no entry.
export function compilePeople(defs: Record<string, RoleDef>, users: Record<string, { role?: string }>): Record<string, GuardPerson> {
  const out: Record<string, GuardPerson> = {}
  for (const [id, user] of Object.entries(users)) {
    const name = user?.role
    if (!/^\d{17,20}$/.test(id) || typeof name !== 'string' || !Object.hasOwn(defs, name)) continue
    const d = defs[name]
    const p: GuardPerson = { role: name, rules: rulesOf(d), tools: [...d.tools], read: [...d.read], write: [...d.write], auto: d.approval === 'auto' }
    if (p.rules.length + p.tools.length + p.read.length + p.write.length > 0 || p.auto) out[id] = p
  }
  return out
}

// What Claude Code's own settings must open for those people, or the guard would pass a call that
// Claude Code then stops (measured, ADR-005 "R0"). The guard still decides per person.
export function settingsNeeds(people: Record<string, GuardPerson>): { wholeDiskRead: boolean; folders: string[] } {
  const all = Object.values(people)
  const folders = new Set(all.flatMap(p => [...p.read, ...p.write]).map(d => d.replace(/\\/g, '/')))
  return { wholeDiskRead: all.some(p => p.rules.includes('read.outside')), folders: [...folders].sort() }
}

const GROUP_OF_RULE = new Map<string, GroupId>(GROUP_IDS.flatMap(g => GUARD_GROUPS[g].rules.map(r => [r, g] as [string, GroupId])))
type Rights = Pick<RoleDef, 'groups' | 'rules' | 'tools' | 'read' | 'write' | 'approval'>

export function riskOfRights(d: Rights): Risk {
  return maxRisk(
    ...d.groups.map(g => GUARD_GROUPS[g].risk),
    ...d.rules.map(r => GUARD_GROUPS[GROUP_OF_RULE.get(r)!].risk),
    d.tools.length || d.read.length || d.write.length ? 'high' : undefined,
    d.approval === 'auto' ? 'critical' : undefined,
  )
}

// The risk of what a change adds. Taking rights away never needs confirming.
export function addedRisk(before: Rights | null | undefined, after: Rights): Risk {
  const added = <T,>(pick: (d: Rights) => readonly T[]) => pick(after).filter(x => !before || !pick(before).includes(x))
  return riskOfRights({
    groups: added(d => d.groups), rules: added(d => d.rules), tools: added(d => d.tools), read: added(d => d.read), write: added(d => d.write),
    approval: after.approval === 'auto' && before?.approval !== 'auto' ? 'auto' : 'ask',
  })
}
