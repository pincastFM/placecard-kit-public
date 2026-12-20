// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://likealocal.verythere.com/walk/4004"}
/**
 * Kit 1.25.0, the motion answer remembered (Andrew, 2026-12-19, H1197 A: "A, but please store the setting at the most
 * general level possible, so that the preference is stored (if possible) not just for the single walk or experience but
 * for the highest-level overall set of which the current experience is a part"). ttMotionMemory keeps the walker's
 * answer to iOS's motion question on this host and in a cookie on the site (verythere.com here, so every
 * *.verythere.com destination shares it); ttPrint's memory option reads it before the first tap.
 * k125motion-preview.test.js holds a host under a public suffix (a Vercel preview) to its own host.
 * Kit 1.13.1 carries this onto the 1.13 line, where the faces are marked data-print.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { ttPrint, ttMotionMemory, TT_MOTION_KEY } from '../../core/index.js'

window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })
beforeEach(() => {
  window.requestAnimationFrame = () => 1
  window.cancelAnimationFrame = () => {}
  try { localStorage.clear() } catch { /* none */ }
  ttMotionMemory.clear()
})
afterEach(() => {
  document.body.innerHTML = ''
  delete window.DeviceOrientationEvent
  vi.restoreAllMocks()
})
const dom = () => {
  document.body.innerHTML = '<div id="root"><div class="tt-st-card"><div class="ttf ttf-front" data-print=""><span class="art">a</span></div></div></div><button id="out">Start</button>'
  const root = document.getElementById('root')
  const feel = root.querySelector('.ttf')
  feel.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 562 })
  return { root, feel }
}
const ios = (answer) => {
  const req = vi.fn(() => Promise.resolve(answer))
  window.DeviceOrientationEvent = { requestPermission: req }
  return req
}
const tiltListeners = spy => spy.mock.calls.filter(c => c[0] === 'deviceorientation').length
const cookie = () => (document.cookie.split(';').map(s => s.trim()).find(s => s.startsWith(TT_MOTION_KEY + '=')) || '').slice(TT_MOTION_KEY.length + 1)
const tilt = () => { const e = new Event('deviceorientation'); Object.assign(e, { beta: 45, gamma: 10 }); window.dispatchEvent(e) }

describe('ttMotionMemory: this host and the site', () => {
  it('keeps the answer with its time on this host and in a cookie on verythere.com; get reads either', () => {
    expect(ttMotionMemory.get()).toBe(null)
    const t0 = Date.now()
    ttMotionMemory.set('no')
    const v = localStorage.getItem(TT_MOTION_KEY)
    expect(v).toMatch(/^no\.\d+$/)
    expect(Number(v.split('.')[1])).toBeGreaterThanOrEqual(t0)
    expect(cookie()).toBe(v)
    expect(ttMotionMemory.get()).toBe('no')
    // the cookie alone answers (a sister host, newalbany.verythere.com, sees only the site's cookie)
    localStorage.clear()
    expect(ttMotionMemory.get()).toBe('no')
    // it is the site's cookie, not this host's: removing a host-only cookie of that name leaves it
    document.cookie = TT_MOTION_KEY + '=; Path=/; Max-Age=0'
    expect(cookie()).toBe(v)
    // no probe cookie is left behind
    expect(document.cookie).not.toMatch(/pc_motion_p=/)
  })
  it('the newer answer wins; keep() writes it to both, unchanged', () => {
    localStorage.setItem(TT_MOTION_KEY, 'yes.100')
    expect(ttMotionMemory.get()).toBe('yes')
    document.cookie = TT_MOTION_KEY + '=no.200; Domain=verythere.com; Path=/'
    expect(ttMotionMemory.get()).toBe('no')
    ttMotionMemory.keep()
    expect(localStorage.getItem(TT_MOTION_KEY)).toBe('no.200')
    expect(cookie()).toBe('no.200')
  })
  it('anything but yes or no is ignored; clear() forgets it everywhere', () => {
    ttMotionMemory.set('maybe')
    expect(ttMotionMemory.get()).toBe(null)
    localStorage.setItem(TT_MOTION_KEY, 'granted')
    expect(ttMotionMemory.get()).toBe(null)
    ttMotionMemory.set('yes')
    expect(ttMotionMemory.get()).toBe('yes')
    ttMotionMemory.clear()
    expect(ttMotionMemory.get()).toBe(null)
    expect(cookie()).toBe('')
    expect(localStorage.getItem(TT_MOTION_KEY)).toBe(null)
  })
  it('a browser that refuses site data never throws: the tab keeps it in memory', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('no', 'SecurityError') })
    expect(() => ttMotionMemory.set('no')).not.toThrow()
    expect(ttMotionMemory.get()).toBe('no')
    spy.mockRestore()
  })
})

