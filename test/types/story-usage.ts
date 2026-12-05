// Compiled by `npm run typecheck`, never run: vue/useTtStory.js's types (1.18.0) the way a host uses them.
import { ref } from 'vue'
import { useTtStory, TT_STORY_MS, type TtStory } from '@pincast/placecard-kit/vue/useTtStory.js'
import { ttImgFocus } from '@pincast/placecard-kit/core'

const is = <T>(v: T): T => v
const card = ref({ story: 'https://example.org/a.mp3' as string | null })
const story: TtStory = useTtStory(() => card.value.story, { autoplay: true, card: ref({ turning: () => false }) })
is<boolean>(story.turnstart({ to: 'back' }))
is<boolean>(story.prime() && story.turn('front') && story.turn({ to: 'back' }))
is<number>(story.state.current + story.state.duration + TT_STORY_MS.lead)
is<boolean>(story.state.ready || story.state.playing || story.state.played || story.state.failed)
is<string | null>(story.state.src)
useTtStory({ src: 'https://example.org/b.mp3', duration: 42 })
is<string | null>(ttImgFocus('50% 30%'))
// @ts-expect-error a turn is to the front or the back
story.turn('left')
