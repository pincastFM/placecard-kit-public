/**
 * 1.13.0's planner change, off: solvePath's opts.paceArrive and opts.paceAddMin are off until a host gives them, and
 * with them off every plan with paceMin and paceSpaced on is 1.12.0's. This file imports only what 1.12.0 has, so it
 * runs on 1.12.0 as well: its golden was written there (v1.12.0, 6f7318e, UPDATE_GOLDENS=1, this file alone) and must
 * match byte for byte. It holds 1.11.0's off cases (every path case on its own street service, every path case as a run,
 * three via lines, a destination with no minutes, and five cases by transit at two time rules) at paceMin 7 and at 3.5,
 * spaced, with the pace each plan counted, the street calls it made and a hash of the requests its router saw.
 */
import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { solvePath } from '../path/index'
import type { TransitItinerary, TransitRequest } from '../path/transit'
import { asJson, golden } from './golden'
import { MADE_AT, PATH_CASES, count, idFor } from './fixtures/path-cases'
import { busCity } from './fixtures/bus-city'

const caseOf = (name: string) => {
  const c = PATH_CASES.find((x) => x.name === name)
  if (!c) throw new Error(`no case ${name}`)
  return c
}
const strip = (r: any) => ({ ...r, id: null, madeAt: null })
const UTC9 = Date.UTC(2026, 10, 28, 9, 0)
const DAY = '2026-11-28'
const V1 = { lat: 40.74, lon: -73.987, label: 'Park' }
const V2 = { lat: 40.733, lon: -73.984, label: 'Corner' }
const OPEN30S = 'open, planned, 30 min, streets at 1.1'
const DEST40 = 'a destination, planned, 40 min, streets at 1.2'
const LOOP45S = 'back to the start, planned, 45 min, streets at 1.5'
const OPEN30 = 'open, planned, 30 min, on the estimate'
const LOOP45 = 'back to the start, planned, 45 min, on the estimate'

// The plans this file holds: [name, request, the street service's maker, by transit]
function offCases(): [string, any, (() => any) | null, boolean][] {
  const out: [string, any, (() => any) | null, boolean][] = []
  for (const c of PATH_CASES) out.push([c.name, c.req, c.directions, false])
  for (const c of PATH_CASES) out.push([`${c.name}, as a run`, { ...c.req, mode: 'run' }, c.directions, false])
  out.push(['a destination through two vias, streets at 1.2', { ...caseOf(DEST40).req, vias: [V1, V2] }, caseOf(DEST40).directions, false])
  out.push(['an open end through two vias, streets at 1.1', { ...caseOf(OPEN30S).req, vias: [V1, V2] }, caseOf(OPEN30S).directions, false])
  out.push(['a loop through two vias, streets at 1.5', { ...caseOf(LOOP45S).req, vias: [V1, V2] }, caseOf(LOOP45S).directions, false])
  out.push(['a destination, no minutes, streets at 1.2', { ...caseOf(DEST40).req, minutes: null }, caseOf(DEST40).directions, false])
  out.push(['a destination, no minutes, on the estimate', { ...caseOf(DEST40).req, minutes: null }, () => null, false])
  const whens: [string, any][] = [
    ['leave at 10:00', { kind: 'leaveAt', tz: 'UTC', date: DAY, at: 600, now: UTC9 }],
    ['arrive by 11:00', { kind: 'arriveBy', tz: 'UTC', date: DAY, at: 660, now: UTC9 }],
  ]
  const transit: [string, any][] = [
    [OPEN30, caseOf(OPEN30).req],
    [DEST40, caseOf(DEST40).req],
    [LOOP45, caseOf(LOOP45).req],
    ['a destination, no minutes', { ...caseOf(DEST40).req, minutes: null }],
    ['a destination through two vias', { ...caseOf(DEST40).req, vias: [V1, V2] }],
  ]
  for (const [name, req] of transit) for (const [w, when] of whens) out.push([`${name}, by transit, ${w}`, { ...req, mode: 'transit', when }, null, true])
  return out
}

