// Types for core/print.js: the shared card's light and finger tilt, on faces that feel (data-feel). Does nothing
// without a window.

export declare const TT_PRINT_SKIP: string
/** 1.25.0: the key of the remembered motion answer, in this host's storage and in the site's cookie */
export declare const TT_MOTION_KEY: string
export type TtMotionAnswer = 'yes' | 'no'
export interface TtMotionStore {
  get(): TtMotionAnswer | null | Promise<TtMotionAnswer | null>
  set(a: TtMotionAnswer): void
  /** optional: write the held answer again (ttMotionMemory refreshes Safari's 7-day clock with it) */
  keep?(): void
}
/** 1.25.0: the default store: this host's storage and a cookie on the widest domain the browser accepts; the newer wins */
export declare const ttMotionMemory: {
  get(): TtMotionAnswer | null
  set(a: TtMotionAnswer): void
  keep(): void
  /** forgets it on this host and on the site, so the next page asks again */
  clear(): void
}
export interface TtPrintOptions {
  /** default 'phone' (true): the phone's tilt, else the finger. 1.24.0: 'finger', the finger only (no motion access
   *  asked, no deviceorientation); false, no light */
  light?: boolean | 'phone' | 'finger'
  /** default true; off under reduced motion */
  tilt?: boolean
  /** default <html> */
  root?: HTMLElement
  /** 1.25.0: where the walker's answer to iOS's motion question is kept. Default ttMotionMemory (this host and the
   *  site's cookie); false keeps nothing; or the host's own store, whose get may return a promise. A stored 'no' never
   *  asks again (the light follows the finger); a stored 'yes' listens from the start and asks only if no tilt comes. */
  memory?: false | TtMotionStore
  /** the holder a press leans, default '.tt-st-card' */
  card?: string
  /** controls and text left alone, default TT_PRINT_SKIP */
  skip?: string
}
/** Starts it; the function returned stops it and removes all it set */
export declare function ttPrint(o?: TtPrintOptions): () => void
