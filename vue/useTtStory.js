/**
 * 1.18.0: a card's story, one audio element played on the card's turn, as a walk app's stop card plays its narration.
 *
 *   const story = useTtStory(() => card.value.story, { autoplay: true, card: cardRef })
 *   <TtCard ref="cardRef" :card="card" @turnstart="story.turnstart" />
 *
 * The source is a URL, or { src, duration } (the length in seconds to show before the clip's own is known), as a
 * value, a ref or a getter; a card with none has no story. Options: autoplay (false: a turn only gets the clip ready
 * and the host's Play starts it; true: the turn to the back starts it), lead (950: the back's landing to the first
 * word, in ms), back (700: a page back in view starts the voice this long after), buzz (true: a 10 ms vibrate when the
 * story ends, where the browser has navigator.vibrate; iOS Safari has none), card (the TtCard's ref: the voice never
 * starts before the back has landed), preload ('metadata').
 *
 * prime() is the FIRST statement of the host's turnstart handler, synchronous, so iOS lets the element play later
 * from a timer: it makes the element on the first gesture and plays and pauses it at once, silent. turn(to) is the
 * turn: to the back, this card's clip takes over the element (a story that plays from an earlier card stops), a clip
 * that failed is asked for again, and with autoplay the count-in starts; to the front, the count-in is called off and
 * the card's story pauses (with autoplay, the next turn to the back picks it up). turnstart(e) is the two in order, to
 * hand TtCard straight. With autoplay the voice starts 950 ms after the back lands, timed from the gesture: TtCard's
 * turn takes 520 ms, so the first word comes 1470 ms after the tap, and when the turn ran late, up to 100 ms of it
 * comes out of the lead. A page out of view during the count-in holds the voice and starts it 700 ms after the page
 * is back; nothing calls it off but a turn to the front, the person, or the host.
 *
 * play() and toggle() are a Play button's, inside its tap: this card's clip, asked for again if it failed. pause() is
 * the person's: no count-in starts that story again. seek(s) moves it to s seconds. stop() is the host's, moving on:
 * the story pauses at its start. A story keeps playing when the host moves to the next card (the source changes)
 * until that card turns to its back, plays, or the host stops it; an element at rest takes the new clip at once.
 * state (read only): ready (its length is known and it can start), playing, current and duration (seconds), played
 * (it has run to its end), failed (the clip did not load), src (the clip in the element).
 *
 * No element is made on a server or during setup: on mount (with a source), or at the first prime() or play(). In a
 * component, everything stops and is let go on unmount; elsewhere call dispose(). Core stays pure: the audio is here.
 */
import { getCurrentInstance, onBeforeUnmount, onMounted, reactive, readonly, toValue, watch } from 'vue'

// The count-in, in ms: TtCard's turn (230 + 290), the back's landing to the first word, a page back in view to the
// voice, and the most of a late turn that comes out of the lead
export const TT_STORY_MS = Object.freeze({ turn: 520, lead: 950, back: 700, grace: 100 })

function readSource(source) {
  let v = null
  try { v = toValue(source) } catch { v = null }
  if (v && typeof v === 'object') {
    const d = Number(v.duration)
    return { src: typeof v.src === 'string' && v.src ? v.src : null, duration: d > 0 && Number.isFinite(d) ? d : 0 }
  }
  return { src: typeof v === 'string' && v ? v : null, duration: 0 }
}
const hidden = () => typeof document !== 'undefined' && !!document.hidden

