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
import { MODES, estMin, meters, reachM } from './geo'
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
  /** 1.12.0, with opts.paceSpaced on: the straight-line metres kept between any two of the cards */
  gapM?: number
  /** 1.13.0, with opts.paceArrive on as well: the fewest minutes on the estimate a leg from one card to the next
   *  may take, (paceMin - dwellMin) x ARRIVE_MARGIN, so arriving at one card to arriving at the next, its stop
   *  included, takes paceMin or more; gapM is then this leg's straight-line metres */
  legMin?: number
  /** 1.13.0, with opts.paceAddMin on as well, on a line: the most minutes on the estimate a card may add to the trip */
  addMin?: number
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

// 1.12.0: the pace, spaced (solvePath's opts.paceSpaced, read only with opts.paceMin on). The cap
// alone lets the greedy order bunch its cards (the cheapest few in a block near the start, the rest
// of the line bare), so with paceSpaced the solver is always handed a spaced pick, however small
// the pool: no two of its cards are nearer each other than gapM metres in a straight line. The solver
// takes them in whatever order it takes them (plan.ts's insertion or nearest next, vias.ts's line),
// and as every pair is at least gapM apart, so is every card's leg from the card before it, and the
// streets are never shorter than the straight line.
//
// gapM = paceMin x the mode's metres a minute x SPACE_MARGIN. The margin: a street service walks a
// little faster than the planner's 80 m a minute (Mapbox about 85, x1.065), and a host that shows
// whole minutes on a running total shows a leg as its minutes rounded either way (a leg needs about
// 7.5 minutes to show 7, x1.07). A walk at 7 minutes a card keeps 7 x 80 x 1.15 = 644 m between cards.
// Transit counts the line straight too: the minutes on a ride between two cards are not taken off.
//
// How it picks:
// - A line (a destination, or the player's own stops): the line is cut into `cap` stretches of equal
//   length, each card placed on it where it comes nearest. In each stretch, start to end, the card
//   that adds the least to the line and is at least gapM from every card picked so far. At most one
//   a stretch, so the cards run the length of the line, one each paceMin minutes or so.
// - No line (an open end, or back to the start, the request's minutes counted): from the start, the
//   nearest card (at any distance), then the nearest to it at least gapM from every card picked, and
//   so on to the cap, so the cards spread over about the minutes asked for.

/** 1.12.0: the share over the mode's pace that a spaced pick keeps between its cards */
export const SPACE_MARGIN = 1.15

/** opts.paceSpaced as solvePath reads it: false when off (left out, null or false); throws naming the field */
export function readPaceSpaced(v: unknown, where = 'opts.paceSpaced'): boolean {
  if (v == null || v === false) return false
  if (v !== true) throw new Error(`${where}: true or false (left out, null or false: off)`)
  return true
}

/** The straight-line metres a spaced pick keeps between any two of its cards */
export const gapOf = (paceMin: number, mode: Mode) => paceMin * MODES[mode].mPerMin * SPACE_MARGIN

/**
 * 1.12.0: the candidates to hand the solver with paceSpaced on: at most `cap` cards, no two nearer
 * each other than gapM, in the pool's order (the order pickOne leaves them in). Always a pick, even
 * when the pool is no larger than the cap. Planned order only; a fixed or placed order comes back as given.
 */
export function spaceCandidates(req: PlanRequest, vias: ViaPoint[], cap: number, gapM: number, addMin: number | null = null): Candidate[] {
  if (req.order !== 'planned') return req.candidates
  const { start, mode, dwellMin: dwell, minutes: T } = req
  let pool: Candidate[]
  let line: LatLon[] | null
  if (vias.length) {
    const { anchors } = viaAnchors(req, vias)
    pool = pickOnLine(req.candidates, anchors, T, mode, dwell)
    line = anchors
  } else {
    const endAt: LatLon | null = req.end.kind === 'start' ? start : req.end.kind === 'destination' ? req.end.at || null : null
    if (req.end.kind === 'destination' && !endAt) return req.candidates // the solver throws for it
    pool = pickOne(req.candidates, start, endAt, T, mode, dwell)
    line = req.end.kind === 'destination' ? [start, endAt as LatLon] : null
  }
  const picked = new Set(line
    ? (addMin !== null ? spacedOnTheWay(pool, line, cap, gapM, addMin, mode) : spacedOnLine(pool, line, cap, gapM))
    : spacedFromStart(pool, start, cap, gapM))
  return pool.filter((c) => picked.has(c))
}

