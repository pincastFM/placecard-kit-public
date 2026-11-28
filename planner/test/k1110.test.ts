/**
 * 1.11.0's planner change, on: solvePath's opts.paceMin carries at most floor(minutes counted / paceMin) cards (pace.ts).
 * The minutes counted: with a destination or the player's own stops, the line through them to the end, timed as the plan
 * is timed (the street service; a run, the walk's streets at the running pace; transit, the router, counting only the legs
 * that are not rides), on the estimate when that fails; with no destination and no stops, the request's minutes. The
 * cards kept are the first the solver would have picked. k1110-off.test.ts holds the plans with it off.
 */
import { describe, expect, it, vi } from 'vitest'
import { solvePath } from '../path/index'
import { estMin, meters } from '../path/geo'
import { capOf, readPaceMin } from '../path/pace'
import type { TransitItinerary, TransitRequest, TransitRouter } from '../path/transit'
import { MADE_AT, PATH_CASES, START, DEST, FAR, count, streets } from './fixtures/path-cases'
import { busCity } from './fixtures/bus-city'

const caseOf = (name: string) => {
  const c = PATH_CASES.find((x) => x.name === name)
  if (!c) throw new Error(`no case ${name}`)
  return c
}
const strip = (r: any) => ({ ...r, id: null, madeAt: null })
const UTC9 = Date.UTC(2026, 10, 28, 9, 0)
const DAY = '2026-11-28'
const leaveAt = { kind: 'leaveAt', tz: 'UTC', date: DAY, at: 600, now: UTC9 }
const V1 = { lat: 40.74, lon: -73.987, label: 'Park' }
const V2 = { lat: 40.733, lon: -73.984, label: 'Corner' }
const OPEN30 = 'open, planned, 30 min, on the estimate'
const OPEN30S = 'open, planned, 30 min, streets at 1.1'
const OPEN45R = 'five rounds and still over, open: the timed stops win'
const DEST40 = 'a destination, planned, 40 min, streets at 1.2'
const LOOP45S = 'back to the start, planned, 45 min, streets at 1.5'
const BIKE25 = 'a destination, planned, 25 min, by bike, on the estimate'
const sumOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const ll = (p: { lat: number; lon: number }) => ({ lat: p.lat, lon: p.lon })
const keys = (p: any) => p.record.stops.map((s: any) => s.card)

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

// A street service that keeps each call: the points asked and the legs it gave
function kept(directions: any) {
  const calls: { points: { lat: number; lon: number }[]; mode: string; legs: { m: number; min: number }[] }[] = []
  const d = async (points: any[], mode: string) => {
    const walk = await directions(points, mode)
    calls.push({ points: points.map(ll), mode, legs: walk.legs })
    return walk
  }
  return { d, calls }
}

// A straight line north from S to D, 2000 m, and five trees beside it, each at a known distance east of the line: the
// cheaper a tree is to take in, the nearer the line. In the order the candidates list them: 80, 5, 160, 40 and 20 m.
const S = { lat: 40.7, lon: -74.0 }
const KX = 111320 * Math.cos((S.lat * Math.PI) / 180)
const at = (northM: number, eastM: number) => ({ lat: S.lat + northM / 110540, lon: S.lon + eastM / KX })
const D = at(2000, 0)
const LINE = ([[80, 1200], [5, 300], [160, 600], [40, 900], [20, 1500]] as const).map(([east, north]) => ({
  card: `east ${east}`, place: { id: `tree:e${east}`, ...at(north, east) },
}))
const lineReq = (over: Record<string, unknown> = {}): any => ({
  app: 'treehopper', set: 'nyc-street-trees', madeBy: 'player:test', start: S, end: { kind: 'destination', at: D, name: 'North' },
  mode: 'walk', dwellMin: 1, minutes: null, order: 'planned', candidates: LINE, ...over,
})
// A street service that times the line from S straight to D at `direct` minutes, and any other line on the estimate
function direct(min: number) {
  return kept(async (points: { lat: number; lon: number }[]) => {
    const legs = points.slice(1).map((p, i) => {
      const m = meters(points[i], p) * 1.3
      return points.length === 2 ? { m, min } : { m, min: m / 80 }
    })
    return { legs, geometry: points.map((p) => [p.lon, p.lat]) }
  })
}

