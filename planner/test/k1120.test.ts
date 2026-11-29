/**
 * 1.12.0's planner change, on: solvePath's opts.paceSpaced, with opts.paceMin, hands the solver a spaced pick (pace.ts
 * spaceCandidates): at most floor(minutes counted / paceMin) cards, as 1.11.0, and no two of them nearer each other
 * than gapOf(paceMin, mode) = paceMin x the mode's metres a minute x 1.15 in a straight line. On a line (a destination,
 * or the player's own stops) at most one card in each of the cap's equal stretches, the one that adds the least; with no
 * line, the nearest card first and then the nearest at the gap or more, so the cards spread over the minutes asked for.
 * k1120-off.test.ts holds the plans with it off; k1110.test.ts still holds 1.11.0's cap.
 */
import { describe, expect, it, vi } from 'vitest'
import { solvePath } from '../path/index'
import { MODES, meters } from '../path/geo'
import { SPACE_MARGIN, capOf, gapOf, readPaceSpaced, spaceCandidates } from '../path/pace'
import type { TransitRequest } from '../path/transit'
import { MADE_AT, PATH_CASES, START, DEST, count, streets } from './fixtures/path-cases'
import { busCity } from './fixtures/bus-city'

const caseOf = (name: string) => {
  const c = PATH_CASES.find((x) => x.name === name)
  if (!c) throw new Error(`no case ${name}`)
  return c
}
const UTC9 = Date.UTC(2026, 10, 28, 9, 0)
const DAY = '2026-11-28'
const leaveAt = { kind: 'leaveAt', tz: 'UTC', date: DAY, at: 600, now: UTC9 }
const V1 = { lat: 40.74, lon: -73.987, label: 'Park' }
const V2 = { lat: 40.733, lon: -73.984, label: 'Corner' }
const OPEN30 = 'open, planned, 30 min, on the estimate'
const OPEN30S = 'open, planned, 30 min, streets at 1.1'
const DEST40 = 'a destination, planned, 40 min, streets at 1.2'
const LOOP45S = 'back to the start, planned, 45 min, streets at 1.5'
const keys = (p: any) => p.record.stops.map((s: any) => s.card)
const places = (p: any) => p.record.stops.map((s: any) => s.place)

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

// The nearest two of a plan's cards, in a straight line (Infinity with fewer than two)
function nearestPair(ps: { lat: number; lon: number }[]): number {
  let d = Infinity
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) d = Math.min(d, meters(ps[i], ps[j]))
  return d
}

// A seeded random (mulberry32)
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let x = Math.imul(a ^ (a >>> 15), 1 | a)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
// n trees of n / 2 kinds or so in a box `spanM` metres across around a point, a few kinds at two places
function pool(seed: number, n: number, spanM: number, at = START) {
  const rand = rng(seed)
  const kx = 111320 * Math.cos((at.lat * Math.PI) / 180)
  return Array.from({ length: n }, (_, i) => ({
    card: `kind ${Math.floor(rand() * Math.max(2, n * 0.6))}`,
    place: { id: `tree:${seed}-${i}`, lat: at.lat + ((rand() - 0.5) * spanM) / 110540, lon: at.lon + ((rand() - 0.5) * spanM) / kx },
  }))
}
const base = { app: 'treehopper', set: 'nyc-street-trees', madeBy: 'player:test', start: START, dwellMin: 1, order: 'planned' }

// A street service whose streets are the straight line and walk it at 85 m a minute (bike: 270): the shortest and fastest
// a leg can be, so the floor every spaced leg must clear
function straightFast() {
  return async (points: { lat: number; lon: number }[], mode: string) => {
    const speed = mode === 'bike' ? 270 : 85
    const legs = points.slice(1).map((p, i) => {
      const m = meters(points[i], p)
      return { m, min: m / speed }
    })
    return { legs, geometry: points.map((p) => [p.lon, p.lat] as [number, number]) }
  }
}

