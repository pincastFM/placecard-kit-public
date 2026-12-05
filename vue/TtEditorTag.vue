<template>
  <span v-if="word" class="tt-mod-editor"><span>{{ word }}</span></span>
</template>

<script setup>
/**
 * 1.19.0: the EDITOR tag, a small filled pill beside an editor's name on a post (Treehopper's live pill is the
 * design: the text's own colour as its ground, Canvas as its ink, capitals). The host decides who is an editor, on
 * its server, and mounts the tag only on an editor's post; the kit never decides. `labels.editor` replaces the
 * word; an empty word renders nothing.
 */
import { computed } from 'vue'
import { ttModWords } from './moderation.js'

const props = defineProps({
  labels: { type: Object, default: () => ({}) },
})
const word = computed(() => ttModWords(props.labels).editor)
</script>
