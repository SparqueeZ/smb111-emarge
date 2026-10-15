<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Check, ScanLine } from 'lucide-vue-next'
import { seancesApi } from '@/api'
import type { Seance } from '@/api/types'
import AppLogo from '@/components/ui/AppLogo.vue'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import { useAsync } from '@/composables/useAsync'
import { useNow } from '@/composables/useNow'
import { usePolling } from '@/composables/usePolling'
import { useAuthStore } from '@/stores/auth'
import {
  addDays,
  formatLongDate,
  formatTime,
  relativeDay,
  todayIso,
  toMinutes,
} from '@/utils/dates'
import { fullName, groupeLabel, initials } from '@/utils/labels'
import { canScan, learnerState } from '@/utils/seanceState'

// US02 : séances du jour de l'apprenant, uniquement ses groupes ; mise à jour régulière.
const auth = useAuthStore()
const router = useRouter()
const now = useNow()
const today = computed(() => todayIso(now.value))

const seances = useAsync(() => seancesApi.list({ du: today.value, au: addDays(today.value, 7) }))
usePolling(() => seances.run(), 15_000)

const todays = computed(() => (seances.data.value ?? []).filter((s) => s.date === today.value))

// Séance mise en avant : celle à signer, sinon celle en cours ou la prochaine, sinon la dernière.
const main = computed<Seance | undefined>(() => {
  const list = todays.value.filter((s) => s.statut !== 'annulee')
  const t = now.value
  return (
    list.find((s) => canScan(s, t)) ??
    list.find((s) => t <= Date.parse(s.finAt)) ??
    list[list.length - 1]
  )
})
const others = computed(() => todays.value.filter((s) => s.id !== main.value?.id))
const othersTitle = computed(() => {
  const first = others.value[0]
  if (!first) return ''
  if (main.value && toMinutes(first.debut) < toMinutes(main.value.debut)) return 'Plus tôt'
  return toMinutes(first.debut) >= 13 * 60 ? 'Cet après-midi' : 'Plus tard'
})

const nextDay = computed(() => {
  const future = (seances.data.value ?? []).filter((s) => s.date > today.value)
  const date = future[0]?.date
  return date ? { date, items: future.filter((s) => s.date === date) } : null
})

function mainLabel(s: Seance) {
  const t = now.value
  if (t < Date.parse(s.debutAt)) return 'À venir'
  if (t <= Date.parse(s.finAt)) return 'En cours'
  return 'Terminée'
}

const menuOpen = ref(false)
function logout() {
  auth.logout()
  router.push('/connexion')
}
</script>