describe('reading it, and the gap', () => {
  it('opts.paceSpaced: left out, null or false is off; anything but true or false throws, naming the field, before any call', async () => {
    expect([readPaceSpaced(undefined), readPaceSpaced(null), readPaceSpaced(false), readPaceSpaced(true)]).toEqual([false, false, false, true])
    const c = caseOf(DEST40)
    for (const paceSpaced of [0, 1, 'true', 'yes', {}, [true], NaN]) {
      count.calls = 0
      await expect(solvePath(c.req, c.directions(), { paceMin: 7, paceSpaced } as any), String(paceSpaced)).rejects.toThrow(/^opts\.paceSpaced: /)
      expect(count.calls, `${String(paceSpaced)}: no street call`).toBe(0)
    }
  })

  it('the gap is paceMin x the mode\'s metres a minute x 1.15: a walk at 7 keeps 644 m, a run 1288 m, a bike 2012.5 m, transit walks it', () => {
    expect(SPACE_MARGIN).toBe(1.15)
    expect(gapOf(7, 'walk')).toBeCloseTo(644, 9)
    expect(gapOf(7, 'run')).toBeCloseTo(1288, 9)
    expect(gapOf(7, 'bike')).toBeCloseTo(2012.5, 9)
    expect(gapOf(7, 'transit')).toBeCloseTo(644, 9)
    for (const m of ['walk', 'run', 'bike', 'transit'] as const) expect(gapOf(3.5, m)).toBeCloseTo(3.5 * MODES[m].mPerMin * 1.15, 9)
  })

  it('the plan\'s pace adds gapM beside 1.11.0\'s count; the cap is 1.11.0\'s', async () => {
    await quietly(async () => {
      for (const name of [OPEN30, DEST40, LOOP45S]) {
        const c = caseOf(name)
        const alone = await solvePath(c.req, c.directions(), { paceMin: 7 })
        const on = await solvePath(c.req, c.directions(), { paceMin: 7, paceSpaced: true })
        expect(on.pace, name).toEqual({ ...alone.pace, gapM: gapOf(7, 'walk') })
      }
    })
  })

  it('a fixed or placed order is never spaced, as it is never capped', async () => {
    await quietly(async () => {
      for (const c of PATH_CASES.filter((x) => x.req.order !== 'planned')) {
        const none = await solvePath(c.req, c.directions())
        const on = await solvePath(c.req, c.directions(), { paceMin: 7, paceSpaced: true })
        expect({ ...on.record, id: null, madeAt: null }, c.name).toEqual({ ...none.record, id: null, madeAt: null })
        expect(on.pace, c.name).toBeUndefined()
      }
    })
  })
})

