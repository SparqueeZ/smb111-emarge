<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeft, X } from 'lucide-vue-next'
import { seancesApi } from '@/api'
import SignaturePad from '@/components/SignaturePad.vue'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import StatusLabel from '@/components/ui/StatusLabel.vue'
import { errorMessage, useAsync } from '@/composables/useAsync'
import { useToastStore } from '@/stores/toasts'
import { formatLongDate, formatTime } from '@/utils/dates'
import { fullName } from '@/utils/labels'

// US08 / RG07 / RG08 : le formateur clôture et signe ; les non-signataires deviennent absents.
const route = useRoute()
const router = useRouter()
const toasts = useToastStore()
const id = String(route.params.id)

const feuille = useAsync(() => seancesApi.emargements(id, true))
onMounted(async () => {
  const data = await feuille.run()
  if (data?.seance.statut === 'cloturee') router.replace(`/seances/${id}/feuille`)
})

const seance = computed(() => feuille.data.value?.seance)
const rows = computed(() =>
  [...(feuille.data.value?.emargements ?? [])].sort((a, b) => {
    if (a.horodatage && b.horodatage) return Date.parse(a.horodatage) - Date.parse(b.horodatage)
    if (a.horodatage) return -1
    if (b.horodatage) return 1
    return a.utilisateur.nom.localeCompare(b.utilisateur.nom)
  }),
)
const signes = computed(() =>
  rows.value.filter((e) => e.statut === 'present' || e.statut === 'en_retard'),
)
const retards = computed(() => rows.value.filter((e) => e.statut === 'en_retard').length)
const absents = computed(() => rows.value.filter((e) => e.statut === 'en_attente').length)

const pad = ref<InstanceType<typeof SignaturePad>>()
const padEmpty = ref(true)
const submitting = ref(false)
const submitError = ref<string | null>(null)

async function cloturer() {
  if (!pad.value || padEmpty.value) return
  submitting.value = true
  submitError.value = null
  try {
    const result = await seancesApi.cloturer(id, pad.value.toPng())
    toasts.success(
      `Feuille clôturée et figée${result.absents ? `, ${result.absents} absent${result.absents > 1 ? 's' : ''}` : ''}.`,
    )
    await router.replace(`/seances/${id}/feuille`)
  } catch (err) {
    submitError.value = errorMessage(err)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <RouterLink :to="`/formateur/seances/${id}/projection`" class="back">
    <ChevronLeft aria-hidden="true" /> Revenir à la projection
  </RouterLink>
  <h1>Clôturer la feuille</h1>

  <p v-if="feuille.error.value" class="notice notice-error">{{ feuille.error.value }}</p>

  <template v-if="seance">
    <p class="subject">
      <ModuleTag :module="seance.module" />
      <strong>{{ seance.module.intitule }}</strong>
      <span class="muted">
        {{ formatLongDate(seance.date).toLowerCase() }},
        <strong class="ink">{{ seance.debut }} – {{ seance.fin }}</strong
        >, groupe {{ seance.groupe.libelle }}
      </span>
      <span class="room">{{ seance.salle }}</span>
    </p>

    <p v-if="seance.statut !== 'ouverte'" class="notice notice-warning">
      Cette séance n'est pas ouverte : rien à clôturer.
    </p>

    <div class="layout">
      <section class="card sheet">
        <header class="sheet-head">
          <h2>
            {{ signes.length }} signature{{ signes.length > 1 ? 's' : '' }} sur
            {{ seance.inscrits }}
          </h2>
          <p class="muted">
            <template v-if="retards">Dont {{ retards }} en retard. </template>
            <template v-if="absents">
              Les {{ absents }} inscrit{{ absents > 1 ? 's' : '' }} sans signature
              {{ absents > 1 ? 'seront marqués absents' : 'sera marqué absent' }}.
            </template>
            <template v-else>Tous les inscrits ont signé.</template>
          </p>
        </header>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Heure</th>
                <th>Apprenant</th>
                <th>Statut</th>
                <th>Signature</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="e in rows" :key="e.utilisateur.id">
                <td class="tabular">{{ e.horodatage ? formatTime(e.horodatage) : '–' }}</td>
                <td>
                  <strong>{{ fullName(e.utilisateur) }}</strong>
                </td>
                <td>
                  <span v-if="e.statut === 'en_attente'" class="will-absent"
                    ><X aria-hidden="true" /> Sera absent</span
                  >
                  <StatusLabel v-else :statut="e.statut" />
                </td>
                <td>
                  <img v-if="e.signature" :src="e.signature" alt="" class="sig" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <aside class="card card-pad sign">
        <h2>Votre signature</h2>
        <SignaturePad ref="pad" hint="" :height="200" class="pad" @change="padEmpty = $event" />
        <p class="muted">
          Une fois clôturée, la feuille est figée. Pour changer un statut ensuite, il faudra une
          correction avec motif, qui restera tracée.
        </p>
        <p v-if="submitError" class="notice notice-error">{{ submitError }}</p>
        <button
          type="button"
          class="btn btn-lg btn-block"
          :class="padEmpty ? 'btn-pending' : 'btn-primary'"
          :disabled="padEmpty || submitting || seance.statut !== 'ouverte'"
          @click="cloturer"
        >
          Clôturer et signer la feuille
        </button>
      </aside>
    </div>
  </template>
</template>

<style scoped>
.back {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  margin-bottom: 1.5rem;
  font-weight: 700;
  text-decoration: none;
}

.subject {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  margin: 0.75rem 0 1.75rem;
  font-size: 1.15rem;
}

.ink {
  color: var(--c-ink);
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 420px;
  align-items: start;
  gap: 2rem;
}

.sheet {
  overflow: hidden;
}

.sheet-head {
  padding: 1.5rem 1.5rem 1.1rem;
}

.sheet-head p {
  margin-top: 0.3rem;
}

.sig {
  max-height: 34px;
}

.will-absent {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--c-absent);
  font-weight: 700;
}

.will-absent svg {
  width: 1.1em;
}

.sign {
  display: grid;
  gap: 1.25rem;
}

.pad {
  padding: 0.75rem 1rem 0.5rem;
  border: 1.5px solid var(--c-border);
  background: var(--c-surface-muted);
  box-shadow: none;
}

@media (max-width: 1200px) {
  .layout {
    grid-template-columns: 1fr;
  }
}
</style>