const seen = (log: TransitRequest[]) => createHash('sha256').update(JSON.stringify(log)).digest('hex').slice(0, 16)
const rides = (p: any) => (p.transit ? p.transit.map((t: TransitItinerary | null) => (t ? [t.startTime, t.endTime, Math.round(t.m)] : null)) : p.transit ?? null)

async function runOff(req: any, directions: (() => any) | null, byTransit: boolean, opts: Record<string, unknown> = {}) {
  const log: TransitRequest[] = []
  count.calls = 0
  let result: unknown
  try {
    const p = await solvePath(req, directions ? directions() : null, byTransit ? { transit: busCity(log), ...opts } : opts)
    result = { record: strip(p.record), vias: p.vias ?? null, rides: rides(p), timingError: p.timingError, pace: p.pace ?? null }
  } catch (e: any) {
    result = { error: String(e?.message || e), code: e?.code ?? null }
  }
  return { streetCalls: count.calls, routerCalls: log.length, asked: seen(log), result }
}

async function quietly<T>(f: () => Promise<T>): Promise<T> {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.useFakeTimers({ now: new Date(MADE_AT), toFake: ['Date'] })
  try {
    return await f()
  } finally {
    vi.useRealTimers()
    quiet.mockRestore()
    vi.unstubAllGlobals()
  }
}

const PACES = [7, 3.5]

describe('no paceArrive and no paceAddMin: the spaced plans are 1.12.0\'s', () => {
  it('1.11.0\'s off cases at paceMin 7 and 3.5, spaced, match the golden written on 1.12.0', async () => {
    const out = await quietly(async () => {
      const rows: unknown[] = []
      let i = 0
      for (const paceMin of PACES) {
        for (const [name, req, directions, byTransit] of offCases()) {
          vi.stubGlobal('crypto', { randomUUID: () => idFor(i++) })
          rows.push({ name, paceMin, ...(await runOff(req, directions, byTransit, { paceMin, paceSpaced: true })) })
        }
      }
      return rows
    })
    expect(out).toHaveLength((PATH_CASES.length * 2 + 5 + 10) * PACES.length)
    golden('k1130-off.json', asJson(out))
  })

  it('paceArrive and paceAddMin left out, null, undefined, false or 0 each plan exactly as paceSpaced alone', async () => {
    await quietly(async () => {
      for (const [name, req, directions, byTransit] of offCases()) {
        const alone = await runOff(req, directions, byTransit, { paceMin: 7, paceSpaced: true })
        for (const paceArrive of [null, undefined, false]) {
          expect(await runOff(req, directions, byTransit, { paceMin: 7, paceSpaced: true, paceArrive }), `${name}, paceArrive ${paceArrive}`).toEqual(alone)
        }
        for (const paceAddMin of [null, undefined, 0]) {
          expect(await runOff(req, directions, byTransit, { paceMin: 7, paceSpaced: true, paceAddMin }), `${name}, paceAddMin ${paceAddMin}`).toEqual(alone)
        }
      }
    })
  })

  it('paceArrive and paceAddMin with no paceSpaced plan exactly as paceMin alone, and with no paceMin as no options', async () => {
    await quietly(async () => {
      for (const [name, req, directions, byTransit] of offCases()) {
        const capped = await runOff(req, directions, byTransit, { paceMin: 7 })
        expect(await runOff(req, directions, byTransit, { paceMin: 7, paceArrive: true, paceAddMin: 1.5 }), `${name}, capped`).toEqual(capped)
        const none = await runOff(req, directions, byTransit)
        expect(await runOff(req, directions, byTransit, { paceSpaced: true, paceArrive: true, paceAddMin: 1.5 }), `${name}, none`).toEqual(none)
      }
    })
  })
})