describe('the gap holds between every two cards', () => {
  const ends = (mode: string) => {
    const kx = 111320 * Math.cos((START.lat * Math.PI) / 180)
    const span = mode === 'walk' ? 2400 : mode === 'run' ? 5000 : 9000
    const far = { lat: START.lat + (span * 0.45) / 110540, lon: START.lon + (span * 0.2) / kx }
    return { span, ends: [{ kind: 'open' }, { kind: 'start' }, { kind: 'destination', at: far, name: 'There' }] as any[] }
  }
  it('on random pools, walk, run and bike, every end, on the estimate and on the fastest streets: every pair at the gap or more, the cap kept', async () => {
    await quietly(async () => {
      let checked = 0
      for (const mode of ['walk', 'run', 'bike']) {
        const { span, ends: E } = ends(mode)
        for (let seed = 1; seed <= 12; seed++) {
          const cands = pool(seed * 7 + mode.length, 60, span)
          for (const end of E) {
            for (const minutes of [null, 30, 60]) {
              if (minutes === null && end.kind !== 'destination') continue
              for (const d of [null, straightFast]) {
                const req = { ...base, mode, end, minutes, candidates: cands } as any
                const p = await solvePath(req, d ? d() : null, { paceMin: 7, paceSpaced: true })
                const tag = `${mode} ${end.kind} ${minutes} seed ${seed} ${d ? 'streets' : 'estimate'}`
                expect(p.pace?.gapM, tag).toBeCloseTo(gapOf(7, mode as any), 9)
                expect(nearestPair(places(p)), tag).toBeGreaterThanOrEqual(gapOf(7, mode as any) - 1e-6)
                expect(p.record.stops.length, tag).toBeLessThanOrEqual(p.pace!.cap)
                checked++
              }
            }
          }
        }
      }
      expect(checked).toBe(3 * 12 * (3 + 2 + 2) * 2)
    })
  })

  it('on the fastest streets, a walk\'s leg from each card to the next is at least 7.5 minutes, so a whole-minute running total shows 7 or more', async () => {
    await quietly(async () => {
      for (let seed = 1; seed <= 12; seed++) {
        const cands = pool(seed, 80, 2400)
        for (const end of [{ kind: 'open' }, { kind: 'start' }, { kind: 'destination', at: DEST, name: 'Empire State Building' }]) {
          const p = await solvePath({ ...base, mode: 'walk', end, minutes: end.kind === 'destination' ? null : 45, candidates: cands } as any, straightFast(), { paceMin: 7, paceSpaced: true })
          const stops = p.record.stops
          let shownBefore = 0
          for (let i = 0; i < stops.length; i++) {
            const arrive = stops[i].arriveMin
            if (i > 0) {
              expect(stops[i].leg.min, `seed ${seed} ${end.kind} stop ${i + 1}`).toBeGreaterThanOrEqual(7.5 - 0.05) // legs come rounded to a tenth
              // a host that rounds the running arrival to whole minutes shows the difference
              expect(Math.round(arrive) - shownBefore, `seed ${seed} ${end.kind} stop ${i + 1}, shown`).toBeGreaterThanOrEqual(7)
            }
            shownBefore = Math.round(arrive + stops[i].dwellMin)
          }
        }
      }
    })
  })

  it('a pool no larger than the cap is still spaced (1.11.0 handed it over whole)', async () => {
    await quietly(async () => {
      // 60 trees of about 36 kinds in a block 300 m across, 30 minutes at one a half minute: a cap of 60, a gap of 46 m
      const req = { ...base, mode: 'walk', end: { kind: 'open' }, minutes: 30, candidates: pool(2, 60, 300) } as any
      const alone = await solvePath(req, null, { paceMin: 0.5 })
      const on = await solvePath(req, null, { paceMin: 0.5, paceSpaced: true })
      expect(alone.pace!.cap).toBe(60)
      expect(new Set(req.candidates.map((x: any) => x.card)).size).toBeLessThan(60)
      expect(nearestPair(places(alone))).toBeLessThan(gapOf(0.5, 'walk'))
      expect(nearestPair(places(on))).toBeGreaterThanOrEqual(gapOf(0.5, 'walk'))
    })
  })

  it('transit counts the gap on the straight line too, at the walk\'s pace, the rides between cards not taken off', async () => {
    await quietly(async () => {
      for (let seed = 1; seed <= 6; seed++) {
        const cands = pool(seed, 60, 2400)
        const log: TransitRequest[] = []
        const req = { ...caseOf(DEST40).req, mode: 'transit', when: leaveAt, candidates: cands, minutes: 60 }
        const p = await solvePath(req, null, { transit: busCity(log), paceMin: 7, paceSpaced: true })
        expect(p.pace?.gapM).toBeCloseTo(644, 9)
        expect(nearestPair(places(p)), `seed ${seed}`).toBeGreaterThanOrEqual(644 - 1e-6)
        expect(p.record.stops.length).toBeLessThanOrEqual(p.pace!.cap)
      }
    })
  })
})

