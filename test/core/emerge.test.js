/**
 * The emergence's pure part (for 1.16.0): the card's box over the map at phone and laptop sizes, always 8:15, the point
 * the stop goes to, the disc, the frames, the grow, the lengths and the exports.
 */
import { describe, expect, it } from 'vitest'
import {
  TT_EMERGE_DISC, TT_EMERGE_EASE, TT_EMERGE_MS, TT_EMERGE_WIDE, ttCardRect, ttDiscFrom, ttEmergeDelay, ttEmergeFrames,
  ttEmergeOrigin, ttEmergeRadius, ttGrowFrom,
} from '../../core/emerge.js'
import * as core from '../../core/index.js'

const ratio = (r) => Math.abs(r.height - (r.width * 15) / 8)

describe('ttCardRect', () => {
  it('a phone: the card at the foot, 8:15, the stop in the strip of map above it', () => {
    const r = ttCardRect(390, 844, { top: 47, bottom: 34 })
    expect(r).toEqual({ left: 26, top: 168, width: 338, height: 634, dotX: 195, dotY: 138, desktop: false })
    // 8 px over the safe foot, 60 px of map at least under the chrome
    expect(r.top + r.height).toBe(844 - 8 - 34)
    expect(r.top - (60 + 47)).toBeGreaterThanOrEqual(60)
  })
  it('a small phone and a wide one keep 8:15 and at most 420 wide', () => {
    expect(ttCardRect(320, 568).width).toBe(234)
    for (const [w, h] of [[320, 568], [375, 667], [390, 844], [430, 932], [760, 1024]]) {
      const r = ttCardRect(w, h)
      expect(ratio(r)).toBeLessThanOrEqual(0.5)
      expect(r.width).toBeLessThanOrEqual(Math.min(w - 16, 420))
      expect(r.desktop).toBe(false)
    }
  })
  it("a taller chrome leaves the strip as tall and makes the card smaller", () => {
    const a = ttCardRect(390, 844, { chrome: 60 })
    const b = ttCardRect(390, 844, { chrome: 120 })
    expect(b.width).toBeLessThan(a.width)
    expect(b.top - 120).toBeGreaterThanOrEqual(60)
    expect(b.dotY).toBe(Math.round((120 + b.top) / 2))
  })
  it('a laptop: 420 wide, centered, 24 px off the bottom, the stop left of it', () => {
    const r = ttCardRect(1440, 900)
    expect(r.width).toBe(420)
    expect(ratio(r)).toBeLessThanOrEqual(0.5)
    expect(r.left).toBe(510)
    expect(r.top + r.height).toBe(900 - 24)
    expect([r.dotX, r.dotY, r.desktop]).toEqual([255, 405, true])
    expect(TT_EMERGE_WIDE).toBe(761)
  })
  it('a phone on its side: the card fits the height, 8 px from the top', () => {
    const r = ttCardRect(844, 390)
    expect(r.height).toBeLessThanOrEqual(390 - 32)
    expect(r.top).toBe(8)
    expect(ratio(r)).toBeLessThanOrEqual(0.5)
  })
  it('reads bad numbers as 0 and the chrome as 60', () => {
    expect(ttCardRect(390, 844, { top: 'x', bottom: null, chrome: 'y' })).toEqual(ttCardRect(390, 844))
  })
})

describe('the disc, the frames and the grow', () => {
  const rect = { left: 26, top: 168, width: 338, height: 634 }
  it('the disc sits on the point, 30 px across, cut from the card\'s middle', () => {
    const d = ttDiscFrom(rect, { x: 195, y: 138 })
    expect(d.transform).toBe('translate(0px, -347px) scale(0.0888)')
    expect(d.clipPath).toBe('inset(148px 0 round 169px)')
    expect(ttDiscFrom(rect, { x: 195, y: 138 }, { dy: 10 }).transform).toBe('translate(0px, -357px) scale(0.0888)')
    expect(TT_EMERGE_DISC).toBe(30)
  })
  it('enter runs disc to rest, seen by a sixth; leave runs back, seen to four fifths; no point is a fade', () => {
    const p = { x: 195, y: 138 }
    const e = ttEmergeFrames('enter', rect, p)
    expect(e[0]).toMatchObject({ opacity: 0, clipPath: 'inset(148px 0 round 169px)' })
    expect(e[1]).toEqual({ opacity: 1, offset: 0.16 })
    expect(e[2]).toEqual({ transform: 'none', clipPath: 'inset(0 round 16px)', opacity: 1 })
    const l = ttEmergeFrames('leave', rect, p, { radius: 18 })
    expect(l[0].clipPath).toBe('inset(0 round 18px)')
    expect(l[1]).toEqual({ opacity: 1, offset: 0.8 })
    expect(l[2].opacity).toBe(0)
    expect(ttEmergeFrames('enter', rect, null)).toEqual([{ opacity: 0 }, { opacity: 1 }])
    expect(ttEmergeFrames('leave', rect, null)).toEqual([{ opacity: 1 }, { opacity: 0 }])
    expect(ttEmergeRadius({ width: 420 })).toBe(20)
    expect(ttEmergeRadius({ width: 420 }, 0)).toBe(0)
  })
  it('a point off the screen is held 40 px past its edge; a missing one is null', () => {
    expect(ttEmergeOrigin({ x: -500, y: 2000 }, 390, 844)).toEqual({ x: -40, y: 884 })
    expect(ttEmergeOrigin({ x: 10, y: 20 }, 390, 844)).toEqual({ x: 10, y: 20 })
    expect(ttEmergeOrigin(null, 390, 844)).toBe(null)
    expect(ttEmergeOrigin({ x: 'a', y: 1 }, 390, 844)).toBe(null)
  })
  it('the grow puts the box over the smaller card, scaled by width', () => {
    const from = { left: 110.5, top: 300, width: 169, height: 317 }
    expect(ttGrowFrom(from, rect)).toBe('translate(0px, -26.5px) scale(0.5)')
    expect(ttGrowFrom({ width: 0 }, rect)).toBe(null)
  })
})

describe('the lengths and the exports', () => {
  it('camera, gap and bloom as the walk has them; reduced motion waits for nothing', () => {
    expect(TT_EMERGE_MS).toMatchObject({ camera: 1100, gap: 80, enter: 560, leave: 420, fade: 200, grow: 280 })
    expect(ttEmergeDelay(false)).toBe(1180)
    expect(ttEmergeDelay(true)).toBe(0)
    expect(TT_EMERGE_EASE.enter).toBe('cubic-bezier(.2, .8, .2, 1)')
    expect(Object.isFrozen(TT_EMERGE_MS) && Object.isFrozen(TT_EMERGE_EASE)).toBe(true)
  })
  it('core exports the emergence', () => {
    for (const k of ['TT_EMERGE_MS', 'TT_EMERGE_EASE', 'TT_EMERGE_DISC', 'TT_EMERGE_WIDE', 'ttCardRect', 'ttDiscFrom',
      'ttEmergeOrigin', 'ttEmergeRadius', 'ttEmergeFrames', 'ttGrowFrom', 'ttEmergeDelay']) expect(core[k]).toBeDefined()
  })
})
