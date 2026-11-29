/**
 * 1.13.0's planner change, on: solvePath's opts.paceArrive and opts.paceAddMin, each read only with opts.paceSpaced
 * (and so opts.paceMin) on. paceArrive counts the gap on the planner's estimate, from arriving at one card to arriving
 * at the next with the card's stop included: no leg between two cards under legMinOf(paceMin, dwellMin) =
 * (paceMin - dwellMin) x 1.04 minutes on the estimate. paceAddMin keeps a line's cards on the way: in each of the cap's
 * stretches the card that adds the least to the trip planned so far, est(prev -> card) + est(card -> next) - est(prev ->
 * next), kept only when that is paceAddMin minutes or less, and no card past the line's end. Treehopper's numbers in the
 * kit's minutes: paceMin 3.5, a 1-minute stop, paceAddMin 1.5 (its app doubles every minute it shows: 7, 2 and 3).
 * k1130-off.test.ts holds the plans with both off; k1120.test.ts still holds 1.12.0's spacing.
 */
import { describe, expect, it, vi } from 'vitest'
import { solvePath } from '../path/index'
import { MODES, estMin, meters } from '../path/geo'
import { ARRIVE_MARGIN, arriveGapOf, gapOf, legMinOf, readPaceAddMin, readPaceArrive, spaceCandidates } from '../path/pace'
import type { TransitRequest } from '../path/transit'
import { MADE_AT, PATH_CASES, START, count } from './fixtures/path-cases'
import { busCity } from './fixtures/bus-city'

const caseOf = (name: string) => {
  const c = PATH_CASES.find((x) => x.name === name)
  if (!c) throw new Error(`no case ${name}`)
  return c
}
const UTC9 = Date.UTC(2026, 10, 28, 9, 0)
const leaveAt = { kind: 'leaveAt', tz: 'UTC', date: '2026-11-28', at: 600, now: UTC9 }
const V1 = { lat: 40.74, lon: -73.987, label: 'Park' }
const V2 = { lat: 40.733, lon: -73.984, label: 'Corner' }
const OPEN30 = 'open, planned, 30 min, on the estimate'
const DEST40 = 'a destination, planned, 40 min, streets at 1.2'
const LOOP45S = 'back to the start, planned, 45 min, streets at 1.5'
const keys = (p: any) => p.record.stops.map((s: any) => s.card)
const places = (p: any) => p.record.stops.map((s: any) => s.place)
// Treehopper's numbers, in the kit's minutes
const TH = { paceMin: 3.5, paceSpaced: true, paceArrive: true, paceAddMin: 1.5 }

async function quietly<T>(f: () => Promise<T>): Promise<T> {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.useFakeTimers({ now: new Date(MADE_AT), toFake: ['Date'] })
  try {
    return await f()
  } finally {
    vi.useRealTimers()
    quiet.mockRestore()
  }
}

function nearestPair(ps: { lat: number; lon: number }[]): number {
  let d = Infinity
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) d = Math.min(d, meters(ps[i], ps[j]))
  return d
}
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let x = Math.imul(a ^ (a >>> 15), 1 | a)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
function pool(seed: number, n: number, spanM: number, at = START) {
  const rand = rng(seed)
  const kx = 111320 * Math.cos((at.lat * Math.PI) / 180)
  return Array.from({ length: n }, (_, i) => ({
    card: `kind ${Math.floor(rand() * Math.max(2, n * 0.6))}`,
    place: { id: `tree:${seed}-${i}`, lat: at.lat + ((rand() - 0.5) * spanM) / 110540, lon: at.lon + ((rand() - 0.5) * spanM) / kx },
  }))
}
const base = { app: 'treehopper', set: 'nyc-street-trees', madeBy: 'player:test', start: START, dwellMin: 1, order: 'planned' }
// a street service that times every line on the estimate's own numbers (the straight line x 1.3 at 80 m a minute)
const asEstimate = () => async (points: { lat: number; lon: number }[]) => ({
  legs: points.slice(1).map((p, i) => ({ m: meters(points[i], p) * 1.3, min: (meters(points[i], p) * 1.3) / 80 })),
  geometry: points.map((p) => [p.lon, p.lat] as [number, number]),
})

