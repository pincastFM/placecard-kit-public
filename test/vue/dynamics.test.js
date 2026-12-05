// @vitest-environment jsdom
// 1.18.0, the card's dynamics, each opt-in. Unset (no new prop or card field), every scene in dynScenes.js is 1.17.0's
// markup byte for byte (goldens/dyn, which 1.17.0's TtFace and TtCard draw); set, each piece does what it says.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { TtFace, TtCard, setTtHost, useTtStory, TT_STORY_MS } from '../../vue/index.js'
import { ttImgFocus, TT_CLASSES } from '../../core/index.js'
import { SCENES, draw, DATA, STOP, DEST, TH, PC, MISSING } from './dynScenes.js'

let RM = false
window.matchMedia = q => ({ matches: /reduce/.test(q) && RM, media: q, addEventListener() {}, removeEventListener() {} })
Element.prototype.getAnimations = function () { return [] }
const anims = []
beforeEach(() => {
  RM = false
  anims.length = 0
  Element.prototype.animate = function (kf, o) { const a = { el: this, kf, o, onfinish: null, cancel: vi.fn(), finish: vi.fn() }; anims.push(a); return a }
  setTtHost({ head: vi.fn(), distUnit: null })
})
afterEach(() => { setTtHost({ head: null, distUnit: null }); document.body.innerHTML = ''; vi.useRealTimers() })
const GOLD = n => readFileSync(resolve(__dirname, 'goldens/dyn', `${n}.html`), 'utf8')
const C = { mount, TtFace, TtCard }
const face = (card, props = {}) => mount(TtFace, { props: { card, data: DATA(), fonts: false, ...props }, attachTo: document.body })
const settle = async () => { for (let i = 0; i < 5; i++) { await flushPromises(); await nextTick(); if (!anims.length) return; anims.splice(0).forEach(a => a.onfinish && a.onfinish()) } }
const ptr = (el, type, x, y = 10) => { const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }); Object.defineProperty(e, 'pointerId', { value: 1 }); el.dispatchEvent(e) }
const tap = el => { ptr(el, 'pointerdown', 50); ptr(el, 'pointerup', 50) }
const key = (el, k, o = {}) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }))
const card = async (c, props = {}, slots = {}) => {
  const w = mount(TtCard, { props: { card: c, data: DATA(), fonts: false, ...props }, slots, attachTo: document.body })
  w.find('.tt-cd-card').element.getBoundingClientRect = () => ({ left: 0, top: 0, right: 300, bottom: 562, width: 300, height: 562 })
  await flushPromises()
  return w
}

describe('unset: 1.17.0\'s markup', () => {
  it('every scene matches its golden, and so do the new options at their defaults or refused', () => {
    for (const n of Object.keys(SCENES)) {
      expect(draw(n, C), n).toBe(GOLD(n))
      const defaults = { face: { imgFor: null, imgHero: false, largeText: false, creditLink: false }, cardProps: { imgFor: null, imgHero: false, largeText: false, stampIn: false, keyFocus: false, readBack: false } }
      expect(draw(n, C, defaults), n).toBe(GOLD(n))
      // refused values: a focus that is not a percent or keyword, an empty caption, a link that is not http or https
      expect(draw(n, C, { card: { imgFocus: '10px 20px', caption: '', creditHref: 'javascript:alert(1)' } }), n).toBe(GOLD(n))
    }
    // a table's face (no creditLink, no appLink) keeps a set creditHref's credit as text
    expect(draw('th-front', C, { card: { creditHref: 'https://creativecommons.org/licenses/by-sa/4.0/' } })).toBe(GOLD('th-front'))
    for (const c of ['ttf-art-foot', 'ttf-caption']) expect(TT_CLASSES).toContain(c)
  })
  it('server-rendered: a face with none set renders no new attribute, no style, no foot', async () => {
    const s = await renderToString(createSSRApp({ render: () => h(TtFace, { card: PC(), data: DATA(), fonts: false }) }))
    expect(s).not.toMatch(/data-large|fetchpriority|object-position|ttf-art-foot|ttf-caption/)
    expect(s).toMatch(/loading="lazy"/)
  })
})

