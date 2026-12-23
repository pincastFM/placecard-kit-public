<template>
  <!-- The feed's fold (side on a desktop, strip on a phone). It mounts on the body, beside the
       host's card: the host keeps its card and moves it by the `pose` this part emits each frame. -->
  <Teleport to="body">
    <div ref="root" class="tt-fold" :class="[rootClass, 'is-' + form, { 'is-live': phase !== 'shut', 'is-rm': rm }]" :style="rootVars">
      <template v-if="form === 'side'">
        <div ref="gsh" class="tt-fold-gsh" aria-hidden="true"></div>
        <div ref="scene" class="tt-fold-scene" aria-hidden="true" inert><div ref="rig" class="tt-fold-rig"></div></div>
      </template>
      <div v-else ref="strip" class="tt-fold-strip" :style="stripStyle" :inert="phase !== 'open' || null"
        @pointerdown="onStripDown" @click="onStripClick">
        <slot name="strip" :close="() => go(0, true)" />
      </div>
      <section ref="sheet" class="tt-fold-sheet" :style="sheetStyle" role="region" :aria-label="title" tabindex="-1"
        :inert="phase !== 'open' || null">
        <div v-if="form === 'side'" class="tt-fold-run">
          <span class="tt-fold-kicker">{{ kicker }}</span>
          <button type="button" class="tt-fold-x" @click="go(0, true)">{{ w.close }}</button>
        </div>
        <div ref="scroll" class="tt-fold-scroll"><slot /></div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
