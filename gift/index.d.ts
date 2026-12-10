// Types for the kit's gift subpath (gift/index.js): a walk given as a gift, its From, To, contact and note fields
// cleaned and checked, and the links that send it by text message or email.

export declare const CONTRACT_VERSION: string

/** The longest each field may be once cleaned, in characters (JavaScript string length): `name` for From and To (80), `contact` (255), `note` (600). GTFO's column sizes */
export interface GiftLimits {
  readonly name: number
  readonly contact: number
  readonly note: number
}

/** The fields as the person gave them. Every one may be missing; giftFields cleans each before it checks it */
export interface GiftInput {
  from?: string | null
  to?: string | null
  contact?: string | null
  note?: string | null
}

/** Which of From and To must be given. Both default to true */
export interface GiftFieldsOptions {
  requireFrom?: boolean
  requireTo?: boolean
}

/** A field giftFields checks */
export type GiftField = 'from' | 'to' | 'contact' | 'note'

/** Why a field failed: `required` (From or To left empty), `too_long` (over its GIFT_LIMITS), `not_contact` (a contact that is neither an email address nor a phone number). Codes, not sentences: the app says them in its own words */
export type GiftError = 'required' | 'too_long' | 'not_contact'

/** What giftFields returns: the clean values, the contact again as `email` or `phone` (the other one ''), the errors by field, and `ok` when there are none */
export interface GiftFieldsResult {
  from: string
  to: string
  contact: string
  /** The contact when it is an email address, else '' */
  email: string
  /** The contact when it is a phone number (and not an email address), else '' */
  phone: string
  note: string
  /** One code per failing field; {} when ok */
  errors: Partial<Record<GiftField, GiftError>>
  ok: boolean
}

/** The fields' limits: `{ name: 80, contact: 255, note: 600 }`, frozen */
export declare const GIFT_LIMITS: GiftLimits
/** A name (From or To): control characters out, each run of spaces and line breaks to one space, trimmed. '' for null or undefined */
export declare function cleanName(s?: string | null): string
/** A note: line breaks kept (CRLF and CR read as one; at most two in a row), control characters and each line's trailing spaces out, trimmed. '' for null or undefined */
export declare function cleanNote(s?: string | null): string
/** True for something shaped like an email address (text, @, text, a dot, text, no spaces), trimmed */
export declare function isEmail(s?: string | null): boolean
/** True for a phone number: at least 7 characters of digits, spaces, `+`, `(`, `)`, `.` and `-`, with at least 7 digits, and not an email address */
export declare function isPhone(s?: string | null): boolean
/** The fields cleaned (cleanName, cleanNote; the contact trimmed) and checked against GIFT_LIMITS. From and To are required unless `options` says otherwise; the contact and the note are optional, and a contact given must be an email address or a phone number. Run it on the page and again on the server */
export declare function giftFields(input?: GiftInput, options?: GiftFieldsOptions): GiftFieldsResult
/** True on an Apple device's browser (iPhone, iPad, iPod, and Safari on a Mac), whose Messages reads `sms:<number>&body=`; false elsewhere, and in Node */
export declare function isApple(nav?: Navigator): boolean
/** A text message link with the body filled in: `sms:<number>&body=` on Apple (isApple), `sms:<number>?body=` elsewhere. The number keeps only its digits and `+`, and is left out when `phone` is not a phone number (the person picks one). Set location.href to it inside the tap */
export declare function smsHref(phone: string | null | undefined, body?: string | null, nav?: Navigator): string
/** An email link with the subject and body filled in, `mailto:<address>?subject=&body=`; the address is left out when `to` is not an email address. Give it to an <a href> */
export declare function mailHref(to: string | null | undefined, subject?: string | null, body?: string | null): string
