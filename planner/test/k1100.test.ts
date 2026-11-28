/**
 * 1.10.0's planner change: how a transit path asks the host's router (solvePath's opts.transitAsk). Two parts, each
 * off until a host gives it: a leg shorter than walkUnderM metres in a straight line is walked on an estimate of the
 * router's own walks and not asked (walk), and an arrive by the router finds no way for is asked again as leave at
 * (arriveByRetry). With neither the router is asked as in 1.9.0: the "no transitAsk" block's plans, and the requests
 * the router saw, were written as a golden on the kit at 1.9.0 (4e3e2ec, UPDATE_GOLDENS=1, that block alone) and must
 * match byte for byte. This file reads 1.10.0's exports through the module object so that block runs on 1.9.0 too.
 */
import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { solvePath } from '../path/index'
import { meters } from '../path/geo'
import * as T from '../path/transit'
import type { TransitItinerary, TransitRequest, TransitRouter } from '../path/transit'
import { resolveWhen } from '../path/when'
import { validateRecord } from '../record'
import { asJson, golden } from './golden'
import { MADE_AT, PATH_CASES, START } from './fixtures/path-cases'

const caseReq = (name: string): any => {
  const c = PATH_CASES.find((x) => x.name === name)
  if (!c) throw new Error(`no case ${name}`)
  return { ...c.req }
}
const strip = (r: any) => ({ ...r, id: null, madeAt: null })
const UTC9 = Date.UTC(2026, 10, 28, 9, 0) // 9:00 AM UTC, now in every request here
const DAY = '2026-11-28'
const V1 = { lat: 40.74, lon: -73.987, label: 'Park' }
const V2 = { lat: 40.733, lon: -73.984, label: 'Corner' }
const OPEN30 = 'open, planned, 30 min, on the estimate'
const DEST40 = 'a destination, planned, 40 min, streets at 1.2'
const LOOP45 = 'back to the start, planned, 45 min, on the estimate'
const asked = (q: TransitRequest) => Date.parse(`${q.date}T${q.time}Z`)
const toSecond = (ms: number) => Math.floor(ms / 1000) * 1000
const leaveAt = (at = 600) => ({ kind: 'leaveAt', tz: 'UTC', date: DAY, at, now: UTC9 })
const arriveBy = (at = 660) => ({ kind: 'arriveBy', tz: 'UTC', date: DAY, at, now: UTC9 })

// A city as a router, on a UTC clock: under 400 m (times 1.3 for the street) on foot at 80 m a minute; further, two
// minutes to a line that leaves every ten minutes and rides the street at 300 m a minute. Each answer carries a worse
// way too, so the pick is tested. gappy: an arrive by of 100 to 300 m in a straight line finds nothing, as OTP's often
// does. log: every request, in order.
function city(log: TransitRequest[], gappy = false): TransitRouter {
  const walk = 2 * 60000
  const every = 10 * 60000
  return async (req) => {
    log.push(req)
    const d = meters(req.from, req.to)
    if (gappy && req.arriveBy && d >= 100 && d < 300) return []
    const m = d * 1.3
    const t = asked(req)
    const line: [number, number][] = [[req.from.lon, req.from.lat], [req.to.lon, req.to.lat]]
    if (m < 400 * 1.3) {
      const foot = Math.round((m / 80) * 60000)
      const at = req.arriveBy ? t - foot : t
      return [
        { m, min: foot / 60000, startTime: at, endTime: at + foot, walkM: m, waitMin: 0, transfers: 0, legs: [], geometry: line },
        { m, min: foot / 30000, startTime: at - foot, endTime: at + foot, walkM: m, waitMin: 0, transfers: 0, legs: [], geometry: line },
      ]
    }
    const ride = Math.round((m / 300) * 60000)
    const way = (board: number): TransitItinerary => ({
      m, min: (walk + ride) / 60000, startTime: board - walk, endTime: board + ride, walkM: 150, waitMin: 0, transfers: 1, legs: [], geometry: line,
    })
    if (!req.arriveBy) {
      const board = Math.ceil((t + walk) / every) * every
      return [way(board + every), way(board)]
    }
    const board = Math.floor((t - ride) / every) * every
    return [way(board - every), way(board)]
  }
}

