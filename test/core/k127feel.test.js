// @vitest-environment jsdom
/**
 * Kit 1.27.0, the feel on an app's own card face:
 * 1. ttTurn swipe (default true; value or function, read when the axis is decided).
 * 2. ttTurn backSel and bodySel (defaults '.ttf-back' and '.ttf-bk-body'), used by readBack.
 * 3. ttTurn to(side, { instant: true }): instant landing with no animation or crossfade, cancelling any running
 *    turn (first half, second half), settle, reduced-motion crossfade or live swipe, and clearing any live pointer.
 * 4. ttPrint face (default '.ttf[data-feel]'), used everywhere FACE is used including 'button, ' + FACE, with
 *    two ttPrints on one page isolated from each other's faces.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ttTurn, ttPrint, ttMotionMemory } from '../../core/index.js'

let RM = false
window.matchMedia = q => ({ matches: /reduce/.test(q) && RM, media: q, addEventListener() {}, removeEventListener() {} })

const anims = []
const liveAnims = new Set()
let animClock = 0
let rafQ = []
const realST = globalThis.setTimeout

beforeEach(() => {
  RM = false
  anims.length = 0
  liveAnims.clear()
  animClock = 0
  rafQ = []
  Element.prototype.animate = function (kf, o = {}) {
    const a = {
      el: this, kf, o,
      end: animClock + (o.duration || 0),
      finished: false,
      cancelled: false,
      onfinish: null,
      cancel: vi.fn(() => {
        if (a.cancelled) return
        a.cancelled = true
        liveAnims.delete(a)
        const i = anims.indexOf(a)
        if (i >= 0) anims.splice(i, 1)
      }),
      finish: vi.fn(),
    }
    liveAnims.add(a)
    anims.push(a)
    return a
  }
  window.requestAnimationFrame = (fn) => { rafQ.push(fn); return rafQ.length }
  window.cancelAnimationFrame = () => {}
  try { localStorage.clear() } catch { /* none */ }
  ttMotionMemory.clear()
})

afterEach(() => {
  document.body.innerHTML = ''
  delete window.DeviceOrientationEvent
  vi.restoreAllMocks()
})

const frames = (n = 400) => {
  let t = 1000
  for (let i = 0; i < n && rafQ.length; i++) {
    t += 16
    rafQ.splice(0).forEach(f => f(t))
  }
}
const flush = () => new Promise(r => realST(r, 0))
const finishAnim = async (a) => {
  const i = anims.indexOf(a)
  if (i >= 0) anims.splice(i, 1)
  if (a.cancelled || a.finished) return
  a.finished = true
  if (!a.o || a.o.fill !== 'forwards') liveAnims.delete(a)
  if (a.onfinish) await a.onfinish()
}
const settle = async () => {
  for (let i = 0; i < 12; i++) {
    await Promise.resolve()
    await flush()
    if (!anims.length) return
    for (const a of anims.splice(0)) await finishAnim(a)
  }
  await flush()
}
const drainAnims = async () => {
  for (let i = 0; i < 30; i++) {
    await Promise.resolve()
    await flush()
    if (!anims.length) break
    anims.sort((a, b) => a.end - b.end)
    const a = anims.shift()
    animClock = a.end
    await finishAnim(a)
  }
  await flush()
}
const W300 = () => ({ left: 0, top: 0, right: 300, bottom: 562, width: 300, height: 562 })
const ptr = (el, type, x, y = 10, id = 1) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y })
  Object.defineProperty(e, 'pointerId', { value: id })
  el.dispatchEvent(e)
}
const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))

function cardDom(backCls = 'ttf-back', bodyCls = 'ttf-bk-body') {
  document.body.innerHTML =
    '<div id="host">' +
      '<div id="card" tabindex="0">' +
        '<div class="face-front"><span class="art">front</span><a class="lnk" href="#x">go</a></div>' +
        `<div class="${backCls}"><span class="bhead">head</span><div class="${bodyCls}"><span class="txt">story</span></div></div>` +
      '</div>' +
    '</div>'
  const host = document.getElementById('host')
  const el = document.getElementById('card')
  el.getBoundingClientRect = W300
  return { host, el }
}