describe('reading them, and the numbers', () => {
  it('opts.paceArrive: left out, null or false is off; anything but true or false throws, naming the field, before any call', async () => {
    expect([readPaceArrive(undefined), readPaceArrive(null), readPaceArrive(false), readPaceArrive(true)]).toEqual([false, false, false, true])
    const c = caseOf(DEST40)
    for (const paceArrive of [0, 1, 'true', {}, [true], NaN]) {
      count.calls = 0
      await expect(solvePath(c.req, c.directions(), { paceMin: 7, paceSpaced: true, paceArrive } as any), String(paceArrive)).rejects.toThrow(/^opts\.paceArrive: /)
      expect(count.calls).toBe(0)
    }
  })

  it('opts.paceAddMin: left out, null or 0 is off; anything but a number of 0 or more throws, naming the field, before any call', async () => {
    expect([readPaceAddMin(undefined), readPaceAddMin(null), readPaceAddMin(0), readPaceAddMin(1.5)]).toEqual([null, null, null, 1.5])
    const c = caseOf(DEST40)
    for (const paceAddMin of [-1, '3', true, {}, NaN, Infinity]) {
      count.calls = 0
      await expect(solvePath(c.req, c.directions(), { paceMin: 7, paceSpaced: true, paceAddMin } as any), String(paceAddMin)).rejects.toThrow(/^opts\.paceAddMin: /)
      expect(count.calls).toBe(0)
    }
  })

  it('the leg: (paceMin - dwellMin) x 1.04 on the estimate; Treehopper\'s 3.5 with a 1-minute stop keeps 2.6 minutes, 160 m', () => {
    expect(ARRIVE_MARGIN).toBe(1.04)
    expect(legMinOf(3.5, 1)).toBeCloseTo(2.6, 9)
    expect(legMinOf(7, 2)).toBeCloseTo(5.2, 9)
    expect(legMinOf(1, 2)).toBe(0)
    expect(arriveGapOf(3.5, 1, 'walk')).toBeCloseTo(160, 9)
    expect(arriveGapOf(3.5, 1, 'transit')).toBeCloseTo(160, 9)
    for (const m of ['walk', 'run', 'bike', 'transit'] as const) {
      expect(estMin(arriveGapOf(7, 2, m), m)).toBeCloseTo(5.2, 9)
      expect(arriveGapOf(7, 2, m)).toBeCloseTo((5.2 * MODES[m].mPerMin) / MODES[m].factor, 9)
    }
  })

  it('the plan\'s pace adds legMin (and gapM is its leg) and addMin beside 1.12.0\'s count', async () => {
    await quietly(async () => {
      for (const name of [OPEN30, DEST40, LOOP45S]) {
        const c = caseOf(name)
        const spaced = await solvePath(c.req, c.directions(), { paceMin: 7, paceSpaced: true })
        const on = await solvePath(c.req, c.directions(), { paceMin: 7, paceSpaced: true, paceArrive: true, paceAddMin: 3 })
        expect(on.pace, name).toEqual({ ...spaced.pace, gapM: arriveGapOf(7, 1, 'walk'), legMin: legMinOf(7, 1), addMin: 3 })
        const addOnly = await solvePath(c.req, c.directions(), { paceMin: 7, paceSpaced: true, paceAddMin: 3 })
        expect(addOnly.pace, name).toEqual({ ...spaced.pace, addMin: 3 })
      }
    })
  })

  it('a fixed or placed order is never spaced', async () => {
    await quietly(async () => {
      for (const c of PATH_CASES.filter((x) => x.req.order !== 'planned')) {
        const none = await solvePath(c.req, c.directions())
        const on = await solvePath(c.req, c.directions(), { paceMin: 7, paceSpaced: true, paceArrive: true, paceAddMin: 1.5 })
        expect({ ...on.record, id: null, madeAt: null }, c.name).toEqual({ ...none.record, id: null, madeAt: null })
        expect(on.pace, c.name).toBeUndefined()
      }
    })
  })
})