describe('K1: card.imgFocus', () => {
  it('ttImgFocus takes percents and keywords in an order CSS reads, nothing else', () => {
    for (const [v, want] of [['50% 30%', '50% 30%'], [' Center  TOP ', 'center top'], ['top left', 'top left'], ['left', 'left'], ['left 30%', 'left 30%'], ['30% bottom', '30% bottom'], ['100%', '100%'], ['12.5% 0%', '12.5% 0%']]) expect(ttImgFocus(v)).toBe(want)
    for (const v of ['', 'top 30%', '30% left', 'left right', 'top bottom', '10px 20px', '150%', '-5%', 'calc(1%)', 'url(x)', '50% 30% 10%', null, 5, {}]) expect(ttImgFocus(v), String(v)).toBe(null)
  })
  it('set, the art img of each photo face takes it as its object-position; the back has no art', () => {
    for (const c of [STOP(), TH(), PC()]) {
      const w = face({ ...c, imgFocus: '50% 30%' })
      const img = w.find('.ttf-art > .ttf-img').element
      expect(img.getAttribute('style')).toBe('object-position: 50% 30%;')
      expect(img.getAttribute('loading')).toBe('lazy')
      expect(img.getAttribute('src')).toBe(c.img)
      w.unmount()
    }
  })
})

describe('K2: imgFor and imgHero', () => {
  let made = 0
  let fire = null
  beforeEach(() => {
    made = 0
    globalThis.ResizeObserver = class { constructor(f) { made++; fire = f } observe() {} disconnect() {} }
  })
  afterEach(() => { delete globalThis.ResizeObserver })
  const sized = (w, cw, ch) => { const el = w.find('.ttf-art').element; Object.defineProperty(el, 'clientWidth', { value: cw, configurable: true }); Object.defineProperty(el, 'clientHeight', { value: ch, configurable: true }) }
  it('no src before the box is measured (a server\'s render too); then asks at the box\'s size, again only when it grows', async () => {
    const imgFor = vi.fn((c, b) => `${c.img}?w=${b.w}&h=${b.h}&d=${b.dpr}`)
    expect(await renderToString(createSSRApp({ render: () => h(TtFace, { card: PC(), data: DATA(), fonts: false, imgFor }) }))).toMatch(/<img class="ttf-img" loading="lazy" alt=/)
    imgFor.mockClear()
    const w = face(PC(), { imgFor })
    const img = () => w.find('.ttf-art > .ttf-img').element
    expect(img().hasAttribute('src')).toBe(false)
    expect(imgFor).not.toHaveBeenCalled()
    sized(w, 330, 391); fire(); await nextTick()
    expect(img().getAttribute('src')).toBe(`${PC().img}?w=330&h=391&d=1`)
    sized(w, 300, 360); fire(); await nextTick()
    sized(w, 331, 391); fire(); await nextTick()
    expect(imgFor).toHaveBeenCalledTimes(1)
    sized(w, 420, 498); fire(); await nextTick()
    expect(img().getAttribute('src')).toBe(`${PC().img}?w=420&h=498&d=1`)
    expect(imgFor).toHaveBeenCalledTimes(2)
    w.unmount()
  })
  it('never measures while its card turns; measures once it has landed', async () => {
    vi.useFakeTimers()
    const imgFor = vi.fn(() => 'https://example.org/sized.jpg')
    const host = document.createElement('div'); host.className = 'tt-cd-card is-lifted'; document.body.appendChild(host)
    const w = mount(TtFace, { props: { card: STOP(), data: DATA(), fonts: false, imgFor }, attachTo: host })
    sized(w, 300, 360); fire(); await nextTick()
    expect(imgFor).not.toHaveBeenCalled()
    host.classList.remove('is-lifted')
    vi.advanceTimersByTime(130); await nextTick()
    expect(w.find('.ttf-img').attributes('src')).toBe('https://example.org/sized.jpg')
    w.unmount()
  })
  it('imgHero: fetchpriority high and loading eager; unset: no observer, lazy, the photo as given', () => {
    const w = face(TH(), { imgHero: true })
    expect(w.find('.ttf-img').attributes()).toMatchObject({ fetchpriority: 'high', loading: 'eager', src: TH().img })
    w.unmount()
    const u = face(TH())
    expect(made).toBe(0)
    expect(u.find('.ttf-img').attributes('fetchpriority')).toBe(undefined)
    u.unmount()
  })
  it('TtCard passes them to its faces; with no ResizeObserver and no size, the photo as given', async () => {
    delete globalThis.ResizeObserver
    const w = await card(PC(), { imgFor: () => 'x', imgHero: true })
    expect(w.find('.ttf-front .ttf-img').attributes()).toMatchObject({ src: PC().img, fetchpriority: 'high' })
    w.unmount()
  })
})

