// Types for the kit's play subpath (play/index.js): card sources, card plays, card feeds, fold motion and TtPlay words.
// Runs in Node with no build and no Vue.

export declare const CONTRACT_VERSION: string

// --- cardSources ---

export interface CardSource {
  title: string
  url: string
}

export interface CardSourceInput {
  title?: string | null
  url?: string | null
}

export interface CardSourcesLimits {
  readonly max: number
  readonly title: number
  readonly url: number
}

export type CardSourcesErrorCode =
  | 'bad_sources'
  | 'too_many_sources'
  | 'bad_source'
  | 'title_required'
  | 'title_not_text'
  | 'title_too_long'
  | 'bad_url'
  | 'duplicate_url'

export type CardSourcesCleanResult =
  | { ok: true; value: CardSource[] }
  | { ok: false; code: CardSourcesErrorCode; index: number | null }

export declare const CARD_SOURCES_MAX: 4
export declare const CARD_SOURCES_LIMITS: CardSourcesLimits
export declare function cardHttpsUrl(raw: unknown, max?: number): string | null
export declare function cardSourcesClean(raw: unknown): CardSourcesCleanResult

// --- cardPlay ---

export type CardPostPlayType = 'ask' | 'photo' | 'voice'
export type CardClosedPlayType = 'quiz' | 'truefalse' | 'photoq' | 'challenge'
export type CardGradedPlayType = 'quiz' | 'truefalse' | 'photoq'
export type CardPlayType = CardPostPlayType | CardClosedPlayType
export type CardPlayKind = 'text' | 'photo' | 'voice'

export interface CardPlayChoice {
  id: string
  text: string
}

export interface CardPlayPhoto {
  url: string
  credit: string | null
  alt: string | null
}

export interface CardPlayAsk {
  id: string | null
  rev: number | null
  type: 'ask'
  ask: string
  kinds: CardPlayKind[]
}

export interface CardPlayPhotoPost {
  id: string | null
  rev: number | null
  type: 'photo'
  ask: string
  kinds: ['photo'] | CardPlayKind[]
}

export interface CardPlayVoicePost {
  id: string | null
  rev: number | null
  type: 'voice'
  ask: string
  kinds: ['voice'] | CardPlayKind[]
}

export interface CardPlayQuiz {
  id: string | null
  rev: number | null
  type: 'quiz'
  ask: string
  choices: CardPlayChoice[]
  answer: string
  explain: string | null
}

export interface CardPlayTrueFalse {
  id: string | null
  rev: number | null
  type: 'truefalse'
  ask: string
  choices: CardPlayChoice[]
  answer: 'true' | 'false'
  explain: string | null
}

export interface CardPlayPhotoQ {
  id: string | null
  rev: number | null
  type: 'photoq'
  ask: string
  photo: CardPlayPhoto | null
  choices: CardPlayChoice[]
  answer: string
  explain: string | null
}

export interface CardPlayChallenge {
  id: string | null
  rev: number | null
  type: 'challenge'
  ask: string
  done: string | null
}

export type CardPlay =
  | CardPlayAsk
  | CardPlayPhotoPost
  | CardPlayVoicePost
  | CardPlayQuiz
  | CardPlayTrueFalse
  | CardPlayPhotoQ
  | CardPlayChallenge

export interface CardPlayQuizPublic {
  id: string | null
  rev: number | null
  type: 'quiz'
  ask: string
  choices: CardPlayChoice[]
}

export interface CardPlayTrueFalsePublic {
  id: string | null
  rev: number | null
  type: 'truefalse'
  ask: string
  choices: CardPlayChoice[]
}

export interface CardPlayPhotoQPublic {
  id: string | null
  rev: number | null
  type: 'photoq'
  ask: string
  photo: CardPlayPhoto | null
  choices: CardPlayChoice[]
}

export type CardPlayPublic =
  | CardPlayAsk
  | CardPlayPhotoPost
  | CardPlayVoicePost
  | CardPlayQuizPublic
  | CardPlayTrueFalsePublic
  | CardPlayPhotoQPublic
  | CardPlayChallenge

export interface CardPlayKey {
  play_id: string | null
  type: CardGradedPlayType
  answer: string
  explain: string | null
}

export interface CardPlayAnswer {
  choice: string
  correct: boolean | null
  answer: string | null
  explain: string | null
}

export interface CardPlayState {
  held: boolean
  answer: CardPlayAnswer | null
}