describe('the cap: floor(minutes / paceMin)', () => {
  it('rounds down, a hair of float error forgiven', () => {
    expect([capOf(21, 7), capOf(10.5, 3.5), capOf(20.99, 7), capOf(6.99, 7), capOf(30, 7), capOf(30, 30 / 7), capOf(0, 7)]).toEqual([3, 3, 2, 0, 4, 7, 0])
  })

  it('opts.paceMin: left out, null or 0 is off; a negative, NaN, Infinity or anything but a number throws, naming the field', async () => {
    expect([readPaceMin(undefined), readPaceMin(null), readPaceMin(0), readPaceMin(7), readPaceMin(3.5)]).toEqual([null, null, null, 7, 3.5])
    const c = caseOf(DEST40)
    for (const paceMin of [-1, -0.5, NaN, Infinity, -Infinity, '7', true, {}, [7]]) {
      count.calls = 0
      await expect(solvePath(c.req, c.directions(), { paceMin } as any), String(paceMin)).rejects.toThrow(/^opts\.paceMin: /)
      expect(count.calls, `${String(paceMin)}: no street call`).toBe(0)
    }
  })
})

describe('no destination and no stops of the player\'s own: the minutes asked for', () => {
  it('a walk of 30 minutes at one card a 7 minutes carries 4, the uncapped plan\'s first 4; the cards cut are listed as no time left', async () => {
    await quietly(async () => {
      const c = caseOf(OPEN30)
      const un = await solvePath(c.req, null)
      const p = await solvePath(c.req, null, { paceMin: 7 })
      expect(p.pace).toEqual({ paceMin: 7, baseMin: 30, base: 'minutes', cap: 4 })
      expect(un.record.stops).toHaveLength(6)
      expect(p.record.stops).toEqual(un.record.stops.slice(0, 4))
      const placed = new Set(keys(p))
      const cards = [...new Set(c.req.candidates.map((x: any) => x.card))].filter((k) => !placed.has(k))
      expect(p.record.leftOver.map((l: any) => l.key)).toEqual(cards)
      const cut = keys(un).slice(4)
      for (const k of cut) expect(p.record.leftOver.find((l: any) => l.key === k)).toEqual({ key: k, kind: 'card', reason: 'no time left' })
    })
  })

  it('every cap from 0 to the uncapped count keeps the uncapped plan\'s first stops, on the estimate and on streets', async () => {
    await quietly(async () => {
      for (const name of [OPEN30, OPEN30S, OPEN45R]) {
        const c = caseOf(name)
        const T = c.req.minutes as number
        const un = await solvePath(c.req, c.directions())
        const n = un.record.stops.length
        expect(n, name).toBeGreaterThan(4)
        for (let k = 0; k <= n; k++) {
          const paceMin = k === 0 ? T + 1 : T / k
          const p = await solvePath(c.req, c.directions(), { paceMin })
          expect(p.pace, `${name}, cap ${k}`).toEqual({ paceMin, baseMin: T, base: 'minutes', cap: k })
          expect(p.record.stops, `${name}, cap ${k}`).toEqual(un.record.stops.slice(0, k))
        }
        // a cap over the cards there are: the uncapped plan, and no street call more than with no paceMin
        count.calls = 0
        const off = await solvePath(c.req, c.directions())
        const offCalls = count.calls
        count.calls = 0
        const big = await solvePath(c.req, c.directions(), { paceMin: 0.1 })
        expect(strip(big.record), name).toEqual(strip(off.record))
        expect(count.calls, name).toBe(offCalls)
      }
    })
  })

  it('the minutes are the request\'s: an arrive by that leaves fewer counts the minutes asked for; an untimed open walk has no cap', async () => {
    await quietly(async () => {
      const c = caseOf(OPEN30)
      const p = await solvePath({ ...c.req, when: { kind: 'arriveBy', tz: 'UTC', date: DAY, at: 9 * 60 + 20, now: UTC9 } }, null, { paceMin: 7 })
      expect(p.record.minutes).toBe(20)
      expect(p.pace).toEqual({ paceMin: 7, baseMin: 30, base: 'minutes', cap: 4 })
      const u = caseOf('open, planned, untimed')
      const off = await solvePath(u.req, null)
      const on = await solvePath(u.req, null, { paceMin: 1 })
      expect(on.pace).toBeUndefined()
      expect(strip(on.record)).toEqual(strip(off.record))
    })
  })
})

