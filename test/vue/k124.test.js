// @vitest-environment jsdom
/**
 * Kit 1.24.0, the card feel. data-feel (core ttFeelOn: card.feel, the face entry's feel, else true since 1.25.0) marks
 * where core ttPrint's light and press land, apart from data-print (the stock's look); ttPrint takes light 'finger' (no
 * motion access asked, no deviceorientation); TtCard and TtTable take feel (unset, on since 1.25.0); the turn is core
 * ttTurn, TtCard's own rules, here held on a plain element (k4card.test.js holds TtCard to the same, unchanged).
 * k124gold.test.js holds every kit face to 1.23.0's markup but for data-feel.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { TtCard, TtFace, TtTable, setTtHost } from '../../vue/index.js'
import { ttFeelOn, ttPrintOn, ttPrint, ttTurn, ttTurnTransform, ttMotionMemory } from '../../core/index.js'
import { DATA, STOP, DEST, TH, PC } from './dynScenes.js'

let RM = false
window.matchMedia = q => ({ matches: /reduce/.test(q) && RM, media: q, addEventListener() {}, removeEventListener() {} })
Element.prototype.getAnimations = function () { return [] }
Element.prototype.scrollIntoView = function () {}
window.scrollTo = () => {}

const anims = []
let q = []
const realST = globalThis.setTimeout
beforeEach(() => {
  RM = false
  anims.length = 0
  q = []
  Element.prototype.animate = function (kf, o) {
    const a = { el: this, kf, o, onfinish: null, cancel: vi.fn(), finish: vi.fn() }
    anims.push(a)
    return a
  }
  window.requestAnimationFrame = (fn) => { q.push(fn); return q.length }
  window.cancelAnimationFrame = () => {}
  setTtHost({ head: vi.fn(), distUnit: null })
  try { localStorage.clear() } catch { /* none */ }
  ttMotionMemory.clear() // 1.25.0: the motion answer is kept; each test starts with none
})
afterEach(() => {
  setTtHost({ head: null, distUnit: null })
  document.body.innerHTML = ''
  delete window.DeviceOrientationEvent
  vi.restoreAllMocks()
})
const frames = (n = 400) => { let t = 1000; for (let i = 0; i < n && q.length; i++) { t += 16; q.splice(0).forEach(f => f(t)) } }
const flush = () => new Promise(r => realST(r, 0))
const settle = async () => {
  for (let i = 0; i < 6; i++) {
    await flushPromises()
    await nextTick()
    await flush()
    if (!anims.length) return
    anims.splice(0).forEach(a => a.onfinish && a.onfinish())
  }
  await flush()
}
const W300 = () => ({ left: 0, top: 0, right: 300, bottom: 562, width: 300, height: 562 })
const ptr = (el, type, x, y = 10) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y })
  Object.defineProperty(e, 'pointerId', { value: 1 })
  el.dispatchEvent(e)
}
const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const has = (el, a) => el.hasAttribute(a)