export interface CardPlayLimits {
  readonly ask: number
  readonly choice: number
  readonly choicesMin: number
  readonly choicesMax: number
  readonly done: number
  readonly explain: number
  readonly photoCredit: number
  readonly photoAlt: number
  readonly url: number
}

export type CardPlayCleanResult =
  | { ok: true; value: CardPlay | null }
  | { ok: false; code: string }

export type CardPlayGradeResult =
  | { ok: true; value: { correct: boolean; answer: string; explain: string | null } }
  | { ok: false; code: 'no_key' | 'bad_choice' }

export declare const CARD_PLAY_TYPES: readonly CardPlayType[]
export declare const CARD_POST_PLAYS: readonly CardPostPlayType[]
export declare const CARD_CLOSED_PLAYS: readonly CardClosedPlayType[]
export declare const CARD_PLAY_KINDS: readonly CardPlayKind[]
export declare const CARD_PLAY_LIMITS: CardPlayLimits

export declare function cardPlayClean(raw: unknown): CardPlayCleanResult
export declare function cardPlayStamp(next: CardPlay | null | undefined, prev: CardPlay | null | undefined, newId: () => string): CardPlay | null
export declare function cardPlayPublic(play: unknown): CardPlayPublic | null
export declare function cardPlayKey(play: unknown): CardPlayKey | null
export declare function cardPlayGrade(key: unknown, choice: unknown): CardPlayGradeResult
export declare function cardPlayHasChoice(publicPlay: unknown, choice: unknown): boolean
export declare function cardPlayIsPost(play: unknown): boolean
export declare function cardPlayIsClosed(play: unknown): boolean

// --- ttFeed ---

export interface TtFeedLabels {
  readonly cards: string
  readonly posts: string
  readonly count: string
  readonly toGo: string
  readonly entered: string
  readonly waiting: string
  readonly entrants: string
  readonly prize: string
  readonly anyStop: string
  readonly yourSet: string
  readonly goalAria: string
  readonly postsHead: string
  readonly cardsHead: string
  readonly drawingKey: string
  readonly prizeKey: string
  readonly entryKey: string
  readonly postsDrawing: string
  readonly cardsDrawing: string
  readonly pendingApproval: string
  readonly done: string
  readonly postsSeal: string
  readonly cardsSeal: string
  readonly feedTitle: string
  readonly post: string
  readonly atStop: string
  readonly collectAt: string
  readonly holdersOnly: string
  readonly noPosts: string
  readonly collectedBy: string
  readonly postsOne: string
  readonly postsMany: string
  readonly countSep: string
  readonly you: string
  readonly guest: string
  readonly sample: string
  readonly demo: string
  readonly reply: string
  readonly editor: string
  readonly loadFailed: string
  readonly retry: string
  readonly photoOf: string
  readonly react: string
  readonly play: string
  readonly pause: string
  readonly textPh: string
  readonly replyPh: string
  readonly replyTo: string
  readonly photo: string
  readonly removePhoto: string
  readonly voice: string
  readonly voiceStop: string
  readonly removeVoice: string
  readonly name: string
  readonly namePh: string
  readonly send: string
  readonly sendReply: string
  readonly sending: string
  readonly close: string
  readonly notSent: string
  readonly photoFailed: string
  readonly voiceFailed: string
  readonly micUnavailable: string
  readonly now: string
  readonly minAgo: string
  readonly hAgo: string
  readonly locale: string
  readonly more: string
  readonly newOne: string
  readonly newMany: string
  readonly repliesOne: string
  readonly repliesMany: string
  readonly stampsOne: string
  readonly stampsMany: string
  readonly approved: string
  readonly markSep: string
  readonly openPosts: string
  readonly fresh: string
  readonly earlier: string
  readonly updates: string
}

export type TtFeedViewerState = 'post' | 'away' | 'earn'
export type TtFeedBodyState = 'loading' | 'failed' | 'locked' | 'empty' | 'list'
export type TtGoalSegmentState = 'got' | 'pending' | 'next' | 'empty'

export interface TtGoalInput {
  key?: string
  label?: string
  have?: number
  of?: number
  pending?: number
  prize?: string | null
  where?: string
  entrants?: number
  plain?: boolean
  receipt?: { head?: string; rows?: { key: string; k: string; v: string }[] }
}

export interface TtGoalState {
  key: string
  label: string
  prize: string | null
  where: string
  entrants: number
  plain: boolean
  of: number
  have: number
  pending: number
  approved: number
  left: number
  done: boolean
  entered: boolean
  near: boolean
}

