// The card feed parts' shared words and rules: framework-free ESM, no host paths, no DOM.
// A host's `labels` replaces any word by key; `{n}`-style holes are filled by ttFill.

/** Every word the feed parts write, by key. */
export const TT_FEED_LABELS = Object.freeze({
  // Progress seal
  cards: 'Cards',
  posts: 'Posts',
  count: '{have}/{of}',
  toGo: '{n} to go',
  entered: 'Entered',
  waiting: '{n} pending',
  entrants: '{n} entered',
  prize: '', // the host's own words; empty, no prize is printed
  anyStop: 'At any stop',
  yourSet: 'Your set',
  goalAria: '{label} {have} of {of}',
  // Milestone celebration: the band's head, its three rows and the seal's name
  postsHead: '{word} posts',
  cardsHead: 'Set complete',
  drawingKey: 'Drawing',
  prizeKey: 'Prize',
  entryKey: 'Entry',
  postsDrawing: 'Posts',
  cardsDrawing: 'Cards',
  pendingApproval: 'Pending approval',
  done: 'Done',
  postsSeal: 'Posts seal',
  cardsSeal: 'Set seal',
  // TtFeed and TtFeedHead: one head with one state slot, a count line, the list
  feedTitle: 'Posts',
  post: 'Post',
  atStop: 'At the stop',
  collectAt: 'Collect at {place}',
  holdersOnly: 'Holders only',
  noPosts: 'No posts yet',
  collectedBy: 'Collected by {n}',
  postsOne: '1 post',
  postsMany: '{n} posts',
  countSep: ' · ',
  you: 'You',
  guest: 'Guest',
  sample: 'Sample',
  demo: 'Demo',
  reply: 'Reply',
  // Editor tag on an editor's post or reply
  editor: 'EDITOR',
  loadFailed: "Didn't load",
  retry: 'Retry',
  photoOf: 'Photo · {name}',
  // TtReaction: the mark's name for a screen reader
  react: 'Stamp',
  // The voice player a host can replace (the feed's voice slot)
  play: 'Play',
  pause: 'Pause',
  // TtComposer: a sheet on the page body
  textPh: 'Your post',
  replyPh: 'Your reply',
  replyTo: 'Reply to {name}',
  photo: 'Photo',
  removePhoto: 'Remove photo',
  voice: 'Voice note',
  voiceStop: 'Stop · {s}s',
  removeVoice: 'Remove voice note',
  name: 'Name',
  namePh: 'Your name',
  send: 'Post',
  sendReply: 'Reply',
  sending: 'Sending',
  close: 'Close',
  notSent: 'Not sent',
  photoFailed: 'Photo failed',
  voiceFailed: 'Voice note failed',
  micUnavailable: 'Mic unavailable',
  // Times: under a minute, minutes, hours, then the date in this locale
  now: 'now',
  minAgo: '{n} min',
  hAgo: '{n} h',
  locale: 'en-US',
  // Updates count pill: You, the count, and the line a screen reader hears
  more: '{n}+',
  newOne: '1 new post',
  newMany: '{n} new posts',
  repliesOne: '1 reply to you',
  repliesMany: '{n} replies to you',
  stampsOne: '1 stamp on yours',
  stampsMany: '{n} stamps on yours',
  approved: 'Your post approved',
  markSep: ', ',
  openPosts: 'Open posts',
  // TtFeed opened from an updates mark: what is new since the last look leads under New, the rest under Earlier
  fresh: 'New',
  earlier: 'Earlier',
  // The set page's order with news first
  updates: 'Updates',
})

/** The words in force: the defaults with the host's over them. */
export function ttFeedWords(labels) {
  return Object.assign({}, TT_FEED_LABELS, labels || {})
}

/** Fills `{key}` holes; a hole with no value stays as written, so a missing value shows in review. */
export function ttFill(text, vars) {
  return String(text == null ? '' : text).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m))
}

/** An entrant count prints from this many up; below it nothing prints (a low count can pull effort down). */
export const TT_ENTRANTS_FROM = 10

const whole = (v) => {
  const n = Math.floor(Number(v))
  return Number.isFinite(n) ? n : 0
}
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

