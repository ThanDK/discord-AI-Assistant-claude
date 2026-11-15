// Picking a few posts of a forum with hundreds (ADR-020 A5): the filter, "select all shown" and "clear", in the
// plain code the director page's forum picker uses (progress-rooms-draft.ts). The page itself is read for the
// parts that hold them together, as role-draft.test.ts does.
import './setup'
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { EVERY_POST, noPosts, postsMatching, readCount, withPosts } from '../../settings-app/web/src/app/features/director/progress-rooms-draft'

const posts = [
  { id: 'a', name: 'ตัวละคร Hero ฉบับร่าง', tags: [] },
  { id: 'b', name: 'ฉากป่า', tags: [] },
  { id: 'c', name: 'hero sprite v2', tags: [] },
  { id: 'd', name: 'คำถาม', tags: [] },
]

describe('the filter', () => {
  test('nothing typed shows every post, in the order the server sent', () => {
    expect(postsMatching(posts, '').map(p => p.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(postsMatching(posts, '   ').map(p => p.id)).toEqual(['a', 'b', 'c', 'd'])
  })
  test('by title, in any case, every word typed', () => {
    expect(postsMatching(posts, 'HERO').map(p => p.id)).toEqual(['a', 'c'])
    expect(postsMatching(posts, 'hero  ร่าง').map(p => p.id)).toEqual(['a'])
    expect(postsMatching(posts, 'ป่า').map(p => p.id)).toEqual(['b'])
    expect(postsMatching(posts, 'ไม่มีแน่')).toEqual([])
  })
})

describe('select all shown, and clear', () => {
  test('all shown are added to what was ticked, once, and a hidden one keeps its tick', () => {
    const was = { mode: 'posts' as const, tags: [], posts: ['d', 'a'] }
    const next = withPosts(was, postsMatching(posts, 'hero').map(p => p.id))
    expect(next).toEqual({ mode: 'posts', tags: [], posts: ['d', 'a', 'c'] })
    expect(readCount(next, posts)).toBe(3)
  })
  test('from no choice yet: the posts mode, with the shown ones', () => {
    expect(withPosts(undefined, ['b'])).toEqual({ mode: 'posts', tags: [], posts: ['b'] })
  })
  test('clear takes off every tick, shown or hidden, and keeps the tags chosen before', () => {
    expect(noPosts({ mode: 'posts', tags: ['t1'], posts: ['a', 'b'] })).toEqual({ mode: 'posts', tags: ['t1'], posts: [] })
    expect(noPosts(undefined)).toEqual({ ...EVERY_POST, mode: 'posts' })
  })
})

describe('the picker page', () => {
  const page = readFileSync(join(import.meta.dir, '../../settings-app/web/src/app/features/director/forum-picker.ts'), 'utf8')
  test('the list is the filtered one, and each post says when someone last wrote in it, from the server', () => {
    expect(page).toContain('@for (p of shown(); track p.id)')
    expect(page).toContain('{{ t.lastActive(ago(p.lastAt)) }}')
    expect(page).toContain('postsMatching(this.data()?.posts ?? [], this.query())')
    // The page never works out Discord's time itself: the server sends it.
    expect(page).not.toMatch(/1420070400000|1_420_070_400_000|>> ?22/)
  })
  test('the two buttons emit the choice, and each is off when it would do nothing', () => {
    expect(page).toContain('[disabled]="allShownPicked()" (click)="changed.emit(withPosts(choice(), shownIds()))"')
    expect(page).toContain('[disabled]="!choice()?.posts?.length" (click)="changed.emit(noPosts(choice()))"')
  })
})