describe('ttTurn swipe (1.27.0)', () => {
  it('default (swipe unset): a sideways swipe follows the thumb, captures the pointer, turns the card and swallows the click', async () => {
    const { host, el } = cardDom()
    const cap = vi.fn()
    el.setPointerCapture = cap
    const hostClick = vi.fn()
    host.addEventListener('click', hostClick)
    const change = vi.fn()
    const t = ttTurn({ el, change })

    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointermove', 130)
    expect(cap).toHaveBeenCalledWith(1)
    expect(el.classList.contains('is-drag')).toBe(true)
    expect(el.classList.contains('is-lifted')).toBe(true)
    expect(el.style.transform).toContain('rotateY(18deg)')
    expect(t.turning()).toBe(true)

    ptr(el, 'pointermove', 220)
    ptr(el, 'pointerup', 220)
    // Click right after a swipe is swallowed
    el.querySelector('.art').click()
    expect(hostClick).not.toHaveBeenCalled()
    expect(change).toHaveBeenCalledWith('back')
    await settle()
    expect(t.side()).toBe('back')
    t.stop()
  })

  it('swipe false: a sideways drag never follows, captures, drags, lifts, turns or swallows the click reaching the host', async () => {
    const { host, el } = cardDom()
    const cap = vi.fn()
    el.setPointerCapture = cap
    const hostClick = vi.fn()
    host.addEventListener('click', hostClick)
    const drag = vi.fn()
    const lift = vi.fn()
    const angle = vi.fn()
    const change = vi.fn()
    const turnstart = vi.fn()
    const t = ttTurn({ el, swipe: false, drag, lift, angle, change, turnstart })

    const art = el.querySelector('.art')
    ptr(art, 'pointerdown', 100, 20)
    ptr(art, 'pointermove', 104, 20)
    ptr(art, 'pointermove', 110, 20)
    ptr(art, 'pointermove', 240, 20)
    expect(cap).not.toHaveBeenCalled()
    expect(drag).not.toHaveBeenCalled()
    expect(lift).not.toHaveBeenCalled()
    expect(angle).not.toHaveBeenCalled()
    expect(t.turning()).toBe(false)
    expect(t.side()).toBe('front')

    ptr(art, 'pointerup', 240, 20)
    // The browser fires click right after pointerup; the host listener must receive it untouched
    const clickEv = new MouseEvent('click', { bubbles: true, cancelable: true })
    art.dispatchEvent(clickEv)
    expect(hostClick).toHaveBeenCalledTimes(1)
    expect(clickEv.defaultPrevented).toBe(false)
    expect(change).not.toHaveBeenCalled()
    expect(turnstart).not.toHaveBeenCalled()
    expect(anims).toHaveLength(0)
    expect(t.side()).toBe('front')

    // pointercancel during a swipe-false sideways drag sets no drag or settle
    ptr(art, 'pointerdown', 100, 20)
    ptr(art, 'pointermove', 150, 20)
    ptr(art, 'pointercancel', 150, 20)
    expect(drag).not.toHaveBeenCalled()
    expect(anims).toHaveLength(0)

    // Even while busy turning, a swipe-false sideways drag does not swallow the following click
    t.to('back')
    expect(t.turning()).toBe(true)
    ptr(art, 'pointerdown', 100, 20)
    ptr(art, 'pointermove', 160, 20)
    ptr(art, 'pointerup', 160, 20)
    art.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(hostClick).toHaveBeenCalledTimes(2)
    await settle()
    t.stop()
  })

  it('swipe false: tap, Enter and Space still turn; a drag of 8 px or more is not a tap', async () => {
    const { el } = cardDom()
    const t = ttTurn({ el, swipe: false })

    // Drag of exactly 8 px on pointerup (with no move) is not a tap
    ptr(el, 'pointerdown', 100, 10)
    ptr(el, 'pointerup', 108, 10)
    await settle()
    expect(t.side()).toBe('front')

    // Drag out 20 px and back to start is not a tap
    ptr(el, 'pointerdown', 100, 10)
    ptr(el, 'pointermove', 120, 10)
    ptr(el, 'pointermove', 100, 10)
    ptr(el, 'pointerup', 100, 10)
    await settle()
    expect(t.side()).toBe('front')

    // A tap (< 8 px) turns it
    ptr(el, 'pointerdown', 100, 10)
    ptr(el, 'pointerup', 104, 12)
    await settle()
    expect(t.side()).toBe('back')

    // Enter turns it
    key(el, 'Enter')
    await settle()
    expect(t.side()).toBe('front')

    // Space turns it
    key(el, ' ')
    await settle()
    expect(t.side()).toBe('back')
    t.stop()
  })

  it('swipe as a function: read when the axis is decided, so each gesture can answer differently', async () => {
    const { host, el } = cardDom()
    const cap = vi.fn()
    el.setPointerCapture = cap
    const hostClick = vi.fn()
    host.addEventListener('click', hostClick)
    let allow = false
    const ask = vi.fn(() => allow)
    const t = ttTurn({ el, swipe: ask })

    // Not read on pointerdown or moves under 8 px or vertical drags
    ptr(el, 'pointerdown', 100, 10)
    ptr(el, 'pointermove', 105, 10)
    expect(ask).not.toHaveBeenCalled()
    ptr(el, 'pointermove', 105, 40)
    ptr(el, 'pointerup', 105, 40)
    expect(ask).not.toHaveBeenCalled()

    // Gesture 1: allow = false -> read once at axis decision, host gets drag and click
    ptr(el, 'pointerdown', 100, 10)
    ptr(el, 'pointermove', 112, 10)
    ptr(el, 'pointermove', 220, 10)
    ptr(el, 'pointerup', 220, 10)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(cap).not.toHaveBeenCalled()
    el.querySelector('.art').click()
    expect(hostClick).toHaveBeenCalledTimes(1)
    expect(t.side()).toBe('front')

    // Gesture 2: allow = true -> follows, captures, turns and swallows click
    allow = true
    ptr(el, 'pointerdown', 100, 10)
    ptr(el, 'pointermove', 112, 10)
    ptr(el, 'pointermove', 220, 10)
    ptr(el, 'pointerup', 220, 10)
    expect(ask).toHaveBeenCalledTimes(2)
    expect(cap).toHaveBeenCalledTimes(1)
    el.querySelector('.art').click()
    expect(hostClick).toHaveBeenCalledTimes(1)
    await settle()
    expect(t.side()).toBe('back')
    t.stop()
  })

  it('pointercancel calls drag(false) for default hosts and leaves it out only for the swipe-false off axis', async () => {
    // Default host (nothing new passed): drag(false) is called on every pointercancel
    const d1 = cardDom()
    const drag1 = vi.fn()
    const t1 = ttTurn({ el: d1.el, drag: drag1 })

    ptr(d1.el, 'pointercancel', 100, 10)
    expect(drag1).toHaveBeenLastCalledWith(false)
    expect(drag1).toHaveBeenCalledTimes(1)

    ptr(d1.el, 'pointerdown', 100, 10)
    ptr(d1.el, 'pointercancel', 100, 10)
    expect(drag1).toHaveBeenLastCalledWith(false)
    expect(drag1).toHaveBeenCalledTimes(2)

    ptr(d1.el, 'pointerdown', 100, 10)
    ptr(d1.el, 'pointermove', 100, 40)
    ptr(d1.el, 'pointercancel', 100, 40)
    expect(drag1).toHaveBeenLastCalledWith(false)
    expect(drag1).toHaveBeenCalledTimes(3)

    ptr(d1.el, 'pointerdown', 100, 10)
    ptr(d1.el, 'pointermove', 150, 10)
    ptr(d1.el, 'pointercancel', 150, 10)
    expect(drag1.mock.calls.slice(3)).toEqual([[true], [false]])
    await drainAnims()
    expect(liveAnims.size).toBe(0)
    t1.stop()

    // swipe: false leaves drag(false) out only for the 'off' axis
    const d2 = cardDom()
    const drag2 = vi.fn()
    const t2 = ttTurn({ el: d2.el, swipe: false, drag: drag2 })

    ptr(d2.el, 'pointerdown', 100, 10)
    ptr(d2.el, 'pointermove', 150, 10)
    ptr(d2.el, 'pointercancel', 150, 10)
    expect(drag2).not.toHaveBeenCalled()

    ptr(d2.el, 'pointerdown', 100, 10)
    ptr(d2.el, 'pointermove', 100, 40)
    ptr(d2.el, 'pointercancel', 100, 40)
    expect(drag2).toHaveBeenCalledTimes(1)
    expect(drag2).toHaveBeenLastCalledWith(false)
    t2.stop()
  })
})