describe('on a line: one card a stretch, the one that adds the least', () => {
  // A straight line north from S to D, 2800 m, with a tight block of twelve trees by the start and one tree beside the line
  // every 250 m after it: 1.11.0's cap takes the block; spaced, the cards run the length of the line
  const S = { lat: 40.7, lon: -74.0 }
  const KX = 111320 * Math.cos((S.lat * Math.PI) / 180)
  const at = (northM: number, eastM: number) => ({ lat: S.lat + northM / 110540, lon: S.lon + eastM / KX })
  const D = at(2800, 0)
  const block = Array.from({ length: 12 }, (_, i) => ({ card: `block ${i}`, place: { id: `tree:b${i}`, ...at(60 + (i % 4) * 40, (Math.floor(i / 4) - 1) * 15) } }))
  const along = Array.from({ length: 10 }, (_, i) => ({ card: `along ${i}`, place: { id: `tree:a${i}`, ...at(400 + i * 250, 30 + (i % 3) * 20) } }))
  const lineReq = (over: Record<string, unknown> = {}): any => ({
    ...base, set: 'nyc-street-trees', start: S, end: { kind: 'destination', at: D, name: 'North' }, mode: 'walk', minutes: null, candidates: [...block, ...along], ...over,
  })
  // a street service that times every line on the straight line x 1.3 at 80 m a minute (the estimate's own numbers)
  const asEstimate = () => async (points: { lat: number; lon: number }[]) => ({
    legs: points.slice(1).map((p, i) => ({ m: meters(points[i], p) * 1.3, min: (meters(points[i], p) * 1.3) / 80 })),
    geometry: points.map((p) => [p.lon, p.lat] as [number, number]),
  })
  const northOf = (p: { lat: number }) => (p.lat - S.lat) * 110540

  it('1.11.0\'s cap takes its cards from the block by the start; spaced, one a stretch, start to end', async () => {
    await quietly(async () => {
      const alone = await solvePath(lineReq(), asEstimate(), { paceMin: 7 })
      const on = await solvePath(lineReq(), asEstimate(), { paceMin: 7, paceSpaced: true })
      const min = (2800 * 1.3) / 80 // 45.5
      expect(alone.pace!.base).toBe('timed')
      expect(alone.pace!.baseMin).toBeCloseTo(min, 6)
      expect(alone.pace!.cap).toBe(capOf(min, 7))
      expect(alone.pace!.cap).toBe(6)
      expect(keys(alone).filter((k: string) => k.startsWith('block')).length).toBeGreaterThanOrEqual(4)
      const stretch = 2800 / 6
      const ks = places(on).map((p: any) => Math.floor(northOf(p) / stretch))
      expect(new Set(ks).size, 'one a stretch').toBe(ks.length)
      // 2800 m holds at most five cards 644 m apart; the stretches are 467 m, so a card near a stretch's end can leave the
      // next one bare
      expect(ks.length).toBeGreaterThanOrEqual(4)
      expect(Math.max(...places(on).map(northOf)), 'the cards run the length of the line').toBeGreaterThan(2000)
      expect(keys(on).filter((k: string) => k.startsWith('block')).length).toBeLessThanOrEqual(1)
      expect(nearestPair(places(on))).toBeGreaterThanOrEqual(644)
    })
  })

  it('in each stretch the card kept is the one that adds the least, when it clears the gap', async () => {
    await quietly(async () => {
      // two trees in the third stretch (934 to 1400 m north): 25 m east of the line and 200 m east; the near one is kept
      const near = { card: 'near', place: { id: 'tree:near', ...at(1100, 25) } }
      const wide = { card: 'wide', place: { id: 'tree:wide', ...at(1150, 200) } }
      const cands = [wide, near]
      const req = lineReq({ candidates: cands })
      const kept = spaceCandidates(req, [], 6, gapOf(7, 'walk'))
      expect(kept.map((c) => c.card)).toEqual(['near'])
    })
  })

  it('through the player\'s own stops, the stretches run along the line through them', async () => {
    await quietly(async () => {
      const c = caseOf(DEST40)
      const cands = pool(5, 80, 2400)
      const p = await solvePath({ ...c.req, candidates: cands, vias: [V1, V2], minutes: null }, c.directions(), { paceMin: 7, paceSpaced: true })
      expect(p.pace!.gapM).toBeCloseTo(644, 9)
      expect(nearestPair(places(p))).toBeGreaterThanOrEqual(644)
      expect(p.record.stops.length).toBeLessThanOrEqual(p.pace!.cap)
      expect(p.record.stops.length).toBeGreaterThan(0)
    })
  })

  it('a line under paceMin carries no card, as 1.11.0', async () => {
    await quietly(async () => {
      const short = lineReq({ end: { kind: 'destination', at: at(300, 0), name: 'Near' } })
      const p = await solvePath(short, asEstimate(), { paceMin: 7, paceSpaced: true })
      expect(p.pace!.cap).toBe(0)
      expect(p.record.stops).toEqual([])
    })
  })
})

