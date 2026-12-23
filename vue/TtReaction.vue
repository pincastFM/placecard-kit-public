<template>
  <button type="button" class="tt-react" :class="{ 'is-on': on }" :aria-pressed="on ? 'true' : 'false'"
    :aria-label="aria" :disabled="disabled || null" @click="$emit('toggle')">
    <slot name="mark" :on="on">
      <svg class="tt-react-mark" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle v-if="on" cx="12" cy="12" r="9.2" class="tt-react-fill" />
        <circle v-else cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.8" />
        <circle cx="12" cy="12" :r="on ? 2.9 : 2.6" :class="on ? 'tt-react-dot-on' : 'tt-react-dot'" />
      </svg>
    </slot>
    <span v-if="count > 0" :key="count" class="tt-react-n" :class="{ 'tt-just-bump': bumped }" aria-hidden="true">{{ count }}</span>
  </button>
</template>

<script setup>
/**
 * The card feed's one reaction mark (usable from anywhere a holder reads the feed). One mark, no
 * palette; a second tap takes it back. Counts only, no names (the read sends { count, own }). The
 * default mark is a stop ring with a center dot, outline at rest, filled in act when on; a host
 * replaces it in the mark slot. Marks never reorder posts and are never totalled.
 */
import { computed, ref, watch } from 'vue'
import { ttFeedWords } from '../play/ttFeed.js'

const props = defineProps({
  on: { type: Boolean, default: false },
  count: { type: Number, default: 0 },
  disabled: { type: Boolean, default: false },
  labels: { type: Object, default: null },
})
defineEmits(['toggle'])
const w = computed(() => ttFeedWords(props.labels))
const aria = computed(() => (props.count > 0 ? `${w.value.react} ${props.count}` : w.value.react))
const bumped = ref(false)
watch(() => props.count, (n, o) => { bumped.value = n > (o || 0) })
</script>
