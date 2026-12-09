// Types for the kit's nav subpath (nav/navFollow.js). The map is any object with Mapbox GL's
// camera methods (GL 2 and 3 both work); the kit never imports mapbox-gl.

export type LngLatPair = [number, number]

/** One paint change on one of the map's own layers: [paint property, value] */
export type PaintChange = [string, unknown]

export interface NavDotLayer {
  id: string
  /** applied when following starts */
  hide: PaintChange[]
  /** applied on stop() */
  show: PaintChange[]
}

export interface NavTraceFrame {
  t: number
  want: number
  got: number
  x: number
  y: number
}

export interface NavFollowerOptions {
  /** the route being walked, as [lng, lat] pairs; null or fewer than two points means off route */
  getRoute?: () => LngLatPair[] | null | undefined
  /** the page's bottom sheets; the walker sits 62% down the map they leave visible */
  sheetSelector?: string | null
  /** false lets the person pan: the dot keeps moving, the camera stays put */
  isLocked?: () => boolean
  /** collects one entry per frame; default: window.__navTrace when ?navtrace=1 is on the URL */
  trace?: NavTraceFrame[] | null
  /** the HTML dot's inline CSS; default NYID's white dot in a #4287f5 ring */
  dotStyle?: string
  /** the map's own walker layers to hide while following; default user-location-dot and user-location-glow */
  dotLayers?: NavDotLayer[]
  /**
   * follow again on its own (1.21.0): called once while isLocked() is false, when nobody has touched the map
   * for relockMs and the walker has gone relockM since the last touch. Pass the page's Recenter. Unset: never.
   */
  onRelock?: () => void
  /** ms without a touch before onRelock; default 8000 */
  relockMs?: number
  /** metres walked since the last touch before onRelock; default 10 */
  relockM?: number
}

export interface NavFollower {
  /** call on every real GPS fix while navigating */
  update(fix: { lng: number; lat: number }): void
  /** hands the camera back; call before the page moves the camera itself, and on exit */
  stop(): void
  readonly active: boolean
  /** after the person panned: puts the camera back on the walker */
  recenter(): void
}

export function createNavFollower(map: any, opts?: NavFollowerOptions): NavFollower

export interface MoveHeadingOptions {
  /** metres of travel the answer is read over; default 15 */
  minM?: number
  /** oldest fix used, in ms; default 45000 */
  maxAgeMs?: number
  /** the fixes' path may be at most this many times the straight line; default 1.5 */
  straightness?: number
  /** fastest average pace that still counts as walking, m/s; default 3 */
  maxSpeed?: number
}

export interface MoveHeading {
  /** the walker's real direction (degrees, -180 to 180) over the last minM of travel, or null while they are not travelling */
  heading: number
  /** the older fix it was read from */
  from: LngLatPair
  /** the straight distance between the two fixes, in metres */
  meters: number
}

export interface MoveHeadingTracker {
  /** call on every real GPS fix with its time in ms (performance.now()) */
  push(fix: LngLatPair, t: number): MoveHeading | null
  reset(): void
  readonly size: number
}

/** a walker's real direction from recent GPS fixes, for a page that turns the map while the follower is stopped */
export function createMoveHeading(opts?: MoveHeadingOptions): MoveHeadingTracker

export interface ArriveCameraOptions {
  /** the move's length in ms; 1100 unset (ARRIVE_MS) */
  ms?: number
  /** true: the camera jumps (0 ms) */
  reduced?: boolean
  /** true: the camera stays held until release(); unset, released 150 ms after the move, and 1000 ms after at most */
  hold?: boolean
}

export interface ArriveCamera {
  /** gives the camera back; safe to call more than once */
  release(): void
  /** resolves once the hold is released, on any path */
  readonly done: Promise<void>
  readonly active: boolean
}

/** The move's length unset, 1100 ms */
export const ARRIVE_MS: number

/** Glides the stop to `at` (the map container's px) and holds the camera while it does (for 1.16.0) */
export function arriveCamera(map: any, lngLat: LngLatPair, at: { x: number; y: number }, opts?: ArriveCameraOptions): ArriveCamera

export const CONTRACT_VERSION: string
