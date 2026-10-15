<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { referentielApi, seancesApi } from '@/api'
import type { Seance } from '@/api/types'
import WeekCalendar from '@/components/WeekCalendar.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import StatePill from '@/components/ui/StatePill.vue'
import { errorMessage, useAsync } from '@/composables/useAsync'
import { useNow } from '@/composables/useNow'
import { useToastStore } from '@/stores/toasts'
import { addDays, formatWeekRange, mondayOf, todayIso, toMinutes, workWeek } from '@/utils/dates'
import { initialName } from '@/utils/labels'
import { staffState } from '@/utils/seanceState'

// US12 : planification des séances (date, horaires, salle, formateur, groupe).
const router = useRouter()
const toasts = useToastStore()
const now = useNow()

const formations = useAsync(referentielApi.formations)
const groupes = useAsync(() => referentielApi.groupes())
const formateurs = useAsync(() => referentielApi.utilisateurs('formateur'))
const salles = useAsync(seancesApi.salles)

// --- Vue : par groupe ou par salle ---
const thisMonday = mondayOf(todayIso())
const monday = ref(thisMonday)
const days = computed(() => workWeek(monday.value))
const view = ref<{ kind: 'groupe' | 'salle'; id: string }>({ kind: 'groupe', id: '' })

const seances = useAsync(() =>
  seancesApi.list({
    du: monday.value,
    au: addDays(monday.value, 4),
    groupeId: view.value.kind === 'groupe' ? view.value.id || undefined : undefined,
    salle: view.value.kind === 'salle' ? view.value.id || undefined : undefined,
  }),
)
watch([monday, view], () => seances.run(), { deep: true })

onMounted(async () => {
  await Promise.all([formations.run(), groupes.run(), formateurs.run(), salles.run()])
  const first = groupes.data.value?.[0]
  if (first) view.value = { kind: 'groupe', id: first.id }
  resetForm()
})

const currentGroupe = computed(() => groupes.data.value?.find((g) => g.id === view.value.id))
const title = computed(() =>
  view.value.kind === 'groupe' && currentGroupe.value
    ? `${currentGroupe.value.formation.code}, groupe ${currentGroupe.value.libelle}`
    : `Salle ${view.value.id || '…'}`,
)
const items = computed(() => (seances.data.value ?? []).filter((s) => s.statut !== 'annulee'))

function selectSalleView() {
  view.value = { kind: 'salle', id: salles.data.value?.[0] ?? '' }
}

// --- Formulaire de planification ---
const form = reactive({
  id: null as string | null,
  moduleId: '',
  groupeId: '',
  formateurId: '',
  salle: '',
  date: todayIso(),
  debut: '09:00',
  fin: '12:30',
})
const saving = ref(false)
const formError = ref<string | null>(null)

const formGroupe = computed(() => groupes.data.value?.find((g) => g.id === form.groupeId))
const modules = computed(
  () => formations.data.value?.find((f) => f.id === formGroupe.value?.formation.id)?.modules ?? [],
)
watch(modules, (list) => {
  if (!list.some((m) => m.id === form.moduleId)) form.moduleId = list[0]?.id ?? ''
})

function resetForm(partial: Partial<typeof form> = {}) {
  const groupeId =
    view.value.kind === 'groupe' ? view.value.id : (groupes.data.value?.[0]?.id ?? '')
  const date = days.value.includes(todayIso()) ? todayIso() : monday.value
  Object.assign(form, {
    id: null,
    moduleId: '',
    groupeId,
    formateurId: formateurs.data.value?.[0]?.id ?? '',
    salle: view.value.kind === 'salle' ? view.value.id : '',
    date,
    debut: '09:00',
    fin: '12:30',
    ...partial,
  })
  // Premier module de la formation du groupe, si aucun n'est imposé.
  if (!form.moduleId) form.moduleId = modules.value[0]?.id ?? ''
  formError.value = null
}

const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
function onSlot(date: string, minutes: number) {
  const debut = Math.min(minutes, 22 * 60)
  resetForm({ date, debut: hhmm(debut), fin: hhmm(Math.min(debut + 210, 23 * 60 + 30)) })
}