describe('K3: card.caption and card.creditHref', () => {
  const HREF = 'https://creativecommons.org/licenses/by-sa/4.0/'
  it('the credit is a link on an open card (TtCard, appLink), front and back; http or https only', async () => {
    const w = await card(PC({ creditHref: HREF }))
    for (const s of ['.ttf-front a.ttf-credit', '.ttf-back a.ttf-bk-credit']) expect(w.find(s).attributes()).toMatchObject({ href: HREF, target: '_blank', rel: 'noopener' })
    w.unmount()
    expect(face(STOP({ creditHref: 'example.org/l' }), { appLink: true }).find('a.ttf-credit').attributes('href')).toBe('https://example.org/l')
    for (const bad of ['javascript:alert(1)', 'ftp://x.org/a', 'mailto:a@b.org', 'https://u:p@x.org/']) expect(face(TH({ creditHref: bad }), { creditLink: true }).find('a').exists(), bad).toBe(false)
  })
  it('a tap on the credit link is the link\'s: the card never turns', async () => {
    const w = await card(PC({ creditHref: HREF }))
    tap(w.find('.ttf-front a.ttf-credit').element)
    await settle()
    expect(w.emitted('update:side')).toBe(undefined)
    expect(w.emitted('turnstart')).toBe(undefined)
    w.unmount()
  })
  it('the caption sits on a photo front\'s foot above the credit; none on a face with no photo; cleaned', () => {
    for (const c of [STOP(), TH(), PC()]) {
      const w = face({ ...c, caption: 'Built 1884 \u2014 restored 2019' })
      const foot = w.find('.ttf-art > .ttf-art-foot')
      expect(foot.element.children[0].className).toBe('ttf-caption')
      expect(foot.find('.ttf-caption').text()).not.toMatch(/[\u2013\u2014]/)
      expect(foot.find('.ttf-credit').exists()).toBe(true)
      w.unmount()
    }
    expect(face(DEST({ caption: 'A caption' })).find('.ttf-caption').exists()).toBe(false)
    expect(face(PC({ caption: 'A caption', credit: null })).find('.ttf-art-foot').element.children.length).toBe(1)
  })
  it('the CSS clamps the caption to two lines, beside the stamp, and drops it on a tile', () => {
    const css = readFileSync(resolve(__dirname, '../../vue/TtFace.vue'), 'utf8')
    expect(css).toMatch(/\.ttf-caption \{[^}]*-webkit-line-clamp: 2;/)
    expect(css).toMatch(/\.ttf-pc\.ttf-front \.ttf-caption \{[^}]*max-width: calc\(100% - 37\.333cqi\)/)
    expect(css).toMatch(/@container ttf \(width < 150px\) \{\s*\.ttf-caption \{ display: none !important; \}/)
  })
})

describe('K4, K5, K6, K8: TtCard', () => {
  it('turnstart: inside the tap, Enter, Space and swipe release, before update:side and any frame; none held, none for flip()', async () => {
    const seen = []
    const w = await card(STOP(), { onTurnstart: e => seen.push([e.to, anims.length]), 'onUpdate:side': s => seen.push(['side', s]) })
    const el = w.find('.tt-cd-card').element
    tap(el)
    expect(seen).toEqual([['back', 0], ['side', 'back']])
    await settle()
    key(el, 'Enter'); await settle()
    key(el, ' '); await settle()
    ptr(el, 'pointerdown', 10); ptr(el, 'pointermove', 200); ptr(el, 'pointerup', 200); await settle()
    expect(w.emitted('turnstart').map(x => x[0].to)).toEqual(['back', 'front', 'back', 'front'])
    w.vm.flip(); await settle()
    await w.setProps({ side: 'front' }); await settle()
    await w.setProps({ hold: true }); tap(el); key(el, 'Enter'); await settle()
    expect(w.emitted('turnstart').length).toBe(4)
    w.unmount()
  })
  it('readBack \'all\': a tap anywhere on the shown back keeps it; a swipe and Enter still turn; true keeps 1.2.0\'s body rule', async () => {
    const w = await card(STOP(), { side: 'back', readBack: 'all' })
    tap(w.find('.ttf-back .ttf-bk-head').element)
    tap(w.find('.ttf-back .ttf-bk-body').element)
    await settle()
    expect(w.emitted('update:side')).toBe(undefined)
    const el = w.find('.tt-cd-card').element
    ptr(w.find('.ttf-back .ttf-bk-head').element, 'pointerdown', 10); ptr(el, 'pointermove', 200); ptr(el, 'pointerup', 200)
    await settle()
    expect(w.emitted('update:side')).toEqual([['front']])
    w.unmount()
    const t = await card(STOP(), { side: 'back', readBack: true })
    tap(t.find('.ttf-back .ttf-bk-head').element); await settle()
    expect(t.emitted('update:side')).toEqual([['front']])
    t.unmount()
  })
  it('stampIn: the stamp lands at mount (Studio, Treehopper, the numbered chip); stamp() runs it; none unset, reduced or missing', async () => {
    const stamps = () => anims.filter(a => a.o && a.o.duration === 200)
    for (const [c, sel] of [[PC(), 'ttf-pc-stamp'], [TH(), 'ttf-stamp'], [STOP(), 'ttf-chip']]) {
      anims.length = 0
      const w = await card(c, { stampIn: true })
      expect(stamps().map(a => a.el.getAttribute('class').split(' ')[0])).toEqual([sel])
      expect(stamps()[0].kf).toEqual([{ transform: 'scale(1.6) rotate(-6deg)', opacity: 0 }, { transform: 'none', opacity: 1 }])
      expect(stamps()[0].o.easing).toBe('cubic-bezier(.2, .8, .2, 1)')
      expect(w.vm.stamp()).toBe(true)
      w.unmount()
    }
    anims.length = 0
    const u = await card(PC())
    expect(stamps().length).toBe(0)
    expect(u.vm.stamp()).toBe(true)
    u.unmount()
    expect((await card(MISSING(PC()), { stampIn: true })).vm.stamp()).toBe(false)
    RM = true
    anims.length = 0
    expect((await card(PC(), { stampIn: true })).vm.stamp()).toBe(false)
    expect(stamps().length).toBe(0)
  })
  it('keyFocus: a turn by keys focuses the side\'s first control, else the back\'s body, which scrolls by keys', async () => {
    const w = await card(STOP(), { keyFocus: true })
    const el = w.find('.tt-cd-card').element
    el.focus(); key(el, 'Enter'); await settle(); await nextTick()
    const body = w.find('.ttf-back .ttf-bk-body').element
    expect(document.activeElement).toBe(body)
    expect(body.getAttribute('tabindex')).toBe('-1')
    Object.defineProperty(body, 'clientHeight', { value: 400 })
    body.scrollBy = vi.fn()
    key(body, 'ArrowDown'); key(body, 'PageDown'); key(body, ' ', { shiftKey: true })
    expect(body.scrollBy.mock.calls.map(c => c[0])).toEqual([{ top: 60, behavior: 'smooth' }, { top: 340, behavior: 'smooth' }, { top: -340, behavior: 'smooth' }])
    expect(w.find('.tt-cd').attributes('data-side')).toBe('back')
    w.unmount()
    const b = await card(STOP(), { keyFocus: true }, { more: () => h('button', { class: 'host-play', type: 'button' }, 'Play') })
    const e2 = b.find('.tt-cd-card').element
    e2.focus(); key(e2, ' '); await settle(); await nextTick()
    expect(document.activeElement.className).toBe('host-play')
    b.unmount()
    const u = await card(STOP())
    const e3 = u.find('.tt-cd-card').element
    e3.focus(); key(e3, 'Enter'); await settle(); await nextTick()
    expect(document.activeElement).toBe(e3)
    expect(u.find('.ttf-bk-body').attributes('tabindex')).toBe(undefined)
    u.unmount()
  })
})

describe('K9: largeText', () => {
  it('set, the face root takes data-large (TtCard passes it to both faces); unset, none', async () => {
    expect(face(PC(), { largeText: true }).attributes('data-large')).toBe('')
    const w = await card(TH(), { largeText: true })
    expect(w.findAll('.ttf[data-large]').length).toBe(2)
    w.unmount()
    expect(face(PC()).attributes('data-large')).toBe(undefined)
  })
  it('every larger-text rule needs data-large; labels 12 px at least, reading text 17', () => {
    const src = readFileSync(resolve(__dirname, '../../vue/TtFace.vue'), 'utf8')
    const sec = src.slice(src.indexOf('/* largeText (data-large'), src.indexOf('</style>'))
    const sels = [...sec.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{[^{}]*\}/g)].map(m => m[1].trim()).filter(Boolean)
    expect(sels.length).toBeGreaterThan(20)
    for (const s of sels) for (const part of s.split(',')) expect(part, part).toMatch(/\[data-large\]/)
    expect(sec).toMatch(/--fb-text: max\(17px, calc\(5px \+ 2\.3cqi\)\)/)
    expect(sec).toMatch(/--f-cap: max\(12px, calc\(5px \+ 1\.34cqi\)\)/)
  })
})

