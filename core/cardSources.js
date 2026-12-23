/**
 * Pure, framework-free validation helpers for card sources and HTTPS URLs.
 *
 * Stands alone with zero external imports so core/ and play/ both share one check:
 * imported by vue/TtFace.vue and play/cardPlay.js, and re-exported by play/index.js.
 */

export const CARD_SOURCES_MAX = 4

export const CARD_SOURCES_LIMITS = Object.freeze({
  max: CARD_SOURCES_MAX,
  title: 120,
  url: 1000,
})

function codePointLength(str) {
  return Array.from(str).length
}

function isPlainObject(v) {
  if (v === null || typeof v !== 'object') return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

function cleanOneLine(raw) {
  const lf = raw.replace(/\r\n?/g, '\n').replace(/\t/g, ' ')
  // eslint-disable-next-line no-control-regex
  const stripped = lf.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '')
  return stripped.replace(/[\n\u2028\u2029]/g, ' ').trim()
}

/**
 * Validate an HTTPS URL for card sources and photo questions.
 * Requires a string parsed with URL, https scheme, a dotted host, no userinfo,
 * no control characters or inner whitespace, no port other than 443, and length
 * within max code points. Returns the parsed href or null.
 */
export function cardHttpsUrl(raw, max = CARD_SOURCES_LIMITS.url) {
  if (typeof raw !== 'string') return null
  if (typeof max !== 'number' || !Number.isFinite(max) || max <= 0) return null
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f]/.test(raw)) return null
  const s = raw.replace(/^ +| +$/g, '')
  if (!s || /\s/.test(s)) return null
  if (!/^https:\/\//i.test(s)) return null
  if (codePointLength(s) > max) return null

  const authority = s.slice(8).split(/[/?#\\]/, 1)[0]
  if (!authority || authority.includes('@')) return null

  let u
  try {
    u = new URL(s)
  } catch {
    return null
  }

  if (u.protocol !== 'https:') return null
  if (u.username || u.password) return null
  if (u.port && u.port !== '443') return null
  if (
    !u.hostname
    || !u.hostname.includes('.')
    || u.hostname.startsWith('.')
    || u.hostname.endsWith('.')
    || u.hostname.includes('..')
  ) {
    return null
  }
  if (codePointLength(u.href) > max) return null
  return u.href
}

/**
 * Validate and normalize a card's sources list (up to 4 { title, url } entries).
 * Null, undefined or an empty list returns { ok: true, value: [] }.
 * Refusals return { ok: false, code, index } (index is null for list-level refusals).
 */
export function cardSourcesClean(raw) {
  if (raw == null) return { ok: true, value: [] }
  if (!Array.isArray(raw)) return { ok: false, code: 'bad_sources', index: null }
  if (raw.length === 0) return { ok: true, value: [] }
  if (raw.length > CARD_SOURCES_MAX) return { ok: false, code: 'too_many_sources', index: null }

  const out = []
  const seen = new Set()

  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i]
    if (!isPlainObject(entry)) {
      return { ok: false, code: 'bad_source', index: i }
    }
    if (entry.title == null) {
      return { ok: false, code: 'title_required', index: i }
    }
    if (typeof entry.title !== 'string') {
      return { ok: false, code: 'title_not_text', index: i }
    }
    const title = cleanOneLine(entry.title)
    if (!title) {
      return { ok: false, code: 'title_required', index: i }
    }
    if (codePointLength(title) > CARD_SOURCES_LIMITS.title) {
      return { ok: false, code: 'title_too_long', index: i }
    }
    const url = cardHttpsUrl(entry.url, CARD_SOURCES_LIMITS.url)
    if (!url) {
      return { ok: false, code: 'bad_url', index: i }
    }
    if (seen.has(url)) {
      return { ok: false, code: 'duplicate_url', index: i }
    }
    seen.add(url)
    out.push({ title, url })
  }

  return { ok: true, value: out }
}
