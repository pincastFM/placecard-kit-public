// Types for vue/useTtStory.js (1.18.0): a card's story, one audio element played on the card's turn.
import type { MaybeRefOrGetter } from 'vue'

/** A story's clip: its URL, or the URL with its length in seconds (shown before the clip's own is known) */
export type TtStorySource = string | { src?: string | null; duration?: number | null } | null | undefined

export interface TtStoryOptions {
  /** false (default): a turn gets the clip ready and the host's Play starts it; true: the turn to the back starts it */
  autoplay?: boolean
  /** the back's landing to the first word, ms (950) */
  lead?: number
  /** a page back in view during the count-in: the voice starts this long after, ms (700) */
  back?: number
  /** a 10 ms vibrate when the story ends, where navigator.vibrate exists (true) */
  buzz?: boolean
  /** the TtCard's ref (anything with turning()): the voice never starts before the back has landed */
  card?: MaybeRefOrGetter<{ turning?: () => boolean } | null | undefined>
  /** the element's preload ('metadata') */
  preload?: '' | 'none' | 'metadata' | 'auto'
}

export interface TtStoryState {
  /** its length is known and it can start */
  readonly ready: boolean
  readonly playing: boolean
  /** seconds */
  readonly current: number
  /** seconds; the source's own until the clip's is known, else 0 */
  readonly duration: number
  /** it has run to its end */
  readonly played: boolean
  /** the clip did not load; a turn to the back or play() asks for it again */
  readonly failed: boolean
  /** the clip in the element, or null */
  readonly src: string | null
}

export interface TtStory {
  readonly state: TtStoryState
  /** The FIRST statement of the host's turnstart handler: makes the element and lets it play later (iOS), silent */
  prime(): boolean
  /** The turn: 'back' (this card's clip takes over; a failed one is asked for again; autoplay counts in), 'front'
   *  (the count-in called off, this card's story paused). TtCard's turnstart payload works too */
  turn(to: 'front' | 'back' | { to: 'front' | 'back' } | null | undefined): boolean
  /** prime() then turn(e): hand it to TtCard's turnstart */
  turnstart(e: { to: 'front' | 'back' } | null | undefined): boolean
  /** A Play button's, inside its tap */
  play(): boolean
  /** The person's pause: no count-in starts this story again */
  pause(): void
  toggle(): boolean
  /** To s seconds, within the clip */
  seek(s: number): void
  /** The host's, moving on: paused at its start */
  stop(): void
  /** Lets the element go (on unmount, when used in a component) */
  dispose(): void
}

/** The count-in, ms: TtCard's turn, the back's landing to the first word, a page back in view, a late turn's most */
export declare const TT_STORY_MS: Readonly<{ turn: 520; lead: 950; back: 700; grace: 100 }>
export declare function useTtStory(source: MaybeRefOrGetter<TtStorySource>, options?: TtStoryOptions): TtStory