// What a plan shows of its rides, and the requests the router saw, as a short hash
const rides = (p: any) => (p.transit ? p.transit.map((t: TransitItinerary | null) => (t ? [t.startTime, t.endTime, Math.round(t.m)] : null)) : p.transit)
const seen = (log: TransitRequest[]) => createHash('sha256').update(JSON.stringify(log)).digest('hex').slice(0, 16)

async function run(req: any, gappy: boolean, opts: Record<string, unknown> = {}) {
  const log: TransitRequest[] = []
  let result: unknown
  try {
    const p = await solvePath(req, null, { transit: city(log, gappy), ...opts })
    result = { record: strip(p.record), vias: p.vias ?? null, rides: rides(p), timingError: p.timingError }
  } catch (e: any) {
    result = { error: String(e?.message || e), code: e?.code ?? null, earliest: e?.earliestArrival ?? null }
  }
  return { calls: log.length, asked: seen(log), result }
}

// Every path case by transit (its own mode set aside), leaving at 10:00, arriving by 11:00 and leaving now, on a router
// that always answers, and arriving by 11:00 again on one that finds nothing for short arrive-bys (it answers every
// leave at as the other does); and two cases through the player's vias
function variants(): [string, any, boolean][] {
  const out: [string, any, boolean][] = []
  const whens: [string, any][] = [['leave at 10:00', leaveAt()], ['arrive by 11:00', arriveBy()], ['leave now', { kind: 'now', tz: 'UTC', now: UTC9 }]]
  const reqs: [string, any][] = PATH_CASES.map((c) => [c.name, { ...c.req, mode: 'transit' }])
  reqs.push(['a loop through two vias', { ...caseReq(LOOP45), mode: 'transit', vias: [V1, V2] }])
  reqs.push(['an open end through two vias', { ...caseReq(OPEN30), mode: 'transit', vias: [V1, V2] }])
  for (const [name, req] of reqs) {
    for (const [w, when] of whens) out.push([`${name}, ${w}, always`, { ...req, when }, false])
    out.push([`${name}, arrive by 11:00, gappy`, { ...req, when: arriveBy() }, true])
  }
  return out
}

describe('no transitAsk: the plans and the router\'s requests are 1.9.0\'s', () => {
  it('every path case by transit, three time rules, two routers, and two via cases, match the golden written on 1.9.0', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.useFakeTimers({ now: new Date(MADE_AT), toFake: ['Date'] })
    const out: unknown[] = []
    try {
      for (const [name, req, gappy] of variants()) out.push({ name, ...(await run(req, gappy)) })
    } finally {
      vi.useRealTimers()
      quiet.mockRestore()
    }
    expect(out).toHaveLength((PATH_CASES.length + 2) * 4)
    golden('k1100-transit.json', asJson(out))
  })

  it('transitAsk null, {}, walkUnderM 0 or null, and arriveByRetry false each plan exactly as none', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.useFakeTimers({ now: new Date(MADE_AT), toFake: ['Date'] })
    try {
      const picks = variants().filter(([name]) => /^(open, planned, 30 min, on the estimate|a destination, planned, 40 min, streets at 1\.2|back to the start, planned, 45 min, on the estimate|an open end through two vias),/.test(name))
      expect(picks).toHaveLength(16)
      for (const [name, req, gappy] of picks) {
        const none = await run(req, gappy)
        for (const transitAsk of [null, {}, { walkUnderM: 0 }, { walkUnderM: null }, { arriveByRetry: false }, { walkUnderM: 0, arriveByRetry: false, walk: { baseS: 1, sPerM: 1, baseM: 1, mPerM: 1 } }]) {
          expect(await run(req, gappy, { transitAsk }), `${name}, ${JSON.stringify(transitAsk)}`).toEqual(none)
        }
      }
    } finally {
      vi.useRealTimers()
      quiet.mockRestore()
    }
  })
})