describe('a destination: the line to it, timed', () => {
  it('21 minutes at one card a 7 is 3 cards, the three cheapest to take in; 10.5 at 3.5 is the same 3', async () => {
    await quietly(async () => {
      const un = await solvePath(lineReq(), direct(21).d)
      expect(keys(un)).toEqual(['east 5', 'east 160', 'east 40', 'east 80', 'east 20']) // all five, north from S
      for (const [min, paceMin] of [[21, 7], [10.5, 3.5]]) {
        const s = direct(min)
        const p = await solvePath(lineReq(), s.d, { paceMin })
        expect(p.pace).toEqual({ paceMin, baseMin: min, base: 'timed', cap: 3 })
        expect(s.calls[0].points).toEqual([ll(S), ll(D)])
        expect(keys(p)).toEqual(['east 5', 'east 40', 'east 20'])
        expect(p.record.finish).not.toBeNull()
      }
    })
  })

  it('rounds down: 20.99 minutes at one card a 7 is 2 cards', async () => {
    await quietly(async () => {
      const p = await solvePath(lineReq(), direct(20.99).d, { paceMin: 7 })
      expect(p.pace).toEqual({ paceMin: 7, baseMin: 20.99, base: 'timed', cap: 2 })
      expect(keys(p)).toEqual(['east 5', 'east 20'])
    })
  })

  it('a line shorter than paceMin carries no card: the walk to the destination, and every card left over', async () => {
    await quietly(async () => {
      const p = await solvePath(lineReq(), direct(6.5).d, { paceMin: 7 })
      expect(p.pace).toEqual({ paceMin: 7, baseMin: 6.5, base: 'timed', cap: 0 })
      expect(p.record.stops).toEqual([])
      expect(p.record.totals.stops).toBe(0)
      expect(p.record.finish).toEqual({ leg: { m: Math.round(meters(S, D) * 1.3), min: 6.5 }, arriveMin: 6.5 })
      expect(p.record.leftOver).toEqual(LINE.map((c) => ({ key: c.card, kind: 'card', reason: 'no time left' })))
      // and on the fixture's own streets: 28.4 minutes to the Empire State Building at one card an hour
      const c = caseOf(DEST40)
      const q = await solvePath(c.req, c.directions(), { paceMin: 60 })
      expect(q.pace!.cap).toBe(0)
      expect(q.pace!.base).toBe('timed')
      expect(q.pace!.baseMin).toBeCloseTo(28.37, 2)
      expect(q.record.stops).toEqual([])
      expect(q.record.finish!.leg.min).toBe(28.4)
    })
  })

  it('a cap at or over the uncapped count plans as no paceMin, with one street call more: the line counted', async () => {
    await quietly(async () => {
      for (const req of [caseOf(DEST40).req, { ...caseOf(DEST40).req, minutes: null }, { ...caseOf(DEST40).req, vias: [V1, V2] }]) {
        const c = caseOf(DEST40)
        count.calls = 0
        const off = await solvePath(req, c.directions())
        const offCalls = count.calls
        count.calls = 0
        const on = await solvePath(req, c.directions(), { paceMin: 0.01 })
        expect(strip(on.record)).toEqual(strip(off.record))
        expect(on.vias ?? null).toEqual(off.vias ?? null)
        expect(count.calls).toBe(offCalls + 1)
      }
    })
  })

  it('the cards kept on a timed destination are the first of the uncapped plan\'s order, a cap at a time', async () => {
    await quietly(async () => {
      const c = caseOf(DEST40)
      let had = new Set<string>()
      for (let k = 0; k <= 5; k++) {
        const s = kept(c.directions())
        const p = await solvePath({ ...c.req, minutes: null }, s.d, { paceMin: k === 0 ? 60 : 28.370089456094167 / k - 1e-9 })
        const got = new Set<string>(keys(p))
        expect(got.size).toBe(k)
        for (const x of had) expect(got.has(x), `cap ${k} keeps ${x}`).toBe(true)
        had = got
      }
    })
  })

  it('a run counts the walk\'s streets at the running pace; a bike, the street service at its own; with none, or when it fails, the estimate', async () => {
    await quietly(async () => {
      const c = caseOf(DEST40)
      const s = kept(c.directions())
      const run = await solvePath({ ...c.req, mode: 'run' }, s.d, { paceMin: 1 })
      expect(s.calls[0].mode).toBe('walk')
      expect(run.pace).toEqual({ paceMin: 1, baseMin: sumOf(s.calls[0].legs.map((l) => l.m)) / 160, base: 'timed', cap: Math.floor(sumOf(s.calls[0].legs.map((l) => l.m)) / 160) })
      const b = kept(c.directions())
      const bike = await solvePath({ ...c.req, mode: 'bike' }, b.d, { paceMin: 1 })
      expect(b.calls[0].mode).toBe('bike')
      expect(bike.pace!.baseMin).toBe(b.calls[0].legs[0].min)
      const est = estMin(meters(START, DEST), 'walk')
      expect((await solvePath(c.req, null, { paceMin: 1 })).pace).toEqual({ paceMin: 1, baseMin: est, base: 'estimate', cap: Math.floor(est) })
      const failed = await solvePath(c.req, streets(() => 1.2, 1), { paceMin: 1 })
      expect(failed.pace).toEqual({ paceMin: 1, baseMin: est, base: 'estimate', cap: Math.floor(est) })
      expect(failed.record.totals.timing).toBe('mapbox') // the plan's own timing still runs
      const short = async (points: any[]) => ({ legs: [{ m: 1, min: 1 }], geometry: points.map((p: any) => [p.lon, p.lat]) })
      expect((await solvePath({ ...c.req, vias: [V1, V2] }, short as any, { paceMin: 1 })).pace!.base).toBe('estimate')
      const b25 = caseOf(BIKE25)
      const bikeEst = estMin(meters(START, DEST), 'bike')
      expect((await solvePath(b25.req, null, { paceMin: 1 })).pace).toEqual({ paceMin: 1, baseMin: bikeEst, base: 'estimate', cap: Math.floor(bikeEst) })
    })
  })
})