<template>
  <header class="top">
    <AppLogo />
    <div class="me">
      <button
        type="button"
        class="avatar"
        :aria-expanded="menuOpen"
        aria-label="Mon compte"
        @click="menuOpen = !menuOpen"
      >
        {{ auth.user ? initials(auth.user) : '' }}
      </button>
      <div v-if="menuOpen && auth.user" class="menu">
        <strong>{{ fullName(auth.user) }}</strong>
        <button type="button" class="link" @click="logout">Se déconnecter</button>
      </div>
    </div>
  </header>

  <h1 class="date">{{ formatLongDate(today) }}</h1>
  <p v-if="main" class="muted group">{{ groupeLabel(main) }}</p>

  <p v-if="seances.error.value" class="notice notice-error">{{ seances.error.value }}</p>

  <article v-if="main" class="card main-card" :style="{ '--module': main.module.couleur }">
    <div class="main-head">
      <div class="main-head-row">
        <span class="state">{{ mainLabel(main) }}</span>
        <ModuleTag :module="main.module" on-color />
      </div>
      <h2>{{ main.module.intitule }}</h2>
    </div>
    <div class="main-body">
      <div class="main-time">
        <div>
          <p class="hours tabular">{{ main.debut }} – {{ main.fin }}</p>
          <p class="muted">avec {{ fullName(main.formateur) }}</p>
        </div>
        <span class="room room-big">{{ main.salle }}</span>
      </div>
      <hr />
      <template v-if="canScan(main, now)">
        <p><strong>Émargement ouvert.</strong> Vous n'avez pas encore signé.</p>
        <RouterLink to="/apprenant/scanner" class="btn btn-primary btn-lg btn-block">
          <ScanLine aria-hidden="true" /> Scanner le code projeté
        </RouterLink>
      </template>
      <template
        v-else-if="
          main.monEmargement?.statut === 'present' || main.monEmargement?.statut === 'en_retard'
        "
      >
        <p class="signed">
          <Check aria-hidden="true" />
          <span>
            Vous avez signé à
            <strong>{{ formatTime(main.monEmargement.horodatage!) }}</strong>
            <template v-if="main.monEmargement.statut === 'en_retard'"> (en retard)</template>.
          </span>
        </p>
        <RouterLink :to="`/apprenant/confirmation/${main.id}`" class="btn btn-ghost btn-block">
          Voir mon justificatif
        </RouterLink>
      </template>
      <p v-else>{{ learnerState(main, now).label }}.</p>
    </div>
  </article>

  <p v-else-if="seances.data.value" class="card card-pad empty">Aucune séance aujourd'hui.</p>

  <template v-if="others.length">
    <h2 class="section-title">{{ othersTitle }}</h2>
    <div class="list">
      <article v-for="s in others" :key="s.id" class="card row">
        <div class="row-time tabular">
          <strong>{{ s.debut }}</strong>
          <span>{{ s.fin }}</span>
        </div>
        <div class="row-main">
          <p class="row-title"><ModuleTag :module="s.module" /> {{ s.module.intitule }}</p>
          <p class="muted">{{ learnerState(s, now).label }}</p>
        </div>
        <span class="room">{{ s.salle }}</span>
      </article>
    </div>
  </template>

  <template v-if="nextDay">
    <h2 class="section-title">{{ relativeDay(nextDay.date, today) }}</h2>
    <div class="list">
      <article v-for="s in nextDay.items" :key="s.id" class="card row">
        <div class="row-time tabular">
          <strong>{{ s.debut }}</strong>
          <span>{{ s.fin }}</span>
        </div>
        <div class="row-main">
          <p class="row-title"><ModuleTag :module="s.module" /> {{ s.module.intitule }}</p>
          <p class="muted">avec {{ fullName(s.formateur) }}</p>
        </div>
        <span class="room">{{ s.salle }}</span>
      </article>
    </div>
  </template>
</template>

<style scoped>
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1.75rem;
}

.me {
  position: relative;
}

.avatar {
  display: grid;
  place-items: center;
  width: 3rem;
  height: 3rem;
  border: 0;
  border-radius: 50%;
  background: var(--c-ink);
  color: #fff;
  font-weight: 800;
}

.menu {
  position: absolute;
  top: calc(100% + 0.5rem);
  right: 0;
  z-index: 5;
  display: grid;
  gap: 0.5rem;
  min-width: 200px;
  padding: 1rem;
  border-radius: var(--radius-md);
  background: var(--c-surface);
  box-shadow: var(--shadow-raised);
}

.menu .link {
  justify-self: start;
}

.date {
  font-size: 2.2rem;
}

.group {
  margin-top: 0.3rem;
  font-size: 1.1rem;
}

.main-card {
  margin-top: 1.5rem;
  overflow: hidden;
}

.main-head {
  padding: 1.25rem 1.5rem 1.4rem;
  background: var(--module);
  color: #fff;
}

.main-head-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.4rem;
}

.state {
  font-weight: 700;
}

.main-head h2 {
  font-size: 1.6rem;
}

.main-body {
  display: grid;
  gap: 1rem;
  padding: 1.5rem;
}

.main-time {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
}

.hours {
  font-size: clamp(1.5rem, 7vw, 2rem);
  white-space: nowrap;
  font-weight: 800;
  line-height: 1.1;
}

.room-big {
  padding: 0.25em 0.55em;
  font-size: 1.6rem;
}

hr {
  width: 100%;
  margin: 0;
  border: 0;
  border-top: 1px solid var(--c-border);
}

.signed {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--c-present);
}

.signed svg {
  flex: none;
}

.empty {
  margin-top: 1.5rem;
  color: var(--c-muted);
}

.list {
  display: grid;
  gap: 0.75rem;
}

.row {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 1rem;
  padding: 1.1rem 1.25rem;
}

.row-time {
  display: grid;
  line-height: 1.2;
}

.row-time strong {
  font-size: 1.25rem;
}

.row-time span {
  color: var(--c-muted);
  font-size: 1.1rem;
}

.row-title {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  font-weight: 700;
  font-size: 1.1rem;
}
</style>