describe('ttTurn backSel and bodySel (1.27.0)', () => {
  it('defaults (.ttf-back and .ttf-bk-body): readBack true keeps body taps, all keeps whole back taps', async () => {
    const { el } = cardDom('ttf-back', 'ttf-bk-body')
    const t1 = ttTurn({ el, side: 'back', readBack: true })
    ptr(el.querySelector('.txt'), 'pointerdown', 100)
    ptr(el.querySelector('.txt'), 'pointerup', 100)
    await settle()
    expect(t1.side()).toBe('back')
    ptr(el.querySelector('.bhead'), 'pointerdown', 100)
    ptr(el.querySelector('.bhead'), 'pointerup', 100)
    await settle()
    expect(t1.side()).toBe('front')
    t1.stop()

    const t2 = ttTurn({ el, side: 'back', readBack: 'all' })
    ptr(el.querySelector('.bhead'), 'pointerdown', 100)
    ptr(el.querySelector('.bhead'), 'pointerup', 100)
    await settle()
    expect(t2.side()).toBe('back')
    t2.stop()
  })

  it('custom bodySel: readBack true keeps taps in bodySel and turns from outside it; swipe and keys still turn', async () => {
    const { el } = cardDom('lsc-back', 'lsc-bbody')
    const t = ttTurn({ el, side: 'back', readBack: true, bodySel: '.lsc-bbody' })

    // Tap inside custom body does not turn
    const txt = el.querySelector('.txt')
    ptr(txt, 'pointerdown', 100)
    ptr(txt, 'pointerup', 100)
    await settle()
    expect(t.side()).toBe('back')

    // Tap on back head outside bodySel turns
    const head = el.querySelector('.bhead')
    ptr(head, 'pointerdown', 100)
    ptr(head, 'pointerup', 100)
    await settle()
    expect(t.side()).toBe('front')

    // Back to back; swipe from inside bodySel still turns
    t.to('back', { instant: true })
    ptr(txt, 'pointerdown', 100)
    ptr(txt, 'pointermove', 230)
    ptr(txt, 'pointerup', 230)
    await settle()
    expect(t.side()).toBe('front')

    // Enter still turns from back
    t.to('back', { instant: true })
    key(el, 'Enter')
    await settle()
    expect(t.side()).toBe('front')
    t.stop()
  })

  it('custom backSel: readBack all keeps taps anywhere inside backSel and ignores default .ttf-back', async () => {
    const { el } = cardDom('lsc-back', 'lsc-bbody')
    const t = ttTurn({ el, side: 'back', readBack: 'all', backSel: '.lsc-back' })

    // Tap on back head inside .lsc-back does not turn
    const head = el.querySelector('.bhead')
    ptr(head, 'pointerdown', 100)
    ptr(head, 'pointerup', 100)
    await settle()
    expect(t.side()).toBe('back')

    // Tap on body inside .lsc-back does not turn
    const txt = el.querySelector('.txt')
    ptr(txt, 'pointerdown', 100)
    ptr(txt, 'pointerup', 100)
    await settle()
    expect(t.side()).toBe('back')

    // Swipe from .lsc-back still turns
    ptr(head, 'pointerdown', 100)
    ptr(head, 'pointermove', 230)
    ptr(head, 'pointerup', 230)
    await settle()
    expect(t.side()).toBe('front')
    t.stop()

    // Old default class is not protected when backSel points elsewhere
    const d2 = cardDom('ttf-back', 'ttf-bk-body')
    const t2 = ttTurn({ el: d2.el, side: 'back', readBack: 'all', backSel: '.lsc-back' })
    ptr(d2.el.querySelector('.bhead'), 'pointerdown', 100)
    ptr(d2.el.querySelector('.bhead'), 'pointerup', 100)
    await settle()
    expect(t2.side()).toBe('front')
    t2.stop()
  })
})