describe('no line: the minutes asked for, spread from the start', () => {
  it('open and back here: the first card nearest the start, then each the nearest at the gap or more, spread over the minutes', async () => {
    await quietly(async () => {
      const cands = pool(11, 120, 2400)
      for (const end of [{ kind: 'open' }, { kind: 'start' }]) {
        const req = { ...base, mode: 'walk', end, minutes: 30, candidates: cands } as any
        const alone = await solvePath(req, null, { paceMin: 7 })
        const on = await solvePath(req, null, { paceMin: 7, paceSpaced: true })
        expect(on.pace!.cap).toBe(4)
        expect(nearestPair(places(on)), end.kind).toBeGreaterThanOrEqual(644)
        expect(nearestPair(places(alone)), `${end.kind}: 1.11.0 bunches`).toBeLessThan(644)
        if (end.kind === 'open') {
          // the first card is the one nearest the start, as with no pace
          const nearest = [...cands].sort((a, b) => meters(START, a.place) - meters(START, b.place))[0]
          expect(on.record.stops[0].card).toBe(nearest.card)
          // the last stop's arrival runs on toward the minutes asked for, not bunched in the first few
          const last = on.record.stops[on.record.stops.length - 1]
          expect(last.arriveMin).toBeGreaterThan(alone.record.stops[alone.record.stops.length - 1].arriveMin)
        }
      }
    })
  })

  it('the open 30-minute case and its streets: spaced, capped at 4, every pair at the gap', async () => {
    await quietly(async () => {
      for (const name of [OPEN30, OPEN30S]) {
        const c = caseOf(name)
        const p = await solvePath(c.req, c.directions(), { paceMin: 7, paceSpaced: true })
        expect(p.record.stops.length, name).toBeLessThanOrEqual(4)
        expect(nearestPair(places(p)), name).toBeGreaterThanOrEqual(644)
      }
    })
  })
})

describe('transit\'s pick again at the rides\' pace keeps the gap', () => {
  it('a far destination by bus: the refill\'s cards are spaced too', async () => {
    await quietly(async () => {
      const kx = 111320 * Math.cos((START.lat * Math.PI) / 180)
      const far = { lat: START.lat + 4000 / 110540, lon: START.lon + 800 / kx }
      const cands = pool(3, 150, 5000, { lat: START.lat + 2000 / 110540, lon: START.lon + 400 / kx })
      const req = { ...base, mode: 'transit', when: leaveAt, end: { kind: 'destination', at: far, name: 'Far' }, minutes: 60, candidates: cands } as any
      const p = await solvePath(req, null, { transit: busCity([]), paceMin: 7, paceSpaced: true })
      expect(p.record.stops.length).toBeLessThanOrEqual(p.pace!.cap)
      expect(nearestPair(places(p))).toBeGreaterThanOrEqual(644)
    })
  })
})
