// @vitest-environment jsdom
/**
 * Kit 1.24.0, the card feel: goldens of every kit face (stop, destination with a photo and typographic, Treehopper,
 * Studio), both sides, print on and off, as TtFace alone and inside TtCard. test/golden/k124/*.html were written by
 * these scenes on the kit at 1.23.0 (9eabcda) with K124_WRITE=1, before the feel existed: the mounted markup (the
 * class list as the page holds it) and the server markup (Vue's renderToString, as k123gold.test.js renders it).
 * Each face is drawn as its default (card.print unset) and turned the other way (card.print set), so every face is
 * held both printing and not.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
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

function draw(name) {
  const [kind, card, props] = ALL[name]
  const w = mount(kind === 'face' ? TtFace : TtCard, { props: { card: { ...card }, data: DATA(), fonts: false, ...props } })
  const s = w.html()
  w.unmount()
  return s
}
async function ssr(name) {
  const [kind, card, props] = ALL[name]
  const app = createSSRApp({ render: () => h(kind === 'face' ? TtFace : TtCard, { card: { ...card }, data: DATA(), fonts: false, ...props }) })
  return renderToString(app)
}
const roots = s => (s.match(/<div class="ttf [^"]*"[^>]*>/g) || [])
// an attribute with no value: the server prints it bare (data-print), the page as data-print=""
const has = (tag, a) => new RegExp(`\\s${a}(?:=""|(?=[\\s>]))`).test(tag)

describe('kit 1.24.0 goldens: every kit face, both sides, print on and off, from 1.23.0', () => {
  it('covers 5 faces, 2 sides, print on and off, alone and in TtCard', () => {
    expect(Object.keys(ALL).length).toBe(30)
  })
  for (const name of Object.keys(ALL)) {
    it(name, async () => {
      const file = resolve(GOLD, `${name}.html`)
      const sfile = resolve(GOLD, `${name}.ssr.html`)
      const out = draw(name)
      const sout = await ssr(name)
      if (process.env.K124_WRITE) {
        mkdirSync(GOLD, { recursive: true })
        writeFileSync(file, out)
        writeFileSync(sfile, sout)
      }
      expect(existsSync(file)).toBe(true)
      expect(out).toBe(readFileSync(file, 'utf8'))
      expect(sout).toBe(readFileSync(sfile, 'utf8'))
      // the scene prints as named: every face root carries data-print, or none does
      const prints = ALL[name][3]
      const r = roots(sout)
      expect(r.length).toBe(ALL[name][0] === 'card' ? 2 : 1)
      for (const t of r) expect(has(t, 'data-print')).toBe(prints)
      for (const t of roots(out)) expect(has(t, 'data-print')).toBe(prints)
    })
  }
})