/**
 * The feed's fold (TtFeedFold): `open` (v-model) unfolds the feed out of the host's card, and closing folds
 * it back in exactly the same way (ttFold.js: one clock, pose functions of p alone, so a press mid fold turns it
 * around where it stands).
 *
 * Side (a desktop with room beside the card): the card glides aside and the sheet unfolds to its right as a road map,
 * three panels across the top, then the lower half drops on one crease (900 ms). Each panel is a window onto
 * a copy of the live sheet; at rest the live sheet takes their place.
 * Strip (a phone, or a desktop without room): the card lifts to a 72 px strip (the host's `strip` slot: photo, name,
 * narration, Close) and the feed unfolds below it in pleats hinged at their top edges (about 700 ms). The
 * pleats are the feed's own rows (`panels`, a selector).
 * Reduced motion: 220 ms, a slide or a swap and a fade, no 3D.
 *
 * `anchor` is the card's rest rect { left, top, width, height } in viewport px. `pose` fires each frame with
 * { form, p, x, y, clip, body, head, hidden }: the host moves its card by x and y, clips clip px off its bottom, sets
 * its body's and head's opacity, and hides it when `hidden` (the strip stands in for it). Esc closes the feed when no
 * composer is open; focus moves into the sheet once it is flat after a press, and the host takes it back on `closed`.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import {
  TT_FOLD, clamp, eio, foldDark, foldForm, foldStep, mapPose, rad, reducedPose, seg, sideGeometry, stripGeometry, stripPose,
} from '../play/ttFold.js'
import { ttFeedWords } from '../play/ttFeed.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  anchor: { type: Object, default: null },
  title: { type: String, default: '' },
  kicker: { type: String, default: '' },
  insetTop: { type: Number, default: 0 },
  rootClass: { type: [String, Array, Object], default: '' },
  panels: { type: String, default: '.tt-fd-head, .tt-fd-count, .tt-fd-label, .tt-fd-item' },
  reduced: { type: Boolean, default: null },
  // The page's own pieces the sheet beside the card must not cover (a selector, e.g. a corner panel): it starts under them.
  avoid: { type: String, default: '' },
  labels: { type: Object, default: null },
})
const emit = defineEmits(['update:open', 'pose', 'opened', 'closed'])
provide('ttFoldOpen', computed(() => props.open)) // a feed inside closes its composer with the fold
const w = computed(() => ttFeedWords(props.labels))

const root = ref(null)
const gsh = ref(null)
const scene = ref(null)
const rig = ref(null)
const strip = ref(null)
const sheet = ref(null)
const scroll = ref(null)

// Geometry
const vw = ref(typeof window !== 'undefined' ? window.innerWidth : 390)
const vh = ref(typeof window !== 'undefined' ? window.innerHeight : 844)
const sysRm = ref(false)
const rm = computed(() => (props.reduced == null ? sysRm.value : props.reduced))
const fit = computed(() => foldForm(vw.value, props.anchor))
const form = computed(() => fit.value.form)
const clearTop = ref(0)
const side = computed(() => (form.value === 'side' && props.anchor ? sideGeometry(props.anchor, fit.value.W, clearTop.value) : null))
// The lowest edge of an `avoid` piece over the sheet's ground, measured before each open and on a resize.
function measureAvoid() {
  let ct = 0
  if (props.avoid && form.value === 'side' && props.anchor && typeof document !== 'undefined') {
    const g = sideGeometry(props.anchor, fit.value.W, 0).sheet
    for (const el of document.querySelectorAll(props.avoid)) {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0 && r.right > g.left && r.left < g.left + g.width && r.top < g.top + g.height && r.bottom > g.top) ct = Math.max(ct, r.bottom + 12)
    }
  }
  clearTop.value = ct
}
const strp = computed(() => (form.value === 'strip' && props.anchor ? stripGeometry(props.anchor, vh.value, props.insetTop) : null))
const px = (n) => Math.round(n) + 'px'
const rect = (r) => (r ? { left: px(r.left), top: px(r.top), width: px(r.width), height: px(r.height) } : {})
const sheetStyle = computed(() => rect(side.value ? side.value.sheet : strp.value ? strp.value.sheet : null))
const stripStyle = computed(() => rect(strp.value ? strp.value.strip : null))
// The composer sits on the sheet beside the card (feed.css --tt-cmp-x, --tt-cmp-w); on a phone it spans the screen.
const rootVars = computed(() => {
  const s = side.value && side.value.sheet
  return s ? { '--tt-cmp-x': px(s.left + s.width / 2), '--tt-cmp-w': px(s.width - 28) } : null
})

// The clock
let p = 0
let target = 0
let raf = 0
let folding = false
let wantFocus = false
let pans = []
let built = null
const phase = ref('shut') // shut | moving | open
const T = () => (rm.value ? TT_FOLD.reducedMs : form.value === 'side' ? TT_FOLD.sideMs : TT_FOLD.stripMs)

function run() {
  if (raf) return
  let last = performance.now()
  const tick = (now) => {
    const dt = now - last
    last = now
    p = foldStep(p, target, dt, T())
    render(p)
    if (p === target) { raf = 0; settle() } else raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}

function go(to, fromUser) {
  to = to ? 1 : 0
  if (to !== target || phase.value === 'shut') emit('update:open', to === 1)
  target = to
  if (to === 1) wantFocus = !!fromUser
  if (to === 1 && p === 0) measureAvoid()
  if (p === to) { settle(); return }
  enter()
  run()
}

// Into motion: the live sheet hides behind its copies (side), or its rows become pleats (strip).
function enter() {
  phase.value = 'moving'
  if (rm.value) return
  if (form.value === 'side' && !folding) { buildMap(); folding = true }
  if (form.value === 'strip' && !folding) { pickPanels(); folding = true }
}

// At rest: open shows the live sheet, shut hides everything and gives the card back.
function settle() {
  if (form.value === 'side') clearMap()
  else clearPanels()
  folding = false
  render(p)
  if (p >= 1) {
    phase.value = 'open'
    emit('opened')
    if (wantFocus) {
      wantFocus = false
      nextTick(() => { try { sheet.value && sheet.value.focus({ preventScroll: true }) } catch (e) { /* no focus */ } })
    }
  } else {
    phase.value = 'shut'
    emit('closed')
  }
}

// Each frame: only transform, opacity and clip change
function render(q) {
  const a = props.anchor
  if (!a) return
  if (form.value === 'side') renderSide(q)
  else renderStrip(q)
}

