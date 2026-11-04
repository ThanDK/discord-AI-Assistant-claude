// The one store every generated field reads and writes (docs/research/panel-architecture.md
// §a3, §a4). `base` is what the server last said is saved; `draft` holds the owner's unsaved
// edits per path. A save sends { path, from, to } for each edit, `from` being the value the page
// showed, so a field someone else changed meanwhile comes back as a 409 instead of being
// overwritten. Pure: no DOM, so the renderer tests drive it under Bun.
import { clone, getAt, groupsOf, leavesOf, same, setAt } from './schema.js'

export function createStore() {
  let info = null
  let leaves = []
  let byPath = new Map()
  let base = null
  let explicit = new Set()
  let invalid = []
  let readOnly = false
  let version = null
  const draft = new Map() // path -> { value, reset }
  const errors = new Map() // path -> Thai message from the last save
  const listeners = new Set()
  const emit = path => { for (const fn of listeners) fn(path) }

  const store = {
    get loaded() { return !!(info && base) },
    get readOnly() { return readOnly },
    get version() { return version },
    get info() { return info },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },

    setSchema(next) {
      info = next
      leaves = leavesOf(next)
      byPath = new Map(leaves.map(l => [l.path, l]))
    },
    // GET /api/settings or the PATCH answer. Edits that now equal what is saved are dropped.
    setValues(r) {
      base = clone(r.values)
      explicit = new Set(r.explicit ?? [])
      invalid = r.invalid ?? []
      readOnly = !!r.readOnly
      version = r.version ?? null
      for (const [path, d] of [...draft]) if (!d.reset && same(d.value, getAt(base, path))) draft.delete(path)
      emit(null)
    },

    leaves: () => leaves,
    leaf: path => byPath.get(path),
    groups: () => groupsOf(info, leaves),
    leavesIn: group => leaves.filter(l => l.group === group),

    saved: path => getAt(base, path),
    defaultOf: path => getAt(info?.defaults, path),
    value: path => (draft.has(path) ? draft.get(path).value : getAt(base, path)),
    isDirty: path => draft.has(path),
    isExplicit: path => explicit.has(path),
    isDefault: path => same(store.value(path), store.defaultOf(path)),
    invalidOf: path => invalid.find(i => i.path === path)?.message ?? null,
    fileInvalid: () => invalid.filter(i => !i.path || !byPath.has(i.path)),
    errorOf: path => errors.get(path) ?? null,
    dirtyPaths: () => [...draft.keys()],
    dirtyCount: () => draft.size,

    set(path, value) {
      const leaf = byPath.get(path)
      if (!leaf || leaf.meta.locked || readOnly) return
      errors.delete(path)
      if (same(value, getAt(base, path))) draft.delete(path)
      else draft.set(path, { value: clone(value), reset: false })
      emit(path)
    },
    // Back to the schema default. Sent as `to: null`, which also removes the key from the file.
    reset(path) {
      const leaf = byPath.get(path)
      if (!leaf || leaf.meta.locked || readOnly) return
      errors.delete(path)
      const d = store.defaultOf(path)
      if (!explicit.has(path) && same(getAt(base, path), d)) draft.delete(path)
      else draft.set(path, { value: clone(d), reset: true })
      emit(path)
    },
    discard(path) {
      if (path) { draft.delete(path); errors.delete(path) } else { draft.clear(); errors.clear() }
      emit(path ?? null)
    },

    // The PATCH body's `changes`.
    changes: (paths = [...draft.keys()]) => paths.filter(p => draft.has(p)).map(path => {
      const d = draft.get(path)
      return { path, from: getAt(base, path), to: d.reset ? null : d.value }
    }),

    // A 409: the server's current values become the new base. `keep` holds the paths where the
    // owner keeps their own edit (sent again with the new `from`); the others take the saved value.
    resolveConflicts(conflicts, keep = new Set()) {
      for (const c of conflicts) {
        setAt(base, c.path, clone(c.current))
        const d = draft.get(c.path)
        if (!keep.has(c.path) || (d && !d.reset && same(d.value, c.current))) draft.delete(c.path)
      }
      emit(null)
    },
    // A 400 with issues: each message goes under its field.
    setErrors(issues = []) {
      for (const i of issues) if (byPath.has(i.path)) errors.set(i.path, i.message)
      emit(null)
    },
  }
  return store
}

// The page-wide store.
export const settingsStore = createStore()