describe('the player\'s own stops: the line through them', () => {
  it('to a destination, back to the start, and on an open end (which ends at the last stop), timed once by the street service', async () => {
    await quietly(async () => {
      const cases: [string, any[]][] = [
        [DEST40, [START, V1, V2, DEST]],
        [LOOP45S, [START, V1, V2, START]],
        [OPEN30S, [START, V1, V2]],
      ]
      for (const [name, line] of cases) {
        const c = caseOf(name)
        const s = kept(c.directions())
        const p = await solvePath({ ...c.req, vias: [V1, V2] }, s.d, { paceMin: 2 })
        expect(s.calls[0].points, name).toEqual(line.map(ll))
        const baseMin = sumOf(s.calls[0].legs.map((l) => l.min))
        expect(p.pace, name).toEqual({ paceMin: 2, baseMin, base: 'timed', cap: capOf(baseMin, 2) })
        expect(p.record.stops.filter((x: any) => !String(x.card).startsWith('via:')).length, name).toBeLessThanOrEqual(p.pace!.cap)
      }
    })
  })
})

describe('transit: the minutes not on a vehicle', () => {
  const byBus = (over: Record<string, unknown> = {}) => ({ ...caseOf(DEST40).req, mode: 'transit', when: leaveAt, ...over })
  const rides = (p: any) => (p.transit ? p.transit.map((t: TransitItinerary | null) => (t ? [t.startTime, t.endTime, Math.round(t.m)] : null)) : null)

  it('counts the walks to and from the bus, not the ride: 2 + 1 minutes at one card a minute is 3 cards', async () => {
    await quietly(async () => {
      const log: TransitRequest[] = []
      const p = await solvePath(byBus(), null, { transit: busCity(log), paceMin: 1 })
      expect(p.pace).toEqual({ paceMin: 1, baseMin: 3, base: 'timed', cap: 3 })
      expect(p.record.stops).toHaveLength(3)
      expect([ll(log[0].from), ll(log[0].to)]).toEqual([ll(START), ll(DEST)])
    })
  })

  it('a way that lists no legs counts its walk\'s metres at 80 a minute', async () => {
    await quietly(async () => {
      const bare = (log: TransitRequest[]): TransitRouter => async (q) => (await busCity(log)(q)).map((t) => ({ ...t, legs: [], walkM: 400 }))
      const p = await solvePath(byBus(), null, { transit: bare([]), paceMin: 1 })
      expect(p.pace).toEqual({ paceMin: 1, baseMin: 5, base: 'timed', cap: 5 })
    })
  })

  it('the line counted is timed on a timer of its own: with a cap over the cards, the plan, its rides and its requests are as with no paceMin, after one request more', async () => {
    await quietly(async () => {
      for (const over of [{}, { when: { kind: 'arriveBy', tz: 'UTC', date: DAY, at: 660, now: UTC9 } }, { minutes: null }, { vias: [V1, V2] }]) {
        const offLog: TransitRequest[] = []
        const off = await solvePath(byBus(over), null, { transit: busCity(offLog) })
        const onLog: TransitRequest[] = []
        const on = await solvePath(byBus(over), null, { transit: busCity(onLog), paceMin: 0.01 })
        expect(strip(on.record), JSON.stringify(over)).toEqual(strip(off.record))
        expect(rides(on)).toEqual(rides(off))
        expect(onLog.slice(onLog.length - offLog.length)).toEqual(offLog)
        expect(onLog.length).toBeGreaterThan(offLog.length)
      }
    })
  })

  it('the cap holds when the rides leave time and the cards are picked again at their pace (refill)', async () => {
    await quietly(async () => {
      // the Financial District in 50 minutes: on foot nothing fits, so every card comes from picking again at the rides' pace
      const far = byBus({ end: { kind: 'destination', at: FAR, name: 'Wall Street' }, minutes: 50 })
      expect(estMin(meters(START, FAR), 'transit') + 1).toBeGreaterThan(50)
      const un = await solvePath(far, null, { transit: busCity([]) })
      const n = un.record.stops.length
      expect(n).toBe(4)
      const p = await solvePath(far, null, { transit: busCity([]), paceMin: 3 / (n - 1) })
      expect(p.pace).toEqual({ paceMin: 3 / (n - 1), baseMin: 3, base: 'timed', cap: n - 1 })
      expect(p.record.stops).toHaveLength(n - 1)
      expect(p.record.totals.timing).toBe('route')
    })
  })
})

describe('what paceMin leaves alone', () => {
  it('a fixed or placed order, and an untimed open walk with no stops: no cap, no pace, the same plan and calls', async () => {
    await quietly(async () => {
      for (const name of ['fixed, untimed, a route as walked, streets at 1.3', 'placed, 15 min, on the estimate', 'fixed, back to the start, 25 min, streets at 2', 'open, planned, untimed']) {
        const c = caseOf(name)
        count.calls = 0
        const off = await solvePath(c.req, c.directions())
        const offCalls = count.calls
        count.calls = 0
        const on = await solvePath(c.req, c.directions(), { paceMin: 1 })
        expect(on.pace, name).toBeUndefined()
        expect(strip(on.record), name).toEqual(strip(off.record))
        expect(count.calls, name).toBe(offCalls)
      }
    })
  })
})