describe('K7: useTtStory', () => {
  let made
  class FakeAudio {
    constructor() { made.push(this); this.attrs = {}; this.on = {}; this.paused = true; this.ended = false; this.currentTime = 0; this.duration = NaN; this.calls = [] }
    set src(v) { this.attrs.src = v; this.calls.push('src') }
    get src() { return this.attrs.src || '' }
    getAttribute(k) { return this.attrs[k] ?? null }
    removeAttribute(k) { delete this.attrs[k] }
    addEventListener(k, f) { (this.on[k] ||= []).push(f) }
    removeEventListener(k, f) { this.on[k] = (this.on[k] || []).filter(x => x !== f) }
    emit(k) { (this.on[k] || []).forEach(f => f()) }
    load() { this.calls.push('load') }
    play() { this.calls.push('play'); this.paused = false; return Promise.resolve() }
    pause() { this.calls.push('pause'); this.paused = true }
  }
  beforeEach(() => { made = []; globalThis.Audio = FakeAudio; vi.useFakeTimers() })
  afterEach(() => { delete globalThis.Audio; delete navigator.vibrate; Object.defineProperty(document, 'hidden', { value: false, configurable: true }) })
  const host = (src, opts) => {
    let s = null
    const w = mount(defineComponent({ setup() { s = useTtStory(src, opts); return () => h('i') } }))
    return { w, s: () => s, a: () => made[0] }
  }
  it('no element at setup or on a server; made on mount with a source, the clip loaded', async () => {
    let s = null
    await renderToString(createSSRApp({ setup() { s = useTtStory('https://x.org/a.mp3'); return () => h('i') } }))
    expect(made.length).toBe(0)
    expect(s.state.src).toBe(null)
    const { a, s: st } = host('https://x.org/a.mp3')
    expect(made.length).toBe(1)
    expect(a().getAttribute('src')).toBe('https://x.org/a.mp3')
    expect(a().preload).toBe('metadata')
    expect(st().state.src).toBe('https://x.org/a.mp3')
  })
  it('prime() plays and pauses at once, silent; without autoplay a turn never plays', () => {
    const { s, a } = host({ src: 'https://x.org/a.mp3', duration: 42 })
    expect(s().state.duration).toBe(42)
    a().calls.length = 0
    s().turnstart({ to: 'back' })
    expect(a().calls).toEqual(['play', 'pause'])
    vi.advanceTimersByTime(5000)
    expect(a().calls).toEqual(['play', 'pause'])
  })
  it('autoplay: the voice starts 950 ms after the back lands (1470 ms from the tap), never before; a turn to the front pauses', () => {
    const { s, a } = host('https://x.org/a.mp3', { autoplay: true })
    s().turnstart({ to: 'back' })
    a().calls.length = 0
    vi.advanceTimersByTime(TT_STORY_MS.turn + TT_STORY_MS.lead - 1)
    expect(a().calls).toEqual([])
    vi.advanceTimersByTime(1)
    expect(a().calls).toEqual(['play'])
    a().emit('playing')
    expect(s().state.playing).toBe(true)
    s().turnstart({ to: 'front' })
    expect(a().paused).toBe(true)
    a().calls.length = 0
    s().turnstart({ to: 'back' })
    vi.advanceTimersByTime(1470)
    expect(a().calls.filter(c => c === 'play').length).toBe(2)
  })
  it('with the card\'s ref, a late landing holds the voice; up to 100 ms of it comes out of the lead', () => {
    let turning = true
    const { s, a } = host('https://x.org/a.mp3', { autoplay: true, card: { turning: () => turning } })
    s().turnstart({ to: 'back' })
    a().calls.length = 0
    vi.advanceTimersByTime(1600)
    turning = false
    vi.advanceTimersByTime(16)
    vi.advanceTimersByTime(TT_STORY_MS.lead - TT_STORY_MS.grace - 20)
    expect(a().calls).toEqual([])
    vi.advanceTimersByTime(40)
    expect(a().calls).toEqual(['play'])
  })
  it('a page out of view during the count-in holds the voice; it starts 700 ms after the page is back', () => {
    const { s, a } = host('https://x.org/a.mp3', { autoplay: true })
    s().turnstart({ to: 'back' })
    a().calls.length = 0
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(5000)
    expect(a().calls).toEqual([])
    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(699)
    expect(a().calls).toEqual([])
    vi.advanceTimersByTime(1)
    expect(a().calls).toEqual(['play'])
  })
  it('a failed story is asked for again on a turn; state; seek; a 10 ms vibrate at its end only where vibrate exists', () => {
    const { s, a } = host('https://x.org/a.mp3')
    a().emit('error')
    expect(s().state.failed).toBe(true)
    a().calls.length = 0
    s().turn('back')
    expect(a().calls).toEqual(['pause', 'src', 'load'])
    expect(s().state.failed).toBe(false)
    a().duration = 60; a().emit('loadedmetadata')
    expect(s().state).toMatchObject({ ready: true, duration: 60 })
    s().seek(90); expect(a().currentTime).toBe(60)
    s().seek(-3); expect(a().currentTime).toBe(0)
    a().emit('ended')
    expect(s().state.played).toBe(true)
    navigator.vibrate = vi.fn()
    a().emit('ended')
    expect(navigator.vibrate).toHaveBeenCalledWith(10)
  })
  it('a story keeps playing when the source moves on, until the new card turns to its back; unmount lets it go', async () => {
    const src = ref('https://x.org/a.mp3')
    const { w, s, a } = host(src, { autoplay: true })
    s().play(); a().emit('playing')
    src.value = 'https://x.org/b.mp3'
    await nextTick()
    expect(a().getAttribute('src')).toBe('https://x.org/a.mp3')
    s().turn('front')
    expect(a().paused).toBe(false)
    s().turnstart({ to: 'back' })
    expect(a().getAttribute('src')).toBe('https://x.org/b.mp3')
    w.unmount()
    expect(a().getAttribute('src')).toBe(null)
    expect(Object.values(a().on).every(l => l.length === 0)).toBe(true)
  })
})
