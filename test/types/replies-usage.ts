// Compiled by `npm run typecheck`, never run: the replies subpath's types the way an app calls them, through the
// package's own exports. Each `@ts-expect-error` marks a call the types must refuse.
import {
  CARD_REPLY_LIMITS, cardRepliesForCard, cardReplyCleanPayload, cardReplyEnabled,
  type CardReply, type CardReplyError,
} from '@pincast/placecard-kit/replies'

const is = <T>(v: T): T => v
is<boolean>(cardReplyEnabled(null, { appDefault: true }))
// @ts-expect-error the limits are read-only
CARD_REPLY_LIMITS.noteMax = 5
const r = cardReplyCleanPayload({ note: 'Hi' }, { cleanPhoto: () => null })
if (r.ok) is<CardReply>(r.value)
else is<CardReplyError>(r.code)
is<{ id: number; card_id: string }[]>(cardRepliesForCard([{ id: 1, card_id: 'a' }], 'a'))
