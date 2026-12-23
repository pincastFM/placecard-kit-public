<template>
  <section ref="root" class="tt-feed tt-fd" :aria-label="w.feedTitle" :data-state="state">
    <TtFeedHead :title="w.feedTitle">
      <template #state>
        <button v-if="feedCanPost(state, editor)" type="button" class="tt-fd-post" @click="compose(null, $event)">{{ w.post }}</button>
        <span v-else-if="state === 'away'" class="tt-fd-where">
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.8" /><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="1.8" /></svg>
          <span>{{ w.atStop }}</span>
        </span>
        <span v-else-if="body === 'locked'" class="tt-fd-where">
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 2.4" /><circle cx="12" cy="12" r="2.4" fill="currentColor" /></svg>
          <span>{{ place ? fill(w.collectAt, { place }) : w.holdersOnly }}</span>
        </span>
      </template>
    </TtFeedHead>
    <p v-if="countLine && body !== 'loading' && body !== 'failed'" class="tt-fd-count">{{ countLine }}</p>

    <p v-if="body === 'locked'" class="tt-fd-label">{{ w.holdersOnly }}</p>
    <div v-else-if="body === 'loading'" class="tt-fd-skel" aria-hidden="true"><i /><i /></div>
    <p v-else-if="body === 'failed'" class="tt-fd-label" role="status">
      {{ w.loadFailed }}<button type="button" class="tt-fd-link" @click="$emit('retry')">{{ w.retry }}</button>
    </p>
    <p v-else-if="body === 'empty'" class="tt-fd-label">{{ w.noPosts }}</p>
    <ul v-else class="tt-fd-list">
      <template v-for="g in groups" :key="g.key">
      <li v-if="g.label" class="tt-fd-label tt-fd-grp" :class="'is-' + g.key">{{ w[g.label] }}</li>
      <li v-for="it in g.items" :key="it.id" class="tt-fd-item" :class="{ 'is-mine': it.mine, 'is-fresh': g.key === 'fresh' }">
        <div class="tt-fd-ph">
          <span v-if="it.editor" class="tt-fd-editor">{{ w.editor }}</span>
          <span v-if="feedWho(it, w)" class="tt-fd-av" aria-hidden="true">{{ feedInitial(feedWho(it, w)) }}</span>
          <span v-if="feedWho(it, w)" class="tt-fd-who">{{ feedWho(it, w) }}</span>
          <time v-if="when(it)" class="tt-fd-when" :datetime="it.createdAt">{{ when(it) }}</time>
          <span v-if="feedMark(it) === 'demo'" class="tt-fd-tag">{{ w.demo }}</span>
          <TtModChip v-else-if="feedMark(it)" :moderation="feedMark(it)" :labels="reportLabels" />
          <span v-if="it.sample" class="tt-fd-tag">{{ w.sample }}</span>
        </div>
        <p v-if="itemAsk(it)" class="tt-fd-ask">{{ itemAsk(it) }}</p>
        <img v-if="it.photoUrl" class="tt-fd-photo" :src="it.photoUrl" :alt="fill(w.photoOf, { name: feedWho(it, w) || w.editor })" loading="lazy" decoding="async" />
        <div v-if="it.audioSrc" class="tt-fd-voice">
          <slot name="voice" :src="it.audioSrc" :item="it"><TtVoice :src="it.audioSrc" :labels="labels" @play="$emit('play', it)" /></slot>
        </div>
        <p v-if="it.text" class="tt-fd-text">{{ it.text }}</p>
        <div v-if="feedCanReact(it, state) || feedCanReply(it, state, editor) || feedCanReport(it, state, canReport)" class="tt-fd-row">
          <TtReaction v-if="feedCanReact(it, state)" :on="rx(it).own" :count="rx(it).count" :disabled="!!busyRx[it.id]" :labels="labels" @toggle="react(it)" />
          <span v-else-if="it.reactions && it.reactions.count > 0" class="tt-react tt-react-ro" aria-hidden="true"><span class="tt-react-n">{{ it.reactions.count }}</span></span>
          <span class="tt-fd-q">
            <button v-if="feedCanReply(it, state, editor)" type="button" class="tt-fd-link" @click="compose(it, $event)">{{ w.reply }}</button>
            <TtReport v-if="feedCanReport(it, state, canReport)" :kind="reportKind" :item-ref="it.id" :reasons="reportReasons" :reported="!!it.reported" :request="reportRequest" :labels="reportLabels" />
          </span>
        </div>
        <ul v-if="it.replies && it.replies.length" class="tt-fd-replies">
          <li v-for="r in it.replies" :key="r.id" class="tt-fd-reply">
            <div class="tt-fd-ph">
              <span v-if="r.editor" class="tt-fd-editor">{{ w.editor }}</span>
              <span v-if="feedWho(r, w)" class="tt-fd-who">{{ feedWho(r, w) }}</span>
              <time v-if="when(r)" class="tt-fd-when" :datetime="r.createdAt">{{ when(r) }}</time>
              <span v-if="feedMark(r) === 'demo'" class="tt-fd-tag">{{ w.demo }}</span>
              <TtModChip v-else-if="feedMark(r)" :moderation="feedMark(r)" :labels="reportLabels" />
            </div>
            <div v-if="r.audioSrc" class="tt-fd-voice">
              <slot name="voice" :src="r.audioSrc" :item="r"><TtVoice :src="r.audioSrc" :labels="labels" @play="$emit('play', r)" /></slot>
            </div>
            <p v-if="r.text" class="tt-fd-text">{{ r.text }}</p>
            <div v-if="feedCanReport(r, state, canReport)" class="tt-fd-row tt-fd-row-reply">
              <span class="tt-fd-q">
                <TtReport :kind="reportKind" :item-ref="r.id" :reasons="reportReasons" :reported="!!r.reported" :request="reportRequest" :labels="reportLabels" />
              </span>
            </div>
          </li>
        </ul>
      </li>
      </template>
    </ul>

    <TtComposer :open="!!composing" :reply="!!(composing && composing.parent)" :target="composing && composing.parent ? composing.parent.id : null" :kinds="kinds"
      :title="composeTitle" :name-field="nameField" :submit="submit" :on-record="onRecord"
      :focus-in="!!(composing && composing.keys)" :from="root" :labels="labels" @close="composing = null">
      <template #voice="{ src }"><slot name="voice" :src="src" :item="null"><TtVoice :src="src" :labels="labels" /></slot></template>
    </TtComposer>
  </section>
