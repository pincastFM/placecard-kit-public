// The emergence (for 1.16.0): when a player reaches a stop, the camera puts the stop in the strip of map the card leaves
// open, the card grows out of the stop's pin as a small disc, rests over the live map, and files back into the pin when
// the player moves on. The pure part: the card's box over the map, the point the stop goes to (the camera's target and
// the point the card grows from), the disc, and the lengths. The component is vue/TtEmerge.vue; the camera move is
// nav's arriveCamera. Ported from VeryThere's stop card, with the card held to the kit's 8:15. Framework-free; runs in
// Node: the viewport and its safe area come in as numbers.

// How long each part runs, in ms: the camera's move to the stop, the pause between it and the bloom, the bloom (enter),
// the filing back (leave), the pin's face fading off the disc as it grows and back on as it shrinks (each with its
// delay into the move), the fade that stands in for the whole motion (reduced motion, or no point to grow from), and the
// grow from a smaller card (TtEmerge's grow(), the pack's card to the full box).
export const TT_EMERGE_MS = Object.freeze({
  camera: 1100, gap: 80, enter: 560, leave: 420, dotOut: 180, dotOutDelay: 60, dotIn: 200, dotInDelay: 220, fade: 200,
  grow: 280,
})
// The bloom settles (it lands fast and eases in); the filing back starts slowly and ends fast.
export const TT_EMERGE_EASE = Object.freeze({ enter: 'cubic-bezier(.2, .8, .2, 1)', leave: 'cubic-bezier(.4, 0, .2, 1)' })
// The disc the card grows out of and files back into, in px across: the size of a stop's pin.
export const TT_EMERGE_DISC = 30
// From this viewport width up, the card stands centered with the stop to its left; below it, the card sits at the foot
// of the screen with the stop in the strip of map above it.
export const TT_EMERGE_WIDE = 761
// A point that falls off the screen is held this many px past its edge.
const EDGE = 40

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d)
const px = (n) => Math.round(n * 100) / 100

// The card's box over the map, in viewport px, and the point the stop goes to: { left, top, width, height, dotX, dotY,
// desktop }. Always 8:15 (the width sets the height).
// - A phone (narrower than TT_EMERGE_WIDE): the card sits 8 px above the foot of the safe area, as wide as fits
//   (8 px each side, at most 420) under the page's top chrome (`chrome` px below the safe top, 60 by default) with at
//   least 60 px of map left between them; never under 320 px tall. The stop goes to the middle of that strip.
// - Wider: the card stands centered, 24 px off the bottom, as tall as fits between 420 and 787 px (never closer than
//   16 px to either edge), and the stop goes to the middle of the map left of it, 45 percent down.
// `top` and `bottom` are the safe area's insets (env(safe-area-inset-top) and -bottom).
export function ttCardRect(vw, vh, { top = 0, bottom = 0, chrome = 60 } = {}) {
  const W = num(vw), H = num(vh), T = num(top), B = num(bottom), C = num(chrome, 60)
  if (W >= TT_EMERGE_WIDE) {
    const fit = Math.min(Math.max(420, Math.min(787, H - 113)), H - 32)
    const width = Math.max(1, Math.min(420, Math.round(fit * 8 / 15)))
    const height = Math.round(width * 15 / 8)
    const left = Math.round((W - width) / 2)
    return { left, top: Math.max(8, H - 24 - height), width, height, dotX: Math.round(left / 2), dotY: Math.round(H * 0.45), desktop: true }
  }
  const foot = H - 8 - B
  const head = C + T
  const room = Math.max(320, foot - head - 60)
  const width = Math.max(1, Math.min(W - 16, 420, Math.floor(room * 8 / 15)))
  const height = Math.round(width * 15 / 8)
  const t = foot - height
  return { left: Math.round((W - width) / 2), top: t, width, height, dotX: Math.round(W / 2), dotY: Math.round((head + t) / 2), desktop: false }
}

// A point the card grows from or files into, in viewport px, held to 40 px past the screen's edges; null when the host
// gave none or it isn't a number (the card then fades).
export function ttEmergeOrigin(p, vw, vh) {
  if (!p || !Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.y))) return null
  const W = num(vw), H = num(vh)
  return { x: Math.max(-EDGE, Math.min(W + EDGE, Number(p.x))), y: Math.max(-EDGE, Math.min(H + EDGE, Number(p.y))) }
}

// The card's corner at rest: a table card's (4.8 percent of its width), unless the host gives its own.
export function ttEmergeRadius(rect, radius = null) {
  return Number.isFinite(radius) && radius >= 0 ? radius : Math.round(num(rect?.width) * 0.048)
}

// The transform and clip that turn the card at rest into a disc `size` px across, centered on point p. The clip cuts
// a circle out of the card's middle (the card's own width across), and the transform moves it onto p and scales it
// down. `dy` is how far the host has moved the box down from `rect` (TtEmerge's dy).
export function ttDiscFrom(rect, p, { size = TT_EMERGE_DISC, dy = 0 } = {}) {
  const w = num(rect.width), h = num(rect.height)
  const dx = num(p.x) - (num(rect.left) + w / 2)
  const dyy = num(p.y) - (num(rect.top) + num(dy) + h / 2)
  const s = w > 0 ? num(size, TT_EMERGE_DISC) / w : 1
  const inset = Math.max(0, (h - w) / 2)
  return {
    transform: `translate(${px(dx)}px, ${px(dyy)}px) scale(${Math.round(s * 10000) / 10000})`,
    clipPath: `inset(${px(inset)}px 0 round ${px(w / 2)}px)`,
  }
}

// The card's keyframes for the bloom (`kind` 'enter') or the filing back ('leave'), for Element.animate: from the disc
// at p to the card at rest and back. With no point (null), a plain fade in or out. Options: size, dy (as ttDiscFrom),
// radius (the corner at rest, ttEmergeRadius).
export function ttEmergeFrames(kind, rect, p, { size = TT_EMERGE_DISC, dy = 0, radius = null } = {}) {
  const out = kind === 'leave'
  if (!p) return out ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }]
  const d = ttDiscFrom(rect, p, { size, dy })
  const rest = { transform: 'none', clipPath: `inset(0 round ${ttEmergeRadius(rect, radius)}px)`, opacity: 1 }
  const disc = { transform: d.transform, clipPath: d.clipPath, opacity: 0 }
  // the card is seen by a sixth of the way out, and stays seen until the last fifth of the way back
  return out ? [rest, { opacity: 1, offset: 0.8 }, disc] : [disc, { opacity: 1, offset: 0.16 }, rest]
}

// The grow from a smaller card to the box (TtEmerge's grow()): the transform that puts the box, at rest, over `from`
// (a card's rect on screen, as getBoundingClientRect gives it), scaled by width, for a move from there to 'none'.
// Null when either rect has no size.
export function ttGrowFrom(from, rect, { dy = 0 } = {}) {
  const fw = num(from?.width), w = num(rect?.width), h = num(rect?.height)
  if (!(fw > 0) || !(w > 0)) return null
  const dx = num(from.left) + fw / 2 - (num(rect.left) + w / 2)
  const dyy = num(from.top) + num(from.height) / 2 - (num(rect.top) + num(dy) + h / 2)
  return `translate(${px(dx)}px, ${px(dyy)}px) scale(${Math.round((fw / w) * 10000) / 10000})`
}

// How long the host waits after starting the camera before the bloom (TtEmerge's delay): the camera's move and the
// pause, or none with reduced motion (the camera then jumps).
export function ttEmergeDelay(reduced) {
  return reduced ? 0 : TT_EMERGE_MS.camera + TT_EMERGE_MS.gap
}
