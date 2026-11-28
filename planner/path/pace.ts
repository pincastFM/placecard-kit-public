// 1.11.0: a pace for the cards on a path (solvePath's opts.paceMin): at most one card for each
// paceMin minutes of the path's travel that is not on a vehicle, rounded down. Off until a host
// gives it; with it off solvePath plans as 1.10.0 did.
//
// What is counted (the base): with a destination, or the player's own stops, the line from the
// start through those stops to the end, timed as the plan is timed (walk and bike: the adapter;
// run: the walk's streets at the running pace; transit: the router, counting only the legs that
// are not rides), and on the estimate when that timing fails. With no destination and no stops of
// the player's own: the minutes asked for (a walk of 30 minutes carries at most 30 / paceMin). With
// neither (an untimed open or round walk, no stops) there is nothing to count and nothing is capped.
// A path under paceMin minutes carries no card.
//
// How the cap holds: the solver picks its cards greedily (the nearest next on an open walk, the
// cheapest one in on a line with an end), so the cards it keeps are always the first few of the
// order it would pick them in with no time limit. That order is worked out here on the same pool
// (one place for each card, inside the reach, as plan.ts and vias.ts pick it), and when it holds
// more than the cap the solver is handed only its first `cap` cards: the plan is then the one the
// solver would make, stopped at `cap` cards. plan.ts stays Treehopper's file byte for byte, so the
// two greedy steps are written again here, stopping at the cap.
import { estMin, meters, reachM } from './geo'
import type { Candidate, LatLon, Mode, PlanRequest } from './types'
import { viaAnchors } from './vias'
import type { ViaPoint } from './vias'

/** 1.11.0: what a capped plan counted, beside the record when opts.paceMin is on */
export interface PaceRead {
  paceMin: number
  /** the minutes counted: the base line's minutes not on a vehicle, or the minutes asked for */
  baseMin: number
  /** where baseMin came from: the base line timed ('timed'), on the estimate ('estimate'), or the request's minutes */
  base: 'timed' | 'estimate' | 'minutes'
  /** the most cards the plan may carry: floor(baseMin / paceMin) */
  cap: number
}

/** opts.paceMin as solvePath reads it: null when off (left out, null or 0); throws naming the field */
export function readPaceMin(v: unknown, where = 'opts.paceMin'): number | null {
  if (v == null || v === 0) return null
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Error(`${where}: minutes a card, a number more than 0 (0 or null: off)`)
  return v
}

/** The cap for a base: floor(baseMin / paceMin), a hair of float error forgiven (21 / 7 is 3) */
export const capOf = (baseMin: number, paceMin: number) => Math.max(0, Math.floor(baseMin / paceMin + 1e-9))

/** The line the base is timed on, or null when the request's minutes are the base (or there is none) */
export function baseLine(req: Pick<PlanRequest, 'start' | 'end'>, vias: ViaPoint[]): LatLon[] | null {
  if (vias.length) return viaAnchors(req, vias).anchors
  if (req.end.kind === 'destination') {
    if (!req.end.at) throw new Error('a destination needs a point')
    return [req.start, req.end.at]
  }
  return null
}

/** The base line on the estimate, at the mode's pace (transit's estimate walks it all) */
export const estimateMin = (pts: LatLon[], mode: Mode) => pts.slice(1).reduce((a, p, i) => a + estMin(meters(pts[i], p), mode), 0)

/**
 * The candidates to hand the solver so it carries at most `cap` cards: the request's own when the
 * pool is no larger than the cap (the plan is then the uncapped one), else the first `cap` cards of
 * the greedy order, in the pool's order (the order pickOne leaves them in), so the solver's ties fall
 * as they would have. Planned order only; a fixed or placed order comes back as given.
 */