/**
 * One goal read for drawing. `have` counts toward the goal at once; `pending` of those
 * still wait for approval and draw hatched. Done: every segment filled. Entered: done with nothing pending, the
 * one state drawn in metal. Near: a quarter of the goal or less left (at least 1), when "N to go" replaces the count.
 */
export function goalState(g) {
  const of = Math.max(1, whole(g && g.of))
  const have = clamp(whole(g && g.have), 0, of)
  const pending = clamp(whole(g && g.pending), 0, have)
  const left = of - have
  const done = left === 0
  return {
    key: (g && g.key) || '',
    label: (g && g.label) || '',
    prize: g && g.prize != null ? g.prize : null,
    where: (g && g.where) || '',
    entrants: Math.max(0, whole(g && g.entrants)),
    plain: !!(g && g.plain), // a count with no drawing of its own here: never "Entered"
    of,
    have,
    pending,
    approved: have - pending,
    left,
    done,
    entered: done && pending === 0,
    near: !done && left <= Math.max(1, Math.round(of / 4)),
  }
}

/**
 * Each segment's state, 1 to `of`: got (approved), pending (sent, waiting), next (the last one left, drawn as an
 * outline that pulses) or empty. Pending segments are the newest filled ones.
 */
export function goalSegments(s) {
  const out = []
  for (let i = 1; i <= s.of; i++) {
    let st = 'empty'
    if (i <= s.approved) st = 'got'
    else if (i <= s.have) st = 'pending'
    else if (s.left === 1 && i === s.have + 1) st = 'next'
    out.push(st)
  }
  return out
}

/** The short value beside a goal's label: the count, then "N to go" when near, then "Entered". */
export function goalValue(s, w) {
  if (s.plain && s.done) return ttFill(w.count, { have: s.have, of: s.of })
  if (s.entered) return w.entered
  if (s.near) return ttFill(w.toGo, { n: s.left })
  return ttFill(w.count, { have: s.have, of: s.of })
}

/** The line under a goal's prize: Entered, N pending, N to go, or where the goal is done. */
export function goalNote(s, w) {
  if (s.plain && s.done) return { kind: 'where', text: '' }
  if (s.entered) return { kind: 'entered', text: w.entered }
  if (s.done) return { kind: 'pending', text: ttFill(w.waiting, { n: s.pending }) }
  if (s.near) return { kind: 'near', text: ttFill(w.toGo, { n: s.left }) }
  return { kind: 'where', text: s.where }
}

/** The entrant line, or '' below TT_ENTRANTS_FROM. */
export function goalEntrants(s, w) {
  return s.entrants >= TT_ENTRANTS_FROM ? ttFill(w.entrants, { n: s.entrants }) : ''
}

/** One line for a screen reader: "Cards 7 of 12, Posts 2 of 3". */
export function goalsAria(states, w) {
  return states.map((s) => ttFill(w.goalAria, { label: s.label, have: s.have, of: s.of })).join(', ')
}

/**
 * The server's progress ({ cards: { have, of }, posts: { sent, approved } }) as two goals.
 * Posts count on send; a post past the goal still counts toward approval, so 4 sent and 2 approved draws 3 of 3
 * with one pending. Declined posts are already out of `sent`.
 */
export function progressGoals(progress, w, opts) {
  const o = opts || {}
  const c = (progress && progress.cards) || {}
  const p = (progress && progress.posts) || {}
  const postsOf = Math.max(1, whole(p.of) || whole(o.postsOf) || 3)
  const sent = Math.max(0, whole(p.sent))
  const have = Math.min(sent, postsOf)
  const approved = Math.min(Math.max(0, whole(p.approved)), have)
  return [
    { key: 'cards', label: w.cards, have: whole(c.have), of: Math.max(1, whole(c.of)), prize: o.cardsPrize != null ? o.cardsPrize : w.prize, entrants: o.cardsEntrants },
    { key: 'posts', label: w.posts, have, pending: have - approved, of: postsOf, prize: o.postsPrize != null ? o.postsPrize : w.prize, where: w.anyStop, entrants: o.postsEntrants },
  ]
}

/** An arc's path on a circle at (c, c), clockwise from 12 o'clock, in degrees. */
export function arcPath(c, r, a0, a1) {
  const pt = (a) => {
    const t = ((a - 90) * Math.PI) / 180
    return [c + r * Math.cos(t), c + r * Math.sin(t)]
  }
  const [x0, y0] = pt(a0)
  const [x1, y1] = pt(a1)
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r.toFixed(2)} ${r.toFixed(2)} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}