describe('core ttFeelOn: the card, then its face entry, then on (1.25.0)', () => {
  const th = { face: 'treehopper', app: 'treehopper' }
  const stop = { face: 'stop', app: 'verythere' }
  const dest = { face: 'destination', app: 'verythere' }
  const pc = { face: 'stop', app: 'studio' }
  it('unset, every card feels, whether it prints or not (1.25.0; 1.24.0 followed ttPrintOn)', () => {
    for (const c of [th, stop, dest, pc, { ...th, print: false }, { ...stop, print: true }, null, {}]) {
      for (const d of [{}, null, { faces: { stop: { print: true } } }, { faces: [{ id: 'treehopper', print: false }] }]) {
        expect(ttFeelOn(c, d)).toBe(true)
      }
    }
    expect(ttPrintOn(stop, {})).toBe(false)
  })
  it('the face entry\'s feel wins over the default and over print, keyed or as a list', () => {
    expect(ttFeelOn(stop, { faces: { stop: { feel: true } } })).toBe(true)
    expect(ttFeelOn(th, { faces: { treehopper: { feel: false } } })).toBe(false)
    expect(ttFeelOn(dest, { faces: [{ id: 'destination', feel: true }] })).toBe(true)
    expect(ttFeelOn(stop, { faces: { stop: { print: false, feel: true } } })).toBe(true)
    expect(ttFeelOn(th, { faces: { treehopper: { print: true, feel: false } } })).toBe(false)
    expect(ttFeelOn(dest, { faces: { stop: { feel: false } } })).toBe(true)
    expect(ttFeelOn(stop, { faces: { stop: { feel: 'no' } } })).toBe(true)
    expect(ttFeelOn(stop, { faces: { stop: { feel: false } } })).toBe(false)
  })
  it('card.feel wins over both; a card that only sets print feels anyway (1.25.0)', () => {
    expect(ttFeelOn({ ...stop, feel: true }, { faces: { stop: { feel: false } } })).toBe(true)
    expect(ttFeelOn({ ...th, feel: false }, {})).toBe(false)
    expect(ttFeelOn({ ...th, print: false, feel: true }, {})).toBe(true)
    expect(ttFeelOn({ ...stop, print: true }, {})).toBe(true)
    expect(ttFeelOn({ ...stop, print: false }, {})).toBe(true)
    expect(ttFeelOn({ ...th, print: false }, { faces: { treehopper: { feel: true } } })).toBe(true)
    expect(ttFeelOn({ ...stop, feel: 1 }, {})).toBe(true)
    expect(ttFeelOn({ ...stop, feel: false }, { faces: { stop: { feel: true } } })).toBe(false)
  })
})

describe('TtFace: data-feel apart from data-print', () => {
  const root = (card, data = DATA(), o = {}) => mount(TtFace, { props: { card, data, fonts: false, ...o } }).element
  it('unset, data-feel is on every face, printing or not, both sides (1.25.0)', () => {
    for (const c of [STOP(), DEST(), TH(), PC(), STOP({ print: true }), TH({ print: false })]) {
      for (const side of ['front', 'back']) {
        expect(has(root(c, DATA(), { side }), 'data-feel')).toBe(true)
      }
    }
  })
  it('a stop that feels and does not print; a Treehopper card that prints and does not feel; the face entry too', () => {
    const s = root(STOP({ feel: true }))
    expect([has(s, 'data-feel'), has(s, 'data-print')]).toEqual([true, false])
    const t = root(TH({ feel: false }))
    expect([has(t, 'data-feel'), has(t, 'data-print')]).toEqual([false, true])
    const d = DATA()
    d.faces = { destination: { feel: true } }
    const e = root(DEST(), d, { side: 'back' })
    expect([has(e, 'data-feel'), has(e, 'data-print')]).toEqual([true, false])
  })
})

