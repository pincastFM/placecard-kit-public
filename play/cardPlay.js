/**
 * Pure, framework-free contract and validation helpers for card plays.
 *
 * Zero Vue, zero storage, zero network, error codes only.
 * Imports only cardHttpsUrl from ../core/cardSources.js so one HTTPS check governs both sources and photoq photos.
 */

import { cardHttpsUrl } from '../core/cardSources.js'

export const CARD_PLAY_TYPES = Object.freeze([
  'ask',
  'photo',
  'voice',
  'quiz',
  'truefalse',
  'photoq',
  'challenge',
])

export const CARD_POST_PLAYS = Object.freeze(['ask', 'photo', 'voice'])

export const CARD_CLOSED_PLAYS = Object.freeze(['quiz', 'truefalse', 'photoq', 'challenge'])

export const CARD_PLAY_KINDS = Object.freeze(['text', 'photo', 'voice'])

export const CARD_PLAY_LIMITS = Object.freeze({
  ask: 200,
  choice: 80,
  choicesMin: 2,
  choicesMax: 4,
  done: 24,
  explain: 300,
  photoCredit: 200,
  photoAlt: 300,
  url: 1000,
})

const PLAY_TYPE_SET = new Set(CARD_PLAY_TYPES)
const POST_PLAY_SET = new Set(CARD_POST_PLAYS)
const CLOSED_PLAY_SET = new Set(CARD_CLOSED_PLAYS)
const GRADED_PLAY_SET = new Set(['quiz', 'truefalse', 'photoq'])
const KIND_SET = new Set(CARD_PLAY_KINDS)

const PLAY_ID_RE = /^[a-z0-9-]{1,64}$/i
const CHOICE_ID_RE = /^[a-z0-9]{1,12}$/

function codePointLength(str) {
  return Array.from(str).length
}

function isPlainObject(v) {
  if (v === null || typeof v !== 'object') return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

function cleanRev(v) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 1 ? v : null
}

function cleanText(raw, { oneLine = false } = {}) {
  const lf = raw.replace(/\r\n?/g, '\n').replace(/\t/g, ' ')
  // eslint-disable-next-line no-control-regex
  const stripped = lf.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '')
  const body = oneLine ? stripped.replace(/[\n\u2028\u2029]/g, ' ') : stripped
  return body.trim()
}

function foldChoiceText(text) {
  return text.toLowerCase().replace(/\s+/g, ' ')
}

function truefalseChoices() {
  return [
    { id: 'true', text: 'True' },
    { id: 'false', text: 'False' },
  ]
}

function cleanRequiredLine(raw, max, codes) {
  if (raw == null) return { ok: false, code: codes.required }
  if (typeof raw !== 'string') return { ok: false, code: codes.notText }
  const s = cleanText(raw, { oneLine: true })
  if (!s) return { ok: false, code: codes.required }
  if (codePointLength(s) > max) return { ok: false, code: codes.tooLong }
  return { ok: true, value: s }
}

function cleanOptionalText(raw, max, { oneLine, notText, tooLong }) {
  if (raw == null) return { ok: true, value: null }
  if (typeof raw !== 'string') return { ok: false, code: notText }
  const s = cleanText(raw, { oneLine })
  if (!s) return { ok: true, value: null }
  if (codePointLength(s) > max) return { ok: false, code: tooLong }
  return { ok: true, value: s }
}

function cleanAskKinds(raw) {
  if (raw == null) return { ok: true, value: [...CARD_PLAY_KINDS] }
  if (!Array.isArray(raw)) return { ok: false, code: 'bad_kinds' }
  if (raw.length === 0) return { ok: false, code: 'empty_kinds' }
  const seen = new Set()
  for (const k of raw) {
    if (typeof k !== 'string' || !KIND_SET.has(k)) {
      return { ok: false, code: 'unknown_kind' }
    }
    seen.add(k)
  }
  return { ok: true, value: CARD_PLAY_KINDS.filter((k) => seen.has(k)) }
}