describe('ttPrint memory on iOS (1.25.0)', () => {
  it('nothing kept: the first tap asks; granted is kept as yes, and the next page listens at once and never asks', async () => {
    const req = ios('granted')
    const { root } = dom()
    const s1 = ttPrint({ root })
    document.getElementById('out').click()
    expect(req).toHaveBeenCalledTimes(1)
    await flushPromises()
    expect(ttMotionMemory.get()).toBe('yes')
    s1()
    const spy = vi.spyOn(window, 'addEventListener')
    const s2 = ttPrint({ root })
    expect(tiltListeners(spy)).toBe(1) // listening from the start
    tilt() // Safari still holds the yes: the tilt comes
    expect(root.getAttribute('data-tt-light')).toBe('phone')
    document.getElementById('out').click()
    expect(req).toHaveBeenCalledTimes(1) // no second ask
    s2()
  })
  it('a kept yes whose tilt never comes (Safari dropped it) asks inside the first tap', async () => {
    ttMotionMemory.set('yes')
    const req = ios('granted')
    const { root } = dom()
    const stop = ttPrint({ root })
    document.getElementById('out').click()
    expect(req).toHaveBeenCalledTimes(1)
    stop()
  })
  it('denied is kept as no: the next page never asks, never listens to the tilt, and the finger still lights', async () => {
    const req = ios('denied')
    const { root, feel } = dom()
    const s1 = ttPrint({ root })
    document.getElementById('out').click()
    await flushPromises()
    expect(ttMotionMemory.get()).toBe('no')
    s1()
    const spy = vi.spyOn(window, 'addEventListener')
    const s2 = ttPrint({ root })
    expect(root.getAttribute('data-tt-light')).toBe('on')
    document.getElementById('out').click()
    feel.click()
    expect(req).toHaveBeenCalledTimes(1)
    expect(tiltListeners(spy)).toBe(0)
    const e = new MouseEvent('pointermove', { bubbles: true, clientX: 75, clientY: 0 })
    feel.querySelector('.art').dispatchEvent(e)
    expect(feel.style.getPropertyValue('--pc-lx')).toBe('25.0%')
    s2()
  })
  it('an ask outside a gesture (it throws) keeps nothing', () => {
    window.DeviceOrientationEvent = { requestPermission: vi.fn(() => { throw new Error('NotAllowedError') }) }
    const { root } = dom()
    const stop = ttPrint({ root })
    expect(() => document.getElementById('out').click()).not.toThrow()
    expect(ttMotionMemory.get()).toBe(null)
    stop()
  })
  it("memory false keeps nothing and asks on every page, as 1.13.0 did", async () => {
    const req = ios('denied')
    const { root } = dom()
    for (let i = 0; i < 2; i++) {
      const stop = ttPrint({ root, memory: false })
      document.getElementById('out').click()
      await flushPromises()
      stop()
    }
    expect(req).toHaveBeenCalledTimes(2)
    expect(ttMotionMemory.get()).toBe(null)
  })
  it("the host's own store: get may answer by promise; set gets the answer; the kit's memory is left alone", async () => {
    const req = ios('granted')
    const store = { get: vi.fn(() => Promise.resolve('no')), set: vi.fn() }
    const { root } = dom()
    const s1 = ttPrint({ root, memory: store })
    await flushPromises()
    document.getElementById('out').click()
    expect(req).not.toHaveBeenCalled()
    s1()
    const store2 = { get: vi.fn(() => null), set: vi.fn() }
    const s2 = ttPrint({ root, memory: store2 })
    document.getElementById('out').click()
    await flushPromises()
    expect(req).toHaveBeenCalledTimes(1)
    expect(store2.set).toHaveBeenCalledWith('yes')
    expect(ttMotionMemory.get()).toBe(null)
    s2()
  })
  it('light false, reduced motion and Android never read or write the memory', () => {
    ttMotionMemory.set('yes')
    const spyGet = vi.spyOn(ttMotionMemory, 'get')
    const spySet = vi.spyOn(ttMotionMemory, 'set')
    window.DeviceOrientationEvent = { requestPermission: vi.fn() }
    const { root } = dom()
    ttPrint({ root, light: false })() // the 1.13 line: light is on or off (1.24.0's 'finger' is not on this line)
    window.DeviceOrientationEvent = function DeviceOrientationEvent () {}
    ttPrint({ root })()
    window.matchMedia = q => ({ matches: /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} })
    window.DeviceOrientationEvent = { requestPermission: vi.fn() }
    ttPrint({ root })()
    window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })
    expect(spyGet).not.toHaveBeenCalled()
    expect(spySet).not.toHaveBeenCalled()
  })
  it('stop() keeps the answer', async () => {
    ios('denied')
    const { root } = dom()
    const stop = ttPrint({ root })
    document.getElementById('out').click()
    await flushPromises()
    stop()
    expect(ttMotionMemory.get()).toBe('no')
  })
})
