<script setup lang="ts">
import { computed } from 'vue'
import { Check, CircleMinus, Clock, X } from 'lucide-vue-next'
import type { StatutEmargement } from '@/api/types'
import { STATUT_EMARGEMENT } from '@/utils/labels'

// Statut d'émargement avec icône et couleur : jamais la couleur seule (accessibilité).
const props = defineProps<{ statut: StatutEmargement; label?: string }>()

const icon = computed(
  () =>
    ({ present: Check, en_retard: Clock, absent: X, excuse: CircleMinus, en_attente: CircleMinus })[
      props.statut
    ],
)
</script>

<template>
  <span class="status" :class="statut">
    <component :is="icon" aria-hidden="true" />
    {{ label ?? STATUT_EMARGEMENT[statut] }}
  </span>
</template>

<style scoped>
.status {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-weight: 700;
  white-space: nowrap;
}

.status svg {
  width: 1.1em;
  height: 1.1em;
  flex: none;
}

.present {
  color: var(--c-present);
}

.en_retard {
  color: var(--c-late);
}

.absent {
  color: var(--c-absent);
}

.excuse,
.en_attente {
  color: var(--c-excused);
}
</style>
