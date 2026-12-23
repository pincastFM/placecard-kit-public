<template>
  <span class="tt-voice">
    <button type="button" class="tt-voice-btn" :aria-label="playing ? w.pause : w.play" @click="toggle">
      <svg v-if="playing" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" /><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" /></svg>
      <svg v-else viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.2v13.6L19 12z" fill="currentColor" /></svg>
    </button>
    <span class="tt-voice-track" aria-hidden="true"><i :style="{ transform: `scaleX(${frac})` }" /></span>
    <span class="tt-voice-t">{{ clock }}</span>
  </span>
</template>

<script setup>
/**
 * The feed's own voice player (the voice slot's default in TtFeed and TtComposer): play or pause, a track, the time.
 * A host with its own player fills the slot instead. Emits 'play' as playback starts, so a host can pause narration.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ttFeedWords } from '../play/ttFeed.js'

const props = defineProps({ src: { type: String, required: true }, labels: { type: Object, default: null } })
const emit = defineEmits(['play'])
const w = computed(() => ttFeedWords(props.labels))
const playing = ref(false)
const cur = ref(0)
const dur = ref(0)
let a = null
let from = null
let starting = false // play() was called and has not answered: that element is about to sound
const fmt = (s) => { const n = Math.max(0, Math.floor(s || 0)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` }
const clock = computed(() => fmt(playing.value || cur.value ? cur.value : dur.value))
const frac = computed(() => (dur.value > 0 ? Math.min(1, cur.value / dur.value) : 0))
// A new `src` (a refreshed signed link) never cuts off a note that is playing or about to: the next play uses it.
function fresh() {
  if (!a || starting || playing.value || from === props.src) return
  a = null; cur.value = 0; dur.value = 0
}
function audio() {
  fresh()
  if (a) return a
  from = props.src
  const el = new Audio(from)
  a = el
  el.preload = 'metadata'
  const on = (k, f) => el.addEventListener(k, () => { if (a === el) f() }) // a replaced note says nothing more
  on('loadedmetadata', () => { if (Number.isFinite(el.duration)) dur.value = el.duration })
  on('timeupdate', () => { cur.value = el.currentTime })
  on('ended', () => { playing.value = false; cur.value = 0 })
  on('pause', () => { playing.value = false })
  return el
}
watch(() => props.src, fresh)
function toggle() {
  const el = audio()
  if (playing.value) { el.pause(); return }
  emit('play')
  starting = true
  el.play().then(() => { starting = false; playing.value = true }).catch(() => { starting = false; playing.value = false })
}
onBeforeUnmount(() => { try { a?.pause() } catch (e) { /* gone */ } a = null })
</script>
