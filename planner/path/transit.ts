// Transit (1.7.0): the router the host injects, as it injects Directions, and two pure helpers for
// an OpenTripPlanner 2.x server: buildOtpPlanQuery (the GraphQL plan query for one leg) and
// otpPlanToLegs (its answer as the kit's legs, with each ride's route, color, headsign and stops).
// The kit holds no key and fetches nothing (CONTRACT.md section 9): the host's router sends the
// query from its own server, with its own base URL and secret, and hands back the mapped answer:
//
//   const transit: TransitRouter = async (req) => otpPlanToLegs(await signedPost(OTP_URL, buildOtpPlanQuery(req)))
//
// solvePath times a transit path with it, one leg at a time (each leg leaves when the one before
// it arrives and the stop's minutes are up; an arrive by is solved back from its time), and its
// times are the record's: totals.timing 'route'. The rides themselves go beside the record (PathPlan
// transit), never into its stops.
//
// 1.10.0: how the timer asks the router (TransitAsk), each part off until a host gives it: a leg
// shorter than walkUnderM in a straight line is walked on an estimate of the router's own walks, and
// not asked; an arrive by the router finds no way for is asked again as leave at (arriveByRetry).
import { meters } from './geo'
import type { LatLon, Leg, TimedWalk } from './types'
import type { ResolvedWhen } from './when'
import { wallOf } from './when'

/** One leg the planner asks the router for, on the place's clock */
export interface TransitRequest {
  from: LatLon
  to: LatLon
  date: string      // YYYY-MM-DD on tz's clock
  time: string      // HH:MM:SS on tz's clock
  arriveBy: boolean // true: arrive at `to` by date and time; false: leave `from` then
  tz: string        // the clock date and time are read on (OTP reads them on its own feed's)
  numItineraries?: number // how many to ask for; 3 when left out
  walkSpeed?: number      // 1.8.0: the walk's speed in m/s (a host's pace on the walks between rides); OTP's own when left out
}

export interface TransitPlace {
  name: string | null
  lat: number
  lon: number
  stop: string | null     // the stop's name, on a ride's ends
  stopId: string | null   // its GTFS id
  platform: string | null
}

export interface TransitRoute {
  shortName: string | null
  longName: string | null
  color: string | null     // a CSS color, '#RRGGBB'
  textColor: string | null
  agency: string | null
}

export interface TransitStep {
  m: number
  relativeDirection: string | null
  absoluteDirection: string | null
  streetName: string | null
  lat: number
  lon: number
}

/** One leg of a trip: the kit's { m, min }, and what the rider needs to follow it */
export interface TransitLeg extends Leg {
  mode: string            // OTP's: WALK, BUS, SUBWAY, RAIL, TRAM, FERRY and so on
  ride: boolean           // a vehicle, not WALK or BICYCLE
  route: TransitRoute | null
  headsign: string | null
  from: TransitPlace
  to: TransitPlace
  startTime: number       // ms since 1970
  endTime: number
  stops: number           // stops ridden past, between from and to
  geometry: [number, number][] // [lon, lat], decoded from OTP's polyline
  steps: TransitStep[]
}

/** One way from a leg's start to its end: its legs, and its own { m, min } */
export interface TransitItinerary extends Leg {
  startTime: number
  endTime: number
  walkM: number
  waitMin: number
  transfers: number
  legs: TransitLeg[]
  geometry: [number, number][]
}

/** The host's transit router: one leg asked, the ways found (otpPlanToLegs' answer), best first or not */
export type TransitRouter = (req: TransitRequest) => Promise<TransitItinerary[]>

/** 1.10.0: a walk's estimate on the straight line between two points: seconds baseS + sPerM a metre,
 *  the path's metres baseM + mPerM a metre */
export interface TransitWalkFit {
  baseS: number
  sPerM: number
  baseM: number
  mPerM: number
}

