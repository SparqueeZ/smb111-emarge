<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Monitor, TriangleAlert } from 'lucide-vue-next'
import { seancesApi } from '@/api'
import type { Seance } from '@/api/types'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import StatePill from '@/components/ui/StatePill.vue'
import { errorMessage, useAsync } from '@/composables/useAsync'
import { useNow } from '@/composables/useNow'
import { usePolling } from '@/composables/usePolling'
import { useToastStore } from '@/stores/toasts'
import {
  addDays,
  formatDayShort,
  formatLongDate,
  formatTime,
  relativeDay,
  todayIso,
  toMinutes,
} from '@/utils/dates'
import { groupeLabel } from '@/utils/labels'
import { canOpenNow, staffState } from '@/utils/seanceState'

// US05 / US06 : la journée du formateur, ouverture de l'émargement en un clic.
const router = useRouter()
const toasts = useToastStore()
const now = useNow()
const today = computed(() => todayIso(now.value))

const seances = useAsync(() =>
  seancesApi.list({ du: addDays(today.value, -14), au: addDays(today.value, 7) }),
)
usePolling(() => seances.run(), 30_000)

const all = computed(() => (seances.data.value ?? []).filter((s) => s.statut !== 'annulee'))
const todays = computed(() => all.value.filter((s) => s.date === today.value))
const main = computed(
  () =>
    todays.value.find((s) => s.statut === 'ouverte' && now.value <= Date.parse(s.finAt)) ??
    todays.value.find((s) => now.value <= Date.parse(s.finAt)),
)
const others = computed(() => todays.value.filter((s) => s.id !== main.value?.id))

// À faire : feuilles restées ouvertes après la fin de la séance.
const nonCloturees = computed(() =>
  all.value.filter((s) => s.statut === 'ouverte' && now.value > Date.parse(s.finAt)),
)
const tomorrow = computed(() => {
  const next = all.value.find((s) => s.date > today.value)
  return next ? { date: next.date, seance: next } : null
})

const NOMBRES = ['Aucune', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six']
const summary = computed(() => {
  const n = todays.value.length
  const rooms = [...new Set(todays.value.map((s) => s.salle))]
  const count = `${NOMBRES[n] ?? n} séance${n > 1 ? 's' : ''} aujourd'hui`
  return rooms.length ? `${count}, en salle ${rooms.join(' et ')}.` : `${count}.`
})

function headLabel(s: Seance) {
  if (s.statut === 'ouverte') return 'Émargement ouvert'
  return now.value < Date.parse(s.debutAt) ? 'Prochaine séance' : 'En cours'
}

const moment = (s: Seance) =>
  `${s.date === addDays(today.value, -1) ? 'hier' : formatDayShort(s.date)} ${
    toMinutes(s.debut) < 13 * 60 ? 'matin' : 'après-midi'
  }`

const opening = ref<string | null>(null)
async function open(s: Seance) {
  opening.value = s.id
  try {
    await seancesApi.ouvrir(s.id)
    await router.push(`/formateur/seances/${s.id}/projection`)
  } catch (err) {
    toasts.error(errorMessage(err))
  } finally {
    opening.value = null
  }
}
</script>

<template>
  <div class="layout">
    <div class="main-col">
      <h1>{{ formatLongDate(today) }}</h1>
      <p class="muted lead">Il est {{ formatTime(now) }}. {{ summary }}</p>

      <p v-if="seances.error.value" class="notice notice-error">{{ seances.error.value }}</p>

      <article v-if="main" class="card main-card" :style="{ '--module': main.module.couleur }">
        <header class="main-head">
          <ModuleTag :module="main.module" on-color />
          <h2>{{ main.module.intitule }}</h2>
          <span class="head-label">{{ headLabel(main) }}</span>
        </header>
        <div class="facts">
          <div>
            <span class="label">Horaires</span>
            <strong class="hours tabular">{{ main.debut }} – {{ main.fin }}</strong>
          </div>
          <div>
            <span class="label">Salle</span>
            <span class="room room-big">{{ main.salle }}</span>
          </div>
          <div>
            <span class="label">Groupe</span>
            <strong>{{ groupeLabel(main) }}</strong>
            <span class="muted">{{ main.inscrits }} inscrits</span>
          </div>
        </div>
        <footer class="action">
          <template v-if="main.statut === 'ouverte'">
            <RouterLink
              :to="`/formateur/seances/${main.id}/projection`"
              class="btn btn-primary btn-lg"
            >
              <Monitor aria-hidden="true" /> Reprendre la projection
            </RouterLink>
            <RouterLink :to="`/formateur/seances/${main.id}/cloture`" class="btn btn-outline">
              Clôturer et signer…
            </RouterLink>
            <p class="muted">
              {{ main.signes }} signature{{ main.signes > 1 ? 's' : '' }} sur {{ main.inscrits }}.
            </p>
          </template>
          <template v-else-if="canOpenNow(main, now)">
            <button
              type="button"
              class="btn btn-primary btn-lg"
              :disabled="opening === main.id"
              @click="open(main)"
            >
              <Monitor aria-hidden="true" /> Ouvrir l'émargement
            </button>
            <p class="muted">
              Possible depuis {{ formatTime(main.ouvertureDes) }}. Le code s'affiche en plein écran,
              prêt à projeter.
            </p>
          </template>
          <template v-else>
            <button type="button" class="btn btn-lg btn-pending" disabled>
              Ouverture à {{ formatTime(main.ouvertureDes) }}
            </button>
            <p class="muted">Le bouton s'active 15 minutes avant le début de la séance.</p>
          </template>
        </footer>
      </article>

      <p v-else-if="seances.data.value" class="card card-pad muted empty">
        Plus de séance à venir aujourd'hui.
      </p>

      <article v-for="s in others" :key="s.id" class="card row">
        <strong class="row-hours tabular">{{ s.debut }} – {{ s.fin }}</strong>
        <div class="row-main">
          <p class="row-title"><ModuleTag :module="s.module" /> {{ s.module.intitule }}</p>
          <p class="muted">
            {{ groupeLabel(s) }} <span class="room">{{ s.salle }}</span>
          </p>
        </div>
        <div class="row-action">
          <button
            v-if="canOpenNow(s, now)"
            type="button"
            class="btn btn-primary"
            :disabled="opening === s.id"
            @click="open(s)"
          >
            Ouvrir l'émargement
          </button>
          <RouterLink
            v-else-if="s.statut === 'cloturee'"
            :to="`/seances/${s.id}/feuille`"
            class="btn btn-ghost"
          >
            Voir la feuille
          </RouterLink>
          <RouterLink
            v-else-if="s.statut === 'ouverte'"
            :to="`/formateur/seances/${s.id}/projection`"
            class="btn btn-ghost"
          >
            Projection
          </RouterLink>
          <span v-else class="btn btn-pending">{{ staffState(s, now).label }}</span>
        </div>
      </article>
    </div>

    <aside class="aside">
      <h2>À faire</h2>
      <article v-for="s in nonCloturees" :key="s.id" class="card todo">
        <p class="warn"><TriangleAlert aria-hidden="true" /> Feuille non clôturée</p>
        <p>
          <strong>{{ s.module.intitule }}</strong
          >, {{ moment(s) }}, groupe {{ s.groupe.libelle }}. {{ s.signes }} signatures sur
          {{ s.inscrits }}.
        </p>
        <RouterLink :to="`/formateur/seances/${s.id}/cloture`" class="btn btn-outline">
          Clôturer et signer…
        </RouterLink>
      </article>
      <p v-if="seances.data.value && !nonCloturees.length" class="card todo muted">
        Toutes vos feuilles sont clôturées.
      </p>

      <article v-if="tomorrow" class="card todo">
        <strong>{{ relativeDay(tomorrow.date, today) }}</strong>
        <p class="next">
          <strong class="tabular">{{ tomorrow.seance.debut }}</strong>
          <ModuleTag :module="tomorrow.seance.module" />
        </p>
        <strong>{{ tomorrow.seance.module.intitule }}</strong>
        <span class="muted">
          Groupe {{ tomorrow.seance.groupe.libelle }}, salle {{ tomorrow.seance.salle }}
        </span>
        <StatePill :state="staffState(tomorrow.seance, now)" class="todo-pill" />
      </article>
    </aside>
  </div>
</template>

<style scoped>
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 2.5rem;
  max-width: 1500px;
}