export function useTtStory(source, options = {}) {
  const o = {
    autoplay: false, lead: TT_STORY_MS.lead, back: TT_STORY_MS.back, buzz: true, card: null, preload: 'metadata',
    ...(options || {}),
  }
  const state = reactive({ ready: false, playing: false, current: 0, duration: readSource(source).duration, played: false, failed: false, src: null })
  let a = null // the element
  let loaded = null // the clip it holds
  let rested = false // a turn to the front paused it: the next turn to the back picks it up
  let held = false // the person paused it: no count-in starts it again
  let cue = null // the count-in: { t0, landed, timer, poll, away }

  const ON = {
    loadedmetadata() { if (Number.isFinite(a.duration) && a.duration > 0) state.duration = a.duration; state.ready = true },
    durationchange() { if (Number.isFinite(a.duration) && a.duration > 0) state.duration = a.duration },
    canplay() { state.ready = true },
    timeupdate() { state.current = a.currentTime || 0 },
    // prime()'s silent play reports playing after its pause: not a story playing
    playing() { if (a.paused) return; state.playing = true; state.failed = false },
    pause() { state.playing = false },
    ended() {
      state.playing = false
      state.played = true
      state.current = state.duration || a.currentTime || 0
      if (o.buzz && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(10) } catch { /* refused */ }
      }
    },
    error() {
      if (!a.getAttribute('src')) return
      state.failed = true
      state.ready = false
      state.playing = false
      callOff()
    },
  }
  function el() {
    if (a) return a
    if (typeof Audio === 'undefined') return null
    a = new Audio()
    a.preload = o.preload
    for (const k of Object.keys(ON)) a.addEventListener(k, ON[k])
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis)
    return a
  }
  function load(w) {
    const e = el()
    if (!e) return
    callOff()
    rested = false
    held = false
    loaded = w.src
    Object.assign(state, { ready: false, playing: false, current: 0, duration: w.duration, played: false, failed: false, src: w.src })
    try { e.pause() } catch { /* none */ }
    if (w.src) { e.src = w.src; try { e.load() } catch { /* none */ } } else e.removeAttribute('src')
  }
  function retry() {
    const e = el()
    if (!e || !loaded) return false
    state.failed = false
    state.ready = false
    try { e.pause() } catch { /* none */ }
    e.src = loaded
    try { e.load() } catch { /* none */ }
    return true
  }
  function start() {
    const e = el()
    if (!e || !e.getAttribute('src')) return false
    rested = false
    let p = null
    try { p = e.play() } catch { return false }
    if (p && typeof p.catch === 'function') p.catch(() => { state.playing = false })
    return true
  }

  // ── the turn
  function prime() {
    const e = el()
    if (!e) return false
    if (!e.getAttribute('src')) { const w = readSource(source); if (w.src) load(w) }
    // a play() inside the gesture lets this element play later from a timer (WebKit); the pause keeps it silent
    if (e.paused && !e.ended && e.getAttribute('src')) {
      try { const p = e.play(); e.pause(); if (p && typeof p.catch === 'function') p.catch(() => {}) } catch { /* refused */ }
    }
    return true
  }
  function turn(to) {
    const side = to && typeof to === 'object' ? to.to : to
    const w = readSource(source)
    if (side === 'front') {
      callOff()
      // this card's story only: one from an earlier card plays on
      if (a && loaded && loaded === w.src && !a.paused) { rested = true; try { a.pause() } catch { /* none */ } }
      return true
    }
    if (side !== 'back' || !el()) return false
    if (w.src && w.src !== loaded) load(w)
    else if (state.failed && loaded) retry()
    if (!o.autoplay || !loaded || loaded !== w.src || held || !a.paused) return true
    if (state.played && !rested) return true
    countIn()
    return true
  }
  function turnstart(e) {
    prime()
    return turn(e)
  }

  // ── the count-in
  function cardTurning() {
    const c = o.card ? toValue(o.card) : null
    return c && typeof c.turning === 'function' ? !!c.turning() : null
  }
  function callOff() {
    if (!cue) return
    clearTimeout(cue.timer)
    clearInterval(cue.poll)
    cue = null
  }
  function countIn() {
    callOff()
    const c = { t0: Date.now(), landed: null, timer: null, poll: null, away: false }
    cue = c
    // with the card's ref, its landing is watched (TtCard starts turning right after turnstart); without, the turn is
    // taken to land on time
    if (cardTurning() === null) c.landed = c.t0 + TT_STORY_MS.turn
    else {
      c.poll = setInterval(() => {
        if (cue !== c || cardTurning()) return
        c.landed = Date.now()
        clearInterval(c.poll)
        c.poll = null
      }, 16)
    }
    c.timer = setTimeout(due, TT_STORY_MS.turn + o.lead)
  }
  function due() {
    const c = cue
    if (!c) return
    c.timer = null
    if (c.landed == null) { c.timer = setTimeout(due, 16); return }
    const at = Math.max(c.t0 + TT_STORY_MS.turn + o.lead, c.landed + o.lead - TT_STORY_MS.grace)
    const wait = at - Date.now()
    if (wait > 0) c.timer = setTimeout(go, wait)
    else go()
  }
  function go() {
    const c = cue
    if (!c) return
    c.timer = null
    if (hidden()) { c.away = true; return }
    if (cardTurning()) { c.timer = setTimeout(go, 16); return }
    callOff()
    start()
  }
  // out of view during the count-in: the voice waits for the page, and starts `back` ms after it returns
  function onVis() {
    const c = cue
    if (!c) return
    if (hidden()) {
      if (c.timer) { clearTimeout(c.timer); c.timer = null }
      c.away = true
      return
    }
    if (c.away) { c.away = false; c.timer = setTimeout(go, o.back) }
  }

  // ── a Play button's, the person's and the host's
  function play() {
    const e = el()
    if (!e) return false
    callOff()
    held = false
    const w = readSource(source)
    if (w.src && w.src !== loaded) load(w)
    else if (state.failed) retry()
    if (state.played && e.ended) { try { e.currentTime = 0 } catch { /* none */ } }
    return start()
  }
  function pause() {
    callOff()
    held = true
    rested = false
    if (a) { try { a.pause() } catch { /* none */ } }
  }
  function toggle() {
    if (state.playing || cue) { pause(); return false }
    return play()
  }
  function seek(s) {
    const t = Number(s)
    if (!a || !Number.isFinite(t)) return
    const max = state.duration || a.duration || t
    try { a.currentTime = Math.max(0, Math.min(t, max)) } catch { /* not seekable yet */ }
    state.current = a.currentTime || 0
  }
  function stop() {
    callOff()
    rested = false
    if (!a) return
    try { a.pause() } catch { /* none */ }
    try { a.currentTime = 0 } catch { /* none */ }
    state.current = 0
  }

  // the source moves on: an element at rest takes the new clip now; one that plays keeps its story until the new
  // card's turn, its Play, or the host's stop()
  const unwatch = watch(() => readSource(source).src, () => {
    const w = readSource(source)
    if (!a) { state.duration = w.duration; return }
    if (w.src === loaded || cue || !a.paused) return
    load(w)
  })

  function dispose() {
    callOff()
    unwatch()
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis)
    if (a) {
      for (const k of Object.keys(ON)) a.removeEventListener(k, ON[k])
      try { a.pause(); a.removeAttribute('src'); a.load() } catch { /* none */ }
    }
    a = null
    loaded = null
    state.playing = false
    state.ready = false
  }
  if (getCurrentInstance()) {
    onMounted(() => { const w = readSource(source); if (w.src && !a && el()) load(w) })
    onBeforeUnmount(dispose)
  }

  return { state: readonly(state), prime, turn, turnstart, play, pause, toggle, seek, stop, dispose }
}
