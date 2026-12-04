/**
 * Landing (1.15.0): linger and tap, Treehopper's (lib/cards/arrival.ts at 3e922ad) made the kit's default for every app.
 *
 * Proofs:
 * - Treehopper's own tests (tests/arrival-land.test.ts at 3e922ad), ported: the kit's default rule on Treehopper's
 *   8 m reach gives Treehopper's bands, clocks and dues, number for number, and a park tree's 15 m reach moves them out
 * - parity with Treehopper's code at 2f6a6aa (live; lib/cards/arrival.ts as at 3e922ad), read with git show into
 *   .pinned/: landBand, bandClock and bandDue against the kit's on a grid. Without the repo (CI) those tests skip
 * - landStep walks: lingering, a wobble across the edge, a stale reading, an early tap that waits, a tap with no clock
 * - Placecard's numbers (PC_LAND on placecardRule) and the server's checkLanded
 * - nothing that was there moves: checkArrival, holdArrival and arrivalStep ignore `land` (arrival.test.ts and its
 *   goldens still pass), and a rule with `land: false` lands nowhere
 */
import { describe, expect, it } from 'vitest'
import {
  ARRIVAL_LAND, PC_LAND, arrivalRuleErrors, arrivalStep, checkArrival, checkLanded, holdArrival, holdLanded, landBand,
  landClock, landDue, landFresh, landStep, placecardRule,
} from '../index'
import type { ArrivalRule, LandKind, LandState } from '../index'
import { TREEHOPPER as TH_PIN, hasPin, pinFiles } from '../../planner/test/pinned'
import type { Pin } from '../../planner/test/pinned'

const T0 = 1_700_000_000_000

// Treehopper's rule as the kit holds it (arrival.test.ts), and with a park tree's own 15 m reach
const TREEHOPPER: ArrivalRule = { reachM: 8, accuracy: { kind: 'require', maxM: 15 }, holdM: 15 }
const PARK_TREE: ArrivalRule = { ...TREEHOPPER, reachM: 15 }

describe("the kit's default is Treehopper's THQA 33, number for number", () => {
  it('ARRIVAL_LAND: linger 7 m past the reach for 15 s, tap 17 m for 5 s, slack 5 m, hold 7 m past', () => {
    expect(ARRIVAL_LAND).toEqual({ linger: { padM: 7, s: 15 }, tap: { padM: 17, s: 5 }, slackM: 5, holdPastM: 7 })
    expect(Object.isFrozen(ARRIVAL_LAND) && Object.isFrozen(ARRIVAL_LAND.linger)).toBe(true)
  })

  it("linger: Almost there (15 m) for 15 s, kept to 20 m, held to 27 m; tap: 25 m for 5 s, kept to 30 m, held to 37 m", () => {
    expect(landBand(TREEHOPPER, 'linger')).toEqual({ kind: 'linger', inM: 15, keepM: 20, s: 15, holdM: 27 })
    expect(landBand(TREEHOPPER, 'tap')).toEqual({ kind: 'tap', inM: 25, keepM: 30, s: 5, holdM: 37 })
  })

  it("a park collection's tree (found within 15 m) moves every distance out with it", () => {
    expect(landBand(PARK_TREE, 'linger')).toEqual({ kind: 'linger', inM: 22, keepM: 27, s: 15, holdM: 34 })
    expect(landBand(PARK_TREE, 'tap')).toEqual({ kind: 'tap', inM: 32, keepM: 37, s: 5, holdM: 44 })
  })
})

describe('the band clock (Treehopper bandClock)', () => {
  const band = landBand(TREEHOPPER, 'linger')

  it('starts inside the band, not between its edges', () => {
    expect(landClock(null, 14, band, T0)).toBe(T0)
    expect(landClock(null, 15, band, T0)).toBe(T0)
    expect(landClock(null, 17, band, T0)).toBeNull()
    expect(landClock(null, 40, band, T0)).toBeNull()
  })

  it('keeps running across the line, and stops only past the outer edge', () => {
    expect(landClock(T0, 18, band, T0 + 4000)).toBe(T0)
    expect(landClock(T0, 20, band, T0 + 4000)).toBe(T0)
    expect(landClock(T0, 20.1, band, T0 + 4000)).toBeNull()
    expect(landClock(T0, 3, band, T0 + 4000)).toBe(T0)
  })

  it('holds as it is with no live reading (none, stale, or only the URL fix)', () => {
    expect(landClock(T0, null, band, T0 + 9000)).toBe(T0)
    expect(landClock(null, null, band, T0)).toBeNull()
    expect(landClock(T0, undefined, band, T0 + 9000)).toBe(T0)
    expect(landClock(T0, Number.NaN, band, T0 + 9000)).toBe(T0)
    expect(landClock(T0, -1, band, T0 + 9000)).toBe(T0)
  })

  it('a band that is off has no clock', () => {
    expect(landClock(T0, 5, null, T0)).toBeNull()
  })
})