function cleanChoices(raw) {
  if (!Array.isArray(raw)) return { ok: false, code: 'bad_choices' }
  if (raw.length < CARD_PLAY_LIMITS.choicesMin) return { ok: false, code: 'too_few_choices' }
  if (raw.length > CARD_PLAY_LIMITS.choicesMax) return { ok: false, code: 'too_many_choices' }

  const out = []
  const seenIds = new Set()
  const seenTexts = new Set()

  for (const c of raw) {
    if (!isPlainObject(c)) return { ok: false, code: 'bad_choice' }
    if (typeof c.id !== 'string' || !CHOICE_ID_RE.test(c.id)) {
      return { ok: false, code: 'bad_choice_id' }
    }
    if (seenIds.has(c.id)) return { ok: false, code: 'duplicate_choice_id' }

    const text = cleanRequiredLine(c.text, CARD_PLAY_LIMITS.choice, {
      required: 'choice_required',
      notText: 'choice_not_text',
      tooLong: 'choice_too_long',
    })
    if (!text.ok) return text

    const folded = foldChoiceText(text.value)
    if (seenTexts.has(folded)) return { ok: false, code: 'duplicate_choice_text' }

    seenIds.add(c.id)
    seenTexts.add(folded)
    out.push({ id: c.id, text: text.value })
  }

  return { ok: true, value: out, ids: seenIds }
}

function cleanPhoto(raw) {
  if (raw == null) return { ok: true, value: null }
  if (!isPlainObject(raw)) return { ok: false, code: 'bad_photo' }

  const url = cardHttpsUrl(raw.url, CARD_PLAY_LIMITS.url)
  if (!url) return { ok: false, code: 'bad_photo_url' }

  const credit = cleanOptionalText(raw.credit, CARD_PLAY_LIMITS.photoCredit, {
    oneLine: true,
    notText: 'photo_credit_not_text',
    tooLong: 'photo_credit_too_long',
  })
  if (!credit.ok) return credit

  const alt = cleanOptionalText(raw.alt, CARD_PLAY_LIMITS.photoAlt, {
    oneLine: true,
    notText: 'photo_alt_not_text',
    tooLong: 'photo_alt_too_long',
  })
  if (!alt.ok) return alt

  return { ok: true, value: { url, credit: credit.value, alt: alt.value } }
}

/**
 * Validate and normalize a card play object.
 * Returns a new object with only the keys that type uses, in a fixed order.
 * Null, undefined and '' mean no play: { ok: true, value: null }.
 */