function renderSide(q) {
  const g = side.value
  if (!g) return
  const s = sheet.value
  if (rm.value || !folding) {
    const e = rm.value ? reducedPose(q).card : (q >= 1 ? 1 : 0)
    emit('pose', { form: 'side', p: q, x: -g.shift * e || 0, y: 0, clip: 0, body: 1, head: 1, hidden: false })
    if (s) {
      s.style.visibility = q > 0 ? 'visible' : 'hidden'
      s.style.opacity = rm.value ? eio(q).toFixed(3) : ''
      s.style.transform = ''
    }
    if (gsh.value) {
      Object.assign(gsh.value.style, { left: px(g.sheet.left + 4), top: px(g.sheet.top + 12), width: px(g.sheet.width), height: px(g.sheet.height),
        transform: '', opacity: (q >= 1 || rm.value ? eio(q) : 0).toFixed(3) })
    }
    return
  }
  const pose = mapPose(q)
  const dx = -g.shift * pose.card
  emit('pose', { form: 'side', p: q, x: dx || 0, y: 0, clip: 0, body: 1, head: 1, hidden: false })
  if (s) s.style.visibility = 'hidden'
  const hinge = props.anchor.left + props.anchor.width - TT_FOLD.inset
  if (rig.value) Object.assign(rig.value.style, { left: px(hinge), top: px(g.sheet.top), transform: `translate3d(${dx.toFixed(2)}px,0,0)` })
  let ext = 0
  let extH = g.sheet.height
  if (built) {
    ext = poseChain(built.main, pose.a, built.w)
    const b = pose.flap
    const r = rad(b)
    for (const fl of built.flaps) {
      fl.el.style.transform = `rotateX(${(-b).toFixed(3)}deg)`
      fl.el.style.visibility = b < 93 ? 'visible' : 'hidden'
      const d = foldDark(0.3 * Math.sin(r) + 0.86 * Math.cos(r), Math.abs(Math.sin(r)) * 1.6)
      paint(fl, d, d)
      fl.c.style.opacity = clamp(Math.abs(b) / 50).toFixed(3)
    }
    extH = built.h * (1 + Math.max(0, Math.cos(rad(clamp(b, 0, 90)))))
  }
  if (gsh.value) {
    Object.assign(gsh.value.style, { left: px(hinge + 4), top: px(g.sheet.top + 12), width: Math.max(0, ext).toFixed(1) + 'px',
      height: extH.toFixed(1) + 'px', transform: `translate3d(${dx.toFixed(2)}px,0,0)`, opacity: seg(q, 0.04, 0.42).toFixed(3) })
  }
}

function renderStrip(q) {
  const g = strp.value
  if (!g) return
  const s = sheet.value
  const st = strip.value
  if (rm.value) {
    const r = reducedPose(q)
    const fadeOut = 1 - seg(q, 0, 0.5)
    const fadeIn = seg(q, 0.5, 1)
    emit('pose', { form: 'strip', p: q, x: 0, y: r.swap ? -g.lift : 0, clip: r.swap ? g.clip : 0, body: fadeOut, head: fadeOut, hidden: q >= 1 })
    if (st) { st.style.opacity = fadeIn.toFixed(3); st.style.transform = ''; st.style.visibility = q > 0.5 ? 'visible' : 'hidden' }
    if (s) { s.style.opacity = fadeIn.toFixed(3); s.style.clipPath = ''; s.style.visibility = q > 0.5 ? 'visible' : 'hidden' }
    return
  }
  const pose = stripPose(q, pans.length)
  emit('pose', { form: 'strip', p: q, x: 0, y: -g.lift * pose.lift || 0, clip: g.clip * pose.lift, body: pose.body, head: pose.head, hidden: q >= 1 && !folding })
  if (st) {
    st.style.visibility = q > 0 ? 'visible' : 'hidden'
    st.style.opacity = pose.strip.toFixed(3)
    st.style.transform = pose.strip < 1 ? `translate3d(0,${((1 - pose.strip) * 6).toFixed(2)}px,0)` : ''
  }
  if (s) {
    s.style.visibility = q > 0 ? 'visible' : 'hidden'
    s.style.opacity = ''
    s.style.clipPath = pose.paper < 1 ? `inset(0 0 ${((1 - pose.paper) * 100).toFixed(2)}% 0 round 14px 14px 0 0)` : ''
  }
  pans.forEach((el, i) => {
    const pn = pose.pan[i]
    if (!pn) return
    el.style.transform = pn.angle ? `perspective(1000px) rotateX(${pn.angle.toFixed(2)}deg)` : ''
    el.style.opacity = pn.opacity.toFixed(3)
    el.style.setProperty('--tt-crease', pn.crease.toFixed(3))
  })
}