function onSelect(s: Seance) {
  if (s.statut !== 'planifiee') {
    router.push(`/seances/${s.id}/feuille`)
    return
  }
  Object.assign(form, {
    id: s.id,
    moduleId: s.module.id,
    groupeId: s.groupe.id,
    formateurId: s.formateur.id,
    salle: s.salle,
    date: s.date,
    debut: s.debut,
    fin: s.fin,
  })
  formError.value = null
}

const draft = computed(() =>
  !form.id && form.date && form.debut && form.fin && toMinutes(form.fin) > toMinutes(form.debut)
    ? { date: form.date, debut: form.debut, fin: form.fin }
    : null,
)

async function save() {
  saving.value = true
  formError.value = null
  const input = {
    moduleId: form.moduleId,
    groupeId: form.groupeId,
    formateurId: form.formateurId,
    salle: form.salle.trim().toUpperCase(),
    date: form.date,
    debut: form.debut,
    fin: form.fin,
  }
  try {
    if (form.id) await seancesApi.update(form.id, input)
    else await seancesApi.create(input)
    toasts.success(form.id ? 'Séance modifiée.' : 'Séance planifiée.')
    resetForm()
    await Promise.all([seances.run(), salles.run()])
  } catch (err) {
    formError.value = errorMessage(err)
  } finally {
    saving.value = false
  }
}

const confirmCancel = ref(false)
async function annuler() {
  if (!form.id) return
  try {
    await seancesApi.annuler(form.id)
    toasts.success('Séance annulée.')
    confirmCancel.value = false
    resetForm()
    await seances.run()
  } catch (err) {
    formError.value = errorMessage(err)
    confirmCancel.value = false
  }
}
</script>

