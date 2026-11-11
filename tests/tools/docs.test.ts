// The documents an AI session reads (docs/, the skills, README): every link between them leads somewhere, and
// every document is reached from one index that says when to read it (docs/ADR-012). A document nothing points
// to is one a session only finds by luck.
import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..', '..')
const walk = (dir: string): string[] => readdirSync(dir).flatMap(name => {
  const path = join(dir, name)
  return statSync(path).isDirectory() ? walk(path) : name.endsWith('.md') ? [path] : []
})
// The live documents. docs/archive, docs/review and docs/research are records of their day: their links are
// left as they were written.
const RECORDS = ['archive', 'review', 'research'].map(d => join(ROOT, 'docs', d))
const live = [...walk(join(ROOT, 'docs')).filter(f => !RECORDS.some(r => f.startsWith(r))), ...walk(join(ROOT, '.claude', 'skills')), join(ROOT, 'README.md')]
const name = (file: string) => relative(ROOT, file).replace(/\\/g, '/')

describe('documents', () => {
  test('a link from one document to another file leads to a file that is there', () => {
    const broken: string[] = []
    for (const file of live) {
      const text = readFileSync(file, 'utf8')
      for (const [, raw] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^(https?:|mailto:|#)/.test(raw)) continue
        const target = decodeURIComponent(raw.split('#')[0])
        if (!target) continue
        if (!existsSync(resolve(dirname(file), target))) broken.push(`${name(file)} -> ${raw}`)
      }
    }
    expect(broken).toEqual([])
  })

  test('a document named in backticks as docs/... is there', () => {
    const missing: string[] = []
    for (const file of live) {
      for (const [, doc] of readFileSync(file, 'utf8').matchAll(/`(docs\/[A-Za-z0-9_./-]+\.md)`/g)) {
        // A pattern with a placeholder (docs/research/<topic>.md) names no one file.
        if (!existsSync(join(ROOT, doc))) missing.push(`${name(file)} -> ${doc}`)
      }
    }
    expect(missing).toEqual([])
  })

  test('the index names every document and folder of docs/, and nothing that is gone', () => {
    const index = readFileSync(join(ROOT, 'docs', 'INDEX.md'), 'utf8')
    const entries = readdirSync(join(ROOT, 'docs')).filter(n => n !== 'INDEX.md')
    const unlisted = entries.filter(n => !index.includes(statSync(join(ROOT, 'docs', n)).isDirectory() ? `(${n}/)` : `(${n})`))
    expect(unlisted).toEqual([])
    const gone = [...index.matchAll(/\]\(([^)#\s]+)\)/g)].map(m => m[1]).filter(t => !/^https?:/.test(t) && !existsSync(join(ROOT, 'docs', t)))
    expect(gone).toEqual([])
  })
})