// Strip: the pleats are the feed's own rows on screen (at most 9), top to bottom
function pickPanels() {
  clearPanels()
  const sc = scroll.value
  if (!sc) return
  const top = sc.scrollTop
  const h = strp.value ? strp.value.sheet.height : sc.clientHeight
  pans = Array.from(sc.querySelectorAll(props.panels))
    .filter((el) => { const y = el.offsetTop; return y < top + h + 20 && y + el.offsetHeight >= top })
    .slice(0, 9)
  for (const el of pans) el.classList.add('tt-fold-pan')
}
function clearPanels() {
  for (const el of pans) {
    el.classList.remove('tt-fold-pan')
    el.style.transform = ''
    el.style.opacity = ''
    el.style.removeProperty('--tt-crease')
  }
  pans = []
}

// Side: the map's panels, each a window onto its own copy of the live sheet
function div(c) { const d = document.createElement('div'); d.className = c; return d }
function copySheet(dx, dy, W, H) {
  const c = sheet.value.cloneNode(true)
  c.removeAttribute('role'); c.removeAttribute('aria-label'); c.removeAttribute('tabindex'); c.removeAttribute('inert')
  c.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'))
  c.style.cssText = `position:absolute;left:${dx}px;top:${dy}px;width:${W}px;height:${H}px;margin:0;visibility:visible;opacity:1;transform:none;box-shadow:none;clip-path:none`
  return c
}
function mkPanel(pw, ph, dx, dy, W, H, first) {
  const el = div('tt-fold-pn'), f = div('tt-fold-pf'), b = div('tt-fold-pb'), sl = div('tt-fold-ps is-l'), sr = div('tt-fold-ps is-r'), c = div('tt-fold-pc')
  el.style.width = pw + 'px'; el.style.height = ph + 'px'
  f.append(copySheet(dx, dy, W, H), sl, sr)
  if (!first) f.append(c)
  el.append(b, f)
  return { el, sl, sr, c }
}
function buildMap() {
  clearMap()
  const g = side.value
  if (!g || !rig.value || !sheet.value) return
  const W = g.sheet.width, H = g.sheet.height
  const n = TT_FOLD.cols, pw = W / n, ph = H / TT_FOLD.rows
  const main = [], flaps = []
  let parent = rig.value
  for (let i = 0; i < n; i++) {
    const pn = mkPanel(pw, ph, -i * pw, 0, W, H, i === 0)
    pn.el.style.left = (i ? pw : 0) + 'px'
    parent.appendChild(pn.el); parent = pn.el; main.push(pn)
  }
  // The lower half hangs off each top panel and drops on one crease.
  main.forEach((pn, i) => {
    const fl = mkPanel(pw, ph, -i * pw, -ph, W, H, true)
    fl.el.classList.add('is-flap'); fl.el.style.top = ph + 'px'; fl.el.style.left = '0'
    fl.c.className = 'tt-fold-pc is-h'; fl.el.lastChild.append(fl.c)
    pn.el.appendChild(fl.el); flaps.push(fl)
  })
  const top = scroll.value ? scroll.value.scrollTop : 0
  rig.value.querySelectorAll('.tt-fold-scroll').forEach((sc) => { sc.scrollTop = top })
  built = { main, flaps, w: pw, h: ph }
  if (scene.value) scene.value.style.visibility = 'visible'
}
function clearMap() {
  if (rig.value) rig.value.replaceChildren()
  if (scene.value) scene.value.style.visibility = 'hidden'
  built = null
}
function paint(pn, dl, dr) {
  pn.sl.style.opacity = clamp(dl, 0, 0.72).toFixed(3)
  pn.sr.style.opacity = clamp(dr, 0, 0.72).toFixed(3)
}
function poseChain(arr, a, pw) {
  let prev = 0, ext = 0
  const d = a.map((ang) => { const r = rad(ang); return foldDark(-0.42 * Math.sin(r) + 0.86 * Math.cos(r), Math.abs(Math.sin(r))) })
  a.forEach((ang, i) => {
    const pn = arr[i]
    pn.el.style.transform = `rotateY(${(ang - prev).toFixed(3)}deg)`
    paint(pn, d[i] * (ang >= 0 ? 0.78 : 1.22), d[i] * (ang >= 0 ? 1.22 : 0.78))
    if (pn.c) pn.c.style.opacity = clamp(Math.abs(ang - prev) / 50).toFixed(3)
    ext += pw * Math.max(0, Math.cos(rad(ang)))
    prev = ang
  })
  return ext
}