const farFromAll = (c: Candidate, picked: Candidate[], gapM: number) => picked.every((p) => meters(p.place, c.place) >= gapM)

// No line: the nearest card to the start at any distance, then the nearest to the card before it that
// is at least gapM from every card picked, to the cap (plan.ts nearestNext's ties: the first in the pool)
function spacedFromStart(pool: Candidate[], a: LatLon, cap: number, gapM: number): Candidate[] {
  const left = pool.slice()
  const out: Candidate[] = []
  let cur = a
  while (out.length < cap) {
    let j = -1
    let dj = Infinity
    left.forEach((c, i) => {
      if (!farFromAll(c, out, gapM)) return
      const d = meters(cur, c.place)
      if (d < dj) { dj = d; j = i }
    })
    if (j < 0) break
    const [c] = left.splice(j, 1)
    out.push(c)
    cur = c.place
  }
  return out
}

// A line: `cap` stretches of equal length; in each, start to end, the card that adds the least to the
// line (as pickOnLine and insertion weigh it, ties to the first in the pool) and is at least gapM from
// every card picked so far
function spacedOnLine(pool: Candidate[], line: LatLon[], cap: number, gapM: number): Candidate[] {
  if (cap <= 0 || !pool.length) return []
  const total = lineM(line)
  const placed = pool.map((c, i) => {
    const s = alongM(line, c.place)
    const k = total > 0 ? Math.min(cap - 1, Math.max(0, Math.floor((s / total) * cap))) : 0
    return { c, i, k, add: detourM(line, c.place) }
  })
  const out: Candidate[] = []
  for (let k = 0; k < cap; k++) {
    const here = placed.filter((p) => p.k === k).sort((x, y) => x.add - y.add || x.i - y.i)
    const take = here.find((p) => farFromAll(p.c, out, gapM))
    if (take) out.push(take.c)
  }
  return out
}

// Where a point comes nearest the line, as metres along it from its first point (a flat frame on each
// piece, as meters() measures it; the first piece of the nearest ones)
function alongM(line: LatLon[], p: LatLon): number {
  return alongOf(line, p).s
}

// alongM, and whether the point lies past the line's end: its nearest piece is the last, and it comes
// nearest that piece's line beyond the end (1.13.0)
function alongOf(line: LatLon[], p: LatLon): { s: number; past: boolean } {
  let best = { d: Infinity, s: 0, past: false }
  let run = 0
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]
    const b = line[i + 1]
    const kx = 111320 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180)
    const bx = (b.lon - a.lon) * kx
    const by = (b.lat - a.lat) * 110540
    const px = (p.lon - a.lon) * kx
    const py = (p.lat - a.lat) * 110540
    const len2 = bx * bx + by * by
    const raw = len2 > 0 ? (px * bx + py * by) / len2 : 0
    const t = Math.min(1, Math.max(0, raw))
    const d = Math.hypot(px - t * bx, py - t * by)
    const seg = meters(a, b)
    if (d < best.d) best = { d, s: run + t * seg, past: i === line.length - 2 && raw > 1 + 1e-9 }
    run += seg
  }
  return { s: best.s, past: best.past }
}

// 1.13.0: the pace, counted from arriving at one card to arriving at the next (opts.paceArrive), and a
// line's cards kept on the way (opts.paceAddMin). Both are read only with opts.paceSpaced on.
//
// paceArrive: the gap is counted on the planner's estimate (the straight line x the mode's factor, at
// its metres a minute), from arriving at one card to arriving at the next with the card's stop
// included: the leg between them takes at least (paceMin - dwellMin) x ARRIVE_MARGIN minutes on the
// estimate, and gapM is that leg's straight-line metres. A walk at 3.5 minutes a card with a 1-minute
// stop keeps 2.5 x 1.04 = 2.6 minutes, 160 m, between cards. The margin: a whole-minute total shows a
// leg rounded either way. As in 1.12.0 every pair is kept apart, not only cards next to each other, so
// any order the solver takes them in keeps the gap.
//
// paceAddMin, on a line (a destination, or the player's own stops): the stretches are 1.12.0's, and
// in each, start to end, the card kept is the one that adds the least to the trip planned so far, on
// the estimate: est(prev -> card) + est(card -> next) - est(prev -> next), prev the start, a stop of
// the player's own or the last card kept, whichever comes last before the card along the line, and
// next the stop of the player's own or the end after it. A card is kept only when it adds paceAddMin
// minutes or less and is at the gap or more from every card kept, and a card past the line's end is
// never kept. The adds sum to the trip's added walking on the estimate (the stop's minutes are not in
// them). No line: paceAddMin is not read, and the pick is the one from the start.