describe('due (Treehopper bandDue)', () => {
  const linger = landBand(TREEHOPPER, 'linger')
  const tap = landBand(TREEHOPPER, 'tap')

  it('linger: due at 15 s with the reading still inside 20 m', () => {
    expect(landDue(T0, 16, linger, T0 + 14_999)).toBe(false)
    expect(landDue(T0, 16, linger, T0 + 15_000)).toBe(true)
    expect(landDue(T0, 20, linger, T0 + 60_000)).toBe(true)
    expect(landDue(T0, 20.5, linger, T0 + 60_000)).toBe(false)
    expect(landDue(null, 10, linger, T0 + 60_000)).toBe(false)
    expect(landDue(T0, null, linger, T0 + 60_000)).toBe(false) // a live reading is needed to land
  })

  it('tap: due at 5 s with the reading inside 30 m', () => {
    expect(landDue(T0, 24, tap, T0 + 4_999)).toBe(false)
    expect(landDue(T0, 24, tap, T0 + 5_000)).toBe(true)
    expect(landDue(T0, 30, tap, T0 + 5_000)).toBe(true)
    expect(landDue(T0, 31, tap, T0 + 5_000)).toBe(false)
    expect(landDue(T0, 1, null, T0 + 60_000)).toBe(false)
  })

  it('landed, the arrival holds to the band hold and never past it (Treehopper collectable, walkedOff)', () => {
    expect(holdLanded('linger', 20, TREEHOPPER)).toBe('held')
    expect(holdLanded('linger', 27, TREEHOPPER)).toBe('held')
    expect(holdLanded('linger', 27.1, TREEHOPPER)).toBe('walkedOff')
    expect(holdLanded('tap', 37, TREEHOPPER)).toBe('held')
    expect(holdLanded('tap', 37.1, TREEHOPPER)).toBe('walkedOff')
    expect([holdLanded(null, 1, TREEHOPPER), holdLanded('linger', null, TREEHOPPER), holdLanded('tap', 1, { reachM: 8, land: false })])
      .toEqual(['none', 'none', 'none'])
  })
})

// Feeds landStep a walk: [seconds after T0, meters, extra]
function walk(rule: ArrivalRule, steps: [number, number | null, { tap?: boolean; live?: boolean; key?: string }?][]) {
  let state: LandState | null = null
  const out: { s: number; landed: string | null; tapOn: boolean; ticking: boolean }[] = []
  for (const [s, m, x] of steps) {
    const r = landStep(state, { key: x?.key ?? 'tree-1', distanceM: m, t: T0 + s * 1000, tap: x?.tap, live: x?.live }, rule)
    state = r.state
    out.push({ s, landed: r.landed, tapOn: r.tapOn, ticking: r.ticking })
  }
  return { out, state: state as LandState }
}

