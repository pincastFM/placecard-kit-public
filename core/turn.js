/**
 * The card's turn (1.24.0), framework-free: TtCard's own rules, moved here so any card shell turns the same way.
 * Plain DOM, nothing at import, so Node can load it; it does nothing without a window.
 *
 * ttTurn({ el, side, ...options, ...hooks }) listens on el (the card that turns) and returns a handle:
 * flip(by), to(side, options), side(), turning(), stop() (removes its listeners).
 * - A tap on el, Enter or Space on it, or a horizontal swipe turns it. The swipe follows the thumb (past 90 degrees
 *   the other side shows, turned the rest of the way) and a release past min(64 px, 18% of el's width) or 50 degrees
 *   finishes the turn the way it was going, else it settles back. A vertical drag is the page's.
 * - The turn: two halves, 230 ms out to the edge (CR_EASE.in) and 290 ms in (CR_EASE.end), lifted between; from a
 *   swipe, the first half runs from the thumb's angle. A swipe short of the line settles back (290 ms for 90 degrees).
 * - A control inside (a link, button, field, label, role=button) keeps its own tap and keys; a press in a field never
 *   turns it; a click right after a swipe is swallowed.
 * - readBack (false): true, a tap that starts and ends in the shown back's body (bodySel, default '.ttf-bk-body',
 *   1.27.0) is the reader's; 'all', a tap anywhere on the shown back (backSel, default '.ttf-back', 1.27.0). A swipe
 *   from there still turns, as do Enter and Space. hold (false): true, the person's turns wait; flip() and to() still
 *   turn. swipe (true, 1.27.0): false, a sideways drag never follows the thumb, takes no pointer capture, sets no drag
 *   or lift, never turns the card, and does not swallow the click that follows (a tap, Enter and Space still turn it;
 *   a drag of 8 px or more is not a tap). Read when the axis is decided. readBack, hold, swipe and keyFocus take a
 *   value or a function.
 * - Reduced motion (reduced(), else prefers-reduced-motion): no follow, nothing turns; the two sides crossfade
 *   (180 ms, CR_EASE.settle).
 * flip(by): turns it now unless a turn is under way (returns whether it turned); by === true is the person's (turnstart
 * first). to(side, { instant }?): the host's side (a v-model); a change mid-turn is followed once the turn lands. With
 * instant: true (1.27.0) the side shows at once with no animation or crossfade (in reduced motion too), cancelling any
 * running turn, settle, crossfade or swipe and clearing any live pointer press; does nothing when at rest on that side.
 * Hooks, each optional (unset, the plain-DOM default in brackets):
 *   show(side) the side shown now [el's data-side]; lift(on) [class is-lifted]; drag(on) [class is-drag];
 *   angle(v) the thumb's angle in degrees, null at rest [el's transform, ttTurnTransform(v)];
 *   fading(side or null) the side fading out under reduced motion [el's data-fading];
 *   face(side) the side's element for the crossfade [el's first child the front, its second the back];
 *   turnstart({ to }) inside the person's tap, key or swipe release, before the turn's first frame;
 *   change(side) the person turned it (a v-model's update); touch() the person did something (or flip, to);
 *   key(e) a key the host takes first (return true to keep it); focus() once a turn by Enter or Space lands, with
 *   keyFocus; tick(fn) the host's next render (Vue's nextTick) [a microtask].
 */
import { CR_EASE } from './cardroom.js'

const SIDES = ['front', 'back']
const norm = s => (s === 'back' ? 'back' : 'front')
const other = s => (s === 'back' ? 'front' : 'back')
// A press in a field (text, a slider, a list) is the field's: selecting text or dragging a range never turns the card
const FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])'
const CONTROL = 'a[href], button, input, select, textarea, label, [role="button"]'

// TtStage's strings at rest and at the edge: rotateY(0deg) scale(1), rotateY(90deg) scale(.96)
const scaleAt = (v) => {
  const s = Math.round((1 - 0.04 * Math.min(90, Math.abs(v)) / 90) * 10000) / 10000
  return s === 1 ? '1' : String(s).replace(/^0\./, '.')
}
/** The turning card's transform at v degrees: rotateY(v) and the scale that narrows it toward the edge */
export function ttTurnTransform(v) { return `rotateY(${Math.round(v * 100) / 100 || 0}deg) scale(${scaleAt(v)})` }
const T = ttTurnTransform