/**
 * The seal's geometry for up to three goals, outermost first: per ring its radius, stroke and one arc per
 * segment (a gap between segments of 16% of a step, at least 2.2 degrees), plus the center's radius.
 */
export function sealGeometry(size, counts) {
  const c = size / 2
  const rings = []
  let outer = c - 0.5
  counts.slice(0, 3).forEach((n, k) => {
    const sw = size * (0.13 - 0.01 * k)
    const r = k === 0 ? outer - sw / 2 : outer - size * 0.05 - sw / 2
    const step = 360 / n
    const gap = Math.max(2.2, step * 0.16)
    const arcs = []
    for (let i = 1; i <= n; i++) arcs.push(arcPath(c, r, (i - 1) * step + gap / 2, i * step - gap / 2))
    rings.push({ r, sw, arcs })
    outer = r - sw / 2
  })
  const center = Math.max(1, outer - size * 0.045)
  return { c, rings, center }
}

/** The center star's points (five points, paper on metal) for a center of radius rc. */
export function starPoints(c, rc) {
  const pts = []
  for (let k = 0; k < 10; k++) {
    const rr = k % 2 ? rc * 0.3 : rc * 0.72
    const t = ((k * 36 - 90) * Math.PI) / 180
    pts.push(`${(c + rr * Math.cos(t)).toFixed(2)},${(c + rr * Math.sin(t)).toFixed(2)}`)
  }
  return pts.join(' ')
}

// Milestone helpers: goal reached during a walk

const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve']

/** A count as a capitalized word up to twelve ("Three"), digits after. */
export function ttNumberWord(n) {
  const k = whole(n)
  return k >= 0 && k < WORDS.length ? WORDS[k] : String(k)
}

/**
 * The goals that a step just finished: the same goal, one short of done before and done now. A count that jumps
 * (a page loading on 12 of 12, a refresh catching up) or a goal whose size changed is not a milestone; the host
 * also keeps each beat to once per device.
 */
export function milestoneDue(before, after) {
  const prev = (before || []).map(goalState)
  return (after || []).map(goalState).filter((s) => {
    const p = prev.find((b) => b.key === s.key)
    return !!p && p.of === s.of && p.have === s.of - 1 && s.have === s.of
  }).map((s) => s.key)
}

/**
 * The band's head and rows for a goal reached. Honest at the moment it plays: posts count on send but
 * enter the drawing on approval, so the entry row reads "Pending approval" until the goal is entered.
 */
export function milestoneReceipt(kind, goal, w, prize) {
  const s = goalState(goal)
  const posts = kind === 'posts'
  const won = prize != null && prize !== '' ? prize : w.prize
  return {
    head: goal && goal.receipt && goal.receipt.head ? goal.receipt.head : posts ? ttFill(w.postsHead, { word: ttNumberWord(s.of), n: s.of }) : ttFill(w.cardsHead, { n: s.of }),
    rows: goal && goal.receipt && Array.isArray(goal.receipt.rows) ? goal.receipt.rows : [
      { key: 'drawing', k: w.drawingKey, v: posts ? w.postsDrawing : w.cardsDrawing },
      ...(won ? [{ key: 'prize', k: w.prizeKey, v: won }] : []),
      { key: 'entry', k: w.entryKey, v: s.entered ? w.entered : w.pendingApproval },
    ],
    seal: posts ? w.postsSeal : w.cardsSeal,
    num: String(s.of),
  }
}

/**
 * The set fan's layout for n cards, in px from the card's top center. Narrow: one arc above the card, 9 degrees
 * apart, closing to fit 42 degrees (12 cards at 3.8). Wide: two wings beside the card, 6.8 degrees apart from 26
 * (beside the card's side) outward, so a small set sits by the card and 12 spans 26 to 60; the extra card goes on
 * the left. Each card turns on a point R below its center.
 */