.lead {
  margin: 0.6rem 0 2rem;
  font-size: 1.2rem;
}

.main-card {
  overflow: hidden;
  margin-bottom: 1.25rem;
}

.main-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1.25rem 1.75rem;
  background: var(--module);
  color: #fff;
}

.main-head h2 {
  flex: 1;
  font-size: 1.6rem;
}

.head-label {
  font-weight: 700;
}

.facts {
  display: flex;
  flex-wrap: wrap;
  gap: 1.5rem 3rem;
  padding: 1.5rem 1.75rem;
  border-bottom: 1px solid var(--c-border);
}

.facts > div {
  display: grid;
  align-content: start;
  gap: 0.3rem;
}

.label {
  color: var(--c-muted);
}

.hours {
  font-size: 2.4rem;
  line-height: 1.1;
}

.room-big {
  padding: 0.2em 0.55em;
  font-size: 1.6rem;
}

.action {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem 1.75rem;
  padding: 1.5rem 1.75rem;
}

.action p {
  flex: 1;
  min-width: 240px;
}

.empty {
  margin-bottom: 1.25rem;
}

.row {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 2rem;
  margin-bottom: 1rem;
  padding: 1.25rem 1.75rem;
}

.row-hours {
  font-size: 1.5rem;
}

.row-title {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  font-weight: 700;
  font-size: 1.2rem;
}

.aside {
  display: grid;
  align-content: start;
  gap: 1rem;
}

.aside h2 {
  margin-top: 0.75rem;
  font-size: 1.5rem;
}

.todo {
  display: grid;
  gap: 0.6rem;
  padding: 1.4rem 1.5rem;
}

.todo .btn {
  justify-self: start;
}

.warn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--c-late);
  font-weight: 700;
}

.warn svg {
  width: 1.2rem;
}

.next {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.2rem;
}

.todo-pill {
  justify-self: start;
}

@media (max-width: 1200px) {
  .layout {
    grid-template-columns: 1fr;
  }
}
</style>
