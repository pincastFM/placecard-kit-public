/**
 * moveHeading: the direction a walker is really going, read from their recent GPS fixes.
 *
 * It answers only for travel. It looks back from the newest fix to the newest earlier fix at
 * least `minM` away (15 m), and answers with the direction between the two when:
 *   - at least two steps lie between them (one jumpy fix is never travel),
 *   - the path the fixes drew is at most `straightness` times the straight line (1.5): GPS noise
 *     at a standstill zigzags, so its path is long against its reach,
 *   - the pace is a person's, at most `maxSpeed` m/s (3) on average,
 *   - and the older fix is from the last `maxAgeMs` (45 s).
 * Otherwise it answers null, and a map using it holds its heading.
 *
 * Used by createNavFollower (real walking direction against the route's) and by pages that turn
 * the map while the follower is stopped, such as a stop card lowered on a walk (DM-031).
 *
 * Usage:
 *   const moves = createMoveHeading()
 *   const m = moves.push([lng, lat], performance.now())  // on every real GPS fix
 *   if (m) map turns to m.heading                       // { heading, from, meters }
 */
import { bearing } from '@turf/bearing'
import { distance } from '@turf/distance'
import { point } from '@turf/helpers'

const metersBetween = (a, b) => distance(point(a), point(b), { units: 'kilometers' }) * 1000
const MAX_FIXES = 120

export function createMoveHeading(opts = {}) {
  const minM = opts.minM ?? 15
  const maxAgeMs = opts.maxAgeMs ?? 45000
  const straightness = opts.straightness ?? 1.5
  const maxSpeed = opts.maxSpeed ?? 3
  let trail = []

  function push(p, t) {
    if (!Array.isArray(p) || !isFinite(p[0]) || !isFinite(p[1]) || !isFinite(t)) return null
    trail.push({ p: [p[0], p[1]], t })
    while (trail.length && (t - trail[0].t > maxAgeMs || trail.length > MAX_FIXES)) trail.shift()
    let path = 0
    for (let i = trail.length - 2; i >= 0; i--) {
      path += metersBetween(trail[i].p, trail[i + 1].p)
      const reach = metersBetween(trail[i].p, p)
      if (reach < minM) continue
      const steps = trail.length - 1 - i
      const secs = (t - trail[i].t) / 1000
      if (steps < 2 || path > straightness * reach || (secs > 0 && reach / secs > maxSpeed) || secs <= 0) return null
      return { heading: bearing(point(trail[i].p), point(p)), from: trail[i].p, meters: reach }
    }
    return null
  }

  return {
    push,
    reset() { trail = [] },
    get size() { return trail.length },
  }
}
