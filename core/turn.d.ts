// Types for core/turn.js: the card's turn (1.24.0), TtCard's own rules for any card shell. Does nothing without a window.

export type TtTurnSide = 'front' | 'back'
export interface TtTurnOptions {
  /** the card that turns: taps, keys and swipes are read on it, and it is what turns */
  el: HTMLElement
  /** the side shown at start, default 'front' */
  side?: TtTurnSide
  /** unset, prefers-reduced-motion */
  reduced?: () => boolean
  /** true: a tap in the shown back's body (.ttf-bk-body) is the reader's; 'all': anywhere on the shown back */
  readBack?: boolean | 'all' | (() => boolean | 'all')
  /** true: the person's turns wait (flip() and to() still turn) */
  hold?: boolean | (() => boolean)
  /** true: focus() runs once a turn by Enter or Space lands */
  keyFocus?: boolean | (() => boolean)
  /** the side shown now; default, el's data-side */
  show?: (side: TtTurnSide) => void
  /** lifted for the turn; default, class is-lifted on el */
  lift?: (on: boolean) => void
  /** a swipe is turning it; default, class is-drag on el */
  drag?: (on: boolean) => void
  /** the thumb's angle in degrees, null at rest; default, el's transform (ttTurnTransform) */
  angle?: (deg: number | null) => void
  /** reduced motion: the side fading out, null once it has; default, el's data-fading */
  fading?: (side: TtTurnSide | null) => void
  /** the side's element for the crossfade; default, el's first child (front) and second (back) */
  face?: (side: TtTurnSide) => Element | null
  /** inside the person's tap, key or swipe release, before the turn's first frame */
  turnstart?: (e: { to: TtTurnSide }) => void
  /** the person turned it (a v-model's update) */
  change?: (side: TtTurnSide) => void
  /** the person did something (also flip() and to()) */
  touch?: () => void
  /** a key the host takes first; return true to keep it */
  key?: (e: KeyboardEvent) => boolean | void
  /** once a turn by Enter or Space lands, with keyFocus */
  focus?: () => void
  /** the host's next render (Vue's nextTick); default, a microtask */
  tick?: (fn?: () => void) => Promise<unknown>
}
export interface TtTurn {
  /** turns it now unless a turn is under way; true is the person's (turnstart first). Returns whether it turned */
  flip(by?: unknown): boolean
  /** the host's side; a change mid-turn is followed once the turn lands */
  to(side: TtTurnSide | string): void
  side(): TtTurnSide
  /** true while it turns or follows a swipe */
  turning(): boolean
  /** removes its listeners */
  stop(): void
}
/** Listens on el and turns it by TtCard's rules */
export declare function ttTurn(o: TtTurnOptions): TtTurn
/** The turning card's transform at v degrees: rotateY(v) and the scale that narrows it toward the edge */
export declare function ttTurnTransform(v: number): string
