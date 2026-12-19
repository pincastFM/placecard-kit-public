/**
 * The shared card's motion, as the approved design moves it. Framework-free:
 * plain DOM, nothing at import, so Node can load it; it does nothing without a window.
 *
 * ttPrint({ light = 'phone', tilt = true, root, card = '.tt-st-card', skip }) starts it and returns stop(), which
 * removes every listener, attribute, inline variable and lean it set. Only cards that feel take it (1.24.0: a face root
 * carrying data-feel, TtFace's `.ttf[data-feel]`, core ttFeelOn; since 1.25.0 every face carries it unless its card
 * or face entry says feel: false), and only inside root (default <html>).
 * - light (1.24.0): 'phone' (true, as before) follows the phone's tilt, else the finger; 'finger' follows the finger
 *   only, never asks iOS for motion access and never listens to deviceorientation; false, no light.
 * - Light that follows the phone: root gets data-tt-light ("on"; "phone" once the phone's tilt arrives; "still" under
 *   reduced motion). The phone sets --pc-lx and --pc-ly on root (one light in the room, smoothed by a frame loop); while
 *   the phone gives nothing, the finger sets them on the face under it. On iOS the permission is asked once, inside the
 *   first click on a button or a card that feels anywhere on the page (a newcomer's Start, a veteran's first tap),
 *   unless the walker's answer is remembered (memory, below). The CSS (TtFace) draws it on the open card only.
 * - Finger tilt with weight: pressing a face that feels inside a `card` holder (TtStage's .tt-st-card) leans the face toward
 *   the finger, 8 deg at most, by its `rotate` (so the stage's flip and quiver on the holder compose with it), and marks
 *   the holder data-tt-held (the shadow spreads; a class would be lost to Vue's own on the holder). Release springs back
 *   (K 220, C 16: a slight overshoot). Controls and a back's text (`skip`) are left alone, and a holder mid-flip
 *   (is-lifted) is not leaned. A holder a swipe is turning (TtCard's is-drag) lets go of the press at the next
 *   move, as a release would. root gets data-tt-tilt.
 * - Reduced motion: the light holds still, no tilt, no listeners.
 * - memory (1.25.0): the walker's answer to iOS's motion question, kept as widely as the browser allows (Andrew,
 *   2026-12-19, H1197 A: "store the setting at the most general level possible"). Default ttMotionMemory; false keeps
 *   nothing; or the host's own { get, set } (get may return a promise). A stored 'no' means the kit never asks again
 *   there and the light follows the finger; a stored 'yes' listens to the phone from the start and asks inside the first
 *   tap only if no tilt has come (Safari keeps the permission itself, per host and per phone, and may have dropped it).
 */
import { safeLocal } from './safeStorage.js'

