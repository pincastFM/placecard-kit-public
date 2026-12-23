/**
 * The shared card's motion, as the approved design moves it. Framework-free:
 * plain DOM, nothing at import, so Node can load it; it does nothing without a window.
 *
 * ttPrint({ light = 'phone', tilt = true, root, card = '.tt-st-card', face = '.ttf[data-feel]', skip }) starts it and
 * returns stop(), which removes every listener, attribute, inline variable and lean it set. Only cards that feel take
 * it (1.24.0: a face root matching `face`, default TtFace's `.ttf[data-feel]`, core ttFeelOn; 1.27.0: `face` lets an
 * app's own face take the light and press as a direct child of `card`; since 1.25.0 every kit face carries data-feel
 * unless its card or face entry says feel: false), and only inside root (default <html>).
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
// one held value ('no.1766181600000'), written on this host and on the site
function motionWrite (G, v) {
  safeLocal.set(TT_MOTION_KEY, v)
  cookieWrite(G, TT_MOTION_KEY, v, MOTION_MAX_AGE)
}
export const ttMotionMemory = {
  /** 'yes', 'no', or null: the newer of this host's and the site's */
  get () { const b = motionBest(); return b ? b.a : null },
  /** keeps 'yes' or 'no', with the time now, on this host and on the site */
  set (a) {
    const G = motionWin()
    if (!G || (a !== 'yes' && a !== 'no')) return
    motionWrite(G, a + '.' + Date.now())
  },
  /** writes the answer it holds again, unchanged, on both (the site's answer reaches this host; Safari's clock restarts) */
  keep () {
    const G = motionWin()
    const b = motionBest()
    if (!G || !b) return
    motionWrite(G, b.s)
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

// ── the motion answer, on the walker's account (1.26.0) ──
// Andrew, 2026-12-19, H1204 "C: account + Treehopper": a signed-in walker's answer goes with them to every app and
// phone where they sign in on id.pincast.fm. 2026-12-20, H1214 "C: no runs out after 30 days": a kept 'no' lapses
// 30 days after it was given and the walker is asked again; a 'yes' keeps. The host serves one same-origin url:
// GET 200 { motion, at } (or 204: nothing kept, or signed out), PUT { motion, at }, DELETE.
export const TT_MOTION_NO_DAYS = 30
const MOTION_NO_MS = TT_MOTION_NO_DAYS * 86400000
const MOTION_WAIT_MS = 1200
const motionRec = (a, t) => ({ a, t, s: a + '.' + t })
const motionLapsed = r => !!r && r.a === 'no' && Date.now() - r.t > MOTION_NO_MS
// url -> this page's one answer after the account was read (a promise): one GET however many cards mount
const motionHeld = new Map()
function motionSend (G, url, method, r) {
  try {
    const init = { method, credentials: 'same-origin', cache: 'no-store', keepalive: true }
    if (r) { init.headers = { 'content-type': 'application/json' }; init.body = JSON.stringify({ motion: r.a, at: r.t }) }
    // a refusal (401 signed out, 403 not linked) or no network leaves the site's answer standing
    Promise.resolve(G.fetch(url, init)).catch(() => {})
  } catch (_) { /* no fetch: the site's answer stands */ }
}
// the account's answer: { ok: true, r } when the url answered (r null on 204), { ok: false } on anything else
function motionAccountRead (G, url) {
  return new Promise((resolve) => {
    let done = false
    const end = (v) => { if (!done) { done = true; resolve(v) } }
    let ac = null
    try { ac = typeof G.AbortController === 'function' ? new G.AbortController() : null } catch (_) { ac = null }
    const timer = G.setTimeout(() => { end({ ok: false }); try { if (ac) ac.abort() } catch (_) { /* gone */ } }, MOTION_WAIT_MS)
    const fin = (v) => { G.clearTimeout(timer); end(v) }
    try {
      const init = { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } }
      if (ac) init.signal = ac.signal
      Promise.resolve(G.fetch(url, init)).then((res) => {
        if (!res) return fin({ ok: false })
        if (res.status === 204) return fin({ ok: true, r: null })
        if (res.status !== 200) return fin({ ok: false })
        return Promise.resolve(res.json()).then((j) => {
          const a = j && j.motion
          const t = Number(j && j.at)
          fin((a === 'yes' || a === 'no') && Number.isFinite(t) && t > 0 ? { ok: true, r: motionRec(a, Math.floor(t)) } : { ok: false })
        })
      }).catch(() => fin({ ok: false }))
    } catch (_) { fin({ ok: false }) }
  })
}
/**
 * A memory for ttPrint kept on the walker's account and on the site (ttMotionMemory), the newer winning. get() reads
 * both (the account within about 1.2 s, once per page load); an account answer newer than the site's is written down
 * to the site, and a site answer newer than the account's goes up to it (the answer given before signing in). A 'no'
 * older than TT_MOTION_NO_DAYS counts as none, so the next tap asks. Any failure of the account leaves the site's answer.
 */
export function ttMotionAccount (url) {
  const take = r => (r && !motionLapsed(r) ? r.a : null)
  return {
    get () {
      const G = motionWin()
      if (!G || typeof G.fetch !== 'function') return take(motionBest())
      let held = motionHeld.get(url)
      if (!held) {
        held = motionAccountRead(G, url).then(({ ok, r }) => {
          const site = motionBest()
          if (!ok) return site
          if (r && (!site || r.t > site.t)) {
            if (!motionLapsed(r)) motionWrite(G, r.s)
            return r
          }
          if (site && (!r || site.t > r.t) && !motionLapsed(site)) motionSend(G, url, 'PUT', site)
          return site || r
        })
        motionHeld.set(url, held)
      }
      return held.then(take)
    },
    set (a) {
      const G = motionWin()
      if (!G || (a !== 'yes' && a !== 'no')) return
      const r = motionRec(a, Date.now())
      motionWrite(G, r.s)
      motionHeld.set(url, Promise.resolve(r))
      if (typeof G.fetch === 'function') motionSend(G, url, 'PUT', r)
    },
    keep () { ttMotionMemory.keep() },
    clear () {
      const G = motionWin()
      ttMotionMemory.clear()
      if (!G) return
      motionHeld.set(url, Promise.resolve(null))
      if (typeof G.fetch === 'function') motionSend(G, url, 'DELETE', null)
    }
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
  const faceSel = o.face || FACE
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
    const f = el && el.closest ? el.closest(faceSel) : null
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
        const b = e.target && e.target.closest ? e.target.closest('button, ' + faceSel) : null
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
      const f = [...h.children].find(x => x.matches(faceSel) && !x.classList.contains('is-under'))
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