</template>

<script setup>
/**
 * One card's feed (TtFeed). A head with one state slot, a count line, the list: published posts newest first with
 * their replies, plus the viewer's own Pending and Declined ones. Viewer states (`viewer.state`): post (holds the
 * card at the place: Post, Reply), away (holds it elsewhere: reads, listens, reacts) and earn (does not hold it: how
 * to earn it, a real holder count, no list). The viewer's own post shows at once, marked Pending (Demo on a demo
 * walk, where nothing is sent), until a read carries it. An editor (`viewer.editor`, set by the server from the
 * signed-in session's role) reads the list whatever they hold, replies to any published post from anywhere, and posts
 * on any card from anywhere; the post or reply shows at once, published, and carries the EDITOR tag before its name
 * (the name typed, or EDITOR alone). Reacting and reporting stay the player's, on `viewer.state`. No fakes, no
 * "first", counts from recorded holders only. `since` (the host's last look) splits the list under New and Earlier
 * (feedGroups). `kinds` limits a new post's fields in TtComposer (a reply takes text and voice whatever they are). `question` is the
 * card's current question: an item whose own non-empty `question` differs from it shows that line above its media
 * and text, and a newly sent post carries `question` in its local item.
 *
 * The host's `request(op, args)` does every call: 'post' (the draft) and 'reply' ({ parentId, ...draft }) resolve
 * { id } (an editor's post or reply { id, editor: true }); 'react' ({ id }) resolves { id, on, count }; 'report'
 * (TtReport's args). A failed post rejects, and `refusal(e)` turns the error into the line the composer shows.
 * `canReport` draws Report, on someone else's published posts and replies, only when the host can send one; an
 * item's `reported` (the viewer's own report) draws it as already sent. Emits 'posted' ({ kind: 'post' | 'reply',
 * draft, editor }) after a send (editor: the server took it as an editor's, so a host counts it toward no goal),
 * 'retry' for a failed read, and 'play' as a voice post starts (a host pauses its narration). The voice slot
 * ({ src, item }) replaces the default player.
 */