// ── the motion answer, remembered ──
// ttMotionMemory keeps it in this host's storage (every experience on the host) and in a cookie on the widest domain
// the browser accepts (every host under one site: likealocal.verythere.com and portland.verythere.com share one answer;
// a public suffix such as vercel.app is refused by the browser, so a preview keeps it for its own host). The value is
// the answer and the time it was given ('no.1766181600000'), so a later rule can read its age. Safari deletes both after
// 7 days of use with no visit to the site; keep() writes them again on every page that runs the light.
export const TT_MOTION_KEY = 'pc_motion'
const MOTION_MAX_AGE = 400 * 86400
const motionParse = (s) => {
  const m = /^(yes|no)\.(\d{1,15})$/.exec(s == null ? '' : String(s))
  return m ? { a: m[1], t: Number(m[2]), s: m[0] } : null
}
const motionWin = () => (typeof window !== 'undefined' && window.document ? window : null)
function cookieRead (D, k) {
  let all = ''
  try { all = D.cookie || '' } catch (_) { return null }
  for (const part of all.split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === k) return part.slice(i + 1).trim()
  }
  return null
}
// The domains to try, widest first, then the host alone (no Domain attribute: '')
function cookieDomains (host) {
  const out = []
  if (host && !/^[\d.]+$/.test(host) && !host.includes(':')) {
    const p = host.split('.')
    for (let i = p.length - 2; i >= 1; i--) out.push(p.slice(i).join('.'))
  }
  out.push('')
  return out
}
function cookieWrite (G, k, v, age) {
  const D = G.document
  const loc = G.location || {}
  const tail = '; Path=/; Max-Age=' + age + '; SameSite=Lax' + (loc.protocol === 'https:' ? '; Secure' : '')
  const host = String(loc.hostname || '')
  try {
    for (const d of cookieDomains(host)) {
      if (!d) { D.cookie = k + '=' + v + tail; return }
      // a probe first, so a host-only cookie of the same name can't pass for the domain's
      const probe = k + '_p'
      const pv = String(Date.now() % 1e6) + String(Math.random()).slice(2, 8)
      D.cookie = probe + '=' + pv + '; Domain=' + d + '; Path=/; Max-Age=10; SameSite=Lax'
      const ok = cookieRead(D, probe) === pv
      D.cookie = probe + '=; Domain=' + d + '; Path=/; Max-Age=0; SameSite=Lax'
      if (ok) {
        D.cookie = k + '=' + v + '; Domain=' + d + tail
        // one answer per site: a host-only copy left by an older visit would shadow it
        D.cookie = k + '=; Path=/; Max-Age=0; SameSite=Lax'
        return
      }
    }
  } catch (_) { /* cookies refused: host storage alone */ }
}
function motionBest () {
  const G = motionWin()
  if (!G) return null
  const l = motionParse(safeLocal.get(TT_MOTION_KEY))
  const c = motionParse(cookieRead(G.document, TT_MOTION_KEY))
  return !l ? c : !c ? l : (c.t > l.t ? c : l)
}
export const ttMotionMemory = {
  /** 'yes', 'no', or null: the newer of this host's and the site's */
  get () { const b = motionBest(); return b ? b.a : null },
  /** keeps 'yes' or 'no', with the time now, on this host and on the site */
  set (a) {
    const G = motionWin()
    if (!G || (a !== 'yes' && a !== 'no')) return
    const v = a + '.' + Date.now()
    safeLocal.set(TT_MOTION_KEY, v)
    cookieWrite(G, TT_MOTION_KEY, v, MOTION_MAX_AGE)
  },
  /** writes the answer it holds again, unchanged, on both (the site's answer reaches this host; Safari's clock restarts) */
  keep () {
    const G = motionWin()
    const b = motionBest()
    if (!G || !b) return
    safeLocal.set(TT_MOTION_KEY, b.s)
    cookieWrite(G, TT_MOTION_KEY, b.s, MOTION_MAX_AGE)
  },
  /** forgets it on this host and on the site, so the next page asks again */
  clear () {
    const G = motionWin()
    if (!G) return
    safeLocal.remove(TT_MOTION_KEY)
    const host = String((G.location || {}).hostname || '')
    try {
      for (const d of cookieDomains(host)) {
        G.document.cookie = TT_MOTION_KEY + '=' + (d ? '; Domain=' + d : '') + '; Path=/; Max-Age=0; SameSite=Lax'
      }
    } catch (_) { /* cookies refused: nothing kept there */ }
  }
}

export const TT_PRINT_SKIP = 'a, button, input, select, textarea, label, .ttf-bk-body'
const FACE = '.ttf[data-feel]'
const MAX = 8
const K = 220
const C = 16
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const pct = v => v.toFixed(1) + '%'