export function ttTurn(o = {}) {
  const el = o.el
  const G = typeof window !== 'undefined' ? window : null
  let cur = norm(o.side)
  if (!G || !el || typeof el.addEventListener !== 'function') {
    return { flip: () => false, to() {}, side: () => cur, turning: () => false, stop() {} }
  }
  const val = v => (typeof v === 'function' ? v() : v)
  const fn = (k, d) => (typeof o[k] === 'function' ? o[k] : d)
  const show = fn('show', s => el.setAttribute('data-side', s))
  const lift = fn('lift', on => el.classList.toggle('is-lifted', on))
  const drag = fn('drag', on => el.classList.toggle('is-drag', on))
  const angle = fn('angle', (v) => { el.style.transform = v == null ? '' : T(v) })
  const fading = fn('fading', s => (s ? el.setAttribute('data-fading', s) : el.removeAttribute('data-fading')))
  const face = fn('face', s => el.children[SIDES.indexOf(s)] || null)
  const turnstart = fn('turnstart', () => {})
  const change = fn('change', () => {})
  const touch = fn('touch', () => {})
  const focus = fn('focus', () => {})
  const tick = fn('tick', f => Promise.resolve().then(f))
  const isReduced = typeof o.reduced === 'function'
    ? () => !!o.reduced()
    : () => !!G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches
  const backSel = o.backSel || '.ttf-back'
  const bodySel = o.bodySel || '.ttf-bk-body'
  const canSwipe = () => (o.swipe === undefined ? true : !!val(o.swipe))
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

  let want = cur // the side asked for, by the person or by to()
  let busy = false
  let dragging = false
  let isLifted = false
  let fadingSide = null
  let ang = null // the angle under the thumb, null at rest
  let keyTurn = false // with keyFocus: the turn under way came from Enter or Space
  let gen = 0
  const running = new Set()
  const track = (a) => { running.add(a); return a }
  const drop = (a) => { running.delete(a) }
  const setSide = (s) => { cur = s; show(s) }
  const setAngle = (v) => { ang = v; angle(v) }
  const setDrag = (on) => { dragging = on; drag(on) }
  const setLift = (on) => { isLifted = on; lift(on) }
  const setFading = (s) => { fadingSide = s; fading(s) }
  const cancelAnims = () => {
    for (const a of [...running]) {
      running.delete(a)
      try { a.onfinish = null } catch (_) { /* read-only */ }
      try { a.cancel() } catch (_) { /* gone */ }
    }
  }

  // ── the turn. by: true for the person's tap or key (turnstart first, inside the gesture). Returns whether it turned.
  function flip(by) {
    touch()
    if (busy) return false
    const next = other(cur)
    want = next
    if (by === true) turnstart({ to: next })
    change(next)
    turn(next)
    return true
  }
  // from v degrees (the thumb's, 0 at rest) to target at rest, the first half toward dir's edge
  function turn(target, v = 0, dir = 1) {
    const g = gen
    busy = true
    if (isReduced()) { fade(target, g); return }
    if (typeof el.animate !== 'function') { setSide(target); setAngle(null); done(g); return }
    setLift(true)
    if (cur === target) {
      setAngle(null)
      if (Math.abs(v) < 0.5) { done(g); return }
      const a = track(el.animate([{ transform: T(v) }, { transform: T(0) }], { duration: Math.max(80, Math.round(290 * Math.abs(v) / 90)), easing: CR_EASE.end }))
      a.onfinish = () => { drop(a); if (g === gen) done(g) }
      return
    }
    const a1 = track(el.animate([{ transform: T(v) }, { transform: T(dir * 90) }], {
      duration: v ? Math.max(60, Math.round(230 * (90 - Math.abs(v)) / 90)) : 230, easing: CR_EASE.in, fill: 'forwards',
    }))
    setAngle(null)
    a1.onfinish = async () => {
      if (g !== gen) return
      setSide(target)
      await tick()
      if (g !== gen) return
      const a2 = track(el.animate([{ transform: T(-dir * 90) }, { transform: T(0) }], { duration: 290, easing: CR_EASE.end }))
      drop(a1)
      a1.cancel()
      a2.onfinish = () => { drop(a2); if (g === gen) done(g) }
    }
  }
  // reduced motion: the two sides crossfade
  async function fade(target, g) {
    setAngle(null)
    const from = cur
    if (from === target) { done(g); return }
    setFading(from)
    setSide(target)
    await tick()
    if (g !== gen) return
    const fIn = face(target)
    const fOut = face(from)
    if (!fIn || !fOut || typeof fIn.animate !== 'function') { setFading(null); done(g); return }
    const out = track(fOut.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: CR_EASE.settle, fill: 'forwards' }))
    const inn = track(fIn.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: CR_EASE.settle }))
    inn.onfinish = () => { drop(inn); drop(out); if (g !== gen) return; setFading(null); out.cancel(); done(g) }
  }
  function done(g) {
    if (g !== gen) return
    busy = false
    setLift(false)
    // keyFocus: a turn by keys has landed
    if (keyTurn) { keyTurn = false; tick(() => { if (g === gen) focus() }) }
    // to() moved while it turned: follow it
    if (want !== cur) tick(() => { if (g === gen && !busy && want !== cur) turn(want) })
  }
  function to(v, opt) {
    const s = norm(v)
    if (opt && opt.instant) {
      if (!busy && !running.size && !dragging && ang == null && !isLifted && fadingSide == null && s === cur && s === want) return
      gen++
      cancelAnims()
      if (pd) {
        if (pd.axis === 'x') {
          try { el.releasePointerCapture(pd.id) } catch (_) { /* not captured */ }
          pd.axis = 'skip'
        } else if (pd.axis !== 'skip' && pd.axis !== 'off') {
          pd = null
        }
      }
      keyTurn = false
      busy = false
      if (dragging) setDrag(false)
      if (isLifted) setLift(false)
      if (ang != null) setAngle(null)
      if (fadingSide != null) setFading(null)
      want = s
      touch()
      if (cur !== s) setSide(s)
      return
    }
    if (s === want) return
    want = s
    touch()
    if (!busy && s !== cur) turn(s)
  }

  // ── tap, swipe and keys
  let pd = null
  let suppress = false
  function inField(e) {
    const f = e.target && e.target.closest ? e.target.closest(FIELD) : null
    return !!f && el.contains(f)
  }
  // readBack: a press in the shown back's body (its scroll: the story, a thread) is the reader's; 'all', anywhere on
  // the shown back
  function inBody(e) {
    const rb = val(o.readBack)
    if (!rb || cur !== 'back') return false
    const b = e.target && e.target.closest ? e.target.closest(rb === 'all' ? backSel : bodySel) : null
    return !!b && el.contains(b) && !b.closest('[inert]')
  }
  // A control inside the card (a slot's link or button) keeps its own tap and keys
  function onControl(e) {
    const c = e.target && e.target.closest ? e.target.closest(CONTROL) : null
    return !!c && c !== el && el.contains(c)
  }
  function onDown(e) {
    touch()
    // held, the person's turns wait for the host (to() and flip() still turn)
    if (val(o.hold)) { pd = null; return }
    if (e.pointerType === 'mouse' && e.button > 0) return
    if (inField(e)) { pd = null; return }
    const w = el.getBoundingClientRect().width
    pd = { x: e.clientX, y: e.clientY, t: now(), id: e.pointerId, axis: null, w: w || 1, from: cur, a: 0, rm: isReduced(), body: inBody(e) }
  }
  function onMove(e) {
    if (!pd || e.pointerId !== pd.id) return
    const dx = e.clientX - pd.x
    const dy = e.clientY - pd.y
    if (!pd.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      pd.axis = Math.abs(dx) > Math.abs(dy) ? (!canSwipe() ? 'off' : busy ? 'skip' : 'x') : 'y'
      if (pd.axis !== 'x') return
      setDrag(true)
      try { el.setPointerCapture(e.pointerId) } catch (_) { /* not capturable */ }
      if (!pd.rm) setLift(true)
    }
    if (pd.axis !== 'x' || pd.rm) return
    // the thumb's angle; past 90 degrees the other side shows, turned the rest of the way
    const a = Math.max(-180, Math.min(180, (dx / pd.w) * 180))
    pd.a = a
    const over = Math.abs(a) > 90
    const s = over ? other(pd.from) : pd.from
    if (cur !== s) setSide(s)
    setAngle(over ? a - Math.sign(a) * 180 : a)
  }
  function onUp(e) {
    if (!pd || e.pointerId !== pd.id) return
    const p = pd
    pd = null
    const dx = e.clientX - p.x
    const dy = e.clientY - p.y
    if (p.axis === 'x' || p.axis === 'skip') {
      setDrag(false)
      suppress = true
      setTimeout(() => { suppress = false }, 0)
      if (p.axis === 'skip') return
      const go = Math.abs(dx) > Math.min(64, p.w * 0.18) || Math.abs(p.a) > 50
      const target = go ? other(p.from) : p.from
      if (target !== p.from) { want = target; turnstart({ to: target }); change(target) }
      if (p.rm) { if (go) turn(target); return }
      turn(target, ang == null ? 0 : ang, Math.sign(p.a) || Math.sign(dx) || 1)
      return
    }
    if (p.axis) return
    if (p.body && inBody(e)) return // a tap that starts and ends in the back's body is the reader's
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && now() - p.t < 600 && !onControl(e)) flip(true)
  }
  function onCancel() {
    const p = pd
    pd = null
    if (!p || p.axis !== 'off') setDrag(false)
    if (p && p.axis === 'x' && !busy && !p.rm) { const v = ang || 0; turn(p.from, v, Math.sign(v) || 1) }
  }
  function onKey(e) {
    touch()
    if (o.key && o.key(e)) return
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault()
      if (!val(o.hold) && flip(true) && val(o.keyFocus)) keyTurn = true
    }
  }
  function onClickCapture(e) {
    if (!suppress) return
    e.stopPropagation()
    e.preventDefault()
    suppress = false
  }

  const offs = []
  const on = (ev, f, opt) => { el.addEventListener(ev, f, opt); offs.push(() => el.removeEventListener(ev, f, opt)) }
  on('pointerdown', onDown)
  on('pointermove', onMove)
  on('pointerup', onUp)
  on('pointercancel', onCancel)
  on('keydown', onKey)
  on('click', onClickCapture, true)

  return {
    flip, to,
    side: () => cur,
    turning: () => busy || dragging,
    stop() { offs.splice(0).forEach(off => off()) },
  }
}