describe('walkUnderM: a short leg is walked on the estimate, and the router is not asked', () => {
  it('TRANSIT_WALK is the fit on OpenTripPlanner\'s own walks, and the planner entry exports it', async () => {
    expect(T.TRANSIT_WALK).toEqual({ baseS: 23, sPerM: 1.15, baseM: 18, mPerM: 1.31 })
    const entry: any = await import('../index')
    expect(entry.TRANSIT_WALK).toBe(T.TRANSIT_WALK)
  })

  it('leave at: no leg under the floor reaches the router; each walked leg is one straight WALK leg on the estimate', async () => {
    const req = { ...caseReq(DEST40), mode: 'transit', when: leaveAt() }
    const log: TransitRequest[] = []
    const p = await solvePath(req, null, { transit: city(log), transitAsk: { walkUnderM: 400 } })
    expect(validateRecord(p.record)).toEqual({ ok: true, errors: [] })
    expect(p.record.totals.timing).toBe('route')
    for (const q of log) expect(meters(q.from, q.to)).toBeGreaterThanOrEqual(400)
    const all: TransitRequest[] = []
    await solvePath(req, null, { transit: city(all) })
    expect(all.some((q) => meters(q.from, q.to) < 400)).toBe(true)
    expect(log.length).toBeLessThan(all.length)
    let walked = 0
    for (const t of p.transit!) {
      if (!t || t.legs.length !== 1 || t.legs[0].from.name !== 'Origin') continue
      walked++
      const leg = t.legs[0]
      const d = meters({ lat: leg.from.lat, lon: leg.from.lon }, { lat: leg.to.lat, lon: leg.to.lon })
      expect(d).toBeLessThan(400)
      const s = Math.round(23 + 1.15 * d)
      expect([t.endTime - t.startTime, t.min, t.m, t.walkM, t.waitMin, t.transfers]).toEqual([s * 1000, s / 60, Math.round(18 + 1.31 * d), Math.round(18 + 1.31 * d), 0, 0])
      expect(leg).toMatchObject({ mode: 'WALK', ride: false, route: null, headsign: null, stops: 0, steps: [], to: { name: 'Destination', stop: null, stopId: null, platform: null } })
      expect(t.geometry).toEqual([[leg.from.lon, leg.from.lat], [leg.to.lon, leg.to.lat]])
      expect(t.startTime % 1000).toBe(0)
    }
    expect(walked).toBe(p.record.stops.length) // the cards are a short walk apart, the destination a ride away
  })

  it('the timer: a walked leg leaves at the time asked, to the second; arrive by, it arrives then; a host\'s own fit is used', async () => {
    const router = vi.fn(async () => [] as TransitItinerary[])
    const near = { lat: START.lat + 0.002, lon: START.lon } // about 222 m north
    const d = meters(START, near)
    const leave = resolveWhen(leaveAt() as any, 30)
    const a = T.transitTimer(router, leave, 5, new Set(), false, T.readTransitAsk({ walkUnderM: 300 }))
    await a.directions([START, near])
    const [ta] = a.state.last!.trips
    expect(ta!.startTime).toBe(toSecond(leave.startMs))
    expect(ta!.endTime - ta!.startTime).toBe(Math.round(23 + 1.15 * d) * 1000)
    const by = resolveWhen(arriveBy() as any, 60)
    const fit = { baseS: 10, sPerM: 2, baseM: 0, mPerM: 1 }
    const b = T.transitTimer(router, by, 5, new Set(), false, T.readTransitAsk({ walkUnderM: 300, walk: fit }))
    const timed = await b.directions([START, near])
    const [tb] = b.state.last!.trips
    expect(tb!.endTime).toBe(by.deadlineMs)
    expect(tb!.endTime - tb!.startTime).toBe(Math.round(10 + 2 * d) * 1000)
    expect(tb!.m).toBe(Math.round(d))
    expect(timed.timing).toBe('route')
    const now = resolveWhen({ kind: 'now', tz: 'UTC', now: UTC9 + 1234 } as any, 30) // now, between two seconds
    const c = T.transitTimer(router, now, 5, new Set(), false, T.readTransitAsk({ walkUnderM: 300 }))
    await c.directions([START, near])
    expect(c.state.last!.trips[0]!.startTime).toBe(UTC9 + 1000)
    expect(router).not.toHaveBeenCalled()
  })

  it('a leg at or over the floor is asked; under 1 m (the same place) is never asked, as before', async () => {
    const log: TransitRequest[] = []
    const far = { lat: START.lat + 0.006, lon: START.lon } // about 667 m
    const t = T.transitTimer(city(log), resolveWhen(leaveAt() as any, 30), 5, new Set(), false, T.readTransitAsk({ walkUnderM: meters(START, far) }))
    await t.directions([START, START, far])
    expect(log).toHaveLength(1)
    expect(t.state.last!.trips[0]).toBe(null)
  })

  it('an open plan in a city of short hops asks the router nothing at all', async () => {
    const log: TransitRequest[] = []
    const p = await solvePath({ ...caseReq(OPEN30), mode: 'transit', when: leaveAt() }, null, { transit: city(log), transitAsk: { walkUnderM: 400 } })
    expect(log).toHaveLength(0)
    expect(p.record.totals.timing).toBe('route')
    expect(p.record.stops.length).toBeGreaterThan(0)
  })
})

