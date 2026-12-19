// @vitest-environment jsdom
/**
 * Kit 1.23.0, the timeline back (a platform default, Andrew 2026-12-19: "This no-audio/narration mode should be an
 * option across all cards throughout Pincast"). card.backMode 'timeline' gives a card no narration (core ttNarrated)
 * and its back draws card.timeline's dated lines (core ttTimeline cleans them). k123gold.test.js holds every card
 * without it to 1.22.0's markup.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { TtFace, TtCard, setTtHost } from '../../vue/index.js'
import { TT_ICON, TT_TIMELINE_LIMITS, ttTimeline, ttNarrated, TT_CLASSES } from '../../core/index.js'
import { DATA, STOP, DEST, TH, PC, MISSING } from './dynScenes.js'

window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })
Element.prototype.getAnimations = function () { return [] }
beforeEach(() => {
  Element.prototype.animate = function () { return { onfinish: null, oncancel: null, cancel() {}, finish() {} } }
  setTtHost({ head: vi.fn(), distUnit: null })
})
afterEach(() => { setTtHost({ head: null, distUnit: null }); document.body.innerHTML = '' })

const ROWS = [{ when: '1884', text: 'The society is founded.' }, { when: 'Dec 2026', text: 'Lights on the block.' }]
const TLC = (c) => ({ ...c, backMode: 'timeline', timeline: ROWS })
const face = (card, props = {}) => mount(TtFace, { props: { card, data: DATA(), fonts: false, side: 'back', ...props } })
const rows = (w) => w.findAll('.ttf-bk-tl-row').map(r => [r.find('.ttf-bk-tl-when').text(), r.find('.ttf-bk-tl-text').text()])

describe('core: ttTimeline and ttNarrated', () => {
  it('draws nothing unless backMode is timeline', () => {
    expect(ttTimeline({ timeline: ROWS })).toEqual([])
    expect(ttTimeline({ backMode: 'story', timeline: ROWS })).toEqual([])
    expect(ttTimeline({ backMode: 'timeline' })).toEqual([])
    expect(ttTimeline({ backMode: 'timeline', timeline: 'x' })).toEqual([])
    expect(ttTimeline(null)).toEqual([])
    expect(ttTimeline(TLC({}))).toEqual(ROWS)
  })
  it('cleans each row as llCardModel cardTimeline does, through ttClean', () => {
    const out = ttTimeline({ backMode: 'timeline', timeline: [
      { when: 1903, text: '  Lamps shaped like Kisses.  ' },
      { when: '', text: 'no date' }, { when: '1904', text: '' }, { when: '1905' }, { text: 'no when' },
      { when: {}, text: 'object when' }, { when: '1906', text: 7 }, null, 'row',
      { when: '1931 \u2013 1933', text: 'A \u2014 B' },
    ] })
    expect(out).toEqual([{ when: '1903', text: 'Lamps shaped like Kisses.' }, { when: '1931, 1933', text: 'A, B' }])
  })
  it('keeps the limits: 8 rows, when 24, text 280', () => {
    expect(TT_TIMELINE_LIMITS).toEqual({ rows: 8, when: 24, text: 280 })
    expect(Object.isFrozen(TT_TIMELINE_LIMITS)).toBe(true)
    const many = Array.from({ length: 12 }, (_, i) => ({ when: String(1900 + i), text: 'x' }))
    expect(ttTimeline({ backMode: 'timeline', timeline: [{ when: '', text: 'dropped' }, ...many] }).map(r => r.when))
      .toEqual(many.slice(0, 8).map(r => r.when))
    const [r] = ttTimeline({ backMode: 'timeline', timeline: [{ when: 'w'.repeat(40), text: 't'.repeat(400) }] })
    expect(r.when.length).toBe(24)
    expect(r.text.length).toBe(280)
  })
  it('a timeline card carries no narration', () => {
    expect(ttNarrated({ backMode: 'timeline' })).toBe(false)
    expect(ttNarrated({})).toBe(true)
    expect(ttNarrated({ backMode: 'story' })).toBe(true)
    expect(ttNarrated(null)).toBe(false)
  })
  it('adds the History glyph and the ttf-bk-tl classes', () => {
    expect(TT_ICON.history).toContain('M3 3v5h5')
    for (const k of ['ttf-bk-tl', 'ttf-bk-tl-h', 'ttf-bk-tl-list', 'ttf-bk-tl-row', 'ttf-bk-tl-when', 'ttf-bk-tl-text']) {
      expect(TT_CLASSES).toContain(k)
    }
  })
})

describe('TtFace: every kit back draws the timeline', () => {
  for (const [name, card] of [['stop', STOP()], ['destination', DEST()], ['treehopper', TH()], ['studio', PC()]]) {
    it(name, () => {
      const w = face(TLC(card))
      const tl = w.find('.ttf-bk-tl')
      expect(tl.exists()).toBe(true)
      expect(tl.find('.ttf-bk-tl-h').text()).toBe('Timeline')
      expect(tl.find('.ttf-bk-tl-h svg').html()).toContain('M3 3v5h5')
      expect(tl.find('.ttf-bk-tl-list').attributes('role')).toBe('list')
      expect(tl.findAll('[role="listitem"]').length).toBe(2)
      expect(rows(w)).toEqual([['1884', 'The society is founded.'], ['Dec 2026', 'Lights on the block.']])
      // inside the body, after the back's text and before the collected line or credit
      const body = w.find('.ttf-bk-body').element
      const kids = [...body.children].map(e => e.className)
      const at = kids.indexOf('ttf-bk-tl')
      expect(at).toBeGreaterThan(-1)
      const text = kids.findIndex(k => /ttf-bk-(text|story)/.test(k))
      if (text > -1) expect(text).toBeLessThan(at)
      const after = kids.findIndex(k => /ttf-bk-(got|credit)/.test(k))
      if (after > -1) expect(after).toBeGreaterThan(at)
      w.unmount()
    })
  }
  it('the front never draws it', () => {
    for (const c of [STOP(), DEST(), TH(), PC()]) {
      const w = face(TLC(c), { side: 'front' })
      expect(w.find('.ttf-bk-tl').exists()).toBe(false)
      w.unmount()
    }
  })
  it('a missing generic card shows it (its back is open); a locked Studio card hides it, an editor open back shows it', () => {
    let w = face(TLC(MISSING(STOP())))
    expect(rows(w).length).toBe(2)
    w.unmount()
    w = face(TLC(MISSING(PC())))
    expect(w.find('.ttf-bk-tl').exists()).toBe(false)
    expect(w.text()).not.toContain('Lights on the block')
    w.unmount()
    w = face(TLC(MISSING(PC({ openBack: true }))))
    expect(rows(w).length).toBe(2)
    w.unmount()
  })
  it('labels.timeline names the head; an empty label prints none', () => {
    let w = face(TLC(STOP()), { labels: { timeline: 'Then and now' } })
    expect(w.find('.ttf-bk-tl-h').text()).toBe('Then and now')
    w.unmount()
    w = face(TLC(STOP()), { labels: { timeline: '' } })
    expect(w.find('.ttf-bk-tl-h').exists()).toBe(false)
    expect(rows(w).length).toBe(2)
    w.unmount()
  })
  it('a face by base draws it as its base does; a host component gets the card and draws its own back', () => {
    const d = DATA()
    d.faces = { walkstop: { base: 'stop' } }
    let w = mount(TtFace, { props: { card: TLC(STOP({ face: 'walkstop' })), data: d, fonts: false, side: 'back' } })
    expect(rows(w).length).toBe(2)
    w.unmount()
    const Own = { props: ['card', 'side'], setup: (p) => () => h('span', { class: 'own-back' }, String(ttTimeline(p.card).length)) }
    const d2 = DATA()
    d2.faces = { walkstop: { base: 'stop', component: Own } }
    w = mount(TtFace, { props: { card: TLC(STOP({ face: 'walkstop' })), data: d2, fonts: false, side: 'back' } })
    expect(w.find('.ttf-bk-tl').exists()).toBe(false)
    expect(w.find('.own-back').text()).toBe('2')
    w.unmount()
  })
  it('TtCard shows it on the back', () => {
    const w = mount(TtCard, { props: { card: TLC(STOP()), data: DATA(), fonts: false, side: 'back' } })
    expect(rows(w).length).toBe(2)
    w.unmount()
  })
  it('server markup draws the same rows, escaped', async () => {
    const card = TLC(STOP())
    card.timeline = [...ROWS, { when: '<b>1890s</b>', text: 'A & B <i>x</i>' }]
    const app = createSSRApp({ render: () => h(TtFace, { card, data: DATA(), fonts: false, side: 'back' }) })
    const out = await renderToString(app)
    expect(out).toContain('<span class="ttf-bk-tl-when">1884</span><span class="ttf-bk-tl-text">The society is founded.</span>')
    expect(out).toContain('&lt;b&gt;1890s&lt;/b&gt;')
    expect(out).toContain('A &amp; B &lt;i&gt;x&lt;/i&gt;')
    expect(out).not.toContain('<i>x</i>')
  })
})

describe('hydration: the server markup, marker and all, hydrates with no mismatch', () => {
  const both = { 'stop': STOP(), 'dest': DEST({ img: null }), 'th': TH(), 'pc': PC(), 'pc-missing': MISSING(PC()) }
  for (const [name, base] of Object.entries(both)) {
    for (const tl of [false, true]) {
      it(`${name} back, ${tl ? 'with' : 'without'} the timeline`, async () => {
        const card = tl ? TLC(base) : base
        const make = () => createSSRApp({ render: () => h(TtFace, { card, data: DATA(), fonts: false, side: 'back' }) })
        const html = await renderToString(make())
        const el = document.createElement('div')
        el.innerHTML = html
        document.body.appendChild(el)
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const err = vi.spyOn(console, 'error').mockImplementation(() => {})
        const app = make()
        app.mount(el)
        const said = [...warn.mock.calls, ...err.mock.calls].map(a => a.map(String).join(' ')).filter(t => /hydrat|mismatch/i.test(t))
        warn.mockRestore(); err.mockRestore()
        expect(said).toEqual([])
        expect(el.querySelectorAll('.ttf-bk-tl-row').length).toBe(tl && name !== 'pc-missing' ? ROWS.length : 0)
        app.unmount()
      })
    }
  }
})