import { computed, inject, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import TtModChip from './TtModChip.vue'
import TtReport from './TtReport.vue'
import TtFeedHead from './TtFeedHead.vue'
import TtComposer from './TtComposer.vue'
import TtReaction from './TtReaction.vue'
import TtVoice from './TtVoice.vue'
import {
  feedBody, feedCanPost, feedCanReact, feedCanReply, feedCanReport, feedCount, feedInitial, feedLocal, feedMark, feedMerge,
  feedGroups, feedReactFlip, feedViewer, feedWhen, feedWho, ttFeedWords, ttFill,
} from '../play/ttFeed.js'

const props = defineProps({
  title: { type: String, default: '' },
  items: { type: Array, default: () => [] },
  viewer: { type: Object, default: null },
  holders: { type: Number, default: 0 },
  // Where New starts (an ISO time): with it, the list draws in two groups, New (the viewer's own just-sent
  // posts and other holders' posts approved after it) and Earlier; null, or nothing new, one group with no label.
  since: { type: String, default: null },
  kinds: { type: Array, default: () => ['text', 'photo', 'voice'] },
  question: { type: String, default: '' },
  loading: { type: Boolean, default: false },
  failed: { type: Boolean, default: false },
  demo: { type: Boolean, default: false },
  request: { type: Function, default: null },
  refusal: { type: Function, default: null },
  nameField: { type: Boolean, default: true },
  onRecord: { type: Function, default: null },
  canReport: { type: Boolean, default: false },
  reportKind: { type: String, default: 'card_post' },
  reportReasons: { type: Array, default: () => ['offensive', 'spam', 'private', 'other'] },
  reportLabels: { type: Object, default: () => ({}) },
  labels: { type: Object, default: null },
})
const emit = defineEmits(['posted', 'retry', 'play'])
const w = computed(() => ttFeedWords(props.labels))
const fill = ttFill
const root = ref(null)

const state = computed(() => feedViewer(props.viewer && props.viewer.state))
const editor = computed(() => !!(props.viewer && props.viewer.editor === true))
const place = computed(() => (props.viewer && props.viewer.place) || '')
const curQuestion = computed(() => (typeof props.question === 'string' ? props.question.trim() : ''))
const itemAsk = (it) => {
  const q = it && typeof it.question === 'string' ? it.question.trim() : ''
  return q && q !== curQuestion.value ? q : ''
}
const local = reactive({ posts: [], replies: {} })
const list = computed(() => feedMerge(props.items, local))
const groups = computed(() => feedGroups(list.value, props.since))
const body = computed(() => feedBody({ state: state.value, editor: editor.value, loading: props.loading, failed: props.failed, items: list.value }))
const countLine = computed(() => feedCount({ holders: props.holders, items: props.items, state: state.value }, w.value))

// Times move once a minute.
const nowMs = ref(Date.now())
let tick = null
onMounted(() => { tick = setInterval(() => { nowMs.value = Date.now() }, 60000) })
onBeforeUnmount(() => clearInterval(tick))
const when = (it) => feedWhen(it.createdAt, nowMs.value, w.value)

// Reactions: the tap shows at once; the answer sets it; a failure puts it back. A new read is the truth again.
const rxOver = reactive({})
const busyRx = reactive({})
watch(() => props.items, () => { for (const k of Object.keys(rxOver)) delete rxOver[k] })
const rx = (it) => rxOver[it.id] || { own: !!(it.reactions && it.reactions.own), count: (it.reactions && it.reactions.count) || 0 }
async function react(it) {
  if (busyRx[it.id]) return
  const before = rx(it)
  rxOver[it.id] = feedReactFlip(before)
  if (props.demo || !props.request) return
  busyRx[it.id] = true
  try {
    const a = await props.request('react', { id: it.id })
    if (a && a.id != null) rxOver[it.id] = { own: !!a.on, count: Math.max(0, Number(a.count) || 0) }
  } catch (e) {
    rxOver[it.id] = before
  } finally {
    delete busyRx[it.id]
  }
}

// The composer: Post opens it for a post, Reply for a reply to that post. It takes focus only from the keyboard.
const composing = ref(null)
// Inside a TtFeedFold, closing the fold closes the composer; its draft stays for the next Post.
const foldOpen = inject('ttFoldOpen', null)
if (foldOpen) watch(foldOpen, (o) => { if (!o) composing.value = null })
function compose(parent, ev) {
  composing.value = { parent: parent || null, keys: !!(ev && ev.detail === 0) }
}
const composeTitle = computed(() => {
  const p = composing.value && composing.value.parent
  return p ? fill(w.value.replyTo, { name: feedWho(p, w.value) }) : (props.title || w.value.post)
})
async function submit(draft) {
  const parent = composing.value && composing.value.parent
  let id = null
  let ed = false
  if (!props.demo) {
    if (!props.request) return w.value.notSent
    try {
      const a = await props.request(parent ? 'reply' : 'post', parent ? { parentId: parent.id, ...draft } : draft)
      id = a && a.id != null ? a.id : null
      ed = !!(a && a.editor === true)
    } catch (e) {
      return (props.refusal && props.refusal(e)) || w.value.notSent
    }
  }
  const item = feedLocal(draft, {
    demo: props.demo,
    editor: ed,
    serverId: id,
    question: parent ? null : curQuestion.value,
  })
  if (parent) {
    const k = String(parent.id)
    local.replies[k] = [...(local.replies[k] || []), item]
  } else {
    local.posts.push(item)
  }
  emit('posted', { kind: parent ? 'reply' : 'post', draft, editor: ed })
  return true
}

const reportRequest = (op, args) => props.request('report', args)
defineExpose({ compose })
</script>