describe('ttTurn to(side, { instant: true }) (1.27.0)', () => {
  it('at rest: switches immediately with no animation, in reduced motion too; no-op when already at rest on that side', async () => {
    const { el } = cardDom()
    const change = vi.fn()
    const turnstart = vi.fn()
    const touch = vi.fn()
    const show = vi.fn(s => el.setAttribute('data-side', s))
    const t = ttTurn({ el, change, turnstart, touch, show })

    // Already at rest on front: does nothing
    t.to('front', { instant: true })
    expect(show).not.toHaveBeenCalled()
    expect(touch).not.toHaveBeenCalled()
    expect(change).not.toHaveBeenCalled()
    expect(turnstart).not.toHaveBeenCalled()
    expect(anims).toHaveLength(0)

    // Switch instantly to back
    t.to('back', { instant: true })
    expect(t.side()).toBe('back')
    expect(el.getAttribute('data-side')).toBe('back')
    expect(t.turning()).toBe(false)
    expect(anims).toHaveLength(0)
    expect(change).not.toHaveBeenCalled()
    expect(turnstart).not.toHaveBeenCalled()
    expect(touch).toHaveBeenCalledTimes(1)

    // Reduced motion: still instant, no crossfade and no data-fading
    RM = true
    t.to('front', { instant: true })
    expect(t.side()).toBe('front')
    expect(el.hasAttribute('data-fading')).toBe(false)
    expect(anims).toHaveLength(0)
    expect(t.turning()).toBe(false)

    // to(side) without the option still animates (crossfades in reduced motion, two halves otherwise)
    RM = false
    t.to('back')
    expect(t.turning()).toBe(true)
    expect(anims).toHaveLength(1)
    await settle()
    expect(t.side()).toBe('back')
    expect(t.turning()).toBe(false)
    t.stop()
  })

  it('during a turn first half: cancels a1, neutralizes a1.onfinish (even if invoked later), and turns normally after', async () => {
    const { el } = cardDom()
    const change = vi.fn()
    const turnstart = vi.fn()
    const t = ttTurn({ el, change, turnstart })

    t.to('back')
    expect(anims).toHaveLength(1)
    const a1 = anims[0]
    const savedOnFinish = a1.onfinish
    expect(el.classList.contains('is-lifted')).toBe(true)
    expect(t.turning()).toBe(true)

    t.to('front', { instant: true })
    expect(a1.cancel).toHaveBeenCalled()
    expect(a1.onfinish).toBe(null)
    expect(t.side()).toBe('front')
    expect(t.turning()).toBe(false)
    expect(el.classList.contains('is-lifted')).toBe(false)
    expect(el.style.transform).toBe('')
    expect(change).not.toHaveBeenCalled()
    expect(turnstart).not.toHaveBeenCalled()

    // Even if the browser or caller invokes the saved first-half onfinish afterwards, nothing changes
    anims.length = 0
    await savedOnFinish()
    await flush()
    expect(anims).toHaveLength(0)
    expect(t.side()).toBe('front')
    expect(t.turning()).toBe(false)
    expect(el.classList.contains('is-lifted')).toBe(false)

    // Normal turn afterwards works
    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointerup', 100)
    expect(anims).toHaveLength(1)
    await settle()
    expect(t.side()).toBe('back')
    expect(t.turning()).toBe(false)
    t.stop()
  })

  it('during first half await tick(): instant landing stops the pending second half from ever starting', async () => {
    const { el } = cardDom()
    let releaseTick
    const tick = () => new Promise(r => { releaseTick = r })
    const t = ttTurn({ el, tick })

    t.to('back')
    const a1 = anims.shift()
    const p = a1.onfinish()
    expect(t.side()).toBe('back')
    t.to('front', { instant: true })
    expect(t.side()).toBe('front')
    expect(t.turning()).toBe(false)

    releaseTick()
    await p
    expect(anims).toHaveLength(0)
    expect(t.side()).toBe('front')
    expect(t.turning()).toBe(false)
    t.stop()
  })

  it('during a turn second half: cancels a2, neutralizes a2.onfinish and focus, and turns normally after', async () => {
    const { el } = cardDom()
    const focus = vi.fn()
    const t = ttTurn({ el, keyFocus: true, focus })

    key(el, 'Enter')
    const a1 = anims.shift()
    await a1.onfinish()
    expect(anims).toHaveLength(1)
    const a2 = anims[0]
    const savedA2 = a2.onfinish
    expect(t.side()).toBe('back')
    expect(t.turning()).toBe(true)

    t.to('front', { instant: true })
    expect(a2.cancel).toHaveBeenCalled()
    expect(a2.onfinish).toBe(null)
    expect(t.side()).toBe('front')
    expect(t.turning()).toBe(false)
    expect(el.classList.contains('is-lifted')).toBe(false)

    savedA2()
    await flush()
    expect(focus).not.toHaveBeenCalled()
    expect(t.side()).toBe('front')

    // Normal turn afterwards
    anims.length = 0
    t.to('back')
    await settle()
    expect(t.side()).toBe('back')
    t.stop()
  })

  it('during a settle: cancels settle animation, lands cleanly, and turns normally after', async () => {
    const { el } = cardDom()
    const t = ttTurn({ el })

    // Short swipe under threshold triggers settle
    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointermove', 120)
    ptr(el, 'pointerup', 120)
    expect(anims).toHaveLength(1)
    const settleAnim = anims[0]
    const saved = settleAnim.onfinish
    expect(t.turning()).toBe(true)
    expect(el.classList.contains('is-lifted')).toBe(true)

    t.to('back', { instant: true })
    expect(settleAnim.cancel).toHaveBeenCalled()
    expect(t.side()).toBe('back')
    expect(t.turning()).toBe(false)
    expect(el.classList.contains('is-lifted')).toBe(false)
    expect(el.classList.contains('is-drag')).toBe(false)
    expect(el.style.transform).toBe('')

    saved()
    await flush()
    expect(t.side()).toBe('back')
    expect(t.turning()).toBe(false)

    // Normal turn afterwards
    anims.length = 0
    t.flip()
    await settle()
    expect(t.side()).toBe('front')
    t.stop()
  })

  it('during a reduced-motion crossfade: cancels out and in animations, clears data-fading, and turns normally after', async () => {
    const { el } = cardDom()
    const t = ttTurn({ el, reduced: () => true })

    t.to('back')
    await flush()
    expect(el.getAttribute('data-fading')).toBe('front')
    expect(anims).toHaveLength(2)
    const [outAnim, inAnim] = anims
    const savedIn = inAnim.onfinish

    t.to('front', { instant: true })
    expect(outAnim.cancel).toHaveBeenCalled()
    expect(inAnim.cancel).toHaveBeenCalled()
    expect(el.hasAttribute('data-fading')).toBe(false)
    expect(t.side()).toBe('front')
    expect(t.turning()).toBe(false)

    savedIn()
    await flush()
    expect(t.side()).toBe('front')
    expect(el.hasAttribute('data-fading')).toBe(false)

    // Normal reduced-motion turn afterwards
    anims.length = 0
    t.to('back')
    await settle()
    expect(t.side()).toBe('back')
    expect(el.hasAttribute('data-fading')).toBe(false)
    t.stop()
  })

  it('during a live swipe: cancels drag/lift/angle, releases pointer, swallows release click, leaves non-drag click alone, and turns normally after', async () => {
    const { host, el } = cardDom()
    const rel = vi.fn()
    el.releasePointerCapture = rel
    const hostClick = vi.fn()
    const linkClick = vi.fn()
    const lnk = el.querySelector('.lnk')
    host.addEventListener('click', hostClick)
    lnk.addEventListener('click', linkClick)
    const change = vi.fn()
    const turnstart = vi.fn()
    const t = ttTurn({ el, change, turnstart })

    // Drag past 90 degrees so cur has already flipped to back mid-swipe
    ptr(lnk, 'pointerdown', 100)
    ptr(lnk, 'pointermove', 280)
    expect(t.side()).toBe('back')
    expect(t.turning()).toBe(true)
    expect(el.classList.contains('is-drag')).toBe(true)
    expect(el.classList.contains('is-lifted')).toBe(true)
    expect(el.style.transform).toContain('rotateY(-72deg)')

    // Land instantly on front while pointer is still down
    t.to('front', { instant: true })
    expect(rel).toHaveBeenCalledWith(1)
    expect(t.side()).toBe('front')
    expect(t.turning()).toBe(false)
    expect(el.classList.contains('is-drag')).toBe(false)
    expect(el.classList.contains('is-lifted')).toBe(false)
    expect(el.style.transform).toBe('')
    expect(change).not.toHaveBeenCalled()
    expect(turnstart).not.toHaveBeenCalled()

    // Further move and release of that spent swipe do not turn, and swallow the click that follows
    ptr(lnk, 'pointermove', 290)
    ptr(lnk, 'pointerup', 290)
    const swipeClick = new MouseEvent('click', { bubbles: true, cancelable: true })
    lnk.dispatchEvent(swipeClick)
    expect(linkClick).not.toHaveBeenCalled()
    expect(hostClick).not.toHaveBeenCalled()
    expect(swipeClick.defaultPrevented).toBe(true)
    expect(anims).toHaveLength(0)
    expect(t.side()).toBe('front')
    expect(t.turning()).toBe(false)
    expect(change).not.toHaveBeenCalled()
    await flush()

    // Pointer down (not yet a drag) when instant lands: no turn on release, and its click reaches link and host untouched
    ptr(lnk, 'pointerdown', 100)
    t.to('back', { instant: true })
    expect(t.side()).toBe('back')
    ptr(lnk, 'pointerup', 100)
    const pressClick = new MouseEvent('click', { bubbles: true, cancelable: true })
    lnk.dispatchEvent(pressClick)
    expect(linkClick).toHaveBeenCalledTimes(1)
    expect(hostClick).toHaveBeenCalledTimes(1)
    expect(pressClick.defaultPrevented).toBe(false)
    expect(anims).toHaveLength(0)
    expect(t.side()).toBe('back')

    // Normal turn afterwards
    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointerup', 100)
    await settle()
    expect(t.side()).toBe('front')
    expect(liveAnims.size).toBe(0)
    t.stop()
  })

  it('overlapping turns keep every live animation tracked even after one turn calls done(), so instant cancels all', async () => {
    // Case A: short pull (30 px) + Enter + release: Enter cleared ang, so release's settle calls done() synchronously while enterA1 is still live
    const { el } = cardDom()
    const t = ttTurn({ el })

    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointermove', 130)
    key(el, 'Enter')
    const enterA1 = anims[0]
    const savedA1 = enterA1.onfinish
    ptr(el, 'pointerup', 130)
    expect(liveAnims.has(enterA1)).toBe(true)

    // Instant landing must still cancel enterA1 (proving done() did not empty running)
    t.to('front', { instant: true })
    expect(enterA1.cancel).toHaveBeenCalled()
    expect(liveAnims.size).toBe(0)
    expect(t.side()).toBe('front')
    expect(t.turning()).toBe(false)
    expect(el.classList.contains('is-lifted')).toBe(false)
    expect(el.classList.contains('is-drag')).toBe(false)

    // Stale callback and queued tick from done() must do nothing
    await savedA1()
    await drainAnims()
    expect(liveAnims.size).toBe(0)
    expect(t.side()).toBe('front')

    // Case B: swipe + Enter + move + release: both enterA1 (230 ms, fill: forwards) and settle (80 ms) run; settle finishes first and calls done() while enterA1 stays live
    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointermove', 130)
    key(el, 'Enter')
    const bA1 = anims[0]
    ptr(el, 'pointermove', 140)
    ptr(el, 'pointerup', 140)
    expect(anims).toHaveLength(2)
    expect(liveAnims.size).toBe(2)
    const settleAnim = anims.find(a => a !== bA1)
    await finishAnim(settleAnim)
    expect(liveAnims.has(bA1)).toBe(true)

    t.to('front', { instant: true })
    expect(bA1.cancel).toHaveBeenCalled()
    expect(liveAnims.size).toBe(0)
    expect(t.side()).toBe('front')
    expect(t.turning()).toBe(false)

    // Case C: long pull (150 px) + Enter + release: instant cancels both filled a1 animations at once
    ptr(el, 'pointerdown', 100)
    ptr(el, 'pointermove', 250)
    key(el, 'Enter')
    ptr(el, 'pointerup', 250)
    expect(liveAnims.size).toBe(2)
    t.to('front', { instant: true })
    expect(liveAnims.size).toBe(0)
    expect(t.side()).toBe('front')
    expect(t.turning()).toBe(false)
    t.stop()
  })
})