// Open from outside (v-model), Esc, resize, a pull on the strip
watch(() => props.open, (v) => { if ((v ? 1 : 0) !== target) go(v ? 1 : 0, true) }) // a host's press: focus goes in once flat
// A new form (a resized window, a turned phone): the new form's elements are in the page by now ('post'), and a fold
// that was under way carries on from the same p.
watch(form, () => {
  if (raf) { cancelAnimationFrame(raf); raf = 0 }
  clearMap(); clearPanels(); folding = false
  if (sheet.value) Object.assign(sheet.value.style, { clipPath: '', opacity: '', transform: '' })
  measureAvoid()
  if (p !== target) { enter(); render(p); run() } else render(p)
}, { flush: 'post' })
watch(() => props.anchor, () => { if (!raf) render(p) }, { deep: true })

function onKey(e) {
  if (e.key !== 'Escape' || target !== 1) return
  if (typeof document !== 'undefined' && document.querySelector('.tt-cmp')) return // the composer closes first
  go(0, true)
}
function onResize() { vw.value = window.innerWidth; vh.value = window.innerHeight; nextTick(measureAvoid) }
let mq = null
const onMq = () => { sysRm.value = !!(mq && mq.matches) }

let pull = null
function onStripDown(e) {
  if (e.target.closest('button, a, input')) return
  pull = { y: e.clientY, moved: 0 }
  const move = (ev) => { if (pull) pull.moved = ev.clientY - pull.y; if (pull && pull.moved > 80) { end(); go(0, true) } }
  const end = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end) }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', end)
  window.addEventListener('pointercancel', end)
}
function onStripClick(e) {
  if (e.target.closest('button, a, input')) return
  if (pull && Math.abs(pull.moved) > 6) { pull = null; return }
  pull = null
  go(0, true)
}

onMounted(() => {
  window.addEventListener('resize', onResize)
  document.addEventListener('keydown', onKey)
  if (window.matchMedia) { mq = window.matchMedia('(prefers-reduced-motion: reduce)'); onMq(); mq.addEventListener?.('change', onMq) }
  if (props.open) { p = 1; target = 1; phase.value = 'open' }
  render(p)
})
onBeforeUnmount(() => {
  if (raf) cancelAnimationFrame(raf)
  window.removeEventListener('resize', onResize)
  document.removeEventListener('keydown', onKey)
  mq?.removeEventListener?.('change', onMq)
  clearPanels()
  if (p > 0) emit('pose', { form: form.value, p: 0, x: 0, y: 0, clip: 0, body: 1, head: 1, hidden: false })
})

defineExpose({ go, form, phase })
</script>
