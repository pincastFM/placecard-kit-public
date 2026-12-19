<template>
  <div ref="root" class="tt-cd" :data-side="cur">
    <div
      ref="cardEl" class="tt-cd-card" :class="{ 'is-lifted': lifted, 'is-drag': dragging }" :style="dragStyle"
      role="group" tabindex="0" :aria-label="name"
    >
      <TtFace
        v-for="s in SIDES" :key="s" :ref="el => setFace(s, el)" :class="faceClass(s)" :inert="s !== cur || undefined" :aria-hidden="s !== cur ? 'true' : undefined"
        :card="card" :side="s" :data="data" :fonts="fonts" :copyright="copy" :labels="labels"
        :img-for="imgFor" :img-hero="imgHero" :large-text="largeText" credit-link
      >
        <template v-if="$slots.art" #art><slot name="art" :card="card" /></template>
        <template v-if="$slots.more" #more="m"><slot name="more" v-bind="m" /></template>
        <template v-if="$slots.head" #head="m"><slot name="head" v-bind="m" /></template>
        <template v-if="$slots.foot" #foot="m"><slot name="foot" v-bind="m" /></template>
      </TtFace>
    </div>
  </div>
</template>

<script setup>
/**
 * 1.1.0: one card in the host's own layout, not a dialog (Treehopper's CardShell role: the species card, the tree
 * card, the hunt's card once the app's own rise lands it). Both TtFace sides stay mounted; the side not shown is hidden
 * in place and inert, so a typed draft or a scrolled back survives a turn. It fills its parent's width at 8:15.
 * The turn is TtStage's: two halves, 230 ms out to the edge (CR_EASE.in) and 290 ms in (CR_EASE.end), the card lifted
 * between (is-lifted). A tap on the card, Enter or Space on it, or a horizontal swipe turns it; the swipe follows the
 * thumb (past 90 degrees the other side shows) and a release past min(64 px, 18% of the width) or 50 degrees finishes
 * the turn the way it was going, else it settles back. A control inside (link, button, field) keeps its own tap and
 * keys; a click right after a swipe is swallowed. Reduced motion: no follow, the two sides crossfade (180 ms).
 * Props: card, data (the collection's sets, rarities, faces), side (v-model:side, 'front' or 'back'), label (the
 * group's name; unset, the card's title), labels and copyright as TtTable passes them to its faces (no, of, retired,
 * copyright), fonts (TtFace's), reduced() (unset, prefers-reduced-motion), quiver (true, or a function of the card
 * read once at mount; 1200 ms later a card still on its front and untouched turns rotateY(-12deg) at .45 over 520 ms
 * and back, as TtStage), print (true or ttPrint's options: core ttPrint's light and finger tilt on this card only,
 * started at mount, stopped at unmount). ttLock is never called. Slots art (the front's) and more (the back's, { card }).
 * 1.2.0: slots head and foot ({ card }), the back's head action and its foot outside the scroll (TtFace).
 * 1.2.0: readBack (false; CardShell's rule): true, a tap that starts and ends in the shown back's body
 * (.ttf-bk-body, its scroll) is the reader's, not a turn; a swipe from there still turns. hold (false; CardShell's
 * canTurn false): true, the person's turns wait (no press is kept, Enter and Space do nothing); v-model:side and the
 * exposed flip() still turn the card (the host's Collect).
 * Exposed: flip(), quiver(when) (arms it now, as CardShell's: false on the back or under reduced motion), sweep()
 * (the foil's, which also runs once at mount on a foil card), side(), el.
 * 1.18.0, each opt-in; unset, the card and its faces are 1.17.0's, markup and behavior:
 *   emit turnstart ({ to: 'front' | 'back' }): sent inside the person's tap, Enter or Space, or swipe release that
 *   turns the card, before the turn's first frame, so the host can prime a sound in the same gesture (useTtStory).
 *   None while held, and none for flip() or v-model:side (the host that turns the card is in its own gesture).
 *   readBack: 'all': a tap anywhere on the shown back is the reader's; a swipe still turns it, as do Enter and Space.
 *   stampIn: the face's stamp lands at mount (the Studio stamp, the Treehopper stamp, or the chip that carries the
 *   card's number) from scale 1.6 and -6 degrees to rest in 200 ms; none under reduced motion. Exposed stamp() runs
 *   it when the host's card lands (a card grown unseen first, as TtEmerge's), returning whether it ran.
 *   keyFocus: after a turn by Enter or Space, focus moves to the new side's first link or button; a back with none
 *   focuses its body, which then scrolls by keys (arrows 60 px, Space and Page keys 85% of its height, smooth unless
 *   reduced motion).
 *   imgFor, imgHero and largeText reach both faces (TtFace's), and a card's creditHref links its credit.
 *   Exposed turning(): true while the card turns or follows a swipe.
 * 1.24.0, the card feel: the turn above (tap, Enter, Space, the swipe, its thresholds, the swallowed click, readBack,
 *   hold, the crossfade) is now core ttTurn, the same rules moved there unchanged, so the own card shell of a host
 *   turns the same way. Prop feel (true, false or the options of ttPrint, read at mount as print is): the light and
 *   the press of core ttPrint on the faces of this card that feel (data-feel, core ttFeelOn).
 * 1.25.0, the feel on every card: unset, the light and the press run anyway, with print's options when print is an
 *   object (its ttPrint options, e.g. { tilt: false }); feel false turns them off.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import TtFace from './TtFace.vue'
import { ttPrint } from '../core/print.js'
import { ttTurn, ttTurnTransform } from '../core/turn.js'

const SIDES = ['front', 'back']
const props = defineProps({
  card: { type: Object, required: true },
  data: { type: Object, default: null },
  side: { type: String, default: 'front' },
  label: { type: String, default: '' },
  labels: { type: Object, default: () => ({}) },
  copyright: { type: String, default: '' },
  fonts: { type: Boolean, default: true },
  reduced: { type: Function, default: null },
  quiver: { type: [Boolean, Function], default: false },
  print: { type: [Boolean, Object], default: false },
  // 1.24.0: the light and the press (true, false or the options of ttPrint). 1.25.0: unset (null), on (print's
  // options when print is an object); false turns them off
  feel: { type: [Boolean, Object], default: null },
  // 1.2.0: a tap in the back's body is the reader's; the person's turns held. 1.18.0: readBack 'all', a tap anywhere
  // on the shown back
  readBack: { type: [Boolean, String], default: false },
  hold: { type: Boolean, default: false },
  // 1.18.0: the stamp lands at mount; focus follows a turn by keys; the faces' photo and type (TtFace's)
  stampIn: { type: Boolean, default: false },
  keyFocus: { type: Boolean, default: false },
  imgFor: { type: Function, default: null },
  imgHero: { type: Boolean, default: false },
  largeText: { type: Boolean, default: false },
})
const emit = defineEmits(['update:side', 'turnstart'])

const norm = s => (s === 'back' ? 'back' : 'front')
const other = s => (s === 'back' ? 'front' : 'back')
const root = ref(null)
const cardEl = ref(null)
const cur = ref(norm(props.side)) // the side shown
const fading = ref(null) // reduced motion: the side fading out
const lifted = ref(false)
const dragging = ref(false)
const dragV = ref(null) // the angle under the thumb, null at rest
// 1.24.0: the turn (core ttTurn), from mount; it keeps the side asked for and whether a turn is under way
let turner = null
const faces = {}

const name = computed(() => props.label || (props.card && props.card.title) || '')
const copy = computed(() => props.copyright || (props.labels && props.labels.copyright) || '')
const faceClass = s => (s === cur.value ? undefined : s === fading.value ? 'is-under tt-cd-out' : 'is-under')
function setFace(s, el) { faces[s] = el || null }
function isReduced() {
  if (props.reduced) return !!props.reduced()
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
const dragStyle = computed(() => (dragV.value == null ? undefined : { transform: ttTurnTransform(dragV.value) }))

// The first-card quiver, and anything the person does first calls it off
let touched = false
let qTimer = null
let qAnim = null
function touch() {
  touched = true
  if (qTimer) { clearTimeout(qTimer); qTimer = null }
  if (qAnim) { qAnim.cancel(); qAnim = null }
}
function armQuiver() {
  if (qTimer) clearTimeout(qTimer)
  qTimer = setTimeout(() => {
    qTimer = null
    const el = cardEl.value
    if (touched || (turner && turner.turning()) || cur.value !== 'front' || !el || typeof el.animate !== 'function') return
    qAnim = el.animate([
      { transform: 'rotateY(0deg)' }, { transform: 'rotateY(-12deg)', offset: 0.45 }, { transform: 'rotateY(0deg)' },
    ], { duration: 520, easing: 'ease-in-out' })
    qAnim.onfinish = () => { qAnim = null }
  }, 1200)
}
function quiver(when) {
  if (isReduced() || cur.value !== 'front') return false
  if (typeof when === 'function' && !when(props.card)) return false
  touched = false
  armQuiver()
  return true
}
function sweep() { const f = faces[cur.value]; if (f && f.sweep) f.sweep() }

// ── the turn (core ttTurn). by: true for the person's tap or key (1.18.0: turnstart first, inside the gesture); the
// exposed flip() and a host's call with an event leave it unset. Returns whether it turned.
function flip(by) { return turner ? turner.flip(by) : false }
watch(() => props.side, (v) => { if (turner) turner.to(v) })
function startTurn() {
  turner = ttTurn({
    el: cardEl.value, side: cur.value, reduced: isReduced, tick: nextTick,
    readBack: () => props.readBack, hold: () => props.hold, keyFocus: () => props.keyFocus,
    show: (s) => { cur.value = s },
    lift: (on) => { lifted.value = on },
    drag: (on) => { dragging.value = on },
    angle: (v) => { dragV.value = v },
    fading: (s) => { fading.value = s },
    turnstart: e => emit('turnstart', e),
    change: s => emit('update:side', s),
    touch,
    // 1.18.0, keyFocus: the back's body scrolls by keys while it has focus
    key: e => props.keyFocus && bodyKey(e),
    focus: focusShown,
  })
}

// 1.18.0, keyFocus: after a turn by keys, focus goes to the shown side's first link or button; a back with none
// focuses its body (made focusable then), and the body scrolls by keys while it has focus
const CONTROLS = 'a[href], button:not([disabled])'
function shownFace() { return cardEl.value ? cardEl.value.children[SIDES.indexOf(cur.value)] || null : null }
function focusOn(el) {
  try { el.focus({ preventScroll: true }) } catch (_) { return false }
  return typeof document !== 'undefined' && document.activeElement === el
}
function focusShown() {
  const face = shownFace()
  if (!face || face.closest('[inert]')) return
  for (const c of face.querySelectorAll(CONTROLS)) {
    if (c.closest('[inert], [hidden]')) continue
    if (focusOn(c)) return
  }
  const body = cur.value === 'back' ? face.querySelector('.ttf-bk-body') : null
  if (body) {
    if (!body.hasAttribute('tabindex')) body.setAttribute('tabindex', '-1')
    if (focusOn(body)) return
  }
  if (cardEl.value) focusOn(cardEl.value)
}
function bodyKey(e) {
  const b = e.target
  if (cur.value !== 'back' || !b || !b.classList || !b.classList.contains('ttf-bk-body')) return false
  if (!cardEl.value || !cardEl.value.contains(b) || b.closest('[inert]')) return false
  const pg = Math.round(b.clientHeight * 0.85)
  const dy = { ArrowDown: 60, ArrowUp: -60, PageDown: pg, PageUp: -pg, ' ': e.shiftKey ? -pg : pg, Spacebar: e.shiftKey ? -pg : pg }[e.key]
  if (dy == null) return false
  e.preventDefault()
  const behavior = isReduced() ? 'auto' : 'smooth'
  if (typeof b.scrollBy === 'function') b.scrollBy({ top: dy, behavior })
  else b.scrollTop += dy
  return true
}

// 1.18.0: the stamp lands (stampIn at mount, or stamp() when the host's card lands), as a walk app's stop card does
const STAMP_IN = [{ transform: 'scale(1.6) rotate(-6deg)', opacity: 0 }, { transform: 'none', opacity: 1 }]
function stamp() {
  if (isReduced() || cur.value !== 'front' || !cardEl.value) return false
  const face = cardEl.value.children[SIDES.indexOf('front')]
  if (!face) return false
  let el = face.querySelector('.ttf-pc-stamp:not([data-spot]), .ttf-stamp:not([data-spot])')
  if (!el) { const no = face.querySelector('.ttf-chip .ttf-no'); el = no ? no.closest('.ttf-chip') : null }
  if (!el || typeof el.animate !== 'function') return false
  el.animate(STAMP_IN, { duration: 200, easing: 'cubic-bezier(.2, .8, .2, 1)' })
  return true
}
let stopPrint = null
onMounted(() => {
  if (cardEl.value) startTurn()
  if (props.quiver && cur.value === 'front' && !isReduced() && (typeof props.quiver !== 'function' || props.quiver(props.card))) { touched = false; armQuiver() }
  if (props.card && props.card.foil && !isReduced()) sweep()
  // 1.24.0: feel. 1.25.0: unset, on, with print's options when print is an object
  const feel = props.feel == null ? (props.print && typeof props.print === 'object' ? props.print : true) : props.feel
  if (feel && root.value) stopPrint = ttPrint({ ...(typeof feel === 'object' ? feel : {}), root: root.value, card: '.tt-cd-card' })
  if (props.stampIn) stamp()
})
onBeforeUnmount(() => {
  touch()
  if (stopPrint) stopPrint()
  stopPrint = null
  if (turner) turner.stop()
})

defineExpose({ flip, quiver, sweep, side: () => cur.value, el: root, stamp, turning: () => !!turner && turner.turning() })
</script>

<style>
/* TtCard (1.1.0): one card in the host's layout. The stage card's look (cardroom.css .tt-st-wrap, .tt-st-card) under
   its own classes, since the card sits outside any .tt: the same shadow tokens (--shadow-stage; a print card's
   --pc-rest and --pc-lift on the wrap so it narrows on the turn), the stock's edge while it turns, the finger tilt's
   lift. The side not shown is hidden in place (is-under, as TtStage's card under); both are 8:15 of one width.
   1.24.0, as cardroom.css: the wrap's shadow and the card's 3D on a face that prints or feels, the stock's edge on
   one that prints, the press on one that feels (data-feel). */
