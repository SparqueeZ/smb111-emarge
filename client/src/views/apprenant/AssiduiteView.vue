<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { emargementsApi } from '@/api'
import type { HistoriqueLigne, StatutEmargement } from '@/api/types'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import StatusLabel from '@/components/ui/StatusLabel.vue'
import { useAsync } from '@/composables/useAsync'
import { demiJournee, formatDayShort, formatLongDate, mondayOf, todayIso } from '@/utils/dates'

// US04 : historique personnel. Sert aussi au droit d'accès RGPD (D08).
const historique = useAsync(emargementsApi.historique)
onMounted(() => historique.run())

const lignes = computed(() => historique.data.value ?? [])
const STATS: { statut: StatutEmargement; label: string }[] = [
  { statut: 'present', label: 'Présent' },
  { statut: 'en_retard', label: 'En retard' },
  { statut: 'absent', label: 'Absent' },
  { statut: 'excuse', label: 'Excusé' },
]
const counted = computed(() => lignes.value.filter((l) => l.statut !== 'en_attente'))
const count = (s: StatutEmargement) => counted.value.filter((l) => l.statut === s).length
const since = computed(() => counted.value[counted.value.length - 1]?.seance.date)

const monday = mondayOf(todayIso())
const sections = computed(() => {
  const thisWeek = lignes.value.filter((l) => l.seance.date >= monday)
  const earlier = lignes.value.filter((l) => l.seance.date < monday)
  return [
    { title: 'Cette semaine', items: thisWeek },
    { title: 'Plus tôt', items: earlier },
  ].filter((s) => s.items.length)
})

const rowStatus = (l: HistoriqueLigne) =>
  l.statut === 'en_attente' && l.seance.statut === 'ouverte' ? 'À signer' : undefined
</script>

<template>
  <h1>Assiduité</h1>
  <p v-if="since" class="muted sub">
    {{ counted.length }} séance{{ counted.length > 1 ? 's' : '' }} depuis le
    {{ formatLongDate(since).toLowerCase() }}
  </p>

  <p v-if="historique.error.value" class="notice notice-error">{{ historique.error.value }}</p>

  <section v-if="counted.length" class="card summary">
    <div
      class="bar"
      role="img"
      :aria-label="`Répartition : ${STATS.map((s) => `${count(s.statut)} ${s.label}`).join(', ')}`"
    >
      <span
        v-for="s in STATS"
        v-show="count(s.statut)"
        :key="s.statut"
        :class="s.statut"
        :style="{ flexGrow: count(s.statut) }"
      ></span>
    </div>
    <dl class="legend">
      <div v-for="s in STATS" :key="s.statut">
        <dt><i :class="s.statut"></i>{{ s.label }}</dt>
        <dd class="tabular">{{ count(s.statut) }}</dd>
      </div>
    </dl>
  </section>

  <p v-else-if="historique.data.value" class="card card-pad muted">Aucune séance pour le moment.</p>

  <section v-for="section in sections" :key="section.title">
    <h2 class="section-title">{{ section.title }}</h2>
    <ul class="card rows">
      <li v-for="l in section.items" :key="l.id" class="row">
        <span class="when">
          <small>{{ formatDayShort(l.seance.date) }}</small>
          <strong>{{ demiJournee(l.seance.debut) }}</strong>
        </span>
        <span class="title"
          ><ModuleTag :module="l.seance.module" /> {{ l.seance.module.intitule }}</span
        >
        <StatusLabel :statut="l.statut" :label="rowStatus(l)" class="status" />
      </li>
    </ul>
  </section>
</template>

<style scoped>
h1 {
  font-size: 2rem;
}

.sub {
  margin-top: 0.25rem;
  font-size: 1.05rem;
}

.summary {
  margin-top: 1.5rem;
  padding: 1.5rem;
}

.bar {
  display: flex;
  gap: 4px;
  height: 22px;
}

.bar span {
  min-width: 18px;
  border-radius: 5px;
}

/* Pastilles de la barre et de la légende (pas les StatusLabel, qui portent les mêmes classes). */
:is(.bar span, .legend i).present {
  background: var(--c-present);
}

:is(.bar span, .legend i).en_retard {
  background: #c46b0c;
}

:is(.bar span, .legend i).absent {
  background: var(--c-absent);
}

:is(.bar span, .legend i).excuse {
  background: #8f949e;
}

.legend {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem 2rem;
  margin: 1.25rem 0 0;
}

.legend div {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}

.legend dt {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1.1rem;
}

.legend dt i {
  width: 14px;
  height: 14px;
  border-radius: 50%;
}

.legend dd {
  margin: 0;
  font-weight: 800;
  font-size: 1.4rem;
}

.rows {
  margin: 0;
  padding: 0;
  list-style: none;
  overflow: hidden;
}

.row {
  display: grid;
  grid-template-columns: 4.2rem 1fr auto;
  align-items: center;
  gap: 0.85rem;
  padding: 1rem 1.25rem;
}

.row + .row {
  border-top: 1px solid var(--c-border);
}

.when {
  display: grid;
  line-height: 1.15;
}

.when small {
  color: var(--c-muted);
  font-size: 0.95rem;
}

.title {
  font-weight: 700;
  font-size: 1.05rem;
  line-height: 1.3;
}

.status {
  font-size: 0.95rem;
}
</style>