/** 1.13.0: the share over paceMin less the stop that an arrival-to-arrival gap keeps on a leg */
export const ARRIVE_MARGIN = 1.04

/** opts.paceArrive as solvePath reads it: false when off (left out, null or false); throws naming the field */
export function readPaceArrive(v: unknown, where = 'opts.paceArrive'): boolean {
  if (v == null || v === false) return false
  if (v !== true) throw new Error(`${where}: true or false (left out, null or false: off)`)
  return true
}

/** opts.paceAddMin as solvePath reads it: null when off (left out, null or 0); throws naming the field */
export function readPaceAddMin(v: unknown, where = 'opts.paceAddMin'): number | null {
  if (v == null || v === 0) return null
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Error(`${where}: the most minutes a card may add, a number more than 0 (0 or null: off)`)
  return v
}

/** 1.13.0: the fewest estimate minutes on a leg from one card to the next, arrival to arrival at paceMin with this stop */
export const legMinOf = (paceMin: number, dwellMin: number) => Math.max(0, paceMin - dwellMin) * ARRIVE_MARGIN

/** 1.13.0: the straight-line metres of a leg of legMinOf minutes on the mode's estimate */
export const arriveGapOf = (paceMin: number, dwellMin: number, mode: Mode) => (legMinOf(paceMin, dwellMin) * MODES[mode].mPerMin) / MODES[mode].factor

// A line, paceAddMin on: one card a stretch, start to end, the one that adds the least to the trip
// planned so far, when it adds addMin minutes or less on the estimate, is at the gap from every card
// kept, and is not past the line's end (ties to the first in the pool)
function spacedOnTheWay(pool: Candidate[], line: LatLon[], cap: number, gapM: number, addMin: number, mode: Mode): Candidate[] {
  if (cap <= 0 || !pool.length) return []
  const total = lineM(line)
  const placed = pool
    .map((c, i) => {
      const { s, past } = alongOf(line, c.place)
      const k = total > 0 ? Math.min(cap - 1, Math.max(0, Math.floor((s / total) * cap))) : 0
      return { c, i, k, s, past }
    })
    .filter((p) => !p.past)
  // the trip planned so far: the line's points, then each card kept, in order along the line
  const trip: { at: LatLon; s: number }[] = []
  let run = 0
  line.forEach((p, i) => {
    if (i > 0) run += meters(line[i - 1], p)
    trip.push({ at: p, s: run })
  })
  const est = (a: LatLon, b: LatLon) => estMin(meters(a, b), mode)
  const out: Candidate[] = []
  for (let k = 0; k < cap; k++) {
    let best: { add: number; i: number; j: number; p: (typeof placed)[number] } | null = null
    for (const p of placed) {
      if (p.k !== k || !farFromAll(p.c, out, gapM)) continue
      // the last point of the trip at or before the card along the line, and the one after it
      let j = 0
      for (let t = 1; t < trip.length - 1; t++) if (trip[t].s <= p.s) j = t
      const a = trip[j].at
      const b = trip[j + 1].at
      const add = est(a, p.c.place) + est(p.c.place, b) - est(a, b)
      if (add > addMin + 1e-9) continue
      if (!best || add < best.add || (add === best.add && p.i < best.i)) best = { add, i: p.i, j, p }
    }
    if (best) {
      out.push(best.p.c)
      trip.splice(best.j + 1, 0, { at: best.p.c.place, s: best.p.s })
    }
  }
  return out
}
