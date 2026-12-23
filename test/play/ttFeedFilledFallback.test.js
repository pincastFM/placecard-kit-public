// The card feed's filled controls on a theme that sets no --tt-* roles. A filled control sets its own color to
// on-act (Canvas), so a background fallback of currentColor would be Canvas too.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const read = (p) => readFileSync(resolve(root, p), 'utf8')
const rules = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }))

describe('feed.css: a filled control is never white on white', () => {
  const css = read('css/feed.css')

  it('no rule fills its background with its own currentColor while it sets its own color', () => {
    const bad = rules(css).filter((r) => /background:\s*var\(--tt-[\w-]+,\s*currentColor\)/.test(r.body) && /(^|;|\s)color:/.test(r.body))
    expect(bad.map((r) => r.sel)).toEqual([])
  })

  it('Post on the head, Post in the composer, Play Answer and the milestone Done fall back to the ink, then CanvasText', () => {
    for (const sel of ['.tt-feed .tt-fd-post', '.tt-feed .tt-cmp-send', '.tt-feed .tt-ms-done', '.tt-feed .tt-pl-send']) {
      const r = rules(css).find((x) => x.sel === sel)
      expect(r, sel).toBeTruthy()
      expect(r.body).toContain('background: var(--tt-act, var(--tt-ink, CanvasText))')
      expect(r.body).toContain('color: var(--tt-on-act, Canvas)')
    }
  })
})
