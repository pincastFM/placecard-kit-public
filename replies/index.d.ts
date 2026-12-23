// Types for the kit's replies subpath (replies/index.js): a person's reply to a card or to a whole experience, checked the
// same way in every app.

export declare const CONTRACT_VERSION: string

/** `noteMax`: a note's longest, once cleaned, in characters (600). `perExperience` (10) and `uploadsPerExperience` (6): how many replies and uploads one person may send in one experience; the host counts them */
export interface CardReplyLimits {
  readonly noteMax: number
  readonly perExperience: number
  readonly uploadsPerExperience: number
}
export declare const CARD_REPLY_LIMITS: CardReplyLimits

/** Why a reply was refused. Codes, not sentences: the app says them in its own words */
export type CardReplyError =
  | 'bad_body' | 'bad_card_id' | 'note_not_text' | 'note_too_long' | 'bad_photo_url' | 'bad_voice_url' | 'empty'

export type CardReplyResult<T, E extends CardReplyError = CardReplyError> =
  | { ok: true; value: T }
  | { ok: false; code: E }

/** A reply as the host keeps it. `card_id` is null for a reply to the whole experience */
export interface CardReply {
  card_id: string | null
  note: string | null
  photo_url: string | null
  voice_url: string | null
}

export interface CardReplyPayloadOptions {
  /** default CARD_REPLY_LIMITS.noteMax */
  noteMax?: number
  /** the host's own check: returns the url to keep, or null to refuse it (`bad_photo_url`). Default: any https url */
  cleanPhoto?: ((url: unknown) => string | null | undefined) | null
  /** the same for the recording (`bad_voice_url`) */
  cleanVoice?: ((url: unknown) => string | null | undefined) | null
}

/** Whether replies are on: a saved true or false wins, anything else is the app's default (off unless given) */
export declare function cardReplyEnabled(setting: unknown, options?: { appDefault?: boolean }): boolean
/** A note cleaned: line breaks kept, control characters out, trimmed. An empty one is null */
export declare function cardReplyCleanNote(raw: unknown, max?: number): CardReplyResult<string | null, 'note_not_text' | 'note_too_long'>
/** A card's UUID in lower case, or null for the whole experience */
export declare function cardReplyCleanCardId(raw: unknown): CardReplyResult<string | null, 'bad_card_id'>
/** The whole reply, `{ card_id, note, photo_url, voice_url }`. It needs a note, a photo or a recording */
export declare function cardReplyCleanPayload(body: unknown, options?: CardReplyPayloadOptions): CardReplyResult<CardReply>
/** The replies to one card, in the order given */
export declare function cardRepliesForCard<T extends { card_id?: string | null }>(replies: readonly (T | null | undefined)[] | null | undefined, cardId: string | null | undefined): T[]