export function cardPlayClean(raw) {
  if (raw == null || raw === '') return { ok: true, value: null }
  if (!isPlainObject(raw)) return { ok: false, code: 'bad_play' }

  const { type } = raw
  if (typeof type !== 'string' || !PLAY_TYPE_SET.has(type)) {
    return { ok: false, code: 'bad_type' }
  }

  const id = typeof raw.id === 'string' && PLAY_ID_RE.test(raw.id) ? raw.id : null
  const rev = cleanRev(raw.rev)

  const ask = cleanRequiredLine(raw.ask, CARD_PLAY_LIMITS.ask, {
    required: 'ask_required',
    notText: 'ask_not_text',
    tooLong: 'ask_too_long',
  })
  if (!ask.ok) return ask

  switch (type) {
    case 'ask': {
      const kinds = cleanAskKinds(raw.kinds)
      if (!kinds.ok) return kinds
      return { ok: true, value: { id, rev, type: 'ask', ask: ask.value, kinds: kinds.value } }
    }
    case 'photo':
      return { ok: true, value: { id, rev, type: 'photo', ask: ask.value, kinds: ['photo'] } }
    case 'voice':
      return { ok: true, value: { id, rev, type: 'voice', ask: ask.value, kinds: ['voice'] } }
    case 'quiz': {
      const choices = cleanChoices(raw.choices)
      if (!choices.ok) return choices
      if (raw.answer == null || raw.answer === '') return { ok: false, code: 'answer_required' }
      if (typeof raw.answer !== 'string' || !choices.ids.has(raw.answer)) {
        return { ok: false, code: 'bad_answer' }
      }
      const explain = cleanOptionalText(raw.explain, CARD_PLAY_LIMITS.explain, {
        oneLine: false,
        notText: 'explain_not_text',
        tooLong: 'explain_too_long',
      })
      if (!explain.ok) return explain
      return {
        ok: true,
        value: {
          id,
          rev,
          type: 'quiz',
          ask: ask.value,
          choices: choices.value,
          answer: raw.answer,
          explain: explain.value,
        },
      }
    }
    case 'truefalse': {
      let answer
      if (raw.answer === true || raw.answer === 'true') {
        answer = 'true'
      } else if (raw.answer === false || raw.answer === 'false') {
        answer = 'false'
      } else if (raw.answer == null || raw.answer === '') {
        return { ok: false, code: 'answer_required' }
      } else {
        return { ok: false, code: 'bad_answer' }
      }
      const explain = cleanOptionalText(raw.explain, CARD_PLAY_LIMITS.explain, {
        oneLine: false,
        notText: 'explain_not_text',
        tooLong: 'explain_too_long',
      })
      if (!explain.ok) return explain
      return {
        ok: true,
        value: {
          id,
          rev,
          type: 'truefalse',
          ask: ask.value,
          choices: truefalseChoices(),
          answer,
          explain: explain.value,
        },
      }
    }
    case 'photoq': {
      const photo = cleanPhoto(raw.photo)
      if (!photo.ok) return photo
      const choices = cleanChoices(raw.choices)
      if (!choices.ok) return choices
      if (raw.answer == null || raw.answer === '') return { ok: false, code: 'answer_required' }
      if (typeof raw.answer !== 'string' || !choices.ids.has(raw.answer)) {
        return { ok: false, code: 'bad_answer' }
      }
      const explain = cleanOptionalText(raw.explain, CARD_PLAY_LIMITS.explain, {
        oneLine: false,
        notText: 'explain_not_text',
        tooLong: 'explain_too_long',
      })
      if (!explain.ok) return explain
      return {
        ok: true,
        value: {
          id,
          rev,
          type: 'photoq',
          ask: ask.value,
          photo: photo.value,
          choices: choices.value,
          answer: raw.answer,
          explain: explain.value,
        },
      }
    }
    case 'challenge': {
      const done = cleanOptionalText(raw.done, CARD_PLAY_LIMITS.done, {
        oneLine: true,
        notText: 'done_not_text',
        tooLong: 'done_too_long',
      })
      if (!done.ok) return done
      return { ok: true, value: { id, rev, type: 'challenge', ask: ask.value, done: done.value } }
    }
    default:
      return { ok: false, code: 'bad_type' }
  }
}

function sameChoices(a, b) {
  if (a == null && b == null) return true
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  const byId = new Map()
  for (const c of b) {
    if (!c || typeof c !== 'object') return false
    byId.set(c.id, c.text)
  }
  if (byId.size !== a.length) return false
  for (const c of a) {
    if (!c || typeof c !== 'object') return false
    if (!byId.has(c.id) || byId.get(c.id) !== c.text) return false
  }
  return true
}

function sameQuestion(next, prev) {
  if (next.type !== prev.type) return false
  if (next.ask !== prev.ask) return false
  if (!sameChoices(next.choices, prev.choices)) return false
  if ((next.answer ?? null) !== (prev.answer ?? null)) return false
  if (next.type === 'photoq') {
    if ((next.photo?.url ?? null) !== (prev.photo?.url ?? null)) return false
  }
  return true
}

function sameChoicesOrdered(a, b) {
  if (a == null && b == null) return true
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (!a[i] || typeof a[i] !== 'object' || !b[i] || typeof b[i] !== 'object') return false
    if (a[i].id !== b[i].id || a[i].text !== b[i].text) return false
  }
  return true
}

