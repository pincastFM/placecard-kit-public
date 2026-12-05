// @vitest-environment jsdom
/**
 * TtEmerge (for 1.16.0), with Web Animations stubbed or missing: the card grows out of the pin after the delay and is
 * unseen until then, lands once (landed, taps on), files back on leave() (left, gone), fades under reduced motion or
 * with no point, grows from a smaller card, and is exported.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import * as vue from '../../vue/index.js'
import TtEmerge from '../../vue/TtEmerge.vue'

const RECT = { left: 26, top: 168, width: 338, height: 634, dotX: 195, dotY: 138, desktop: false }

describe('TtEmerge', () => {
  const realAnimate = Element.prototype.animate
  const realMatch = window.matchMedia
  let calls
  afterEach(() => {
    Element.prototype.animate = realAnimate
    window.matchMedia = realMatch
    vi.restoreAllMocks()
  })
  function stubAnimate({ hang = false } = {}) {
    calls = []
    Element.prototype.animate = function (frames, opts) {
      let reject
      const finished = hang ? new Promise((_, r) => { reject = r }) : Promise.resolve()
      const a = { finished, cancel: vi.fn(() => reject?.(new Error('AbortError'))), el: this, frames, opts }
      calls.push(a)
      return a
    }
  }
  const who = (a) => a.el.className.split(' ')[0]
  const mountIt = (props = {}) => mount(TtEmerge, {
    props: { rect: RECT, ...props },
    slots: { default: '<template #default="{ rect, phase }"><i class="inside" :data-w="rect.width" :data-phase="phase" /></template>', dot: '<b>3</b>' },
    attachTo: document.body,
  })

  it('grows from the pin after the delay, unseen until then, the pin fading off it; lands once and takes taps', async () => {
    stubAnimate()
    window.matchMedia = () => ({ matches: false })
    const w = mountIt({ delay: 1180, origin: () => ({ x: 195, y: 138 }) })
    expect(w.find('.tt-em').classes()).toContain('is-waiting')
    await flushPromises()
    expect(calls.map(who)).toEqual(['tt-em-dot', 'tt-em-card'])
    const [dot, card] = calls
    expect(dot.opts).toMatchObject({ duration: 180, delay: 1240, fill: 'both' })
    expect(card.opts).toMatchObject({ duration: 560, delay: 1180, fill: 'backwards', easing: 'cubic-bezier(.2, .8, .2, 1)' })
    expect(card.frames[0]).toMatchObject({ opacity: 0, transform: 'translate(0px, -347px) scale(0.0888)' })
    expect(card.frames[2]).toMatchObject({ transform: 'none', opacity: 1 })
    expect(w.emitted('landed')).toEqual([[{ animated: true }]])
    expect(w.find('.tt-em').classes()).toContain('is-shown')
    expect(dot.cancel).toHaveBeenCalled()
    const box = w.find('.tt-em-box').attributes('style')
    expect(box).toContain('left: 26px')
    expect(box).toContain('height: 634px')
    expect(w.find('.inside').attributes('data-w')).toBe('338')
    expect(w.find('.tt-em-dot').text()).toBe('3')
    w.unmount()
  })

  it('unset origin: the box\'s own point; a buzz on landing unless buzz is false', async () => {
    stubAnimate()
    window.matchMedia = () => ({ matches: false })
    const buzz = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true })
    const a = mountIt()
    await flushPromises()
    expect(calls[1].frames[0].transform).toBe('translate(0px, -347px) scale(0.0888)')
    expect(buzz).toHaveBeenCalledWith(10)
    buzz.mockClear()
    const b = mountIt({ buzz: false })
    await flushPromises()
    expect(buzz).not.toHaveBeenCalled()
    a.unmount(); b.unmount()
  })

  it('leave() files it back into the pin, then left and gone; only from rest', async () => {
    stubAnimate()
    window.matchMedia = () => ({ matches: false })
    const w = mountIt({ origin: (k) => (k === 'leave' ? { x: 100, y: 200 } : { x: 195, y: 138 }) })
    await flushPromises()
    calls.length = 0
    const out = w.vm.leave()
    await w.vm.$nextTick()
    expect(w.find('.tt-em').classes()).toContain('is-leaving')
    expect(await out).toBe(true)
    await flushPromises()
    expect(calls.map(who)).toEqual(['tt-em-dot', 'tt-em-card'])
    expect(calls[0].opts).toMatchObject({ duration: 200, delay: 220 })
    expect(calls[1].opts).toMatchObject({ duration: 420, fill: 'forwards', easing: 'cubic-bezier(.4, 0, .2, 1)' })
    expect(calls[1].frames[2].opacity).toBe(0)
    expect(w.emitted('left')).toHaveLength(1)
    expect(w.find('.tt-em').classes()).toContain('is-gone')
    expect(await w.vm.leave()).toBe(false)
    w.unmount()
  })

  it('reduced motion, animate false or no point: a 200 ms fade in and out, nothing moves', async () => {
    stubAnimate()
    window.matchMedia = (q) => ({ matches: q.includes('reduce') })
    const w = mountIt({ origin: () => ({ x: 195, y: 138 }) })
    await flushPromises()
    await w.vm.leave()
    expect(calls).toHaveLength(2)
    for (const a of calls) {
      expect(a.opts.duration).toBe(200)
      expect(a.frames.every((f) => !('transform' in f))).toBe(true)
    }
    expect(w.emitted('landed')).toEqual([[{ animated: false }]])
    w.unmount()

    window.matchMedia = () => ({ matches: false })
    stubAnimate()
    const n = mountIt({ animate: false })
    await flushPromises()
    expect(calls.map((a) => a.opts.duration)).toEqual([200])
    const o = mountIt({ origin: () => null })
    await flushPromises()
    expect(calls.map((a) => a.opts.duration)).toEqual([200, 200])
    n.unmount(); o.unmount()
  })

  it('with no Web Animations (or the server) the card is simply there', async () => {
    Element.prototype.animate = undefined
    const w = mountIt({ delay: 1180 })
    await flushPromises()
    expect(w.emitted('landed')).toEqual([[{ animated: false }]])
    expect(await w.vm.leave()).toBe(true)
    expect(w.emitted('left')).toHaveLength(1)
    w.unmount()
  })

  it('grow() runs from a smaller card to the box at rest; not while it moves', async () => {
    stubAnimate({ hang: true })
    window.matchMedia = () => ({ matches: false })
    const w = mountIt()
    await flushPromises()
    expect(w.vm.phase).toBe('entering')
    expect(await w.vm.grow({ left: 110.5, top: 300, width: 169, height: 317 })).toBe(false)
    w.unmount()
    // the unmount cancels what runs
    expect(calls.every((a) => a.cancel.mock.calls.length > 0)).toBe(true)

    stubAnimate()
    const g = mountIt()
    await flushPromises()
    calls.length = 0
    expect(await g.vm.grow({ left: 110.5, top: 300, width: 169, height: 317 })).toBe(true)
    expect(calls[0].frames).toEqual([{ transform: 'translate(0px, -26.5px) scale(0.5)' }, { transform: 'none' }])
    expect(calls[0].opts.duration).toBe(280)
    g.unmount()
  })

  it('unset rect: the card\'s box from the window and the chrome; dy moves the box; vue exports it', async () => {
    Element.prototype.animate = undefined
    const w = mount(TtEmerge, { props: { chrome: 60, dy: 12.5 }, attachTo: document.body })
    await flushPromises()
    expect(w.vm.rect.width).toBeGreaterThan(0)
    expect(w.find('.tt-em-box').attributes('style')).toContain('translate3d(0, 12.5px, 0)')
    expect(vue.TtEmerge).toBe(TtEmerge)
    w.unmount()
  })
})
