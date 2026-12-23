<template>
  <div class="tt-fd-head">
    <h3 class="tt-fd-title">{{ title }}</h3>
    <div class="tt-fd-slot"><slot name="state" /></div>
  </div>
</template>

<script setup>
/**
 * The feed's head: the title and one state slot. The slot holds Post (filled, the section's one
 * filled control), the lock and the place label, or how to earn the card; the feed fills it.
 */
defineProps({ title: { type: String, default: '' } })
</script>