<template>
  <header class="page-head">
    <div>
      <h1>Planning</h1>
      <p class="muted sub">{{ title }}, semaine {{ formatWeekRange(monday) }}</p>
    </div>
    <div class="controls">
      <div class="segmented" role="tablist" aria-label="Affichage">
        <button
          v-for="g in groupes.data.value"
          :key="g.id"
          type="button"
          role="tab"
          :aria-selected="view.kind === 'groupe' && view.id === g.id"
          :class="{ active: view.kind === 'groupe' && view.id === g.id }"
          @click="view = { kind: 'groupe', id: g.id }"
        >
          Groupe {{ g.libelle }}
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="view.kind === 'salle'"
          :class="{ active: view.kind === 'salle' }"
          @click="selectSalleView"
        >
          Par salle
        </button>
      </div>
      <select
        v-if="view.kind === 'salle'"
        v-model="view.id"
        class="select salle-select"
        aria-label="Salle"
      >
        <option v-for="s in salles.data.value" :key="s" :value="s">{{ s }}</option>
      </select>
      <button
        type="button"
        class="btn btn-ghost btn-icon"
        aria-label="Semaine précédente"
        @click="monday = addDays(monday, -7)"
      >
        <ChevronLeft />
      </button>
      <button
        type="button"
        class="btn btn-ghost btn-icon"
        aria-label="Semaine suivante"
        @click="monday = addDays(monday, 7)"
      >
        <ChevronRight />
      </button>
    </div>
  </header>

  <p v-if="seances.error.value" class="notice notice-error">{{ seances.error.value }}</p>

  <div class="layout">
    <WeekCalendar
      :days="days"
      :items="items"
      :now="now"
      :draft="draft"
      selectable
      @slot="onSlot"
      @select="onSelect"
    >
      <template #block="{ item }">
        <span class="b-time"
          ><ModuleTag :module="item.module" on-color />
          <span>{{ item.debut }} – {{ item.fin }}</span></span
        >
        <strong class="b-title">{{ item.module.intitule }}</strong>
        <span class="b-sub">
          <template v-if="view.kind === 'salle'">Gr. {{ item.groupe.libelle }}, </template>
          {{ initialName(item.formateur) }} <span class="room room-light">{{ item.salle }}</span>
        </span>
        <StatePill
          v-if="item.statut !== 'planifiee' || item.id === form.id"
          class="b-state"
          :state="
            item.id === form.id
              ? { ...staffState(item, now), label: 'En modification' }
              : staffState(item, now)
          "
          on-color
        />
      </template>
      <template #draft>
        <strong class="tabular">{{ form.debut }} – {{ form.fin }}</strong>
        <strong>Nouvelle séance</strong>
        <span class="muted">en cours de saisie</span>
      </template>
    </WeekCalendar>

    <aside class="card form-card">
      <h2>{{ form.id ? 'Modifier la séance' : 'Planifier une séance' }}</h2>
      <form class="form-grid" @submit.prevent="save">
        <label class="field">
          <span>Groupe</span>
          <select v-model="form.groupeId" class="select" required>
            <option v-for="g in groupes.data.value" :key="g.id" :value="g.id">
              {{ g.formation.code }}, groupe {{ g.libelle }} ({{ g.actifs }} inscrits)
            </option>
          </select>
        </label>
        <label class="field">
          <span>Module</span>
          <select v-model="form.moduleId" class="select" required>
            <option v-for="m in modules" :key="m.id" :value="m.id">
              {{ m.code }}, {{ m.intitule }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>Date</span>
          <input v-model="form.date" class="input" type="date" required />
        </label>
        <div class="form-row">
          <label class="field">
            <span>Début</span>
            <input v-model="form.debut" class="input" type="time" step="300" required />
          </label>
          <label class="field">
            <span>Fin</span>
            <input v-model="form.fin" class="input" type="time" step="300" required />
          </label>
        </div>
        <div class="form-row">
          <label class="field">
            <span>Formateur</span>
            <select v-model="form.formateurId" class="select" required>
              <option v-for="f in formateurs.data.value" :key="f.id" :value="f.id">
                {{ f.prenom }} {{ f.nom }}
              </option>
            </select>
          </label>
          <label class="field">
            <span>Salle</span>
            <input
              v-model="form.salle"
              class="input"
              list="salles"
              required
              maxlength="20"
              placeholder="B204"
            />
            <datalist id="salles">
              <option v-for="s in salles.data.value" :key="s" :value="s"></option>
            </datalist>
          </label>
        </div>
        <p v-if="formGroupe" class="field-hint">
          Les {{ formGroupe.actifs }} apprenants du groupe verront la séance dans leur emploi du
          temps dès l'enregistrement.
        </p>
        <p v-if="formError" class="notice notice-error">{{ formError }}</p>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary btn-lg" :disabled="saving">
            Enregistrer
          </button>
          <button type="button" class="link" @click="resetForm()">
            {{ form.id ? 'Fermer' : 'Annuler' }}
          </button>
        </div>
        <button v-if="form.id" type="button" class="btn btn-danger" @click="confirmCancel = true">
          Annuler la séance…
        </button>
      </form>
    </aside>
  </div>

  <AppDialog :open="confirmCancel" title="Annuler la séance ?" @close="confirmCancel = false">
    <p class="muted">
      La séance passe à l'état « Annulée » et disparaît des emplois du temps. Elle n'est pas
      supprimée.
    </p>
    <div class="dialog-actions">
      <button type="button" class="btn btn-ghost" @click="confirmCancel = false">
        Garder la séance
      </button>
      <button type="button" class="btn btn-danger" @click="annuler">Annuler la séance</button>
    </div>
  </AppDialog>
</template>

<style scoped>
.page-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  margin-bottom: 1.75rem;
}

.sub {
  margin-top: 0.4rem;
  font-size: 1.15rem;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.segmented {
  display: flex;
  padding: 4px;
  border-radius: var(--radius-md);
  background: #e3e5e9;
}

.segmented button {
  padding: 0.55rem 1rem;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--c-muted);
  font-weight: 700;
}

.segmented button.active {
  background: var(--c-surface);
  color: var(--c-ink);
  box-shadow: var(--shadow-card);
}

.salle-select {
  width: auto;
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 420px;
  align-items: start;
  gap: 1.5rem;
}

.form-card {
  position: sticky;
  top: 1.5rem;
  padding: 1.5rem;
  border: 2px solid var(--c-ink);
}

.form-card h2 {
  margin-bottom: 1.25rem;
}

.form-actions {
  display: flex;
  align-items: center;
  gap: 1.5rem;
}

.b-time {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  font-weight: 800;
  font-size: 0.95rem;
}

.b-title {
  line-height: 1.2;
}

.b-sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  opacity: 0.92;
  font-size: 0.95rem;
}

.b-state {
  align-self: flex-start;
  margin-top: auto;
  white-space: normal;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 1.5rem;
}

@media (max-width: 1300px) {
  .layout {
    grid-template-columns: 1fr;
  }

  .form-card {
    position: static;
  }
}
</style>