describe('core ttPrint 1.24.0: faces that feel, the finger light, reduced motion', () => {
  const dom = () => {
    document.body.innerHTML = '<div id="root">' +
      '<div class="tt-st-card" id="h1"><div class="ttf ttf-front" data-feel=""><span class="art">a</span></div></div>' +
      '<div class="tt-st-card" id="h2"><div class="ttf ttf-front" data-print=""><span class="art">b</span></div></div>' +
      '</div><button id="out">out</button>'
    const root = document.getElementById('root')
    const [feel, print] = root.querySelectorAll('.ttf')
    for (const el of [feel, print]) el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 562 })
    return { root, feel, print }
  }
  it('the light and the press land on a face with data-feel, never on one with data-print alone', () => {
    const { root, feel, print } = dom()
    const stop = ttPrint({ root })
    ptr(feel.querySelector('.art'), 'pointermove', 150, 0)
    expect(feel.style.getPropertyValue('--pc-lx')).toBe('50.0%')
    ptr(print.querySelector('.art'), 'pointermove', 150, 0)
    expect(print.style.getPropertyValue('--pc-lx')).toBe('')
    ptr(print.querySelector('.art'), 'pointerdown', 290, 10)
    expect(has(document.getElementById('h2'), 'data-tt-held')).toBe(false)
    ptr(print.querySelector('.art'), 'pointerup', 290, 10)
    ptr(feel.querySelector('.art'), 'pointerdown', 290, 10)
    expect(has(document.getElementById('h1'), 'data-tt-held')).toBe(true)
    frames(30)
    expect(feel.style.rotate).toMatch(/deg$/)
    expect(print.style.rotate || '').toBe('')
    ptr(feel.querySelector('.art'), 'pointerup', 290, 10)
    frames()
    stop()
    expect(feel.style.rotate || '').toBe('')
  })
  it("light 'finger': no motion access asked on iOS, no deviceorientation listener; the finger still lights", async () => {
    const req = vi.fn(() => Promise.resolve('granted'))
    window.DeviceOrientationEvent = { requestPermission: req }
    const spy = vi.spyOn(window, 'addEventListener')
    const { root, feel } = dom()
    const stop = ttPrint({ root, light: 'finger' })
    expect(root.getAttribute('data-tt-light')).toBe('on')
    document.getElementById('out').click()
    feel.click()
    await flushPromises()
    expect(req).not.toHaveBeenCalled()
    expect(spy.mock.calls.filter(c => c[0] === 'deviceorientation')).toHaveLength(0)
    ptr(feel.querySelector('.art'), 'pointermove', 75, 0)
    expect(feel.style.getPropertyValue('--pc-lx')).toBe('25.0%')
    stop()
    // 'phone' (and true, as before) asks once, inside the first click
    const s2 = ttPrint({ root, light: 'phone' })
    document.getElementById('out').click()
    expect(req).toHaveBeenCalledTimes(1)
    s2()
  })
  it("light 'finger' where no permission is needed (Android): still no deviceorientation; 'phone' listens at once", () => {
    window.DeviceOrientationEvent = function DeviceOrientationEvent() {}
    const spy = vi.spyOn(window, 'addEventListener')
    const { root } = dom()
    const s1 = ttPrint({ root, light: 'finger' })
    expect(spy.mock.calls.filter(c => c[0] === 'deviceorientation')).toHaveLength(0)
    s1()
    const s2 = ttPrint({ root })
    expect(spy.mock.calls.filter(c => c[0] === 'deviceorientation')).toHaveLength(1)
    s2()
  })
  it('reduced motion adds no listener anywhere (light still, no press), with either light', () => {
    RM = true
    window.DeviceOrientationEvent = { requestPermission: vi.fn() }
    const { root } = dom()
    const spies = [vi.spyOn(window, 'addEventListener'), vi.spyOn(document, 'addEventListener'), vi.spyOn(root, 'addEventListener')]
    for (const light of [undefined, 'phone', 'finger']) {
      const stop = ttPrint({ root, light })
      expect(root.getAttribute('data-tt-light')).toBe('still')
      expect(has(root, 'data-tt-tilt')).toBe(false)
      stop()
    }
    for (const s of spies) expect(s).not.toHaveBeenCalled()
  })
})

