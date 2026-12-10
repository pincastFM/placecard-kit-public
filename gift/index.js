// The gift subpath (kit CONTRACT.md section 3, "gift"): a walk given as a gift, its From, To, contact and note fields
// cleaned and checked, and the links that send it to the person it's for by text message or email. The shared default
// every app uses (ruling H853 A, 2026-12-10). Lifted from GTFO in NYID, where they run the gift flow
// (composables/useGtfo.js gtfoIsEmail/gtfoIsPhone, components/gtfo/GtfoSendLink.vue, composables/useNativeSMS.js); the
// limits are the column sizes of GTFO's gifts table (gtfo_gifts).
//
// How an app uses it: check the fields with giftFields on the page as they're filled in, and again on the server before
// it keeps them, and say each error code in your own words. In the tap that sends, set location.href to smsHref; give
// mailHref to an <a href>.
//
// Plain functions, no Vue, no storage, no words. Errors are codes ('required', 'too_long', 'not_contact'), not
// sentences: each app says them in its own words and draws its own fields and buttons. The kit sends nothing: smsHref
// and mailHref only build the links, and the app opens them.
import { CONTRACT_VERSION } from '../core/index.js'

export { CONTRACT_VERSION }

export const GIFT_LIMITS = Object.freeze({ name: 80, contact: 255, note: 600 })

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g

// A name: control characters out, runs of spaces and line breaks to one space, trimmed
export function cleanName(s) {
  return String(s ?? '').replace(CONTROL, '').replace(/\s+/g, ' ').trim()
}

// A note keeps its line breaks (at most two in a row), loses control characters and trailing spaces
export function cleanNote(s) {
  return String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL, '')
    .split('\n').map((l) => l.replace(/[ \t]+$/g, '')).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s ?? '').trim())

export const isPhone = (s) => {
  const t = String(s ?? '').trim()
  return !isEmail(t) && /^[+()\d\s.-]{7,}$/.test(t) && t.replace(/\D/g, '').length >= 7
}

// The fields as given, cleaned and checked. from and to are required, contact and note are optional; contact,
// when given, is an email address or a phone number. Returns the clean values, which of email or phone the
// contact is, and errors by field ({} when ok)
export function giftFields(input, options) {
  input = input ?? {}
  const { requireFrom = true, requireTo = true } = options ?? {}
  const from = cleanName(input.from)
  const to = cleanName(input.to)
  const contact = String(input.contact ?? '').replace(CONTROL, '').trim()
  const note = cleanNote(input.note)
  const errors = {}
  if (!from && requireFrom) errors.from = 'required'
  else if (from.length > GIFT_LIMITS.name) errors.from = 'too_long'
  if (!to && requireTo) errors.to = 'required'
  else if (to.length > GIFT_LIMITS.name) errors.to = 'too_long'
  const email = contact && isEmail(contact) ? contact : ''
  const phone = contact && !email && isPhone(contact) ? contact : ''
  if (contact.length > GIFT_LIMITS.contact) errors.contact = 'too_long'
  else if (contact && !email && !phone) errors.contact = 'not_contact'
  if (note.length > GIFT_LIMITS.note) errors.note = 'too_long'
  return { from, to, contact, email, phone, note, errors, ok: Object.keys(errors).length === 0 }
}

const here = () => (typeof navigator === 'undefined' ? undefined : navigator)

// Apple's Messages reads sms:<number>&body=, Android sms:<number>?body=
export function isApple(nav = here()) {
  const ua = String(nav?.userAgent || '')
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Firefox|Edg|Opera/.test(ua))
}

// A text message with the body filled in, to the number when there is one. The page sets location.href to it
// inside the tap
export function smsHref(phone, body, nav = here()) {
  const to = isPhone(phone) ? String(phone).replace(/[^\d+]/g, '') : ''
  return `sms:${to}${isApple(nav) ? '&' : '?'}body=${encodeURIComponent(String(body ?? ''))}`
}

// An email with the subject and body filled in, to the address when it is one
export function mailHref(to, subject, body) {
  const addr = isEmail(to) ? String(to).trim() : ''
  return `mailto:${addr}?subject=${encodeURIComponent(String(subject ?? ''))}&body=${encodeURIComponent(String(body ?? ''))}`
}