function sameKinds(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

function samePhotoExact(a, b) {
  if (a == null && b == null) return true
  if (!a || typeof a !== 'object' || !b || typeof b !== 'object') return false
  return (
    a.url === b.url
    && (a.credit ?? null) === (b.credit ?? null)
    && (a.alt ?? null) === (b.alt ?? null)
  )
}

function sameContent(next, prev) {
  if (next.type !== prev.type) return false
  if (next.ask !== prev.ask) return false
  switch (next.type) {
    case 'ask':
    case 'photo':
    case 'voice':
      return sameKinds(next.kinds, prev.kinds)
    case 'quiz':
    case 'truefalse':
      return (
        sameChoicesOrdered(next.choices, prev.choices)
        && (next.answer ?? null) === (prev.answer ?? null)
        && (next.explain ?? null) === (prev.explain ?? null)
      )
    case 'photoq':
      return (
        samePhotoExact(next.photo, prev.photo)
        && sameChoicesOrdered(next.choices, prev.choices)
        && (next.answer ?? null) === (prev.answer ?? null)
        && (next.explain ?? null) === (prev.explain ?? null)
      )
    case 'challenge':
      return (next.done ?? null) === (prev.done ?? null)
    default:
      return false
  }
}

function clonePlay(play, id, rev) {
  switch (play.type) {
    case 'ask':
    case 'photo':
    case 'voice':
      return {
        id,
        rev,
        type: play.type,
        ask: play.ask,
        kinds: Array.isArray(play.kinds) ? [...play.kinds] : [],
      }
    case 'quiz':
    case 'truefalse':
      return {
        id,
        rev,
        type: play.type,
        ask: play.ask,
        choices: Array.isArray(play.choices) ? play.choices.map((c) => ({ id: c.id, text: c.text })) : [],
        answer: play.answer,
        explain: play.explain ?? null,
      }
    case 'photoq':
      return {
        id,
        rev,
        type: 'photoq',
        ask: play.ask,
        photo: play.photo
          ? { url: play.photo.url, credit: play.photo.credit ?? null, alt: play.photo.alt ?? null }
          : null,
        choices: Array.isArray(play.choices) ? play.choices.map((c) => ({ id: c.id, text: c.text })) : [],
        answer: play.answer,
        explain: play.explain ?? null,
      }
    case 'challenge':
      return {
        id,
        rev,
        type: 'challenge',
        ask: play.ask,
        done: play.done ?? null,
      }
    default:
      return { ...play, id, rev }
  }
}

/**
 * Stamp a cleaned play with an id and rev from prev or from newId().
 * Keeps prev.id when type, ask, choices (any order), answer and photoq photo url match.
 * Sets rev from prev only: 1 without prev, prev.rev (at least 1) when every cleaned key
 * except id and rev matches (choices in order), and prev.rev + 1 when anything differs.
 * Never trusts an id or rev sent on next. Returns null when next is null or undefined.
 */
export function cardPlayStamp(next, prev, newId) {
  if (next == null) return null
  const hasPrev = isPlainObject(prev)
  const canKeepId = Boolean(
    hasPrev
    && typeof prev.id === 'string'
    && PLAY_ID_RE.test(prev.id)
    && sameQuestion(next, prev),
  )
  const id = canKeepId ? prev.id : newId()
  let rev
  if (!hasPrev) {
    rev = 1
  } else {
    const prevRev = cleanRev(prev.rev) ?? 0
    rev = sameContent(next, prev) ? Math.max(1, prevRev) : prevRev + 1
  }
  return clonePlay(next, id, rev)
}

function publicChoices(choices) {
  if (!Array.isArray(choices)) return []
  const out = []
  for (const c of choices) {
    if (c && typeof c === 'object') {
      out.push({
        id: typeof c.id === 'string' ? c.id : '',
        text: typeof c.text === 'string' ? c.text : '',
      })
    }
  }
  return out
}

function publicPhoto(photo) {
  if (!photo || typeof photo !== 'object') return null
  return {
    url: typeof photo.url === 'string' ? photo.url : '',
    credit: typeof photo.credit === 'string' ? photo.credit : null,
    alt: typeof photo.alt === 'string' ? photo.alt : null,
  }
}

/**
 * Build the public half of a play by naming allowed keys only.
 * Never carries answer or explain at any depth. Returns null for null or unknown types.
 */
export function cardPlayPublic(play) {
  if (!play || typeof play !== 'object' || Array.isArray(play)) return null
  const id = typeof play.id === 'string' ? play.id : null
  const rev = cleanRev(play.rev)
  const ask = typeof play.ask === 'string' ? play.ask : ''

  switch (play.type) {
    case 'ask':
      return {
        id,
        rev,
        type: 'ask',
        ask,
        kinds: Array.isArray(play.kinds) ? play.kinds.filter((k) => typeof k === 'string') : [],
      }
    case 'photo':
      return { id, rev, type: 'photo', ask, kinds: ['photo'] }
    case 'voice':
      return { id, rev, type: 'voice', ask, kinds: ['voice'] }
    case 'quiz':
      return { id, rev, type: 'quiz', ask, choices: publicChoices(play.choices) }
    case 'truefalse':
      return { id, rev, type: 'truefalse', ask, choices: truefalseChoices() }
    case 'photoq':
      return {
        id,
        rev,
        type: 'photoq',
        ask,
        photo: publicPhoto(play.photo),
        choices: publicChoices(play.choices),
      }
    case 'challenge':
      return {
        id,
        rev,
        type: 'challenge',
        ask,
        done: typeof play.done === 'string' ? play.done : null,
      }
    default:
      return null
  }
}

/**
 * Extract the private answer key for graded closed plays (quiz, truefalse, photoq).
 * Returns null for all other types and for null.
 */
export function cardPlayKey(play) {
  if (!play || typeof play !== 'object' || Array.isArray(play)) return null
  if (typeof play.type !== 'string' || !GRADED_PLAY_SET.has(play.type)) return null
  return {
    play_id: typeof play.id === 'string' ? play.id : null,
    type: play.type,
    answer: play.answer,
    explain: typeof play.explain === 'string' ? play.explain : null,
  }
}

/**
 * Grade a submitted choice string against a stored answer key.
 * Refuses null or invalid key as 'no_key', and missing or non-string choice as 'bad_choice'.
 */
export function cardPlayGrade(key, choice) {
  if (
    !key
    || typeof key !== 'object'
    || Array.isArray(key)
    || typeof key.answer !== 'string'
    || !key.answer
    || (key.type != null && (typeof key.type !== 'string' || !GRADED_PLAY_SET.has(key.type)))
  ) {
    return { ok: false, code: 'no_key' }
  }
  if (typeof choice !== 'string' || !choice) {
    return { ok: false, code: 'bad_choice' }
  }
  return {
    ok: true,
    value: {
      correct: choice === key.answer,
      answer: key.answer,
      explain: typeof key.explain === 'string' ? key.explain : null,
    },
  }
}

/**
 * Return true when choice is a valid own choice id on publicPlay.
 * For challenge, only 'done' is valid. Never fooled by inherited Object properties.
 */
export function cardPlayHasChoice(publicPlay, choice) {
  if (!publicPlay || typeof publicPlay !== 'object' || Array.isArray(publicPlay)) return false
  if (typeof choice !== 'string' || !choice) return false
  if (publicPlay.type === 'challenge') return choice === 'done'
  if (typeof publicPlay.type !== 'string' || !GRADED_PLAY_SET.has(publicPlay.type)) return false
  if (!Array.isArray(publicPlay.choices)) return false
  for (const c of publicPlay.choices) {
    if (
      c
      && typeof c === 'object'
      && Object.prototype.hasOwnProperty.call(c, 'id')
      && typeof c.id === 'string'
      && c.id === choice
    ) {
      return true
    }
  }
  return false
}

/** Return true for post plays (ask, photo, voice), false for null and all other types. */
export function cardPlayIsPost(play) {
  return Boolean(
    play
    && typeof play === 'object'
    && !Array.isArray(play)
    && typeof play.type === 'string'
    && POST_PLAY_SET.has(play.type),
  )
}

/** Return true for closed plays (quiz, truefalse, photoq, challenge), false for null and all other types. */
export function cardPlayIsClosed(play) {
  return Boolean(
    play
    && typeof play === 'object'
    && !Array.isArray(play)
    && typeof play.type === 'string'
    && CLOSED_PLAY_SET.has(play.type),
  )
}
