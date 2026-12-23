// Compiled by `npm run typecheck`, never run: the play subpath's types and TtCoreCard.sources as an app imports them.
import type { TtCoreCard } from '@pincast/placecard-kit/core'
import {
  CONTRACT_VERSION,
  CARD_PLAY_TYPES,
  CARD_POST_PLAYS,
  CARD_CLOSED_PLAYS,
  CARD_PLAY_LIMITS,
  CARD_SOURCES_MAX,
  CARD_SOURCES_LIMITS,
  TT_FEED_LABELS,
  TT_PLAY_LABELS,
  TT_FOLD,
  cardHttpsUrl,
  cardSourcesClean,
  cardPlayClean,
  cardPlayStamp,
  cardPlayPublic,
  cardPlayKey,
  cardPlayGrade,
  cardPlayHasChoice,
  cardPlayIsPost,
  cardPlayIsClosed,
  ttFeedWords,
  ttPlayWords,
  feedViewer,
  feedLocal,
  mapPose,
  type CardPlay,
  type CardPlayKind,
  type CardPlayPublic,
  type CardSource,
  type CardPlayState,
  type TtPlayLabels,
} from '@pincast/placecard-kit/play'

const is = <T>(v: T): T => v
is<string>(CONTRACT_VERSION)
is<number>(CARD_SOURCES_MAX)
is<number>(CARD_SOURCES_LIMITS.title + CARD_PLAY_LIMITS.ask)
is<readonly string[]>(CARD_PLAY_TYPES)
is<readonly string[]>(CARD_POST_PLAYS)
is<readonly string[]>(CARD_CLOSED_PLAYS)
is<number>(TT_FOLD.sideMs)

// @ts-expect-error limits are read-only
CARD_SOURCES_LIMITS.max = 8
// @ts-expect-error labels are read-only
TT_PLAY_LABELS.answer = 'Go'
// @ts-expect-error feed labels are read-only
TT_FEED_LABELS.post = 'Send'

const url: string | null = cardHttpsUrl('https://example.org/doc')
void url

const cleanedSources = cardSourcesClean([{ title: 'Archive', url: 'https://example.org/doc' }])
if (cleanedSources.ok) {
  const first: CardSource | undefined = cleanedSources.value[0]
  void first
}

const cleanedPlay = cardPlayClean({
  type: 'quiz',
  ask: 'Which bridge?',
  choices: [{ id: 'a', text: 'First' }, { id: 'b', text: 'Second' }],
  answer: 'a',
})
if (cleanedPlay.ok && cleanedPlay.value) {
  const p: CardPlay = cleanedPlay.value
  const stamped = cardPlayStamp(p, null, () => 'play-1')
  const pub: CardPlayPublic | null = cardPlayPublic(stamped)
  const key = cardPlayKey(stamped)
  const graded = cardPlayGrade(key, 'a')
  is<boolean>(cardPlayHasChoice(pub, 'a'))
  is<boolean>(cardPlayIsPost(pub))
  is<boolean>(cardPlayIsClosed(pub))
  void graded
}

const kinds: CardPlayKind[] = ['text', 'photo', 'voice']
void kinds
// @ts-expect-error video is not a play kind
const badKind: CardPlayKind = 'video'
void badKind

const st: CardPlayState = { held: true, answer: { choice: 'a', correct: true, answer: 'a', explain: null } }
void st

const words: TtPlayLabels = ttPlayWords({ answer: 'Send' })
void words
is<string>(ttFeedWords().post)
is<'post' | 'away' | 'earn'>(feedViewer('post'))
is<number>(mapPose(0.5).card)
const local = feedLocal({ text: 'Note' }, { question: 'What changed?' })
is<string | null | undefined>(local.question)

const cardWithSources: TtCoreCard = {
  id: 'c1',
  title: 'Test card',
  sources: [{ title: 'City Archive', url: 'https://example.org/archive' }],
}
void cardWithSources