describe('paceArrive: arrival to arrival, the stop included, on the estimate', () => {
  it('random pools, walk, run and bike, every end: every pair at the gap, every leg between cards at legMin or more on the estimate, the cap kept', async () => {
    await quietly(async () => {
      let checked = 0
      for (const mode of ['walk', 'run', 'bike']) {
        const span = mode === 'walk' ? 2400 : mode === 'run' ? 5000 : 9000
        const kx = 111320 * Math.cos((START.lat * Math.PI) / 180)
        const far = { lat: START.lat + (span * 0.45) / 110540, lon: START.lon + (span * 0.2) / kx }
        for (let seed = 1; seed <= 10; seed++) {
          const cands = pool(seed * 5 + mode.length, 80, span)
          for (const end of [{ kind: 'open' }, { kind: 'start' }, { kind: 'destination', at: far, name: 'There' }] as any[]) {
            for (const minutes of end.kind === 'destination' ? [null, 40] : [15, 30]) {
              for (const opts of [{ paceMin: 3.5, paceSpaced: true, paceArrive: true }, TH]) {
                const p = await solvePath({ ...base, mode, end, minutes, candidates: cands } as any, null, opts)
                const tag = `${mode} ${end.kind} ${minutes} seed ${seed} add ${(opts as any).paceAddMin}`
                expect(p.pace!.gapM, tag).toBeCloseTo(arriveGapOf(3.5, 1, mode as any), 9)
                expect(nearestPair(places(p)), tag).toBeGreaterThanOrEqual(p.pace!.gapM! - 1e-6)
                const stops = p.record.stops
                for (let i = 1; i < stops.length; i++) {
                  expect(stops[i].leg.min, `${tag} stop ${i + 1}`).toBeGreaterThanOrEqual(2.6 - 0.05) // legs come to a tenth
                  // arrival to arrival, the stop included
                  expect(stops[i].arriveMin - stops[i - 1].arriveMin, `${tag} stop ${i + 1}`).toBeGreaterThanOrEqual(3.5 + 0.1 - 0.11)
                }
                expect(stops.length, tag).toBeLessThanOrEqual(p.pace!.cap)
                checked++
              }
            }
          }
        }
      }
      expect(checked).toBe(3 * 10 * 3 * 2 * 2)
    })
  })

  it('open 15 minutes at 3.5 a card with a 1-minute stop (Treehopper\'s 30 shown at 7): 4 cards on a dense pool, where 1.12.0\'s straight gap gave 2 or 3', async () => {
    await quietly(async () => {
      for (let seed = 1; seed <= 8; seed++) {
        const cands = pool(seed, 300, 1600)
        const req = { ...base, mode: 'walk', end: { kind: 'open' }, minutes: 15, candidates: cands } as any
        const old = await solvePath(req, asEstimate(), { paceMin: 3.5, paceSpaced: true })
        const on = await solvePath(req, asEstimate(), { paceMin: 3.5, paceSpaced: true, paceArrive: true })
        expect(on.pace!.cap).toBe(4)
        expect(on.record.stops.length, `seed ${seed}`).toBe(4)
        expect(old.record.stops.length, `seed ${seed}, 1.12.0`).toBeLessThan(4)
        expect(on.record.totals.totalMin, `seed ${seed}`).toBeLessThanOrEqual(15)
      }
    })
  })

  it('transit counts the leg on the walk\'s estimate', async () => {
    await quietly(async () => {
      for (let seed = 1; seed <= 4; seed++) {
        const req = { ...caseOf(DEST40).req, mode: 'transit', when: leaveAt, candidates: pool(seed, 60, 2400), minutes: 60 }
        const p = await solvePath(req, null, { transit: busCity([] as TransitRequest[]), paceMin: 7, paceSpaced: true, paceArrive: true })
        expect(p.pace!.gapM).toBeCloseTo(arriveGapOf(7, 1, 'walk'), 9)
        expect(nearestPair(places(p)), `seed ${seed}`).toBeGreaterThanOrEqual(p.pace!.gapM! - 1e-6)
        expect(p.record.stops.length).toBeLessThanOrEqual(p.pace!.cap)
      }
    })
  })
})

