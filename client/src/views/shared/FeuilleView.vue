<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeft, Download, Pencil } from 'lucide-vue-next'
import { emargementsApi, seancesApi } from '@/api'
import type { Emargement } from '@/api/types'
import CorrectionDialog from '@/components/CorrectionDialog.vue'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import StatePill from '@/components/ui/StatePill.vue'
import StatusLabel from '@/components/ui/StatusLabel.vue'
import { errorMessage, useAsync } from '@/composables/useAsync'
import { useNow } from '@/composables/useNow'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toasts'
import { formatDate, formatLongDate, formatTime } from '@/utils/dates'
import { fullName, sortableName, STATUT_EMARGEMENT } from '@/utils/labels'
import { staffState } from '@/utils/seanceState'

// Feuille d'une séance : statuts, signatures, corrections tracées et export PDF (US09, US13).
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toasts = useToastStore()
const now = useNow()
const id = String(route.params.id)

const feuille = useAsync(() => seancesApi.emargements(id, true))
const corrections = useAsync(() => emargementsApi.corrections(100, id))
const reload = () => Promise.all([feuille.run(), corrections.run()])
onMounted(reload)

const seance = computed(() => feuille.data.value?.seance)
const rows = computed(() =>
  [...(feuille.data.value?.emargements ?? [])].sort((a, b) =>
    sortableName(a.utilisateur).localeCompare(sortableName(b.utilisateur), 'fr'),
  ),
)
const canCorrect = computed(
  () => seance.value && (seance.value.statut === 'ouverte' || seance.value.statut === 'cloturee'),
)
const isOwnOpen = computed(
  () => seance.value?.statut === 'ouverte' && seance.value.formateur.id === auth.user?.id,
)

const editing = ref<Emargement | null>(null)
async function onCorrected() {
  editing.value = null
  toasts.success('Correction enregistrée.')
  await reload()
}

const downloading = ref(false)
async function downloadPdf() {
  downloading.value = true
  try {
    await seancesApi.telechargerFeuille(id)
  } catch (err) {
    toasts.error(errorMessage(err))
  } finally {
    downloading.value = false
  }
}
</script>

<template>
  <button type="button" class="back link" @click="router.back()">
    <ChevronLeft aria-hidden="true" /> Retour
  </button>

  <p v-if="feuille.error.value" class="notice notice-error">{{ feuille.error.value }}</p>

  <template v-if="seance">
    <header class="page-head">
      <div>
        <h1>Feuille d'émargement</h1>
        <p class="subject">
          <ModuleTag :module="seance.module" />
          <strong>{{ seance.module.intitule }}</strong>
          <span class="muted">
            {{ formatLongDate(seance.date).toLowerCase() }}, {{ seance.debut }} – {{ seance.fin }},
            groupe {{ seance.groupe.libelle }}, {{ fullName(seance.formateur) }}
          </span>
          <span class="room">{{ seance.salle }}</span>
        </p>
      </div>
      <div class="head-actions">
        <StatePill :state="staffState(seance, now)" />
        <RouterLink
          v-if="isOwnOpen"
          :to="`/formateur/seances/${seance.id}/cloture`"
          class="btn btn-primary"
        >
          Clôturer et signer…
        </RouterLink>
        <button
          v-if="seance.statut === 'cloturee'"
          type="button"
          class="btn btn-outline"
          :disabled="downloading"
          @click="downloadPdf"
        >
          <Download aria-hidden="true" /> Télécharger le PDF
        </button>
      </div>
    </header>

    <section class="card sheet">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Apprenant</th>
              <th>Statut</th>
              <th>Heure</th>
              <th>Signature</th>
              <th v-if="canCorrect"><span class="visually-hidden">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="e in rows" :key="e.utilisateur.id">
              <td>
                <strong>{{ sortableName(e.utilisateur) }}</strong>
              </td>
              <td>
                <StatusLabel :statut="e.statut" />
                <span v-if="e.corrige" class="corrected">corrigé</span>
              </td>
              <td class="tabular">{{ e.horodatage ? formatTime(e.horodatage) : '–' }}</td>
              <td><img v-if="e.signature" :src="e.signature" alt="" class="sig" /></td>
              <td v-if="canCorrect" class="num">
                <button v-if="e.id" type="button" class="link" @click="editing = e">
                  <Pencil class="icon" aria-hidden="true" /> Corriger…
                </button>
              </td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="5" class="muted">Aucun inscrit pour cette séance.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <footer v-if="feuille.data.value?.signatureFormateur" class="closing">
        <div>
          <span class="muted">Clôturée par {{ fullName(seance.formateur) }}</span>
          <strong v-if="seance.closeLe">
            le {{ formatDate(seance.closeLe) }} à {{ formatTime(seance.closeLe) }}
          </strong>
        </div>
        <img
          v-if="feuille.data.value.signatureFormateur.signature"
          :src="feuille.data.value.signatureFormateur.signature"
          alt="Signature de clôture"
          class="sig-big"
        />
      </footer>
    </section>

    <h2 class="section-title">Corrections</h2>
    <ul v-if="corrections.data.value?.length" class="card list">
      <li v-for="c in corrections.data.value" :key="c.id">
        <strong>{{ fullName(c.apprenant) }}</strong>
        <span>
          <strong
            >{{ STATUT_EMARGEMENT[c.ancienStatut] }} devenu
            {{ STATUT_EMARGEMENT[c.nouveauStatut].toLowerCase() }}</strong
          >. Motif : {{ c.motif }}
        </span>
        <span class="muted"
          >{{ fullName(c.auteur) }}, {{ formatDate(c.creeLe) }} à {{ formatTime(c.creeLe) }}</span
        >
      </li>
    </ul>
    <p v-else class="muted">Aucune correction sur cette feuille.</p>
  </template>

  <CorrectionDialog :emargement="editing" @close="editing = null" @done="onCorrected" />
</template>

<style scoped>
.back {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  margin-bottom: 1.25rem;
  text-decoration: none;
}

.page-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem 2rem;
  margin-bottom: 1.75rem;
}

.subject {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  margin-top: 0.75rem;
  font-size: 1.1rem;
}

.head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.sheet {
  overflow: hidden;
}

.sig {
  max-height: 34px;
}

.corrected {
  margin-left: 0.5rem;
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
  background: var(--c-accent-soft);
  font-size: 0.8rem;
  font-weight: 700;
}

.icon {
  display: inline;
  width: 1em;
  vertical-align: -0.1em;
}

.closing {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 1.25rem 1.5rem;
  border-top: 2px solid var(--c-ink);
}

.closing div {
  display: grid;
}

.sig-big {
  max-height: 60px;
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
