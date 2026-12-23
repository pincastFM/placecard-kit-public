<template>
  <Teleport to="body">
    <Transition name="tt-cmp">
      <div v-if="open" ref="sheet" class="tt-feed tt-cmp" :style="[roles, lift]" role="group" :aria-label="title"
        @keydown.esc.stop="close">
        <div class="tt-cmp-top">
          <p class="tt-cmp-title">{{ title }}</p>
          <button type="button" class="tt-cmp-x" @click="close">{{ w.close }}</button>
        </div>
        <textarea v-if="allow.text" ref="ta" v-model="d.text.value" class="tt-cmp-ta" rows="2" :maxlength="textMax"
          :placeholder="reply ? w.replyPh : w.textPh" :aria-label="reply ? w.replyPh : w.textPh" :readonly="busy || null" @input="grow" />
        <div v-if="(allow.photo && d.photo.value) || (allow.voice && d.voice.value)" class="tt-cmp-atts">
          <span v-if="allow.photo && d.photo.value" class="tt-cmp-att">
            <img :src="d.photo.value" alt="" width="64" height="48" />
            <button type="button" class="tt-cmp-rm" :aria-label="w.removePhoto" :disabled="busy || null" @click="d.photo.value = null">×</button>
          </span>
          <span v-if="allow.voice && d.voice.value" class="tt-cmp-att tt-cmp-att-voice">
            <slot name="voice" :src="d.voice.value"><TtVoice :src="d.voice.value" :labels="labels" /></slot>
            <button type="button" class="tt-cmp-rm" :aria-label="w.removeVoice" :disabled="busy || null" @click="d.voice.value = null">×</button>
          </span>
        </div>
        <input v-if="nameField" v-model="d.name.value" type="text" class="tt-cmp-name" maxlength="60"
          :placeholder="w.namePh" :aria-label="w.name" autocomplete="name" />
        <div class="tt-cmp-row">
          <label v-if="allow.photo && !d.photo.value" class="tt-cmp-btn">
            {{ w.photo }}<input type="file" accept="image/*" class="tt-cmp-file" :disabled="busy || null" @change="d.pickPhoto" />
          </label>
          <button v-if="allow.voice && d.voiceSupported && !d.voice.value" type="button" class="tt-cmp-btn"
            :class="{ 'is-rec': d.recording.value }" :disabled="busy || null" @click="d.toggleRecord">
            {{ d.recording.value ? fill(w.voiceStop, { s: d.recSecs.value }) : w.voice }}
          </button>
          <button type="button" class="tt-cmp-send" :disabled="!canSend || busy || null" :aria-busy="busy ? 'true' : null"
            @click="send">{{ busy ? w.sending : reply ? w.sendReply : w.send }}</button>
        </div>
        <p v-if="d.err.value" class="tt-cmp-err" role="status">{{ d.err.value }}</p>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
