// @vitest-environment jsdom
/**
 * Kit 1.25.0, the feel on every card (Andrew, 2026-12-19, H1192 A): core ttFeelOn's default is true, so every face
 * carries data-feel unless its card or its face entry says feel: false; TtCard and TtTable run core ttPrint (the light
 * that follows the phone's tilt, and the press) with feel unset, taking print's options when print is an object, and
 * feel false turns it off. k124gold.test.js holds the markup to 1.23.0's but for those marks, and the opt-out to it
 * byte for byte.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { TtCard, TtFace, TtTable, setTtHost } from '../../vue/index.js'
import { ttFeelOn, ttPrintOn } from '../../core/index.js'
import { DATA, STOP, DEST, TH, PC } from './dynScenes.js'

window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })
Element.prototype.getAnimations = function () { return [] }
Element.prototype.scrollIntoView = function () {}
window.scrollTo = () => {}
beforeEach(() => {
  Element.prototype.animate = function () { return { onfinish: null, oncancel: null, cancel() {}, finish() {} } }
  window.requestAnimationFrame = () => 1
  window.cancelAnimationFrame = () => {}
  setTtHost({ head: vi.fn(), distUnit: null })
  try { localStorage.clear() } catch { /* none */ }
})
afterEach(() => {
  setTtHost({ head: null, distUnit: null })
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('core ttFeelOn 1.25.0: every card feels unless told not to', () => {
  it('unset, true for every kit face, printing or not, and for a card with no face', () => {
    for (const c of [STOP(), DEST(), TH(), PC(), STOP({ print: false }), TH({ print: false }), {}, null]) {
      expect(ttFeelOn(c, DATA())).toBe(true)
      expect(ttFeelOn(c, {})).toBe(true)
    }
    // print is unchanged: a stop still does not print
    expect(ttPrintOn(STOP(), DATA())).toBe(false)
  })
  it('card.feel false turns it off; the face entry\'s feel false too, keyed or as a list; the card wins', () => {
    expect(ttFeelOn(STOP({ feel: false }), DATA())).toBe(false)
    expect(ttFeelOn(TH({ feel: false }), DATA())).toBe(false)
    expect(ttFeelOn(STOP(), { ...DATA(), faces: { stop: { feel: false } } })).toBe(false)
    expect(ttFeelOn(DEST(), { ...DATA(), faces: [{ id: 'destination', feel: false }] })).toBe(false)
    expect(ttFeelOn(STOP({ feel: true }), { ...DATA(), faces: { stop: { feel: false } } })).toBe(true)
    expect(ttFeelOn(STOP({ feel: false }), { ...DATA(), faces: { stop: { feel: true } } })).toBe(false)
  })
  it('TtFace: data-feel on a stop that does not print; none with feel false on the card or the face entry', () => {
    const el = (card, data = DATA()) => mount(TtFace, { props: { card, data, fonts: false } }).element
    const s = el(STOP())
    expect([s.hasAttribute('data-feel'), s.hasAttribute('data-print')]).toEqual([true, false])
    expect(el(STOP({ feel: false })).hasAttribute('data-feel')).toBe(false)
    expect(el(DEST(), { ...DATA(), faces: { destination: { feel: false } } }).hasAttribute('data-feel')).toBe(false)
  })
})

describe('TtCard 1.25.0: the feel runs with feel unset', () => {
  const at = async (props = {}) => {
    const w = mount(TtCard, { props: { card: STOP(), data: DATA(), ...props }, attachTo: document.body })
    await flushPromises()
    return w
  }
  it('print false and feel unset: ttPrint starts (data-tt-light and data-tt-tilt on the root), and stops at unmount', async () => {
    const w = await at({ print: false })
    const r = w.find('.tt-cd').element
    expect(r.getAttribute('data-tt-light')).toBe('on')
    expect(r.getAttribute('data-tt-tilt')).toBe('on')
    expect(w.find('.tt-cd-card > .ttf-front').attributes('data-feel')).toBe('')
    w.unmount()
    expect(r.hasAttribute('data-tt-light')).toBe(false)
    expect(r.hasAttribute('data-tt-tilt')).toBe(false)
  })
  it('feel false: no data-tt-light, no data-tt-tilt, with or without print', async () => {
    for (const p of [{ feel: false }, { feel: false, print: true }]) {
      const w = await at(p)
      expect(w.find('.tt-cd').attributes('data-tt-light')).toBeUndefined()
      expect(w.find('.tt-cd').attributes('data-tt-tilt')).toBeUndefined()
      w.unmount()
    }
  })
  it('a print options object is carried when feel is unset ({ tilt: false }: the light alone)', async () => {
    const w = await at({ print: { tilt: false } })
    expect(w.find('.tt-cd').attributes('data-tt-light')).toBe('on')
    expect(w.find('.tt-cd').attributes('data-tt-tilt')).toBeUndefined()
    w.unmount()
    const l = await at({ print: { light: false } })
    expect(l.find('.tt-cd').attributes('data-tt-light')).toBeUndefined()
    expect(l.find('.tt-cd').attributes('data-tt-tilt')).toBe('on')
    l.unmount()
  })
})

describe('TtTable 1.25.0: the feel runs with feel unset', () => {
  const at = async (props = {}) => {
    const w = mount(TtTable, { props: { collection: { ...DATA(), cards: [TH(), STOP()] }, options: { key: 'tt_k125_test', group: 'none' }, ...props }, attachTo: document.body })
    await flushPromises()
    await nextTick()
    return w
  }
  it('print false and feel unset: ttPrint starts on the root, and stops at unmount', async () => {
    const w = await at({ print: false })
    const r = w.element
    expect(r.getAttribute('data-tt-light')).toBe('on')
    expect(r.getAttribute('data-tt-tilt')).toBe('on')
    w.unmount()
    expect(r.hasAttribute('data-tt-light')).toBe(false)
    expect(r.hasAttribute('data-tt-tilt')).toBe(false)
  })
  it('feel false: no data-tt-light, no data-tt-tilt, with or without print', async () => {
    for (const p of [{ feel: false }, { feel: false, print: true }]) {
      const w = await at(p)
      expect(w.element.hasAttribute('data-tt-light')).toBe(false)
      expect(w.element.hasAttribute('data-tt-tilt')).toBe(false)
      w.unmount()
    }
  })
  it('a print options object is carried when feel is unset, and follows a change of print', async () => {
    const w = await at({ print: { tilt: false } })
    expect(w.element.getAttribute('data-tt-light')).toBe('on')
    expect(w.element.hasAttribute('data-tt-tilt')).toBe(false)
    await w.setProps({ print: false })
    expect(w.element.getAttribute('data-tt-light')).toBe('on')
    expect(w.element.getAttribute('data-tt-tilt')).toBe('on')
    await w.setProps({ feel: false })
    expect(w.element.hasAttribute('data-tt-light')).toBe(false)
    w.unmount()
  })
})