describe('arriveByRetry: an arrive by with no way is asked again as leave at', () => {
  const far = { lat: START.lat + 0.0045, lon: START.lon } // about 500 m
  const walkS = Math.round(23 + 1.15 * meters(START, far))
  // arrive by: nothing; leave at: a way leaving at the time asked and taking dur(seconds of walk) ms
  const leaveOnly = (dur: number, log: TransitRequest[]) => async (q: TransitRequest): Promise<TransitItinerary[]> => {
    log.push(q)
    if (q.arriveBy) return []
    const t = asked(q)
    return [{ m: 600, min: dur / 60000, startTime: t, endTime: t + dur, walkM: 600, waitMin: 0, transfers: 0, legs: [], geometry: [] }]
  }
  const by = () => resolveWhen(arriveBy() as any, 60)

  it('half the walk before the time first: a way that arrives by the time is kept', async () => {
    const log: TransitRequest[] = []
    const w = by()
    const t = T.transitTimer(leaveOnly(0.4 * walkS * 1000, log), w, 5, new Set(), false, T.readTransitAsk({ arriveByRetry: true }))
    await t.directions([START, far])
    expect(log.map((q) => q.arriveBy)).toEqual([true, false])
    expect(asked(log[1])).toBe(w.deadlineMs! - Math.ceil(0.5 * walkS) * 1000)
    const [trip] = t.state.last!.trips
    expect(trip!.endTime).toBeLessThanOrEqual(w.deadlineMs! + 60000)
    expect(t.state.last!.endMs).toBe(trip!.endTime)
  })

  it('then a quarter more than the walk before it, when the first comes in late', async () => {
    const log: TransitRequest[] = []
    const w = by()
    const t = T.transitTimer(leaveOnly(walkS * 1000, log), w, 5, new Set(), false, T.readTransitAsk({ arriveByRetry: true }))
    await t.directions([START, far])
    expect(log.map((q) => q.arriveBy)).toEqual([true, false, false])
    expect(asked(log[2])).toBe(w.deadlineMs! - Math.ceil(1.25 * walkS) * 1000)
    expect(t.state.last!.trips[0]!.endTime).toBe(w.deadlineMs! - Math.ceil(1.25 * walkS) * 1000 + walkS * 1000)
  })

  it('a way inside the minute\'s grace is kept; later than that, it throws as before, after the two asks', async () => {
    const w = by()
    const grace: TransitRequest[] = []
    const ok = T.transitTimer(leaveOnly(Math.ceil(0.5 * walkS) * 1000 + 60000, grace), w, 5, new Set(), false, T.readTransitAsk({ arriveByRetry: true }))
    await ok.directions([START, far])
    expect(ok.state.last!.trips[0]!.endTime).toBe(w.deadlineMs! + 60000)
    const log: TransitRequest[] = []
    const late = T.transitTimer(leaveOnly(3 * walkS * 1000, log), w, 5, new Set(), false, T.readTransitAsk({ arriveByRetry: true }))
    await expect(late.directions([START, far])).rejects.toThrow('transit: no way for leg 1 of 1')
    expect(log).toHaveLength(3)
  })

  it('without it, one ask and the same throw; with it, a way the arrive by found stands and leave at is never retried', async () => {
    const w = by()
    const log: TransitRequest[] = []
    const off = T.transitTimer(leaveOnly(60000, log), w, 5, new Set(), false, null)
    await expect(off.directions([START, far])).rejects.toThrow('transit: no way for leg 1 of 1')
    expect(log).toHaveLength(1)
    const found: TransitRequest[] = []
    const on = T.transitTimer(city(found), w, 5, new Set(), false, T.readTransitAsk({ arriveByRetry: true }))
    await on.directions([START, far])
    expect(found.map((q) => q.arriveBy)).toEqual([true])
    const none: TransitRequest[] = []
    const leave = T.transitTimer(async (q) => { none.push(q); return [] }, resolveWhen(leaveAt() as any, 30), 5, new Set(), false, T.readTransitAsk({ arriveByRetry: true }))
    await expect(leave.directions([START, far])).rejects.toThrow('transit: no way for leg 1 of 1')
    expect(none).toHaveLength(1)
  })

  it('through solvePath: a plan the gappy router left on the estimate is timed, and arrives by the time', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const req = { ...caseReq(DEST40), mode: 'transit', when: arriveBy() }
      const before = await solvePath(req, null, { transit: city([], true) })
      expect(before.record.totals.timing).toBe('estimate')
      expect(before.timingError).toMatch(/^transit: no way for leg/)
      const p = await solvePath(req, null, { transit: city([], true), transitAsk: { arriveByRetry: true } })
      expect(validateRecord(p.record)).toEqual({ ok: true, errors: [] })
      expect([p.record.totals.timing, p.timingError]).toEqual(['route', null])
      const end = Date.parse(`${p.record.clock!.date}T00:00:00Z`) + (p.record.clock!.startAt + p.record.finish!.arriveMin) * 60000
      expect(end).toBeLessThanOrEqual(Date.UTC(2026, 10, 28, 11, 1))
      const both = await solvePath(req, null, { transit: city([], true), transitAsk: { arriveByRetry: true, walkUnderM: 400 } })
      expect([both.record.totals.timing, both.timingError]).toEqual(['route', null])
    } finally {
      quiet.mockRestore()
    }
  })
})