export function fanLayout(n, wide) {
  const k = Math.max(0, whole(n))
  if (wide) {
    const left = Math.ceil(k / 2)
    const right = k - left
    const wing = (m) => Array.from({ length: m }, (_, i) => -26 - 6.8 * (m - 1 - i))
    return { w: 84, h: 114, R: 560, y: 70, drop: 70, angles: [...wing(left), ...wing(right).map((a) => -a).reverse()] }
  }
  const step = k > 1 ? Math.min(9, 42 / (k - 1)) : 0
  return { w: 54, h: 74, R: 440, y: -50, drop: 66, angles: Array.from({ length: k }, (_, i) => step * (i - (k - 1) / 2)) }
}

/** The gilt seal's scalloped edge on a 100 box: n scallops of `amp` around radius r. */
export function scallopPath(cx, cy, r, n, amp) {
  let d = ''
  const N = n * 10
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2
    const rr = r + amp * Math.cos(a * n)
    d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(2) + ' ' + (cy + rr * Math.sin(a)).toFixed(2)
  }
  return d + 'Z'
}

// Card feed helpers (TtFeed, TtFeedHead, TtComposer, TtReaction).
// A host gives TtFeed the read's items and viewer and a request(op, args) for post, reply, react and report.

/** Posting and replying reach, in metres (the host server checks again on every post). */
export const TT_FEED_RADIUS_M = 150
/** A voice note's longest take, in seconds, and a post's longest text. */
export const TT_FEED_VOICE_MAX = 30
export const TT_FEED_TEXT_MAX = 280

const STATES = ['post', 'away', 'earn']

/** The viewer's state: post (holds the card, at the place), away (holds it, elsewhere) or earn (does not hold it). */
export function feedViewer(state) {
  return STATES.includes(state) ? state : 'earn'
}

