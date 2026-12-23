/**
 * TtFeedFold's engine: framework-free ESM. One linear clock per fold, p = t / T from 0 (shut) to 1 (open);
 * every curve lives in a pose function of p alone, so closing is the same film run backward, frame for frame,
 * and a press mid fold turns it around where it stands.
 *
 *   side   the desktop map fold (900 ms): the card glides aside, three panels unfold across the top, then the
 *          lower half drops from behind on one horizontal crease.
 *   strip  the phone strip (about 700 ms): the card lifts to the top and shrinks to a 72 px strip, and the feed
 *          unfolds below it in paper panels hinged at their top edges, alternating like a pleat.
 *   Reduced motion: 220 ms. The card slides or the strip swaps, the feed cross fades, no 3D.
 */

export const TT_FOLD = Object.freeze({
  sideMs: 900,
  stripMs: 700,
  reducedMs: 220,
  cols: 3,          // the map's panels across the top
  rows: 2,          // and the crease that drops the lower half
  sheetW: 540,      // the sheet beside the card, divisible by 3 and 6 so every panel is whole pixels
  sheetWWide: 600,  // from 1600 px
  sheetWMin: 480,   // under this beside the card (a window under about 900 px), the strip form takes over
  inset: 16,        // the sheet starts this far under the card's edge
  shorter: 20,      // and is this much shorter than the card, so the card stays the thicker object
  margin: 16,       // the least room left of the glided card
  strip: 72,        // the phone strip's height
  pad: 8,           // the strip's distance from the top, after the safe area
})

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
/** Where p sits between a and b, 0 to 1. */
export const seg = (p, a, b) => clamp((p - a) / (b - a))
/** Ease in out cubic. */
export const eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
/** Ease out. */
export const eo = (t) => 1 - Math.pow(1 - t, 2.6)
/** Smoothstep. */
export const sm = (x) => x * x * (3 - 2 * x)
/** Unfold: in and out to a touch past flat at t1, then a relax to flat, as stiff paper flexes and settles. */
export const flex = (t, t1, o, S = eio) => (t <= t1 ? (1 + o) * S(t / t1) : 1 + o * (1 - S((t - t1) / (1 - t1))))
export const rad = (d) => (d * Math.PI) / 180

/**
 * The map fold at p: the card's glide (0 to 1), each top panel's angle in degrees (positive: the free edge away from
 * the viewer; alternate panels turn the other way, as a map's do) and the lower half's angle (96 shut, 0 flat).
 * The card glides over the first 62 percent; across, 360 ms each, 63 ms apart; the drop, a 540 ms window from 40
 * percent, smoothstep, with a 3 degree swing past flat.
 */
export function mapPose(p) {
  const a = []
  for (let i = 0; i < TT_FOLD.cols; i++) {
    const s = i * 0.07
    const th = 90 * (1 - flex(seg(p, s, s + 0.4), 0.84, 0.024))
    a.push(i % 2 ? -th : th)
  }
  return { card: eio(seg(p, 0, 0.62)), a, flap: 96 * (1 - flex(seg(p, 0.4, 1), 0.72, 0.035, sm)) }
}

/**
 * The strip at p, on a 700 ms timeline: the card lifts over 0 to 340 ms (ease in out); its body fades by 130 ms; its
 * head hands off to the strip from 230 to 360 ms; the paper opens from 170 ms; panel i unfolds over 280 ms from
 * 170 + 45 i ms, from 88 degrees to flat. `panels` is how many panels are on screen (at most 9).
 */
export function stripPose(p, panels = 0) {
  const T = TT_FOLD.stripMs
  const t = p * T
  const n = Math.min(9, Math.max(0, panels | 0))
  const PAN = 280, STG = 45, FROM = 170
  const pan = []
  for (let i = 0; i < n; i++) {
    const x = seg(t, FROM + i * STG, FROM + i * STG + PAN)
    pan.push({ angle: (i % 2 ? 1 : -1) * 88 * (1 - eo(x)), opacity: clamp(x / 0.28), crease: 1 - seg(t, FROM + i * STG, FROM + i * STG + PAN + 80) })
  }
  return {
    lift: eio(seg(t, 0, 340)),
    body: 1 - seg(t, 0, 130),
    head: 1 - seg(t, 230, 340),
    strip: eo(seg(t, 230, 360)),
    paper: eo(seg(t, FROM, Math.min(T, FROM + PAN + STG * Math.max(0, n - 1)))),
    pan,
  }
}

/** Reduced motion at p (220 ms): the card's slide or the strip's swap, and the feed's fade. */
export function reducedPose(p) {
  return { card: eio(p), fade: eio(p), swap: p >= 0.5 ? 1 : 0 }
}

/** The clock: p after dtMs toward `to` at 1 / T per ms. A long frame counts as 50 ms, so a stall never jumps. */
export function foldStep(p, to, dtMs, T) {
  const d = Math.min(50, Math.max(0, dtMs)) / Math.max(1, T)
  return to > p ? Math.min(to, p + d) : Math.max(to, p - d)
}

/**
 * Which form fits: side when the sheet's least width fits beside the glided card, else strip. `card` is the card's
 * rest rect { left, top, width, height } in viewport px, centered. Returns { form, W } with W the sheet's width.
 */
export function foldForm(vw, card) {
  if (!card || !(card.width > 0)) return { form: 'strip', W: 0 }
  const want = vw >= 1600 ? TT_FOLD.sheetWWide : TT_FOLD.sheetW
  // The card glides left by (W - inset) / 2 and the sheet ends (W - inset) / 2 right of the card's right edge, so the
  // pair stays centered: room for W is vw - card.width + inset - 2 margins.
  const room = vw - card.width + TT_FOLD.inset - 2 * TT_FOLD.margin
  const W = Math.floor(Math.min(want, room) / 6) * 6
  return W >= TT_FOLD.sheetWMin ? { form: 'side', W } : { form: 'strip', W: 0 }
}

/**
 * The side form's geometry: the card's glide in px and the sheet's open rect. `clearTop` is the lowest edge of the
 * page's own corner pieces over the sheet's ground (TtFeedFold `avoid`); the sheet starts under it, shorter.
 */
export function sideGeometry(card, W, clearTop = 0) {
  const shift = Math.round((W - TT_FOLD.inset) / 2)
  const top = Math.max(card.top + TT_FOLD.shorter / 2, Math.ceil(Number(clearTop) || 0))
  const h = Math.max(0, card.top + card.height - TT_FOLD.shorter / 2 - top)
  return {
    shift,
    sheet: { left: card.left + card.width - TT_FOLD.inset - shift, top, width: W, height: h - (h % 2) },
  }
}

/**
 * The strip form's geometry: the strip's rect, the sheet's rect under it, and the card's lift (px up) and clip (px
 * off its bottom) when it is the strip. `insetTop` is the safe area's top.
 */
export function stripGeometry(card, vh, insetTop = 0) {
  const top = TT_FOLD.pad + (Number(insetTop) || 0)
  const sheetTop = top + TT_FOLD.strip + 6
  return {
    strip: { left: card.left, top, width: card.width, height: TT_FOLD.strip },
    sheet: { left: card.left, top: sheetTop, width: card.width, height: Math.max(0, vh - sheetTop) },
    lift: Math.max(0, card.top - top),
    clip: Math.max(0, card.height - TT_FOLD.strip),
  }
}

/** Shade from the angle: light up and to the left of the viewer. lam is the facing term, steep the slope. */
export const foldDark = (lam, steep) => (0.86 - lam) * 0.46 + 0.1 * steep