describe('paceAddMin: a line\'s cards on the way', () => {
  // A straight line north from S to D, 2000 m (33.75 minutes on the estimate: a cap of 9 at 3.5), trees beside it
  const S = { lat: 40.7, lon: -74.0 }
  const KX = 111320 * Math.cos((S.lat * Math.PI) / 180)
  const at = (northM: number, eastM: number) => ({ lat: S.lat + northM / 110540, lon: S.lon + eastM / KX })
  const D = at(2000, 0)
  const northOf = (p: { lat: number }) => (p.lat - S.lat) * 110540
  const lineReq = (candidates: any[], over: Record<string, unknown> = {}): any => ({
    ...base, start: S, end: { kind: 'destination', at: D, name: 'North' }, mode: 'walk', minutes: null, candidates, ...over,
  })
  const est = (a: any, b: any) => estMin(meters(a, b), 'walk')
  // each card's add to the trip as the plan walks it: prev and next the points either side of it on the plan
  const addsOf = (p: any) => {
    const pts = [S, ...places(p), D]
    return pts.slice(1, -1).map((c, i) => est(pts[i], c) + est(c, pts[i + 2]) - est(pts[i], pts[i + 2]))
  }

  it('on random pools: one a stretch, every card adds 1.5 or less to the trip before it, the adds sum to the walking added, nothing past the end', async () => {
    await quietly(async () => {
      for (let seed = 1; seed <= 12; seed++) {
        const cands = pool(seed, 200, 2600, at(1000, 0))
        const p = await solvePath(lineReq(cands), asEstimate(), TH)
        expect(p.pace!.cap, `seed ${seed}`).toBe(9)
        const ps = places(p)
        expect(ps.length, `seed ${seed}`).toBeGreaterThan(0)
        expect(ps.length).toBeLessThanOrEqual(9)
        const ks = ps.map((q: any) => Math.min(8, Math.floor((northOf(q) / 2000) * 9)))
        expect(new Set(ks).size, `seed ${seed}: one a stretch`).toBe(ks.length)
        // the plan's order runs along the line, so each card's add on the plan is at most what it added when kept
        const sorted = [...ks].sort((a, b) => a - b)
        expect(ks, `seed ${seed}: in order along the line`).toEqual(sorted)
        // the trip so far ended at D when each card was kept; on the finished plan the next point is the next card,
        // and the walking the cards add sums to the plan's walk less the direct trip
        const direct = est(S, D)
        const walk = p.record.totals.walkMin
        const total = addsOf(p).length ? walk - direct : 0
        expect(total, `seed ${seed}`).toBeLessThanOrEqual(1.5 * ps.length + 0.1)
        for (const q of ps) expect(northOf(q), `seed ${seed}: not past the end`).toBeLessThanOrEqual(2000 + 1e-6)
        expect(nearestPair(ps)).toBeGreaterThanOrEqual(arriveGapOf(3.5, 1, 'walk') - 1e-6)
      }
    })
  })

  it('each card kept adds 1.5 or less to the trip planned before it (start or the card before, to the end)', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const cands = pool(seed, 200, 2600, at(1000, 0))
      const kept = spaceCandidates(lineReq(cands), [], 9, arriveGapOf(3.5, 1, 'walk'), 1.5)
      const order = [...kept].sort((a, b) => northOf(a.place) - northOf(b.place))
      let prev: any = S
      for (const c of order) {
        const add = est(prev, c.place) + est(c.place, D) - est(prev, D)
        expect(add, `seed ${seed} ${c.place.id}`).toBeLessThanOrEqual(1.5 + 1e-9)
        prev = c.place
      }
    }
  })

  it('in a stretch, the card that adds the least is kept; one that adds more than 1.5 never is', () => {
    // the third stretch (444 to 667 m): 20 m east, 60 m east (both under 1.5), and 400 m east in an empty stretch (over)
    const near = { card: 'near', place: { id: 'tree:near', ...at(550, 20) } }
    const wide = { card: 'wide', place: { id: 'tree:wide', ...at(560, 60) } }
    const far = { card: 'far', place: { id: 'tree:far', ...at(1300, 400) } }
    const kept = spaceCandidates(lineReq([wide, far, near]), [], 9, arriveGapOf(3.5, 1, 'walk'), 1.5)
    expect(kept.map((c) => c.card)).toEqual(['near'])
    // 400 m off the line, measured from the card kept before it to the end, adds about 3.2 minutes; with paceAddMin off
    // (1.12.0) it is kept
    expect(est(near.place, far.place) + est(far.place, D) - est(near.place, D)).toBeGreaterThan(3)
    const old = spaceCandidates(lineReq([wide, far, near]), [], 9, arriveGapOf(3.5, 1, 'walk'))
    expect(old.map((c) => c.card).sort()).toEqual(['far', 'near'])
  })

  it('nothing past the flag: a tree 30 m beyond the end, adding under 1.5, is not kept; 1.12.0 kept it', async () => {
    await quietly(async () => {
      const past = { card: 'past', place: { id: 'tree:past', ...at(2030, 5) } }
      const before = { card: 'before', place: { id: 'tree:before', ...at(1000, 10) } }
      expect(est(S, past.place) + est(past.place, D) - est(S, D)).toBeLessThan(1.5)
      const on = await solvePath(lineReq([past, before]), asEstimate(), TH)
      expect(keys(on)).toEqual(['before'])
      const old = await solvePath(lineReq([past, before]), asEstimate(), { paceMin: 3.5, paceSpaced: true, paceArrive: true })
      expect(keys(old).sort()).toEqual(['before', 'past'])
    })
  })

  it('the add is counted from the card kept before, not the start: a tree beside the line just after a kept one', () => {
    // stretch 0 keeps a tree 30 m east at 100 m; in stretch 2 a tree 30 m east at 550 m, measured from the first
    const a = { card: 'a', place: { id: 'tree:a', ...at(100, 30) } }
    const b = { card: 'b', place: { id: 'tree:b', ...at(550, 30) } }
    const kept = spaceCandidates(lineReq([a, b]), [], 9, arriveGapOf(3.5, 1, 'walk'), 1.5)
    expect(kept.map((c) => c.card)).toEqual(['a', 'b'])
    const fromA = est(a.place, b.place) + est(b.place, D) - est(a.place, D)
    const fromS = est(S, b.place) + est(b.place, D) - est(S, D)
    expect(fromA).toBeLessThan(fromS)
  })

  it('through the player\'s own stops: the add runs between the points either side, every card at 1.5 or less', async () => {
    await quietly(async () => {
      const c = caseOf(DEST40)
      const p = await solvePath({ ...c.req, candidates: pool(5, 160, 2400), vias: [V1, V2], minutes: null }, c.directions(), TH)
      expect(p.pace!.addMin).toBe(1.5)
      expect(p.record.stops.length).toBeLessThanOrEqual(p.pace!.cap)
      expect(nearestPair(places(p))).toBeGreaterThanOrEqual(p.pace!.gapM! - 1e-6)
    })
  })

  it('with no line (open, back here) paceAddMin is not read: the pick is the one from the start', async () => {
    await quietly(async () => {
      for (const end of [{ kind: 'open' }, { kind: 'start' }]) {
        const req = { ...base, mode: 'walk', end, minutes: 15, candidates: pool(9, 200, 1600) } as any
        const a = await solvePath(req, null, { paceMin: 3.5, paceSpaced: true, paceArrive: true })
        const b = await solvePath(req, null, TH)
        expect(keys(b), end.kind).toEqual(keys(a))
      }
    })
  })
})