/** Metres between two { lat, lng } points (haversine); NaN when either is missing. */
export function feedDistanceM(a, b) {
  const n = (v) => (v == null || v === '' ? NaN : Number(v))
  const la1 = n(a && a.lat), lo1 = n(a && a.lng), la2 = n(b && b.lat), lo2 = n(b && b.lng)
  if (![la1, lo1, la2, lo2].every(Number.isFinite)) return NaN
  const r = Math.PI / 180
  const dLa = (la2 - la1) * r, dLo = (lo2 - lo1) * r
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dLo / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/**
 * The state the page shows: the server's, then post or away again from the page's own live fix and the card's point
 * once both are known (the server checks again on every post). earn stays earn.
 */
export function feedStateAt(serverState, fix, point, radiusM = TT_FEED_RADIUS_M) {
  const s = feedViewer(serverState)
  if (s === 'earn') return s
  const d = feedDistanceM(fix, point)
  if (!Number.isFinite(d)) return s
  return d <= radiusM ? 'post' : 'away'
}

/**
 * What the feed's body draws: loading, failed, locked (earn), empty or list. A read in flight, or a failed one, with
 * nothing to show draws loading or failed in every state: the state is the last read's (earn before any answer), so
 * a holder whose first read raced the collect, or failed, never sees the locked line.
 * An editor reads the list whatever they hold (the server sends it), so an editor's earn is never locked.
 */
export function feedBody({ state, editor = false, loading, failed, items } = {}) {
  if (loading && !(items && items.length)) return 'loading'
  if (failed && !(items && items.length)) return 'failed'
  if (feedViewer(state) === 'earn' && !editor) return 'locked'
  return items && items.length ? 'list' : 'empty'
}

// An editor's post shows in the list but is never a visitor's, so the count leaves it out, as it does a sample.
const isShown = (it) => it && it.status === 'published' && !it.sample && !it.editor

/**
 * The count line: "Collected by 14 · 3 posts". Holders print from 2 up for a holder (1 is the viewer alone) and from 1
 * for someone earning the card; posts are the published ones by real visitors. Below both, nothing prints.
 */
export function feedCount({ holders, items, state } = {}, w) {
  const h = Math.max(0, whole(holders))
  const from = feedViewer(state) === 'earn' ? 1 : 2
  if (h < from) return ''
  const n = (items || []).filter(isShown).length
  const head = ttFill(w.collectedBy, { n: h })
  if (!n) return head
  return head + w.countSep + (n === 1 ? w.postsOne : ttFill(w.postsMany, { n }))
}

/**
 * The name a post or reply prints: You for the viewer's own, else the poster's name, else Guest. An editor's post or
 * reply prints the name typed in the composer beside its EDITOR tag, the editor's own too, and '' when none was typed
 * (EDITOR alone).
 */
export function feedWho(item, w) {
  if (item && item.editor) return String(item.name || '').trim()
  if (item && item.mine) return w.you
  const s = String((item && item.name) || '').trim()
  return s || w.guest
}

/** A name's first letter, raised, for the avatar; '' for none. */
export function feedInitial(name) {
  const s = String(name || '').trim()
  return s ? s.charAt(0).toUpperCase() : ''
}

/** "now", "5 min", "3 h", then the date ("Dec 4") in the labels' locale; '' when the time does not parse. */
export function feedWhen(iso, nowMs, w) {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const s = Math.max(0, ((Number.isFinite(nowMs) ? nowMs : Date.now()) - t) / 1000)
  if (s < 60) return w.now
  if (s < 3600) return ttFill(w.minAgo, { n: Math.floor(s / 60) })
  if (s < 86400) return ttFill(w.hAgo, { n: Math.floor(s / 3600) })
  try { return new Date(t).toLocaleDateString(w.locale || 'en-US', { month: 'short', day: 'numeric' }) } catch (e) { return '' }
}

/** The owner's mark on an item the public does not see: pending, declined or demo; null for a published one. */
export function feedMark(item) {
  if (!item || !item.mine) return null
  if (item.status === 'demo') return 'demo'
  return item.status === 'pending' || item.status === 'declined' ? item.status : null
}

/** A reaction: on published posts by someone else, for a holder anywhere. */
export function feedCanReact(item, state) {
  return !!item && item.status === 'published' && !item.mine && !item.local && feedViewer(state) !== 'earn'
}

/** Post: at the place on a held card (state post); an editor's, from anywhere, whatever they hold. */
export function feedCanPost(state, editor = false) {
  return !!editor || feedViewer(state) === 'post'
}

/** A reply: on published posts, at the place only; an editor's, from anywhere, whatever they hold. */
export function feedCanReply(item, state, editor = false) {
  return !!item && item.status === 'published' && !item.local && (!!editor || feedViewer(state) === 'post')
}

/** Report: on someone else's published post or reply, when the host can send one. */
export function feedCanReport(item, state, hasReport) {
  return !!hasReport && !!item && item.status === 'published' && !item.mine && !item.local && !item.sample && feedViewer(state) !== 'earn'
}

let localN = 0
/**
 * The viewer's own post or reply as it shows the moment it is sent, before the next read: Pending (Demo on a demo
 * walk, where nothing is sent). An editor's post or reply (when the host answers `editor`) shows published, with
 * its EDITOR tag. `serverId` is the id the host answered; the next read that carries it replaces this one
 * (feedMerge). `question` carries the card's current question on a new post so it does not change when the read returns.
 */
export function feedLocal(draft, { demo = false, editor = false, serverId = null, nowMs, question = null } = {}) {
  const d = draft || {}
  const ed = !!editor && !demo
  const at = new Date(Number.isFinite(nowMs) ? nowMs : Date.now()).toISOString()
  const ask = typeof question === 'string' ? question.trim() : ''
  localN += 1
  return {
    id: `local-${localN}`,
    serverId: serverId == null ? null : serverId,
    local: true,
    mine: true,
    status: demo ? 'demo' : ed ? 'published' : 'pending',
    sample: false,
    editor: ed,
    name: String(d.name || '').trim() || null,
    text: String(d.text || '').trim() || null,
    transcript: null,
    photoUrl: d.photo || null,
    audioSrc: d.voice || null,
    ...(ask ? { question: ask } : {}),
    createdAt: at,
    approvedAt: ed ? at : null,
    reactions: { count: 0, own: false },
    replies: [],
  }
}

const sameId = (a, b) => a != null && b != null && String(a) === String(b)

/**
 * The list the feed draws: the read's items with the page's own local posts and replies laid in. A local post goes
 * on top until a read carries its serverId; a local reply goes last under its parent, the same way.
 * `local` is { posts: [item], replies: { [parentId]: [item] } }.
 */
export function feedMerge(items, local) {
  const list = Array.isArray(items) ? items : []
  const ids = new Set()
  for (const it of list) {
    ids.add(String(it.id))
    for (const r of it.replies || []) ids.add(String(r.id))
  }
  const fresh = (x) => !(x.serverId != null && ids.has(String(x.serverId)))
  const posts = ((local && local.posts) || []).filter(fresh)
  const replies = (local && local.replies) || {}
  const withReplies = list.map((it) => {
    const mine = (replies[String(it.id)] || []).filter(fresh)
    return mine.length ? { ...it, replies: [...(it.replies || []), ...mine] } : it
  })
  return [...posts.slice().reverse(), ...withReplies]
}

/** The items with one post's reaction set from the host's answer ({ id, on, count }). */
export function feedReactSet(items, ans) {
  if (!ans || ans.id == null) return items
  return (items || []).map((it) => (sameId(it.id, ans.id)
    ? { ...it, reactions: { count: Math.max(0, whole(ans.count)), own: !!ans.on } }
    : it))
}

/** A tap's reaction before the answer comes back: own flips, the count moves by one (never below 0). */
export function feedReactFlip(reactions) {
  const r = reactions || {}
  const own = !r.own
  return { own, count: Math.max(0, whole(r.count) + (own ? 1 : -1)) }
}

// Updates mark helpers: counts since the viewer's last look

/** Real counts to this, then the `more` word ('99+'). */
export const TT_UPDATES_MAX = 99

/**
 * One card's updates as the mark draws them: posts (other holders' posts approved since the last look) and You (a
 * reply or a stamp on the viewer's own post, or their own post approved, in that window). any: the mark shows.
 */
export function updatesMark(u) {
  const y = (u && u.you) || {}
  const pos = (v) => Math.max(0, whole(v))
  const m = { posts: pos(u && u.posts), replies: pos(y.replies), reactions: pos(y.reactions), approved: pos(y.approved) }
  m.you = m.replies + m.reactions + m.approved > 0
  m.any = m.posts > 0 || m.you
  return m
}

/** The count the pill prints: the number to 99, then 99+. */
export function updatesCount(n, w) {
  const k = Math.max(0, whole(n))
  return k > TT_UPDATES_MAX ? ttFill((w || TT_FEED_LABELS).more, { n: TT_UPDATES_MAX }) : String(k)
}

/** The mark's line for a screen reader, with the real numbers: '3 new posts, 1 reply to you. Open posts'. Empty with no news. */
export function updatesAria(u, w) {
  const m = updatesMark(u)
  if (!m.any) return ''
  const t = w || TT_FEED_LABELS
  const one = (n, a, b) => (n === 1 ? t[a] : ttFill(t[b], { n }))
  const parts = []
  if (m.posts) parts.push(one(m.posts, 'newOne', 'newMany'))
  if (m.replies) parts.push(one(m.replies, 'repliesOne', 'repliesMany'))
  if (m.reactions) parts.push(one(m.reactions, 'stampsOne', 'stampsMany'))
  if (m.approved) parts.push(t.approved)
  return `${parts.join(t.markSep)}. ${t.openPosts}`
}

/** How many cards carry news, from the updates answer's cards map. */
export function updatesCards(cards) {
  let n = 0
  for (const k of Object.keys(cards || {})) if (updatesMark(cards[k]).any) n++
  return n
}

const msOf = (v) => {
  if (v == null || v === '') return NaN
  const n = typeof v === 'number' ? v : Date.parse(v)
  return Number.isFinite(n) ? n : NaN
}

/** Whether an item is news since `since`: someone else's, published, approved after it. */
export function feedIsFresh(item, since) {
  const s = msOf(since)
  if (!item || item.mine || !Number.isFinite(s)) return false
  if (item.status && item.status !== 'published') return false
  return msOf(item.approvedAt) > s
}

/**
 * The list in its groups. With `since` and at least one fresh post: New (the viewer's own just-sent posts, then the
 * fresh ones) and Earlier (the rest, in their order). Otherwise one group with no label.
 */
export function feedGroups(list, since) {
  const items = Array.isArray(list) ? list : []
  const isLocal = (it) => !!(it && it.local)
  const fresh = items.filter((it) => feedIsFresh(it, since))
  if (!fresh.length) return [{ key: 'all', label: null, items }]
  const lead = items.filter(isLocal)
  const rest = items.filter((it) => !isLocal(it) && !fresh.includes(it))
  return [{ key: 'fresh', label: 'fresh', items: [...lead, ...fresh] }, { key: 'earlier', label: 'earlier', items: rest }].filter((g) => g.items.length)
}
