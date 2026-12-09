// @vitest-environment jsdom
/**
 * 1.21.0 (DM-031, VeryThere's Old Louisville walk): the map stays heading-up for a walker who isn't doing
 * what the route expects.
 *   (a) onRelock: after a pan the follower calls the page's Recenter once nobody has touched the map for
 *       8 s and the walker has gone 10 m. Unset, nothing changes (the 1.20.0 golden still holds).
 *   (b) real walking beats the route: 15 m of travel 60+ degrees off the route ahead, not carrying the
 *       walker along it, turns the map to the walker's own direction. Following the route round a corner
 *       never counts.
 *   (c) createMoveHeading: the walker's real direction, for a page that turns the map with the follower
 *       stopped (a stop card lowered).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FakeMap, ROUTE, fakeClock } from './scenario.js'
import { createMoveHeading, createNavFollower } from '../../nav/index.js'

const M_PER_DEG_LAT = 111320
const A = ROUTE[0]
const at = (n, e) => [A[0] + e / (M_PER_DEG_LAT * Math.cos((A[1] * Math.PI) / 180)), A[1] + n / M_PER_DEG_LAT]
const wrap = (b) => ((((b + 180) % 360) + 360) % 360) - 180
const fire = (map, ev, e = {}) => { for (const fn of map.handlers[ev] || []) fn(e) }

// A seeded wobble, so "GPS noise" is the same on every run
function wobble(seed = 7) {
  let s = seed
  return (m) => { s = (s * 16807) % 2147483647; return ((s / 2147483647) * 2 - 1) * m }
}

function setup(opts = {}) {
  const log = []
  const clock = fakeClock()
  document.body.innerHTML = ''
  const map = new FakeMap(log, { center: ROUTE[0], zoom: 18, bearing: 0 })
  const frames = []
  const state = { locked: true }
  const f = createNavFollower(map, { getRoute: () => ROUTE, isLocked: () => state.locked, trace: frames, ...opts })
  const step = (p, ms = 1000) => { f.update({ lng: p[0], lat: p[1] }); clock.run(ms) }
  const heading = () => frames.at(-1)?.want
  const dotLngLat = () => map.el.firstElementChild?.style.transform
  return { log, clock, map, frames, state, f, step, heading, dotLngLat }
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('createMoveHeading', () => {
  it('answers with the direction of 15 m of steady walking', () => {
    const m = createMoveHeading()
    let got = null
    for (let i = 0; i <= 12; i++) got = m.push(at(0, -1.4 * i), 10000 + i * 1000) // west at 1.4 m/s
    expect(got).not.toBe(null)
    expect(Math.abs(wrap(got.heading + 90))).toBeLessThan(1)
    expect(got.meters).toBeGreaterThanOrEqual(15)
  })

  it('never answers for a standstill, however long the GPS wanders', () => {
    const m = createMoveHeading()
    const w = wobble(3)
    for (let i = 0; i < 60; i++) expect(m.push(at(w(8), w(8)), 10000 + i * 1000)).toBe(null)
  })

  it('never answers for one jump, or for a pace no walker keeps', () => {
    const m = createMoveHeading()
    for (let i = 0; i < 5; i++) m.push(at(0, 0), 10000 + i * 1000)
    expect(m.push(at(20, 0), 15000)).toBe(null) // one fix 20 m away: one step
    expect(m.push(at(21, 0), 16000)).toBe(null) // 21 m in 2 s: 10 m/s
  })

  it('forgets fixes older than 45 s, and reset() forgets all', () => {
    const m = createMoveHeading()
    m.push(at(0, 0), 0)
    m.push(at(8, 0), 30000)
    expect(m.push(at(16, 0), 60000)).toBe(null) // the 0 s fix is gone; 8 m is all that's left
    expect(m.size).toBe(2)
    m.reset()
    expect(m.size).toBe(0)
  })
})

describe('navFollow (b): real walking beats the route', () => {
  it('a walker who leaves the route sideways gets the map turned to where they are going', () => {
    const { step, heading } = setup()
    for (let d = 0; d <= 50; d += 1.4) step(at(d, 0)) // north along the route
    expect(Math.abs(wrap(heading()))).toBeLessThan(2)
    // Turn west off the route, staying within 30 m of it (still "on route" to the snap)
    for (let e = 1.4; e <= 25; e += 1.4) step(at(50, -e))
    expect(Math.abs(wrap(heading() + 90))).toBeLessThan(5)
  })

  it('it shows the walker where they are, not pulled onto the route', () => {
    const { step, map, f } = setup()
    for (let d = 0; d <= 50; d += 1.4) step(at(d, 0))
    let last = null
    for (let e = 1.4; e <= 18; e += 1.4) { last = at(50, -e); step(last) } // ends about 16.8 m off: inside the 20 m snap
    expect(f.active).toBe(true)
    const pt = map.project(last)
    const [x, y] = map.el.firstElementChild.style.transform.match(/-?\d+(\.\d+)?/g).map(Number)
    expect(Math.hypot(x - pt.x, y - pt.y)).toBeLessThan(1)
  })

  it('the route takes the map back once the walker follows it again', () => {
    const { step, heading } = setup()
    for (let d = 0; d <= 50; d += 1.4) step(at(d, 0))
    for (let e = 1.4; e <= 20; e += 1.4) step(at(50, -e))
    expect(Math.abs(wrap(heading() + 90))).toBeLessThan(5)
    // walk north again on a parallel street 20 m west of the route
    for (let d = 51.4; d <= 90; d += 1.4) step(at(d, -20))
    expect(Math.abs(wrap(heading()))).toBeLessThan(5)
  })

  it('following the route round a corner never flips the map back: the turn only goes one way', () => {
    const { step, frames } = setup()
    const w = wobble(11)
    for (let d = 0; d <= 220; d += 1.4) {
      const p = d <= 150 ? at(d, w(3)) : at(150 + w(3), d - 150)
      step(p)
    }
    const hs = frames.map((fr) => fr.want)
    let max = -Infinity
    for (const h of hs) {
      max = Math.max(max, h)
      expect(h).toBeGreaterThan(max - 6) // never turns back more than GPS wobble
    }
    expect(Math.abs(wrap(hs.at(-1) - 90))).toBeLessThan(3)
  })

  it('standing still near the route never turns the map', () => {
    const { step, heading } = setup()
    const w = wobble(5)
    for (let d = 0; d <= 30; d += 1.4) step(at(d, 0))
    const before = heading()
    for (let i = 0; i < 40; i++) step(at(30 + w(6), w(6)))
    expect(Math.abs(wrap(heading() - before))).toBeLessThan(10)
  })
})

describe('navFollow (a): onRelock', () => {
  const walkOn = (step, from, n) => { for (let i = 1; i <= n; i++) step(at(from + 1.4 * i, 0)) }

  it('unset, an unlocked follower stays unlocked (1.20.0) and adds no listeners', () => {
    const { step, state, map, log } = setup()
    step(at(0, 0))
    state.locked = false
    walkOn(step, 0, 30)
    expect(state.locked).toBe(false)
    expect(log.filter((l) => /^on /.test(l))).toEqual(['on move'])
    expect(map.handlers.touchstart).toBe(undefined)
  })

  it('after a pan: called once, when 8 s have passed with no touch and the walker has gone 10 m', () => {
    const onRelock = vi.fn()
    const { step, state, map } = setup({ onRelock })
    step(at(0, 0))
    fire(map, 'movestart', { originalEvent: {} })
    state.locked = false // the page unlocks on the pan
    fire(map, 'moveend', { originalEvent: {} })
    // the first fix after the touch comes at 0 s; the eighth at 7 s and 11.2 m
    for (let i = 1; i <= 8; i++) { step(at(1.4 * i, 0)); expect(onRelock).not.toHaveBeenCalled() }
    step(at(12.6, 0)) // 8 s, 12.6 m
    expect(onRelock).toHaveBeenCalledTimes(1)
    state.locked = true // the page's Recenter locks
    walkOn(step, 12.6, 10)
    expect(onRelock).toHaveBeenCalledTimes(1)
  })

  it('each touch starts the 8 s again', () => {
    const onRelock = vi.fn()
    const { step, state, map } = setup({ onRelock })
    step(at(0, 0))
    fire(map, 'movestart', { originalEvent: {} })
    state.locked = false
    for (let i = 1; i <= 6; i++) step(at(1.4 * i, 0))
    fire(map, 'move', { originalEvent: {} }) // another drag at 6 s
    for (let i = 7; i <= 14; i++) { step(at(1.4 * i, 0)); expect(onRelock).not.toHaveBeenCalled() } // 0 to 7 s after it
    step(at(1.4 * 15, 0))
    expect(onRelock).toHaveBeenCalledTimes(1)
  })

  it('a finger resting on the map holds it; lifting it starts the 8 s', () => {
    const onRelock = vi.fn()
    const { step, state, map } = setup({ onRelock })
    step(at(0, 0))
    fire(map, 'touchstart', { originalEvent: {} })
    state.locked = false
    walkOn(step, 0, 20)
    expect(onRelock).not.toHaveBeenCalled()
    fire(map, 'touchend', { originalEvent: {} })
    walkOn(step, 28, 8) // 0 to 7 s after the lift
    expect(onRelock).not.toHaveBeenCalled()
    walkOn(step, 39.2, 1)
    expect(onRelock).toHaveBeenCalledTimes(1)
  })

  it('looking at the map while standing still: never taken back', () => {
    const onRelock = vi.fn()
    const { step, state, map } = setup({ onRelock })
    const w = wobble(9)
    step(at(20, 0))
    fire(map, 'movestart', { originalEvent: {} })
    state.locked = false
    for (let i = 0; i < 40; i++) step(at(20 + w(3), w(3)))
    expect(onRelock).not.toHaveBeenCalled()
  })

  it('unlocked by the page with no touch (a Stops left tap): counted from the first fix seen unlocked', () => {
    const onRelock = vi.fn()
    const { step, state } = setup({ onRelock })
    step(at(0, 0))
    state.locked = false
    step(at(1.4, 0)) // first fix seen unlocked: the 8 s and 10 m start here
    for (let i = 2; i <= 8; i++) { step(at(1.4 * i, 0)); expect(onRelock).not.toHaveBeenCalled() }
    step(at(1.4 * 9, 0))
    expect(onRelock).toHaveBeenCalledTimes(1)
  })

  it('the camera\'s own moves are not touches, and stop() takes the listeners off', () => {
    const onRelock = vi.fn()
    const { step, state, map, f } = setup({ onRelock })
    step(at(0, 0))
    state.locked = false
    fire(map, 'move', {}) // no originalEvent: a camera move
    for (let i = 1; i <= 9; i++) step(at(1.4 * i, 0))
    expect(onRelock).toHaveBeenCalledTimes(1)
    f.stop()
    for (const ev of ['movestart', 'move', 'moveend', 'wheel', 'touchstart', 'mousedown', 'touchend', 'touchcancel', 'mouseup']) {
      expect((map.handlers[ev] || []).length).toBe(0)
    }
  })
})