describe('ttTurn overlapping turns match 2e06488 (1.27.0)', () => {
  // Expected hook sequences recorded directly from a run of 2e06488's core/turn.js under the same real-list animation clock
  const CASES = [
    {
      name: 'swipe + Enter + release, short pull (30 px), normal motion',
      trigger: 'enter', dx: 30, rm: false, tickBeforeRelease: false,
      expected: [
        ['drag', true], ['lift', true], ['turnstart', 'back'], ['change', 'back'], ['lift', true],
        ['drag', false], ['lift', true], ['lift', false], ['lift', true],
        ['show', 'back'], ['show', 'back'], ['lift', false], ['lift', false],
      ],
    },
    {
      name: 'swipe + Enter + release, short pull (30 px), reduced motion',
      trigger: 'enter', dx: 30, rm: true, tickBeforeRelease: false,
      expected: [
        ['drag', true], ['turnstart', 'back'], ['change', 'back'], ['fading', 'front'], ['show', 'back'],
        ['drag', false], ['fading', null], ['lift', false],
      ],
    },
    {
      name: 'swipe + Enter + release, long pull (150 px), normal motion',
      trigger: 'enter', dx: 150, rm: false, tickBeforeRelease: false,
      expected: [
        ['drag', true], ['lift', true], ['turnstart', 'back'], ['change', 'back'], ['lift', true],
        ['drag', false], ['turnstart', 'back'], ['change', 'back'], ['lift', true],
        ['show', 'back'], ['show', 'back'], ['lift', false], ['lift', false],
      ],
    },
    {
      name: 'swipe + Enter + release, long pull (150 px), reduced motion (immediate release)',
      trigger: 'enter', dx: 150, rm: true, tickBeforeRelease: false,
      expected: [
        ['drag', true], ['turnstart', 'back'], ['change', 'back'], ['fading', 'front'], ['show', 'back'],
        ['drag', false], ['turnstart', 'back'], ['change', 'back'], ['lift', false], ['fading', null], ['lift', false],
      ],
    },
    {
      name: 'swipe + Enter + release, long pull (150 px), reduced motion (after crossfade starts)',
      trigger: 'enter', dx: 150, rm: true, tickBeforeRelease: true,
      expected: [
        ['drag', true], ['turnstart', 'back'], ['change', 'back'], ['fading', 'front'], ['show', 'back'],
        ['drag', false], ['turnstart', 'back'], ['change', 'back'], ['lift', false], ['fading', null], ['lift', false],
      ],
    },
    {
      name: 'swipe + to() + release, short pull (30 px), normal motion',
      trigger: 'to', dx: 30, rm: false, tickBeforeRelease: false,
      expected: [
        ['drag', true], ['lift', true], ['lift', true],
        ['drag', false], ['lift', true], ['lift', false], ['lift', true],
        ['show', 'back'], ['show', 'back'], ['lift', false], ['lift', false],
      ],
    },
    {
      name: 'swipe + to() + release, short pull (30 px), reduced motion',
      trigger: 'to', dx: 30, rm: true, tickBeforeRelease: false,
      expected: [
        ['drag', true], ['fading', 'front'], ['show', 'back'],
        ['drag', false], ['fading', null], ['lift', false],
      ],
    },
    {
      name: 'swipe + to() + release, long pull (150 px), normal motion',
      trigger: 'to', dx: 150, rm: false, tickBeforeRelease: false,
      expected: [
        ['drag', true], ['lift', true], ['lift', true],
        ['drag', false], ['turnstart', 'back'], ['change', 'back'], ['lift', true],
        ['show', 'back'], ['show', 'back'], ['lift', false], ['lift', false],
      ],
    },
    {
      name: 'swipe + to() + release, long pull (150 px), reduced motion (immediate release)',
      trigger: 'to', dx: 150, rm: true, tickBeforeRelease: false,
      expected: [
        ['drag', true], ['fading', 'front'], ['show', 'back'],
        ['drag', false], ['turnstart', 'back'], ['change', 'back'], ['lift', false], ['fading', null], ['lift', false],
      ],
    },
    {
      name: 'swipe + to() + release, long pull (150 px), reduced motion (after crossfade starts)',
      trigger: 'to', dx: 150, rm: true, tickBeforeRelease: true,
      expected: [
        ['drag', true], ['fading', 'front'], ['show', 'back'],
        ['drag', false], ['turnstart', 'back'], ['change', 'back'], ['lift', false], ['fading', null], ['lift', false],
      ],
    },
  ]

  for (const c of CASES) {
    it(c.name, async () => {
      RM = c.rm
      const { el } = cardDom()
      const log = []
      const t = ttTurn({
        el,
        change: s => log.push(['change', s]),
        turnstart: p => log.push(['turnstart', p.to]),
        lift: on => { el.classList.toggle('is-lifted', on); log.push(['lift', on]) },
        drag: on => { el.classList.toggle('is-drag', on); log.push(['drag', on]) },
        fading: s => { if (s) el.setAttribute('data-fading', s); else el.removeAttribute('data-fading'); log.push(['fading', s]) },
        show: s => { el.setAttribute('data-side', s); log.push(['show', s]) },
      })

      ptr(el, 'pointerdown', 100)
      ptr(el, 'pointermove', 100 + c.dx)
      if (c.trigger === 'enter') key(el, 'Enter')
      else t.to('back')
      if (c.tickBeforeRelease) { await Promise.resolve(); await flush() }
      ptr(el, 'pointerup', 100 + c.dx)

      await drainAnims()

      expect(liveAnims.size).toBe(0)
      expect(el.hasAttribute('data-fading')).toBe(false)
      expect(el.classList.contains('is-lifted')).toBe(false)
      expect(el.classList.contains('is-drag')).toBe(false)
      expect(t.turning()).toBe(false)
      expect(t.side()).toBe('back')
      expect(log).toEqual(c.expected)
      t.stop()
    })
  }
})

