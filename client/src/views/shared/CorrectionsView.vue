<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { emargementsApi, seancesApi } from '@/api'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import StatePill from '@/components/ui/StatePill.vue'
import { useAsync } from '@/composables/useAsync'
import { useNow } from '@/composables/useNow'
import {
  addDays,
  demiJournee,
  formatDate,
  formatDayShort,
  formatTime,
  todayIso,
} from '@/utils/dates'
import { fullName, initialName, STATUT_EMARGEMENT } from '@/utils/labels'
import { staffState } from '@/utils/seanceState'

// US09 : point d'entrée des corrections. On choisit une feuille récente, on corrige depuis la feuille.
const router = useRouter()
const now = useNow()
const today = todayIso()

const corrections = useAsync(() => emargementsApi.corrections(50))
const seances = useAsync(() => seancesApi.list({ du: addDays(today, -14), au: today }))
onMounted(() => Promise.all([corrections.run(), seances.run()]))

// Feuilles corrigeables : ouvertes ou clôturées, les plus récentes d'abord.
const feuilles = computed(() =>
  (seances.data.value ?? [])
    .filter((s) => s.statut === 'ouverte' || s.statut === 'cloturee')
    .reverse(),
)
</script>

<template>
  <h1>Corrections</h1>
  <p class="muted lead">
    Un statut ne change qu'avec un motif. Chaque correction reste tracée et figure sur la feuille
    exportée.
  </p>

  <h2 class="section-title">Feuilles des deux dernières semaines</h2>
  <p v-if="seances.error.value" class="notice notice-error">{{ seances.error.value }}</p>
  <section class="card">
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Module</th>
            <th>Groupe</th>
            <th>Formateur</th>
            <th class="num">Signés</th>
            <th>État</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="s in feuilles"
            :key="s.id"
            class="is-clickable"
            tabindex="0"
            @click="router.push(`/seances/${s.id}/feuille`)"
            @keydown.enter="router.push(`/seances/${s.id}/feuille`)"
          >
            <td>
              <strong>{{ formatDayShort(s.date) }}</strong>
              <span class="muted">{{ demiJournee(s.debut) }}</span>
            </td>
            <td class="module"><ModuleTag :module="s.module" /> {{ s.module.intitule }}</td>
            <td>{{ s.groupe.libelle }}</td>
            <td>{{ initialName(s.formateur) }}</td>
            <td class="num">{{ s.signes }} / {{ s.inscrits }}</td>
            <td><StatePill :state="staffState(s, now)" /></td>
          </tr>
          <tr v-if="seances.data.value && !feuilles.length">
            <td colspan="6" class="muted">Aucune feuille sur la période.</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <h2 class="section-title">Dernières corrections</h2>
  <ul v-if="corrections.data.value?.length" class="card list">
    <li v-for="c in corrections.data.value" :key="c.id">
      <strong>{{ fullName(c.apprenant) }}</strong>
      <span>
        <strong
          >{{ STATUT_EMARGEMENT[c.ancienStatut] }} devenu
          {{ STATUT_EMARGEMENT[c.nouveauStatut].toLowerCase() }}</strong
        >, {{ c.seance.module.intitule }}, {{ formatDayShort(c.seance.date) }}
        {{ demiJournee(c.seance.debut) }}. Motif : {{ c.motif }}
      </span>
      <span class="muted"
        >{{ fullName(c.auteur) }}, {{ formatDate(c.creeLe) }} à {{ formatTime(c.creeLe) }}</span
      >
    </li>
  </ul>
  <p v-else-if="corrections.data.value" class="muted">Aucune correction pour le moment.</p>
</template>

<style scoped>
.table td {
  white-space: nowrap;
}

.table td.module {
  white-space: normal;
}

.lead {
  margin-top: 0.5rem;
  font-size: 1.15rem;
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.list li {
  display: grid;
  grid-template-columns: 200px 1fr auto;
  gap: 1.5rem;
  padding: 1.1rem 1.5rem;
}

.list li + li {
  border-top: 1px solid var(--c-border);
}

@media (max-width: 900px) {
  .list li {
    grid-template-columns: 1fr;
    gap: 0.3rem;
  }
}
</style>
