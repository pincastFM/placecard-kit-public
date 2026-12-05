/**
 * arriveCamera: the move that frames a stop as its card comes up (for 1.16.0).
 *
 * The camera glides the stop to one point of the map (the strip of map the card leaves open, core's ttCardRect gives
 * it as dotX and dotY), and holds the camera while it does: every other camera call on the map is a no-op until the
 * hold is released, so nothing else can move the map out from under the card that grows from that point. Ported from
 * VeryThere's arrival camera.
 *
 * Usage:
 *   follower.stop()                                   // hand the walking camera back first
 *   const move = arriveCamera(map, [lng, lat], { x: rect.dotX, y: rect.dotY })
 *   move.release()                                    // early, or with { hold: true } once the card is down
 *
 * The point is in the map container's px (subtract the container's left and top when the map doesn't fill the
 * viewport). Options:
 *   ms       the move's length, 1100 by default (core's TT_EMERGE_MS.camera)
 *   reduced  true: the camera jumps (a 0 ms move)
 *   hold     true: the camera stays held until release(); unset, it is released 150 ms after the move ends, and in
 *            any case 1000 ms after, even when the frame that starts the move never runs
 *
 * It only calls methods on the map it is given, and imports nothing. A call that throws releases the hold at once.
 * Returns { release(), done, active }: done resolves once the hold is released, on any path.
 */

// The same list navFollow holds
const CAMERA_METHODS = ['easeTo', 'flyTo', 'jumpTo', 'setBearing', 'rotateTo', 'panTo', 'setCenter', 'setZoom', 'fitBounds']
// The move's length unset; core's TT_EMERGE_MS.camera (nav imports only itself, so the number is kept here too)
export const ARRIVE_MS = 1100
const AFTER_MS = 150
const SAFETY_MS = 1000
// Sine in and out, as the walk's own arrival
const easing = (t) => (1 - Math.cos(Math.PI * t)) / 2

export function arriveCamera(map, lngLat, at, opts = {}) {
  const ms = opts.reduced ? 0 : (Number.isFinite(opts.ms) && opts.ms >= 0 ? opts.ms : ARRIVE_MS)
  const hold = !!opts.hold
  let active = true
  let timer = null
  let safety = null
  let resolveDone
  const done = new Promise((r) => { resolveDone = r })

  try { map.stop() } catch (e) {}
  // The real methods: the prototype's where something has already put its own on the map itself, so this move still
  // reaches the camera. Each no-op is this move's own, so a release puts back only what it replaced.
  const proto = Object.getPrototypeOf(map)
  const own = {}
  const before = {}
  const noop = () => map
  for (const k of CAMERA_METHODS) {
    const mine = Object.prototype.hasOwnProperty.call(map, k)
    const real = mine && typeof proto?.[k] === 'function' ? proto[k] : map[k]
    if (typeof real !== 'function') continue
    own[k] = real.bind(map)
    before[k] = mine ? { v: map[k] } : null
    map[k] = noop
  }

  function release() {
    if (!active) return
    active = false
    if (timer) clearTimeout(timer)
    if (safety) clearTimeout(safety)
    timer = safety = null
    for (const k of Object.keys(own)) {
      if (map[k] !== noop) continue
      if (before[k]) map[k] = before[k].v
      else delete map[k]
    }
    resolveDone()
  }

  function go() {
    if (!active) return
    try {
      const el = map.getContainer()
      const box = el.getBoundingClientRect?.() || {}
      const w = el.offsetWidth || box.width || 0
      const h = el.offsetHeight || box.height || 0
      own.easeTo({
        center: [Number(lngLat[0]), Number(lngLat[1])],
        offset: [Number(at?.x) - w / 2 || 0, Number(at?.y) - h / 2 || 0],
        // the walking camera's padding would move the point the offset is measured from
        padding: { top: 0, bottom: 0, left: 0, right: 0 },
        duration: ms,
        easing,
        essential: true,
      })
    } catch (e) {
      release()
      return
    }
    if (!hold) timer = setTimeout(release, ms + AFTER_MS)
  }

  if (!hold) safety = setTimeout(release, ms + SAFETY_MS)
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go)
  else go()

  return { release, done, get active() { return active } }
}