/**
 * The feed's composer (TtComposer): a sheet on the page body, sent with any allowed kind from text, a photo or a
 * voice note. Not a dialog: no scrim, no focus trap, and it never scrolls itself into view or takes focus on its own,
 * so narration and the page stay put. Focus moves in only when it was opened from the keyboard (`focusIn`). No
 * sign-in. A reply always takes text and voice (no photo, ignoring `kinds`). A kind not in `kinds` is not drawn, any
 * draft part made before `kinds` changed is dropped, and nothing disallowed is ever sent. `target` (the replied-to post's id)
 * keeps each reply's draft its own, apart from the post's. `submit(draft)` is the
 * host's send: it resolves true, or a refusal line, and the draft stays for another try on anything but true. `from`
 * is the element whose role tokens the sheet wears (it mounts on the body, outside the host's theme), and its
 * --tt-cmp-w, the sheet's width, when one is set. The keyboard lifts the sheet alone (visualViewport).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import TtVoice from './TtVoice.vue'
import { TT_FEED_TEXT_MAX, TT_FEED_VOICE_MAX, ttFeedWords, ttFill } from '../play/ttFeed.js'
import { useTtDraft } from './useTtDraft.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '' },
  reply: { type: Boolean, default: false },
  target: { type: [String, Number], default: null },
  kinds: { type: Array, default: () => ['text', 'photo', 'voice'] },
  nameField: { type: Boolean, default: true },
  voiceMax: { type: Number, default: TT_FEED_VOICE_MAX },
  textMax: { type: Number, default: TT_FEED_TEXT_MAX },
  submit: { type: Function, default: null },
  onRecord: { type: Function, default: null },
  focusIn: { type: Boolean, default: false },
  from: { type: Object, default: null },
  labels: { type: Object, default: null },
})
const emit = defineEmits(['close', 'sent'])
const w = computed(() => ttFeedWords(props.labels))
const fill = ttFill
const KINDS = ['text', 'photo', 'voice']
const cardKinds = computed(() => KINDS.filter((k) => Array.isArray(props.kinds) && props.kinds.includes(k)).join(' '))
const allow = computed(() => {
  if (props.reply) return { text: true, photo: false, voice: true }
  const list = cardKinds.value.split(' ')
  return {
    text: list.includes('text'),
    photo: list.includes('photo'),
    voice: list.includes('voice'),
  }
})
// One draft for the post and one for each replied-to post (`target`), so a half-typed reply never shows under another
// post; the name is the person's, and serves them all.
const name = ref('')
const drafts = new Map()
function draftOf(k) {
  if (!drafts.has(k)) {
    drafts.set(k, useTtDraft({ onRecord: () => props.onRecord && props.onRecord(), voiceMax: props.voiceMax, textMax: props.textMax, words: w.value, name }))
  }
  return drafts.get(k)
}
const stopAll = () => { for (const x of drafts.values()) x.stop() }
const key = computed(() => (props.reply ? `reply:${props.target == null ? '' : props.target}` : 'post'))
const d = computed(() => draftOf(key.value))
const busy = ref(false)
const sheet = ref(null)
const ta = ref(null)

// A part goes only when the card's own kinds change, and only from the post: a reply takes text and voice whatever they
// are. What is not allowed now is neither drawn nor sent (allow, canSend, send).
const post = draftOf('post')
watch(cardKinds, (now) => {
  const list = now.split(' ')
  if (!list.includes('text')) post.text.value = ''
  if (!list.includes('photo')) post.photo.value = null
  if (!list.includes('voice')) post.dropVoice()
})
// A photo still being cut when the kinds changed arrives after it: dropped too.
watch(post.photo, (v) => { if (v && !cardKinds.value.split(' ').includes('photo')) post.photo.value = null })
// Another sheet, or none: the mic is let go, and what it had goes to the draft it was recorded for.
watch(d, (now, was) => was.stop())

const canSend = computed(() => {
  const x = d.value
  if (x.recording.value || x.reading.value || x.cutting.value) return false
  const a = allow.value
  return Boolean(
    (a.text && x.text.value.trim())
    || (a.photo && x.photo.value)
    || (a.voice && x.voice.value),
  )
})

// The role tokens, plus --tt-cmp-w and --tt-cmp-x: the sheet's width and center, when the host sets them (feed.css).
const ROLES = ['--tt-ink', '--tt-ink-2', '--tt-paper', '--tt-rule', '--tt-bed', '--tt-act', '--tt-on-act', '--tt-metal', '--tt-on-metal', '--tt-font', '--tt-font-head', '--tt-font-num', '--tt-cmp-w', '--tt-cmp-x']
const roles = ref({})
function readRoles() {
  const el = props.from && (props.from.$el || props.from)
  if (!el || typeof getComputedStyle !== 'function') return
  const cs = getComputedStyle(el)
  const out = {}
  for (const k of ROLES) { const v = cs.getPropertyValue(k); if (v && v.trim()) out[k] = v.trim() }
  roles.value = out
}

const kb = ref(0)
const lift = computed(() => (kb.value > 0 ? { bottom: `${kb.value}px` } : null))
function onVv() {
  const vv = window.visualViewport
  if (!vv) return
  kb.value = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
}
function listen(on) {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null
  if (!vv) return
  if (on) { vv.addEventListener('resize', onVv); vv.addEventListener('scroll', onVv); onVv() }
  else { vv.removeEventListener('resize', onVv); vv.removeEventListener('scroll', onVv); kb.value = 0 }
}

watch(() => props.open, async (v) => {
  listen(v)
  if (!v) { stopAll(); return }
  readRoles()
  await nextTick()
  if (props.focusIn) {
    try {
      const target = ta.value || sheet.value?.querySelector('.tt-cmp-file') || sheet.value?.querySelector('.tt-cmp-row button:not([disabled])')
        || sheet.value?.querySelector('button')
      target?.focus({ preventScroll: true })
    } catch (e) { /* no focus */ }
  }
}, { immediate: true })
onBeforeUnmount(() => { listen(false); stopAll() })

// Esc closes it wherever the focus is; one pressed inside it is taken there and never gets this far.
function onDocKey(e) { if (e.key === 'Escape' && props.open && !e.defaultPrevented) close() }
onMounted(() => document.addEventListener('keydown', onDocKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onDocKey))

function grow() {
  const el = ta.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = Math.min(el.scrollHeight + 1, 140) + 'px'
}
function close() {
  if (busy.value) return
  d.value.stop()
  d.value.err.value = ''
  emit('close')
}
async function send() {
  if (!canSend.value || busy.value) return
  const a = allow.value
  const mine = d.value
  mine.stop()
  const raw = mine.snapshot()
  const draft = {
    text: a.text ? raw.text : null,
    photo: a.photo ? raw.photo : null,
    voice: a.voice ? raw.voice : null,
    name: raw.name,
  }
  if (!draft.text && !draft.photo && !draft.voice) return
  busy.value = true
  mine.err.value = ''
  let r = false
  try { r = props.submit ? await props.submit(draft) : true } catch (e) { r = w.value.notSent }
  busy.value = false
  if (r !== true) { mine.err.value = typeof r === 'string' && r ? r : w.value.notSent; return }
  mine.reset()
  emit('sent', draft)
  if (!props.open || d.value === mine) emit('close') // the host may have opened another reply meanwhile
}
defineExpose({ draft: d })
</script>