.tt-cd{position:relative;width:100%;perspective:1600px}
.tt-cd-card{position:relative;width:100%;cursor:pointer;touch-action:pan-y;-webkit-tap-highlight-color:transparent;
  filter:var(--shadow-stage, drop-shadow(0 18px 36px rgba(0,0,0,.55)) drop-shadow(0 2px 2px rgba(0,0,0,.5)))}
.tt-cd-card:focus{outline:none}
.tt-cd-card:focus-visible{outline:2px solid var(--tt-cd-focus, currentColor);outline-offset:3px}
.tt-cd:has(> .tt-cd-card > .ttf:is([data-print],[data-feel])){transition:filter 180ms ease-out;
  filter:var(--pc-rest, drop-shadow(0 18px 36px rgba(0,0,0,.55)) drop-shadow(0 2px 2px rgba(0,0,0,.5)))}
.tt-cd:has(> .tt-cd-card:is(.is-lifted,[data-tt-held]) > .ttf:is([data-print],[data-feel])){filter:var(--pc-lift, drop-shadow(0 30px 52px rgba(0,0,0,.55)) drop-shadow(0 4px 6px rgba(0,0,0,.45)))}
.tt-cd-card:has(> .ttf:is([data-print],[data-feel])){border-radius:4px;filter:none;transform-style:preserve-3d}
.tt-cd-card.is-lifted:has(> .ttf[data-print])::before,.tt-cd-card.is-lifted:has(> .ttf[data-print])::after{
  content:"";position:absolute;top:1px;bottom:1px;width:var(--pc-stock-t, 4px);transform:rotateY(90deg);pointer-events:none;
  --st-l:var(--edge-line, var(--thf-frame, rgba(40,30,20,.5)));
  background:linear-gradient(90deg, var(--st-l) 0 1px, var(--edge-core, #DCD4C2) 1px calc(100% - 1px), var(--st-l) calc(100% - 1px))}
.tt-cd-card.is-lifted:has(> .ttf[data-print])::before{left:calc(var(--pc-stock-t, 4px) / -2)}
.tt-cd-card.is-lifted:has(> .ttf[data-print])::after{right:calc(var(--pc-stock-t, 4px) / -2)}
[data-tt-tilt] .tt-cd-card > .ttf[data-feel]{transition:translate 180ms ease-out}
[data-tt-tilt] .tt-cd-card[data-tt-held] > .ttf[data-feel]:not(.is-under){translate:0 0 24px}
@media (prefers-reduced-motion:reduce){ [data-tt-tilt] .tt-cd-card > .ttf[data-feel]{transition:none} }
.tt-cd-card > .ttf{width:100%}
.tt-cd-card > .ttf.is-under{position:absolute;left:0;top:0;visibility:hidden;opacity:0;pointer-events:none}
.tt-cd-card > .ttf.is-under.tt-cd-out{visibility:visible}
.tt-cd-card > .ttf-front,.tt-cd-card.is-drag{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
/* a swipe turning the card holds the face flat on it: the press's lean and lift let go (core/print.js), at once */
.tt-cd-card.is-drag > .ttf[data-feel]{rotate:none !important;translate:none !important;transition:none !important}
.tt-cd-card .ttf-back .ttf-bk-body{touch-action:pan-y}
</style>
