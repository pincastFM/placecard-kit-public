// Types for core/emerge.js: the emergence's pure part (for 1.16.0). The component is vue/TtEmerge.vue; the camera move
// is nav's arriveCamera.

/** Each part's length in ms */
export declare const TT_EMERGE_MS: Readonly<{
  camera: number; gap: number; enter: number; leave: number; dotOut: number; dotOutDelay: number; dotIn: number;
  dotInDelay: number; fade: number; grow: number
}>
/** The bloom's and the filing back's easings, as CSS timing functions */
export declare const TT_EMERGE_EASE: Readonly<{ enter: string; leave: string }>
/** The disc the card grows out of, in px across, 30 */
export declare const TT_EMERGE_DISC: number
/** The viewport width from which the card stands centered with the stop to its left, 761 */
export declare const TT_EMERGE_WIDE: number

/** The card's box and the stop's point, viewport px */
export interface TtEmergeRect {
  left: number
  top: number
  width: number
  height: number
  /** where the camera puts the stop, and the card grows from */
  dotX: number
  dotY: number
  /** true from TT_EMERGE_WIDE up */
  desktop: boolean
}

export interface TtEmergeInsets {
  /** env(safe-area-inset-top), px */
  top?: number
  /** env(safe-area-inset-bottom), px */
  bottom?: number
  /** the page's top chrome below the safe top, px; 60 unset */
  chrome?: number
}

export interface TtPoint {
  x: number
  y: number
}

/** The card's box over the map and the stop's point, always 8:15 */
export declare function ttCardRect(vw: number, vh: number, insets?: TtEmergeInsets): TtEmergeRect
/** A point held to 40 px past the screen's edges, or null when it is missing or not a number */
export declare function ttEmergeOrigin(p: Partial<TtPoint> | null | undefined, vw: number, vh: number): TtPoint | null
/** The card's corner at rest: the host's, else 4.8 percent of its width */
export declare function ttEmergeRadius(rect: { width: number }, radius?: number | null): number
/** The transform and clip that make the card at rest a disc on p */
export declare function ttDiscFrom(
  rect: Pick<TtEmergeRect, 'left' | 'top' | 'width' | 'height'>,
  p: TtPoint,
  opts?: { size?: number; dy?: number },
): { transform: string; clipPath: string }
/** The bloom's ('enter') or the filing back's ('leave') keyframes; a plain fade with no point */
export declare function ttEmergeFrames(
  kind: 'enter' | 'leave',
  rect: Pick<TtEmergeRect, 'left' | 'top' | 'width' | 'height'>,
  p: TtPoint | null,
  opts?: { size?: number; dy?: number; radius?: number | null },
): Keyframe[]
/** The transform that puts the box over a smaller card's rect, for a grow to 'none'; null without sizes */
export declare function ttGrowFrom(
  from: { left: number; top: number; width: number; height: number },
  rect: Pick<TtEmergeRect, 'left' | 'top' | 'width' | 'height'>,
  opts?: { dy?: number },
): string | null
/** The wait before the bloom: the camera's move and the pause, or 0 with reduced motion */
export declare function ttEmergeDelay(reduced: unknown): number