/** 1.10.0: OpenTripPlanner's own walks, fitted on the straight line (535 walks from the New York and
 *  San Francisco graphs, within 3 percent of OTP's total on each set): 23 s + 1.15 s a metre, the path
 *  18 m + 1.31 m a metre. Used only when a TransitAsk asks for it. */
export const TRANSIT_WALK: TransitWalkFit = { baseS: 23, sPerM: 1.15, baseM: 18, mPerM: 1.31 }

/** 1.10.0: how the timer asks the router. Each part is off until it is given; with none (or no
 *  TransitAsk) the router is asked as in 1.9.0, every leg, once. */
export interface TransitAsk {
  /** a leg shorter than this many metres in a straight line is walked on `walk`'s estimate and the
   *  router is not asked: one WALK leg from 'Origin' to 'Destination', a straight line, leaving at the
   *  time (arrive by: arriving at it), as otpPlanToLegs reads OTP's walks. 0 or null: every leg is asked */
  walkUnderM?: number | null
  /** the walk's estimate for those legs and for arriveByRetry's leads; TRANSIT_WALK when left out */
  walk?: TransitWalkFit | null
  /** an arrive by the router finds no way for is asked again as leave at, half the leg's walk before
   *  the time, then a quarter more than its walk before it; a way that arrives by the time (with the
   *  minute's grace every arrive by has) is kept, the one that leaves last. Without a way it throws, as
   *  before. What an arrive by means does not change: only how a leg's way is found */
  arriveByRetry?: boolean | null
}

/** A TransitAsk read: every part set, the walk's fit filled in */
export interface TransitAskRead { walkUnderM: number | null; walk: TransitWalkFit; arriveByRetry: boolean }

/** A TransitAsk as solvePath reads it, or null for none: throws naming the field it cannot read */
export function readTransitAsk(how: unknown, where = 'transitAsk'): TransitAskRead | null {
  if (how == null) return null
  if (typeof how !== 'object' || Array.isArray(how)) throw new Error(`${where}: { walkUnderM?, walk?, arriveByRetry? }`)
  const h = how as TransitAsk
  const under = h.walkUnderM == null ? null : h.walkUnderM
  if (under !== null && !(typeof under === 'number' && Number.isFinite(under) && under >= 0)) throw new Error(`${where}.walkUnderM: metres, a number 0 or more`)
  let walk = TRANSIT_WALK
  if (h.walk != null) {
    const w = h.walk as any
    const keys = ['baseS', 'sPerM', 'baseM', 'mPerM']
    if (typeof w !== 'object' || !keys.every((k) => typeof w[k] === 'number' && Number.isFinite(w[k]) && w[k] >= 0)) throw new Error(`${where}.walk: { baseS, sPerM, baseM, mPerM }, each a number 0 or more`)
    walk = { baseS: w.baseS, sPerM: w.sPerM, baseM: w.baseM, mPerM: w.mPerM }
  }
  if (h.arriveByRetry != null && typeof h.arriveByRetry !== 'boolean') throw new Error(`${where}.arriveByRetry: true or false`)
  return { walkUnderM: under, walk, arriveByRetry: h.arriveByRetry === true }
}

// ── OpenTripPlanner 2.x ─────────────────────────────────────────────────────────

// The GTFS GraphQL API's plan query (OTP 2.x), walking and transit only: never a car
export const OTP_PLAN_QUERY = `query PlacecardPlan($fromLat: Float!, $fromLon: Float!, $toLat: Float!, $toLon: Float!, $date: String!, $time: String!, $arriveBy: Boolean!, $numItineraries: Int!) {
  plan(
    from: { lat: $fromLat, lon: $fromLon }
    to: { lat: $toLat, lon: $toLon }
    date: $date
    time: $time
    arriveBy: $arriveBy
    numItineraries: $numItineraries
    transportModes: [{ mode: WALK }, { mode: TRANSIT }]
  ) {
    itineraries {
      startTime
      endTime
      duration
      walkDistance
      waitingTime
      legs {
        mode
        startTime
        endTime
        duration
        distance
        headsign
        from { name lat lon stop { gtfsId name platformCode } }
        to { name lat lon stop { gtfsId name platformCode } }
        legGeometry { points }
        route { shortName longName color textColor agency { name } }
        intermediateStops { name }
        steps { distance relativeDirection absoluteDirection streetName lat lon }
      }
    }
  }
}`