describe('landStep: a page that follows the player', () => {
  it('lingering just outside the reach lands at 15 s, once', () => {
    const { out, state } = walk(TREEHOPPER, [[0, 40], [1, 14], [5, 12], [10, 18], [15.999, 13], [16, 13], [17, 13], [30, 2]])
    expect(out.map((o) => o.landed)).toEqual([null, null, null, null, null, 'linger', null, null])
    expect(out[1].ticking).toBe(true)
    expect(state.landed).toBe('linger')
    expect(state.landedAt).toBe(T0 + 16_000)
    expect(state.awayM).toBe(13)
  })

  it('a reading past the slack stops the clock, and the next one inside starts it again', () => {
    const { out } = walk(TREEHOPPER, [[0, 14], [8, 21], [9, 14], [23.9, 14], [24, 14]])
    expect(out.map((o) => o.landed)).toEqual([null, null, null, null, 'linger'])
  })

  it('a stale reading (live: false) holds the clocks and never lands', () => {
    const { out } = walk(TREEHOPPER, [[0, 14], [20, 14, { live: false }], [21, 14]])
    expect(out.map((o) => o.landed)).toEqual([null, null, 'linger'])
    const stale = walk(TREEHOPPER, [[0, 14, { live: false }], [30, 14, { live: false }]])
    expect(stale.out.every((o) => o.landed === null && !o.ticking)).toBe(true)
  })

  it('a tap inside 25 m lands once 5 s are served; an earlier tap waits for them', () => {
    const early = walk(TREEHOPPER, [[0, 24], [2, 24, { tap: true }], [4.9, 24], [5, 24]])
    expect(early.out.map((o) => o.landed)).toEqual([null, null, null, 'tap'])
    expect(early.out[0].tapOn).toBe(true)
    const late = walk(TREEHOPPER, [[0, 24], [6, 24], [7, 23, { tap: true }]])
    expect(late.out.map((o) => o.landed)).toEqual([null, null, 'tap'])
  })

  it('a tap with no clock running is not kept, and walking off drops a waiting tap', () => {
    const none = walk(TREEHOPPER, [[0, 40, { tap: true }], [1, 24], [7, 24]])
    expect(none.out.map((o) => o.landed)).toEqual([null, null, null])
    expect(none.out[0].tapOn).toBe(false)
    const off = walk(TREEHOPPER, [[0, 24], [1, 24, { tap: true }], [2, 31], [3, 24], [9, 24]])
    expect(off.out.map((o) => o.landed)).toEqual([null, null, null, null, null])
  })

  it('a new place starts afresh; a landed place stays landed until then', () => {
    const { out } = walk(TREEHOPPER, [[0, 14], [15, 14], [16, 2], [17, 14, { key: 'tree-2' }], [31.9, 14, { key: 'tree-2' }], [32, 14, { key: 'tree-2' }]])
    expect(out.map((o) => o.landed)).toEqual([null, 'linger', null, null, null, 'linger'])
  })

  it('land: false, or a band set to false, never lands by it', () => {
    const off = walk({ reachM: 8, land: false }, [[0, 9], [20, 9, { tap: true }], [40, 9, { tap: true }]])
    expect(off.out.every((o) => o.landed === null && !o.ticking && !o.tapOn)).toBe(true)
    const noTap = walk({ reachM: 8, land: { tap: false } }, [[0, 24], [6, 24, { tap: true }], [7, 14], [22, 14]])
    expect(noTap.out.map((o) => o.landed)).toEqual([null, null, null, 'linger'])
  })

  it('landFresh is the empty state', () => {
    expect(landFresh('x')).toEqual({ key: 'x', linger: null, tap: null, tapWait: false, landed: null, landedAt: null, awayM: null })
  })
})

describe("Placecard's numbers and the server's check", () => {
  it('PC_LAND: linger 20 m past the trigger for 15 s, tap 40 m for 5 s; the slack and hold are the kit\'s', () => {
    expect(PC_LAND).toEqual({ linger: { padM: 20, s: 15 }, tap: { padM: 40, s: 5 } })
    const r = placecardRule(40)
    expect(r.land).toEqual({ linger: { padM: 20, s: 15 }, tap: { padM: 40, s: 5 } })
    expect(landBand(r, 'linger')).toEqual({ kind: 'linger', inM: 60, keepM: 65, s: 15, holdM: 72 })
    expect(landBand(r, 'tap')).toEqual({ kind: 'tap', inM: 80, keepM: 85, s: 5, holdM: 92 })
    expect(landBand(placecardRule(150), 'tap')?.inM).toBe(190)
    expect(arrivalRuleErrors(r)).toEqual([])
  })

  it("checkLanded: the band's hold, less Placecard's accuracy allowance; an unknown kind or no band is out", () => {
    const r = placecardRule(40)
    const v = (distanceM: unknown, accuracyM: unknown, kind: unknown) => checkLanded({ distanceM, accuracyM, kind }, r).verdict
    expect([v(72, null, 'linger'), v(72.1, null, 'linger'), v(82, 10, 'linger'), v(97, 50, 'linger'), v(97.1, 50, 'linger')])
      .toEqual(['in', 'out', 'in', 'in', 'out'])
    expect([v(92, null, 'tap'), v(92.1, null, 'tap')]).toEqual(['in', 'out'])
    expect([v(10, null, 'found'), v(10, null, undefined), v(null, null, 'tap'), v(-1, null, 'tap')]).toEqual(['out', 'out', 'out', 'out'])
    expect(checkLanded({ distanceM: 70, accuracyM: 10, kind: 'linger' }, r)).toEqual({ verdict: 'in', reachM: 72, allowanceM: 10 })
    expect(checkLanded({ distanceM: 27, accuracyM: 50, kind: 'linger' }, TREEHOPPER).verdict).toBe('in')
    expect(checkLanded({ distanceM: 27.1, accuracyM: 50, kind: 'linger' }, TREEHOPPER).verdict).toBe('out')
    expect(checkLanded({ distanceM: 1, kind: 'tap' }, { reachM: 40, land: false }).verdict).toBe('out')
  })
})

