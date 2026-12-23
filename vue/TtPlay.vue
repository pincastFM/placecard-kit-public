<template>
  <section v-if="isClosed" ref="root" class="tt-feed tt-pl" :aria-label="play.ask" :data-type="play.type" :data-state="viewState">
    <template v-if="viewState === 'failed'">
      <p class="tt-pl-ask">{{ play.ask }}</p>
      <p class="tt-pl-note" role="status">
        {{ w.loadFailed }}<button type="button" class="tt-pl-retry" @click="$emit('retry')">{{ w.retry }}</button>
      </p>
    </template>

    <template v-else-if="viewState === 'loading'">
      <p class="tt-pl-ask">{{ play.ask }}</p>
      <div class="tt-pl-skel" aria-hidden="true"><i /><i /></div>
    </template>

    <template v-else-if="viewState === 'locked'">
      <p class="tt-pl-ask">{{ play.ask }}</p>
      <p class="tt-pl-note">{{ w.holdersOnly }}</p>
    </template>

    <template v-else-if="viewState === 'answered'">
      <p class="tt-pl-ask">{{ play.ask }}</p>
      <p v-if="play.type === 'challenge'" ref="result" class="tt-pl-done" tabindex="-1">{{ doneWord }}</p>
      <template v-else>
        <figure v-if="resolvedPhoto" class="tt-pl-fig">
          <img class="tt-pl-photo" :src="resolvedPhoto.url" :alt="resolvedPhoto.alt" loading="lazy" decoding="async" />
          <figcaption v-if="resolvedPhoto.credit" class="tt-pl-credit">{{ resolvedPhoto.credit }}</figcaption>
        </figure>
        <ul class="tt-pl-list">
          <li v-for="c in choices" :key="c.id" class="tt-pl-row" :class="rowClass(c.id)">
            <span class="tt-pl-ot">{{ c.text }}</span>
            <span v-if="isPicked(c.id) || isRight(c.id)" class="tt-pl-tags">
              <span v-if="isPicked(c.id)" class="tt-pl-tag">{{ w.yourChoice }}</span>
              <span v-if="isRight(c.id)" class="tt-pl-tag is-right">{{ w.rightAnswer }}</span>
            </span>
          </li>
        </ul>
        <p v-if="hasVerdict" ref="result" class="tt-pl-verdict" tabindex="-1" :class="storedAnswer.correct ? 'is-right' : 'is-wrong'">
          {{ storedAnswer.correct ? w.right : w.notQuite }}
        </p>
        <p v-if="storedAnswer.explain" class="tt-pl-explain">{{ storedAnswer.explain }}</p>
      </template>
    </template>

    <template v-else-if="play.type === 'challenge'">
      <p class="tt-pl-ask">{{ play.ask }}</p>
      <button type="button" class="tt-pl-send" :disabled="busy || null" :aria-busy="busy ? 'true' : null" @click="send">
        {{ busy ? w.sending : doneWord }}
      </button>
      <p v-if="err" class="tt-pl-err" role="status">{{ err }}</p>
    </template>

    <form v-else class="tt-pl-form" @submit.prevent="send">
      <fieldset class="tt-pl-set" :disabled="busy || null">
        <legend class="tt-pl-ask">{{ play.ask }}</legend>
        <figure v-if="resolvedPhoto" class="tt-pl-fig">
          <img class="tt-pl-photo" :src="resolvedPhoto.url" :alt="resolvedPhoto.alt" loading="lazy" decoding="async" />
          <figcaption v-if="resolvedPhoto.credit" class="tt-pl-credit">{{ resolvedPhoto.credit }}</figcaption>
        </figure>
        <div class="tt-pl-opts">
          <label v-for="c in choices" :key="c.id" class="tt-pl-opt" :class="{ 'is-picked': picked === c.id }">
            <input v-model="picked" class="tt-pl-radio" type="radio" :name="groupName" :value="c.id" />
            <span class="tt-pl-ot">{{ c.text }}</span>
          </label>
        </div>
      </fieldset>
      <button type="submit" class="tt-pl-send" :disabled="!picked || busy || null" :aria-busy="busy ? 'true' : null">
        {{ busy ? w.sending : w.answer }}
      </button>
      <p v-if="err" class="tt-pl-err" role="status">{{ err }}</p>
    </form>
  </section>
</template>

