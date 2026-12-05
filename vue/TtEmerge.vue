<template>
  <div ref="root" class="tt-em" :class="`is-${phase}`" :style="rootVars">
    <div class="tt-em-box" :style="boxStyle">
      <div ref="cardEl" class="tt-em-card">
        <slot :rect="box" :phase="phase" />
        <!-- the stop's pin at the card's size: seen while the card is a disc, gone once it has grown -->
        <div ref="dotEl" class="tt-em-dot" aria-hidden="true"><slot name="dot" /></div>
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * The emergence (for 1.16.0; core/emerge.js). Over the live map, the card grows out of its stop's pin: a disc the
 * size of the pin at the point the camera put the stop (nav's arriveCamera), opening into the card's box (core's
 * ttCardRect, or the host's own `rect`) after `delay` ms, so the camera lands first. It rests there, the map still
 * live around it, until the host calls leave(): then it shrinks back into the pin and `left` is emitted. Ported from
 * VeryThere's stop card, with the card held to the kit's 8:15.
 * The default slot is what rises ({ rect, phase }): a TtPack holding the card, a TtCard, or the host's own. The dot
 * slot is the pin's face shown on the disc (the stop's number, say), over a fill of --tt-em-dot.
 * Props: origin(kind) (the point, in viewport px, the card grows from at 'enter' and files into at 'leave'; unset, the
 * box's own dotX and dotY), rect (unset, ttCardRect from the window, the safe area read off this component's own root,
 * and `chrome`), chrome (60: the page's top chrome below the safe top, on a phone), delay (ms before the bloom; the
 * host passes ttEmergeDelay()), animate (false: a 200 ms fade in place of the bloom, as on a reload mid-card), dy (px
 * the box is moved down, for a host whose clock moves the card each frame), buzz (a 10 ms buzz as it lands), radius
 * (the corner at rest; unset, a table card's), reduced() (unset, prefers-reduced-motion: a 200 ms fade in and out).
 * Nothing shows before the bloom starts, and the box takes taps only while the card is at rest (phase 'shown'); the
 * rest of the screen is the map's. Web Animations only, no timers; where the API is missing (or on the server) the
 * card is simply there. Emits landed ({ animated }) and left. Exposed: leave() (resolves true once filed away),
 * grow(from) (the card grows from a smaller one's rect on screen, the pack's card say, to the box), phase (waiting,
 * entering, shown, leaving, gone), rect.
 * Its colors and type are its own custom properties on the root, each with a fallback, so it needs no stylesheet of
 * the host's. It never writes to the page outside itself.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { TT_EMERGE_EASE, TT_EMERGE_MS, ttCardRect, ttEmergeFrames, ttEmergeOrigin, ttGrowFrom } from '../core/emerge.js'

const props = defineProps({
  origin: { type: Function, default: null },
  rect: { type: Object, default: null },
  chrome: { type: Number, default: 60 },
  delay: { type: Number, default: 0 },
  animate: { type: Boolean, default: true },
  dy: { type: Number, default: 0 },
  buzz: { type: Boolean, default: true },
  radius: { type: Number, default: null },
  reduced: { type: Function, default: null },
})
const emit = defineEmits(['landed', 'left'])

const phase = ref('waiting') // waiting | entering | shown | leaving | gone
const root = ref(null)
const cardEl = ref(null)
const dotEl = ref(null)
const vw = ref(typeof window !== 'undefined' ? window.innerWidth : 390)
const vh = ref(typeof window !== 'undefined' ? window.innerHeight : 844)
const insets = ref({ top: 0, bottom: 0 })

const box = computed(() => props.rect || ttCardRect(vw.value, vh.value, { ...insets.value, chrome: props.chrome }))
const boxStyle = computed(() => {
  const r = box.value
  return {
    left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
    ...(props.dy ? { transform: `translate3d(0, ${Math.round(props.dy * 100) / 100}px, 0)` } : {}),
  }
})
const rootVars = computed(() => ({ '--tt-em-w': `${box.value.width}px` }))

let running = []
let gone = false

function isReduced() {
  if (props.reduced) return !!props.reduced()
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
}

function point(kind) {
  let p = null
  if (props.origin) {
    try { p = props.origin(kind) } catch { p = null }
  } else p = { x: box.value.dotX, y: box.value.dotY }
  return ttEmergeOrigin(p, vw.value, vh.value)
}

// One Web Animation, kept so the unmount can cancel it (a cancel rejects its finished, which nothing else may await)
function run(el, frames, opts) {
  const a = el.animate(frames, opts)
  a.finished?.catch?.(() => {})
  running.push(a)
  return a
}
function clear() {
  const list = running
  running = []
  list.forEach((a) => a.cancel())
}
const settled = (a) => a.finished.then(() => true, () => false)

async function enter() {
  const el = cardEl.value
  if (gone || !el) return
  phase.value = 'entering'
  if (typeof el.animate !== 'function') return landed(false)
  const p = props.animate && !isReduced() ? point('enter') : null
  const delay = Math.max(0, Number(props.delay) || 0)
  if (!p) {
    await settled(run(el, ttEmergeFrames('enter', box.value, null), { duration: TT_EMERGE_MS.fade, delay, easing: 'ease-out', fill: 'backwards' }))
    if (!gone) landed(false)
    return
  }
  // the pin's face covers the disc from the start, and fades as it grows
  if (dotEl.value) {
    run(dotEl.value, [{ opacity: 1 }, { opacity: 0 }], { duration: TT_EMERGE_MS.dotOut, delay: delay + TT_EMERGE_MS.dotOutDelay, easing: 'linear', fill: 'both' })
  }
  const frames = ttEmergeFrames('enter', box.value, p, { dy: props.dy, radius: props.radius })
  // filled backwards, so the card is unseen through the delay as well
  await settled(run(el, frames, { duration: TT_EMERGE_MS.enter, delay, easing: TT_EMERGE_EASE.enter, fill: 'backwards' }))
  if (!gone) landed(true)
}

function landed(animated) {
  clear()
  phase.value = 'shown'
  emit('landed', { animated })
  if (props.buzz) {
    try { navigator.vibrate?.(10) } catch { /* a page without vibration */ }
  }
}

async function leave() {
  if (phase.value !== 'shown') return false
  phase.value = 'leaving'
  clear()
  const el = cardEl.value
  if (el && typeof el.animate === 'function') {
    const p = isReduced() ? null : point('leave')
    if (!p) {
      await settled(run(el, ttEmergeFrames('leave', box.value, null), { duration: TT_EMERGE_MS.fade, easing: 'linear', fill: 'forwards' }))
    } else {
      if (dotEl.value) {
        run(dotEl.value, [{ opacity: 0 }, { opacity: 1 }], { duration: TT_EMERGE_MS.dotIn, delay: TT_EMERGE_MS.dotInDelay, easing: 'linear', fill: 'forwards' })
      }
      const frames = ttEmergeFrames('leave', box.value, p, { dy: props.dy, radius: props.radius })
      await settled(run(el, frames, { duration: TT_EMERGE_MS.leave, easing: TT_EMERGE_EASE.leave, fill: 'forwards' }))
    }
  }
  if (gone) return false
  phase.value = 'gone'
  emit('left')
  return true
}

// The card grows from a smaller card on screen (its getBoundingClientRect) to the box, as the host swaps one for the
// other: the pack's card for the full card, say. Resolves false when it can't run (reduced motion: the swap is enough).
function grow(from) {
  const el = cardEl.value
  const t = ttGrowFrom(from, box.value, { dy: props.dy })
  if (!t || phase.value !== 'shown' || !el || typeof el.animate !== 'function' || isReduced()) return Promise.resolve(false)
  return settled(run(el, [{ transform: t }, { transform: 'none' }], { duration: TT_EMERGE_MS.grow, easing: TT_EMERGE_EASE.enter }))
}

function onResize() {
  vw.value = window.innerWidth
  vh.value = window.innerHeight
}

onMounted(async () => {
  try {
    const cs = getComputedStyle(root.value)
    insets.value = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 }
  } catch { /* no styles: no safe area */ }
  onResize()
  window.addEventListener('resize', onResize)
  await nextTick()
  enter()
})

onBeforeUnmount(() => {
  gone = true
  window.removeEventListener('resize', onResize)
  clear()
})

defineExpose({ leave, grow, phase, rect: box })
</script>

<style>
/* Over the whole screen and click-through; its padding is the safe area, read once to place the card */
.tt-em {
  --tt-em-display: var(--pc-display, 'Big Shoulders', 'Arial Narrow', sans-serif);
  position: fixed; inset: 0; z-index: var(--tt-em-z, 40); pointer-events: none; box-sizing: border-box;
  padding: env(safe-area-inset-top, 0px) 0 env(safe-area-inset-bottom, 0px);
}
.tt-em-box { position: absolute; pointer-events: none; }
/* nothing shows before the bloom starts, and a card filed away no longer catches taps */
.tt-em.is-waiting .tt-em-box, .tt-em.is-gone .tt-em-box { visibility: hidden; }
.tt-em.is-shown .tt-em-box { pointer-events: auto; }
.tt-em-card { position: relative; width: 100%; height: 100%; }
/* the pin's face: its fill, its ink, and a numeral that reads 15 px on the 30 px disc */
.tt-em-dot {
  position: absolute; inset: 0; z-index: 1; opacity: 0; pointer-events: none;
  display: flex; align-items: center; justify-content: center;
  background: var(--tt-em-dot, #12261C); color: var(--tt-em-dot-on, #FFFFFF);
  font: 800 calc(var(--tt-em-w) * .5)/1 var(--tt-em-display);
}
</style>