export function capCandidates(req: PlanRequest, vias: ViaPoint[], cap: number): Candidate[] {
  if (req.order !== 'planned') return req.candidates
  const { start, mode, dwellMin: dwell, minutes: T } = req
  let pool: Candidate[]
  let pts: LatLon[] | null
  if (vias.length) {
    const { anchors } = viaAnchors(req, vias)
    pool = pickOnLine(req.candidates, anchors, T, mode, dwell)
    pts = anchors
  } else {
    const endAt: LatLon | null = req.end.kind === 'start' ? start : req.end.kind === 'destination' ? req.end.at || null : null
    if (req.end.kind === 'destination' && !endAt) return req.candidates // the solver throws for it
    pool = pickOne(req.candidates, start, endAt, T, mode, dwell)
    pts = endAt ? [start, endAt] : null
  }
  if (pool.length <= cap) return req.candidates
  const first = new Set(pts ? insertionOrder(pool, pts, cap, mode, dwell) : nearestOrder(pool, start, cap))
  return pool.filter((c) => first.has(c))
}

// plan.ts pickOne, as it is there: one place for each card, inside the reach. Open: the one nearest
// the start. With an end: the one that adds the least to the trip.
function pickOne(cands: Candidate[], a: LatLon, b: LatLon | null, T: number | null, mode: Mode, dwell: number): Candidate[] {
  const best = new Map<string, { key: number; c: Candidate }>()
  for (const c of cands) {
    const toA = meters(a, c.place)
    let key: number
    if (b) {
      key = toA + meters(c.place, b)
      if (T !== null && estMin(key, mode) + dwell > T) continue
    } else {
      key = toA
      if (T !== null && toA > reachM(T, mode)) continue
    }
    const had = best.get(c.card)
    if (!had || key < had.key) best.set(c.card, { key, c })
  }
  return [...best.values()].map((v) => v.c)
}

// vias.ts pickOne, as it is there: on the line through the player's stops, the place that adds the least
function pickOnLine(cands: Candidate[], anchors: LatLon[], T: number | null, mode: Mode, dwell: number): Candidate[] {
  const bare = lineM(anchors)
  const best = new Map<string, { key: number; c: Candidate }>()
  for (const c of cands) {
    const key = detourM(anchors, c.place)
    if (T !== null && estMin(bare + key, mode) + dwell > T) continue
    const had = best.get(c.card)
    if (!had || key < had.key) best.set(c.card, { key, c })
  }
  return [...best.values()].map((v) => v.c)
}

// plan.ts nearestNext with no time: the order it takes the pool in, its first n
function nearestOrder(pool: Candidate[], a: LatLon, n: number): Candidate[] {
  const left = pool.slice()
  const out: Candidate[] = []
  let cur = a
  while (left.length && out.length < n) {
    let j = 0
    let dj = Infinity
    left.forEach((c, i) => {
      const d = meters(cur, c.place)
      if (d < dj) { dj = d; j = i }
    })
    const [c] = left.splice(j, 1)
    out.push(c)
    cur = c.place
  }
  return out
}

// plan.ts insertion (and vias.ts's, from the line through the vias) with no time: the order the
// cards go in, cheapest first, its first n (each choice weighed exactly as there, so ties fall alike)
function insertionOrder(pool: Candidate[], line: LatLon[], n: number, mode: Mode, dwell: number): Candidate[] {
  const pts = line.slice()
  const used = new Set<string>()
  const out: Candidate[] = []
  while (out.length < n) {
    let best: { add: number; i: number; c: Candidate } | null = null
    for (const c of pool) {
      if (used.has(c.card)) continue
      for (let i = 0; i < pts.length - 1; i++) {
        const add = estMin(meters(pts[i], c.place) + meters(c.place, pts[i + 1]) - meters(pts[i], pts[i + 1]), mode) + dwell
        if (!best || add < best.add) best = { add, i, c }
      }
    }
    if (!best) break
    pts.splice(best.i + 1, 0, best.c.place)
    used.add(best.c.card)
    out.push(best.c)
  }
  return out
}

function detourM(anchors: LatLon[], p: LatLon): number {
  let best = Infinity
  for (let i = 0; i < anchors.length - 1; i++) {
    const add = meters(anchors[i], p) + meters(p, anchors[i + 1]) - meters(anchors[i], anchors[i + 1])
    if (add < best) best = add
  }
  return best
}

const lineM = (pts: LatLon[]) => pts.slice(1).reduce((a, p, i) => a + meters(pts[i], p), 0)