describe('TtCard feel', () => {
  const at = async (props = {}) => {
    const w = mount(TtCard, { props: { card: STOP(), data: DATA(), ...props }, attachTo: document.body })
    w.find('.tt-cd-card').element.getBoundingClientRect = W300
    for (const f of w.findAll('.ttf')) f.element.getBoundingClientRect = W300
    await flushPromises()
    return w
  }
  const lit = w => w.find('.tt-cd').attributes('data-tt-light')
  it('feel true starts ttPrint at mount and stops it at unmount; a stop card that feels takes the press', async () => {
    const w = await at({ card: STOP({ feel: true }), feel: true })
    const r = w.find('.tt-cd').element
    expect(lit(w)).toBe('on')
    expect(r.getAttribute('data-tt-tilt')).toBe('on')
    const face = w.find('.tt-cd-card > .ttf-front')
    expect([face.attributes('data-feel'), face.attributes('data-print')]).toEqual(['', undefined])
    ptr(face.find('.ttf-face').element, 'pointerdown', 100)
    expect(w.find('.tt-cd-card').attributes('data-tt-held')).toBeDefined()
    ptr(face.find('.ttf-face').element, 'pointerup', 100)
    await settle()
    w.unmount()
    expect(has(r, 'data-tt-light')).toBe(false)
    expect(has(r, 'data-tt-tilt')).toBe(false)
  })
  it('unset, on (1.25.0); feel false turns it off over print; an options object passes through', async () => {
    const a = await at({ card: TH(), print: true })
    expect(lit(a)).toBe('on')
    a.unmount()
    const b = await at({ card: TH(), print: true, feel: false })
    expect(lit(b)).toBeUndefined()
    b.unmount()
    const c = await at({ card: TH() })
    expect(lit(c)).toBe('on')
    c.unmount()
    const d = await at({ card: TH(), print: { tilt: false }, feel: { tilt: true, light: false } })
    expect(lit(d)).toBeUndefined()
    expect(d.find('.tt-cd').attributes('data-tt-tilt')).toBe('on')
    d.unmount()
  })
  it("feel { light: 'finger' } never asks for motion access; print true still does, inside the first tap", async () => {
    const req = vi.fn(() => Promise.resolve('denied'))
    window.DeviceOrientationEvent = { requestPermission: req }
    const a = await at({ card: TH(), feel: { light: 'finger' } })
    a.find('.tt-cd-card > .ttf-front .ttf-face').element.click()
    expect(req).not.toHaveBeenCalled()
    a.unmount()
    const b = await at({ card: TH(), print: true })
    b.find('.tt-cd-card > .ttf-front .ttf-face').element.click()
    expect(req).toHaveBeenCalledTimes(1)
    b.unmount()
  })
})

describe('TtTable feel', () => {
  const at = async (props = {}, cards = [TH(), STOP({ feel: true })]) => {
    const w = mount(TtTable, { props: { collection: { ...DATA(), cards }, options: { key: 'tt_feel_test', group: 'none' }, ...props }, attachTo: document.body })
    await flushPromises()
    await nextTick()
    return w
  }
  it('feel starts ttPrint on the root and stops it at unmount; unset, on (1.25.0); false wins over print', async () => {
    const a = await at({ feel: true })
    const r = a.element
    expect(r.getAttribute('data-tt-light')).toBe('on')
    a.unmount()
    expect(has(r, 'data-tt-light')).toBe(false)
    const b = await at({ print: true })
    expect(b.element.getAttribute('data-tt-light')).toBe('on')
    b.unmount()
    const c = await at({ print: true, feel: false })
    expect(has(c.element, 'data-tt-light')).toBe(false)
    c.unmount()
    const d = await at()
    expect(d.element.getAttribute('data-tt-light')).toBe('on')
    d.unmount()
  })
  it('a change of feel restarts it; the stage card (TtStage) takes the press on a face that feels', async () => {
    const w = await at({ feel: true })
    expect(w.element.getAttribute('data-tt-tilt')).toBe('on')
    await w.setProps({ feel: { tilt: false } })
    expect(has(w.element, 'data-tt-tilt')).toBe(false)
    expect(w.element.getAttribute('data-tt-light')).toBe('on')
    await w.setProps({ feel: true })
    w.vm.openCard('vt:filson')
    await settle()
    const card = w.find('.tt-st-card')
    const face = w.find('.tt-st-card > .ttf-front')
    expect(face.attributes('data-feel')).toBe('')
    expect(face.attributes('data-print')).toBeUndefined()
    face.element.getBoundingClientRect = W300
    ptr(face.element, 'pointerdown', 150)
    expect(card.attributes('data-tt-held')).toBeDefined()
    ptr(face.element, 'pointerup', 150)
    w.unmount()
  })
})