<script setup>
/**
 * One closed play (quiz, truefalse, photoq, challenge) on a card's back.
 *
 * Takes the public half of a play (`play`, from cardPlayPublic) and the viewer's state (`state`: `{ held, answer }`
 * or null while unknown). A post play, null or an unknown type draws nothing. Never grades and never holds the right
 * answer before one is stored. First answer counts and stays: tapping a choice only selects it; only Answer (or Done
 * on a challenge) calls `request('play.answer', { play: play.id, choice })`, once while in flight, and draws the
 * stored answer the host resolves even when its choice differs from what was sent. A changed `play.id` resets the
 * part and ignores any late response for the old id.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { cardPlayIsClosed } from '../play/cardPlay.js'
import { ttPlayWords } from '../play/ttPlay.js'

const props = defineProps({
  play: { type: Object, default: null },
  state: { type: Object, default: null },
  photo: { type: Object, default: null },
  loading: { type: Boolean, default: false },
  failed: { type: Boolean, default: false },
  request: { type: Function, default: null },
  refusal: { type: Function, default: null },
  labels: { type: Object, default: null },
})
const emit = defineEmits(['answered', 'retry'])

const w = computed(() => ttPlayWords(props.labels))
const isClosed = computed(() => cardPlayIsClosed(props.play))
const choices = computed(() => (Array.isArray(props.play && props.play.choices) ? props.play.choices : []))
const doneWord = computed(() => {
  const d = props.play && typeof props.play.done === 'string' ? props.play.done.trim() : ''
  return d || w.value.done
})
const groupName = computed(() => 'play-' + (props.play && props.play.id != null ? String(props.play.id) : 'choice'))

const resolvedPhoto = computed(() => {
  if (!props.play || props.play.type !== 'photoq') return null
  const own = props.play.photo
  if (own && typeof own === 'object' && typeof own.url === 'string' && own.url.trim()) {
    return { url: own.url.trim(), alt: typeof own.alt === 'string' ? own.alt : '', credit: typeof own.credit === 'string' ? own.credit : '' }
  }
  const fb = props.photo
  if (fb && typeof fb === 'object' && typeof fb.url === 'string' && fb.url.trim()) {
    return { url: fb.url.trim(), alt: typeof fb.alt === 'string' ? fb.alt : '', credit: typeof fb.credit === 'string' ? fb.credit : '' }
  }
  return null
})

const root = ref(null)
const result = ref(null)
const picked = ref('')
const busy = ref(false)
const err = ref('')
const localAnswer = ref(null)
let seq = 0

const playKey = computed(() => (props.play && props.play.id != null ? String(props.play.id) : ''))
watch(playKey, () => {
  seq += 1
  picked.value = ''
  busy.value = false
  err.value = ''
  localAnswer.value = null
})

const storedAnswer = computed(() => {
  if (localAnswer.value) return localAnswer.value
  const a = props.state && props.state.answer
  if (!a || typeof a !== 'object' || typeof a.choice !== 'string' || !a.choice) return null
  return {
    choice: a.choice,
    correct: typeof a.correct === 'boolean' ? a.correct : null,
    answer: typeof a.answer === 'string' && a.answer ? a.answer : null,
    explain: typeof a.explain === 'string' && a.explain.trim() ? a.explain.trim() : null,
  }
})

const hasAnswer = computed(() => Boolean(storedAnswer.value && typeof storedAnswer.value.answer === 'string' && storedAnswer.value.answer.length > 0))
const hasVerdict = computed(() => Boolean(hasAnswer.value && typeof storedAnswer.value.correct === 'boolean'))

const viewState = computed(() => {
  if (!isClosed.value) return 'none'
  if (props.failed && !props.state) return 'failed'
  if ((props.loading && !props.state) || !props.state) return 'loading'
  if (props.state.held !== true) return 'locked'
  if (storedAnswer.value) return 'answered'
  return 'form'
})

const isPicked = (id) => Boolean(storedAnswer.value && storedAnswer.value.choice === id)
const isRight = (id) => Boolean(hasAnswer.value && storedAnswer.value.answer === id)
const rowClass = (id) => ({
  'is-picked': isPicked(id),
  'is-right': isRight(id),
  'is-wrong': Boolean(hasVerdict.value && isPicked(id) && storedAnswer.value.correct === false),
})

async function send() {
  if (busy.value || !isClosed.value) return
  if (!props.state || props.state.held !== true || storedAnswer.value) return
  const isChallenge = props.play.type === 'challenge'
  const choice = isChallenge ? 'done' : picked.value
  if (!choice) return
  if (!props.request) {
    err.value = w.value.notSent
    return
  }
  const mySeq = seq
  const myId = props.play.id
  // The form leaves with the answer: a keyboard's or a screen reader's place moves to the result, not to the page's top
  const inside = Boolean(root.value && root.value.contains(document.activeElement))
  busy.value = true
  err.value = ''
  try {
    const res = await props.request('play.answer', { play: myId, choice })
    if (mySeq !== seq) return
    if (!res || typeof res !== 'object' || typeof res.choice !== 'string' || !res.choice) {
      busy.value = false
      err.value = w.value.notSent
      return
    }
    const stored = {
      choice: res.choice,
      correct: typeof res.correct === 'boolean' ? res.correct : null,
      answer: typeof res.answer === 'string' && res.answer ? res.answer : null,
      explain: typeof res.explain === 'string' && res.explain.trim() ? res.explain.trim() : null,
    }
    busy.value = false
    localAnswer.value = stored
    if (inside) nextTick(() => { if (mySeq === seq && result.value) result.value.focus({ preventScroll: true }) })
    emit('answered', stored)
  } catch (e) {
    if (mySeq !== seq) return
    busy.value = false
    err.value = (props.refusal && props.refusal(e)) || w.value.notSent
  }
}
</script>
