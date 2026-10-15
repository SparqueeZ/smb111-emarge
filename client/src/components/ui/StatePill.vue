<script setup lang="ts">
import type { SeanceState } from '@/utils/seanceState'

// Pastille d'état d'une séance (bas des blocs de calendrier, listes).
defineProps<{ state: SeanceState; onColor?: boolean }>()
</script>

<template>
  <span class="pill state" :class="[state.tone, { 'on-color': onColor }]">
    <component :is="state.icon" aria-hidden="true" />
    {{ state.label }}
  </span>
</template>

<style scoped>
.state {
  white-space: nowrap;
  background: var(--c-surface-muted);
  color: var(--c-muted);
}

.state.done {
  color: var(--c-present);
}

.state.warn {
  color: var(--c-late);
}

.state.open {
  color: var(--c-ink);
}

.on-color {
  background: rgb(0 0 0 / 28%);
  color: #fff;
}

.on-color.done,
.on-color.open,
.on-color.late,
.on-color.absent {
  color: #fff;
}

.on-color.warn {
  background: var(--c-accent);
  color: var(--c-ink);
}
</style>