export function ttPrint(o = {}) {
  const G = typeof window !== 'undefined' ? window : null
  if (!G || !G.document) return () => {}
  const D = G.document
  const root = o.root || D.documentElement
  const holderSel = o.card || '.tt-st-card'
  const skip = o.skip || TT_PRINT_SKIP
  const reduced = !!(G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const light = o.light !== false
  const phone = light && o.light !== 'finger'
  const tilt = o.tilt !== false && !reduced
  const raf = fn => (G.requestAnimationFrame ? G.requestAnimationFrame(fn) : G.setTimeout(() => fn(Date.now()), 16))
  const caf = id => (G.cancelAnimationFrame ? G.cancelAnimationFrame(id) : G.clearTimeout(id))
  const offs = []
  const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); offs.push(() => t.removeEventListener(ev, fn, opt)) }
  const faceAt = el => {
    const f = el && el.closest ? el.closest(FACE) : null
    return f && root.contains(f) ? f : null
  }
  let stopped = false
  let lraf = 0
  let traf = 0
  const lit = new Set()
  const live = new Map() // face -> { rx, ry, vx, vy, tx, ty, down, id, holder }

  if (light) root.setAttribute('data-tt-light', reduced ? 'still' : 'on')
  if (tilt) root.setAttribute('data-tt-tilt', 'on')

  // ── light ──
  let motionOn = false
  const unlight = f => { f.style.removeProperty('--pc-lx'); f.style.removeProperty('--pc-ly'); lit.delete(f) }
  if (light && !reduced) {
    let tx = 30
    let ty = 20
    let x = 30
    let y = 20
    const step = () => {
      x += (tx - x) * 0.18
      y += (ty - y) * 0.18
      root.style.setProperty('--pc-lx', pct(x))
      root.style.setProperty('--pc-ly', pct(y))
      lraf = !stopped && Math.abs(tx - x) + Math.abs(ty - y) > 0.1 ? raf(step) : 0
    }
    const onTilt = (e) => {
      if (e.beta == null || e.gamma == null) return
      if (!motionOn) { motionOn = true; root.setAttribute('data-tt-light', 'phone'); [...lit].forEach(unlight) }
      // held upright at about 45 deg; the highlight slides against the tilt, as a fixed light over the shoulder would
      tx = 50 - clamp(e.gamma, -30, 30) / 30 * 40
      ty = 50 - clamp(e.beta - 45, -30, 30) / 30 * 40
      if (!lraf) lraf = raf(step)
    }
    let listening = false
    const listen = () => { if (!listening && !stopped) { listening = true; on(G, 'deviceorientation', onTilt, { passive: true }) } }
    const DOE = phone ? G.DeviceOrientationEvent : null
    if (DOE && typeof DOE.requestPermission === 'function') {
      const mem = o.memory === false ? null : (o.memory && typeof o.memory === 'object' ? o.memory : ttMotionMemory)
      const remember = (a) => { try { if (mem) mem.set(a) } catch (_) { /* the host's store refused */ } }
      let asked = false
      let said = null
      if (mem) {
        const use = (a) => { if (stopped || asked) return; if (a === 'yes' || a === 'no') said = a; if (said === 'yes') listen() }
        try {
          const got = mem.get()
          if (got && typeof got.then === 'function') got.then(use, () => {})
          else use(got)
          if (typeof mem.keep === 'function') mem.keep()
        } catch (_) { /* the host's store refused: ask as if nothing were kept */ }
      }
      on(D, 'click', (e) => {
        // a stored 'no' never asks; a stored 'yes' whose tilt already comes needs no asking
        if (asked || motionOn || said === 'no') return
        const b = e.target && e.target.closest ? e.target.closest('button, ' + FACE) : null
        if (!b) return
        asked = true
        try {
          Promise.resolve(DOE.requestPermission()).then((s) => {
            if (s === 'granted') { remember('yes'); listen() } else if (s === 'denied') remember('no')
          }).catch(() => {})
        } catch (_) { /* not inside a gesture: no light from the phone, nothing kept */ }
      }, true)
    } else if (DOE) listen()
    // the finger, while the phone gives nothing: the highlight sits where the finger (or the pointer) is on that face
    on(D, 'pointermove', (e) => {
      if (motionOn) return
      const f = faceAt(e.target)
      if (!f) return
      const r = f.getBoundingClientRect()
      if (!r.width) return
      f.style.setProperty('--pc-lx', pct(clamp((e.clientX - r.left) / r.width * 100, -10, 110)))
      f.style.setProperty('--pc-ly', pct(clamp((e.clientY - r.top) / r.height * 100, -10, 110)))
      lit.add(f)
    }, { passive: true })
    on(D, 'pointerout', (e) => { const f = faceAt(e.target); if (f && !f.contains(e.relatedTarget)) unlight(f) }, { passive: true })
  }

  // ── finger tilt ──
  const lean = (f, s) => {
    const a = Math.hypot(s.rx, s.ry)
    f.style.rotate = a < 0.02 ? '' : (s.rx / a).toFixed(4) + ' ' + (s.ry / a).toFixed(4) + ' 0 ' + a.toFixed(3) + 'deg'
  }
  if (tilt) {
    let last = 0
    const frame = (t) => {
      const dt = Math.min(0.032, last ? (t - last) / 1000 : 0.016)
      last = t
      for (const [f, s] of live) {
        s.vx += (K * (s.tx - s.rx) - C * s.vx) * dt; s.rx += s.vx * dt
        s.vy += (K * (s.ty - s.ry) - C * s.vy) * dt; s.ry += s.vy * dt
        lean(f, s)
        if (!s.down && Math.abs(s.rx) + Math.abs(s.ry) + Math.abs(s.vx) + Math.abs(s.vy) < 0.01) {
          s.rx = s.ry = 0
          lean(f, s)
          live.delete(f)
        }
      }
      traf = live.size && !stopped ? raf(frame) : 0
      if (!traf) last = 0
    }
    const kick = () => { if (!traf && !stopped) traf = raf(frame) }
    const aim = (f, s, e) => {
      const r = f.getBoundingClientRect()
      if (!r.width) return
      const dx = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1)
      const dy = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1)
      // the side under the finger goes down, away from the eye
      s.tx = -dy * MAX
      s.ty = dx * MAX
    }
    on(D, 'pointerdown', (e) => {
      if (e.button > 0 || !e.target || !e.target.closest) return
      const h = e.target.closest(holderSel)
      if (!h || !root.contains(h) || e.target.closest(skip) || h.classList.contains('is-lifted')) return
      const f = [...h.children].find(x => x.matches(FACE) && !x.classList.contains('is-under'))
      if (!f) return
      const s = live.get(f) || { rx: 0, ry: 0, vx: 0, vy: 0, tx: 0, ty: 0 }
      s.down = true
      s.id = e.pointerId
      s.holder = h
      live.set(f, s)
      h.setAttribute('data-tt-held', '')
      aim(f, s, e)
      kick()
    }, { passive: true })
    on(D, 'pointermove', (e) => {
      for (const [f, s] of live) {
        if (!s.down || s.id !== e.pointerId) continue
        // A holder a swipe is turning (TtCard's is-drag) lets go of the press, as a release would
        if (s.holder.classList.contains('is-drag')) { s.down = false; s.tx = s.ty = 0; s.holder.removeAttribute('data-tt-held') } else aim(f, s, e)
        kick()
      }
    }, { passive: true })
    const up = (e) => {
      for (const s of live.values()) {
        if (s.down && s.id === e.pointerId) { s.down = false; s.tx = s.ty = 0; s.holder.removeAttribute('data-tt-held'); kick() }
      }
    }
    on(D, 'pointerup', up, { passive: true })
    on(D, 'pointercancel', up, { passive: true })
  }

  return function stop() {
    if (stopped) return
    stopped = true
    offs.splice(0).forEach(off => off())
    if (lraf) caf(lraf)
    if (traf) caf(traf)
    lraf = traf = 0
    root.removeAttribute('data-tt-light')
    root.removeAttribute('data-tt-tilt')
    root.style.removeProperty('--pc-lx')
    root.style.removeProperty('--pc-ly')
    ;[...lit].forEach(unlight)
    for (const [f, s] of live) { f.style.rotate = ''; if (s.holder) s.holder.removeAttribute('data-tt-held') }
    live.clear()
  }
}