export interface TtGoalNote {
  kind: 'entered' | 'pending' | 'near' | 'where'
  text: string
}

export interface TtFeedPoint {
  lat?: number | string | null
  lng?: number | string | null
}

export interface TtFeedReactions {
  count: number
  own: boolean
}

export interface TtFeedItem {
  id: string | number
  serverId?: string | number | null
  local?: boolean
  mine?: boolean
  status?: string
  sample?: boolean
  editor?: boolean
  name?: string | null
  text?: string | null
  transcript?: string | null
  photoUrl?: string | null
  audioSrc?: string | null
  question?: string | null
  play_id?: string | null
  createdAt?: string | null
  approvedAt?: string | null
  reactions?: TtFeedReactions | null
  replies?: TtFeedItem[]
}

export interface TtFeedDraft {
  name?: string | null
  text?: string | null
  photo?: string | null
  voice?: string | null
}

export interface TtFeedLocalOptions {
  demo?: boolean
  editor?: boolean
  serverId?: string | number | null
  nowMs?: number
  question?: string | null
}

export interface TtFeedLocalStore {
  posts?: TtFeedItem[]
  replies?: Record<string, TtFeedItem[]>
}

export interface TtFeedGroup {
  key: 'all' | 'fresh' | 'earlier'
  label: 'fresh' | 'earlier' | null
  items: TtFeedItem[]
}

export interface TtUpdatesInput {
  posts?: number
  you?: {
    replies?: number
    reactions?: number
    approved?: number
  }
}

export interface TtUpdatesMark {
  posts: number
  replies: number
  reactions: number
  approved: number
  you: boolean
  any: boolean
}

export declare const TT_FEED_LABELS: TtFeedLabels
export declare function ttFeedWords(labels?: Partial<TtFeedLabels> | null): TtFeedLabels
export declare function ttFill(text: string | null | undefined, vars?: Record<string, unknown> | null): string
export declare const TT_ENTRANTS_FROM: number
export declare function goalState(g?: TtGoalInput | null): TtGoalState
export declare function goalSegments(s: TtGoalState): TtGoalSegmentState[]
export declare function goalValue(s: TtGoalState, w: TtFeedLabels): string
export declare function goalNote(s: TtGoalState, w: TtFeedLabels): TtGoalNote
export declare function goalEntrants(s: TtGoalState, w: TtFeedLabels): string
export declare function goalsAria(states: readonly TtGoalState[], w: TtFeedLabels): string
export declare function progressGoals(
  progress?: { cards?: { have?: number; of?: number }; posts?: { sent?: number; approved?: number; of?: number } } | null,
  w?: TtFeedLabels,
  opts?: { postsOf?: number; cardsPrize?: string | null; postsPrize?: string | null; cardsEntrants?: number; postsEntrants?: number },
): TtGoalInput[]
export declare function arcPath(c: number, r: number, a0: number, a1: number): string
export declare function sealGeometry(size: number, counts: readonly number[]): { c: number; rings: { r: number; sw: number; arcs: string[] }[]; center: number }
export declare function starPoints(c: number, rc: number): string
export declare function ttNumberWord(n: number): string
export declare function milestoneDue(before?: readonly TtGoalInput[] | null, after?: readonly TtGoalInput[] | null): string[]
export declare function milestoneReceipt(
  kind: string,
  goal: TtGoalInput | null | undefined,
  w: TtFeedLabels,
  prize?: string | null,
): { head: string; rows: { key: string; k: string; v: string }[]; seal: string; num: string }
export declare function fanLayout(n: number, wide?: boolean): { w: number; h: number; R: number; y: number; drop: number; angles: number[] }
export declare function scallopPath(cx: number, cy: number, r: number, n: number, amp: number): string

