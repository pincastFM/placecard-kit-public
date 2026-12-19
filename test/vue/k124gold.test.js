// @vitest-environment jsdom
/**
 * Kit 1.24.0, the card feel: goldens of every kit face (stop, destination with a photo and typographic, Treehopper,
 * Studio), both sides, print on and off, as TtFace alone and inside TtCard. test/golden/k124/*.html were written by
 * these scenes on the kit at 1.23.0 (9eabcda) with K124_WRITE=1 (the writer is in f637d27's copy of this file, removed
 * since, so the fixtures stay 1.23.0's), before the feel existed: the mounted markup (the
 * class list as the page holds it) and the server markup (Vue's renderToString, as k123gold.test.js renders it).
 * Each face is drawn as its default (card.print unset) and turned the other way (card.print set), so every face is
 * held both printing and not.
 *
 * The one difference allowed from 1.23.0 in 1.24.0: data-feel on a face root that prints. Since 1.25.0 (the feel on
 * every card: core ttFeelOn's default is true, and TtCard runs core ttPrint with feel unset) the differences are
 * data-feel on every face root, printing or not, and, on the page only, ttPrint's data-tt-light="on" and
 * data-tt-tilt="on" on TtCard's root (.tt-cd). The check drops those attributes from the new output and compares the
 * rest byte for byte, after checking that they sit exactly there. The opt-out is held too: feel false on the card and
 * on TtCard renders 1.23.0's markup byte for byte, with nothing dropped.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { TtFace, TtCard, setTtHost } from '../../vue/index.js'
import { DATA, STOP, DEST, TH, PC, IMG } from './dynScenes.js'

window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })
Element.prototype.getAnimations = function () { return [] }
beforeEach(() => {
  Element.prototype.animate = function () { return { onfinish: null, oncancel: null, cancel() {}, finish() {} } }
  setTtHost({ head: vi.fn(), distUnit: null })
})
afterEach(() => { setTtHost({ head: null, distUnit: null }); document.body.innerHTML = '' })

const GOLD = resolve(__dirname, '../golden/k124')

// each kit face, its card and whether it prints by default (core ttPrintOn)
const FACES = {
  stop: [STOP(), false],
  'dest-photo': [DEST({ img: IMG }), false],
  'dest-typo': [DEST(), false],
  th: [TH(), true],
  pc: [PC(), true],
}
// name: [component ('face' or 'card'), card, props, prints]
const ALL = {}
for (const [f, [c, on]] of Object.entries(FACES)) {
  for (const side of ['front', 'back']) {
    ALL[`face-${f}-${side}-${on ? 'print' : 'plain'}`] = ['face', c, { side }, on]
    ALL[`face-${f}-${side}-${on ? 'plain' : 'print'}`] = ['face', { ...c, print: !on }, { side }, !on]
  }
  ALL[`card-${f}-${on ? 'print' : 'plain'}`] = ['card', c, {}, on]
  ALL[`card-${f}-${on ? 'plain' : 'print'}`] = ['card', { ...c, print: !on }, {}, !on]
}

// off (1.25.0's opt-out): feel false on the card, and on TtCard (TtFace has no feel prop)
const opts = (kind, card, props, off) => ({
  card: { ...card, ...(off ? { feel: false } : {}) }, data: DATA(), fonts: false, ...props, ...(off && kind === 'card' ? { feel: false } : {}),
})
function draw(name, off = false) {
  const [kind, card, props] = ALL[name]
  const w = mount(kind === 'face' ? TtFace : TtCard, { props: opts(kind, card, props, off) })
  const s = w.html()
  w.unmount()
  return s
}
async function ssr(name, off = false) {
  const [kind, card, props] = ALL[name]
  const app = createSSRApp({ render: () => h(kind === 'face' ? TtFace : TtCard, opts(kind, card, props, off)) })
  return renderToString(app)
}
const roots = s => (s.match(/<div class="ttf [^"]*"[^>]*>/g) || [])
// an attribute with no value: the server prints it bare (data-print), the page as data-print=""
const has = (tag, a) => new RegExp(`\\s${a}(?:=""|(?=[\\s>]))`).test(tag)
const FEEL = /\sdata-feel(?:=""|(?=[\s>]))/g
const MOTION = / data-tt-light="on" data-tt-tilt="on"/g
const unfelt = s => s.replace(FEEL, '').replace(MOTION, '')
const tags = s => s.match(/<[a-z][^>]*>/g) || []
const isRoot = t => /^<div class="ttf[\s"]/.test(t)

describe('kit 1.25.0 goldens: every kit face, both sides, print on and off, from 1.23.0', () => {
  it('covers 5 faces, 2 sides, print on and off, alone and in TtCard', () => {
    expect(Object.keys(ALL).length).toBe(30)
  })
  for (const name of Object.keys(ALL)) {
    it(name, async () => {
      const file = resolve(GOLD, `${name}.html`)
      const sfile = resolve(GOLD, `${name}.ssr.html`)
      const out = draw(name)
      const sout = await ssr(name)
      expect(existsSync(file)).toBe(true)
      const prints = ALL[name][3]
      const gold = readFileSync(file, 'utf8')
      const sgold = readFileSync(sfile, 'utf8')
      expect(gold).not.toMatch(FEEL)
      expect(sgold).not.toMatch(FEEL)
      expect(unfelt(out)).toBe(gold)
      expect(unfelt(sout)).toBe(sgold)
      // 1.25.0: data-feel on every face root and on nothing else, printing or not, on the page and from the server
      for (const t of [...tags(out), ...tags(sout)]) expect([t, has(t, 'data-feel')]).toEqual([t, isRoot(t)])
      expect((out.match(FEEL) || []).length).toBe(roots(out).length)
      // ttPrint's marks on TtCard's root alone, once, on the page; never from the server
      expect((out.match(MOTION) || []).length).toBe(ALL[name][0] === 'card' ? 1 : 0)
      if (ALL[name][0] === 'card') expect(tags(out)[0]).toMatch(/^<div class="tt-cd\b[^>]* data-tt-light="on" data-tt-tilt="on"/)
      expect(sout).not.toMatch(/data-tt-/)
      // the opt-out: feel false on the card (and on TtCard) is 1.23.0's markup byte for byte, nothing dropped
      expect(draw(name, true)).toBe(gold)
      expect(await ssr(name, true)).toBe(sgold)
      // the scene prints as named: every face root carries data-print, or none does
      const r = roots(sout)
      expect(r.length).toBe(ALL[name][0] === 'card' ? 2 : 1)
      for (const t of r) expect(has(t, 'data-print')).toBe(prints)
      for (const t of roots(out)) expect(has(t, 'data-print')).toBe(prints)
    })
  }
})
