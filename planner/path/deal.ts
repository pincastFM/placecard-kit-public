/**
 * Pure, deterministic walkable route dealer (platform default in @pincast/placecard-kit/planner).
 *
 * Given a collection's cards, deals a compact walkable sequence of 2..6 stops around a chosen anchor
 * or neighborhood (`area`), optionally guaranteeing at least one stop with a required capability flag
 * (e.g., GTFO's `'egift'`) placed at the finale, plus ranked swap alternatives for every stop.
 */
import { meters } from './geo'

export interface DealableCard {
  id: string
  key?: string
  kind?: string
  area?: string | null
  interests?: string[]
  flags?: string[]
  img?: string | null
  lat?: number | null
  lng?: number | null
  ref?: { key?: string; kind?: string; lat?: number | null; lng?: number | null }
}

export interface DealPathOptions {
  /** Number of stops to deal (default 4, clamped 2..6) */
  count?: number
  /** Optional neighborhood/area id to focus on */
  area?: string | null
  /** Optional interest ids to boost */
  interests?: string[]
  /** Optional capability flag that the anchor/finale stop must carry (e.g. 'egift') */
  requireFlag?: string | null
  /** Preferred kind diversity; cards of distinct kinds score higher */
  diverseKinds?: boolean
  /** Maximum walking radius from the anchor stop in meters (default 1400) */
  maxRadiusM?: number
  /** Maximum swap alternatives returned per slot (default 5) */
  maxAlts?: number
  /** Deterministic PRNG seed (default 1) */
  seed?: number
}

export interface DealPathResult {
  /** Ordered card keys (lead-up stops in walkable order, anchor/finale last when requireFlag is set) */
  keys: string[]
  /** Swap alternative card keys per dealt key */
  alts: Record<string, string[]>
  /** Area chosen or matched */
  area: string | null
  /** Estimated total walking distance in meters */
  estMeters: number
}

function mulberry32(seed: number) {
  let a = (Number(seed) | 0) || 1
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pointOf(c: DealableCard): { lat: number; lon: number } | null {
  const lat = c.lat ?? c.ref?.lat
  const lng = c.lng ?? c.ref?.lng
  return typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)
    ? { lat, lon: lng }
    : null
}

function keyOf(c: DealableCard): string {
  return String(c.ref?.key ?? c.key ?? c.id)
}

function hasFlag(c: DealableCard, flag: string): boolean {
  return Array.isArray(c.flags) && c.flags.map(String).includes(flag)
}

function interestHits(c: DealableCard, want: Set<string>): number {
  if (!want.size || !Array.isArray(c.interests)) return 0
  let n = 0
  for (const t of c.interests) if (want.has(String(t))) n++
  return n
}

/** Order stops by nearest-neighbor ending cleanly at `anchor` (if provided). */
function orderTowardAnchor(stops: DealableCard[], anchor: DealableCard | null): DealableCard[] {
  if (stops.length <= 1) return anchor ? [...stops, anchor] : [...stops]
  if (!anchor) return stops
  const ap = pointOf(anchor)!
  // Start from the stop farthest from the anchor so the friend walks smoothly toward the finale
  const remaining = [...stops]
  remaining.sort((a, b) => meters(pointOf(b)!, ap) - meters(pointOf(a)!, ap))
  const ordered = [remaining.shift()!]
  while (remaining.length) {
    const cur = pointOf(ordered[ordered.length - 1])!
    let bestI = 0
    let bestScore = Infinity
    for (let i = 0; i < remaining.length; i++) {
      const p = pointOf(remaining[i])!
      // Prefer nearby step that progresses closer to anchor
      const d = meters(cur, p)
      if (d < bestScore) { bestScore = d; bestI = i }
    }
    ordered.push(remaining.splice(bestI, 1)[0])
  }
  ordered.push(anchor)
  return ordered
}