// 1.8.0: the same query with the walk's speed (m/s) set, for a host that paces its walks; a request without
// walkSpeed sends OTP_PLAN_QUERY exactly as 1.7.0 did
export const OTP_PLAN_QUERY_WALK_SPEED = OTP_PLAN_QUERY
  .replace('$numItineraries: Int!) {', '$numItineraries: Int!, $walkSpeed: Float!) {')
  .replace('    numItineraries: $numItineraries\n', '    numItineraries: $numItineraries\n    walkSpeed: $walkSpeed\n')

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/
const isLatLon = (p: any) => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180

/** The OTP 2.x GraphQL plan query for one leg: POST it as JSON. Throws one TypeError listing what is wrong. */
export function buildOtpPlanQuery(input: TransitRequest): { query: string; variables: Record<string, unknown> } {
  const errs: string[] = []
  const i = (input || {}) as any
  if (!isLatLon(i.from)) errs.push('from: not { lat, lon }')
  if (!isLatLon(i.to)) errs.push('to: not { lat, lon }')
  if (typeof i.date !== 'string' || !DATE_RE.test(i.date)) errs.push('date: not YYYY-MM-DD')
  if (typeof i.time !== 'string' || !TIME_RE.test(i.time)) errs.push('time: not HH:MM:SS')
  if (typeof i.arriveBy !== 'boolean') errs.push('arriveBy: not true or false')
  const n = i.numItineraries === undefined ? 3 : i.numItineraries
  if (!Number.isInteger(n) || n < 1) errs.push('numItineraries: a whole number, 1 or more')
  const ws = i.walkSpeed
  if (ws !== undefined && !(typeof ws === 'number' && Number.isFinite(ws) && ws > 0)) errs.push('walkSpeed: m/s, above 0')
  if (errs.length) throw new TypeError(`buildOtpPlanQuery: ${errs.join('; ')}`)
  const variables: Record<string, unknown> = {
    fromLat: i.from.lat, fromLon: i.from.lon, toLat: i.to.lat, toLon: i.to.lon,
    date: i.date, time: i.time.length === 5 ? `${i.time}:00` : i.time, arriveBy: i.arriveBy, numItineraries: n,
  }
  if (ws === undefined) return { query: OTP_PLAN_QUERY, variables }
  return { query: OTP_PLAN_QUERY_WALK_SPEED, variables: { ...variables, walkSpeed: ws } }
}

