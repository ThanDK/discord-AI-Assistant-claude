// Every setting as a flat list, walked once from the schema: a section (plain z.object) is a
// folder, anything else is a setting ("leaf") with its metadata and default. Pure module.
import { z } from 'zod'
import { Root } from './schema'
import { readMeta, type Meta } from './meta'

export type Leaf = { path: string; meta: Meta; schema: z.ZodType; default: unknown }

const objects: string[][] = []
export const LEAVES: Leaf[] = []

;(function walk(obj: z.ZodObject, prefix: string[]) {
  for (const [key, child] of Object.entries(obj.shape)) {
    const path = [...prefix, key]
    if (child instanceof z.ZodObject) { objects.push(path); walk(child, path); continue }
    const node = child as z.ZodType
    const meta = readMeta(node.meta() as Record<string, unknown> | undefined)
    // A setting without metadata can't be rendered or risk-checked: fail at load (and in the
    // schema-lint test) rather than ship a field nobody can see.
    if (!meta) throw new Error(`setting ${path.join('.')} has no .meta(m({...})) (it must be the last call)`)
    LEAVES.push({ path: path.join('.'), meta: { group: path[0], ...meta, at: meta.at ?? path.join('.') }, schema: node, default: node.parse(undefined) })
  }
})(Root, [])

export const LEAF = new Map(LEAVES.map(l => [l.path, l]))

// Keys a path may never walk through: a dotted path from a request must not reach a prototype.
const BAD_KEY = new Set(['__proto__', 'constructor', 'prototype'])
const parts = (path: string | readonly PropertyKey[]) => (typeof path === 'string' ? path.split('.') : path.map(String))

export function getAt(obj: unknown, path: string | readonly PropertyKey[]): unknown {
  let cur: any = obj
  for (const k of parts(path)) {
    if (cur === null || typeof cur !== 'object' || BAD_KEY.has(k) || !Object.hasOwn(cur, k)) return undefined
    cur = cur[k]
  }
  return cur
}

export function setAt(obj: Record<string, any>, path: string, value: unknown): void {
  const keys = parts(path)
  let cur = obj
  for (const [i, k] of keys.entries()) {
    if (BAD_KEY.has(k)) throw new Error(`bad key in ${path}`)
    if (i === keys.length - 1) { cur[k] = value; return }
    if (cur[k] === null || typeof cur[k] !== 'object' || Array.isArray(cur[k]) || !Object.hasOwn(cur, k)) cur[k] = {}
    cur = cur[k]
  }
}

export function deleteAt(obj: Record<string, any>, path: string): void {
  const keys = parts(path)
  const parent = keys.length > 1 ? getAt(obj, keys.slice(0, -1)) : obj
  if (parent && typeof parent === 'object' && Object.hasOwn(parent, keys.at(-1)!)) delete (parent as any)[keys.at(-1)!]
}

// The empty input every parse starts from: every section present, no value set.
export function skeleton(): Record<string, any> {
  const out: Record<string, any> = {}
  for (const p of objects) setAt(out, p.join('.'), {})
  return out
}

let cachedDefaults: z.output<typeof Root> | null = null
export const defaults = (): z.output<typeof Root> => structuredClone(cachedDefaults ??= Root.parse(skeleton()))

// The setting an issue path points into, e.g. triggers.custom for ['triggers', 'custom', 3].
export function leafFor(issuePath: readonly PropertyKey[]): Leaf | undefined {
  for (let n = issuePath.length; n > 0; n--) {
    const leaf = LEAF.get(issuePath.slice(0, n).map(String).join('.'))
    if (leaf) return leaf
  }
  return undefined
}