describe('core ttTurn: TtCard\'s turn on a plain element', () => {
  const dom = () => {
    document.body.innerHTML = '<div id="c" tabindex="0">' +
      '<div class="ttf ttf-front"><a class="lk" href="#y">l</a><span class="art">a</span></div>' +
      '<div class="ttf ttf-back"><div class="ttf-bk-body"><span class="txt">t</span></div></div></div>'
    const el = document.getElementById('c')
    el.getBoundingClientRect = W300
    return el
  }
  const turns = el => anims.filter(a => a.el === el)
  it('the transform: rotateY and the scale toward the edge, as TtStage\'s strings', () => {
    expect(ttTurnTransform(0)).toBe('rotateY(0deg) scale(1)')
    expect(ttTurnTransform(90)).toBe('rotateY(90deg) scale(.96)')
    expect(ttTurnTransform(-36)).toBe('rotateY(-36deg) scale(.984)')
  })
  it('a swipe follows the thumb, shows the other side past 90 degrees, and finishes the way it was going', async () => {
    const el = dom()
    const change = vi.fn()
    const t = ttTurn({ el, change })
    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointermove', 130)
    expect(el.style.transform).toContain('rotateY(18deg)')
    expect([...el.classList]).toEqual(expect.arrayContaining(['is-drag', 'is-lifted']))
    expect(t.turning()).toBe(true)
    ptr(el, 'pointermove', 280)
    expect(t.side()).toBe('back')
    expect(el.getAttribute('data-side')).toBe('back')
    expect(el.style.transform).toContain('rotateY(-72deg)')
    expect(change).not.toHaveBeenCalled()
    ptr(el, 'pointerup', 280)
    expect(change.mock.calls).toEqual([['back']])
    expect(turns(el)).toHaveLength(1)
    expect(turns(el)[0].kf).toEqual([{ transform: 'rotateY(-72deg) scale(.968)' }, { transform: 'rotateY(0deg) scale(1)' }])
    await settle()
    expect(el.style.transform).toBe('')
    expect(t.side()).toBe('back')
    expect(t.turning()).toBe(false)
    // a short swipe left on the back, released before 90 degrees but past the distance: the first half from there
    ptr(el, 'pointerdown', 200)
    ptr(el, 'pointermove', 140)
    ptr(el, 'pointerup', 140)
    const t2 = turns(el)
    expect(t2[0].kf).toEqual([{ transform: 'rotateY(-36deg) scale(.984)' }, { transform: 'rotateY(-90deg) scale(.96)' }])
    expect(t2[0].o.duration).toBe(138)
    await settle()
    expect(t.side()).toBe('front')
    expect(change.mock.calls).toEqual([['back'], ['front']])
    t.stop()
  })
  it('a swipe short of the line settles back; the click after any swipe is swallowed; a vertical drag is the page\'s', async () => {
    const el = dom()
    const onClick = vi.fn(e => e.preventDefault())
    el.querySelector('.lk').addEventListener('click', onClick)
    const change = vi.fn()
    const t = ttTurn({ el, change })
    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointermove', 120)
    ptr(el, 'pointerup', 120)
    expect(change).not.toHaveBeenCalled()
    expect(turns(el)[0].kf).toEqual([{ transform: 'rotateY(12deg) scale(.9947)' }, { transform: 'rotateY(0deg) scale(1)' }])
    el.querySelector('.lk').click()
    expect(onClick).not.toHaveBeenCalled()
    await settle()
    await new Promise(r => realST(r, 5))
    el.querySelector('.lk').click()
    expect(onClick).toHaveBeenCalledTimes(1)
    ptr(el, 'pointerdown', 100, 10)
    ptr(el, 'pointermove', 102, 80)
    ptr(el, 'pointerup', 102, 80)
    await settle()
    expect(t.side()).toBe('front')
    expect(el.classList.contains('is-drag')).toBe(false)
    t.stop()
  })
  it('a tap, Enter or Space turns it (turnstart inside the gesture, before change and the first frame); a control keeps its own', async () => {
    const el = dom()
    const log = []
    Element.prototype.animate = function (kf, o) {
      log.push('animate')
      const a = { el: this, kf, o, onfinish: null, cancel: vi.fn(), finish: vi.fn() }
      anims.push(a)
      return a
    }
    const t = ttTurn({ el, turnstart: e => log.push('turnstart:' + e.to), change: s => log.push('change:' + s) })
    ptr(el.querySelector('.art'), 'pointerdown', 100)
    ptr(el.querySelector('.art'), 'pointerup', 100)
    expect(log).toEqual(['turnstart:back', 'change:back', 'animate'])
    await settle()
    expect(t.side()).toBe('back')
    key(el, 'Enter')
    await settle()
    expect(t.side()).toBe('front')
    key(el, ' ')
    await settle()
    expect(t.side()).toBe('back')
    await t.flip()
    await settle()
    expect(t.side()).toBe('front')
    log.length = 0
    ptr(el.querySelector('.lk'), 'pointerdown', 100)
    ptr(el.querySelector('.lk'), 'pointerup', 100)
    key(el.querySelector('.lk'), 'Enter')
    await settle()
    expect(log).toEqual([])
    expect(t.side()).toBe('front')
    t.stop()
  })
  it('reduced motion: the sides crossfade over 180 ms, nothing turns, a swipe neither follows nor turns past a crossfade', async () => {
    const el = dom()
    const t = ttTurn({ el, reduced: () => true })
    key(el, 'Enter')
    expect(el.getAttribute('data-fading')).toBe('front')
    await flush()
    expect(turns(el)).toHaveLength(0)
    const [front, back] = el.children
    const out = anims.find(a => a.el === front)
    const inn = anims.find(a => a.el === back)
    expect(out.kf).toEqual([{ opacity: 1 }, { opacity: 0 }])
    expect(inn.kf).toEqual([{ opacity: 0 }, { opacity: 1 }])
    expect(inn.o.duration).toBe(180)
    await settle()
    expect(has(el, 'data-fading')).toBe(false)
    expect(t.side()).toBe('back')
    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointermove', 200)
    expect(el.style.transform).toBe('')
    ptr(el, 'pointerup', 200)
    await settle()
    expect(t.side()).toBe('front')
    expect(turns(el)).toHaveLength(0)
    t.stop()
  })
  it('hold: the person\'s turns wait, flip() and to() still turn; readBack: a tap in the back\'s body is the reader\'s', async () => {
    const el = dom()
    let hold = true
    const t = ttTurn({ el, hold: () => hold, readBack: true })
    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointerup', 100)
    key(el, 'Enter')
    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointermove', 250)
    ptr(el, 'pointerup', 250)
    await settle()
    expect(t.side()).toBe('front')
    t.to('back')
    await settle()
    expect(t.side()).toBe('back')
    hold = false
    const txt = el.querySelector('.txt')
    ptr(txt, 'pointerdown', 100)
    ptr(txt, 'pointerup', 100)
    await settle()
    expect(t.side()).toBe('back')
    ptr(txt, 'pointerdown', 100)
    ptr(txt, 'pointermove', 250)
    ptr(txt, 'pointerup', 250)
    await settle()
    expect(t.side()).toBe('front')
    t.stop()
  })
  it('to(): a change mid-turn is followed once the turn lands; stop() removes every listener', async () => {
    const el = dom()
    const t = ttTurn({ el })
    t.to('back')
    expect(turns(el)).toHaveLength(1)
    t.to('front')
    expect(turns(el)).toHaveLength(1)
    await settle()
    expect(t.side()).toBe('front')
    t.stop()
    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointerup', 100)
    key(el, 'Enter')
    await settle()
    expect(t.side()).toBe('front')
    expect(anims).toHaveLength(0)
  })
  it('without an element it does nothing', () => {
    const t = ttTurn({})
    expect(t.flip()).toBe(false)
    expect(t.side()).toBe('front')
    expect(t.turning()).toBe(false)
    t.stop()
  })
})
