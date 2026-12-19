// @vitest-environment jsdom
/**
 * Kit 1.23.0, the timeline back: off unless a card sets backMode 'timeline' with rows. Every scene below renders 1.22.0's
 * markup byte for byte: test/vue/goldens/k123/*.html were written by these scenes on the kit at 1.22.0 (0125cf0) with
 * K123_WRITE=1, before the timeline back existed. Each scene is checked three ways: as written, with `timeline` rows and
 * no `backMode` (rows alone draw nothing), and with `backMode: 'timeline'` and no rows (the mode alone draws nothing).
 * The new behavior is k123.test.js.
 *
 * Server markup: an empty v-for prints Vue's empty fragment marker `<!--[--><!--]-->` where the timeline would sit (the
 * DOM gets only empty text anchors, so mounted markup stays byte for byte). No template conditional prints nothing in
 * SSR, so the SSR check drops every empty fragment marker from both sides and compares the rest byte for byte, and
 * checks that the new output has exactly one more marker per back drawn (a TtCard back renders its front too).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { TtFace, TtCard, setTtHost } from '../../vue/index.js'
import { SCENES, DATA, STOP, DEST, TH, PC, MISSING, IMG } from './dynScenes.js'
import { asOf123 } from './asOf123.js'

window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })
Element.prototype.getAnimations = function () { return [] }
beforeEach(() => {
  Element.prototype.animate = function () { return { onfinish: null, oncancel: null, cancel() {}, finish() {} } }
  setTtHost({ head: vi.fn(), distUnit: null })
})
afterEach(() => { setTtHost({ head: null, distUnit: null }); document.body.innerHTML = '' })

const GOLD = resolve(__dirname, 'goldens/k123')
const ROWS = [{ when: '1884', text: 'The society is founded.' }, { when: 'Dec 2026', text: 'Lights on the block.' }]

// name: [component ('face' or 'card'), card, props]: the 1.18.0 scenes, then backs this unit touches
const MORE = {
  'stop-back-large': ['face', STOP(), { side: 'back', largeText: true }],
  'dest-typo-back': ['face', DEST(), { side: 'back' }],
  'dest-photo-back-large': ['face', DEST({ img: IMG }), { side: 'back', largeText: true }],
  'th-back-large': ['face', TH(), { side: 'back', largeText: true }],
  'th-back-missing': ['face', MISSING(TH()), { side: 'back' }],
  'pc-back-open': ['face', MISSING(PC({ openBack: true })), { side: 'back' }],
  'pc-back-large': ['face', PC(), { side: 'back', largeText: true }],
  'pc-back-notext': ['face', PC({ back: '' }), { side: 'back' }],
  'own-base-back': ['face', STOP({ face: 'walkstop' }), { side: 'back' }],
  'card-stop-back': ['card', STOP(), { side: 'back' }],
  'card-dest-back': ['card', DEST(), { side: 'back' }],
  'card-pc-back-missing': ['card', MISSING(PC()), { side: 'back' }],
}
const ALL = { ...SCENES, ...MORE }
const ownData = () => { const d = DATA(); d.faces = { walkstop: { base: 'stop' } }; return d }

const EMPTY = /<!--\[--><!--\]-->/g
const bare = s => s.replace(EMPTY, '')
const marks = s => (s.match(EMPTY) || []).length
function draw(name, extra) {
  const [kind, card, props] = ALL[name]
  const c = { ...card, ...extra }
  const data = c.face === 'walkstop' ? ownData() : DATA()
  const w = mount(kind === 'face' ? TtFace : TtCard, { props: { card: c, data, fonts: false, ...props } })
  // 1.24.0: data-feel on a face root that prints, dropped after its rule is checked (asOf123.js)
  const s = asOf123(w.html())
  w.unmount()
  return s
}
async function ssr(name, extra) {
  const [kind, card, props] = ALL[name]
  const c = { ...card, ...extra }
  const data = c.face === 'walkstop' ? ownData() : DATA()
  const app = createSSRApp({ render: () => h(kind === 'face' ? TtFace : TtCard, { card: c, data, fonts: false, ...props }) })
  return asOf123(await renderToString(app))
}

describe('kit 1.23.0: a card without the timeline back renders 1.22.0 markup byte for byte', () => {
  for (const name of Object.keys(ALL)) {
    it(name, async () => {
      const file = resolve(GOLD, `${name}.html`)
      const sfile = resolve(GOLD, `${name}.ssr.html`)
      const out = draw(name, {})
      const sout = await ssr(name, {})
      if (process.env.K123_WRITE) {
        mkdirSync(GOLD, { recursive: true })
        writeFileSync(file, out)
        writeFileSync(sfile, sout)
      }
      expect(existsSync(file)).toBe(true)
      const gold = readFileSync(file, 'utf8')
      const sgold = readFileSync(sfile, 'utf8')
      expect(out).toBe(gold)
      expect(bare(sout)).toBe(bare(sgold))
      // one marker per generic or Studio back in the output (0 for a front, or an own face that draws its own back)
      const backs = (sout.match(/class="ttf-bk-body"/g) || []).length
      expect(marks(sout) - marks(sgold)).toBe(backs)
      // rows alone, and the mode alone, draw nothing
      expect(draw(name, { timeline: ROWS })).toBe(gold)
      expect(draw(name, { backMode: 'timeline' })).toBe(gold)
      expect(draw(name, { backMode: 'timeline', timeline: [] })).toBe(gold)
      expect(draw(name, { backMode: 'story', timeline: ROWS })).toBe(gold)
      expect(await ssr(name, { timeline: ROWS })).toBe(sout)
      expect(await ssr(name, { backMode: 'timeline' })).toBe(sout)
    })
  }
})