describe('nothing that was there moves', () => {
  it('checkArrival, holdArrival and arrivalStep read the rule as before: land changes none of their verdicts', () => {
    const plain: ArrivalRule = { reachM: 40, accuracy: { kind: 'allowance', capM: 25 } }
    const withLand = placecardRule(40)
    for (const d of [0, 39, 40, 41, 60, 64.9, 65, 66, 100]) {
      for (const a of [null, 0, 5, 25, 60]) {
        expect(checkArrival({ distanceM: d, accuracyM: a }, withLand)).toEqual(checkArrival({ distanceM: d, accuracyM: a }, plain))
      }
      expect(holdArrival(true, d, withLand)).toBe(holdArrival(true, d, plain))
    }
    const place = { lat: 40.6824257, lng: -73.954234, key: 'p' }
    const fix = { lat: 40.6826, lng: -73.9545, accuracy: 10, t: T0 }
    expect(arrivalStep(null, fix, place, withLand)).toEqual(arrivalStep(null, fix, place, plain))
  })

  it('arrivalRuleErrors reads land', () => {
    expect(arrivalRuleErrors({ reachM: 8, land: false })).toEqual([])
    expect(arrivalRuleErrors({ reachM: 8, land: { linger: false, tap: { padM: 17, s: 5 }, slackM: 5, holdPastM: 0 } })).toEqual([])
    expect(arrivalRuleErrors({ reachM: 8, land: 'yes' })).toEqual(['land: an object, or false'])
    expect(arrivalRuleErrors({ reachM: 8, land: { linger: { padM: -1, s: 0, x: 1 }, tap: 5, slackM: -2, other: 1 } })).toEqual([
      'land.other: not a land key',
      'land.linger.padM: meters, 0 or more',
      'land.linger.s: seconds, more than 0',
      'land.linger.x: not a band key',
      'land.tap: { padM, s }, or false',
      'land.slackM: meters, 0 or more',
    ])
  })
})

// Treehopper live, where lib/cards/arrival.ts is as its landing commit 3e922ad left it
const TREEHOPPER_LAND: Pin = { ...TH_PIN, name: 'treehopper-2f6a6aa', commit: '2f6a6aac3c25fdd4607795b1003f0ad988ecffc7' }
const haveTreehopper = hasPin(TREEHOPPER_LAND)

describe('parity: Treehopper at 2f6a6aa (live: landBand, bandClock, bandDue)', () => {
  const load = async () => {
    const dir = pinFiles(TREEHOPPER_LAND, ['lib/cards/arrival.ts'])
    return import(/* @vite-ignore */ `${dir}/lib/cards/arrival.ts`)
  }
  const M: unknown[] = [null, undefined, NaN, 0, 3, 8, 14.9, 15, 15.1, 19.9, 20, 20.1, 22, 24.9, 25, 25.1, 27, 29.9, 30, 30.1, 32, 37, 37.1, 50]
  const SINCE = [null, T0]
  const NOW = [T0, T0 + 4_999, T0 + 5_000, T0 + 14_999, T0 + 15_000, T0 + 60_000]

  it.skipIf(!haveTreehopper)('its numbers are the default\'s', async () => {
    const th = await load()
    expect([th.LINGER_S, th.TAP_M, th.TAP_S, th.LAND_SLACK_M, th.ALMOST_M - th.FOUND_M, th.COLLECT_HOLD_M - th.FOUND_M]).toEqual([
      ARRIVAL_LAND.linger.s, TREEHOPPER.reachM + ARRIVAL_LAND.tap.padM, ARRIVAL_LAND.tap.s, ARRIVAL_LAND.slackM, ARRIVAL_LAND.linger.padM,
      ARRIVAL_LAND.holdPastM,
    ])
  })

  it.skipIf(!haveTreehopper)('landBand is its landBand at 8 m and on a park tree\'s reaches', async () => {
    const th = await load()
    for (const reachM of [8, 12, 15, 30]) for (const kind of ['linger', 'tap'] as LandKind[]) {
      const { kind: _k, ...band } = landBand({ ...TREEHOPPER, reachM }, kind)!
      expect(band, `${kind} ${reachM}`).toEqual(th.landBand(kind, reachM))
    }
  })

  it.skipIf(!haveTreehopper)('landClock and landDue are its bandClock and bandDue on the grid', async () => {
    const th = await load()
    for (const reachM of [8, 15]) for (const kind of ['linger', 'tap'] as LandKind[]) {
      const kit = landBand({ ...TREEHOPPER, reachM }, kind)
      const theirs = th.landBand(kind, reachM)
      for (const since of SINCE) for (const m of M) for (const now of NOW) {
        const at = JSON.stringify([kind, reachM, since, m, now])
        expect(landClock(since, m, kit, now), at).toBe(th.bandClock(since, m, theirs, now))
        expect(landDue(since, m, kit, now), at).toBe(th.bandDue(since, m, theirs, now))
      }
    }
  })
})
