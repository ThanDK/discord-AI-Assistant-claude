// What a person would call broken on a page, found by measuring it. This runs inside the page (Playwright
// sends the function over), so it uses nothing from outside itself. Each finding is one line of words.
//
// Every rule here is something that really shipped (docs/ADR-007, 2026-11-11): number tiles whose words ran
// out of their cards, a label squeezed to a syllable a line, a tab cut off at the edge of a phone, a table
// wider than the screen. The type checks and the word checks passed through all of them.
export function lookProblems(): string[] {
  const found: string[] = []
  const say = (what: string, el: Element, detail = '') => {
    const classes = typeof el.className === 'string' ? el.className.split(/\s+/).filter(c => c && !/^(ng-|mat-mdc-|mdc-|cdk-)/.test(c)).slice(0, 3).join('.') : ''
    const words = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30)
    found.push(`${what}: <${el.tagName.toLowerCase()}${classes ? '.' + classes : ''}> "${words}"${detail ? ' ' + detail : ''}`)
  }
  const shown = (el: Element) => {
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1) return false
    // What sits in a part that is folded shut still has a size, and is not on the screen.
    if (!el.checkVisibility()) return false
    const s = getComputedStyle(el)
    return s.visibility !== 'hidden' && s.opacity !== '0'
  }
  // Something that scrolls sideways in its own frame (a wide table) may hold what is wider than the page.
  const inScroller = (el: Element) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(a).overflowX) && a.scrollWidth > a.clientWidth) return true
    }
    return false
  }
  const hiddenOnPurpose = (el: Element) => !!el.closest('.sr-only, .skip-link, .cdk-visually-hidden, [aria-hidden="true"]')
  const width = document.documentElement.clientWidth

  // 1. The page itself never scrolls sideways.
  const extra = document.documentElement.scrollWidth - width
  if (extra > 1) found.push(`the page is ${extra}px wider than the screen`)

  // While a pop-up is open it is the page: what lies behind it is covered, so only the pop-up is measured.
  const popup = document.querySelector('.cdk-overlay-container mat-dialog-container')
  const scope = popup ? [popup] : [...document.querySelectorAll('main, .topbar, .login, .cdk-overlay-container')]
  const all = scope.flatMap(root => [...root.querySelectorAll('*')]).filter(el => shown(el) && !hiddenOnPurpose(el))

  for (const el of all) {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    // 2. Nothing a person uses or reads sits off the screen.
    if (el.matches('button, a, input, select, textarea, .badge, .pill, mat-button-toggle, mat-slide-toggle, mat-select') && (r.right > width + 1 || r.left < -1) && !inScroller(el)) say('off the screen', el)
    // 3. What is inside a card stays inside it.
    const card = el.closest('.card')
    if (card && card !== el && s.position !== 'fixed' && !inScroller(el)) {
      const c = card.getBoundingClientRect()
      if (r.right > c.right + 1 || r.left < c.left - 1) say('out of its card', el, `by ${Math.round(Math.max(r.right - c.right, c.left - r.left))}px`)
    }
    // 4. A row of choices shows all of them (it may scroll as a last resort, but the pages are built to fit).
    if (el.matches('mat-button-toggle-group') && el.scrollWidth > el.clientWidth + 1) say('choices cut off', el, `by ${el.scrollWidth - el.clientWidth}px`)
  }

  // Each piece of text, with the box its words take.
  const texts: { el: Element; rect: DOMRect; lines: number; chars: number }[] = []
  for (const root of scope) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const chars = (n.nodeValue ?? '').trim().length
      const el = n.parentElement
      if (!chars || !el || !shown(el) || hiddenOnPurpose(el)) continue
      const range = document.createRange()
      range.selectNodeContents(n)
      const rects = [...range.getClientRects()].filter(x => x.width > 0)
      if (!rects.length) continue
      const rect = range.getBoundingClientRect()
      texts.push({ el, rect, lines: new Set(rects.map(x => Math.round(x.top))).size, chars })

      // 5. Words are not cut by the box that holds them. Where a row says it shortens with "...", that is meant.
      for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
        const s = getComputedStyle(a)
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue
        if (/(auto|scroll)/.test(s.overflowX + s.overflowY)) break
        const box = a.getBoundingClientRect()
        const cut = Math.max(rect.right - box.right, box.left - rect.left, rect.bottom - box.bottom, box.top - rect.top)
        if (cut > 2 && s.textOverflow !== 'ellipsis' && !inScroller(el)) say('words cut off', a, `by ${Math.round(cut)}px`)
        // What the box hides is not on the screen: a path shortened with "..." does not lie over the label
        // beside it. From here on these words are only as wide as the part that shows.
        texts.at(-1)!.rect = new DOMRect(Math.max(rect.left, box.left), Math.max(rect.top, box.top), Math.max(0, Math.min(rect.right, box.right) - Math.max(rect.left, box.left)), Math.max(0, Math.min(rect.bottom, box.bottom) - Math.max(rect.top, box.top)))
        break
      }
      // 6. Words are not squeezed into a sliver: several lines in a box only a few letters wide.
      const size = parseFloat(getComputedStyle(el).fontSize)
      // Either a box a few letters wide, or a short label broken into three lines or more (under eight
      // letters a line): a sentence wraps, a name of three words should not.
      const lines = texts.at(-1)!.lines
      if (chars >= 6 && lines >= 3 && (rect.width < size * 3.2 || chars / lines < 8)) say('words squeezed', el, `${lines} lines in ${Math.round(rect.width)}px`)
    }
  }
  // 7. No two pieces of text lie over each other.
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i], b = texts[j]
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue
      const x = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left)
      const y = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top)
      if (x > 3 && y > 3 && !inScroller(a.el) && !inScroller(b.el)) say('words over other words', a.el, `and "${(b.el.textContent ?? '').trim().slice(0, 20)}"`)
    }
  }
  return [...new Set(found)]
}

// For moving styles from one file to another without changing a pixel: every visible element's place, size
// and the values that paint it. Two runs on the same build and data give the same list.
export function lookPrint(): string[] {
  const keep = ['color', 'backgroundColor', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderTopColor', 'borderTopLeftRadius', 'display', 'opacity'] as const
  return [...document.querySelectorAll('body *')].flatMap(el => {
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1 || el.closest('script, style, svg')) return []
    const s = getComputedStyle(el)
    const classes = typeof el.className === 'string' ? el.className.split(/\s+/).filter(c => c && !/^ng-/.test(c)).sort().join('.') : ''
    return [`${el.tagName.toLowerCase()}.${classes} @${Math.round(r.left)},${Math.round(r.top + scrollY)} ${Math.round(r.width)}x${Math.round(r.height)} ${keep.map(k => s[k]).join('|')}`]
  })
}