export declare const TT_FEED_RADIUS_M: number
export declare const TT_FEED_VOICE_MAX: number
export declare const TT_FEED_TEXT_MAX: number
export declare function feedViewer(state?: string | null): TtFeedViewerState
export declare function feedDistanceM(a?: TtFeedPoint | null, b?: TtFeedPoint | null): number
export declare function feedStateAt(serverState?: string | null, fix?: TtFeedPoint | null, point?: TtFeedPoint | null, radiusM?: number): TtFeedViewerState
export declare function feedBody(opts?: { state?: string | null; editor?: boolean; loading?: boolean; failed?: boolean; items?: readonly TtFeedItem[] | null }): TtFeedBodyState
export declare function feedCount(opts: { holders?: number; items?: readonly TtFeedItem[] | null; state?: string | null } | undefined, w: TtFeedLabels): string
export declare function feedWho(item: TtFeedItem | null | undefined, w: TtFeedLabels): string
export declare function feedInitial(name?: string | null): string
export declare function feedWhen(iso: string | null | undefined, nowMs: number | undefined, w: TtFeedLabels): string
export declare function feedMark(item?: TtFeedItem | null): 'pending' | 'declined' | 'demo' | null
export declare function feedCanReact(item: TtFeedItem | null | undefined, state?: string | null): boolean
export declare function feedCanPost(state?: string | null, editor?: boolean): boolean
export declare function feedCanReply(item: TtFeedItem | null | undefined, state?: string | null, editor?: boolean): boolean
export declare function feedCanReport(item: TtFeedItem | null | undefined, state?: string | null, hasReport?: boolean): boolean
export declare function feedLocal(draft?: TtFeedDraft | null, opts?: TtFeedLocalOptions): TtFeedItem
export declare function feedMerge(items?: readonly TtFeedItem[] | null, local?: TtFeedLocalStore | null): TtFeedItem[]
export declare function feedReactSet(items: readonly TtFeedItem[] | null | undefined, ans?: { id?: string | number | null; on?: boolean; count?: number } | null): TtFeedItem[]
export declare function feedReactFlip(reactions?: Partial<TtFeedReactions> | null): TtFeedReactions

export declare const TT_UPDATES_MAX: number
export declare function updatesMark(u?: TtUpdatesInput | null): TtUpdatesMark
export declare function updatesCount(n: number, w?: TtFeedLabels): string
export declare function updatesAria(u?: TtUpdatesInput | null, w?: TtFeedLabels): string
export declare function updatesCards(cards?: Record<string, TtUpdatesInput> | null): number
export declare function feedIsFresh(item?: TtFeedItem | null, since?: string | number | null): boolean
export declare function feedGroups(list?: readonly TtFeedItem[] | null, since?: string | number | null): TtFeedGroup[]

// --- ttFold ---

export interface TtFoldConfig {
  readonly sideMs: number
  readonly stripMs: number
  readonly reducedMs: number
  readonly cols: number
  readonly rows: number
  readonly sheetW: number
  readonly sheetWWide: number
  readonly sheetWMin: number
  readonly inset: number
  readonly shorter: number
  readonly margin: number
  readonly strip: number
  readonly pad: number
}

export interface TtFoldRect {
  left: number
  top: number
  width: number
  height: number
}

export declare const TT_FOLD: TtFoldConfig
export declare function clamp(x: number, a?: number, b?: number): number
export declare function seg(p: number, a: number, b: number): number
export declare function eio(t: number): number
export declare function eo(t: number): number
export declare function sm(x: number): number
export declare function flex(t: number, t1: number, o: number, S?: (t: number) => number): number
export declare function rad(d: number): number
export declare function mapPose(p: number): { card: number; a: number[]; flap: number }
export declare function stripPose(p: number, panels?: number): {
  lift: number
  body: number
  head: number
  strip: number
  paper: number
  pan: { angle: number; opacity: number; crease: number }[]
}
export declare function reducedPose(p: number): { card: number; fade: number; swap: number }
export declare function foldStep(p: number, to: number, dtMs: number, T: number): number
export declare function foldForm(vw: number, card?: TtFoldRect | null): { form: 'side' | 'strip'; W: number }
export declare function sideGeometry(card: TtFoldRect, W: number, clearTop?: number): { shift: number; sheet: TtFoldRect }
export declare function stripGeometry(card: TtFoldRect, vh: number, insetTop?: number): { strip: TtFoldRect; sheet: TtFoldRect; lift: number; clip: number }
export declare function foldDark(lam: number, steep: number): number

// --- ttPlay ---

export interface TtPlayLabels {
  readonly answer: string
  readonly sending: string
  readonly done: string
  readonly right: string
  readonly notQuite: string
  readonly yourChoice: string
  readonly rightAnswer: string
  readonly holdersOnly: string
  readonly loadFailed: string
  readonly retry: string
  readonly notSent: string
}

export declare const TT_PLAY_LABELS: TtPlayLabels
export declare function ttPlayWords(labels?: Partial<TtPlayLabels> | null): TtPlayLabels
