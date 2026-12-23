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
/** 1.26.0: days a kept 'no' holds in ttMotionAccount before the walker is asked again (Andrew, 2026-12-20, H1214 C) */
export declare const TT_MOTION_NO_DAYS: number
/** 1.26.0: the store ttMotionAccount returns. get() resolves once the account answers, or after about 1.2 s */
export interface TtMotionAccountStore {
  get(): TtMotionAnswer | null | Promise<TtMotionAnswer | null>
  set(a: TtMotionAnswer): void
  keep(): void
  /** forgets it on this host, on the site and on the account */
  clear(): void
}
/** 1.26.0: the walker's motion answer kept on their account through a same-origin url (GET 200 { motion, at }, 204 for
 *  none kept or 401 signed out, PUT { motion, at }, DELETE) and on the site (ttMotionMemory), the newer winning. A 'no' lapses after
 *  TT_MOTION_NO_DAYS; a network failure, a timeout or a refusal leaves the site's answer. A host opts in with
 *  ttPrint({ memory: ttMotionAccount('/api/me/motion') }) */
export declare function ttMotionAccount(url: string): TtMotionAccountStore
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
   *  asks again (the light follows the finger); a stored 'yes' listens from the start and asks only if no tilt comes.
   *  1.26.0: ttMotionAccount(url) keeps it on the signed-in walker's account too. */
  memory?: false | TtMotionStore
  /** the holder a press leans, default '.tt-st-card' */
  card?: string
  /** 1.27.0: selector for the face root that takes the light and the press, a direct child of the holder (card); default '.ttf[data-feel]' */
  face?: string
  /** controls and text left alone, default TT_PRINT_SKIP */
  skip?: string
}
/** Starts it; the function returned stops it and removes all it set */
export declare function ttPrint(o?: TtPrintOptions): () => void