describe('ttPrint face (1.27.0)', () => {
  it('custom face: lights and leans direct child of card, skips nested non-direct child, and matches iOS button+face lookup', async () => {
    document.body.innerHTML =
      '<div id="root">' +
        '<div class="lsc-card" id="h1"><div class="lsc-frame" id="f1"><span class="art">a</span></div></div>' +
        '<div class="lsc-card" id="h2"><div class="wrap"><div class="lsc-frame" id="f2"><span class="art">b</span></div></div></div>' +
        '<div class="tt-st-card" id="h3"><div class="ttf ttf-front" data-feel="" id="f3"><span class="art">c</span></div></div>' +
      '</div>'
    const root = document.getElementById('root')
    const f1 = document.getElementById('f1')
    const f2 = document.getElementById('f2')
    const f3 = document.getElementById('f3')
    for (const f of [f1, f2, f3]) f.getBoundingClientRect = W300

    const req = vi.fn(() => Promise.resolve('granted'))
    window.DeviceOrientationEvent = { requestPermission: req }

    const stop = ttPrint({ root, card: '.lsc-card', face: '.lsc-frame', memory: false })

    // Light hits .lsc-frame, ignores .ttf[data-feel]
    ptr(f1.querySelector('.art'), 'pointermove', 150, 0)
    expect(f1.style.getPropertyValue('--pc-lx')).toBe('50.0%')
    ptr(f3.querySelector('.art'), 'pointermove', 150, 0)
    expect(f3.style.getPropertyValue('--pc-lx')).toBe('')

    // Press leans direct-child .lsc-frame under .lsc-card
    ptr(f1.querySelector('.art'), 'pointerdown', 280, 20)
    expect(document.getElementById('h1').hasAttribute('data-tt-held')).toBe(true)
    frames(30)
    expect(f1.style.rotate).toMatch(/deg$/)
    ptr(f1.querySelector('.art'), 'pointerup', 280, 20)
    frames()

    // Non-direct child .lsc-frame under .lsc-card is not leaned
    ptr(f2.querySelector('.art'), 'pointerdown', 280, 20)
    expect(document.getElementById('h2').hasAttribute('data-tt-held')).toBe(false)
    ptr(f2.querySelector('.art'), 'pointerup', 280, 20)

    // iOS permission click: old .ttf[data-feel] selector does not trigger; custom .lsc-frame does
    f3.querySelector('.art').click()
    expect(req).not.toHaveBeenCalled()
    f1.querySelector('.art').click()
    expect(req).toHaveBeenCalledTimes(1)

    stop()
    expect(f1.style.getPropertyValue('--pc-lx')).toBe('')
    expect(f1.style.rotate || '').toBe('')
  })

  it('default (face unset): lights and leans .ttf[data-feel] as before and ignores custom faces', () => {
    document.body.innerHTML =
      '<div id="root">' +
        '<div class="tt-st-card" id="h1"><div class="ttf ttf-front" data-feel="" id="kit"><span class="art">a</span></div></div>' +
        '<div class="tt-st-card" id="h2"><div class="lsc-frame" id="own"><span class="art">b</span></div></div>' +
      '</div>'
    const root = document.getElementById('root')
    const kit = document.getElementById('kit')
    const own = document.getElementById('own')
    kit.getBoundingClientRect = W300
    own.getBoundingClientRect = W300

    const stop = ttPrint({ root })
    ptr(kit.querySelector('.art'), 'pointermove', 75, 0)
    ptr(own.querySelector('.art'), 'pointermove', 75, 0)
    expect(kit.style.getPropertyValue('--pc-lx')).toBe('25.0%')
    expect(own.style.getPropertyValue('--pc-lx')).toBe('')
    ptr(own.querySelector('.art'), 'pointerdown', 280, 20)
    expect(document.getElementById('h2').hasAttribute('data-tt-held')).toBe(false)
    ptr(kit.querySelector('.art'), 'pointerdown', 280, 20)
    expect(document.getElementById('h1').hasAttribute('data-tt-held')).toBe(true)
    stop()
  })

  it('two ttPrints on one page with different face selectors never touch each other\'s faces', () => {
    document.body.innerHTML =
      '<div id="page">' +
        '<div class="tt-st-card" id="ha"><div class="face-a" id="fa"><span class="art">a</span></div></div>' +
        '<div class="tt-st-card" id="hb"><div class="face-b" id="fb"><span class="art">b</span></div></div>' +
      '</div>'
    const page = document.getElementById('page')
    const fa = document.getElementById('fa')
    const fb = document.getElementById('fb')
    fa.getBoundingClientRect = W300
    fb.getBoundingClientRect = W300

    const req = vi.fn(() => Promise.resolve('granted'))
    window.DeviceOrientationEvent = { requestPermission: req }

    const stopA = ttPrint({ root: page, face: '.face-a', memory: false })
    const stopB = ttPrint({ root: page, face: '.face-b', memory: false })

    // Move over A lights A only; move over B lights B only
    ptr(fa.querySelector('.art'), 'pointermove', 60, 0)
    expect(fa.style.getPropertyValue('--pc-lx')).toBe('20.0%')
    expect(fb.style.getPropertyValue('--pc-lx')).toBe('')
    ptr(fb.querySelector('.art'), 'pointermove', 240, 0)
    expect(fb.style.getPropertyValue('--pc-lx')).toBe('80.0%')
    expect(fa.style.getPropertyValue('--pc-lx')).toBe('20.0%')

    // Even sharing the default card selector, pressing A leans A only and pressing B leans B only
    ptr(fa.querySelector('.art'), 'pointerdown', 280, 20, 1)
    expect(document.getElementById('ha').hasAttribute('data-tt-held')).toBe(true)
    expect(document.getElementById('hb').hasAttribute('data-tt-held')).toBe(false)
    ptr(fb.querySelector('.art'), 'pointerdown', 20, 500, 2)
    frames(30)
    expect(document.getElementById('hb').hasAttribute('data-tt-held')).toBe(true)
    expect(fa.style.rotate).toMatch(/deg$/)
    expect(fb.style.rotate).toMatch(/deg$/)

    // Clicking A triggers only A's iOS permission ask; clicking B triggers B's
    fa.querySelector('.art').click()
    expect(req).toHaveBeenCalledTimes(1)
    fb.querySelector('.art').click()
    expect(req).toHaveBeenCalledTimes(2)

    // Stopping A clears A's light and lean without touching B's light or lean
    const bRotate = fb.style.rotate
    stopA()
    expect(fa.style.getPropertyValue('--pc-lx')).toBe('')
    expect(fa.style.rotate || '').toBe('')
    expect(document.getElementById('ha').hasAttribute('data-tt-held')).toBe(false)
    expect(fb.style.getPropertyValue('--pc-lx')).toBe('80.0%')
    expect(fb.style.rotate).toBe(bRotate)
    expect(document.getElementById('hb').hasAttribute('data-tt-held')).toBe(true)

    stopB()
    expect(fb.style.getPropertyValue('--pc-lx')).toBe('')
    expect(fb.style.rotate || '').toBe('')
  })
})
