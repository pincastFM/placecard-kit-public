// The replies subpath (kit CONTRACT.md section 3, "replies"): a person's reply to a card or to a whole experience, a note
// with an optional photo and voice recording, checked the same way in every app (H1272 A, H1273 A). Lifted from GTFO in
// NYID (utils/cardReply.js).
//
// How an app uses it: ask cardReplyEnabled whether replies are on, check the form with cardReplyCleanPayload on the page
// and again on the server before it keeps one, and say each error code in your own words.
//
// Plain functions, no Vue, no storage, no network, no words. The app keeps the replies, takes the uploads and decides
// who may read them.
import { CONTRACT_VERSION } from '../core/index.js'

export { CONTRACT_VERSION }

export const CARD_REPLY_LIMITS = Object.freeze({
  noteMax: 600,
  perExperience: 10,
  uploadsPerExperience: 6,
})

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Resolve whether card replies are enabled from a saved setting and the host app's default. */
export function cardReplyEnabled(setting, { appDefault = false } = {}) {
  if (typeof setting === 'boolean') return setting
  return !!appDefault
}

/** Validate and normalize a reply note (CRLF -> LF, strip control chars except LF, trim, cap at max). */
export function cardReplyCleanNote(raw, max = CARD_REPLY_LIMITS.noteMax) {
  if (raw == null) return { ok: true, value: null }
  if (typeof raw !== 'string') return { ok: false, code: 'note_not_text' }
  // eslint-disable-next-line no-control-regex
  const s = raw.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim()
  if (!s) return { ok: true, value: null }
  if (s.length > max) return { ok: false, code: 'note_too_long' }
  return { ok: true, value: s }
}

/** Validate an optional card UUID (null/empty when replying to the whole experience rather than one card). */
export function cardReplyCleanCardId(raw) {
  if (raw == null || raw === '') return { ok: true, value: null }
  if (typeof raw !== 'string') return { ok: false, code: 'bad_card_id' }
  const s = raw.trim()
  if (!s) return { ok: true, value: null }
  if (!UUID_RE.test(s)) return { ok: false, code: 'bad_card_id' }
  return { ok: true, value: s.toLowerCase() }
}

/**
 * Validate a reply submission payload (note, optional photo_url, optional voice_url, optional card_id).
 * cleanPhoto / cleanVoice check a url the host's own way: each returns the url to keep, or null to refuse it.
 * Without them any https url passes.
 */
export function cardReplyCleanPayload(body, {
  noteMax = CARD_REPLY_LIMITS.noteMax,
  cleanPhoto = null,
  cleanVoice = null,
} = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, code: 'bad_body' }
  }
  const cid = cardReplyCleanCardId(body.card_id)
  if (!cid.ok) return cid
  const note = cardReplyCleanNote(body.note, noteMax)
  if (!note.ok) return note

  let photoUrl = null
  if (body.photo_url != null && body.photo_url !== '') {
    if (typeof cleanPhoto === 'function') {
      photoUrl = cleanPhoto(body.photo_url)
      // a host's refusal is an error, never a reply that quietly lost its photo
      if (!photoUrl) return { ok: false, code: 'bad_photo_url' }
    } else if (typeof body.photo_url === 'string' && /^https:\/\//i.test(body.photo_url.trim())) {
      photoUrl = body.photo_url.trim()
    } else {
      return { ok: false, code: 'bad_photo_url' }
    }
  }

  let voiceUrl = null
  if (body.voice_url != null && body.voice_url !== '') {
    if (typeof cleanVoice === 'function') {
      voiceUrl = cleanVoice(body.voice_url)
      // a host's refusal is an error, never a reply that quietly lost its recording
      if (!voiceUrl) return { ok: false, code: 'bad_voice_url' }
    } else if (typeof body.voice_url === 'string' && /^https:\/\//i.test(body.voice_url.trim())) {
      voiceUrl = body.voice_url.trim()
    } else {
      return { ok: false, code: 'bad_voice_url' }
    }
  }

  if (!note.value && !photoUrl && !voiceUrl) {
    return { ok: false, code: 'empty' }
  }
  return {
    ok: true,
    value: {
      card_id: cid.value,
      note: note.value,
      photo_url: photoUrl,
      voice_url: voiceUrl,
    },
  }
}

/** Return the replies belonging to a specific card_id, preserving input order. */
export function cardRepliesForCard(replies, cardId) {
  if (!Array.isArray(replies) || !cardId) return []
  const key = String(cardId).toLowerCase()
  return replies.filter((r) => r && r.card_id && String(r.card_id).toLowerCase() === key)
}