export function dealPath(cards: readonly DealableCard[], opts: DealPathOptions = {}): DealPathResult {
  const count = Math.max(2, Math.min(6, Math.round(opts.count ?? 4)))
  const maxRadiusM = Math.max(300, opts.maxRadiusM ?? 1400)
  const maxAlts = Math.max(1, opts.maxAlts ?? 5)
  const want = new Set((opts.interests || []).map(String))
  const requireFlag = opts.requireFlag ? String(opts.requireFlag) : null
  const diverse = opts.diverseKinds !== false
  const rand = mulberry32(opts.seed ?? 1)

  const located = (cards || []).filter((c) => c && pointOf(c) !== null && c.ref?.kind !== 'event')
  if (!located.length) return { keys: [], alts: {}, area: opts.area || null, estMeters: 0 }

  let pool = located
  if (opts.area) {
    const inArea = located.filter((c) => c.area && String(c.area).toLowerCase() === String(opts.area).toLowerCase())
    if (inArea.length >= 2) pool = inArea
  }

  // 1. Choose the anchor (finale) stop
  let anchorCandidates = requireFlag ? pool.filter((c) => hasFlag(c, requireFlag)) : pool
  if (!anchorCandidates.length && requireFlag) anchorCandidates = located.filter((c) => hasFlag(c, requireFlag))
  if (!anchorCandidates.length) anchorCandidates = pool

  const scoreAnchor = (c: DealableCard) => {
    let w = 1
    if (c.img) w *= 1.8
    const hits = interestHits(c, want)
    if (hits > 0) w *= (1.6 + hits * 0.5)
    return w * (0.55 + rand())
  }
  const rankedAnchors = [...anchorCandidates].sort((a, b) => scoreAnchor(b) - scoreAnchor(a))
  const anchor = rankedAnchors[0]
  const anchorPt = pointOf(anchor)!
  const chosenArea = (opts.area || anchor.area || null) as string | null

  // 2. Gather walkable lead-up candidates within maxRadiusM (widen slightly if sparse)
  const anchorKey = keyOf(anchor)
  const near = (radius: number) => located.filter((c) => {
    if (keyOf(c) === anchorKey) return false
    const d = meters(anchorPt, pointOf(c)!)
    return d >= 60 && d <= radius
  })
  let ring = near(maxRadiusM)
  if (ring.length < count - 1) ring = near(maxRadiusM * 1.8)
  if (ring.length < count - 1) ring = located.filter((c) => keyOf(c) !== anchorKey)

  // 3. Pick (count - 1) diverse, interest-aligned lead-up stops
  const picked: DealableCard[] = []
  const usedKeys = new Set([anchorKey])
  const usedKinds = new Set([String(anchor.kind || '')])

  const scoreStop = (c: DealableCard) => {
    const d = meters(anchorPt, pointOf(c)!)
    const distFactor = d <= 750 ? 1.3 : d <= 1200 ? 1.0 : 0.75
    const imgFactor = c.img ? 1.45 : 1.0
    const intFactor = want.size ? (interestHits(c, want) > 0 ? 2.1 : 0.85) : 1.0
    const kindFactor = diverse && usedKinds.has(String(c.kind || '')) ? 0.45 : 1.35
    const areaFactor = chosenArea && c.area === chosenArea ? 1.25 : 1.0
    return distFactor * imgFactor * intFactor * kindFactor * areaFactor * (0.6 + rand())
  }

  for (let slot = 0; slot < count - 1; slot++) {
    const avail = ring.filter((c) => !usedKeys.has(keyOf(c)))
    if (!avail.length) break
    avail.sort((a, b) => scoreStop(b) - scoreStop(a))
    const chosen = avail[0]
    picked.push(chosen)
    usedKeys.add(keyOf(chosen))
    usedKinds.add(String(chosen.kind || ''))
  }

  const ordered = orderTowardAnchor(picked, anchor)
  const keys = ordered.map(keyOf)

  // 4. Build swap alternatives for each slot (same flag requirement on anchor, nearby for lead-up stops)
  const alts: Record<string, string[]> = {}
  const dealtSet = new Set(keys)
  for (const c of ordered) {
    const ck = keyOf(c)
    const isAnchor = ck === anchorKey && !!requireFlag
    const pt = pointOf(c)!
    const cands = (isAnchor ? rankedAnchors : ring)
      .filter((x) => !dealtSet.has(keyOf(x)) && meters(pt, pointOf(x)!) <= maxRadiusM * 1.3)
      .sort((a, b) => {
        const ai = interestHits(a, want)
        const bi = interestHits(b, want)
        if (bi !== ai) return bi - ai
        return meters(pt, pointOf(a)!) - meters(pt, pointOf(b)!)
      })
      .slice(0, maxAlts)
      .map(keyOf)
    alts[ck] = cands
  }

  let estMeters = 0
  for (let i = 1; i < ordered.length; i++) {
    estMeters += meters(pointOf(ordered[i - 1])!, pointOf(ordered[i])!) * 1.25
  }

  return { keys, alts, area: chosenArea, estMeters: Math.round(estMeters) }
}