const num = (x: unknown, or = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : or)
const str = (x: unknown) => (typeof x === 'string' && x !== '' ? x : null)
const css = (x: unknown) => {
  const s = typeof x === 'string' ? x.trim() : ''
  if (/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return s.startsWith('#') ? s : `#${s}`
  return null
}
const NOT_RIDES = ['WALK', 'BICYCLE', 'CAR', 'SCOOTER']

function place(p: any): TransitPlace {
  const s = p && p.stop
  return {
    name: str(p && p.name), lat: num(p && p.lat), lon: num(p && p.lon),
    stop: str(s && s.name), stopId: str(s && s.gtfsId), platform: str(s && s.platformCode),
  }
}

function joinLines(lines: [number, number][][]): [number, number][] {
  const out: [number, number][] = []
  for (const line of lines) {
    for (const [i, p] of line.entries()) {
      const prev = out[out.length - 1]
      if (i === 0 && prev && prev[0] === p[0] && prev[1] === p[1]) continue
      out.push(p)
    }
  }
  return out
}

/**
 * An OTP 2.x plan answer (the GraphQL body { data, errors }, or its data) as the kit's legs: each
 * itinerary's { m, min } and its legs, each with its own { m, min }, mode, route (short and long
 * name, '#RRGGBB' colors, agency), headsign, from and to (stop names, ids, platforms), start and
 * end times (ms), stops ridden past, the line decoded to [lon, lat], and the turn-by-turn steps.
 * An itinerary without both times is left out. Throws on a GraphQL error with no plan.
 */
export function otpPlanToLegs(response: unknown): TransitItinerary[] {
  const body = (response || {}) as any
  const data = body.data !== undefined ? body.data : body
  const plan = data && data.plan
  if (!plan) {
    const why = Array.isArray(body.errors) && body.errors.length ? String(body.errors[0]?.message || 'an error') : 'no plan in the answer'
    throw new Error(`OTP: ${why}`)
  }
  const out: TransitItinerary[] = []
  for (const it of Array.isArray(plan.itineraries) ? plan.itineraries : []) {
    if (!it || !Number.isFinite(it.startTime) || !Number.isFinite(it.endTime)) continue
    const legs: TransitLeg[] = (Array.isArray(it.legs) ? it.legs : []).map((l: any) => {
      const mode = str(l && l.mode) || 'WALK'
      const start = num(l && l.startTime)
      const end = num(l && l.endTime)
      const r = l && l.route
      return {
        m: num(l && l.distance),
        min: end > start ? (end - start) / 60000 : num(l && l.duration) / 60,
        mode,
        ride: !NOT_RIDES.includes(mode),
        route: r ? { shortName: str(r.shortName), longName: str(r.longName), color: css(r.color), textColor: css(r.textColor), agency: str(r.agency && r.agency.name) } : null,
        headsign: str(l && l.headsign),
        from: place(l && l.from),
        to: place(l && l.to),
        startTime: start,
        endTime: end,
        stops: Array.isArray(l && l.intermediateStops) ? l.intermediateStops.length : 0,
        geometry: decodePolyline(l && l.legGeometry && l.legGeometry.points),
        steps: (Array.isArray(l && l.steps) ? l.steps : []).map((s: any) => ({
          m: num(s && s.distance), relativeDirection: str(s && s.relativeDirection), absoluteDirection: str(s && s.absoluteDirection),
          streetName: str(s && s.streetName), lat: num(s && s.lat), lon: num(s && s.lon),
        })),
      }
    })
    const rides = legs.filter((l) => l.ride).length
    out.push({
      m: legs.reduce((a, l) => a + l.m, 0),
      min: (it.endTime - it.startTime) / 60000,
      startTime: it.startTime,
      endTime: it.endTime,
      walkM: num(it.walkDistance),
      waitMin: num(it.waitingTime) / 60,
      transfers: Math.max(0, rides - 1),
      legs,
      geometry: joinLines(legs.map((l) => l.geometry)),
    })
  }
  return out
}

/** A Google encoded polyline (OTP's legGeometry.points) as [lon, lat] points; precision 5 unless given */
export function decodePolyline(encoded: unknown, precision = 5): [number, number][] {
  if (typeof encoded !== 'string' || !encoded) return []
  const factor = Math.pow(10, precision)
  const out: [number, number][] = []
  let index = 0
  let lat = 0
  let lon = 0
  const next = () => {
    let shift = 0
    let result = 0
    let byte: number
    do {
      if (index >= encoded.length) return null
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)
    return result & 1 ? ~(result >> 1) : result >> 1
  }
  while (index < encoded.length) {
    const dLat = next()
    const dLon = next()
    if (dLat === null || dLon === null) break // a cut-off string: the points decoded so far
    lat += dLat
    lon += dLon
    out.push([lon / factor, lat / factor])
  }
  return out
}

// ── Timing a line by transit (solvePath's) ──────────────────────────────────────

export interface TransitChain {
  points: LatLon[]
  trips: (TransitItinerary | null)[] // one a leg; null where two points are the same place
  legs: Leg[]
  startMs: number                    // when the line leaves its start, on the minute (the record's clock)
  endMs: number                      // when the line reaches its last point
}

// a time as a request names it: to the second
const toSecond = (ms: number) => Math.floor(ms / 1000) * 1000
const walkSOf = (fit: TransitWalkFit, d: number) => Math.round(fit.baseS + fit.sPerM * d)

// 1.10.0: a leg walked without asking the router (TransitAsk.walkUnderM), in the shape otpPlanToLegs
// reads OTP's walks; it leaves at the time asked, to the second (arrive by: it arrives then)
function walkedTrip(from: LatLon, to: LatLon, ms: number, arriveBy: boolean, fit: TransitWalkFit): TransitItinerary {
  const d = meters(from, to)
  const s = walkSOf(fit, d)
  const m = Math.round(fit.baseM + fit.mPerM * d)
  const at = toSecond(ms)
  const startTime = arriveBy ? at - s * 1000 : at
  const endTime = startTime + s * 1000
  const geometry: [number, number][] = [[from.lon, from.lat], [to.lon, to.lat]]
  const end = (p: LatLon, name: string): TransitPlace => ({ name, lat: p.lat, lon: p.lon, stop: null, stopId: null, platform: null })
  const leg: TransitLeg = {
    m, min: s / 60, mode: 'WALK', ride: false, route: null, headsign: null,
    from: end(from, 'Origin'), to: end(to, 'Destination'), startTime, endTime, stops: 0, geometry, steps: [],
  }
  return { m, min: s / 60, startTime, endTime, walkM: m, waitMin: 0, transfers: 0, legs: [leg], geometry }
}

// arriveByRetry's leave-at asks: half the leg's walk before the time, then a quarter more than its walk
const RETRY_LEADS = [0.5, 1.25]

const hms = (ms: number, tz: string) => {
  const w = wallOf(ms, tz)
  return { date: w.date, time: `${String(Math.floor(w.min / 60)).padStart(2, '0')}:${String(w.min % 60).padStart(2, '0')}:${String(w.sec).padStart(2, '0')}` }
}

/**
 * The street timing solvePath hands its solver in transit mode: each leg asked of the router in
 * turn. Leave now or at a time: each leg leaves when the one before arrives and the stop's minutes
 * are up, and the first ride's own start is the line's. Arrive by: the last leg arrives by the time,
 * and each one before it by the time the next one leaves, less the stop's minutes. A leg's minutes
 * include the wait for its ride. noDwell: the points that take no minutes (the player's vias).
 * openEnd: the line ends at its last stop (an open end, no vias), so an arrive by holds the walk to be
 * over by the time: the last leg arrives by the time less that stop's minutes (endMs stays its arrival).
 * Throws when it has no time rule or a leg has no way, and the estimate stands. how (1.10.0): a
 * TransitAsk as readTransitAsk returns it, or null to ask as 1.9.0 did.
 */
export function transitTimer(router: TransitRouter, when: ResolvedWhen | null, dwellMin: number, noDwell: Set<LatLon>, openEnd = false, how: TransitAskRead | null = null) {
  // last: the line timed last; chains: every line timed, in order (plan.ts may keep an earlier one's stops)
  const state: { last: TransitChain | null; chains: TransitChain[] } = { last: null, chains: [] }
  const directions = async (points: LatLon[]): Promise<TimedWalk & { timing: 'route' }> => {
    if (!when) throw new Error('transit: the router needs a time rule (when: now, leaveAt or arriveBy, with its tz)')
    const n = points.length - 1
    const dwell = (i: number) => (i > 0 && i < n && !noDwell.has(points[i]) ? dwellMin * 60000 : 0)
    const trips: (TransitItinerary | null)[] = new Array(Math.max(0, n)).fill(null)
    const legs: Leg[] = new Array(Math.max(0, n)).fill(null).map(() => ({ m: 0, min: 0 }))
    const ways = async (i: number, ms: number, arriveBy: boolean) => {
      const at = hms(ms, when.tz)
      const req: TransitRequest = { from: { lat: points[i].lat, lon: points[i].lon }, to: { lat: points[i + 1].lat, lon: points[i + 1].lon }, ...at, arriveBy, tz: when.tz }
      const found = (await router(req)) || []
      return found.filter((x) => x && Number.isFinite(x.startTime) && Number.isFinite(x.endTime) && x.endTime >= x.startTime)
    }
    // arriving by: the one that leaves last and still arrives in time
    const lastIn = (ok: TransitItinerary[], ms: number) => ok.filter((x) => x.endTime <= ms + 60000).reduce<TransitItinerary | null>((b, x) => (!b || x.startTime > b.startTime ? x : b), null)
    const ask = async (i: number, ms: number, arriveBy: boolean) => {
      const from = { lat: points[i].lat, lon: points[i].lon }
      const to = { lat: points[i + 1].lat, lon: points[i + 1].lon }
      if (how && how.walkUnderM !== null && meters(from, to) < how.walkUnderM) return walkedTrip(from, to, ms, arriveBy, how.walk)
      const ok = await ways(i, ms, arriveBy)
      // leaving: the one that arrives first; arriving by: the one that leaves last and still arrives in time
      let pick = arriveBy
        ? lastIn(ok, ms)
        : ok.reduce<TransitItinerary | null>((b, x) => (!b || x.endTime < b.endTime ? x : b), null)
      if (!pick && arriveBy && how && how.arriveByRetry) {
        const walkMs = walkSOf(how.walk, meters(from, to)) * 1000
        for (const lead of RETRY_LEADS) {
          pick = lastIn(await ways(i, toSecond(ms) - Math.ceil((lead * walkMs) / 1000) * 1000, false), ms)
          if (pick) break
        }
      }
      if (!pick) throw new Error(`transit: no way for leg ${i + 1} of ${n}`)
      return pick
    }
    const near = (i: number) => meters(points[i], points[i + 1]) < 1
    let startMs: number
    let endMs: number
    if (when.kind !== 'arriveBy') {
      const leave = when.startMs
      let ready = leave
      let first = true
      startMs = leave
      for (let i = 0; i < n; i++) {
        ready += dwell(i)
        if (near(i)) continue
        const trip = await ask(i, ready, false)
        trips[i] = trip
        if (first) {
          startMs = trip.startTime - (ready - leave) // no wait at the start: the line leaves when its first ride says to
          legs[i] = { m: trip.m, min: (trip.endTime - trip.startTime) / 60000 }
          first = false
        } else {
          legs[i] = { m: trip.m, min: Math.max(0, trip.endTime - ready) / 60000 }
        }
        ready = Math.max(ready, trip.endTime)
      }
      endMs = ready
    } else {
      let by = (when.deadlineMs as number) - (openEnd && n > 0 && !noDwell.has(points[n]) ? dwellMin * 60000 : 0)
      let last = true
      endMs = by
      for (let i = n - 1; i >= 0; i--) {
        if (!near(i)) {
          const trip = await ask(i, by, true)
          trips[i] = trip
          legs[i] = { m: trip.m, min: (last ? trip.endTime - trip.startTime : Math.max(0, by - trip.startTime)) / 60000 }
          if (last) endMs = trip.endTime
          last = false
          by = trip.startTime
        }
        by -= dwell(i)
      }
      startMs = by
    }
    // the record's clock counts whole minutes: the line leaves on the minute, and its first ride's
    // leg takes the seconds before that ride
    const onMinute = Math.floor(startMs / 60000) * 60000
    const firstRide = trips.findIndex((t) => t)
    if (firstRide >= 0 && onMinute < startMs) legs[firstRide] = { ...legs[firstRide], min: legs[firstRide].min + (startMs - onMinute) / 60000 }
    startMs = onMinute
    const geometry = joinLines(points.slice(1).map((p, i) => trips[i]?.geometry.length ? trips[i]!.geometry : [[points[i].lon, points[i].lat], [p.lon, p.lat]] as [number, number][]))
    state.last = { points: points.slice(), trips, legs, startMs, endMs }
    state.chains.push(state.last)
    return { legs, geometry, timing: 'route' }
  }
  return { directions, state }
}