describe('transitAsk is read, or it throws naming the field', () => {
  const req = () => ({ ...caseReq(OPEN30), mode: 'transit', when: leaveAt() })
  const bad: [unknown, string][] = [
    ['400', 'opts.transitAsk: { walkUnderM?, walk?, arriveByRetry? }'],
    [[400], 'opts.transitAsk: { walkUnderM?, walk?, arriveByRetry? }'],
    [{ walkUnderM: -1 }, 'opts.transitAsk.walkUnderM: metres, a number 0 or more'],
    [{ walkUnderM: '400' }, 'opts.transitAsk.walkUnderM: metres, a number 0 or more'],
    [{ walkUnderM: Infinity }, 'opts.transitAsk.walkUnderM: metres, a number 0 or more'],
    [{ walk: { baseS: 23, sPerM: 1.15, baseM: 18 } }, 'opts.transitAsk.walk: { baseS, sPerM, baseM, mPerM }, each a number 0 or more'],
    [{ walk: { baseS: -1, sPerM: 1.15, baseM: 18, mPerM: 1.31 } }, 'opts.transitAsk.walk: { baseS, sPerM, baseM, mPerM }, each a number 0 or more'],
    [{ arriveByRetry: 'yes' }, 'opts.transitAsk.arriveByRetry: true or false'],
  ]
  for (const [transitAsk, msg] of bad) {
    it(`${JSON.stringify(transitAsk)}: ${msg}`, async () => {
      await expect(solvePath(req(), null, { transit: city([]), transitAsk: transitAsk as any })).rejects.toThrow(msg)
    })
  }
  it('readTransitAsk fills in the fit and the switches', () => {
    expect(T.readTransitAsk(undefined)).toBe(null)
    expect(T.readTransitAsk({})).toEqual({ walkUnderM: null, walk: T.TRANSIT_WALK, arriveByRetry: false })
    expect(T.readTransitAsk({ walkUnderM: 400, arriveByRetry: true })).toEqual({ walkUnderM: 400, walk: T.TRANSIT_WALK, arriveByRetry: true })
  })
})
