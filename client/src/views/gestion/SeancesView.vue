<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Download } from 'lucide-vue-next'
import { emargementsApi, exportsApi, referentielApi, seancesApi } from '@/api'
import type { Seance } from '@/api/types'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import StatePill from '@/components/ui/StatePill.vue'
import { errorMessage, useAsync } from '@/composables/useAsync'
import { useNow } from '@/composables/useNow'
import { useToastStore } from '@/stores/toasts'
import {
  addDays,
  demiJournee,
  formatDate,
  formatDayShort,
  formatTime,
  mondayOf,
  todayIso,
} from '@/utils/dates'
import { fullName, initialName, STATUT_EMARGEMENT } from '@/utils/labels'
import { staffState } from '@/utils/seanceState'

// UC-07 / US13 / US14 : séances filtrées, feuilles PDF après clôture, export CSV d'assiduité.
const router = useRouter()
const toasts = useToastStore()
const now = useNow()

const formations = useAsync(referentielApi.formations)
const groupes = useAsync(() => referentielApi.groupes())
const corrections = useAsync(() => emargementsApi.corrections(5))

const monday = mondayOf(todayIso())
const filters = reactive({ formationId: '', groupeId: '', du: monday, au: addDays(monday, 4) })

const seances = useAsync(() =>
  seancesApi.list({
    du: filters.du,
    au: filters.au,
    formationId: filters.formationId || undefined,
    groupeId: filters.groupeId || undefined,
  }),
)

onMounted(async () => {
  await Promise.all([formations.run(), groupes.run(), corrections.run()])
  filters.formationId = formations.data.value?.[0]?.id ?? ''
})
watch(
  filters,
  () => {
    if (filters.du && filters.au && filters.du <= filters.au) seances.run()
  },
  { deep: true },
)

const groupesFiltres = computed(() =>
  (groupes.data.value ?? []).filter(
    (g) => !filters.formationId || g.formation.id === filters.formationId,
  ),
)
watch(
  () => filters.formationId,
  () => {
    if (!groupesFiltres.value.some((g) => g.id === filters.groupeId)) filters.groupeId = ''
  },
)

// Les plus récentes en haut.
const rows = computed(() => [...(seances.data.value ?? [])].reverse())

const downloading = ref<string | null>(null)
async function pdf(s: Seance) {
  downloading.value = s.id
  try {
    await seancesApi.telechargerFeuille(s.id)
  } catch (err) {
    toasts.error(errorMessage(err))
  } finally {
    downloading.value = null
  }
}

async function csv() {
  try {
    await exportsApi.assiduiteCsv({
      du: filters.du,
      au: filters.au,
      formationId: filters.formationId || undefined,
      groupeId: filters.groupeId || undefined,
    })
  } catch (err) {
    toasts.error(errorMessage(err))
  }
}

const signesLabel = (s: Seance) =>
  s.statut === 'planifiee' || s.statut === 'annulee'
    ? `– / ${s.inscrits}`
    : `${s.signes} / ${s.inscrits}`
const feuilleLabel = (s: Seance) =>
  s.statut === 'planifiee' ? 'À venir' : s.statut === 'annulee' ? '—' : 'Après clôture'
</script>

<template>
  <header class="page-head">
    <div>
      <h1>Séances et feuilles</h1>
      <p class="muted sub">Une feuille se télécharge en PDF une fois la séance clôturée.</p>
    </div>
    <button type="button" class="btn btn-ghost" @click="csv">
      <Download aria-hidden="true" /> Exporter l'assiduité (CSV)
    </button>
  </header>

  <form class="filters" @submit.prevent>
    <label class="field">
      <span>Formation</span>
      <select v-model="filters.formationId" class="select">
        <option value="">Toutes</option>
        <option v-for="f in formations.data.value" :key="f.id" :value="f.id">
          {{ f.code }}, {{ f.intitule }}
        </option>
      </select>
    </label>
    <label class="field">
      <span>Groupe</span>
      <select v-model="filters.groupeId" class="select">
        <option value="">Tous</option>
        <option v-for="g in groupesFiltres" :key="g.id" :value="g.id">
          Groupe {{ g.libelle }}
        </option>
      </select>
    </label>
    <label class="field">
      <span>Du</span>
      <input v-model="filters.du" class="input" type="date" required />
    </label>
    <label class="field">
      <span>Au</span>
      <input v-model="filters.au" class="input" type="date" required :min="filters.du" />
    </label>
  </form>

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
            <th>Salle</th>
            <th class="num">Signés</th>
            <th>État</th>
            <th class="num">Feuille</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="s in rows"
            :key="s.id"
            class="is-clickable"
            :class="{ 'is-muted': s.statut === 'annulee' }"
            tabindex="0"
            @click="router.push(`/seances/${s.id}/feuille`)"
            @keydown.enter="router.push(`/seances/${s.id}/feuille`)"
          >
            <td>
              <strong>{{ formatDayShort(s.date) }}</strong>
              <div class="muted tabular">{{ s.debut }} – {{ s.fin }}</div>
            </td>
            <td class="module"><ModuleTag :module="s.module" /> {{ s.module.intitule }}</td>
            <td>{{ s.groupe.libelle }}</td>
            <td>{{ initialName(s.formateur) }}</td>
            <td>
              <span class="room">{{ s.salle }}</span>
            </td>
            <td class="num">
              <strong>{{ signesLabel(s) }}</strong>
            </td>
            <td><StatePill :state="staffState(s, now)" class="state" /></td>
            <td class="num">
              <button
                v-if="s.statut === 'cloturee'"
                type="button"
                class="btn btn-outline pdf"
                :disabled="downloading === s.id"
                @click.stop="pdf(s)"
              >
                <Download aria-hidden="true" /> PDF
              </button>
              <span v-else class="muted">{{ feuilleLabel(s) }}</span>
            </td>
          </tr>
          <tr v-if="seances.data.value && !rows.length">
            <td colspan="8" class="muted">Aucune séance sur la période.</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <header class="section-head">
    <h2 class="section-title">Dernières corrections</h2>
    <RouterLink to="/gestion/corrections" class="link">Toutes les corrections</RouterLink>
  </header>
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

.page-head,
.section-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
}

.section-head {
  align-items: baseline;
}

.sub {
  margin-top: 0.4rem;
  font-size: 1.15rem;
}

.filters {
  display: grid;
  grid-template-columns: minmax(220px, 1.4fr) minmax(160px, 1fr) 180px 180px;
  gap: 1rem;
  max-width: 1000px;
  margin: 1.75rem 0 1.5rem;
}

.state {
  background: none;
  padding-left: 0;
}

.pdf {
  min-height: 40px;
  padding: 0.35rem 0.85rem;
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
  .filters {
    grid-template-columns: 1fr 1fr;
  }

  .list li {
    grid-template-columns: 1fr;
    gap: 0.3rem;
  }
}
</style>
